# Q · Collaudo di Panico totale

| Campo | Valore |
|---|---|
| Data e revisione | 22 e 23 dicembre 2026, `master` a `89bb9a20453d44657af8d9c325753fb1459e6d7d`, con F0, G03 e I nella copia di lavoro. |
| Esito | Verificato su Pixel 9a in Wi‑Fi e in 5G via Cloudflare, e nei banchi da 16 controller. La copertura su dispositivi fisici resta parziale. |
| Ambiente del banco | Mac Apple M4, 16 GB, macOS arm64, Node 26.9.0, Playwright 1.63.0, Miniflare 5.20261216.0. |

## Dispositivo fisico e rete reale

Un Pixel 9a con Chrome 159 ha giocato un round completo sulla stessa Wi‑Fi del Mac. Tre controller automatici hanno occupato gli altri posti. Il giocatore ha ottenuto **120 punti** e ha riferito di non aver notato problemi di input o di layout. La prova non ha incluso una rotazione del telefono.

| Misura | Campioni | p50 | p95 |
|---|---:|---:|---:|
| RTT dei ping WebSocket tra Mac e Pixel, dalla lobby alla fine della prova | 173 | 23,59 ms | 195,84 ms |
| Tempo dal comando ricevuto dal proxy LAN al frame di conferma ricevuto dallo stesso proxy | 31 | 1,09 ms | 1,75 ms |

Il proxy ha osservato due connessioni WebSocket, 37 comandi e 31 conferme. I comandi comprendevano 2 tap, 6 pressioni, 26 campioni di movimento e 3 rilasci. Il banco fisico conta le sequenze confermate e non registra il motivo dei singoli rifiuti. Il tempo misurato al proxy riguarda il server locale e il proxy. Per la prova Wi‑Fi resta da misurare la latenza fra il gesto e la conferma sul telefono. [Banco Android e proxy LAN](../../../tests/arcade/panico_totale/q-physical.ts)

## Worker Cloudflare via Internet e Pixel in 5G

Il 23 dicembre il Pixel 9a con Chrome ha completato un round in rete mobile 5G, con tre controller del banco, contro il Worker Cloudflare temporaneo `socialgame-q-wan-63218a`, versione `a1b56f6b-ea04-4aee-afe3-e1d5b0682c21`. Il telefono ha ottenuto **150 punti**. Il build e il dry-run sono stati verificati prima del deploy. Il banco usa il runtime G03, registra i tempi nel browser del telefono e inoltra solo le misure allo schermo host della stanza. [Client di misura](../../../tests/arcade/panico_totale/q-wan-phone.ts) · [Worker del banco](../../../tests/arcade/panico_totale/q-wan-worker.mjs) · [Runner](../../../tests/arcade/panico_totale/q-wan.ts)

| Misura sul Pixel | Campioni | p50 | p95 |
|---|---:|---:|---:|
| RTT ping WebSocket | 29 | 55,4 ms | 244,3 ms |
| Invio del comando → frame che conferma la stessa sequenza | 48 | 66,8 ms | 265,8 ms |

Il browser ha inviato 70 comandi. I 48 con conferma osservata formano il campione di latenza. Il banco non distingue i motivi per cui gli altri comandi sono rimasti senza conferma osservata.

Durante la pausa è stata attivata la modalità aereo. Il browser ha registrato un evento `offline` e uno `online`. Il banco chiude la WebSocket quando riceve `offline`, poi il flusso di riconnessione dell’app apre una nuova WebSocket e invia `resume`. Il telefono ha recuperato **lo stesso giocatore, lo stesso round e `lastSeq` 24**. Il tempo da `offline` al primo stato personale ripristinato è stato **18,554 s**, compresi il periodo senza rete e i tentativi del client. Dalla chiusura del socket al ripristino sono passati 18,440 s. La richiesta `resume` ha ricevuto lo stato personale in **65 ms**. Lo schermo host ha continuato a mostrare il giocatore online durante l’interruzione. Il round è ripreso ed è arrivato alla rivelazione.

È una misura WAN con un solo telefono fisico, una riconnessione in pausa e un campione di 48 conferme. Dopo la prova ho chiuso la stanza e rimosso il Worker temporaneo. Il suo indirizzo ha risposto con HTTP 404 dopo la rimozione.

## Carico con 16 controller

Tre round completi per runtime, uno per ciascun RTT aggiunto. I ritardi artificiali sono simmetrici all’invio del comando e alla ricezione della conferma. Ogni round ha avuto una disconnessione con rientro durante «Riempi». Hanno contato tutti i **674 comandi per round**, 4.044 conferme in totale. Quindici giocatori hanno ottenuto 300 punti e il sedicesimo 270, dopo il tocco deliberato in «Non toccare». Il gioco si è chiuso a 53.400 ms di tempo attivo. [Banco WebSocket](../../../tests/arcade/panico_totale/q-load.ts) · [Sequenza di carico](../../../tests/arcade/panico_totale/q-scenario.ts)

| Runtime | RTT aggiunto | Conferma p50 | Conferma p95 | A schermo | Per telefono, media | In uscita dal server, totale | Comandi in ingresso |
|---|---:|---:|---:|---:|---:|---:|---:|
| LAN | 30 ms | 30,92 ms | 32,15 ms | 6.828 B/s | 7.911 B/s | 133.404 B/s | 1.715 B/s |
| Worker locale | 30 ms | 31,75 ms | 33,86 ms | 6.887 B/s | 7.968 B/s | 134.369 B/s | 1.717 B/s |
| LAN | 120 ms | 120,97 ms | 122,27 ms | 6.749 B/s | 7.833 B/s | 132.070 B/s | 1.715 B/s |
| Worker locale | 120 ms | 121,84 ms | 123,91 ms | 6.812 B/s | 7.892 B/s | 133.088 B/s | 1.717 B/s |
| LAN | 250 ms | 250,95 ms | 252,34 ms | 6.654 B/s | 7.739 B/s | 130.475 B/s | 1.718 B/s |
| Worker locale | 250 ms | 252,06 ms | 254,21 ms | 6.725 B/s | 7.806 B/s | 131.627 B/s | 1.717 B/s |

I byte sono il payload UTF-8 dei messaggi WebSocket, esclusi gli overhead di rete. A 120 ms entrambi i p95 rispettano l’obiettivo Q di 300 ms. Il Worker locale ha registrato **732 righe SQL per round** fino alla rivelazione, fra cui 674 input e 23 tick. Dopo l’espulsione durante lo stacco, la prima risposta del Worker ricostruito ha richiesto 4,21 ms, 7,11 ms e 4,04 ms rispettivamente. Questi tempi includono la richiesta locale di misura, il ripristino SQLite e la risposta. La vista comune, la revisione e le righe del registro coincidevano prima e dopo l’espulsione. [Worker di misura](../../../tests/arcade/panico_totale/q-worker.mjs)

## Browser, risposta visiva e memoria

Chromium headless su LAN, schermo 1280 × 720, telefono emulato 320 × 568 e altri 15 controller WebSocket. La cadenza `requestAnimationFrame` durante «Lava» è stata **60 fps su entrambi** i viewport in tutte le prove. Il campione visivo misura dal tocco sul pulsante direzionale al frame successivo alla conferma visibile di una traversata. Comprende i campioni necessari a compiere il gesto. La colonna del p95 qui sotto descrive solo i quattro gesti per condizione. [Banco Chromium](../../../tests/arcade/panico_totale/q-render.ts)

| RTT aggiunto | Effetto visibile p50 | Effetto visibile p95 | Heap schermo dopo lo smontaggio | Heap telefono dopo lo smontaggio |
|---|---:|---:|---:|---:|
| 30 ms | 482,1 ms | 494,4 ms | 1.809.620 B | 2.837.644 B |
| 120 ms | 582,1 ms | 582,5 ms | 1.809.620 B | 2.838.688 B |
| 250 ms | 715,4 ms | 716,1 ms | 1.809.644 B | 2.838.592 B |

Valori di heap JavaScript dopo garbage collection forzata e distacco delle due viste. La misura in lobby prima del primo montaggio era circa 0,96 MB sullo schermo e 1,89 MB sul telefono. Le tre misure successive provengono da contesti nuovi. La stabilità dopo smontaggi ripetuti nello stesso contesto resta da verificare.

## Altri esiti e prove mancanti

- **Passato.** [Tre prove Room](../../../tests/arcade/panico_totale/q-room.test.ts) con gruppi da 4, 5 e 16, comandi a −1, 0 e +1 ms dalla scadenza, duplicati, un solo accredito, rientro dell’host entro la tolleranza, scadenza durante la pausa e chiusura da host in azione, rivelazione e classifica.
- **Passato.** [Regressione Chromium G03](../../../tests/arcade/panico_totale/browser.ts) per entrambi i formati del telefono, rotazione emulata, movimento ridotto, mute, cattura annullata e isolamento delle viste. Sotto carico, i frame dello schermo erano privi di dati personali. I [test di regole](../../../tests/arcade/panico_totale/rules.test.ts) coprono anche le corsie future prima del preavviso.
- **Copertura fisica da completare.** Rotazione durante il gesto sul Pixel, un secondo dispositivo e iOS/Safari. Restano da misurare FPS e memoria del telefono fisico, gesto→conferma su Wi‑Fi, schermata comune fisica e carico con 16 dispositivi sulla stessa rete. Il carico WAN, la riconnessione WAN a gioco attivo, il traffico aggregato sul Worker remoto e i costi effettivi restano da verificare.
- **Copertura di durata da completare.** Smontaggi ripetuti nello stesso browser, disconnessione separata dello schermo fisico e nomi con colori o simboli ripetuti sullo schermo reale.

Nei profili provati non si sono osservati doppi accrediti, esposizioni delle viste personali, round senza chiusura o divergenze del replay. La valutazione resta limitata ai profili descritti.

Per ripetere il collaudo usare `node tests/arcade/panico_totale/q-load.ts`, `npm run build` seguito da `node tests/arcade/panico_totale/q-render.ts`, e `node --test tests/arcade/panico_totale/q-room.test.ts`. Per il telefono fisico, `node tests/arcade/panico_totale/q-physical.ts` stampa l’indirizzo della stanza temporanea da aprire sulla stessa Wi‑Fi.
