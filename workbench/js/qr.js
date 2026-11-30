/* Minimal pure-JS ISO-18004 Byte-mode QR Code SVG encoder (EC Level L, Versions 1..15) */
(function () {
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  for (let i = 0, x = 1; i < 255; i++) {
    EXP[i] = EXP[i + 255] = x;
    LOG[x] = i;
    x = (x << 1) ^ (x & 128 ? 0x11d : 0);
  }
  const gfMul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

  function rsGenPoly(deg) {
    let p = [1];
    for (let i = 0; i < deg; i++) {
      const q = new Array(p.length + 1).fill(0);
      const r = EXP[i];
      for (let j = 0; j < p.length; j++) {
        q[j] ^= p[j];
        q[j + 1] ^= gfMul(p[j], r);
      }
      p = q;
    }
    return p;
  }

  function rsRemainder(data, ecLen) {
    const gen = rsGenPoly(ecLen);
    const res = new Array(ecLen).fill(0);
    for (const b of data) {
      const factor = b ^ res.shift();
      res.push(0);
      if (factor) {
        for (let i = 0; i < ecLen; i++) res[i] ^= gfMul(gen[i + 1], factor);
      }
    }
    return res;
  }

  // Versions 1..15 EC Level L: [totalCodewords, ecPerBlock, [[numBlocks, dataCwInBlock], ...]]
  const VERSIONS = [
    null,
    [26, 7, [[1, 19]]],
    [44, 10, [[1, 34]]],
    [70, 15, [[1, 55]]],
    [100, 20, [[1, 80]]],
    [134, 26, [[1, 108]]],
    [172, 18, [[2, 68]]],
    [196, 20, [[2, 78]]],
    [242, 24, [[2, 97]]],
    [292, 30, [[2, 116]]],
    [346, 18, [[2, 68], [2, 69]]],
    [404, 20, [[4, 81]]],
    [466, 24, [[2, 92], [2, 93]]],
    [532, 26, [[4, 107]]],
    [581, 30, [[3, 115], [1, 116]]],
    [655, 22, [[5, 87], [1, 88]]]
  ];

  const ALIGN_POS = [
    [], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34],
    [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50],
    [6, 30, 54], [6, 32, 58], [6, 34, 62], [6, 26, 46, 66], [6, 26, 48, 70]
  ];

  function encodeMatrix(text) {
    const bytes = Array.from(new TextEncoder().encode(String(text || '')));
    let ver = 1;
    for (; ver < VERSIONS.length; ver++) {
      const cap = VERSIONS[ver][2].reduce((a, [n, d]) => a + n * d, 0);
      const headerBits = 4 + (ver <= 9 ? 8 : 16);
      if (bytes.length <= Math.floor((cap * 8 - headerBits) / 8)) break;
    }
    if (ver >= VERSIONS.length) throw new Error('Pairing URL too long for QR (max ~520 bytes)');

    const [, ecLen, groups] = VERSIONS[ver];
    const cap = groups.reduce((a, [n, d]) => a + n * d, 0);
    const bits = [];
    const pushBits = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); };

    pushBits(4, 4); // Byte mode
    pushBits(bytes.length, ver <= 9 ? 8 : 16);
    for (const b of bytes) pushBits(b, 8);
    const maxBits = cap * 8;
    for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
    while (bits.length % 8) bits.push(0);
    for (let i = 0; bits.length < maxBits; i++) pushBits(i % 2 === 0 ? 0xec : 0x11, 8);

    const rawBytes = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      rawBytes.push(b);
    }

    const blocks = [];
    const ecBlocks = [];
    let off = 0;
    for (const [cnt, dataCw] of groups) {
      for (let i = 0; i < cnt; i++) {
        const chunk = rawBytes.slice(off, off + dataCw);
        off += dataCw;
        blocks.push(chunk);
        ecBlocks.push(rsRemainder(chunk, ecLen));
      }
    }

    const codewords = [];
    const maxDataLen = Math.max(...blocks.map(b => b.length));
    for (let i = 0; i < maxDataLen; i++) for (const b of blocks) if (i < b.length) codewords.push(b[i]);
    for (let i = 0; i < ecLen; i++) for (const e of ecBlocks) codewords.push(e[i]);

    const size = ver * 4 + 17;
    const mat = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
    const fixed = Array.from({ length: size }, () => new Uint8Array(size));

    const setMod = (r, c, v, isFixed = true) => {
      if (r < 0 || c < 0 || r >= size || c >= size) return;
      mat[r][c] = v ? 1 : 0;
      if (isFixed) fixed[r][c] = 1;
    };

    const drawFinder = (r0, c0) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = r0 + dr, c = c0 + dc;
          if (r < 0 || c < 0 || r >= size || c >= size) continue;
          const on = (dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6) &&
            (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
          setMod(r, c, on);
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    for (let i = 8; i < size - 8; i++) {
      setMod(6, i, i % 2 === 0);
      setMod(i, 6, i % 2 === 0);
    }
    setMod(size - 8, 8, 1);

    const ap = ALIGN_POS[ver];
    for (const r of ap) {
      for (const c of ap) {
        if (fixed[r][c]) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            setMod(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
          }
        }
      }
    }

    // Reserve format & version areas
    for (let i = 0; i < 9; i++) {
      if (i !== 6) { setMod(8, i, 0); setMod(i, 8, 0); }
    }
    for (let i = 0; i < 8; i++) {
      setMod(8, size - 1 - i, 0);
      if (i < 7) setMod(size - 1 - i, 8, 0);
    }
    if (ver >= 7) {
      let rem = ver << 12;
      for (let i = 5; i >= 0; i--) if ((rem >> (i + 12)) & 1) rem ^= 0x1f25 << i;
      const vBits = (ver << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const bit = (vBits >> i) & 1;
        setMod(Math.floor(i / 3), size - 11 + (i % 3), bit);
        setMod(size - 11 + (i % 3), Math.floor(i / 3), bit);
      }
    }

    // Place data bits (right-to-left 2-col zigzag)
    let bitIdx = 0;
    const totalBits = codewords.length * 8;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let step = 0; step < size; step++) {
        const upward = ((right + 1) & 2) === 0;
        const r = upward ? (size - 1 - step) : step;
        for (let k = 0; k < 2; k++) {
          const c = right - k;
          if (fixed[r][c]) continue;
          let bit = 0;
          if (bitIdx < totalBits) {
            bit = (codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
            bitIdx++;
          }
          mat[r][c] = bit;
        }
      }
    }

    const maskFn = [
      (r, c) => (r + c) % 2 === 0,
      (r) => r % 2 === 0,
      (_r, c) => c % 3 === 0,
      (r, c) => (r + c) % 3 === 0,
      (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
      (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
      (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
      (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
    ];

    const putFormat = (g, maskId) => {
      const data = (0b01 << 3) | maskId; // EC L = 01
      let rem = data << 10;
      for (let i = 4; i >= 0; i--) if ((rem >> (i + 10)) & 1) rem ^= 0x537 << i;
      const bits15 = ((data << 10) | rem) ^ 0x5412;
      for (let i = 0; i <= 5; i++) g[8][i] = (bits15 >> i) & 1;
      g[8][7] = (bits15 >> 6) & 1;
      g[8][8] = (bits15 >> 7) & 1;
      g[7][8] = (bits15 >> 8) & 1;
      for (let i = 9; i < 15; i++) g[14 - i][8] = (bits15 >> i) & 1;
      for (let i = 0; i < 8; i++) g[8][size - 1 - i] = (bits15 >> i) & 1;
      for (let i = 8; i < 15; i++) g[size - 15 + i][8] = (bits15 >> i) & 1;
    };

    const penalty = (g) => {
      let score = 0;
      let dark = 0;
      for (let r = 0; r < size; r++) {
        let runH = 1, runV = 1;
        for (let c = 0; c < size; c++) {
          if (g[r][c]) dark++;
          if (c > 0) {
            if (g[r][c] === g[r][c - 1]) runH++; else { if (runH >= 5) score += 3 + (runH - 5); runH = 1; }
            if (g[c][r] === g[c - 1][r]) runV++; else { if (runV >= 5) score += 3 + (runV - 5); runV = 1; }
          }
          if (r < size - 1 && c < size - 1) {
            const s = g[r][c] + g[r + 1][c] + g[r][c + 1] + g[r + 1][c + 1];
            if (s === 0 || s === 4) score += 3;
          }
        }
        if (runH >= 5) score += 3 + (runH - 5);
        if (runV >= 5) score += 3 + (runV - 5);
      }
      const pct = Math.abs(Math.round((dark * 100) / (size * size)) - 50);
      score += Math.floor(pct / 5) * 10;
      return score;
    };

    let bestGrid = null;
    let bestScore = Infinity;
    for (let m = 0; m < 8; m++) {
      const g = mat.map((row, r) => row.map((v, c) => fixed[r][c] ? v : (v ^ (maskFn[m](r, c) ? 1 : 0))));
      putFormat(g, m);
      const sc = penalty(g);
      if (sc < bestScore) { bestScore = sc; bestGrid = g; }
    }
    return bestGrid;
  }

  function toSvg(text, px = 196) {
    const g = encodeMatrix(text);
    const n = g.length;
    const pad = 3;
    const total = n + pad * 2;
    let paths = '';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (g[r][c]) paths += `M${c + pad},${r + pad}h1v1h-1z`;
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges" role="img" aria-label="手机配对二维码"><rect width="${total}" height="${total}" fill="#ffffff"/><path d="${paths}" fill="#18181b"/></svg>`;
  }

  window.QR = { encodeMatrix, toSvg };
})();
