// Script per l'app "SPESE DI CASA" (spese + bollette), versione 4.2.
// Va incollato nel foglio "SPESE DI CASA" (Estensioni > Apps Script).
// Le parti delle bollette sono le stesse dell'app "Le mie bollette" 2.2;
// in più legge e scrive il foglio "Spese".
//
// --- Parte bollette (come nella 2.2) ---
// Legge il foglio "Bollette" e lo restituisce all'app in formato JSON.
// Il foglio resta l'unica fonte: l'app può aggiungere, correggere o eliminare
// una bolletta e segnarla pagata, e ogni modifica finisce qui nel foglio.
// I PDF caricati dall'app vanno nella cartella "PDF" accanto al foglio.

// Cambia questa parola con una tua, lunga e difficile da indovinare.
// Va inserita anche nell'app (la prima volta che la apri).
const CHIAVE = 'CAMBIA-QUESTA-CHIAVE';

function doGet(e) {
  const p = (e && e.parameter) || {};
  // Senza chiave: è il cruscotto da computer, solo per il proprietario del foglio
  if (!p.k && !p.azione) return cruscottoPagina_();
  if (p.k !== CHIAVE) {
    return json_({ errore: 'Chiave non valida' });
  }
  if (p.azione === 'paga' || p.azione === 'annulla') {
    return json_(paga_(p));
  }
  if (p.azione === 'pdf') {
    return json_(pdf_(p.id));
  }
  if (p.azione === 'spese') {
    return json_(spese_());
  }
  return json_(elenco_());
}

function elenco_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Bollette');
  const values = sh.getDataRange().getValues();
  const rich = sh.getDataRange().getRichTextValues();
  const head = values.shift();
  rich.shift();
  const col = name => head.indexOf(name);
  const iso = d => (d instanceof Date) ? Utilities.formatDate(d, 'Europe/Rome', 'yyyy-MM-dd') : '';
  const pdfCol = col('File PDF');
  // divisione dei costi (colonne facoltative): null se la cella è vuota
  const euro = (r, name) => { const c = col(name); return (c < 0 || r[c] === '' || r[c] === null) ? null : Number(r[c]); };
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
      pdf: link,
      consumoEur: euro(r, 'Spesa consumo (€)'),
      fissiEur: euro(r, 'Quote fisse (€)'),
      imposteEur: euro(r, 'Imposte (€)'),
      altroEur: euro(r, 'Altre voci (€)')
    };
  }).filter(b => b.tipo && (b.importo || b.dal));
  return { aggiornato: new Date().toISOString(), bollette: bollette, app: app_(), consumi: consumi_() };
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
  return json_(scrivi_(p));
}

function scrivi_(p) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (p.azione === 'aggiungi' || p.azione === 'modifica') return salva_(p);
    if (p.azione === 'elimina') return elimina_(p);
    if (p.azione === 'spese') return salvaSpese_(p.voci || []);
    if (p.azione === 'eliminaSpesa') return eliminaSpesa_(p.id);
    if (p.azione === 'scontrino') return scontrino_(p);
    return { errore: 'Azione sconosciuta' };
  } catch (err) {
    return { errore: String(err && err.message || err) };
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
  // divisione dei costi: si scrive solo se arriva (il modulo a mano non la manda)
  [['consumoEur', 'Spesa consumo (€)'], ['fissiEur', 'Quote fisse (€)'], ['imposteEur', 'Imposte (€)'], ['altroEur', 'Altre voci (€)']]
    .forEach(([k, n]) => { if (b[k] !== undefined) set(n, b[k] === null || b[k] === '' ? '' : Number(b[k])); });
  ['Dal', 'Al', 'Scadenza', 'Pagata il'].forEach(n => { const c = f.c(n); if (c) f.sh.getRange(row, c).setNumberFormat('dd/mm/yyyy'); });
  const cU = f.c('€ per unità'), cI = f.c('Consumo'), cF = f.c('Importo (€)');
  if (cU && cI && cF) {
    const I = f.sh.getRange(row, cI).getA1Notation(), F = f.sh.getRange(row, cF).getA1Notation();
    f.sh.getRange(row, cU).setFormula('=IF(OR(' + I + '="",' + I + '=0),"",' + F + '/' + I + ')');
  }
  const link = p.link || salvaFile_(p.file, id);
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

// ---------------------------------------------------------------------------
// Cruscotto da computer: la stessa app, aperta dal browser col tuo account Google.
// Va pubblicato con un secondo deployment: App web, Esegui come "Me",
// Chi ha accesso "Solo io". Il file HTML si chiama "Cruscotto".

function proprietario_() {
  const chi = Session.getActiveUser().getEmail();
  return !!chi && chi === Session.getEffectiveUser().getEmail();
}

function cruscottoPagina_() {
  if (!proprietario_()) {
    return HtmlService.createHtmlOutput('<p style="font:16px sans-serif;padding:24px">Accesso riservato.</p>');
  }
  return HtmlService.createHtmlOutputFromFile('Cruscotto')
    .setTitle('Le mie bollette')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// Chiamata dalla pagina del cruscotto (google.script.run): fa le stesse cose
// che l'app fa con la chiave, ma solo per il proprietario.
function cruscotto(req) {
  if (!proprietario_()) return JSON.stringify({ errore: 'Accesso riservato' });
  req = req || {};
  let out;
  if (req.metodo === 'POST') out = scrivi_(req.corpo || {});
  else if (req.azione === 'paga' || req.azione === 'annulla') out = paga_(req);
  else if (req.azione === 'pdf') out = pdf_(req.id);
  else out = elenco_();
  return JSON.stringify(out);
}

// ---------------------------------------------------------------------------
// Lettura automatica dei PDF (senza IA).
// Ogni ora lo script guarda la cartella "PDF": se trova un PDF che non è ancora
// collegato a una riga del foglio, ne legge il testo e cerca le voci che ARERA
// rende obbligatorie in tutte le bollette di luce e gas ("Quanto pago",
// "Quando scade", periodo, "Quota consumi"), più le regole per l'acqua ASET.
// Se trova tutto aggiunge la riga; altrimenti segna il PDF nella scheda
// "Da controllare" e la bolletta si inserisce a mano dall'app.
//
// Per attivarla: esegui UNA volta la funzione "attivaLetturaAutomatica".

function attivaLetturaAutomatica() {
  // i PDF già presenti oggi non vanno riletti
  const fatti = {};
  const it = cartellaPdf_().getFiles();
  while (it.hasNext()) fatti[it.next().getId()] = 1;
  PropertiesService.getScriptProperties().setProperty('pdfLetti', JSON.stringify(Object.keys(fatti)));
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'controllaPdf').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('controllaPdf').timeBased().everyHours(1).create();
  Logger.log('Lettura automatica attiva: controllo ogni ora. PDF già presenti: ' + Object.keys(fatti).length);
}

function controllaPdf() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const props = PropertiesService.getScriptProperties();
    const letti = JSON.parse(props.getProperty('pdfLetti') || '[]');
    const f = foglio_();
    const cP = f.c('File PDF');
    const collegati = {};
    if (cP && f.sh.getLastRow() > 1) {
      f.sh.getRange(2, cP, f.sh.getLastRow() - 1, 1).getFormulas().forEach(r => {
        const m = String(r[0]).match(/\/d\/([\w-]{20,})/); if (m) collegati[m[1]] = 1;
      });
    }
    const it = cartellaPdf_().getFiles();
    let n = 0;
    while (it.hasNext() && n < 5) {
      const file = it.next(), id = file.getId();
      if (collegati[id] || letti.indexOf(id) >= 0) continue;
      if (file.getMimeType() !== 'application/pdf') continue;
      n++;
      letti.push(id);
      props.setProperty('pdfLetti', JSON.stringify(letti));
      const link = 'https://drive.google.com/file/d/' + id + '/view';
      let dati;
      try { dati = leggiBolletta_(testoPdf_(file)); } catch (err) { daControllare_(file, link, 'Non riesco a leggere il testo: ' + err.message); continue; }
      const manca = ['tipo', 'importo', 'dal', 'al'].filter(k => !dati[k]);
      if (manca.length) { daControllare_(file, link, 'Non trovati: ' + manca.join(', ')); continue; }
      if (giaPresente_(f, dati)) { daControllare_(file, link, 'Sembra già nel foglio (stesso tipo, periodo e importo)'); continue; }
      if (!dati.fornitura) dati.fornitura = indirizzoUsuale_(f);
      lock.releaseLock();
      const r = scrivi_({ azione: 'aggiungi', bolletta: dati, link: link });
      lock.tryLock(10000);
      if (r.ok) {
        try { file.setName(r.id + '.pdf'); } catch (e) { }
        aggiornaConsumi_(dati);
      } else daControllare_(file, link, r.errore || 'Errore nel salvataggio');
    }
  } finally {
    try { lock.releaseLock(); } catch (e) { }
  }
}

// Converte il PDF in un documento Google temporaneo per leggerne il testo.
function testoPdf_(file) {
  let docId;
  if (typeof Drive !== 'undefined' && Drive.Files && Drive.Files.create) {
    docId = Drive.Files.create({ name: 'lettura-bolletta-temp', mimeType: MimeType.GOOGLE_DOCS }, file.getBlob(), { ocrLanguage: 'it' }).id;
  } else {
    const b = 'bollette' + Date.now();
    const meta = JSON.stringify({ name: 'lettura-bolletta-temp', mimeType: 'application/vnd.google-apps.document' });
    const payload = Utilities.newBlob('--' + b + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + meta + '\r\n--' + b + '\r\nContent-Type: application/pdf\r\n\r\n').getBytes()
      .concat(file.getBlob().getBytes())
      .concat(Utilities.newBlob('\r\n--' + b + '--').getBytes());
    const res = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&ocrLanguage=it', {
      method: 'post', contentType: 'multipart/related; boundary=' + b, payload: payload,
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true
    });
    if (res.getResponseCode() >= 300) throw new Error('Drive ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 200));
    docId = JSON.parse(res.getContentText()).id;
  }
  try { return DocumentApp.openById(docId).getBody().getText(); }
  finally { DriveApp.getFileById(docId).setTrashed(true); }
}

function daControllare_(file, link, motivo) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName('Da controllare');
  if (!sh) { sh = ss.insertSheet('Da controllare'); sh.appendRow(['Quando', 'File', 'Motivo']); sh.setFrozenRows(1); }
  sh.appendRow([new Date(), '', motivo]);
  sh.getRange(sh.getLastRow(), 2).setFormula('=HYPERLINK("' + link + '","' + String(file.getName()).replace(/"/g, "'") + '")');
}

function giaPresente_(f, d) {
  const v = f.sh.getDataRange().getValues(); v.shift();
  const iso = x => (x instanceof Date) ? Utilities.formatDate(x, 'Europe/Rome', 'yyyy-MM-dd') : '';
  return v.some(r => String(r[f.c('Tipo') - 1]).toLowerCase() === d.tipo && iso(r[f.c('Dal') - 1]) === d.dal &&
    Math.abs(Number(r[f.c('Importo (€)') - 1]) - d.importo) < 0.01);
}

function indirizzoUsuale_(f) {
  const c = f.c('Indirizzo'); if (!c || f.sh.getLastRow() < 2) return '';
  const conta = {};
  f.sh.getRange(2, c, f.sh.getLastRow() - 1, 1).getValues().forEach(r => { const x = String(r[0]).trim(); if (x) conta[x] = (conta[x] || 0) + 1; });
  return Object.keys(conta).sort((a, b) => conta[b] - conta[a])[0] || '';
}

// Scrive nella scheda "Consumi mensili" il dettaglio mese per mese trovato nella bolletta.
function aggiornaConsumi_(d) {
  if (!d.mesi || !d.mesi.length) return;
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Consumi mensili');
  if (!sh) return;
  const v = sh.getDataRange().getValues();
  const head = v[0].map(h => String(h).toLowerCase());
  const c = t => head.findIndex(h => h.indexOf(t) === 0) + 1;
  const righe = {};
  v.forEach((r, i) => { if (i) righe[String(r[0]).trim()] = i + 1; });
  d.mesi.forEach(m => {
    let row = righe[m.mese];
    if (!row) { row = sh.getLastRow() + 1; sh.getRange(row, 1).setValue("'" + m.mese); righe[m.mese] = row; }
    const set = (t, x) => { const col = c(t); if (col && x !== null && x !== undefined) sh.getRange(row, col).setValue(x); };
    if (d.tipo === 'luce') { set('luce f1', m.f1); set('luce f2', m.f2); set('luce f3', m.f3); set('luce tot', m.tot); set('picco', m.picco); }
    if (d.tipo === 'gas') set('gas', m.tot);
  });
  if (sh.getLastRow() > 2) sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).sort(1);
}

// Il cuore: dal testo della bolletta ai dati della riga. Nessuna IA, solo regole.
function leggiBolletta_(testo) {
  const T = String(testo).replace(/ /g, ' ').replace(/[ \t]+/g, ' ');
  const num = s => Number(String(s).replace(/\s/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
  const iso = s => { const m = String(s).match(/(\d{2})[\/.](\d{2})[\/.](\d{4})/); return m ? m[3] + '-' + m[2] + '-' + m[1] : ''; };
  const primo = (res) => { for (const re of res) { const m = T.match(re); if (m) return m; } return null; };
  const D = '(\\d{2}[\\/.]\\d{2}[\\/.]\\d{4})', E = '(\\d{1,3}(?:\\.\\d{3})*,\\d{2})';
  const out = { pagata: false };

  // tipo
  const intest = T.match(/spesa per (?:il |l'|l’)\s*(GAS NATURALE|ENERGIA ELETTRICA)/i);
  if (/servizio idrico|acqua potabile|acquedotto/i.test(T) && !intest) out.tipo = 'acqua';
  else if (intest) out.tipo = /GAS/i.test(intest[1]) ? 'gas' : 'luce';
  else {
    const kwh = (T.match(/kWh/g) || []).length, smc = (T.match(/Smc/g) || []).length;
    if (kwh || smc) out.tipo = kwh >= smc ? 'luce' : 'gas';
  }

  // fornitore
  const FORN = ['Enel Energia', 'Servizio Elettrico Nazionale', 'Estra', 'ASET', 'Hera', 'A2A', 'Edison', 'Iren', 'Plenitude', 'Eni gas e luce', 'Sorgenia', 'Acea', 'Engie', 'Illumia', 'Octopus', 'Iberdrola', 'Duferco', 'Wekiwi', 'Pulsee', 'NeN', 'Marche Multiservizi', 'Agsm', 'Dolomiti Energia', 'E.ON', 'Alperia', 'Axpo'];
  const testa = T.slice(0, 2500).toLowerCase();
  out.fornitore = FORN.filter(x => testa.indexOf(x.toLowerCase()) >= 0).sort((a, b) => testa.indexOf(a.toLowerCase()) - testa.indexOf(b.toLowerCase()))[0] || '';

  // importo
  let m = primo([new RegExp('Quanto pago[^?]{0,40}\\?\\s*' + E), new RegExp('TOTALE DA PAGARE\\s*€?\\s*' + E, 'i'), new RegExp('Totale da pagare\\s*€?\\s*' + E, 'i'), new RegExp('Totale (?:della )?bolletta\\s*€?\\s*' + E, 'i')]);
  if (m) out.importo = num(m[1]);

  // scadenza
  m = primo([new RegExp('Quando scade\\?\\s*' + D, 'i'), new RegExp('[Ee]ntro (?:il|quando)[^\\d]{0,40}' + D), new RegExp('[Ss]cadenza[^\\d]{0,30}' + D), new RegExp('€\\s*' + E + '\\s+' + D)]);
  if (m) out.scadenza = iso(m[m.length - 1]);

  // periodo: i mesi dell'intestazione ("Periodo OTT. 2026 - NOV. 2026") fanno fede;
  // le date precise si prendono solo se cadono in quei mesi
  const MESI = { GEN: 1, FEB: 2, MAR: 3, APR: 4, MAG: 5, GIU: 6, LUG: 7, AGO: 8, SET: 9, OTT: 10, NOV: 11, DIC: 12 };
  let hDal = '', hAl = '';
  const p = T.match(/Periodo:?\s*([A-Za-z]{3})\.?\s*(\d{4})\s*-\s*([A-Za-z]{3})\.?\s*(\d{4})/);
  if (p && MESI[p[1].toUpperCase()] && MESI[p[3].toUpperCase()]) {
    const a = MESI[p[1].toUpperCase()], z = MESI[p[3].toUpperCase()];
    hDal = p[2] + '-' + String(a).padStart(2, '0') + '-01';
    hAl = p[4] + '-' + String(z).padStart(2, '0') + '-' + String(new Date(Number(p[4]), z, 0).getDate()).padStart(2, '0');
  }
  const cand = [];
  [new RegExp('Valori applicati nel periodo\\s*' + D + '\\s*-\\s*' + D, 'g'), new RegExp('Periodo di fatturazione:?\\s*' + D + '\\s*-\\s*' + D, 'gi'),
   new RegExp('Consumo (?:rilevato|fatturato) \\(dal ' + D + ' al ' + D, 'gi'), new RegExp('[Pp]eriodo (?:di riferimento )?dal ' + D + ' al ' + D, 'g')]
    .forEach(re => { let x; while ((x = re.exec(T))) cand.push([iso(x[1]), iso(x[2])]); });
  const buono = hDal ? cand.find(c => c[0].slice(0, 7) === hDal.slice(0, 7) && c[1].slice(0, 7) === hAl.slice(0, 7)) : cand[0];
  if (buono) { out.dal = buono[0]; out.al = buono[1]; }
  else if (hDal) { out.dal = hDal; out.al = hAl; }
  // la scadenza deve venire dopo la fine del periodo, altrimenti è un'altra data
  if (out.scadenza && out.al && out.scadenza < out.al) delete out.scadenza;

  // consumo
  if (out.tipo === 'acqua') {
    m = primo([/Totale Consumi Fatturati:?\s*([\d.,]+)\s*mc/i, /Consumo effettivo del periodo:?\s*([\d.,]+)\s*mc/i]);
    if (m) { out.consumo = num(m[1]); out.unita = 'm³'; }
  } else {
    m = primo([/Quota consumi\s*([\d.,]+)\s*(kWh|Smc)/i, /Consumo del periodo\s*([\d.,]+)\s*(kWh|Smc)/i, /Consumo fatturato[^\d]{0,60}([\d.,]+)\s*(kWh|Smc)/i]);
    if (m) { out.consumo = num(m[1]); out.unita = /kwh/i.test(m[2]) ? 'kWh' : 'Smc'; }
  }

  // lettura reale o stimata
  const st = T.match(/di cui\s*([\d.,]+)\s*(?:kWh|Smc|mc)\s*stimat/i);
  if (/Consumi\s+Stimati\s+nel periodo/i.test(T) || (st && out.consumo && num(st[1]) > out.consumo / 2)) out.lettura = 'stimata';
  else if (out.consumo != null) out.lettura = 'reale';

  // note
  const note = [];
  const fatt = T.match(/fattura(?: elettronica)?\s*(?:n\.?|no)\s*([\w\/.-]+)\s*del\s*(\d{2}\/\d{2}\/\d{4})/i);
  if (fatt) note.push('Fattura ' + fatt[1] + ' del ' + fatt[2]);
  if (/addebit\w* automatic|addebitat\w* .{0,20}c\/c|domiciliazione/i.test(T)) note.push('Addebito automatico in conto');
  note.push('Letta in automatico dal PDF');
  out.note = note.join('. ') + '.';

  // scontrino (luce e gas, formato ARERA): consumo, quote fisse, imposte, altro = resto
  if (out.tipo === 'luce' || out.tipo === 'gas') {
    const voce = re => { const x = T.match(new RegExp(re + '[^\\d€]{0,80}?(-?\\s?' + E.slice(1, -1) + ')\\s*€')); return x ? num(x[1]) : null; };
    const c = voce('QUOTA (?:PER )?CONSUMI'), q = voce('QUOTA FISSA(?: E QUOTA POTENZA)?'), i = voce('(?:ACCISE|IMPOSTE) E IVA');
    if (c != null && q != null && i != null && out.importo) {
      out.consumoEur = c; out.fissiEur = q; out.imposteEur = i;
      out.altroEur = Math.round((out.importo - c - q - i) * 100) / 100 || 0;
    }
  }

  out.mesi = mesiBolletta_(T, out.tipo);
  return out;
}

// Il grafico "Consumi degli ultimi 18 mesi" (luce per fasce, gas in Smc) e i picchi di potenza.
function mesiBolletta_(T, tipo) {
  const ME = { gen: 1, feb: 2, mar: 3, apr: 4, mag: 5, giu: 6, lug: 7, ago: 8, set: 9, ott: 10, nov: 11, dic: 12 };
  const i0 = T.search(/ultimi 18 mesi/i);
  if (i0 < 0 || (tipo !== 'luce' && tipo !== 'gas')) return [];
  const resto = T.slice(i0);
  const iT = resto.search(/Tipologia lettura/i);
  if (iT < 0) return [];
  const mesi = [];
  const re = /\b(Gen|Feb|Mar|Apr|Mag|Giu|Lug|Ago|Set|Ott|Nov|Dic)\s*(20\d\d)\b/g;
  let m;
  const testaMesi = resto.slice(0, iT);
  while ((m = re.exec(testaMesi))) mesi.push(m[2] + '-' + String(ME[m[1].toLowerCase()]).padStart(2, '0'));
  if (!mesi.length) return [];
  const dopo = resto.slice(iT, iT + 1500);
  const nums = s => (s.match(/-|\d+(?:[.,]\d+)?/g) || []).map(x => x === '-' ? null : Number(x.replace(',', '.')));
  const out = mesi.map(x => ({ mese: x, f1: null, f2: null, f3: null, tot: null, picco: null }));
  if (tipo === 'luce') {
    const f = dopo.match(/F1((?:\s+(?:-|\d+))+)\s*F2((?:\s+(?:-|\d+))+)\s*F3((?:\s+(?:-|\d+))+)/);
    if (!f) return [];
    const a = nums(f[1]), b = nums(f[2]), c = nums(f[3]);
    if (a.length !== mesi.length || b.length !== mesi.length || c.length !== mesi.length) return [];
    out.forEach((o, i) => { o.f1 = a[i]; o.f2 = b[i]; o.f3 = c[i]; o.tot = (a[i] == null && b[i] == null && c[i] == null) ? null : (a[i] || 0) + (b[i] || 0) + (c[i] || 0); });
    const p = T.match(/Potenza mensile prelevata[\s\S]{0,300}?((?:(?:GEN|FEB|MAR|APR|MAG|GIU|LUG|AGO|SET|OTT|NOV|DIC) \d{2}\s+)+)([\d.,\s]+)/i);
    if (p) {
      const pm = p[1].trim().split(/\s+(?=[A-Z]{3} )/).map(s => { const q = s.trim().split(/\s+/); return '20' + q[1] + '-' + String(ME[q[0].toLowerCase()]).padStart(2, '0'); });
      const pv = (p[2].match(/\d+(?:[.,]\d+)?/g) || []).map(x => Number(x.replace(',', '.')));
      pm.forEach((k, i) => { const o = out.find(x => x.mese === k); if (o && pv[i] != null) o.picco = pv[i]; });
    }
  } else {
    const g = dopo.match(/Smc((?:\s+(?:-|\d+))+)/);
    if (!g) return [];
    const v = nums(g[1]).slice(-mesi.length);
    if (v.length !== mesi.length) return [];
    out.forEach((o, i) => { o.tot = v[i]; });
  }
  return out.filter(o => o.tot != null);
}


// ---------------------------------------------------------------------------
// Dalla versione 3.0: il foglio "Spese".
// Una riga per movimento (spesa divisa o pagamento tra voi due).
// L'app legge e scrive le righe per nome di colonna, quindi l'ordine delle
// colonne si può cambiare a mano senza rompere niente.

const SPESE_DATE_ = ['Data'];

function fogliSpese_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Spese');
  if (!sh) throw new Error('Nel file manca il foglio "Spese"');
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(h => String(h).trim());
  return { sh: sh, head: head };
}

function spese_() {
  const f = fogliSpese_();
  const n = f.sh.getLastRow() - 1;
  const out = [];
  if (n > 0) {
    const v = f.sh.getRange(2, 1, n, f.head.length).getValues();
    v.forEach(r => {
      if (String(r[0]).trim() === '') return;
      const o = {};
      f.head.forEach((h, i) => {
        let x = r[i];
        if (x instanceof Date) x = Utilities.formatDate(x, 'Europe/Rome', 'yyyy-MM-dd');
        o[h] = x;
      });
      out.push(o);
    });
  }
  return { aggiornato: new Date().toISOString(), spese: out, app: app_() };
}

// Salva una o più righe: se l'ID c'è già la riga viene sostituita, altrimenti aggiunta in fondo.
function salvaSpese_(voci) {
  const f = fogliSpese_();
  const cId = f.head.indexOf('ID');
  if (cId < 0) return { errore: 'Colonna ID non trovata nel foglio Spese' };
  const n = Math.max(f.sh.getLastRow() - 1, 0);
  const ids = n ? f.sh.getRange(2, cId + 1, n, 1).getValues().map(r => String(r[0])) : [];
  let last = f.sh.getLastRow();
  voci.forEach(o => {
    if (!o || !o.ID) return;
    const row = f.head.map(h => {
      const x = o[h];
      if (x === undefined || x === null) return '';
      if (SPESE_DATE_.indexOf(h) >= 0) return data_(x) || '';
      return x;
    });
    const i = ids.indexOf(String(o.ID));
    if (i >= 0) {
      // le colonne che l'app non manda (per esempio "Scontrino") restano come sono
      const prima = f.sh.getRange(i + 2, 1, 1, row.length).getValues()[0];
      f.head.forEach((h, k) => { if (o[h] === undefined) row[k] = prima[k]; });
      f.sh.getRange(i + 2, 1, 1, row.length).setValues([row]);
    } else {
      last++;
      f.sh.getRange(last, 1, 1, row.length).setValues([row]);
      ids.push(String(o.ID));
    }
  });
  return { ok: true };
}

function eliminaSpesa_(id) {
  const f = fogliSpese_();
  const n = Math.max(f.sh.getLastRow() - 1, 0);
  if (!n) return { errore: 'Spesa non trovata' };
  const ids = f.sh.getRange(2, f.head.indexOf('ID') + 1, n, 1).getValues().map(r => String(r[0]));
  const i = ids.indexOf(String(id || ''));
  if (i < 0) return { errore: 'Spesa non trovata nel foglio' };
  f.sh.deleteRow(i + 2);
  return { ok: true };
}


// ---------------------------------------------------------------------------
// Dalla versione 4.2: la foto dello scontrino.
// L'app manda la foto (già rimpicciolita) e lo script la salva nella cartella
// "Scontrini" accanto al foglio; il link finisce nella colonna "Scontrino"
// della spesa (la colonna viene aggiunta da sola la prima volta).

function cartellaScontrini_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const padri = DriveApp.getFileById(ss.getId()).getParents();
  const padre = padri.hasNext() ? padri.next() : DriveApp.getRootFolder();
  const it = padre.getFoldersByName('Scontrini');
  return it.hasNext() ? it.next() : padre.createFolder('Scontrini');
}

function scontrino_(p) {
  if (!p.id || !p.dati) return { errore: 'Foto mancante' };
  const f = fogliSpese_();
  let c = f.head.indexOf('Scontrino');
  if (c < 0) {
    c = f.head.length;
    f.sh.getRange(1, c + 1).setValue('Scontrino');
    f.head.push('Scontrino');
  }
  const n = Math.max(f.sh.getLastRow() - 1, 0);
  const ids = n ? f.sh.getRange(2, f.head.indexOf('ID') + 1, n, 1).getValues().map(r => String(r[0])) : [];
  const i = ids.indexOf(String(p.id));
  if (i < 0) return { errore: 'Spesa non trovata nel foglio' };
  const riga = f.sh.getRange(i + 2, 1, 1, f.head.length).getValues()[0];
  let data = riga[f.head.indexOf('Data')];
  if (data instanceof Date) data = Utilities.formatDate(data, 'Europe/Rome', 'yyyy-MM-dd');
  const descr = String(riga[f.head.indexOf('Descrizione')] || 'Spesa').replace(/[\\/:*?"<>|]+/g, ' ').trim();
  const nome = (String(data || '').slice(0, 10) + ' ' + descr).trim() + '.jpg';
  const blob = Utilities.newBlob(Utilities.base64Decode(p.dati), p.tipo || 'image/jpeg', nome);
  const file = cartellaScontrini_().createFile(blob);
  const link = file.getUrl();
  f.sh.getRange(i + 2, c + 1).setValue(link);
  return { ok: true, link: link };
}
