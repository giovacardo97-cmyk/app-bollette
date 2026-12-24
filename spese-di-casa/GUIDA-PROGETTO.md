# SPESE DI CASA: guida completa al progetto

Questa guida spiega com'è fatta l'app **Spese di casa**, quali sono le regole e le scelte di Giovanni, e come si continua a svilupparla. È scritta per chi la porterà avanti, persona o assistente AI (Claude, Gemini, ChatGPT, Antigravity…): con questa guida e il codice sorgente basta per lavorarci senza dover ricostruire niente.

Versione dell'app quando la guida è stata aggiornata: **4.24** (24/12/2026).

---

## 1. Cos'è

Un'app Android personale che usano Giovanni e Simona, sullo stesso conto di casa (via Sant'Orso). Serve a:

- segnare le **spese di casa divise** tra loro due, come Splitwise ma senza abbonamento, con saldo, pareggio e grafici;
- gestire le **bollette** (luce, gas, acqua, TARI): archivio, PDF, consumi, scadenze e pagamento.

I dati stanno in un **foglio Google**. L'app è solo l'interfaccia: tutto si legge e si scrive nel foglio, quindi i dati restano di Giovanni anche senza l'app.

## 2. Dove sta tutto

| Cosa | Dove |
|---|---|
| Codice sorgente | GitHub, repository privato `giovacardo97-cmyk/app-bollette`, **branch `spese-di-casa`**, cartella `spese-di-casa/` |
| Foglio dati | Google Drive, `0.COSE DI CASA/SPESE DI CASA/SPESE DI CASA` (Google Sheets) |
| Script del foglio | nel foglio: Estensioni → Apps Script (copia in `spese-di-casa/apps-script/Code.gs`) |
| APK installabili | Drive `0.COSE DI CASA/SPESE DI CASA/` (le vecchie versioni nella sottocartella `old`) e GitHub Releases (`spese-vX-N`) |
| PDF delle bollette | Drive `SPESE DI CASA/PDF` |
| Foto degli scontrini | Drive `SPESE DI CASA/Scontrini` |
| Questa guida e una copia del codice | Drive `SPESE DI CASA/PROGETTO` |

**Backup che non si tocca:** l'app vecchia **Bollette 2.2/2.3** (cartella `app/`, branch `main` dello stesso repository), la cartella Drive `0.COSE DI CASA/BOLLETTE` e il foglio "Bollette di casa". Restano com'erano, come riserva d'emergenza. Non vanno modificati, rinominati o "migliorati", a meno che Giovanni non lo chieda in modo esplicito.

## 3. Come è fatta l'app

È un'app Android "guscio": una WebView che mostra pagine HTML/JavaScript dentro l'APK.

```
spese-di-casa/
  app/build.gradle                 versione (versionName), dipendenze
  app/src/main/AndroidManifest.xml permessi, widget, avvisi
  app/src/main/java/it/casa/spese/
    MainActivity.java   WebView, scelta file e fotocamera, tasto indietro, ponti JS ↔ Android
    Avvisi.java         notifiche locali programmate (AlarmManager), riprogrammate dopo il riavvio
    SaldoWidget.java    widget per la schermata Home (saldo + tasto +)
  app/src/main/res/                icona, layout e grafica del widget
  app/src/main/assets/
    index.html      TUTTA l'app delle spese (HTML + CSS + JS in un file)
    bollette.html   l'app delle bollette (ex 2.2), aperta in un iframe nella scheda Bollette
    config.js       creato dalla build: contiene l'hash del PIN (non va scritto a mano)
    logo.webp, pdfjs/   logo e lettore PDF
  apps-script/Code.gs              script del foglio (va incollato nel foglio)
  apps-script/Cruscotto.html       pagina da computer dello script
```

- Pacchetto Android: `it.casa.spese`. Si installa accanto alla vecchia app Bollette senza sostituirla.
- Le pagine vengono servite da `https://appassets.androidplatform.net/assets/…` (WebViewAssetLoader).
- Ponti JavaScript → Android (oggetti `window.*`): `AndroidTema.imposta(scuro)`, `AndroidSchermo.orizzontale(si)`, `AndroidAvvisi.programma(json)`, `AndroidWidget.aggiorna(saldo, mese)`, `AndroidStampa.pdf(titolo, html)`, `AndroidCassa.disponibile/aperta/chiudi/leggi/scrivi/sblocca` (cassaforte e impronta). Se mancano (per esempio aprendo la pagina in un browser) l'app funziona lo stesso, senza quelle funzioni.
- `window.indietro()` gestisce il tasto indietro di Android; `window.daWidget()` apre il modulo della nuova spesa dal widget.

### Collegamento al foglio

L'app parla con il foglio tramite lo script pubblicato come **App web** (indirizzo che finisce con `/exec`) e una **chiave** segreta, che Giovanni inserisce nell'ingranaggio dell'app. La chiave è scritta solo nello script del foglio (riga `const CHIAVE = '…'`) e nel telefono: **non va mai scritta in file, chat, repository o documenti.**

Chiamate (GET con `?k=CHIAVE&azione=…`, POST con corpo JSON `{k, azione, …}`):

| Azione | Cosa fa |
|---|---|
| GET senza azione | elenco bollette + consumi + info aggiornamento (foglio `App`) |
| GET `azione=spese` | tutte le righe del foglio `Spese` + info aggiornamento |
| GET `azione=paga` / `annulla` | segna pagata (o no) una bolletta, con data |
| GET `azione=pdf` | PDF di una bolletta |
| POST `aggiungi` / `modifica` / `elimina` | bollette |
| POST `spese` (`voci:[…]`) | salva righe del foglio Spese: se l'ID esiste la sostituisce, altrimenti aggiunge. Le colonne che l'app non manda restano com'erano |
| POST `eliminaSpesa` (`id`) | elimina una riga |
| POST `scontrino` (`id, dati base64, tipo`) | salva la foto in `Scontrini` e mette il link nella colonna `Scontrino` |

### Foglio "SPESE DI CASA"

- **Spese**: una riga per spesa o per pagamento tra i due. Colonne (lette per nome, l'ordine si può cambiare): ID, Data, Descrizione, Categoria, Gruppo, Importo (€), Tipo (Spesa/Pagamento), Pagato da (Giovanni/Simona/Entrambi), A chi, Quota Giovanni (€), Quota Simona (€), Pagato Giovanni (€), Pagato Simona (€), Si ripete, Serie, Note, Fonte, Creato, Bolletta (ID della bolletta collegata), Scontrino (link).
- **Riepilogo spese**: formule e grafici (colonne mese per mese, ciambella del totale per gruppo).
- **Bollette**, **Consumi mensili**: come nella vecchia app.
- **App**: B1 versione (testo, es. `'4.22`), B2 link all'APK su Drive, B3 note. Quando la versione qui è più alta di quella installata, l'app propone l'aggiornamento.
- Lingua del foglio italiana: nelle formule si usa `;` e la virgola decimale.
- Stile dei fogli voluto da Giovanni: come il suo file "KOV" (intestazioni gialle `#FFD965`, cornici nere spesse, celle colorate, tendine a scelta).

## 4. Funzioni dell'app (versione 4.24)

- **Spese**: lista per mese (il totale del mese esclude l'affitto, il tasto "con affitto/senza affitto" lo include ed è ricordato), ricerca, filtri per gruppo, note visibili, ricorrenti (l'ultima di una serie genera le successive con ID fissi).
- **Saldo** in alto, in un riquadro colorato su una riga: rosso se deve chi usa il telefono, verde se deve l'altro. Toccandolo si apre la pagina Saldi. Dentro c'è il tasto **Pareggia**, che registra il pagamento che azzera i conti.
- **Aggiungi spesa** in stile Splitwise: di base "pagato da me, a metà", scorciatoie "Giovi, a metà / Simo, a metà / A mano", importi esatti o percentuali, data, ripetizione, note, **foto dello scontrino** (icona fotocamera accanto all'importo), **categoria proposta** dalle spese passate.
- **Senza rete**: la spesa resta nel telefono con l'etichetta "da inviare" e parte da sola quando il foglio risponde (coda in localStorage `codaSpese`).
- **Bollette da pagare** in cima alle spese finché non si tocca "Pagata". "Pagata" apre la divisione e salva la spesa collegata (colonna Bolletta), segnando pagata anche la bolletta.
- **Bollette da controllare**: bollette pagate senza spesa collegata, o con importo diverso ("Aggiungi la spesa" / "Ignora").
- **Grafici**: riquadro del mese con interruttori Affitto/Bollette, andamento mese per mese, per categoria, chi ha pagato, **PDF dell'anno** (servizio di stampa di Android → «Salva come PDF»).
- **Avvisi alle 9**: 3 giorni prima della scadenza di ogni bolletta non pagata e il 15 di ogni mese (affitto, saldo, bollette da pagare).
- **Widget** per la schermata Home: saldo, totale del mese senza affitto, tasto + per una nuova spesa.
- **Sblocco con impronta** (dalla 4.24) a ogni apertura e dopo 1 minuto in background. Se l'impronta non va si usa il codice del telefono, dentro la stessa finestra di Android. Sui telefoni senza blocco schermo resta il **PIN** a 4 cifre dell'app (lo stesso della vecchia app; nella build c'è solo il suo hash).
- **Cassaforte** (dalla 4.24, `Cassa.java`): indirizzo e chiave dello script, cache di spese e bollette e spese da inviare sono cifrati (AES-GCM) con una chiave casuale. Quella chiave è a sua volta cifrata da una chiave del Keystore di Android, usabile solo per 30 secondi dopo l'impronta o il codice. In JavaScript `store.get/set` usa `window.AndroidCassa` per le voci in `SEGRETI`. Al primo sblocco i vecchi valori in chiaro (localStorage) vengono spostati nella cassaforte e cancellati. Widget e avvisi usano solo i loro testi, già visibili, e funzionano ad app chiusa. Se il blocco schermo del telefono viene tolto, la cassaforte si azzera: i dati restano nel foglio, ma indirizzo e chiave vanno reinseriti.
- **"Chi sei?"** al primo avvio (Giovi o Simo). Si cambia in Saldi → "Chi sei su questo dispositivo".
- **Tema chiaro/scuro**: si cambia toccando il logo.
- **Schermo protetto** (dalla 4.23, scelta di Giovanni): niente screenshot né registrazioni dello schermo, e anteprima oscurata tra le app aperte (`FLAG_SECURE` in `MainActivity`), come le app delle banche. Per chiedere modifiche grafiche si usa l'artefatto web o una foto fatta con un altro telefono.

## 5. Regole e scelte di Giovanni (da rispettare)

1. **Nomi a schermo: sempre "Giovi" e "Simo"**, mai "Giovanni"/"Simona". L'app la usano tutti e due, quindi niente seconda persona ("hai", "devi", "tu"): sempre "Giovi deve 5,30 € a Simo". Nel foglio invece restano Giovanni/Simona.
2. **Affitto**: 600 €/mese il 15, ognuno paga la sua metà (pagato da "Entrambi"). È escluso dai totali di base ovunque, con l'interruttore per includerlo.
3. **Bollette come spese**: si pagano con l'affitto del mese dopo, quindi la data proposta per "Pagata" è **il 15 del mese dopo la fine del periodo della bolletta** (campo Al), sempre modificabile. Nome della spesa: tipo + mesi del periodo, es. "Luce (feb-mar)", "Gas (gen)".
4. **Internet Casa**: 10 €/mese, pagato da Giovi, diviso a metà, ricorrente.
5. **Categorie** (nomi brevi): Spesa, Cibo, Svago, Streaming, Vestiti, Personale, Bimbi, Studio, Salute, Trasporti, Treno e bus, Bici, Benzina, Utenze, Luce, Gas, Rifiuti, Internet, più quelle di Casa e Generali. Le chiavi interne non cambiano. L'app riconosce anche i nomi vecchi.
6. **Home essenziale**: niente totale del mese grande, niente confronti o "spesa più alta", pochi numeri (mettono ansia). Ci sono solo il saldo e la lista.
7. **Stile**: font Plus Jakarta Sans, fondo grigio chiaro (scuro nel tema scuro), card bianche arrotondate, pillola di navigazione scura in basso con il "+" ad anello bianco, colori vivi (`#FFC400` giallo, `#00B386` verde, `#8B5CF6` viola, `#FF3B5C` rosso, `#0A9CFF` azzurro). Icona: casa bianca con € su fondo verde diviso in diagonale (`#00B386`/`#0B5E4A`). Prima di un cambio grafico importante, a Giovanni si mostrano 2-3 versioni da scegliere.
8. **Una sola fonte di dati: il foglio.** L'app non tiene dati suoi, a parte la cache e la coda offline.
9. **Il backup non si tocca** (vedi sezione 2).
10. **Cartella Drive ordinata**: nella cartella SPESE DI CASA restano solo l'APK in uso, il foglio, lo script, la guida e le cartelle PDF, Scontrini, PROGETTO. Le versioni vecchie e i file superati vanno in `old`.
11. **Ogni modifica all'app va portata anche nell'artefatto "Le mie spese"** (la versione web su Claude), e viceversa, finché si usa Claude. Con un altro strumento si può ignorare.
12. **Segreti**: la chiave dello script, il PIN e la password della firma non si scrivono mai da nessuna parte.

## 6. Come si fa una nuova versione

1. Modifica il codice sul branch `spese-di-casa`.
2. Aumenta la versione in **tre** punti (numeri decimali: 4.3 > 4.24 > 4.23 > 4.2):
   - `app/src/main/assets/index.html` → `const APP_VERSION = '4.xx'`
   - `app/build.gradle` → `versionName '4.xx'`
   - `.github/workflows/spese.yml` → nome della release `spese-v4.xx-…` e titolo `Spese di casa 4.xx`
3. Fai push su `spese-di-casa`. GitHub Actions (workflow "Costruisci APK Spese di casa") compila e firma l'APK e lo pubblica come pre-release (mai "latest", per non confondere la vecchia app). Il `versionCode` è il numero della build, quindi cresce da solo.
4. Scarica l'APK dalla release e caricalo nella cartella Drive SPESE DI CASA come `SpeseDiCasa-4.xx.apk`. Sposta la versione precedente in `old`.
5. Nel foglio, scheda **App**: B1 = `'4.xx` (con l'apostrofo, così resta testo), B2 = link Drive del nuovo APK, B3 = cosa cambia (con le regole di scrittura della sezione 5). Le app installate propongono l'aggiornamento al prossimo avvio.
6. Se cambia `Code.gs`: aggiorna la copia nella cartella Drive. Giovanni la incolla nel foglio (rimettendo la sua chiave alla riga `const CHIAVE`) e fa Esegui il deployment → Gestisci deployment → matita → «Nuova versione», così l'indirizzo `/exec` non cambia.
7. Aggiorna questa guida e la copia del codice nella cartella PROGETTO.

### La firma dell'APK (importante)

Android accetta un aggiornamento solo se l'APK è firmato con **la stessa chiave** della versione installata. La chiave (keystore `casa.keystore`, alias `casa`) e la sua password sono salvate come **segreti del repository GitHub** (`KEYSTORE_B64`, `KEYSTORE_PASS`), e la build le usa da sola. Quindi:

- finché si compila con GitHub Actions di questo repository, qualsiasi strumento (anche un'altra AI) può modificare il codice e fare push, e gli aggiornamenti funzionano;
- i segreti di GitHub non si possono riscaricare. Se un giorno si volesse compilare altrove (Android Studio sul computer, altra piattaforma), serve una copia del keystore e della password, tenuta da Giovanni **in un posto privato** (non nella cartella Drive condivisa). Senza la stessa chiave bisognerebbe disinstallare l'app e installarne una nuova: i dati non si perdono, perché stanno nel foglio, ma vanno reinseriti indirizzo, chiave e PIN.

### Provare senza telefono

`index.html` si può aprire in un browser (Chrome) con un server locale. Senza i ponti Android funziona tutto tranne avvisi, widget e stampa nativa. Per non toccare il foglio vero si possono simulare le risposte dello script (indirizzo `script.google.com`) con Playwright o simili.

## 7. Consigli per chi continua

- Le modifiche si fanno quasi tutte in `index.html` (spese) e `bollette.html` (bollette). Il codice Android serve solo per avvisi, widget, fotocamera e stampa.
- Prima di cambiare il formato del foglio, ricorda che lo script legge e scrive le colonne **per nome**.
- Gli ID delle spese ricorrenti sono fissi (`serie-AAAA-MM`): non cambiarli, o le spese si duplicano.
- Giovanni scrive in italiano, spesso dal telefono: risposte brevi, in italiano, con i passi pratici numerati e i link pronti.
