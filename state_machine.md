LOBBY
  └─> (per ogni gameId in match.roundOrder)
        ROUND_INTRO (roundIntroSec)
          └─> PHASE_PLAY / PHASE_WRITE / PHASE_DRAW / PHASE_NIGHT
                └─> PHASE_VOTE / PHASE_DISCUSS / PHASE_DEBATE
                      └─> PHASE_REVEAL (revealPerItemSec per esito)
                            └─> ROUND_SCOREBOARD + INTERMISSION_SHOP (se comeback.enabled)
  └─> GAME_OVER (Podio + Titoli/Premi Bastardi)