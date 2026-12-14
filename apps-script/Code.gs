// Script per l'app "Le mie bollette".
// Legge il foglio "Bollette" e lo restituisce all'app in formato JSON.
// Il foglio resta l'unica fonte: l'app può aggiungere, correggere o eliminare
// una bolletta e segnarla pagata, e ogni modifica finisce qui nel foglio.
// I PDF caricati dall'app vanno nella cartella "PDF" accanto al foglio.

// Cambia questa parola con una tua, lunga e difficile da indovinare.
// Va inserita anche nell'app (la prima volta che la apri).
const CHIAVE = 'CAMBIA-QUESTA-CHIAVE';

function doGet(e) {
  if (!e || !e.parameter || e.parameter.k !== CHIAVE) {
    return json_({ errore: 'Chiave non valida' });
  }
  if (e.parameter.azione === 'paga' || e.parameter.azione === 'annulla') {
    return json_(paga_(e.parameter));
  }
  if (e.parameter.azione === 'pdf') {
    return json_(pdf_(e.parameter.id));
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
      pagataIl: col('Pagata il') >= 0 ? iso(r[col('Pagata il')]) : '',
      consumo: r[col('Consumo')] === '' ? null : Number(r[col('Consumo')]),
      unita: String(r[col('Unità')] || ''),
      lettura: String(r[col('Lettura')] || '').toLowerCase(),
      fornitura: String(r[col('Indirizzo')] || ''),
      note: String(r[col('Note')] || ''),
      pdf: link
    };
  }).filter(b => b.tipo && (b.importo || b.dal));
  return json_({ aggiornato: new Date().toISOString(), bollette: bollette, app: app_(), consumi: consumi_() });
}

// Tab "App": in colonna A "Versione", "Link", "Note"; in colonna B i valori.
// Quando c'è una versione più nuova di quella installata, l'app propone di scaricarla.
function app_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('App');
  if (!sh) return null;
  const out = {};
  sh.getDataRange().getValues().forEach(r => {
    const k = String(r[0] || '').trim().toLowerCase();
    if (k.startsWith('versione')) out.versione = String(r[1] || '').trim();
    else if (k.startsWith('link')) out.link = String(r[1] || '').trim();
    else if (k.startsWith('note') || k.startsWith('novit')) out.note = String(r[1] || '').trim();
  });
  return out;
}

// Tab "Consumi mensili": il dettaglio mese per mese preso dai grafici delle bollette
// (luce per fascia F1/F2/F3, picco di potenza, gas). Serve alla vista a schermo intero.
function consumi_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Consumi mensili');
  if (!sh || sh.getLastRow() < 2) return [];
  const v = sh.getDataRange().getValues();
  const head = v.shift().map(h => String(h).toLowerCase());
  const c = t => head.findIndex(h => h.indexOf(t) === 0);
  const n = x => (x === '' || x === null || isNaN(Number(x))) ? null : Number(x);
  const iM = c('mese'), i1 = c('luce f1'), i2 = c('luce f2'), i3 = c('luce f3'), iL = c('luce tot'), iP = c('picco'), iG = c('gas'), iN = c('note');
  return v.map(r => {
    let m = r[iM];
    m = (m instanceof Date) ? Utilities.formatDate(m, 'Europe/Rome', 'yyyy-MM') : String(m || '').trim().replace('.', '-').slice(0, 7);
    return { mese: m, f1: n(r[i1]), f2: n(r[i2]), f3: n(r[i3]), luce: n(r[iL]), picco: n(r[iP]), gas: n(r[iG]), note: iN >= 0 ? String(r[iN] || '') : '' };
  }).filter(x => /^\d{4}-\d{2}$/.test(x.mese));
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// Segna una bolletta come pagata (con la data) o la rimette da pagare.
// Unica scrittura che l'app può fare: tocca solo le colonne "Pagata" e "Pagata il".
function paga_(p) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Bollette');
    const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
    const cId = head.indexOf('ID') + 1, cPag = head.indexOf('Pagata') + 1;
    let cData = head.indexOf('Pagata il') + 1;
    if (!cId || !cPag) return { errore: 'Colonne ID o Pagata non trovate' };
    if (!cData) { cData = head.length + 1; sh.getRange(1, cData).setValue('Pagata il'); }
    const ids = sh.getRange(2, cId, Math.max(sh.getLastRow() - 1, 1), 1).getValues().map(r => String(r[0]));
    const i = ids.indexOf(String(p.id || ''));
    if (i < 0) return { errore: 'Bolletta non trovata nel foglio' };
    const row = i + 2;
    if (p.azione === 'paga') {
      const m = String(p.data || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
      const d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date();
      sh.getRange(row, cPag).setValue(true);
      sh.getRange(row, cData).setValue(d).setNumberFormat('dd/mm/yyyy');
    } else {
      sh.getRange(row, cPag).setValue(false);
      sh.getRange(row, cData).clearContent();
    }
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

// ---------------------------------------------------------------------------
// Dalla versione 1.9 dell'app: carica, correggi ed elimina una bolletta.
// L'app manda i dati in POST (testo JSON) con la stessa chiave.

// Esegui questa funzione una volta dall'editor (tasto ▶ Esegui) per dare
// allo script il permesso di salvare i PDF nel tuo Drive.
function autorizza() {
  Logger.log('Cartella PDF: ' + cartellaPdf_().getName());
}

function doPost(e) {
  let p;
  try { p = JSON.parse(e.postData.contents); } catch (x) { return json_({ errore: 'Richiesta non valida' }); }
  if (!p || p.k !== CHIAVE) return json_({ errore: 'Chiave non valida' });
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (p.azione === 'aggiungi' || p.azione === 'modifica') return json_(salva_(p));
    if (p.azione === 'elimina') return json_(elimina_(p));
    return json_({ errore: 'Azione sconosciuta' });
  } catch (err) {
    return json_({ errore: String(err && err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

const TIPI_ = { luce: 'Luce', gas: 'Gas', acqua: 'Acqua', tari: 'TARI', extra: 'Extra' };
const UNITA_ = { luce: 'kWh', gas: 'Smc', acqua: 'm³' };

function foglio_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Bollette');
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  const c = name => head.indexOf(name) + 1;
  return { sh: sh, head: head, c: c };
}

function rigaDi_(f, id) {
  const n = Math.max(f.sh.getLastRow() - 1, 1);
  const ids = f.sh.getRange(2, f.c('ID'), n, 1).getValues().map(r => String(r[0]));
  const i = ids.indexOf(String(id || ''));
  return i < 0 ? 0 : i + 2;
}

function primaRigaLibera_(f) {
  const n = Math.max(f.sh.getLastRow() - 1, 1);
  const ids = f.sh.getRange(2, f.c('ID'), n, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]).trim() === '') return i + 2;
  return f.sh.getLastRow() + 1;
}

function data_(s) {
  const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : '';
}

function cartellaPdf_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const padri = DriveApp.getFileById(ss.getId()).getParents();
  const padre = padri.hasNext() ? padri.next() : DriveApp.getRootFolder();
  const it = padre.getFoldersByName('PDF');
  return it.hasNext() ? it.next() : padre.createFolder('PDF');
}

function salvaFile_(file, nome) {
  if (!file || !file.base64) return '';
  let blob = Utilities.newBlob(Utilities.base64Decode(file.base64), file.mime || 'application/pdf', nome + '.pdf');
  if (blob.getContentType() !== 'application/pdf') blob = blob.getAs('application/pdf');
  blob.setName(nome + '.pdf');
  const f = cartellaPdf_().createFile(blob);
  return 'https://drive.google.com/file/d/' + f.getId() + '/view';
}

function salva_(p) {
  const b = p.bolletta || {};
  const tipo = String(b.tipo || '').toLowerCase();
  if (!TIPI_[tipo]) return { errore: 'Tipo di bolletta non valido' };
  if (!data_(b.dal)) return { errore: 'Manca la data di inizio' };
  const f = foglio_();
  if (!f.c('ID')) return { errore: 'Colonna ID non trovata' };
  let row, id;
  if (p.azione === 'modifica') {
    row = rigaDi_(f, b.id);
    if (!row) return { errore: 'Bolletta non trovata nel foglio' };
    id = String(b.id);
  } else {
    row = primaRigaLibera_(f);
    const base = String(b.dal).slice(0, 4) + '.' + String(b.dal).slice(5, 7) + '_' + tipo; // es. 2026.04_gas
    const n = Math.max(f.sh.getLastRow() - 1, 1);
    const esistenti = f.sh.getRange(2, f.c('ID'), n, 1).getValues().map(r => String(r[0]));
    id = base; let k = 2;
    while (esistenti.indexOf(id) >= 0) id = base + '_' + (k++);
    if (row > 2) {
      const w = f.sh.getLastColumn();
      f.sh.getRange(2, 1, 1, w).copyTo(f.sh.getRange(row, 1, 1, w), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
      f.sh.getRange(2, 1, 1, w).copyTo(f.sh.getRange(row, 1, 1, w), SpreadsheetApp.CopyPasteType.PASTE_DATA_VALIDATION, false);
    }
  }
  const al = tipo === 'extra' ? (b.al || b.dal) : b.al;
  const set = (name, v) => { const c = f.c(name); if (c) f.sh.getRange(row, c).setValue(v); };
  const cons = (b.consumo === null || b.consumo === '' || b.consumo === undefined) ? '' : Number(b.consumo);
  set('ID', id);
  set('Tipo', TIPI_[tipo]);
  set('Fornitore', String(b.fornitore || ''));
  set('Dal', data_(b.dal));
  set('Al', data_(al));
  set('Importo (€)', Number(b.importo) || 0);
  set('Scadenza', data_(b.scadenza));
  set('Pagata', b.pagata === true);
  set('Pagata il', b.pagata ? data_(b.pagataIl) : '');
  set('Consumo', cons);
  set('Unità', cons === '' ? '' : (b.unita || UNITA_[tipo] || ''));
  set('Lettura', b.lettura === 'reale' ? 'Reale' : b.lettura === 'stimata' ? 'Stimata' : '');
  set('Indirizzo', String(b.fornitura || ''));
  set('Note', String(b.note || ''));
  ['Dal', 'Al', 'Scadenza', 'Pagata il'].forEach(n => { const c = f.c(n); if (c) f.sh.getRange(row, c).setNumberFormat('dd/mm/yyyy'); });
  const cU = f.c('€ per unità'), cI = f.c('Consumo'), cF = f.c('Importo (€)');
  if (cU && cI && cF) {
    const I = f.sh.getRange(row, cI).getA1Notation(), F = f.sh.getRange(row, cF).getA1Notation();
    f.sh.getRange(row, cU).setFormula('=IF(OR(' + I + '="",' + I + '=0),"",' + F + '/' + I + ')');
  }
  const link = salvaFile_(p.file, id);
  const cP = f.c('File PDF');
  if (link && cP) f.sh.getRange(row, cP).setFormula('=HYPERLINK("' + link + '","Apri PDF")');
  return { ok: true, id: id };
}

function elimina_(p) {
  const f = foglio_();
  const row = rigaDi_(f, p.id);
  if (!row) return { errore: 'Bolletta non trovata nel foglio' };
  f.sh.deleteRow(row);
  return { ok: true };
}

// Restituisce il PDF collegato a una bolletta, per mostrarlo dentro l'app.
function pdf_(id) {
  const f = foglio_();
  const row = rigaDi_(f, id);
  if (!row) return { errore: 'Bolletta non trovata nel foglio' };
  const c = f.c('File PDF');
  if (!c) return { errore: 'Nessun PDF' };
  const cell = f.sh.getRange(row, c);
  const txt = cell.getFormula() + ' ' + (cell.getRichTextValue() && cell.getRichTextValue().getLinkUrl() || '');
  const m = txt.match(/\/d\/([\w-]{20,})/) || txt.match(/[?&]id=([\w-]{20,})/);
  if (!m) return { errore: 'Nessun PDF collegato' };
  const blob = DriveApp.getFileById(m[1]).getBlob();
  return { ok: true, mime: blob.getContentType(), base64: Utilities.base64Encode(blob.getBytes()) };
}
