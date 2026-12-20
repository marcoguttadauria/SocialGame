# GAME DESIGN SPEC — Party Game Locale Scorretto (4–16 Giocatori)

## 1. Visione e Vincoli Architetturali
- **Concept:** Party game locale stile *Jackbox / Amazon Luna* per gruppi di amici giovani: tono irriverente, politicamente scorretto, sboccato e frenetico.
- **Setup:** Host/Server locale su macOS (schermo grande + audio) e Client web mobile leggeri accessibili tramite **QR Code** su rete Wi-Fi locale (nessuna app da installare).
- **Scala giocatori:** da `4` a `16` giocatori, pari e dispari. Ogni round ricalcola la propria struttura usando `N` = numero di giocatori **attivi** in quel momento (gestisce automaticamente disconnessioni o abbandoni tra un round e l'altro).
- **Contenuti:** salvati in locale su `decks.json` con supporto a segnaposto dinamici (`{PLAYER_1}`, `{PLAYER_2}`) e caricamenti rapidi dalla lobby (foto per i meme + prompt personalizzate).
- **Principio di Reset:** tutti i parametri numerici vivono in `config.json`. È previsto uno script/pulsante di ripristino che sovrascrive `config.json` con `config.default.json`.

---

## 2. Configurazione Centralizzata (`config.json`)
Ogni regola descritta nelle sezioni successive fa riferimento esclusivamente a queste chiavi.

```json
{
  "meta": {
    "version": "1.0.0",
    "preset": "caos_standard",
    "drinkingModeEnabled": true,
    "allowCustomLobbyPrompts": true,
    "allowCustomLobbyPhotos": true
  },
  "match": {
    "minPlayers": 4,
    "maxPlayers": 16,
    "roundOrder": [
      "sputtanamento",
      "botta_risposta",
      "galleria_orrori",
      "fabbrica_meme",
      "preferiresti",
      "infame",
      "finale"
    ],
    "timers": {
      "roundIntroSec": 10,
      "revealPerItemSec": 5,
      "intermissionShopSec": 20,
      "reconnectGraceSec": 90
    }
  },
  "globalScoring": {
    "unanimityThresholdRatio": 0.75,
    "unanimityBonusMultiplier": 1.5,
    "speedBonusPoints": 50,
    "sniperVoteBonusPoints": 40,
    "streakTarget": 3,
    "streakBonusPoints": 100,
    "trielloWinMultiplier": 1.5,
    "afkPenaltyPoints": -100,
    "zeroVotesPenaltyPoints": -50,
    "sheepPenaltyPoints": -25,
    "bountyMultiplierOnLeader": 2.0
  },
  "comeback": {
    "enabled": true,
    "saboteurBottomRatio": 0.25,
    "minSaboteurs": 1,
    "tokensPerEligiblePlayer": 1,
    "sabotageEffects": {
      "censuraLettersRemoved": 3,
      "bozzaUbriacaDurationSec": 8,
      "ladruncoloStealPoints": 100,
      "timeCutRatio": 0.5
    }
  },
  "crowdReactions": {
    "enabled": true,
    "cooldownSec": 3,
    "buttons": ["booo", "scoreggia", "applauso_sarcastico", "clown"]
  },
  "games": {
    "sputtanamento": {
      "questionsCount": 6,
      "mixRatioQuizVsPoll": 0.5,
      "answerTimeSec": 20,
      "quizCorrectPoints": 150,
      "pollMajorityMatchPoints": 120,
      "allowSelfVoteMaxPlayersThreshold": 6
    },
    "botta_risposta": {
      "promptsPerPlayerSmallGroup": 2,
      "promptsPerPlayerLargeGroup": 1,
      "smallGroupMaxPlayers": 6,
      "writeTimeSec": 60,
      "voteTimeSec": 10,
      "arenaFreeForAllMaxPlayers": 5,
      "winDuelPoints": 200,
      "tieSplitPoints": true,
      "panicCardPointMultiplier": 0.5
    },
    "galleria_orrori": {
      "variant": "duels",
      "drawTimeSec": 120,
      "fakeTitleWriteTimeSec": 45,
      "voteTimeSec": 12,
      "arenaFreeForAllMaxPlayers": 5,
      "winDuelPoints": 250,
      "trickVoterPoints": 100,
      "guessRealTitlePoints": 120
    },
    "fabbrica_meme": {
      "mode": "free_text",
      "maxGroupSize": 4,
      "singleGroupMaxPlayers": 5,
      "writeTimeSec": 30,
      "voteTimeSec": 12,
      "winGroupPoints": 220,
      "secondPlacePoints": 100
    },
    "preferiresti": {
      "questionsCount": 5,
      "caviaQuestionsRatio": 0.4,
      "standardVoteTimeSec": 12,
      "caviaVoteTimeSec": 10,
      "debateSpeechPerPlayerSec": 60,
      "debateRevoteTimeSec": 10,
      "allInEnabled": true,
      "allInMultiplier": 2.0,
      "majorityPoints": 100,
      "braveMinorityPoints": 250,
      "braveMinorityMaxRatio": 0.25,
      "uniqueDissidentPoints": -100,
      "uniqueDissidentMode": "punish",
      "largeSplitMaxDiff": 2,
      "largeSplitStartsAtPlayers": 9,
      "caviaGuesserPoints": 150,
      "caviaTargetSweetSpotMin": 0.3,
      "caviaTargetSweetSpotMax": 0.7,
      "caviaTargetSweetSpotPoints": 250,
      "caviaTargetAllGuessedPoints": 0,
      "caviaTargetNoneGuessedPoints": -50,
      "debateWinnerPoints": 300,
      "debateWinningSidePoints": 150
    },
    "infame": {
      "nightActionTimeSec": 30,
      "discussionTimeSec": 120,
      "voteTimeSec": 20,
      "tiebreakerVoteTimeSec": 8,
      "innocentWinPoints": 250,
      "infameWinPoints": 300,
      "scemoWinPoints": 400,
      "roleTable": {
        "4":  { "infami": 1, "guardoni": 1, "scambiaruoli": 0, "scemi": 0, "executions": 1 },
        "5":  { "infami": 1, "guardoni": 1, "scambiaruoli": 1, "scemi": 0, "executions": 1 },
        "6":  { "infami": 1, "guardoni": 1, "scambiaruoli": 1, "scemi": 1, "executions": 1 },
        "7":  { "infami": 2, "guardoni": 1, "scambiaruoli": 1, "scemi": 1, "executions": 1 },
        "8":  { "infami": 2, "guardoni": 1, "scambiaruoli": 1, "scemi": 1, "executions": 2 },
        "9":  { "infami": 2, "guardoni": 1, "scambiaruoli": 1, "scemi": 1, "executions": 2 },
        "10": { "infami": 3, "guardoni": 1, "scambiaruoli": 1, "scemi": 1, "executions": 2 },
        "11": { "infami": 3, "guardoni": 1, "scambiaruoli": 1, "scemi": 1, "executions": 2 },
        "12": { "infami": 3, "guardoni": 1, "scambiaruoli": 1, "scemi": 1, "executions": 2 },
        "13": { "infami": 3, "guardoni": 2, "scambiaruoli": 1, "scemi": 1, "executions": 2 },
        "14": { "infami": 3, "guardoni": 2, "scambiaruoli": 1, "scemi": 1, "executions": 2 },
        "15": { "infami": 4, "guardoni": 2, "scambiaruoli": 1, "scemi": 1, "executions": 2 },
        "16": { "infami": 4, "guardoni": 2, "scambiaruoli": 1, "scemi": 1, "executions": 2 }
      }
    },
    "finale": {
      "pointMultiplier": 2.0,
      "allPlayMaxPlayers": 6,
      "top3MaxPlayers": 11,
      "finalistCountLarge": 4,
      "maxBetRatio": 0.5,
      "teamScoringMode": "average"
    }
  }
}