> Documento storico di brainstorming: contiene proposte e idee non necessariamente implementate. Per il funzionamento attuale consulta il [README](./README.md) e le [regole dei giochi](./regole.md).

Macchina a Stati Globale della Partita
Text
LOBBY
  └─> (per ogni gameId in match.roundOrder)
        ROUND_INTRO (roundIntroSec)
          └─> PHASE_PLAY / PHASE_WRITE / PHASE_DRAW / PHASE_NIGHT
                └─> PHASE_VOTE / PHASE_DISCUSS / PHASE_DEBATE
                      └─> PHASE_REVEAL (revealPerItemSec per esito)
                            └─> ROUND_SCOREBOARD + INTERMISSION_SHOP (se comeback.enabled)
  └─> GAME_OVER (Podio + Titoli/Premi Bastardi)
Regole di Sessione e Riconnessione
Ogni client riceve un playerId univoco salvato in localStorage.
Se un WebSocket cade, il giocatore resta in stato disconnected per match.timers.reconnectGraceSec mantenendo punti e ruolo; rientrando riprende automaticamente il controller corretto per la fase in corso.
I round successivi calcolano N solo sui giocatori connected === true (con soglia minima match.minPlayers).
4. Sistemi Trasversali: Bonus, Malus, Rimonta e Pubblico
4.1 Bonus Globali
Unanimità ("Plebeo d'Oro"): se una risposta/disegno/meme vince con votiRicevuti / votiValidi >= globalScoring.unanimityThresholdRatio, il punteggio della vittoria viene moltiplicato per unanimityBonusMultiplier.
Velocità ("Riflessi da Tossico"): nei round simultanei a risposta corretta/scelta vincente, il giocatore vincente col timestamp di invio più basso riceve +speedBonusPoints.
Cecchino (Votanti): nei duelli, nelle batterie meme o nei blitz-lupus, chi vota il vincitore effettivo (o almeno un Infame) riceve +sniperVoteBonusPoints.
Streak: raggiungendo streakTarget vittorie consecutive in sfida diretta o quiz si ottiene +streakBonusPoints e l'icona fuoco.
Triello: chi vince una sfida a 3 giocatori (1v1v1) vede i punti base moltiplicati per trielloWinMultiplier.
4.2 Malus Globali
AFK ("Cagasotto"): mancato invio o mancato voto entro il timer → afkPenaltyPoints + segnalazione pubblica su schermo Host.
Zero Assoluto: in sfide scritte/disegno/meme, 0 voti ricevuti (quando c'è almeno 1 votante valido) → zeroVotesPenaltyPoints + eventuale penitenza se drinkingModeEnabled === true.
Pecora: (opzionale nei sondaggi) assegnabile se applicabile, valore sheepPenaltyPoints.
4.3 Rimonta (Rubber-Banding) e Arsenale dell'Ultimo
La Taglia: al termine di ogni round, il 1° in classifica (o ex aequo) riceve lo status hasBounty = true. Chi lo batte in uno scontro diretto (1v1, Triello o batteria) moltiplica i propri punti base per globalScoring.bountyMultiplierOnLeader.
Arsenale dell'Ultimo: se comeback.enabled === true, durante INTERMISSION_SHOP viene calcolato:
Js
const numSaboteurs = Math.max(
  comeback.minSaboteurs,
  Math.floor(N * comeback.saboteurBottomRatio)
);
Gli ultimi numSaboteurs in classifica ricevono tokensPerEligiblePlayer gettoni utilizzabili nel round successivo contro un bersaglio a scelta:
Censura: rimuove/oscura censuraLettersRemoved lettere casuali nella risposta del bersaglio durante la votazione.
Bozza Ubriaca: applica tremolio/rotazione o cambio colore casuale alla tela di disegno per bozzaUbriacaDurationSec.
Ladruncolo: se il possessore perde uno scontro diretto contro il bersaglio, ruba comunque ladruncoloStealPoints.
Tagliatempo: riduce il timer del bersaglio moltiplicandolo per timeCutRatio.
4.4 Pubblico Tossico (Zero Tempi Morti)
Durante le fasi di attesa, rivelazione o duello altrui, ogni client mostra i pulsanti di crowdReactions.buttons con cooldown individuale crowdReactions.cooldownSec. Le pressioni riproducono suoni ed emoji volanti sullo schermo Host.
5. Logica di Scala Universale (4–16 Giocatori, Pari e Dispari)
5.1 Accoppiamenti per sfide di scrittura e disegno (buildMatchups)
Dato l'elenco mescolato di N giocatori attivi:
Se N <= arenaFreeForAllMaxPlayers:
Arena Libera: 1 unico gruppo con tutti gli N giocatori sulla stessa prompt (autovoto disabilitato).
Se N > arenaFreeForAllMaxPlayers e N è pari:
N / 2 duelli 1v1.
Se N > arenaFreeForAllMaxPlayers e N è dispari:
(N - 3) / 2 duelli 1v1 + 1 Triello (1v1v1) (con moltiplicatore trielloWinMultiplier).
5.2 Batterie per Fabbrica del Meme (buildGroups)
Js
const numGroups = N <= cfg.singleGroupMaxPlayers
  ? 1
  : Math.ceil(N / cfg.maxGroupSize);
I giocatori vengono distribuiti round-robin tra i numGroups gruppi, garantendo sempre dimensioni bilanciate (3, 4 o 5 giocatori, mai gruppi da 1 o 2).
6. Regole Dettagliate dei 7 Minigiochi
6.1 sputtanamento — Quiz Bastardo & Sondaggio Tossico
Flusso: questionsCount domande consecutive alternate tra Quiz (4 opzioni, 1 vera) e Sondaggio ("Chi tra voi..." pescando nomi dei giocatori connessi), secondo mixRatioQuizVsPoll.
Timer: answerTimeSec per domanda.
Regola Autovoto (Sondaggio): disabilitata automaticamente se N <= allowSelfVoteMaxPlayersThreshold.
Punteggio:
Quiz corretto: +quizCorrectPoints (+ eventuale bonus velocità).
Sondaggio: vince l'opzione (o le opzioni in ex aequo) col maggior numero di voti; chi l'ha votata prende +pollMajorityMatchPoints. Il giocatore eletto riceve titolo honoris causa (e penitenza se drinkingModeEnabled).
AFK: afkPenaltyPoints.
Scala: nativamente simultaneo per qualsiasi N da 4 a 16.
6.2 botta_risposta — Cards Against Humanity / Quiplash
Prompt per giocatore: promptsPerPlayerSmallGroup se N <= smallGroupMaxPlayers, altrimenti promptsPerPlayerLargeGroup. I segnaposto {PLAYER_X} vengono sostituiti con nomi casuali in lobby.
Struttura scontri: calcolata via buildMatchups(players).
Fase Scrittura: timer writeTimeSec. È presente il tasto Panico, che pesca una risposta preconfezionata dal mazzo decks.botta_risposta_panic applicando panicCardPointMultiplier all'eventuale vincita.
Fase Voto: sullo schermo compaiono le risposte anonime una sfida alla volta; votano tutti gli altri giocatori (voteTimeSec).
Punteggio:
Vincitore duello/arena: +winDuelPoints (+ trielloWinMultiplier se Triello, + unanimityBonusMultiplier se unanimità, + bountyMultiplierOnLeader se batte il leader).
Parità in votazione: se tieSplitPoints === true, il premio base viene diviso equamente tra i pari merito (arrotondato al multiplo di 10); altrimenti vince la risposta inviata per prima.
Votanti sul vincitore: +sniperVoteBonusPoints. Zero voti: zeroVotesPenaltyPoints.
6.3 galleria_orrori — Disegno Frenetico
Supporta due varianti impostabili da variant: "duels" (default) o "fake_titles".
Fase Disegno (comune): tutti ricevono una frase assurda distinta e disegnano su canvas touch per drawTimeSec. (Se attiva la Bozza Ubriaca, applica l'effetto di sabotaggio).
Variante A ("duels"): applica buildMatchups(players). Ogni sfida mette a confronto 2 disegni (o 3 nel Triello) anonimi per voteTimeSec. Punteggio: +winDuelPoints (con bonus Triello/Unanimità/Taglia/Cecchino/Zero voti).
Variante B ("fake_titles" stile Drawful): ogni giocatore riceve 1 disegno altrui e ha fakeTitleWriteTimeSec per inventare un titolo falso plausibile. Poi i giocatori votano il titolo reale tra i falsi (e quello reale):
Indovinare il titolo reale: +guessRealTitlePoints.
Ingannare un votante col proprio titolo falso: +trickVoterPoints per ogni voto ottenuto.
6.4 fabbrica_meme — What Do You Meme
Sorgente immagini: unione tra mazzo locale e foto caricate dagli amici nella lobby (se allowCustomLobbyPhotos === true). Se non ci sono foto caricate, fallback automatico sul mazzo locale.
Struttura: batterie calcolate via buildGroups(players). Ogni batteria riceve un'immagine diversa.
Fase Scrittura: timer writeTimeSec. Se mode === "free_text", testo libero; se mode === "cards", scelta tra 5 carte caption estratte dal mazzo.
Fase Voto: una batteria alla volta (voteTimeSec). Votano tutti gli altri giocatori esterni alla batteria (se numGroups === 1, votano tutti tranne se stessi).
Punteggio:
1° posto nella batteria: +winGroupPoints (+ bonus globali).
2° posto (se la batteria ha almeno 4 partecipanti): +secondPlacePoints.
Votanti sul 1°: +sniperVoteBonusPoints. Zero voti: zeroVotesPenaltyPoints.
6.5 preferiresti — Would You Rather (Dilemmi Assurdi)
Sorgente domande: pre-caricate in decks.json (es. script pre-partita da Reddit con traduzione/accorciamento in italiano; mai chiamate esterne live durante la partita).
Selezione modalità per domanda: questionsCount domande totali, alternate tra Standard e La Cavia secondo caviaQuestionsRatio.
Toggle Scommessa: se allInEnabled === true, ogni votante può attivare ALL-IN (vincita moltiplicata per allInMultiplier; se perde, subisce una penalità pari ai punti base che avrebbe vinto).
Variante A — Standard ("Il Gregge e lo Psicopatico")
Timer standardVoteTimeSec. Siano vA, vB i voti ricevuti e V = vA + vB i voti validi (esclusi AFK):
Unanimità (vA === V o vB === V): domanda troppo scontata → 0 punti a tutti (solo eventuale malus AFK).
Spaccatura / Quasi-Parità ("L'Arringa"):
Js
const maxDiff = V <= (cfg.largeSplitStartsAtPlayers - 1)
  ? (V % 2 === 0 ? 0 : 1)
  : cfg.largeSplitMaxDiff;
const triggersDebate = Math.abs(vA - vB) <= maxDiff;
Se triggersDebate === true, vengono sorteggiati 1 difensore per A e 1 per B. Hanno debateSpeechPerPlayerSec a testa (dal vivo) poi parte un rivoto lampo di debateRevoteTimeSec (votano solo gli altri).
Difensore della fazione vincente dopo rivoto: +debateWinnerPoints.
Votanti nella fazione vincente dopo rivoto: +debateWinningSidePoints.
Esito Normale (non unanime, non spaccato):
Maggioranza: +majorityPoints (+ bonus velocità al primo).
Minoranza Coraggiosa: se count >= 2 && (count / V) <= braveMinorityMaxRatio → +braveMinorityPoints.
Unico Dissidente: se count === 1:
se uniqueDissidentMode === "punish" → uniqueDissidentPoints (negativo) + titolo "Deviato".
se uniqueDissidentMode === "reward" → +Math.abs(uniqueDissidentPoints).
Variante B — "La Cavia"
Il server estrae 1 giocatore bersaglio (cavia, senza ripetizioni finché non sono usciti tutti). Tutti hanno caviaVoteTimeSec: la cavia sceglie per sé, gli altri N - 1 scommettono sulla scelta della cavia.
Chi indovina: +caviaGuesserPoints (+ bonus velocità).
Calcolo guessRatio = indovinati / votantiValidiNonCavia:
Se caviaTargetSweetSpotMin <= guessRatio <= caviaTargetSweetSpotMax → Cavia ottiene +caviaTargetSweetSpotPoints ("Mente Illeggibile").
Se guessRatio === 1.0 → Cavia ottiene caviaTargetAllGuessedPoints.
Se guessRatio === 0.0 → Cavia ottiene caviaTargetNoneGuessedPoints.
6.6 infame — L'Infame tra Noi (Blitz-Lupus / One Night)
Dura 1 sola notte + 1 discussione + 1 votazione (nessuna eliminazione precoce).
Assegnazione Ruoli: letta dalla tabella games.infame.roleTable[String(N)]; i ruoli rimanenti (N - somma) sono Innocenti.
Infami: conoscono l'identità degli altri Infami.
Guardone: nella fase notte vede segretamente la fazione (Infame / Non Infame) di 1 giocatore (o 2 se impostato nel ruolo).
Scambiaruoli: nella fase notte seleziona 2 altri giocatori e scambia segretamente i loro ruoli finali (le vittime non lo sanno).
Scemo (Kamikaze): vince solo se viene giustiziato a fine votazione.
Innocenti: nessuna azione notturna (o mini-interazione finta su schermo così nessuno capisce chi ha ruoli speciali!).
Fase Notte (nightActionTimeSec): tutti eseguono l'azione dal telefono in silenzio.
Fase Discussione (discussionTimeSec): timer gigante e musica; discussione dal vivo in stanza.
Fase Votazione (voteTimeSec): voto simultaneo per giustiziare executions giocatori con più voti. In caso di parità sulla soglia di taglio, parte un ballottaggio lampo di tiebreakerVoteTimeSec tra i pari merito.
Condizioni di Vittoria e Punteggio (valutate sui ruoli finali dopo l'eventuale scambio):
Se almeno 1 giustiziato è Scemo: lo Scemo vince in solitaria (+scemoWinPoints).
Altrimenti, se almeno 1 giustiziato è Infame: vincono gli Innocenti/Guardoni/Scambiaruoli (+innocentWinPoints). Chi ha votato almeno un Infame riceve anche +sniperVoteBonusPoints.
Altrimenti (nessun Infame né Scemo giustiziato): vincono tutti gli Infami (+infameWinPoints).
6.7 finale — L'Asta della Bastardata / La Ghigliottina
Tutti i punti base della finale vengono moltiplicati per games.finale.pointMultiplier.
Selezione Finalisti sul patibolo:
Se N <= allPlayMaxPlayers: tutti i giocatori partecipano come finalisti.
Se N <= top3MaxPlayers: Top 3 in classifica.
Altrimenti (12–16): Top finalistCountLarge in classifica.
Ruolo degli altri giocatori: scommettono sui finalisti (max puntabile = maxBetRatio del proprio punteggio) e lanciano sabotaggi/handicap sui quesiti finali.
All-In Finale: ultima domanda/duello dove i finalisti possono puntare fino a maxBetRatio del proprio punteggio per ribaltare la classifica.
Regola Squadre (se attivata in modalità extra/dispari): quando una sfida forma squadre non identiche in dimensione, il punteggio di squadra è sempre la media aritmetica (teamScoringMode: "average"), mai la somma.


Non posso allegare direttamente un file scaricabile in questa chat, ma su Mac puoi crearlo in 5 secondi sul tuo Desktop:
Copia il blocco qui sotto (tasto Copia in alto a destra).
Apri l'app Terminale sul Mac.
Incolla e premi Invio → troverai il file GAME_DESIGN_SPEC.md pronto sulla Scrivania (apribile con VS Code, Obsidian, TextEdit o esportabile in PDF).
Bash
3. Macchina a Stati Globale della Partita
Text
LOBBY
  └─> (per ogni gameId in match.roundOrder)
        ROUND_INTRO (roundIntroSec)
          └─> PHASE_PLAY / PHASE_WRITE / PHASE_DRAW / PHASE_NIGHT
                └─> PHASE_VOTE / PHASE_DISCUSS / PHASE_DEBATE
                      └─> PHASE_REVEAL (revealPerItemSec per esito)
                            └─> ROUND_SCOREBOARD + INTERMISSION_SHOP (se comeback.enabled)
  └─> GAME_OVER (Podio + Titoli/Premi Bastardi)
Regole di Sessione e Riconnessione
Ogni client riceve un playerId univoco salvato in localStorage.
Se un WebSocket cade, il giocatore resta in stato disconnected per match.timers.reconnectGraceSec mantenendo punti e ruolo; rientrando riprende automaticamente il controller corretto per la fase in corso.
I round successivi calcolano N solo sui giocatori connected === true (con soglia minima match.minPlayers).
4. Sistemi Trasversali: Bonus, Malus, Rimonta e Pubblico
4.1 Bonus Globali
Unanimità ("Plebeo d'Oro"): se una risposta/disegno/meme vince con votiRicevuti / votiValidi >= globalScoring.unanimityThresholdRatio, il punteggio della vittoria viene moltiplicato per unanimityBonusMultiplier.
Velocità ("Riflessi da Tossico"): nei round simultanei a risposta corretta/scelta vincente, il giocatore vincente col timestamp di invio più basso riceve +speedBonusPoints.
Cecchino (Votanti): nei duelli, nelle batterie meme o nei blitz-lupus, chi vota il vincitore effettivo (o almeno un Infame) riceve +sniperVoteBonusPoints.
Streak: raggiungendo streakTarget vittorie consecutive in sfida diretta o quiz si ottiene +streakBonusPoints e l'icona fuoco.
Triello: chi vince una sfida a 3 giocatori (1v1v1) vede i punti base moltiplicati per trielloWinMultiplier.
4.2 Malus Globali
AFK ("Cagasotto"): mancato invio o mancato voto entro il timer → afkPenaltyPoints + segnalazione pubblica su schermo Host.
Zero Assoluto: in sfide scritte/disegno/meme, 0 voti ricevuti (quando c'è almeno 1 votante valido) → zeroVotesPenaltyPoints + eventuale penitenza se drinkingModeEnabled === true.
Pecora: (opzionale nei sondaggi) assegnabile se applicabile, valore sheepPenaltyPoints.
4.3 Rimonta (Rubber-Banding) e Arsenale dell'Ultimo
La Taglia: al termine di ogni round, il 1° in classifica (o ex aequo) riceve lo status hasBounty = true. Chi lo batte in uno scontro diretto (1v1, Triello o batteria) moltiplica i propri punti base per globalScoring.bountyMultiplierOnLeader.
Arsenale dell'Ultimo: se comeback.enabled === true, durante INTERMISSION_SHOP viene calcolato:
Js
const numSaboteurs = Math.max(
  comeback.minSaboteurs,
  Math.floor(N * comeback.saboteurBottomRatio)
);
Gli ultimi numSaboteurs in classifica ricevono tokensPerEligiblePlayer gettoni utilizzabili nel round successivo contro un bersaglio a scelta:
Censura: rimuove/oscura censuraLettersRemoved lettere casuali nella risposta del bersaglio durante la votazione.
Bozza Ubriaca: applica tremolio/rotazione o cambio colore casuale alla tela di disegno per bozzaUbriacaDurationSec.
Ladruncolo: se il possessore perde uno scontro diretto contro il bersaglio, ruba comunque ladruncoloStealPoints.
Tagliatempo: riduce il timer del bersaglio moltiplicandolo per timeCutRatio.
4.4 Pubblico Tossico (Zero Tempi Morti)
Durante le fasi di attesa, rivelazione o duello altrui, ogni client mostra i pulsanti di crowdReactions.buttons con cooldown individuale crowdReactions.cooldownSec. Le pressioni riproducono suoni ed emoji volanti sullo schermo Host.
5. Logica di Scala Universale (4–16 Giocatori, Pari e Dispari)
5.1 Accoppiamenti per sfide di scrittura e disegno (buildMatchups)
Dato l'elenco mescolato di N giocatori attivi:
Se N <= arenaFreeForAllMaxPlayers:
Arena Libera: 1 unico gruppo con tutti gli N giocatori sulla stessa prompt (autovoto disabilitato).
Se N > arenaFreeForAllMaxPlayers e N è pari:
N / 2 duelli 1v1.
Se N > arenaFreeForAllMaxPlayers e N è dispari:
(N - 3) / 2 duelli 1v1 + 1 Triello (1v1v1) (con moltiplicatore trielloWinMultiplier).
5.2 Batterie per Fabbrica del Meme (buildGroups)
Js
const numGroups = N <= cfg.singleGroupMaxPlayers
  ? 1
  : Math.ceil(N / cfg.maxGroupSize);
I giocatori vengono distribuiti round-robin tra i numGroups gruppi, garantendo sempre dimensioni bilanciate (3, 4 o 5 giocatori, mai gruppi da 1 o 2).
6. Regole Dettagliate dei 7 Minigiochi
6.1 sputtanamento — Quiz Bastardo & Sondaggio Tossico
Flusso: questionsCount domande consecutive alternate tra Quiz (4 opzioni, 1 vera) e Sondaggio ("Chi tra voi..." pescando nomi dei giocatori connessi), secondo mixRatioQuizVsPoll.
Timer: answerTimeSec per domanda.
Regola Autovoto (Sondaggio): disabilitata automaticamente se N <= allowSelfVoteMaxPlayersThreshold.
Punteggio:
Quiz corretto: +quizCorrectPoints (+ eventuale bonus velocità).
Sondaggio: vince l'opzione (o le opzioni in ex aequo) col maggior numero di voti; chi l'ha votata prende +pollMajorityMatchPoints. Il giocatore eletto riceve titolo honoris causa (e penitenza se drinkingModeEnabled).
AFK: afkPenaltyPoints.
Scala: nativamente simultaneo per qualsiasi N da 4 a 16.
6.2 botta_risposta — Cards Against Humanity / Quiplash
Prompt per giocatore: promptsPerPlayerSmallGroup se N <= smallGroupMaxPlayers, altrimenti promptsPerPlayerLargeGroup. I segnaposto {PLAYER_X} vengono sostituiti con nomi casuali in lobby.
Struttura scontri: calcolata via buildMatchups(players).
Fase Scrittura: timer writeTimeSec. È presente il tasto Panico, che pesca una risposta preconfezionata dal mazzo decks.botta_risposta_panic applicando panicCardPointMultiplier all'eventuale vincita.
Fase Voto: sullo schermo compaiono le risposte anonime una sfida alla volta; votano tutti gli altri giocatori (voteTimeSec).
Punteggio:
Vincitore duello/arena: +winDuelPoints (+ trielloWinMultiplier se Triello, + unanimityBonusMultiplier se unanimità, + bountyMultiplierOnLeader se batte il leader).
Parità in votazione: se tieSplitPoints === true, il premio base viene diviso equamente tra i pari merito (arrotondato al multiplo di 10); altrimenti vince la risposta inviata per prima.
Votanti sul vincitore: +sniperVoteBonusPoints. Zero voti: zeroVotesPenaltyPoints.
6.3 galleria_orrori — Disegno Frenetico
Supporta due varianti impostabili da variant: "duels" (default) o "fake_titles".
Fase Disegno (comune): tutti ricevono una frase assurda distinta e disegnano su canvas touch per drawTimeSec. (Se attiva la Bozza Ubriaca, applica l'effetto di sabotaggio).
Variante A ("duels"): applica buildMatchups(players). Ogni sfida mette a confronto 2 disegni (o 3 nel Triello) anonimi per voteTimeSec. Punteggio: +winDuelPoints (con bonus Triello/Unanimità/Taglia/Cecchino/Zero voti).
Variante B ("fake_titles" stile Drawful): ogni giocatore riceve 1 disegno altrui e ha fakeTitleWriteTimeSec per inventare un titolo falso plausibile. Poi i giocatori votano il titolo reale tra i falsi (e quello reale):
Indovinare il titolo reale: +guessRealTitlePoints.
Ingannare un votante col proprio titolo falso: +trickVoterPoints per ogni voto ottenuto.
6.4 fabbrica_meme — What Do You Meme
Sorgente immagini: unione tra mazzo locale e foto caricate dagli amici nella lobby (se allowCustomLobbyPhotos === true). Se non ci sono foto caricate, fallback automatico sul mazzo locale.
Struttura: batterie calcolate via buildGroups(players). Ogni batteria riceve un'immagine diversa.
Fase Scrittura: timer writeTimeSec. Se mode === "free_text", testo libero; se mode === "cards", scelta tra 5 carte caption estratte dal mazzo.
Fase Voto: una batteria alla volta (voteTimeSec). Votano tutti gli altri giocatori esterni alla batteria (se numGroups === 1, votano tutti tranne se stessi).
Punteggio:
1° posto nella batteria: +winGroupPoints (+ bonus globali).
2° posto (se la batteria ha almeno 4 partecipanti): +secondPlacePoints.
Votanti sul 1°: +sniperVoteBonusPoints. Zero voti: zeroVotesPenaltyPoints.
6.5 preferiresti — Would You Rather (Dilemmi Assurdi)
Sorgente domande: pre-caricate in decks.json (es. script pre-partita da Reddit con traduzione/accorciamento in italiano; mai chiamate esterne live durante la partita).
Selezione modalità per domanda: questionsCount domande totali, alternate tra Standard e La Cavia secondo caviaQuestionsRatio.
Toggle Scommessa: se allInEnabled === true, ogni votante può attivare ALL-IN (vincita moltiplicata per allInMultiplier; se perde, subisce una penalità pari ai punti base che avrebbe vinto).
Variante A — Standard ("Il Gregge e lo Psicopatico")
Timer standardVoteTimeSec. Siano vA, vB i voti ricevuti e V = vA + vB i voti validi (esclusi AFK):
Unanimità (vA === V o vB === V): domanda troppo scontata → 0 punti a tutti (solo eventuale malus AFK).
Spaccatura / Quasi-Parità ("L'Arringa"):
Js
const maxDiff = V <= (cfg.largeSplitStartsAtPlayers - 1)
  ? (V % 2 === 0 ? 0 : 1)
  : cfg.largeSplitMaxDiff;
const triggersDebate = Math.abs(vA - vB) <= maxDiff;
Se triggersDebate === true, vengono sorteggiati 1 difensore per A e 1 per B. Hanno debateSpeechPerPlayerSec a testa (dal vivo) poi parte un rivoto lampo di debateRevoteTimeSec (votano solo gli altri).
Difensore della fazione vincente dopo rivoto: +debateWinnerPoints.
Votanti nella fazione vincente dopo rivoto: +debateWinningSidePoints.
Esito Normale (non unanime, non spaccato):
Maggioranza: +majorityPoints (+ bonus velocità al primo).
Minoranza Coraggiosa: se count >= 2 && (count / V) <= braveMinorityMaxRatio → +braveMinorityPoints.
Unico Dissidente: se count === 1:
se uniqueDissidentMode === "punish" → uniqueDissidentPoints (negativo) + titolo "Deviato".
se uniqueDissidentMode === "reward" → +Math.abs(uniqueDissidentPoints).
Variante B — "La Cavia"
Il server estrae 1 giocatore bersaglio (cavia, senza ripetizioni finché non sono usciti tutti). Tutti hanno caviaVoteTimeSec: la cavia sceglie per sé, gli altri N - 1 scommettono sulla scelta della cavia.
Chi indovina: +caviaGuesserPoints (+ bonus velocità).
Calcolo guessRatio = indovinati / votantiValidiNonCavia:
Se caviaTargetSweetSpotMin <= guessRatio <= caviaTargetSweetSpotMax → Cavia ottiene +caviaTargetSweetSpotPoints ("Mente Illeggibile").
Se guessRatio === 1.0 → Cavia ottiene caviaTargetAllGuessedPoints.
Se guessRatio === 0.0 → Cavia ottiene caviaTargetNoneGuessedPoints.
6.6 infame — L'Infame tra Noi (Blitz-Lupus / One Night)
Dura 1 sola notte + 1 discussione + 1 votazione (nessuna eliminazione precoce).
Assegnazione Ruoli: letta dalla tabella games.infame.roleTable[String(N)]; i ruoli rimanenti (N - somma) sono Innocenti.
Infami: conoscono l'identità degli altri Infami.
Guardone: nella fase notte vede segretamente la fazione (Infame / Non Infame) di 1 giocatore (o 2 se impostato nel ruolo).
Scambiaruoli: nella fase notte seleziona 2 altri giocatori e scambia segretamente i loro ruoli finali (le vittime non lo sanno).
Scemo (Kamikaze): vince solo se viene giustiziato a fine votazione.
Innocenti: nessuna azione notturna (o mini-interazione finta su schermo così nessuno capisce chi ha ruoli speciali!).
Fase Notte (nightActionTimeSec): tutti eseguono l'azione dal telefono in silenzio.
Fase Discussione (discussionTimeSec): timer gigante e musica; discussione dal vivo in stanza.
Fase Votazione (voteTimeSec): voto simultaneo per giustiziare executions giocatori con più voti. In caso di parità sulla soglia di taglio, parte un ballottaggio lampo di tiebreakerVoteTimeSec tra i pari merito.
Condizioni di Vittoria e Punteggio (valutate sui ruoli finali dopo l'eventuale scambio):
Se almeno 1 giustiziato è Scemo: lo Scemo vince in solitaria (+scemoWinPoints).
Altrimenti, se almeno 1 giustiziato è Infame: vincono gli Innocenti/Guardoni/Scambiaruoli (+innocentWinPoints). Chi ha votato almeno un Infame riceve anche +sniperVoteBonusPoints.
Altrimenti (nessun Infame né Scemo giustiziato): vincono tutti gli Infami (+infameWinPoints).
6.7 finale — L'Asta della Bastardata / La Ghigliottina
Tutti i punti base della finale vengono moltiplicati per games.finale.pointMultiplier.
Selezione Finalisti sul patibolo:
Se N <= allPlayMaxPlayers: tutti i giocatori partecipano come finalisti.
Se N <= top3MaxPlayers: Top 3 in classifica.
Altrimenti (12–16): Top finalistCountLarge in classifica.
Ruolo degli altri giocatori: scommettono sui finalisti (max puntabile = maxBetRatio del proprio punteggio) e lanciano sabotaggi/handicap sui quesiti finali.
All-In Finale: ultima domanda/duello dove i finalisti possono puntare fino a maxBetRatio del proprio punteggio per ribaltare la classifica.
Regola Squadre (se attivata in modalità extra/dispari): quando una sfida forma squadre non identiche in dimensione, il punteggio di squadra è sempre la media aritmetica (teamScoringMode: "average"), mai la somma.
7. Schema Dati decks.json (Struttura di Riferimento)
JSON
{
  "sputtanamento_quiz": [
    { "q": "Domanda scorretta?", "options": ["A", "B", "C", "D"], "correctIndex": 2 }
  ],
  "sputtanamento_poll": [
    "Chi tra voi finirebbe arrestato per primo in vacanza?"
  ],
  "botta_risposta": [
    "Il motivo per cui {PLAYER_1} è stato bannato dal gruppo famiglia: ______."
  ],
  "botta_risposta_panic": [
    "Un altro trauma infantile non risolto."
  ],
  "galleria_orrori": [
    "Un esorcismo finito malissimo"
  ],
  "fabbrica_meme_images": [
    "/assets/memes/meme_01.jpg"
  ],
  "fabbrica_meme_captions": [
    "Io che fingo di lavorare dopo 3 ore di sonno"
  ],
  "preferiresti": [
    { "a": "Opzione assurda A", "b": "Opzione assurda B", "source": "reddit_curated" }
  ]
}
8. Checklist Edge Case per l'Implementazione
Reset parametri: implementare una funzione resetConfig() che ricopia config.default.json in config.json e ricarica lo stato in memoria senza riavviare il server.
Voti validi vs AFK: tutte le percentuali (unanimità, minoranza coraggiosa, spaccatura, sweet spot Cavia) si calcolano solo sui voti validi effettivamente inviati, non su N, per evitare che un giocatore AFK falsi le soglie.
Autovoto: sempre bloccato nei duelli, nei Trielli, nella Galleria, nei Meme e nei Sondaggi quando N <= allowSelfVoteMaxPlayersThreshold.
Divisibilità/Arrotondamenti: arrotondare sempre i punteggi finali assegnati al multiplo di 5 o 10 più vicino (Math.round(score / 10) * 10) per mantenere la classifica pulita e leggibile.
Disconnessione durante infame: se uno Scambiaruoli o Guardone è disconnesso durante la notte, il server salta automaticamente la sua azione senza bloccare il timer.
Prevenzione ripetizioni: tracciare gli indici già pescati in usedPromptIds per ogni sessione in decks.json, resettando l'array solo quando il mazzo è esaurito.
Contenuti vuoti: se un giocatore invia stringa vuota o canvas bianco allo scadere, trattarlo come AFK (afkPenaltyPoints).
EOF
echo "Salvato su ~/Desktop/GAME_DESIGN_SPEC.md"
Code
Se preferisci averlo anche come file JSON separato (`config.default.json`) pronto per il progetto, dimmelo e ti preparo subito anche il comando per creare l'intera cartella base dell'app!