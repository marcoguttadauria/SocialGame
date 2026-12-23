# ZeroChiacchiere

Party game locale per 2–16 persone. **Wavelength** si gioca da 2 a 16 persone e **Alta Marea** da 2 a 8. In tre potete anche giocare a **Obiezione!**. Il Mac mostra la partita e riproduce le reazioni. I telefoni sono i controller. Dopo l’installazione, la partita funziona anche senza accesso a Internet.

## Giocare online su Cloudflare

Apri [ZeroChiacchiere su Cloudflare](https://socialgame.interpelli-cloudflare.workers.dev) e usa il valore di `HOST_PASSWORD` in `.dev.vars` per creare la partita. I giocatori entrano dal QR o dal link della lobby. Serve una connessione a Internet. Ogni stanza dura fino a 12 ore dalla creazione.

Esegui questi comandi dalla cartella del progetto con Node.js 22.18 o successivo e le dipendenze installate con `npm ci`.

| Comando | Operazione |
| --- | --- |
| `npm run cloudflare -- login` | Accedi a Cloudflare da questo computer |
| `npm run cloudflare -- up` | Compila, pubblica o aggiorna il Worker su `workers.dev` |
| `npm run cloudflare -- down` | Rimuovi il Worker dopo conferma. Elimina le partite attive e la cronologia dei deploy |
| `npm run cloudflare -- check` | Verifica il pacchetto di pubblicazione in locale |
| `npm run cloudflare -- dev` | Avvia il runtime Cloudflare in locale |

Il primo deploy genera la password host in `.dev.vars`. Conserva il file per riutilizzare la password a ogni pubblicazione. Cloudflare usa `config.default.json` per le regole della partita.

Per provare i minigiochi da solo, crea una partita e nella lobby vuota scegli **Apri modalità test**. Quattro giocatori virtuali sono controllabili dalla stessa schermata: seleziona un giocatore per vedere la sua scheda e inviare le sue risposte, anche nei giochi con ruoli segreti. Scegli un minigioco e premi **Avvia gioco scelto** per ricominciare direttamente da quello; **Avanza fase** salta l'attesa, considerando mancanti le risposte non ancora inviate. **Esci dal test** torna alla lobby vuota. La modalità è disponibile anche sul server locale e non richiede altri dispositivi.

I file statici sono serviti dalla rete Cloudflare. Un Durable Object SQLite per stanza gestisce i WebSocket e può ibernarsi mentre aspetta messaggi o scadenze. Il sito rientra nelle funzionalità di Workers Free. [Prezzi dei Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/) · [Prezzi dei file statici](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)

## Avviare una serata

Sul Mac già configurato fai doppio clic su **ZeroChiacchiere.app** nella cartella del progetto. L'app avvia il server e apre la lobby nel browser. Dall'icona del controller nella barra dei menu puoi riaprire la lobby o uscire. Lascia l'app accanto ai file di gioco. Se il primo avvio tarda per le richieste di accesso del Mac, completa le autorizzazioni e riapri ZeroChiacchiere.

1. Apri [lo schermo comune](http://127.0.0.1:3000/host) sul Mac. Se macOS chiede di accettare connessioni in ingresso, consentile per Node sulla rete locale. Un clic nella pagina abilita la riproduzione audio.
2. Collega i telefoni alla rete locale del Mac oppure alla rete Wi-Fi che il Mac crea seguendo le istruzioni qui sotto. Inquadra il QR della partita o digita l’indirizzo mostrato sotto il codice. Ogni giocatore sceglie un nome diverso.
3. Il primo giocatore che entra in lobby diventa l’host. Dal suo controller apre **Impostazioni partita**, sceglie quanti round giocare, il minigioco di ogni round e i tempi delle relative fasi. Può includere lo stesso minigioco più volte. Dopo aver salvato, preme **Inizia partita** quando la lobby ha abbastanza giocatori. In due puoi scegliere **Wavelength** e **Alta Marea**. In tre puoi aggiungere **Obiezione!**. Gli altri minigiochi richiedono almeno quattro persone. Sopra otto posti occupati, sostituisci eventuali round di **Alta Marea**.
   In **Wavelength** si avanza con le conferme dei giocatori. Puoi attivare un timer solo per il quadrante e il pronostico.
4. Al podio l’host preme **Torna in lobby** per rigiocare con i partecipanti e le impostazioni della partita precedente. Per fermare il server avviato dall'app scegli **Esci da ZeroChiacchiere** nella barra dei menu.

Il pulsante **Schermo intero** è nella barra in alto sul telefono e sullo schermo comune, anche in Edge su Mac. Su iPhone, se il browser non offre il tutto schermo nella scheda, usa **Condividi → Aggiungi alla schermata Home**, seleziona **Apri come app web** se disponibile e riapri il gioco dall’icona sulla Home.

Il gioco prova a mantenere lo schermo acceso finché la pagina è visibile. Sulla rete locale via HTTP entra in funzione al primo tocco. Se il telefono va comunque in standby, il browser o il sistema può aver limitato la funzione. In quel caso si può prolungare il blocco automatico nelle impostazioni del telefono oppure usare la partita online via HTTPS.

Durante un minigioco, **Regole** mostra le istruzioni, i tempi di ogni fase e il punteggio. Tocca una fase per approfondirla. La consultazione è personale e il tempo continua a scorrere.

Con **Pausa**, dal telefono dell’host o dallo schermo comune, fermi per tutti il timer e le azioni di gioco. Le regole restano disponibili. Con **Riprendi** si continua dal tempo rimasto. Il limite di riconnessione per chi si scollega rimane attivo.

Durante la partita, sullo schermo comune o dal telefono dell’host, scegli **Chiudi partita** e conferma con **Chiudi e torna in lobby**. Con **Annulla** si continua a giocare e il timer non si ferma. Gli altri giocatori non possono chiudere la partita.

Al ritorno in lobby, anche dopo il podio, si azzerano punti, titoli e conferme di avvio. Le foto caricate escono dal mazzo. Restano i giocatori con sessione valida, il QR e le impostazioni. L’host può modificare i round e premere **Inizia partita** senza far rientrare il gruppo. La modalità test si chiude con **Esci dal test**.

Il ruolo di host passa al primo giocatore ancora connesso quando l’host lascia la lobby o quando scade il suo tempo di riconnessione. Le stesse opzioni di partita sono disponibili su Cloudflare.

Il server tiene in memoria una sola stanza. Se lo riavvii, la partita termina e tutti devono rientrare. Usa una rete locale fidata, senza esporre la porta a Internet.

Se il Mac ha più interfacce di rete, puoi indicare l’IPv4 del Wi-Fi tramite `LAN_IP`. Per esempio, con `LAN_IP=192.168.1.9 PORT=3001 npm start` l’host si apre su `http://127.0.0.1:3001/host`. Se il QR non funziona, verifica l’indirizzo, il firewall e che il router consenta ai dispositivi di comunicare fra loro. Per provare tutto sul Mac apri [il controller](http://127.0.0.1:3000/play) in quattro profili browser separati. Schede dello stesso profilo condividono l’identità.

## Creare la rete Wi-Fi sul Mac

1. Tieni il Wi-Fi del Mac acceso e scollegato da altre reti. Dalla lobby sul Mac scegli **Rete del Mac → Crea rete offline**. Autorizza la creazione del servizio virtuale nella finestra di sistema. Se esiste già una configurazione compatibile, usa **Apri Condivisione**.
2. Nel pannello **Generali → Condivisione → Condivisione Internet** scegli **SocialGame LAN** come sorgente e **Wi-Fi** come destinazione. Imposta un nome come `ZeroChiacchiere`, sicurezza WPA2/WPA3 Personal e una password dedicata. Attiva la condivisione. Il Mac gestisce l'emissione del segnale Wi-Fi. Se scegli Ethernet come sorgente, macOS può condividere anche l'accesso a Internet.
3. Torna alla lobby. Controlla che il telefono veda la rete. L'elenco degli indirizzi si aggiorna automaticamente. Usa **Verifica rete** o scegli l'interfaccia condivisa se il Mac presenta più indirizzi. L'indirizzo del servizio virtuale 10.10.10.1 è riservato al Mac.
4. Riporta il nome e la password del Wi-Fi in **Rete del Mac** e premi **Mostra i due QR**. La password resta nel browser e il primo codice consente l'accesso alla rete. Dopo la scansione, resta collegato anche se il telefono segnala l'assenza di Internet. Scansiona il secondo QR per entrare nella partita.
5. Terminata la serata, scegli **Rete del Mac → Disattiva rete** e autorizza macOS. Il pulsante compare se la condivisione usa il servizio creato da questa installazione. L'app verifica lo stato dopo il comando. Se la rete risulta ancora attiva, disattiva Condivisione Internet in macOS. Puoi conservare il servizio per la prossima volta. Per rimuoverlo scegli **Rete del Mac → Rimuovi rete virtuale**. Se macOS impedisce la rimozione dell'ultimo servizio, l'app tenta di disattivarlo.

Il servizio su `lo0` con indirizzo `10.10.10.1/32` usa una [tecnica della community](https://arthurbrugiere.fr/blog/2026/05/macbook-air-access-point/) che dipende dalla versione di macOS. Apple documenta la [condivisione di una connessione esistente](https://support.apple.com/it-it/guide/mac-help/mchlp1540/27/mac/27). Se il Mac non emette il segnale con il servizio virtuale, puoi usare la rete locale esistente. Evita di cambiare rete a partita iniziata perché il browser conserva l’identità dei giocatori per indirizzo.

## Regole dei giochi

La [guida alle regole](./regole.md) descrive svolgimento, tempi e punteggi iniziali di ogni minigioco:

- [Sputtanamento](./regole.md#sputtanamento)
- [Trivia](./regole.md#trivia)
- [Botta e risposta](./regole.md#botta-e-risposta)
- [Galleria degli orrori](./regole.md#galleria-degli-orrori)
- [Indovina la parola](./regole.md#indovina-la-parola)
- [Catena di disegni](./regole.md#catena-di-disegni)
- [Fabbrica del meme](./regole.md#fabbrica-del-meme)
- [Alta Marea](./regole.md#alta-marea) · 2–8 giocatori · [Mazzo stampabile](./output/pdf/Alta-Marea.pdf)
- [Wavelength](./regole.md#wavelength) · 2–16 giocatori · [Carte IT, EN, ES](./wavelength.json)
- [Preferiresti](./regole.md#preferiresti)
- [Obiezione!](./regole.md#obiezione)
- [Bunny Hops](./regole.md#bunny-hops)
- [L’Infame tra Noi](./regole.md#linfame-tra-noi)
- [L’Impostore](./regole.md#limpostore)
- [La Ghigliottina](./regole.md#la-ghigliottina)

## Configurazione e contenuti

- Al primo avvio il server crea `config.json` da [config.default.json](./config.default.json). Modifica la copia locale a server fermo. Nella lobby vuota, **Impostazioni → Ripristina impostazioni** sullo schermo comune sovrascrive la copia e ricarica i valori iniziali. Dal controller, **Usa i valori iniziali** ripropone le impostazioni della stanza per la prossima partita.
- [deck.json](./deck.json) contiene 12 quiz, 12 sondaggi e i dilemmi di Preferiresti. Il server pesca senza ripetizioni fino a esaurimento di ciascun mazzo, anche fra rivincite. Ogni quiz ha quattro opzioni e un indice corretto da 0 a 3.
- [obiezione.json](./obiezione.json) contiene 40 tesi **Da bar** e 40 **Senza filtri** (18+). Ogni carta contiene una tesi (`claim`) e due spunti privati (`attack` e `defense`). In **Impostazioni partita → Obiezione!** scegli il mazzo, gli interventi, gli aiuti, il traguardo e i tempi. Apri **Giudice e squadre** per assegnare i partecipanti o lascia **Auto**.
- [impostore.json](./impostore.json) contiene 32 carte **Da bar** e 32 **Senza filtri** (18+). Ogni carta ha una categoria pubblica (`category`), una parola o frase segreta (`word`) e un elenco di risposte equivalenti (`aliases`). Aggiungi **L’Impostore** dai minigiochi in **Impostazioni partita** e scegli il mazzo, i turni e i tempi.
- `match.timers.transitionSec` imposta il conto alla rovescia prima di ogni fase di gioco successiva alla prima. Il valore predefinito è 3 secondi. In **Impostazioni partita** l’host può modificare **Conto alla rovescia tra le fasi** per tutti i minigiochi o inserire 0 per disattivarlo. La modalità test salta il conto alla rovescia.
- `match.roundOrder` definisce la sequenza predefinita: Trivia, Indovina la parola, Bunny Hops, Catena di disegni e L’Impostore. L’host può modificarla dalle impostazioni in lobby. Panico totale dura fino a 54 secondi per round.

## Sviluppo

Per sviluppare i dieci minigiochi arcade proposti, parti dal [piano di lavoro per sessioni e agenti](./docs/arcade/README.md). Include le schede di gioco, il contratto tecnico e le prove di integrazione.

Per una nuova copia servono Node.js 22.18 o successivo e npm. Installa le dipendenze con `npm ci`. Su macOS con gli strumenti da riga di comando di Xcode, `npm run build:mac` genera il launcher nella cartella del progetto. Il launcher cerca Node in `/opt/homebrew/bin` e `/usr/local/bin`. Per avviare il server direttamente in sviluppo usa `npm start` e fermalo con Ctrl+C.

- [macos.ts](./src/macos.ts) verifica i profili locali, richiede l'autorizzazione di macOS e apre il pannello Condivisione. I test simulano le operazioni che richiedono privilegi.

- [server.ts](./src/server.ts) serve le pagine e il QR e associa ciascuna connessione WebSocket al suo ruolo.
- [room.ts](./src/room.ts) gestisce i partecipanti, le scadenze, le transizioni fra round e la rivincita.
- [round.ts](./src/games/round.ts) definisce il contratto per i round a domande. [sputtanamento.ts](./src/games/sputtanamento.ts) implementa selezione, voto e punteggi. Per aggiungere un gioco, registra il modulo nella stanza, aggiorna impostazioni e validazione della configurazione e personalizza le viste e le guide.
- [web](./web) contiene l’interfaccia in italiano, la grafica e le reazioni audio sintetizzate nel browser.

| Comando                | Verifica                                                                                      |
| ---------------------- | --------------------------------------------------------------------------------------------- |
| `npm run build`        | Controllo TypeScript e compilazione degli asset locali                                        |
| `npm test`             | Regole, punteggi, sessioni, configurazione e casi limite                                      |
| `npm run test:browser` | Partita completa, chiusura anticipata e nuova partita con quattro controller Chromium, su porta e configurazione temporanee |
| `node tests/wavelength-browser.ts` | Dopo la build, verifica la lobby, la riservatezza del bersaglio e la lancetta con quattro controller e lo schermo comune |
| `node tests/obiezione-browser.ts` | Dopo la build, verifica la configurazione, gli aiuti privati e il verdetto con tre controller e lo schermo comune |
| `node tests/layout-browser.ts` | Dopo la build, verifica la lobby con 16 giocatori e i comandi su tutte le carte di Bunny Hops a 375×667 e 390×844 |

Per il test nel browser installa Chromium una volta con `npx playwright install chromium`. Il test stampa la cartella temporanea delle schermate. Per il quarto gioco, esegui `node tests/meme-browser.ts` dopo la build.

Vedi anche il [glossario](./GLOSSARY.md), la [decisione architetturale](./docs/adr/0001-server-locale.md) e le [regole dei giochi](./regole.md) e il [diagramma delle fasi](./state_machine.md).
