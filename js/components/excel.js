// =====================================================================
// Opgemaakt Excel-bestand (.xlsx) maken, zonder bibliotheek van buiten.
// Een .xlsx is een zip met XML-bestanden; die schrijven we hier zelf (zonder compressie).
// sheets: [{ name, titel, sub, rows: [{ kolom: waarde }], breed: { kolom: breedte } }]
// Waarden: getal → #.##0 · tekst · "2026-08-29 18:02" in kolom Datum → echte datum ·
//   https-adres → klikbaar "Openen" · { v, s } met s "verschil" of "procent".
// =====================================================================
const enc = new TextEncoder();
const x = (v) => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '').slice(0, 32000)
  .replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const KOP = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const letter = (i) => (i >= 26 ? letter(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));

// Stijlen: het nummer is de plek in cellXfs. +1 = dezelfde stijl op een getinte regel.
const S = { titel: 1, sub: 2, kopL: 3, kopR: 4, tekst: 5, getal: 7, komma: 9, datum: 11, link: 13, leeg: 15, verschilOp: 17, procentOp: 19, vet: 21, verschilNeer: 23, procentNeer: 25 };
const STYLES = (() => {
  const rand = '<border><left/><right/><top/><bottom style="thin"><color rgb="FFECE6F3"/></bottom><diagonal/></border>';
  const cel = (num, font, align) => [0, 4].map((fill) => `<xf numFmtId="${num}" fontId="${font}" fillId="${fill}" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${align}" vertical="center" indent="${align === 'left' ? 1 : 2}"/></xf>`).join('');
  const xfs = [
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',
    '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"><alignment vertical="center"/></xf>',
    '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"><alignment vertical="center"/></xf>',
    ...['left', 'right'].map((h) => `<xf numFmtId="0" fontId="3" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="${h}" vertical="center" indent="${h === 'left' ? 1 : 2}"/></xf>`),
    cel(0, 0, 'left'), cel(3, 0, 'right'), cel(164, 0, 'right'), cel(165, 0, 'left'), cel(0, 4, 'left'), cel(0, 5, 'right'), cel(166, 7, 'right'), cel(167, 7, 'right'), cel(0, 6, 'left'), cel(166, 8, 'right'), cel(167, 8, 'right')
  ].join('');
  return `${KOP}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="4"><numFmt numFmtId="164" formatCode="#,##0.0"/><numFmt numFmtId="165" formatCode="dd\\-mm\\-yyyy\\ hh:mm"/><numFmt numFmtId="166" formatCode="\\+#,##0;\\-#,##0;0"/><numFmt numFmtId="167" formatCode="\\+0%;\\-0%;0%"/></numFmts>
<fonts count="9">${[['11', 'FF2B1E3F', ''], ['18', 'FF2B1E3F', '<b/>'], ['11', 'FF6B5E7A', ''], ['11', 'FFFFFFFF', '<b/>'], ['11', 'FFC8283C', '<u/>'], ['11', 'FF9A8FA8', '<i/>'], ['11', 'FF2B1E3F', '<b/>'], ['11', 'FF1E7B3A', '<b/>'], ['11', 'FFB3261E', '<b/>']].map(([sz, c, b]) => `<font>${b}<sz val="${sz}"/><color rgb="${c}"/><name val="Calibri"/><family val="2"/></font>`).join('')}</fonts>
<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${['FFFFFFFF', 'FFC8283C', 'FFFAF8FD'].map((c) => `<fill><patternFill patternType="solid"><fgColor rgb="${c}"/><bgColor indexed="64"/></patternFill></fill>`).join('')}</fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>${rand}</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="27">${xfs}</cellXfs><cellStyles count="1"><cellStyle name="Standaard" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
})();

const LEEG = new Set(['onbekend', 'niet beschikbaar', '–']);
const isDatum = (kol, v) => kol === 'Datum' && /^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(v);
const serie = (v) => { const [d, t] = v.split(' '), [y, m, dag] = d.split('-').map(Number), [u, mi] = t.split(':').map(Number); return Date.UTC(y, m - 1, dag) / 864e5 + 25569 + (u * 60 + mi) / 1440; };
const ruw = (v) => (v && typeof v === 'object' ? v.v : v);
const getalKolom = (rows, k) => rows.some((r) => typeof ruw(r[k]) === 'number');

function blad({ titel, sub, rows, breed = {} }, eerste) {
  const list = rows.length ? rows : [{ ' ': 'Geen gegevens' }];
  // Een kolom die overal leeg is, laten we weg.
  const kols = [...new Set(list.flatMap((r) => Object.keys(r).filter((k) => ![null, undefined, ''].includes(ruw(r[k])))))];
  const links = [];
  const tekst = (ref, s, v) => `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>`;
  const kopRij = 4, rijen = [];
  rijen.push(`<row r="1" ht="30" customHeight="1">${tekst('A1', S.titel, titel)}</row>`, `<row r="2" ht="18" customHeight="1">${tekst('A2', S.sub, sub)}</row>`);
  rijen.push(`<row r="${kopRij}" ht="24" customHeight="1">${kols.map((k, i) => tekst(`${letter(i)}${kopRij}`, getalKolom(list, k) ? S.kopR : S.kopL, k)).join('')}</row>`);
  list.forEach((r, n) => {
    const nr = kopRij + 1 + n, t = n % 2;
    rijen.push(`<row r="${nr}" ht="19" customHeight="1">${kols.map((k, i) => {
      const ref = `${letter(i)}${nr}`, v = ruw(r[k]), soort = r[k] && typeof r[k] === 'object' ? r[k].s : '';
      if (typeof v === 'number') return `<c r="${ref}" s="${(soort ? S[`${soort}${v < 0 ? 'Neer' : 'Op'}`] : Number.isInteger(v) ? S.getal : S.komma) + t}"><v>${v}</v></c>`;
      if (v === null || v === undefined || v === '') return `<c r="${ref}" s="${S.tekst + t}"/>`;
      if (isDatum(k, v)) return `<c r="${ref}" s="${S.datum + t}"><v>${serie(v)}</v></c>`;
      if (LEEG.has(v)) return tekst(ref, S.leeg + t, v);
      if (/^https:\/\//.test(v)) { links.push([ref, v]); return tekst(ref, S.link + t, 'Openen'); }
      return tekst(ref, (i === 0 ? S.vet : S.tekst) + t, v);
    }).join('')}</row>`);
  });
  const lengte = (k, v) => (v === null || v === undefined ? 0 : isDatum(k, v) ? 16 : typeof v === 'number' ? Math.round(v).toLocaleString('nl-NL').length + 1 : /^https:/.test(v) ? 7 : String(v).length);
  const cols = kols.map((k, i) => {
    const w = breed[k] || Math.min(60, Math.max(k.length + 7, ...list.map((r) => lengte(k, ruw(r[k])) + 4)));
    return `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`;
  }).join('');
  const eind = `${letter(kols.length - 1)}${kopRij + list.length}`;
  const rels = links.map(([, url], i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${x(url)}" TargetMode="External"/>`).join('');
  return {
    filter: rows.length > 1 ? `$A$${kopRij}:$${eind.replace(/(\d+)/, '$$$1')}` : '',
    xml: `${KOP}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetPr><tabColor rgb="FFC8283C"/><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${eind}"/>
<sheetViews><sheetView showGridLines="0"${eerste ? ' tabSelected="1"' : ''} workbookViewId="0"><pane ySplit="${kopRij}" topLeftCell="A${kopRij + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${kopRij + 1}" sqref="A${kopRij + 1}"/></sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="15"/><cols>${cols}</cols><sheetData>${rijen.join('')}</sheetData>${rows.length > 1 ? `<autoFilter ref="A${kopRij}:${eind}"/>` : ''}
${links.length ? `<hyperlinks>${links.map(([ref], i) => `<hyperlink ref="${ref}" r:id="rId${i + 1}"/>`).join('')}</hyperlinks>` : ''}<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`,
    rels: rels && `${KOP}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}</Relationships>`
  };
}

// ---------- zip zonder compressie ----------
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zip(files) {
  const delen = [], index = [];
  let plek = 0;
  for (const [naam, inhoud] of files) {
    const n = enc.encode(naam), b = enc.encode(inhoud), c = crc(b);
    const kop = (sig, extra) => {
      const v = new DataView(new ArrayBuffer(extra ? 46 : 30)); let o = 0;
      const u16 = (w) => { v.setUint16(o, w, true); o += 2; }, u32 = (w) => { v.setUint32(o, w, true); o += 4; };
      u32(sig); if (extra) u16(20); u16(20); u16(0x0800); u16(0); u16(0); u16(0x21); u32(c); u32(b.length); u32(b.length); u16(n.length); u16(0);
      if (extra) { u16(0); u16(0); u16(0); u32(0); u32(plek); }
      return new Uint8Array(v.buffer);
    };
    const lokaal = kop(0x04034b50, false);
    index.push(kop(0x02014b50, true), n);
    delen.push(lokaal, n, b);
    plek += lokaal.length + n.length + b.length;
  }
  const lang = index.reduce((a, b) => a + b.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, lang, true); e.setUint32(16, plek, true);
  return new Blob([...delen, ...index, new Uint8Array(e.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

export function maakExcel(sheets) {
  const namen = sheets.map((s) => s.name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31)), bladen = sheets.map((s, i) => blad({ titel: s.name, sub: '', ...s }, i === 0));
  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', P = 'http://schemas.openxmlformats.org/package/2006', C = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const filters = bladen.map((b, i) => (b.filter ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${x(namen[i]).replace(/'/g, "''")}'!${b.filter}</definedName>` : '')).join('');
  return zip([
    ['[Content_Types].xml', `${KOP}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${C}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${C}.styles+xml"/>${bladen.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${C}.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${KOP}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${KOP}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}"><sheets>${namen.map((n, i) => `<sheet name="${x(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${filters ? `<definedNames>${filters}</definedNames>` : ''}</workbook>`],
    ['xl/_rels/workbook.xml.rels', `${KOP}<Relationships xmlns="${P}/relationships">${bladen.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${bladen.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', STYLES],
    ...bladen.map((b, i) => [`xl/worksheets/sheet${i + 1}.xml`, b.xml]),
    ...bladen.flatMap((b, i) => (b.rels ? [[`xl/worksheets/_rels/sheet${i + 1}.xml.rels`, b.rels]] : []))
  ]);
}
