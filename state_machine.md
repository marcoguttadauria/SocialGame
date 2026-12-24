# Stati della partita

La stanza usa gli stati definiti in [room.ts](./src/room.ts). Le attività specifiche dei minigiochi sono sottofasi interne a `PHASE_PLAY`: per le regole vedi [Regole dei giochi](./regole.md).

```text
LOBBY
  └─ avvio con almeno il minimo di giocatori connessi → ROUND_INTRO
       └─ tutti i giocatori connessi sono pronti → PHASE_PLAY
            └─ scadenza o completamento → PHASE_REVEAL (quando previsto)
                 └─ altra attività del round → PHASE_PLAY
                 └─ round concluso → ROUND_SCOREBOARD
                      ├─ altri round e minimo di connessi → FLASH (se sorteggiata) → ROUND_INTRO
                      └─ altrimenti → GAME_OVER
                           └─ ritorno in lobby → LOBBY
```

Le [sfide lampo](./regole.md#sfide-lampo) usano le sottofasi di `FLASH` per istruzioni, eventuale osservazione, gioco e risultati. Prima di aprire il round successivo la stanza ricontrolla il minimo di connessi.

[Panico totale](./regole.md#panico-totale) svolge le dieci prove e gli stacchi in una sola `PHASE_PLAY`. Il server risolve le scadenze delle prove prima dei comandi allo stesso istante. Alla chiusura del round passa a `PHASE_REVEAL` e accredita i punti una volta.

L’introduzione non ha un timer: aspetta le conferme dei giocatori connessi. Alcune sottofasi saltano la rivelazione; le altre la mostrano per la durata configurata. La classifica usa la stessa durata. Quando una rimozione porta il gruppo sotto il minimo, il round in corso termina e la partita passa al podio, senza iniziare un altro round. L’host può anche chiudere anticipatamente la partita e tornare in lobby.

Da `ROUND_INTRO` fino alla fine della partita, la perdita di un telefono o dello schermo principale sospende la fase corrente. Le scadenze restano congelate finché lo schermo e i giocatori rimasti sono collegati e l’host o lo schermo conferma la ripresa. Se resta una sola persona si entra in `GAME_OVER`. La scelta di una nuova partita riporta la stanza in `LOBBY`. In entrambi i casi il salvataggio della partita termina.

Nelle sottofasi a scelta la stanza conserva l’ultima selezione valida di ciascun giocatore e la mostra soltanto a lui. La conferma rende definitiva la scelta. Alla scadenza, prima di calcolare i risultati, la stanza registra le selezioni ancora in sospeso. Solo le risposte definitive contano per il completamento anticipato della fase.

La modalità test usa le stesse transizioni, ma consente di avviare un minigioco isolato e avanzare manualmente. Le regole di lobby e riconnessione sono nel [README](./README.md).
