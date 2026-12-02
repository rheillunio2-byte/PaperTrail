// Dependency-free file writers: XLSX (OOXML in a stored ZIP) and PDF (base-14 fonts). Output is Uint8Array.
// Both are intentionally plain: they favour correctness and readability over layout flourishes.
const enc = new TextEncoder();
// eslint-disable-next-line no-control-regex
const stripCtl = (s) => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');

// ---------------------------------------------------------------- ZIP (store, no compression)
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export function zipStore(files) {
  const parts = [], central = []; let offset = 0;
  const u16 = (v) => [v & 255, (v >>> 8) & 255], u32 = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
  for (const { name, data } of files) {
    const nb = enc.encode(name), crc = crc32(data);
    const local = new Uint8Array([0x50, 0x4b, 3, 4, ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(nb.length), ...u16(0), ...nb]);
    parts.push(local, data);
    central.push(new Uint8Array([0x50, 0x4b, 1, 2, ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(nb.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset), ...nb]));
    offset += local.length + data.length;
  }
  const cdSize = central.reduce((s, c) => s + c.length, 0);
  const end = new Uint8Array([0x50, 0x4b, 5, 6, ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(cdSize), ...u32(offset), ...u16(0)]);
  const all = [...parts, ...central, end]; const out = new Uint8Array(all.reduce((s, p) => s + p.length, 0)); let o = 0; for (const p of all) { out.set(p, o); o += p.length; }
  return out;
}

// ---------------------------------------------------------------- XLSX
const xml = (s) => stripCtl(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const colName = (i) => { let s = ''; for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
const sheetName = (n, used) => { let b = stripCtl(n).replace(/[[\]:*?/\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 31) || 'Sheet'; let nm = b, i = 2; while (used.has(nm.toLowerCase())) nm = `${b.slice(0, 28)} ${i++}`; used.add(nm.toLowerCase()); return nm; };

/** sheets: [{name, rows: (string|number|null)[][], widths?: number[]}]. The first row is styled as a header. Strings are inline text (never formulas). */
export function toXlsx(sheets) {
  const used = new Set(); const named = sheets.map((s) => ({ ...s, name: sheetName(s.name, used) }));
  const sheetXml = (s) => {
    const cols = s.widths ? `<cols>${s.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '';
    const rows = s.rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => { const ref = `${colName(ci)}${ri + 1}`; if (v === null || v === undefined || v === '') return ''; const st = ri === 0 ? ' s="1"' : ' s="2"';
      return typeof v === 'number' && Number.isFinite(v) ? `<c r="${ref}"${st}><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"${st}><is><t xml:space="preserve">${xml(v)}</t></is></c>`; }).join('')}</row>`).join('');
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${cols}<sheetData>${rows}</sheetData></worksheet>`;
  };
  const files = [
    ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${named.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${named.map((s, i) => `<sheet name="${xml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${named.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${named.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE7F0EA"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'],
    ...named.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)]),
  ];
  return zipStore(files.map(([name, text]) => ({ name, data: enc.encode(text) })));
}

// ---------------------------------------------------------------- PDF
// Times-Roman advance widths (1/1000 em) for ASCII 32..126.
const TW = [250, 333, 408, 500, 500, 833, 778, 180, 333, 333, 500, 564, 250, 333, 250, 278, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 278, 278, 564, 564, 564, 444, 921, 722, 667, 667, 722, 611, 556, 722, 722, 333, 389, 722, 611, 889, 722, 722, 556, 722, 667, 556, 611, 722, 722, 944, 722, 722, 611, 333, 278, 333, 469, 500, 333, 444, 500, 444, 500, 444, 333, 500, 500, 278, 278, 500, 278, 778, 500, 500, 500, 500, 333, 389, 278, 500, 500, 722, 500, 500, 444, 480, 200, 480, 541];
const WIN = { '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151, '…': 133, '™': 153, '€': 128 };
const toWin = (s) => { let o = ''; for (const ch of stripCtl(s).replace(/\t/g, '    ')) { const c = ch.codePointAt(0); o += c < 128 ? ch : WIN[ch] !== undefined ? String.fromCharCode(WIN[ch]) : c >= 160 && c <= 255 ? ch : c === 0x2212 ? '-' : c === 0x2009 || c === 0x00a0 ? ' ' : '?'; } return o; };
const asciiTitle = (s) => stripCtl(s).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]/g, '').slice(0, 200);
const esc = (s) => { let o = ''; for (const ch of s) { const c = ch.charCodeAt(0); o += ch === '(' || ch === ')' || ch === '\\' ? `\\${ch}` : c < 32 ? ' ' : c > 126 ? `\\${c.toString(8).padStart(3, '0')}` : ch; } return o; };
const widthOf = (s, size, bold) => { let w = 0; for (const ch of s) { const c = ch.charCodeAt(0); w += (c >= 32 && c <= 126 ? TW[c - 32] : 500); } return (w * size * (bold ? 1.04 : 1)) / 1000; };

/** Wrap text to `max` points, breaking over-long tokens (URLs, DOIs) by character. */
export function wrapText(text, size, max, bold = false) {
  const lines = [];
  for (const para of toWin(text).split('\n')) {
    let line = '';
    for (const tok of para.split(/ +/)) {
      if (!tok) continue; let word = tok;
      while (widthOf(word, size, bold) > max) { let n = word.length; while (n > 1 && widthOf(word.slice(0, n), size, bold) > max) n--; if (line) { lines.push(line); line = ''; } lines.push(word.slice(0, n)); word = word.slice(n); }
      const cand = line ? `${line} ${word}` : word;
      if (widthOf(cand, size, bold) <= max) line = cand; else { lines.push(line); line = word; }
    }
    lines.push(line);
  }
  return lines;
}

/**
 * doc: {title, subtitle?, blocks: [{type:'h1'|'h2'|'p'|'note'|'bullets'|'table'|'meta', text?, items?, headers?, rows?, widths?}]}
 * Returns a Uint8Array containing a valid PDF 1.4 (A4, Times, page numbers in the footer).
 */
export function toPdf(doc, { footer = 'PaperTrail', date = new Date() } = {}) {
  const W = 595.28, H = 841.89, M = 56, CW = W - 2 * M, TOP = H - M, BOT = M + 16;
  const pages = []; let ops = [], y = TOP;
  const newPage = () => { if (ops.length) pages.push(ops); ops = []; y = TOP; };
  const ensure = (h) => { if (y - h < BOT) newPage(); };
  const text = (s, x, yy, size, font = 'F1') => ops.push(`BT /${font} ${size} Tf ${x.toFixed(2)} ${yy.toFixed(2)} Td (${esc(s)}) Tj ET`);
  const rule = (yy, g = 0.75) => ops.push(`${g} G 0.5 w ${M} ${yy.toFixed(2)} m ${W - M} ${yy.toFixed(2)} l S 0 G`);
  const para = (s, { size = 11, font = 'F1', indent = 0, gap = 6, lead = 1.32, color } = {}) => { const bold = font === 'F2'; const lines = wrapText(s, size, CW - indent, bold); for (const ln of lines) { ensure(size * lead); y -= size * lead; if (color) ops.push(`${color} rg`); text(ln, M + indent, y, size, font); if (color) ops.push('0 g'); } y -= gap; };
  // title block
  para(doc.title || 'Report', { size: 21, font: 'F2', gap: 4, lead: 1.2 });
  if (doc.subtitle) para(doc.subtitle, { size: 11, font: 'F3', gap: 4 });
  para(`Generated ${date.toISOString().slice(0, 10)} by ${footer}`, { size: 9, gap: 4, color: '0.35 0.35 0.35' }); rule(y); y -= 12;
  for (const b of doc.blocks || []) {
    if (b.type === 'h1') { ensure(40); y -= 8; para(b.text, { size: 15, font: 'F2', gap: 3, lead: 1.25 }); rule(y + 2, 0.85); y -= 4; }
    else if (b.type === 'h2') { ensure(30); y -= 4; para(b.text, { size: 12, font: 'F2', gap: 2 }); }
    else if (b.type === 'p') para(b.text);
    else if (b.type === 'note') para(b.text, { size: 9.5, font: 'F3', color: '0.3 0.3 0.3' });
    else if (b.type === 'meta') para(b.text, { size: 9.5, color: '0.3 0.3 0.3', gap: 3 });
    else if (b.type === 'bullets') for (const it of b.items) { const lines = wrapText(it, 11, CW - 16); lines.forEach((ln, i) => { ensure(14.5); y -= 14.5; if (i === 0) text('\x95', M + 4, y, 11); text(ln, M + 16, y, 11); }); y -= 2; }
    else if (b.type === 'table') {
      const n = b.headers.length; const ws = (b.widths || b.headers.map(() => 1)); const sum = ws.reduce((a, c) => a + c, 0); const cw = ws.map((w) => (w / sum) * CW); const size = 8.5, lead = 10.5, pad = 3;
      const drawRow = (cells, head) => {
        const wrapped = cells.map((c, i) => wrapText(String(c ?? ''), size, cw[i] - 2 * pad, head)); const rows = Math.max(...wrapped.map((w) => w.length)); const h = rows * lead + 2 * pad;
        if (y - h < BOT) { newPage(); if (!head) drawRow(b.headers, true); }
        const top = y; if (head) ops.push(`0.91 0.94 0.92 rg ${M} ${(top - h).toFixed(2)} ${CW} ${h.toFixed(2)} re f 0 g`);
        let x = M; wrapped.forEach((lines, i) => { lines.forEach((ln, k) => text(ln, x + pad, top - pad - (k + 1) * lead + 2.5, size, head ? 'F2' : 'F1')); x += cw[i]; });
        y -= h; rule(y, 0.8);
      };
      ensure(30); rule(y, 0.8); drawRow(b.headers, true); b.rows.forEach((r) => drawRow(r, false)); y -= 8; void n;
    }
  }
  newPage();
  const total = pages.length;
  const objs = []; const add = (s) => { objs.push(s); return objs.length; };
  add('<< /Type /Catalog /Pages 2 0 R >>'); add(''); // 2 = pages (filled later)
  const fonts = ['Times-Roman', 'Times-Bold', 'Times-Italic'].map((f) => add(`<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`));
  const pageIds = [];
  pages.forEach((p, i) => {
    const foot = `${footer}  ·  page ${i + 1} of ${total}`; const fw = widthOf(foot, 8.5, false);
    const stream = `${p.join('\n')}\nBT /F1 8.5 Tf ${((W - fw) / 2).toFixed(2)} ${(M - 14).toFixed(2)} Td (${esc(foot.replace('·', '\x95'))}) Tj ET`;
    const cid = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    pageIds.push(add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${fonts[0]} 0 R /F2 ${fonts[1]} 0 R /F3 ${fonts[2]} 0 R >> >> /Contents ${cid} 0 R >>`));
  });
  objs[1] = `<< /Type /Pages /Kids [${pageIds.map((i) => `${i} 0 R`).join(' ')}] /Count ${total} >>`;
  const infoId = add(`<< /Title (${esc(asciiTitle(doc.title || 'Report'))}) /Producer (PaperTrail) /CreationDate (D:${date.toISOString().replace(/[-:]/g, '').slice(0, 15)}Z) >>`);
  let out = '%PDF-1.4\n'; const offsets = [];
  objs.forEach((o, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length; out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info ${infoId} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  const bytes = new Uint8Array(out.length); for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 255; return bytes;
}

export function downloadBytes(filename, bytes, mime) {
  const url = URL.createObjectURL(new Blob([bytes], { type: mime })); const a = Object.assign(document.createElement('a'), { href: url, download: filename }); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1500);
}
export const MIME = { xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pdf: 'application/pdf', json: 'application/json', csv: 'text/csv', md: 'text/markdown' };
