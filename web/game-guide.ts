import { arcadePresentation } from './arcade/core/presentation.ts'
import type { Snapshot } from '../src/room.ts'

type Guide = {
  activity: string
  duration?: string
  instructions: string
  scoring: string
}

// The lobby, rules screen and host settings describe the same configured round.
export function gameGuide(s: Snapshot): Guide {
  const arcade = arcadePresentation(s.arcade?.key ?? s.gameId)?.guide
  if (s.arcade || arcade) {
    return {
      activity: 'Arcade',
      instructions: '',
      scoring: '',
      ...arcade,
      duration: s.arcade ? `${s.arcade.duration} s` : arcade?.duration,
    }
  }
  switch (s.gameId) {
    case 'trivia':
      return {
        activity: `${s.triviaRules.questionsCount} domande`,
        duration: `${s.triviaRules.answerTimeSec} s a domanda`,
        instructions: 'Scegli una risposta tra le quattro opzioni. Dopo ogni domanda vedrai la soluzione e la spiegazione.',
        scoring: `Ogni risposta esatta vale ${s.triviaRules.correctPoints} punti, con ${s.scoring.speedBonusPoints} in più per il più veloce.`,
      }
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
  return { activity: s.title, instructions: '', scoring: '' }
}

export function phaseName(s: Snapshot): string {
  if (s.flash) return 'Sfida lampo · ' + s.flash.title
  const q = s.question
  if (s.phase === 'ROUND_INTRO') return 'Preparazione'
  if (s.phase === 'ROUND_SCOREBOARD') return 'Classifica del round'
  if (!q) return 'Podio finale'
  const labels = {
    quiz: 'Quiz', poll: 'Sondaggio', write: 'Scrittura', duel: 'Voto sulle risposte',
    draw: 'Disegno', art_vote: 'Voto sui disegni', title_write: 'Titolo falso',
    title_vote: 'Cerca il titolo vero', meme_write: 'Didascalie', meme_vote: 'Voto sui meme',
    guess_choose: 'Scelta della parola', guess_draw: 'Disegno e tentativi',
    chain_write: q.index === 1 ? 'Frase iniziale' : !s.me ? 'Disegno o descrizione' : 'Descrizione',
    chain_draw: 'Disegno', chain_show: 'Catene in mostra', chain_vote: 'Voto sulle catene',
    final_bet: 'Puntate', final_quiz: 'Quiz finale',
    prefer_vote: q.stage === 'revote' ? 'Rivoto' : q.stage === 'cavia' ? 'Cavia' : 'Dilemma',
    prefer_speech: q.stage === 'speechA' ? 'Arringa A' : 'Arringa B',
    infame: q.stage === 'night' ? 'Notte' : q.stage === 'discussion' ? 'Discussione' :
      q.stage === 'tiebreak' ? 'Ballottaggio' : 'Votazione',
    arcade: s.title,
    bunny: q.bunny?.stage === 'prepare' ? 'Preparazione' : q.bunny?.category ?? 'Turno',
  }
  const name = labels[q.kind]
  if (s.phase !== 'PHASE_REVEAL') return name
  if (q.kind === 'guess_draw') return 'Soluzione'
  if (q.kind === 'final_bet') return 'Puntate chiuse'
  if (['write', 'draw', 'meme_write', 'title_write'].includes(q.kind)) return name + ' · Tempo concluso'
  if (q.kind === 'infame' && q.stage === 'night') return 'Fine della notte'
  return q.result && q.expected ? 'Risultati · ' + name : name + ' · Fine fase'
}

export function phaseRules(s: Snapshot): Record<string, string> {
  switch (s.gameId) {
    case 'trivia':
      return {
        answerTimeSec: `Puoi inviare subito la risposta o cambiare selezione fino allo scadere del tempo. Allo zero vale l’ultima selezione. Se non rispondi ricevi ${s.scoring.afkPenaltyPoints} punti.`,
      }
    case 'sputtanamento':
      return {
        answerTimeSec: `Nei quiz, una serie di ${s.scoring.streakTarget} risposte giuste vale ${s.scoring.streakBonusPoints} punti extra. Nei sondaggi, se più persone arrivano prime a pari merito, valgono tutte. Se non rispondi ricevi ${s.scoring.afkPenaltyPoints} punti.`,
      }
    case 'botta_risposta':
      return {
        writeTimeSec: 'Scrivi fino a 180 caratteri per ogni frase assegnata. Se sei a corto di idee, usa il tasto panico.',
        voteTimeSec: `Non puoi votare la tua risposta. Se scegli una risposta vincente guadagni ${s.scoring.sniperVoteBonusPoints} punti. In parità ${s.duelRules.tieSplitPoints ? 'gli autori dividono il premio' : 'vince chi ha inviato prima'}.`,
      }
    case 'galleria_orrori':
      return {
        drawTimeSec: 'Rappresenta la frase segreta e invia il disegno dal telefono prima dello scadere del tempo.',
        fakeTitleWriteTimeSec: 'Inventa un titolo plausibile per convincere gli altri a sceglierlo al posto di quello vero.',
        voteTimeSec: s.galleryRules.variant === 'duels'
          ? 'Confronta i disegni e vota il tuo preferito. Non puoi votare il tuo.'
          : 'Cerca il titolo originale tra le proposte e conferma la scelta.',
      }
    case 'indovina_parola':
      return {
        chooseTimeSec: 'Chi disegna sceglie una delle tre parole. Se il tempo scade, viene selezionata la prima.',
        guessTimeSec: 'Il disegno appare in diretta. Puoi riprovare dopo un errore. Il turno finisce quando tutti hanno indovinato o scade il tempo.',
      }
    case 'catena_disegni':
      return {
        writeTimeSec: 'Inizia con una frase. Quando ricevi un disegno, descrivilo in massimo 180 caratteri.',
        drawTimeSec: 'Disegna la frase ricevuta. Il prossimo giocatore vedrà solo il tuo disegno.',
        showTimeSec: 'Guardate insieme come ogni frase è cambiata di mano in mano.',
        voteTimeSec: 'Vota una catena diversa da quella che hai iniziato.',
      }
    case 'fabbrica_meme':
      return {
        writeTimeSec: s.memeRules.mode === 'cards' ? 'Scegli una carta e conferma la didascalia.' : 'Scrivi una didascalia di massimo 180 caratteri e inviala.',
        voteTimeSec: 'Per ogni immagine scegli la didascalia più divertente tra quelle degli altri giocatori.',
      }
    case 'preferiresti':
      return {
        standardVoteTimeSec: 'Se tutti votano la stessa opzione, nessuno guadagna punti.' + (s.preferRules.allInEnabled ? ` Con ALL-IN moltiplichi il premio per ${s.preferRules.allInMultiplier}, ma se perdi ti viene sottratto il premio base.` : ''),
        caviaVoteTimeSec: 'La Cavia sceglie in segreto. Gli altri cercano di prevedere cosa sceglierà.',
        debateSpeechPerPlayerSec: 'Se il voto è equilibrato, un giocatore per parte difende la propria scelta. Parla prima A, poi B.',
        debateRevoteTimeSec: 'I difensori si astengono. Tutti gli altri votano di nuovo. In parità nessuna parte vince.',
      }
    case 'bunny_hops':
      return {
        prepareTimeSec: 'Controlla la tua squadra e chi suggerisce. Ogni squadra affronta una volta ciascuna delle tre prove.',
        turnTimeSec: 'Mimo solo con gesti ed espressioni. Per descrivere evita gesti, traduzioni e parti della parola. Per le canzoni canticchia solo la melodia.',
      }
    case 'infame':
      return {
        nightActionTimeSec: 'Il Guardone verifica se una persona è Infame. Lo Scambiaruoli scambia i ruoli di altri due giocatori. Gli altri confermano di aver letto il ruolo.',
        discussionTimeSec: 'Discutete dei sospetti. Gli Infami devono evitare la condanna. Lo Scemo cerca di farsi condannare.',
        voteTimeSec: 'Contano i ruoli dopo lo scambio. Se viene condannato lo Scemo, vince lui. Altrimenti basta condannare un Infame per far vincere gli innocenti. Se nessun Infame viene condannato, vincono gli Infami.',
        tiebreakerVoteTimeSec: 'Si rivota solo tra i giocatori in parità. Se la parità persiste, decide il sorteggio.',
      }
    case 'finale':
      return {
        betTimeSec: 'Scegli una puntata entro il limite mostrato sul telefono. I sabotaggi sullo stesso finalista non si sommano.',
        answerTimeSec: 'Rispondono solo i finalisti. Se il finalista su cui hai puntato non risponde, la puntata ti viene restituita.',
      }
  }
  return {}
}
