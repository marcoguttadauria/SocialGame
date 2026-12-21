import type { Snapshot } from '../src/room.ts'

type Guide = {
  activity: string
  duration?: string
  instructions: string
  scoring: string
}

// The lobby, rules screen and host settings describe the same configured round.
export function gameGuide(s: Snapshot): Guide {
  switch (s.gameId) {
    case 'sputtanamento':
      return {
        activity: `${s.rules.questionsCount} domande`,
        duration: `${s.rules.answerTimeSec} s a domanda`,
        instructions:
          'Nei quiz scegli la risposta giusta. Nei sondaggi scegli la persona che secondo te riceverà più voti. Puoi cambiare scelta fino allo scadere del tempo o inviarla subito.',
        scoring: `Ogni risposta esatta vale ${s.rules.quizCorrectPoints} punti, con ${s.scoring.speedBonusPoints} in più per il più veloce. Indovinare il voto del gruppo vale ${s.rules.pollMajorityMatchPoints} punti.`,
      }
    case 'botta_risposta':
      return {
        activity: 'Scrittura e voto',
        duration: `${s.duelRules.writeTimeSec} s per scrivere`,
        instructions:
          'Completa la frase sul telefono. Poi vota la risposta più divertente. Gli autori restano anonimi fino al risultato.',
        scoring: `La vittoria vale ${s.duelRules.winDuelPoints} punti base. Il tasto panico invia una risposta pronta con premio ×${s.duelRules.panicCardPointMultiplier}.`,
      }
    case 'galleria_orrori': {
      const duel = s.galleryRules.variant === 'duels'
      return {
        activity: 'Disegno e voto',
        duration: `${s.galleryRules.drawTimeSec} s per disegnare`,
        instructions: duel
          ? 'Disegna la frase segreta sul telefono. Poi vota il disegno migliore.'
          : 'Disegna la frase, inventa un titolo falso per un altro disegno e prova a riconoscere i titoli veri.',
        scoring: duel
          ? `La vittoria vale ${s.galleryRules.winDuelPoints} punti, divisi in caso di parità.`
          : `Guadagni ${s.galleryRules.guessRealTitlePoints} punti se riconosci il titolo vero e ${s.galleryRules.trickVoterPoints} per ogni giocatore che inganni.`,
      }
    }
    case 'indovina_parola': {
      const rules = s.drawingGuessRules
      return {
        activity: 'Disegno in diretta',
        duration: `${rules.guessTimeSec} s per turno`,
        instructions:
          'A turno, scegli una parola e disegnala sul telefono senza lettere né numeri. Gli altri guardano lo schermo e provano a indovinare.',
        scoring: `Il primo a indovinare guadagna ${rules.firstGuessPoints} punti, gli altri ${rules.guessPoints}. Chi disegna guadagna ${rules.artistPoints} punti se qualcuno indovina.`,
      }
    }
    case 'catena_disegni':
      return {
        activity: 'Frasi, disegni e descrizioni',
        instructions:
          'Scrivi una frase, poi disegna o descrivi ciò che ricevi. Alla fine vedrete tutte le catene e voterete la più divertente.',
        scoring: `Chi ha scritto la frase iniziale della catena vincente guadagna ${s.drawingChainRules.winPoints} punti, divisi in caso di parità.`,
      }
    case 'fabbrica_meme':
      return {
        activity: 'Didascalie e voto',
        duration: `${s.memeRules.writeTimeSec} s per la didascalia`,
        instructions: `${s.memeRules.mode === 'cards' ? 'Scegli' : 'Scrivi'} una didascalia per l’immagine, poi vota il meme migliore.`,
        scoring: `Il primo posto vale ${s.memeRules.winGroupPoints} punti. Nei gruppi da quattro in su il secondo vale ${s.memeRules.secondPlacePoints}. In parità il premio si divide.`,
      }
    case 'preferiresti':
      return {
        activity: `${s.preferRules.questionsCount} dilemmi`,
        duration: `${s.preferRules.standardVoteTimeSec} s per scegliere`,
        instructions:
          'Scegli tra due opzioni. Nella Cavia prova a indovinare la sua scelta. Se il gruppo si spacca, ascolta le arringhe prima di rivotare.',
        scoring: `La maggioranza vale ${s.preferRules.majorityPoints} punti, la minoranza coraggiosa ${s.preferRules.braveMinorityPoints}. Indovinare la scelta della Cavia vale ${s.preferRules.caviaGuesserPoints} punti. L’arringa vincente premia il difensore con ${s.preferRules.debateWinnerPoints} punti e la squadra con ${s.preferRules.debateWinningSidePoints}.`,
      }
    case 'bunny_hops':
      return {
        activity: 'Mimo, descrizione e canzoni',
        duration: `${s.bunnyRules.turnTimeSec} s per turno`,
        instructions:
          'Due squadre, tre prove. Fai indovinare la carta solo con gesti, descrivendola senza dire la soluzione o canticchiando senza parole. Tieni nascosto il telefono. Puoi passare e annullare l’ultimo punto. Le carte possono essere volgari.',
        scoring: `Ogni prova vale 3 punti squadra, 1 a testa in parità con risposte. Premi individuali per chi ha indovinato almeno una carta in squadra · vittoria ${s.bunnyRules.winPoints}, parità ${s.bunnyRules.tiePoints}, sconfitta ${s.bunnyRules.losePoints}.`,
      }
    case 'infame':
      return {
        activity: 'Ruoli segreti e voto',
        instructions:
          'Scopri il tuo ruolo senza mostrare il telefono. Compi la tua azione di notte. Poi discutete e votate chi giustiziare.',
        scoring: `La vittoria vale ${s.infameRules.innocentWinPoints} punti per gli innocenti, ${s.infameRules.infameWinPoints} per gli Infami e ${s.infameRules.scemoWinPoints} per lo Scemo.`,
      }
    case 'finale':
      return {
        activity: 'Quiz, puntate e sabotaggi',
        instructions:
          'I finalisti puntano e rispondono a un quiz. Gli altri puntano su un finalista e ne sabotano uno.',
        scoring: `Una risposta corretta vale ${s.finaleRules.correctPoints * s.finaleRules.pointMultiplier} punti, dimezzati in caso di sabotaggio, più la puntata. Una risposta errata fa perdere la puntata.`,
      }
  }
}
