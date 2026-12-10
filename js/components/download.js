// DownloadKnop en Excel-export (SheetJS, pas geladen bij de eerste klik).
import { esc } from './opmaak.js';
import { ui } from './staat.js';

const SHEETJS = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs';
const ICON = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11"></path><path d="M7 10l5 5 5-5"></path><path d="M5 20h14"></path></svg>';

// make() geeft { filename, sheets: [{ name, rows: [ {kolom: waarde} ] }], melding? }
export function DownloadKnop({ id, label = 'Download', make }) {
  ui.download[id] = make;
  const msg = ui.melding[id];
  delete ui.melding[id];
  const status = msg ? `<span role="status" class="${msg.startsWith('!') ? 'dl-err' : 'dl-ok'}">${esc(msg.replace(/^!/, ''))}</span>` : '';
  return `${status}<button type="button" class="btn-download" data-download="${esc(id)}">${ICON}${esc(label)}</button>`;
}

export async function downloadExcel(filename, sheets) {
  const XLSX = await import(SHEETJS);
  const wb = XLSX.utils.book_new();
  for (const s of sheets) {
    const ws = XLSX.utils.json_to_sheet(s.rows.length ? s.rows : [{ '': 'Geen gegevens' }]);
    XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31));
  }
  XLSX.writeFile(wb, filename);
}
