# Integrare e verificare una consegna arcade

[Indice degli incarichi](README.md) · [Contratto tecnico](contratto.md)

## I · Collegare un gioco per volta

> Integra il gioco indicato nel resoconto pronto per I. Segui docs/arcade/collaudo.md, mantieni invariato l’ordine predefinito e controlla i due runtime. Consegna un resoconto I con i giochi effettivamente selezionabili e le prove mancanti.

1. Verifica che il modulo rispetti la revisione F0 usata dal ramo di destinazione. Esegui i test del gioco prima della registrazione. Se manca un export, restituisci un caso minimo al proprietario. Evita import diretti fra giochi.
2. Inserisci la chiave in games di [config.default.json](../../config.default.json). Config deriva dal JSON. Per la prima integrazione usa durate fisse come da scheda, parametri interni versionati e un campo rulesVersion pari a 1. Valida in [config.ts](../../src/config.ts). Verifica loadConfig con una copia temporanea di una configurazione precedente e una con valori errati. Preserva le personalizzazioni dell’utente. Non modificare config.json locale.
3. In [match-settings.ts](../../src/match-settings.ts) aggiungi la chiave a timerLabels con oggetto vuoto per durate fisse. Da qui deriva GameId. Prova il salvataggio con seconds vuoto e il riepilogo della durata nella guida. Un futuro timer personalizzabile richiede validazione anche in parseMatchSettings, ricalcolo delle finestre e test di durata minima e massima.
4. Registra l’adattatore in games di [room.ts](../../src/room.ts). Verifica lobby, selezione ripetuta, introduzione e test. Controlla che l’elenco esplicito in [views.ts](../../web/views.ts) comprenda la nuova voce. Collega presentazione, guida e arte in [app.ts](../../web/app.ts), [game-guide.ts](../../web/game-guide.ts) e [game-art.ts](../../web/game-art.ts). Aggiungi stili confinati al gioco. Mostra le unità della scheda e il delta nella rivelazione, evitando il conteggio generico dei voti.
5. Registra la prova browser nel percorso avviato da [tests/browser.ts](../../tests/browser.ts). Usa [test-mode-browser.ts](../../tests/test-mode-browser.ts) per il test a quattro virtuali e [helpers.ts](../../tests/helpers.ts) per le partite complete. Aggiorna [regole](../../regole.md), [README](../../README.md) e, per variazioni di fase, [macchina a stati](../../state_machine.md) solo dopo la verifica.
6. Verifica una sequenza Trivia → gioco nuovo → stesso gioco → La Ghigliottina. Prova anche un ordine senza finale, ritorno in lobby e seconda partita. Il Gran Premio può occupare l’ultimo posto come normale round. Non sostituisce automaticamente La Ghigliottina.

## Comandi di verifica

Dalla radice usa Node.js 22.18 o successivo e dipendenze installate con `npm ci` in una copia nuova. Le prove specifiche dipendono dai file creati nelle sessioni di sviluppo.

| Comando | Evidenza da conservare |
|---|---|
| `node --test tests/arcade-bottino.test.ts` | Esempio G10 dopo il passo 1. Sostituisci bottino con la chiave assegnata. |
| `npm test` | Test di dominio, regressioni Room e numero di test effettivamente eseguiti |
| `npm run build` | Tipi e bundle browser locale |
| `npm run test:browser` | Scenario browser effettivamente raggiunto dal runner e vecchi giochi ancora funzionanti |
| `npm run cloudflare -- check` | Controllo del pacchetto Worker, separato dal build locale |
| `npm start` e, in una prova distinta, `npm run cloudflare -- dev` | Partita manuale sui due runtime locali. Annota indirizzo, versione e differenze osservate. |

Una compilazione non dimostra l’ibernazione. Per provarla, nel banco di test ricrea l’istanza di Match con lo stesso registro dopo un input, una pausa e una scadenza. Confronta con l’istanza mai interrotta al medesimo tempo logico. Ripeti con una partita precedente senza giochi arcade. Il piano non richiede deploy.

## Q · Matrice di accettazione

> Verifica la revisione integrata seguendo docs/arcade/collaudo.md e le prove specifiche delle schede incluse. Riporta per ciascun gioco le prove riuscite, fallite e non eseguite. Per ogni errore indica ambiente, sequenza minima, atteso e osservato. Non pubblicare.

| Scenario | Procedura | Esito richiesto |
|---|---|---|
| Limiti | 4, 5 e 16 controller indipendenti, nomi lunghi, avatar ripetuti | Identità distinguibili, squadre dispari valide, nessun controllo fuori schermo |
| Visibilità | Acquisisci messaggi di schermo e due telefoni prima e dopo una scelta segreta | Nessun dato privato altrui o sorteggio futuro nei messaggi normali |
| Tempi | Ripeti un’azione 1 ms prima, alla scadenza e 1 ms dopo, poi duplica seq e cambia stageId | Conta solo la prima azione valida, nessun doppio accredito |
| Pausa | In partita normale ferma durante un gesto, attendi oltre la vecchia deadline e riprendi | Nessun avanzamento in pausa, nessun comando bloccato alla ripresa |
| Connessione | Disconnetti giocatore, host e schermo separatamente. Rientra prima e dopo la tolleranza | Presenza, ruolo e punti coerenti. La scadenza della riconnessione continua durante la pausa |
| Test | Alterna i quattro virtuali, riavvia lo stesso gioco, avanza e torna in lobby | Nessun input residuo, nessun risultato inventato per prove saltate |
| Browser | Telefono 320 × 568 e 390 × 844, schermo 1280 × 720, rotazione, audio spento, movimento ridotto | Testi e gesti accessibili, effetti sostituibili, nessuno scroll accidentale |
| Carico | Ripeti tre round con 16 controller attivi, ritardi di andata e ritorno di 30, 120 e 250 ms e una disconnessione | Log di p50 e p95 input→conferma, fps, byte/s, eventi SQL, durata ripristino e memoria dopo lo smontaggio |
| Chiusura | Termina da host durante azione, rivelazione e classifica | Lobby pulita, zero timer residui, nessun punteggio applicato alla partita successiva |

Per la prima prova punta a 60 fps sullo schermo e almeno 30 sul telefono. A 120 ms di andata e ritorno usa come obiettivo p95 sotto 300 ms per la conferma di un comando. Misura dal gesto all’arrivo della vista che ne conferma la sequenza sullo stesso dispositivo. Riporta separatamente il tempo fino all’effetto visibile. Questi sono obiettivi da verificare. Se la latenza rende un gesto impossibile, modifica la finestra nella scheda prima di validare la nuova versione.

Blocca l’integrazione pubblica del singolo gioco per punteggio duplicato, informazione segreta esposta, round che non termina o replay divergente. Per isolare un difetto togli il gioco dalle nuove selezioni mantenendo la lettura delle partite salvate. Conserva i dati di prova anonimizzati e indica esplicitamente le verifiche che richiedono dispositivi reali.
