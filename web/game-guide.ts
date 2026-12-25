import { arcadePresentation } from './arcade/core/presentation.ts'
import { cardPacks, type CardPack } from '../src/match-settings.ts'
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
          'A turno, scegli una parola o una frase e disegnala sul telefono senza lettere né numeri. Gli altri guardano lo schermo e provano a indovinare.',
        scoring: `Ogni risposta corretta vale fino a ${rules.firstGuessPoints} punti, in proporzione al tempo rimanente. Chi disegna guadagna ${rules.artistPoints} punti se qualcuno indovina.`,
      }
    }
    case 'catena_disegni':
      return {
        activity: 'Frasi, disegni e descrizioni',
        instructions:
          'Scrivi una frase senza limite di tempo. Quando tutti hanno inviato, ciascuno disegna o descrive ciò che riceve. Alla fine guardate tutte le catene e votate la più divertente.',
        scoring: `Chi ha scritto la frase iniziale della catena vincente guadagna ${s.drawingChainRules.winPoints} punti, divisi in caso di parità.`,
      }
    case 'fabbrica_meme':
      return {
        activity: 'Didascalie e voto',
        duration: `${s.memeRules.writeTimeSec} s per la didascalia`,
        instructions: `${s.memeRules.mode === 'cards' ? 'Scegli' : 'Scrivi'} una didascalia per l’immagine, poi vota il meme migliore.`,
        scoring: `Il primo posto vale ${s.memeRules.winGroupPoints} punti. Nei gruppi da quattro in su il secondo vale ${s.memeRules.secondPlacePoints}. In parità il premio si divide.`,
      }
    case 'secret_hitler':
      return {
        activity: '5–10 giocatori · Ruoli segreti',
        duration: 'Senza timer',
        instructions: 'Controlla il tuo ruolo sul telefono. A turno, il Presidente propone un Cancelliere e tutti votano la fiducia. Il governo eletto approva una legge in segreto. Discutete per capire chi sta mentendo.',
        scoring: 'I liberali vincono con 5 leggi liberali o eliminando Hitler. I fascisti vincono con 6 leggi fasciste o se Hitler diventa Cancelliere quando sono già in vigore almeno 3 leggi fasciste. Ogni vincitore riceve 300 punti, anche se eliminato.',
      }
    case 'deception':
      return {
        activity: '4–12 giocatori · fino a 14 con l’espansione',
        instructions: 'Controlla il tuo ruolo in segreto. L’assassino sceglie un suo strumento e un suo indizio. Il medico legale guida il gruppo in silenzio, segnando le tessere. Trova entrambe le carte prima della fine dell’ultima presentazione.',
        scoring: 'L’assassino e i suoi alleati vincono se il caso resta irrisolto o con il capovolgimento. Altrimenti vince la squadra degli investigatori. Ogni vincitore guadagna 300 punti.',
      }
    case 'codenames':
      return {
        activity: '2–16 giocatori · 25 parole',
        instructions: 'Ogni squadra sceglie un capo spia. Solo i capi spia vedono la chiave. A turno danno una parola e un numero. Gli agenti discutono e uno di loro conferma una carta alla volta. Evitate l’assassino!',
        scoring: 'Vince chi trova tutti i propri agenti o se gli avversari scoprono l’assassino. Ogni vincitore guadagna 300 punti in classifica.',
      }
    case 'wavelength':
      return {
        activity: s.waveRules?.mode === 'coop' || s.active < 4 ? 'Cooperativa · 7 carte' : 'Due squadre · 10 punti',
        instructions: 'Il Sensitivo conferma la carta, guarda il bersaglio segreto e dà un indizio a voce. I compagni confermano la lancetta. Se ci sono avversari, confermano il lato. Dopo il risultato il Sensitivo fa partire la mano successiva.',
        scoring: 'I settori valgono 2, 3 o 4 punti. Gli avversari guadagnano 1 se indovinano il lato, salvo un centro perfetto. In cooperativa il centro vale 3 e aggiunge una carta. Chi vince ottiene 300 punti in classifica.',
      }
    case 'alta_marea':
      return {
        activity: '2–8 giocatori · fino a 6 onde',
        instructions: 'Punta sul numero di prese che farai. Inizia il mazziere, poi si procede in ordine. La carta più alta vince la presa e chi vince apre la successiva. Segui la missione della mano.',
        scoring: 'Ogni presa in più o in meno vale un’onda di penalità. A fine mano, se qualcuno ha almeno 6 onde, vince chi ne ha meno. Ogni vincitore guadagna 300 punti in classifica.',
      }
    case 'preferiresti':
      return {
        activity: `${s.preferRules.questionsCount} dilemmi`,
        duration: `${s.preferRules.standardVoteTimeSec} s per scegliere`,
        instructions:
          'Scegli tra due opzioni. Nella Cavia prova a indovinare la sua scelta. Se il gruppo si spacca, ascolta le arringhe prima di rivotare.',
        scoring: `La maggioranza vale ${s.preferRules.majorityPoints} punti, la minoranza coraggiosa ${s.preferRules.braveMinorityPoints}. Indovinare la scelta della Cavia vale ${s.preferRules.caviaGuesserPoints} punti. L’arringa vincente premia il difensore con ${s.preferRules.debateWinnerPoints} punti e la squadra con ${s.preferRules.debateWinningSidePoints}.`,
      }
    case 'obiezione': {
      const r = s.debateRules
      const pack = cardPacks[r.pack as CardPack]
      return {
        activity: `${pack} · ${r.target} ${r.target === 1 ? 'carta' : 'carte'} per vincere`,
        duration: `${r.teamTimeSec} s per squadra e carta`,
        instructions: `Il giudice legge la tesi e assegna i ruoli. Parla prima l’attacco, poi la difesa. Ogni squadra ha ${r.exchanges === 1 ? 'un intervento' : r.exchanges + ' interventi'}. Vale solo il criterio estratto. ${r.helps ? 'Solo la prima squadra che chiede aiuto vede gli spunti.' : 'Si gioca senza aiuti.'}`,
        scoring: `Per ogni carta assegnata, ${r.cardPoints} punti a ciascun vincitore e ${r.judgePoints} al giudice. Vince il turno chi arriva a ${r.target} ${r.target === 1 ? 'carta' : 'carte'}.`,
      }
    }
    case 'bunny_hops':
      return {
        activity: 'Mimo, descrizione e canzoni',
        duration: `${s.bunnyRules.turnTimeSec} s per turno`,
        instructions:
          'Due squadre, tre prove. Fai indovinare la carta solo con gesti, descrivendola senza dire la soluzione o canticchiando senza parole. Tieni nascosto il telefono. Segna la carta come indovinata, passata o sbagliata. Puoi annullare l’ultimo punto. Le carte possono essere volgari.',
        scoring: `Ogni prova vale 3 punti squadra, 1 a testa in parità con risposte. Premi individuali per chi ha indovinato almeno una carta in squadra · vittoria ${s.bunnyRules.winPoints}, parità ${s.bunnyRules.tiePoints}, sconfitta ${s.bunnyRules.losePoints}.`,
      }
    case 'infame':
      return {
        activity: 'Ruoli segreti e voto',
        instructions:
          'Scopri il tuo ruolo senza mostrare il telefono. Compi la tua azione di notte. Poi discutete e votate chi giustiziare.',
        scoring: `La vittoria vale ${s.infameRules.innocentWinPoints} punti per gli innocenti, ${s.infameRules.infameWinPoints} per gli Infami e ${s.infameRules.scemoWinPoints} per lo Scemo.`,
      }
    case 'impostore': {
      const r = s.impostoreRules
      return {
        activity: `Indizi e bluff · ${cardPacks[r.pack as CardPack]}`,
        duration: `${r.clueTimeSec} s per indizio`,
        instructions: 'Tutti vedono la categoria. Da 4 a 6 giocatori c’è un impostore, da 7 a 10 ce ne sono due, da 11 a 14 tre e da 15 a 16 quattro. Solo gli altri vedono la parola. Fate tre giri di indizi fino a sei giocatori e due da sette in su. Dopo l’ultimo giro, discutete e votate in segreto.',
        scoring: `Ogni impostore riceve ${r.impostorPoints} punti se il ballottaggio resta senza verdetto, viene accusato un innocente o l’impostore accusato indovina la parola. Se il tentativo fallisce, ogni innocente che lo ha votato nella votazione decisiva riceve ${r.detectivePoints} punti. Se al primo voto non risponde nessuno, il turno vale zero punti.`,
      }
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

// Dettagli comuni alle guide in lobby, nella configurazione e durante il round.
export function gameDetails(s: Snapshot): string[] {
  switch (s.gameId) {
    case 'sputtanamento': return ['Nei sondaggi scegli tra i giocatori connessi; fino a sei candidati non puoi votare te stesso. In caso di parità sono validi tutti i più votati.']
    case 'trivia': return ['L’host sceglie mazzi e categorie nelle impostazioni. Una risposta errata vale zero; una risposta mancante comporta la penalità indicata sotto.']
    case 'botta_risposta': return ['Le risposte sono anonime fino alla rivelazione. Con più partecipanti si formano duelli o un triello. Le risposte mancanti e i voti mancati comportano la penalità AFK; possono applicarsi bonus e moltiplicatori per il risultato della votazione e la taglia sul leader.']
    case 'galleria_orrori': return [s.galleryRules.variant === 'duels' ? 'I disegni sono anonimi fino alla rivelazione. Una tela vuota è una risposta mancante; possono applicarsi bonus e penalità dei confronti creativi.' : 'Per ogni disegno votano solo i giocatori diversi dall’autore del disegno e dall’autore del titolo falso.']
    case 'indovina_parola': return ['Chi disegna non può usare lettere o numeri. Gli altri inviano tentativi e possono riprovare dopo un errore.']
    case 'catena_disegni': return ['Le catene avanzano in parallelo: ognuno vede soltanto l’ultimo contributo. Con almeno cinque giocatori ci sono più passaggi. Se manca un contributo si passa avanti l’ultimo disponibile.']
    case 'fabbrica_meme': return ['Le didascalie restano anonime fino alla rivelazione. Nei gruppi grandi votano i giocatori delle altre batterie; nell’arena unica non è permesso l’autovoto. Possono applicarsi bonus e penalità dei confronti creativi.']
    case 'secret_hitler': return [
      'Oltre a Hitler ci sono 1 fascista in 5–6, 2 in 7–8 e 3 in 9–10. Gli altri sono liberali. I fascisti si conoscono e sanno chi è Hitler. Hitler conosce il suo alleato solo in 5–6.',
      'La presidenza parte a sorte e segue l’ordine di ingresso. Il Presidente candida un’altra persona. Sono esclusi gli ultimi due eletti, ma con 5 giocatori in vita o meno resta escluso solo l’ultimo Cancelliere.',
      'Votate tutti, candidati compresi. I voti diventano pubblici insieme. I sì devono superare la metà dei voti. Al terzo fallimento consecutivo entra in vigore la prima legge del mazzo, senza poteri. I limiti di candidatura decadono. Ogni legge azzera il contatore.',
      'Il mazzo contiene 6 leggi liberali e 11 fasciste. In silenzio, il Presidente ne pesca 3 e ne scarta 1. Il Cancelliere approva 1 delle 2 rimaste. Tenete nascoste le carte. Dopo potete mentire sulle vostre scelte.',
      'I poteri sono obbligatori. Il Presidente può vedere le prime 3 leggi in ordine, indagare sul partito di qualcuno una sola volta per persona, scegliere un Presidente per una sola elezione o eliminare un giocatore. Chi è eliminato tace e non vota.',
      'Dopo la quinta legge fascista il Cancelliere può chiedere il veto. Se il Presidente accetta, le carte sono scartate e il contatore avanza. Se rifiuta, il Cancelliere deve approvare una legge.',
    ]
    case 'deception': return [
      'Il medico sceglie il luogo e piazza sei segnalini, in qualsiasi ordine. Dal primo potete discutere. Nei giri successivi cambia una tessera, conservando luogo e causa del decesso.',
      'Tutti tranne il medico hanno un distintivo. Anche durante una presentazione puoi scegliere due carte della stessa persona, diversa da te, e confermare il tentativo. Dopo un errore puoi ancora parlare.',
      'Da sei giocatori il complice può aiutare l’assassino. Il testimone conosce entrambi senza sapere chi è chi. Se il caso viene risolto, l’assassino può ancora vincere riconoscendo il testimone.',
      'La Guardia del corpo conosce il Testimone e può depistare l’assassino. Non dichiarate il vostro ruolo durante il caso.',
      'Dopo le prime presentazioni il Tecnico di laboratorio può verificare in segreto una carta. Poi l’Infiltrato toglie un distintivo, anche il proprio. Solo l’Infiltrato tra i tre nuovi ruoli vince con l’assassino.',
      'Con la variante eventi, dopo il primo giro potete pescare un evento al posto di una nuova tessera. Seguite le istruzioni sul telefono.',
    ]
    case 'codenames': return [
      'Scegli in alto la lingua delle carte sul tuo telefono. La griglia è la stessa per tutti. Concordate la lingua degli indizi, che restano come li scrivete. Le parole sulle carte ancora da scoprire sono vietate in tutte le lingue disponibili.',
      'Chi inizia ha 9 agenti, gli avversari 8. Le altre carte nascondono 7 civili e un assassino. La chiave indica i rossi con un triangolo e i blu con un cerchio.',
      'Collega le parole per significato, senza gesti né riferimenti alle lettere o alla posizione. Evita parole ancora in gioco, loro parti e derivati. Se concordate che un indizio è irregolare, il capo spia può annullarlo prima del primo tentativo. Perde il turno e gli avversari possono coprire un proprio agente.',
      'Fate almeno un tentativo. Dopo ogni successo potete passare oppure continuare fino al numero indicato più uno. Con zero nessuna carta da trovare è legata all’indizio. Con ∞ il numero è segreto. Entrambi consentono tentativi illimitati.',
      'Un civile o un avversario chiude il turno. Scoprire l’ultimo agente avversario fa vincere gli altri.',
      'In tre, un agente estratto gioca per entrambe le squadre e prende i punti insieme al capo spia vincitore. In due o in cooperativa siete rossi. Dopo ogni turno il capo spia copre una carta blu. Vincete se finite prima dei blu e il vostro punteggio è il numero di blu rimasti.',
    ]
    case 'wavelength': return [
      'Da 2 giocatori. In automatico si gioca tutti insieme in 2 o 3, a squadre da 4 in su. La cooperativa è disponibile anche per gruppi più grandi.',
      'Dai una sola idea, esistente e pertinente, senza usare gli estremi, sinonimi o numeri per indicare la posizione. Per esempio, tra caldo e freddo puoi dire «caffè». Evita spiegazioni e gesti.',
      'La seconda squadra parte da 1. Il Sensitivo cambia a ogni mano. Con un centro da 4, se siete ancora sotto giocate di nuovo. A 10 o più vince chi è avanti. In parità si gioca una mano per parte finché qualcuno prevale.',
      'In cooperativa saltate la scelta del lato. Esaurite le sette carte e gli eventuali bonus, vincete con almeno 16 punti.',
    ]
    case 'alta_marea': return ['Le 55 carte numerate valgono da 1 a 55. Il colore non conta. Quando giochi il Jolly scegli un valore da 0 a 56. A parità prevale la prima carta giocata.', 'Il mazziere cambia a ogni mano. La missione indica quante carte ricevi e può cambiare le regole o aggiungere penalità. In modalità Prima partita si usano sempre 5 carte senza missioni.']
    case 'preferiresti': return ['La minoranza coraggiosa deve avere almeno due giocatori e rispettare la soglia prevista. Un dissidente solitario può perdere punti. Nella Cavia tutti provano a prevedere una scelta segreta; se la Cavia non risponde, le previsioni non assegnano punti.']
    case 'obiezione': return ['Il giudice valuta il criterio estratto, non la propria opinione sulla tesi. I ruoli restano invariati per il turno. Se viene rimosso il giudice o se una squadra resta senza giocatori, il turno si interrompe.']
    case 'bunny_hops': return ['Nel mimo non usare parole, suoni, oggetti o lettere. Nella descrizione non usare parti o derivati della soluzione, gesti, suoni, traduzioni o indizi sulle lettere. Nelle canzoni canticchia senza parole, gesti, oggetti o registrazioni. I passaggi sono illimitati.', 'Se entrambe le squadre restano a zero non si assegnano punti. Se alla conclusione una squadra ha meno di due giocatori connessi il round è annullato.']
    case 'infame': return ['Gli Infami si conoscono. Il Guardone vede la fazione iniziale; lo Scambiaruoli cambia i ruoli finali, che determinano la vittoria. Si può votare anche se stessi. Senza voti iniziali validi non viene giustiziato nessuno.', 'Se viene giustiziato uno Scemo, vince solo lo Scemo giustiziato. Altrimenti vincono gli innocenti se viene giustiziato almeno un Infame, oppure gli Infami se non ne viene giustiziato nessuno.']
    case 'finale': return ['Fino a sei giocatori partecipano tutti; con più giocatori accedono i primi in classifica, inclusi i pari merito sulla soglia. La puntata si sceglie prima della domanda. Gli altri giocatori puntano su un finalista e ne scelgono uno da sabotare.']
    case 'panico_totale': return ['Ogni round contiene dieci prove diverse in ordine casuale. Segui il comando sullo schermo o sul telefono. I risultati appaiono dopo ogni prova; chi resta inattivo per tutto il round riceve zero punti, senza penalità.']
    default: return []
  }
}

export function phaseName(s: Snapshot): string {
  if (s.flash) return 'Sfida lampo · ' + s.flash.title
  const q = s.question
  if (s.phase === 'ROUND_INTRO') return 'Preparazione'
  if (s.phase === 'ROUND_SCOREBOARD') return 'Classifica del round'
  if (!q) return 'Podio finale'
  if (q.kind === 'wavelength') {
    if (!q.wave) return 'Wavelength'
    const label = {card:'Carta', clue:'Indizio', dial:'Quadrante', side:'Pronostico', reveal:'Bersaglio'}
    return (q.wave.finished ? 'Fine partita' : (q.wave.tiebreak ? 'Spareggio' : 'Mano') + ' ' + q.index) + ' · ' + label[q.wave.stage]
  }
  const clueRound = q.impostore?.clueRound
  const impostoreStages = {
    clue: clueRound && clueRound.count > 1 ? `Giro di indizi ${clueRound.index} di ${clueRound.count}` : 'Indizi',
    discussion: 'Discussione',
    vote: 'Votazione',
    extra_clue: 'Indizi supplementari',
    runoff: 'Ballottaggio',
    guess: 'Ultimo tentativo',
  }
  const labels = {
    secret_hitler: q.parliament?.stage === 'roles' ? 'Ruoli segreti' : q.result ? 'Verdetto' : 'Elezione ' + q.index,
    deception: q.deception ? {
      lab: 'Fase degli alleati', revoke: 'Fase degli alleati',
      crime: 'Il crimine', location: 'Luogo', mark: 'Raccolta prove', move: 'Cambio indizio',
      discussion: 'Discussione', present: 'Presentazioni', replace: 'Sostituzione', remove: 'Testimone',
      bonus: 'Tentativo extra', exclude: 'Prova esclusa', counter: 'Capovolgimento', result: 'Verdetto',
    }[q.deception.stage] : 'Deception',
    codenames: q.code ? { roles: 'Ruoli', clue: 'Indizio', guess: 'Ricerca', bonus: 'Bonus', enemy: 'Avversari', result: 'Fine partita' }[q.code.stage] : 'Codenames',
    alta_marea: q.tide?.stage === 'bid' ? 'Puntate' : q.tide?.stage === 'preview' ? 'Memoria' :
      q.tide?.stage === 'link' ? 'Compagno' : q.tide?.stage === 'pass' || q.tide?.stage === 'swap' || q.tide?.stage === 'pick' ? 'Scambio' : `Presa ${q.index} / ${q.count}`,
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
    impostore: q.impostore ? impostoreStages[q.impostore.stage] : 'Indizi',
    arcade: s.title,
    debate: q.debate?.stage === 'assign' ? 'Scelta dei ruoli'
      : q.debate?.stage === 'prepare' ? 'Preparazione'
      : q.debate?.stage === 'speech' ? `${q.debate.speaking === q.debate.attacking ? 'Attacco' : 'Difesa'} · ${q.debate.exchange}/${s.debateRules.exchanges}`
      : 'Verdetto',
    bunny: q.bunny?.stage === 'prepare' ? 'Preparazione' : q.bunny?.category ?? 'Turno',
  }
  const name = labels[q.kind]
  if (s.phase !== 'PHASE_REVEAL') return name
  if (q.kind === 'secret_hitler' || q.kind === 'codenames' || q.kind === 'deception') return name
  if (q.kind === 'debate') return q.debate?.finished ? 'Fine turno' : 'Carta conclusa'
  if (q.kind === 'guess_draw') return 'Soluzione'
  if (q.kind === 'final_bet') return 'Puntate chiuse'
  if (['write', 'draw', 'meme_write', 'title_write'].includes(q.kind)) return name + ' · Tempo concluso'
  if (q.kind === 'infame' && q.stage === 'night') return 'Fine della notte'
  if (q.kind === 'impostore') return 'Risultato'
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
        chooseTimeSec: 'Chi disegna sceglie una delle tre proposte. Se il tempo scade, viene selezionata la prima.',
        guessTimeSec: 'Il disegno appare in diretta. Puoi riprovare dopo un errore. Il turno finisce quando tutti hanno indovinato o scade il tempo.',
      }
    case 'catena_disegni':
      return {
        writeTimeSec: 'Quando ricevi un disegno, descrivilo in massimo 180 caratteri.',
        drawTimeSec: 'Disegna la frase ricevuta. Il prossimo giocatore vedrà solo il tuo disegno.',
        showTimeSec: 'Premi Visualizzato dopo aver guardato la catena. Si prosegue quando tutti hanno confermato o quando scade il tempo.',
        voteTimeSec: 'Vota una catena diversa da quella che hai iniziato.',
      }
    case 'fabbrica_meme':
      return {
        writeTimeSec: s.memeRules.mode === 'cards' ? 'Scegli una carta e conferma la didascalia.' : 'Scrivi una didascalia di massimo 180 caratteri e inviala.',
        voteTimeSec: 'Per ogni immagine scegli la didascalia più divertente tra quelle degli altri giocatori.',
      }
    case 'deception':
      return { speechTimeSec: 'Si parla in ordine di ingresso, partendo da chi segue il medico. Solo un tentativo di soluzione può interrompere chi parla.' }
    case 'wavelength':
      return {
        card: 'Il Sensitivo può cambiare la scelta fino a «Conferma carta». Dopo aver parlato preme «Ho dato l’indizio» e resta in silenzio.',
        dial: 'I compagni spostano la lancetta e uno di loro conferma per tutti. Gli avversari scelgono sinistra o destra e premono «Conferma pronostico».',
        reveal: 'Il risultato resta visibile finché il Sensitivo conferma. Sulla classifica tocca all’host premere «Continua».',
        timing: s.phase === 'LOBBY' ? 'Il timer è facoltativo e riguarda solo quadrante e pronostico.' : s.waveRules?.timed
          ? 'Solo quadrante e pronostico hanno un limite di tempo. Allo scadere vale la posizione condivisa o la prima scelta ancora selezionata. Senza risposta si ottengono zero punti.'
          : 'Si gioca senza limiti di tempo. In lobby puoi attivare il timer solo per il quadrante e il pronostico.',
      }
    case 'alta_marea':
      return {
        bidTimeSec: 'Il totale delle puntate deve essere diverso dalle prese disponibili. L’ultimo giocatore vede solo le puntate consentite.',
        playTimeSec: 'Gioca una carta a ogni presa. Se il tempo scade vale la tua ultima scelta, oppure la prima opzione valida. Le missioni Lampo e Nebbia hanno anteprime di 3 e 5 secondi.',
      }
    case 'preferiresti':
      return {
        standardVoteTimeSec: 'Se tutti votano la stessa opzione, nessuno guadagna punti.' + (s.preferRules.allInEnabled ? ` Con ALL-IN moltiplichi il premio per ${s.preferRules.allInMultiplier}, ma se perdi ti viene sottratto il premio base.` : ''),
        caviaVoteTimeSec: 'La Cavia sceglie in segreto. Gli altri cercano di prevedere cosa sceglierà.',
        debateSpeechPerPlayerSec: 'Se il voto è equilibrato, un giocatore per parte difende la propria scelta. Parla prima A, poi B.',
        debateRevoteTimeSec: 'I difensori si astengono. Tutti gli altri votano di nuovo. In parità nessuna parte vince.',
      }
    case 'obiezione':
      return {
        assignTimeSec: 'Il giudice (Dio) assegna attacco (Hitler) e difesa (Gandhi). Se non sceglie, attacca A sulle carte dispari e B sulle pari.',
        prepareTimeSec: `Il giudice dà il via. ${s.debateRules.helps ? 'Ogni squadra parte con ' + s.debateRules.helps + (s.debateRules.helps === 1 ? ' gettone' : ' gettoni') + '. La prima a spenderne uno vede entrambi gli spunti solo sui propri telefoni.' : 'Aiuti disattivati.'}`,
        teamTimeSec: 'Il tempo di ogni squadra è diviso in parti uguali tra gli interventi. Il giudice può chiudere un intervento in anticipo.',
        verdictTimeSec: 'Il giudice assegna la carta. Senza scelta la carta si scarta. Dopo due mancate decisioni consecutive il turno finisce.',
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
    case 'impostore':
      return {
        clueTimeSec: 'Dai un indizio breve ad alta voce ogni volta che compare il tuo nome, poi premi «Ho dato l’indizio». Evita la soluzione, sue parti e derivati. In caso di parità al voto, solo i sospettati più votati danno un indizio supplementare di una sola parola.',
        discussionTimeSec: 'Dopo l’ultimo giro, confrontate gli indizi e spiegate i vostri sospetti senza dire la soluzione.',
        voteTimeSec: 'Vota una persona diversa da te. In caso di parità in testa, ascoltate gli indizi supplementari e poi votate di nuovo solo tra i sospettati a pari merito. Al ballottaggio votano gli altri giocatori. Se anche il ballottaggio è in parità o resta senza voti, vincono gli impostori.',
        guessTimeSec: 'L’impostore più votato ha un solo tentativo privato. Se indovina, vincono tutti gli impostori. Allo scadere il tentativo mancante vale come errore.',
      }
    case 'finale':
      return {
        betTimeSec: 'Scegli una puntata entro il limite mostrato sul telefono. I sabotaggi sullo stesso finalista non si sommano.',
        answerTimeSec: 'Rispondono solo i finalisti. Se il finalista su cui hai puntato non risponde, la puntata ti viene restituita.',
      }
  }
  return {}
}
