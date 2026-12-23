# A · Simulazione continua

| Campo | Valore |
|---|---|
| Data | 22 dicembre 2026 |
| Ramo | `master` |
| Revisione di partenza | `89bb9a20453d44657af8d9c325753fb1459e6d7d` |
| Contratto di partenza | [Contratto tecnico](../contratto.md) nella copia di lavoro, SHA-256 `23c6ee03461e8a8d2b4f8b6e4105550d246467ab747fce56e66f300fa2f9c10c`. F0 era già presente come modifiche locali. |
| Passo | Movimento, collisioni, campionamento, controller e misure |
| Stato | Bloccato sul collegamento al runtime comune. Prova di uscita A superata. |

Letti il [piano](../README.md), il [resoconto F0](F0.md) e le schede [G02](../ghiaccio_sottile.md), [G05](../gran_premio.md), [G06](../tutti_in_foto.md) e [G08](../uno_contro_tutti.md). Prima voce di resoconto per A.

## Consegna nei percorsi di A

- [Server](../../../src/arcade/arena/index.ts). `ArenaClock` separa il tempo attivo dall’ultimo passo intero, recupera tutti i passi da 50 ms e comprende il passo alla scadenza. La sessione chiama `advanceTo` prima di comandi e transizioni. Può fermare il recupero dal callback di un passo che chiude il gioco. `ArenaMoves` valida e normalizza il comando con zona morta 0,12. Usa l’ultimo comando ricevuto prima del passo e applica zero a 350 ms esatti. La sessione chiama `clear(id)` alla disconnessione e `clear()` in pausa o a cambio manche.
- [Dischi](../../../src/arcade/arena/discs.ts). `advanceArenaDiscs`, `resolveArenaDiscs` e `limitArenaSpeed` lavorano su dischi di massa uguale in ordine iniziale. Si separano di metà della penetrazione, con impulso solo in avvicinamento. A centri coincidenti il primo del roster va verso sinistra. Il movimento si suddivide quando lo spostamento massimo per disco eccede il raggio minimo, così lo spostamento relativo è limitato a un diametro minimo per suddivisione. La scheda imposta restituzione e limite di velocità e gestisce forze, bordi e punteggio.
- [Campionamento](../../../src/arcade/arena/clock.ts) e [timer](../../../src/arcade/arena/wake.ts). `ArenaSnapshots` conserva la copia dell’ultimo campione pubblico con il suo tempo di simulazione, a distanza di almeno 100 ms. `ArenaWakeTimer` gestisce un solo risveglio in memoria, annullabile con `schedule(null)`. L’adattatore del runtime deve avviarlo e ricalcolarlo durante la fase attiva e annullarlo alla pausa o all’uscita.
- [Browser](../../../web/arcade/arena/index.ts). `ArenaInterpolation` accetta campioni di posizioni con ID e li interpola con 100 ms di ritardo. Al cambio round o manche azzera la cronologia. In assenza di un campione successivo tiene l’ultimo. La modalità a movimento ridotto mostra direttamente il campione più recente. `mountArenaJoystick` usa touch con cattura, frecce e risposta grafica locale. Limita gli aggiornamenti non nulli a uno ogni 100 ms, rinnova a 150 ms e manda subito zero all’interruzione di un movimento inviato.
- [Banco A](../../../tests/arcade/arena). `arcade_arena_fixture` ha durata di 2 s e conta gli urti. Le prove iniettano definizione, controller e ingresso Worker dai soli file di test. La registrazione pubblica spetta a I.

## Verifiche

macOS arm64, Node 26.9.0, npm 11.19.1, Miniflare 5.20261216.0 e Chromium Playwright headless.

| Comando | Esito |
|---|---|
| `node --test tests/arcade/arena/arena.test.ts` | 8 passati. Due dischi collidono al passo 100 ms e ottengono un urto ciascuno, con posizioni, velocità e punteggio identici a 30 e 60 fps, con avanzamento tardivo a 1 Hz e dopo replay dei comandi. Provati limite di passo, fallback a centri coincidenti, movimento rapido, scadenza del joystick, timer e interpolazione. |
| `node tests/arcade/arena/browser.ts` | Passato. Touch e tastiera, cadenza massima di 10 Hz, zero al rilascio, pausa con nuova pressione, annullamento touch, rotazione, smontaggio e larghezze 320 e 390 px con movimento ridotto. |
| `node tests/arcade/arena/worker.ts` | Passato come riproduttore. Espulsione effettiva con WebSocket in ibernazione durante la pausa, prima e dopo due comandi. Viste e registro identici dopo la ricostruzione. Tre aggiornamenti puramente grafici hanno generato tre eventi SQL. |
| `npm test` | 87 passati. Il comando seleziona i file al primo livello di `tests/`. La suite A si esegue con il suo comando diretto. |
| `npm run test:arcade` | Passato. Dominio F0, LAN, workerd con replay e Chromium. |
| `npm run build` e `npm run cloudflare -- check` | Passati. Tipi, bundle browser e Worker in dry run. |

### Misure con 16 controller simulati

`node tests/arcade/arena/measure.ts` esegue tre round per RTT, con una disconnessione e un ripristino di Room per round. La conferma è la vista personale che contiene `lastSeq`. Il tempo a schermo è una stima del primo campione mostrato con la cadenza a 60 Hz. Il traffico è la somma dei payload JSON dei frame F0 su schermo e controller connessi.

| RTT simulato (ms) | Conferma p50 / p95 (ms) | Campione a schermo p50 / p95 (ms) | Ripristino Room p95 (ms) | Frame JSON (MB/s) |
|---:|---:|---:|---:|---:|
| 30 | 30,002 / 30,011 | 160 / 195 | 0,778 | 1,655 |
| 120 | 120,001 / 120,003 | 223 / 258 | 0,322 | 1,646 |
| 250 | 250,001 / 250,003 | 298,333 / 356,333 | 0,321 | 1,651 |

Il tempo CPU p95 per evento di Room è risultato fra 0,003 e 0,013 ms. Rimangono da misurare con l’adattatore integrato la latenza su rete reale, l’FPS effettivo, i byte sul filo, il carico SQL, la durata del ripristino Worker e la memoria dopo lo smontaggio.

## Caso minimo e ripresa

1. Eseguire `node --test tests/arcade/arena/arena.test.ts`, poi `node tests/arcade/arena/worker.ts`. Workerd richiede una porta locale effimera. Avviare la fixture virtuale, entrare in `PHASE_PLAY`, attendere tre campioni senza inviare comandi e mettere in pausa. Atteso l’accodamento dei soli eventi di gioco persistenti. Osservati tre `tick` SQL, uno per istantanea. Con un input accettato, F0 ritrasmette inoltre a tutti il campione pubblico già presente anche tra due istantanee.
2. Nel [runtime comune Worker](../../../cloudflare/match.ts), `schedule` usa la stessa scadenza `arcadeWakeAt` per l’allarme persistente e per i campioni. `tick` registra ogni avanzamento che restituisce `true`. Serve distinguere nella sessione e in Room il risveglio grafico dalla prossima scadenza di gioco. Il runtime può collegare `ArenaWakeTimer` per i campioni, conservare l’allarme per le scadenze e ricostruire i passi in base al tempo attivo degli eventi. Serve anche un riscontro personale di `lastSeq` tra campioni, così la conferma di un controller non ritrasmette le posizioni a tutti.
3. Nel [montaggio comune](../../../web/app.ts), il cambio di giocatore virtuale aggiorna la selezione prima di smontare il joystick precedente. Una cancellazione che invia zero può quindi indirizzarlo al nuovo controller o, a cambio di manche, alla nuova manche. Caso da ripetere nel banco F0 con joystick attivo: tenere una direzione, cambiare giocatore virtuale senza rilasciare e controllare il destinatario dello zero. Il callback di invio deve conservare l’identità del controller, del round e della manche che hanno aperto il gesto.
4. Dopo il collegamento comune, ripetere la stessa prova Worker aspettandosi zero eventi SQL per i soli campioni, poi verificare arresto del timer in pausa, chiusura e ripristino con gli stessi input. Ripetere le misure con l’adattatore aggiornato e passare a I il resoconto.
