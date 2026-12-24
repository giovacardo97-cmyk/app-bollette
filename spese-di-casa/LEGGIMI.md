# SPESE DI CASA 3.2

> Guida completa e aggiornata: [GUIDA-PROGETTO.md](GUIDA-PROGETTO.md).

App Android unica per le spese divise tra Giovanni e Simona e per le bollette.
È un progetto separato: l'app **Bollette 2.2** (cartella `app/` del repository, branch `main`)
resta com'è e continua a usare il suo foglio "Bollette di casa".

- Dati: foglio Google **SPESE DI CASA**, nella cartella Drive `0.COSE DI CASA/SPESE DI CASA`.
  - foglio `Spese`: una riga per spesa o pagamento tra voi;
  - fogli `Bollette`, `Consumi mensili`, `App`: come nella 2.2.
- Schermata: `app/src/main/assets/index.html` (spese, grafici, saldi) e
  `app/src/main/assets/bollette.html` (la 2.2, aperta dentro la scheda Bollette).
- Pacchetto Android `it.casa.spese`: si installa accanto all'app Bollette, senza sostituirla.
- APK: lo costruisce `.github/workflows/spese.yml` a ogni push sul branch `spese-di-casa`
  e lo pubblica tra le Release come pre-release "Spese di casa 3.0".

## Collegare il foglio (una volta sola)

1. Apri il foglio SPESE DI CASA, poi Estensioni > Apps Script.
2. Nel file `Code.gs` segnati la riga `const CHIAVE = '...'`, poi sostituisci tutto
   con il contenuto di `apps-script/Code.gs` e rimetti la tua chiave in quella riga.
3. Salva, poi Esegui il deployment > Nuovo deployment > App web
   (Esegui come: io; Chi ha accesso: chiunque). Copia l'indirizzo che finisce con `/exec`.
4. Nell'app tocca l'ingranaggio e incolla indirizzo e chiave.
