// Script per l'app "Le mie bollette".
// Legge il foglio "Bollette" e lo restituisce all'app in formato JSON.
// L'app non scrive niente: il foglio resta l'unica fonte.

// Cambia questa parola con una tua, lunga e difficile da indovinare.
// Va inserita anche nell'app (la prima volta che la apri).
const CHIAVE = 'CAMBIA-QUESTA-CHIAVE';

function doGet(e) {
  if (!e || !e.parameter || e.parameter.k !== CHIAVE) {
    return json_({ errore: 'Chiave non valida' });
  }
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Bollette');
  const values = sh.getDataRange().getValues();
  const rich = sh.getDataRange().getRichTextValues();
  const head = values.shift();
  rich.shift();
  const col = name => head.indexOf(name);
  const iso = d => (d instanceof Date) ? Utilities.formatDate(d, 'Europe/Rome', 'yyyy-MM-dd') : '';
  const pdfCol = col('File PDF');
  const formulas = sh.getRange(2, pdfCol + 1, Math.max(values.length, 1), 1).getFormulas();
  const bollette = values.map((r, i) => {
    let link = '';
    const f = formulas[i] && formulas[i][0];
    const m = f && f.match(/"(https:[^"]+)"/);
    if (m) link = m[1];
    else if (rich[i] && rich[i][pdfCol]) link = rich[i][pdfCol].getLinkUrl() || '';
    return {
      id: String(r[col('ID')] || ''),
      tipo: String(r[col('Tipo')] || '').trim().toLowerCase(),
      fornitore: String(r[col('Fornitore')] || ''),
      dal: iso(r[col('Dal')]),
      al: iso(r[col('Al')]),
      importo: Number(r[col('Importo (€)')]) || 0,
      scadenza: iso(r[col('Scadenza')]),
      pagata: r[col('Pagata')] === true,
      consumo: r[col('Consumo')] === '' ? null : Number(r[col('Consumo')]),
      unita: String(r[col('Unità')] || ''),
      lettura: String(r[col('Lettura')] || '').toLowerCase(),
      fornitura: String(r[col('Indirizzo')] || ''),
      note: String(r[col('Note')] || ''),
      pdf: link
    };
  }).filter(b => b.tipo && (b.importo || b.dal));
  return json_({ aggiornato: new Date().toISOString(), bollette: bollette });
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
