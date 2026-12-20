# ZeroChiacchiere

Party game locale per 4–16 persone. Il Mac mostra la partita e riproduce le reazioni. I telefoni sono i controller. Dopo l’installazione, la partita funziona anche senza accesso a Internet.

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
3. Il primo giocatore che entra in lobby diventa l’host. Dal suo controller apre **Impostazioni partita**, sceglie quanti round giocare, il minigioco di ogni round e i tempi delle relative fasi. Può includere lo stesso minigioco più volte. Dopo aver salvato, preme **Inizia partita** quando ci sono almeno quattro giocatori connessi.
4. Al podio l’host preme **Torna in lobby** per rigiocare con i partecipanti e le impostazioni della partita precedente. Per fermare il server avviato dall'app scegli **Esci da ZeroChiacchiere** nella barra dei menu.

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

## Sputtanamento

La partita predefinita comprende un round di sei domande, con tre quiz alternati a tre sondaggi. Ci sono 20 secondi per scegliere. Il primo invio valido è definitivo. La domanda si chiude prima se tutti hanno risposto.

| Evento                                                         |      Punti |
| -------------------------------------------------------------- | ---------: |
| Risposta corretta al quiz                                      |       +150 |
| Prima risposta corretta ricevuta dal server                    |  +50 extra |
| Tre quiz corretti consecutivi, ignorando i sondaggi            | +100 extra |
| Voto per uno degli eletti nel sondaggio, inclusi i pari merito |       +120 |
| Nessuna risposta entro la scadenza                             |       −100 |

Nei sondaggi compaiono i nomi dei connessi all’apertura della domanda. Fino a sei candidati è vietato l’autovoto. Senza voti validi non ci sono eletti. Le reazioni sono disponibili nell’attesa e dopo aver risposto, con tre secondi di pausa fra invii.

Nuovi giocatori possono entrare solo in lobby. Chi perde il collegamento ha 90 secondi per riprendere la sessione dallo stesso browser. Il timer continua e il posto resta riservato. Se il gruppo scende sotto il minimo, il round termina normalmente e per ripartire servono almeno quattro connessi.

## Botta e risposta

Dopo Sputtanamento, i giocatori scrivono risposte a una frase sul telefono. Fino a cinque partecipanti competono insieme. Con più giocatori si formano duelli e, se necessario, un triello. Le risposte sono anonime fino alla rivelazione e l'autovoto è bloccato. Il tasto panico propone una risposta con metà dei punti di vittoria.

La scrittura dura 60 secondi e ogni votazione 10 secondi. Il premio base è 200 punti, con bonus per triello, votazione oltre la soglia prevista, taglia sul leader e voto alla risposta vincente. Il gruppo fino a sei giocatori gioca due tornate di scrittura, quello più numeroso una. In caso di parità il premio viene suddiviso. Le risposte assenti e i voti mancati comportano la penalità AFK.

## Galleria degli orrori

Ogni giocatore ha 120 secondi per disegnare sul telefono una frase diversa. Nella variante predefinita `duels`, l'arena, i duelli o il triello confrontano i disegni in forma anonima, con voto, punteggi e rivelazione degli autori. Ogni disegno viene mostrato con la propria frase. Sono disponibili cancella e invia, e la tela vuota è considerata una mancata risposta.

Per usare la variante `fake_titles`, modifica `games.galleria_orrori.variant` in `config.json` a server fermo. Ognuno inventa un titolo falso per un disegno altrui, poi il gruppo cerca il titolo originale. Per ogni disegno votano i giocatori diversi dall'autore del disegno e dall'autore del titolo falso. Questa scelta mantiene le risposte imparziali quando ogni giocatore scrive un solo titolo falso. I punteggi per chi indovina o inganna sono configurabili.

## Indovina la parola

A turno, ogni giocatore sceglie sul telefono una delle tre parole segrete e la disegna senza lettere o numeri. Il disegno appare in diretta sullo schermo comune. Gli altri inviano tentativi privati per 105 secondi, o finché tutti indovinano. Il primo a indovinare prende 100 punti, gli altri 50 e chi disegna prende 50 punti se qualcuno indovina. Allo scadere dei 10 secondi per la scelta, il gioco seleziona la prima parola.

## Catena di disegni

Ognuno scrive una frase. Le catene avanzano in parallelo e ogni giocatore vede solo l’ultimo contributo della catena ricevuta. Con quattro giocatori si fa un passaggio di disegno e uno di descrizione. Da cinque in su si aggiunge un altro passaggio per tipo. Si scrive in 25 secondi e si disegna in 105. Se manca un contributo si passa avanti l’ultimo disponibile. Quando nella stessa fase ci sono attività diverse, vale il tempo più lungo tra quelle assegnate.

Il gruppo vede le catene con almeno un disegno, una alla volta, poi vota la più divertente tra quelle partite dalle frasi altrui. Il premio di 150 punti va a chi ha scritto la frase iniziale ed è diviso in parti intere uguali in caso di parità.

Entrambi i minigiochi sono disponibili in **Impostazioni partita**, dove l’host può aggiungerli e regolare i tempi.

## Fabbrica del meme

In lobby ogni giocatore può caricare fino a un totale di 16 foto per la partita; le foto vengono ridotte sul telefono e rimangono nella memoria del server. Il mazzo locale è sempre disponibile. Durante il round si scrive una didascalia per l’immagine assegnata al proprio gruppo. In `games.fabbrica_meme.mode` si può scegliere `free_text` oppure `cards`, con cinque didascalie fra cui scegliere.

Fino a cinque giocatori gareggiano insieme; con gruppi più grandi si formano batterie bilanciate e votano i giocatori delle altre batterie. Nell’arena unica tutti votano, senza autovoto. Le didascalie sono anonime fino alla rivelazione. Il primo posto vale 220 punti, il secondo 100 nelle batterie di almeno quattro giocatori; in caso di parità il premio della posizione viene diviso. Si applicano i bonus di unanimità, taglia e voto vincente, oltre alle penalità AFK e zero voti. Scrittura e voto durano rispettivamente 30 e 12 secondi per impostazione predefinita.

## Preferiresti

Cinque dilemmi alternano domande standard e **La Cavia**. Nelle domande standard la maggioranza guadagna punti; una minoranza abbastanza piccola può essere premiata e il dissidente solitario riceve una penalità configurabile. Se tutti scelgono la stessa opzione non si assegnano punti. In caso di spaccatura due difensori parlano a turno, poi gli altri rivotano. Un rivoto in parità non assegna premi.

Nella Cavia un giocatore sceglie per sé e gli altri provano a indovinarlo. La cavia guadagna punti se una parte del gruppo indovina. Chi scommette può attivare **ALL-IN** prima di scegliere: la vincita base viene moltiplicata, mentre una scommessa perdente costa il premio base. I voti e le scommesse sono definitivi; le risposte mancanti comportano la penalità AFK. Se la cavia non risponde, le previsioni non assegnano punti. Nel rivoto si può scommettere di nuovo; una parità annulla le scommesse di quella fase.

## Bunny Hops

Due squadre casuali affrontano mimo, descrizione e canzoni in ordine casuale. Ogni prova prevede un turno di 60 secondi per squadra, preceduto da 10 secondi di preparazione. Un suggeritore diverso per prova vede la carta sul proprio telefono e aiuta i compagni a indovinare; usa **Indovinata**, **Passa** e, se serve, **Annulla ultima**. Le squadre controllano insieme la correttezza degli indizi. Il timer continua durante le contestazioni.

Nel mimo sono ammessi solo gesti ed espressioni, senza suoni, parole, oggetti o lettere. Nella descrizione non si pronunciano soluzione, sue parti o derivati, e non si usano gesti, suoni, traduzioni o indizi sulle lettere. Nelle canzoni si canticchia la melodia senza parole, gesti, oggetti o registrazioni. Non si mostra la carta ai compagni. Piccole variazioni equivalenti della risposta sono valide. I passaggi sono illimitati.

Per ogni prova, la squadra che indovina più carte riceve 3 punti squadra; in parità con almeno una risposta ciascuna riceve 1 punto. Una parità a zero non assegna punti. Al termine, ogni componente della squadra vincitrice riceve 300 punti individuali; la squadra sconfitta riceve 125 punti a persona se ha indovinato almeno una carta nel round. In parità ogni squadra con almeno una risposta riceve 200 punti a persona. Se entrambe sono a zero non si assegnano punti. Se alla conclusione una squadra ha meno di due giocatori connessi il round è annullato. Se il suggeritore si disconnette, un compagno connesso prende il suo posto.

I mazzi si modificano in [bunny-decks.json](./bunny-decks.json): `mimo`, `descrizione` e `suoni` sono semplici liste di stringhe. Aggiungi o rimuovi voci mantenendo il formato JSON, poi riavvia il server. Le canzoni indicano titolo e interprete solo per aiutare il suggeritore: non servono testi. I mazzi includono contenuti volgari e sessuali. Le carte non si ripetono nel round; se un mazzo si esaurisce, quel turno non propone altre carte.

## L’Infame tra Noi

Una notte, una discussione e una votazione compongono il round. I ruoli sono segreti: gli Infami si conoscono, il Guardone controlla la fazione di un altro giocatore e lo Scambiaruoli scambia i ruoli finali di due persone. Lo Scemo vince se viene giustiziato. Le azioni non inviate entro la fine della notte vengono saltate. Le informazioni del Guardone riguardano i ruoli iniziali; le vittorie dipendono dai ruoli finali.

Il numero di giustiziati e la composizione dei ruoli dipendono dai partecipanti e sono configurabili. Se c’è parità sul limite, segue un ballottaggio; un’ulteriore parità viene risolta a sorte. Senza voti iniziali validi non viene giustiziato nessuno. Chi non vota nella prima votazione riceve la penalità AFK; chi vota un Infame giustiziato ottiene il bonus Cecchino quando vincono gli innocenti.

## La Ghigliottina

La finale conclude la sequenza predefinita. Fino a sei giocatori partecipano tutti; da sette a undici accedono i primi tre, e da dodici in poi i primi quattro. I pari merito sulla soglia accedono tutti. Ogni partecipante può puntare fino al 50% del proprio punteggio positivo, arrotondato per difetto; la puntata viene scelta prima di vedere la domanda.

I finalisti rispondono allo stesso quiz: una risposta corretta assegna 300 punti base più la puntata, una risposta errata fa perdere la puntata. Gli altri puntano sulla risposta corretta di un finalista e scelgono un finalista da sabotare: il sabotaggio dimezza il suo premio base, senza modificare la puntata. Più sabotaggi sulla stessa persona non si sommano. Una puntata su un finalista che non risponde viene restituita; un finalista assente riceve la normale penalità AFK. Le puntate non inviate valgono zero. Il moltiplicatore del premio base, i limiti, i tempi e il premio sono configurabili in `games.finale`.

## Configurazione e contenuti

- Al primo avvio il server crea `config.json` da [config.default.json](./config.default.json). Modifica la copia locale a server fermo. Nella lobby vuota, **Impostazioni → Ripristina impostazioni** sullo schermo comune sovrascrive la copia e ricarica i valori iniziali. Dal controller, **Usa i valori iniziali** ripropone le impostazioni della stanza per la prossima partita.
- [deck.json](./deck.json) contiene 12 quiz, 12 sondaggi e i dilemmi di Preferiresti. Il server pesca senza ripetizioni fino a esaurimento di ciascun mazzo, anche fra rivincite. Ogni quiz ha quattro opzioni e un indice corretto da 0 a 3.
- `match.roundOrder` definisce la sequenza predefinita. L’host può aggiungere `indovina_parola` e `catena_disegni` dalle impostazioni in lobby.

## Sviluppo

Per una nuova copia servono Node.js 22.18 o successivo e npm. Installa le dipendenze con `npm ci`. Su macOS con gli strumenti da riga di comando di Xcode, `npm run build:mac` genera il launcher nella cartella del progetto. Il launcher cerca Node in `/opt/homebrew/bin` e `/usr/local/bin`. Per avviare il server direttamente in sviluppo usa `npm start` e fermalo con Ctrl+C.

- [macos.ts](./src/macos.ts) verifica i profili locali, richiede l'autorizzazione di macOS e apre il pannello Condivisione. I test simulano le operazioni che richiedono privilegi.

- [server.ts](./src/server.ts) serve le pagine e il QR e associa ciascuna connessione WebSocket al suo ruolo.
- [room.ts](./src/room.ts) gestisce i partecipanti, le scadenze, le transizioni fra round e la rivincita.
- [round.ts](./src/games/round.ts) definisce il contratto per i round a domande. [sputtanamento.ts](./src/games/sputtanamento.ts) implementa selezione, voto e punteggi. Per aggiungere un altro gioco a domande, registra il modulo nella stanza, aggiorna la validazione della configurazione e personalizza le viste. Disegno e ruoli segreti richiederanno ulteriori tipi di fase.
- [web](./web) contiene l’interfaccia in italiano, la grafica e le reazioni audio sintetizzate nel browser.

| Comando                | Verifica                                                                                      |
| ---------------------- | --------------------------------------------------------------------------------------------- |
| `npm run build`        | Controllo TypeScript e compilazione degli asset locali                                        |
| `npm test`             | Regole, punteggi, sessioni, configurazione e casi limite                                      |
| `npm run test:browser` | Partita completa con host e quattro controller Chromium, su porta e configurazione temporanee |

Per il test nel browser installa Chromium una volta con `npx playwright install chromium`. Il test stampa la cartella temporanea delle schermate. Per il quarto gioco, esegui `node tests/meme-browser.ts` dopo la build.

Vedi anche il [glossario](./GLOSSARY.md), la [decisione architetturale](./docs/adr/0001-server-locale.md) e le [regole originali](./regole.md).
