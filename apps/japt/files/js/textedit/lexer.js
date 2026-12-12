// Content stream lexer that keeps byte offsets, so edits can splice single operands
// and leave every other byte of the stream untouched (ISO 32000-2 §7.2, §8.9.7 inline images).

const WS = new Set([0, 9, 10, 12, 13, 32]);
const DELIM = new Set([0x28, 0x29, 0x3c, 0x3e, 0x5b, 0x5d, 0x7b, 0x7d, 0x2f, 0x25]); // ( ) < > [ ] { } / %
const isRegular = (c) => !WS.has(c) && !DELIM.has(c);

/**
 * Parses decoded content stream bytes into operations:
 * { op, args, start, end } where args are values with their own start/end offsets:
 *   { t: 'num', v } | { t: 'name', v } | { t: 'str', bytes, hex } | { t: 'arr', items } |
 *   { t: 'dict', entries } | { t: 'kw', v }   (true/false/null)
 * Inline images become a single { op: 'BI' } covering BI … EI.
 */
export function lexContent(bytes) {
  const ops = [];
  let i = 0;
  const n = bytes.length;
  let args = [];
  let opStart = -1;

  const skipWs = () => {
    while (i < n) {
      const c = bytes[i];
      if (WS.has(c)) { i++; continue; }
      if (c === 0x25) { while (i < n && bytes[i] !== 10 && bytes[i] !== 13) i++; continue; } // comment
      break;
    }
  };

  const readValue = () => {
    skipWs();
    if (i >= n) return null;
    const start = i;
    const c = bytes[i];
    if (c === 0x28) return readLiteral(start);
    if (c === 0x3c) {
      if (bytes[i + 1] === 0x3c) return readDict(start);
      return readHex(start);
    }
    if (c === 0x5b) {
      i++;
      const items = [];
      for (;;) {
        skipWs();
        if (i >= n) break;
        if (bytes[i] === 0x5d) { i++; break; }
        const v = readValue();
        if (!v) break;
        if (v.t === 'op') { items.push({ t: 'kw', v: v.v, start: v.start, end: v.end }); continue; }
        items.push(v);
      }
      return { t: 'arr', items, start, end: i };
    }
    if (c === 0x2f) {
      i++;
      let s = '';
      while (i < n && isRegular(bytes[i])) {
        if (bytes[i] === 0x23 && i + 2 < n) { // #xx
          s += String.fromCharCode(parseInt(String.fromCharCode(bytes[i + 1], bytes[i + 2]), 16));
          i += 3;
        } else s += String.fromCharCode(bytes[i++]);
      }
      return { t: 'name', v: s, start, end: i };
    }
    if (c === 0x5d || c === 0x3e || c === 0x29 || c === 0x7b || c === 0x7d) { i++; return readValue(); } // stray delimiter
    // number or keyword/operator
    let s = '';
    while (i < n && isRegular(bytes[i])) s += String.fromCharCode(bytes[i++]);
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) return { t: 'num', v: parseFloat(s), start, end: i };
    if (s === 'true' || s === 'false' || s === 'null') return { t: 'kw', v: s, start, end: i };
    return { t: 'op', v: s, start, end: i };
  };

  const readLiteral = (start) => {
    i++; // (
    let depth = 1;
    const out = [];
    while (i < n && depth > 0) {
      const c = bytes[i++];
      if (c === 0x5c) { // backslash
        const e = bytes[i++];
        if (e === 0x6e) out.push(10);
        else if (e === 0x72) out.push(13);
        else if (e === 0x74) out.push(9);
        else if (e === 0x62) out.push(8);
        else if (e === 0x66) out.push(12);
        else if (e === 0x0d) { if (bytes[i] === 0x0a) i++; } // line continuation
        else if (e === 0x0a) { /* line continuation */ }
        else if (e >= 0x30 && e <= 0x37) {
          let v = e - 0x30;
          for (let k = 0; k < 2 && bytes[i] >= 0x30 && bytes[i] <= 0x37; k++) v = v * 8 + (bytes[i++] - 0x30);
          out.push(v & 0xff);
        } else out.push(e);
      } else if (c === 0x28) { depth++; out.push(c); }
      else if (c === 0x29) { depth--; if (depth > 0) out.push(c); }
      else out.push(c);
    }
    return { t: 'str', bytes: Uint8Array.from(out), hex: false, start, end: i };
  };

  const readHex = (start) => {
    i++;
    let digits = '';
    while (i < n && bytes[i] !== 0x3e) {
      const c = bytes[i++];
      if (!WS.has(c)) digits += String.fromCharCode(c);
    }
    i++; // >
    if (digits.length % 2) digits += '0';
    const out = new Uint8Array(digits.length / 2);
    for (let k = 0; k < out.length; k++) out[k] = parseInt(digits.substr(k * 2, 2), 16) || 0;
    return { t: 'str', bytes: out, hex: true, start, end: i };
  };

  const readDict = (start) => {
    i += 2;
    const entries = {};
    for (;;) {
      skipWs();
      if (i >= n) break;
      if (bytes[i] === 0x3e && bytes[i + 1] === 0x3e) { i += 2; break; }
      const k = readValue();
      if (!k) break;
      const v = readValue();
      if (k.t === 'name') entries[k.v] = v;
    }
    return { t: 'dict', entries, start, end: i };
  };

  const skipInlineImage = () => {
    // after "BI": key/value pairs up to "ID", one whitespace byte, then data up to whitespace "EI" delimiter
    for (;;) {
      const v = readValue();
      if (!v) return;
      if (v.t === 'op' && v.v === 'ID') break;
    }
    i++; // single white-space after ID
    while (i < n) {
      if (WS.has(bytes[i]) && bytes[i + 1] === 0x45 && bytes[i + 2] === 0x49 && (i + 3 >= n || WS.has(bytes[i + 3]) || DELIM.has(bytes[i + 3]))) {
        i += 3;
        return;
      }
      i++;
    }
  };

  while (i < n) {
    skipWs();
    if (i >= n) break;
    const v = readValue();
    if (!v) break;
    if (opStart < 0) opStart = v.start;
    if (v.t === 'op') {
      if (v.v === 'BI') {
        skipInlineImage();
        ops.push({ op: 'BI', args: [], start: opStart, end: i });
      } else {
        ops.push({ op: v.v, args, start: opStart, end: v.end });
      }
      args = [];
      opStart = -1;
    } else {
      args.push(v);
    }
  }
  return ops;
}

/** Serializes bytes as a PDF hex string. */
export function hexString(bytes) {
  let s = '<';
  for (const b of bytes) s += b.toString(16).padStart(2, '0');
  return s + '>';
}

/** Formats a number for a content stream (no exponent, few decimals). */
export function num(v) {
  if (Number.isInteger(v)) return String(v);
  return (Math.round(v * 10000) / 10000).toString();
}

/** Serializes a PDF name with # escapes. */
export function nameToken(n) {
  let s = '/';
  for (const ch of n) {
    const c = ch.charCodeAt(0);
    s += c < 0x21 || c > 0x7e || DELIM.has(c) || c === 0x23 ? `#${c.toString(16).padStart(2, '0')}` : ch;
  }
  return s;
}
