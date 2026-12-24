import { randomInt, randomUUID } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import defaults from '../config.default.json' with { type: 'json' }
import deck from '../deck.json' with { type: 'json' }
import codeWords from '../codenames.json' with { type: 'json' }
import wavelengthCards from '../wavelength.json' with { type: 'json' }
import debateCards from '../obiezione.json' with { type: 'json' }
import impostoreCards from '../impostore.json' with { type: 'json' }
import bunnyPlusCards from '../bunny-zerochiacchiere-plus.json' with { type: 'json' }
import bunnyCards from '../bunny-decks.json' with { type: 'json' }
import { isGameId, parseDeceptionSettings, parseCodeSettings, codePacks, languagesForPack, type CodeWord, parseWaveSettings, parseDebateSettings, parseImpostorePack, type DebateLineup } from './match-settings.ts'
import { parseTriviaSelection } from './trivia-cards.ts'
import { definition as panicoTotale } from './arcade/panico_totale/index.ts'

export type Config = typeof defaults & { games: { bunny_hops: { bunnyPlus?: boolean }, obiezione: { lineup?: DebateLineup } } }
export const reactions = ['booo', 'scoreggia', 'applauso_sarcastico', 'clown']

export function validate(cfg: Config) {
  const { match, globalScoring: score, crowdReactions: crowd, games } = cfg
  const { questionsCount, mixRatioQuizVsPoll: ratio, answerTimeSec, ...points } = games.sputtanamento
  const duel = games.botta_risposta
  const gallery = games.galleria_orrori
  const guessing = games.indovina_parola
  const chain = games.catena_disegni
  const meme = games.fabbrica_meme
  const debate = games.obiezione
  const impostore = games.impostore
  const pref = games.preferiresti
  const infame = games.infame
  const finale = games.finale
  const natural = (n: number) => Number.isSafeInteger(n) && n > 0
  if (
    !Number.isFinite(match.timers.transitionSec) || match.timers.transitionSec < 0 ||
    !natural(match.minPlayers) ||
    !natural(match.maxPlayers) ||
    match.minPlayers < 4 ||
    match.maxPlayers > 16 ||
    match.maxPlayers < match.minPlayers ||
    !Array.isArray(match.roundOrder) ||
    !match.roundOrder.length ||
    !match.roundOrder.every(isGameId) ||
    !['base', 'standard', 'expert'].includes(games.alta_marea?.mode) ||
    !games.wavelength ||
    ![games.wavelength.cardTimeSec, games.wavelength.clueTimeSec, games.wavelength.dialTimeSec,
      games.wavelength.sideTimeSec].every(n => Number.isFinite(n) && n > 0) ||
    ![games.alta_marea?.bidTimeSec, games.alta_marea?.playTimeSec].every(n => Number.isFinite(n) && n > 0) ||
    !guessing ||
    !chain ||
    ![guessing.chooseTimeSec, guessing.guessTimeSec, chain.writeTimeSec, chain.drawTimeSec,
      chain.showTimeSec, chain.voteTimeSec].every((n) => Number.isFinite(n) && n > 0) ||
    ![guessing.firstGuessPoints, guessing.guessPoints, guessing.artistPoints, chain.winPoints]
      .every((n) => Number.isSafeInteger(n) && n >= 0) ||
    !games.trivia ||
    !Number.isFinite(games.trivia.answerTimeSec) ||
    games.trivia.answerTimeSec <= 0 ||
    !Number.isSafeInteger(games.trivia.correctPoints) ||
    games.trivia.correctPoints < 0 ||
    !debate ||
    ![debate.assignTimeSec, debate.prepareTimeSec, debate.teamTimeSec, debate.verdictTimeSec]
      .every((n) => Number.isFinite(n) && n > 0) ||
    ![debate.cardPoints, debate.judgePoints].every((n) => Number.isSafeInteger(n) && n >= 0) ||
    !impostore ||
    ![impostore.clueTimeSec, impostore.discussionTimeSec, impostore.voteTimeSec, impostore.guessTimeSec]
      .every((n) => Number.isFinite(n) && n > 0) ||
    ![impostore.impostorPoints, impostore.detectivePoints].every((n) => Number.isSafeInteger(n) && n >= 0) ||
    !games.bunny_hops ||
    ![games.bunny_hops.turnTimeSec, games.bunny_hops.prepareTimeSec].every((n) => Number.isFinite(n) && n > 0) ||
    ![games.bunny_hops.winPoints, games.bunny_hops.losePoints, games.bunny_hops.tiePoints].every((n) => Number.isFinite(n) && n >= 0) ||
    !finale ||
    ![finale.pointMultiplier, finale.betTimeSec, finale.answerTimeSec].every(
      (n) => Number.isFinite(n) && n > 0,
    ) ||
    !Number.isFinite(finale.correctPoints) ||
    finale.correctPoints < 0 ||
    !Number.isFinite(finale.maxBetRatio) ||
    finale.maxBetRatio < 0 ||
    finale.maxBetRatio > 1 ||
    !natural(finale.allPlayMaxPlayers) ||
    !natural(finale.top3MaxPlayers) ||
    finale.top3MaxPlayers < finale.allPlayMaxPlayers ||
    !natural(finale.finalistCountLarge) ||
    finale.finalistCountLarge > 16 ||
    finale.teamScoringMode !== 'average' ||
    !infame ||
    ![
      infame.nightActionTimeSec,
      infame.discussionTimeSec,
      infame.voteTimeSec,
      infame.tiebreakerVoteTimeSec,
    ].every((n) => Number.isFinite(n) && n > 0) ||
    ![infame.innocentWinPoints, infame.infameWinPoints, infame.scemoWinPoints].every(Number.isFinite) ||
    !infame.roleTable ||
    !Array.from({ length: 13 }, (_, i) => i + 4).every((n) => {
      const row = infame.roleTable[String(n) as keyof typeof infame.roleTable]
      return (
        row &&
        [row.infami, row.guardoni, row.scambiaruoli, row.scemi].every(
          (v) => Number.isSafeInteger(v) && v >= 0,
        ) &&
        row.infami > 0 &&
        row.infami + row.guardoni + row.scambiaruoli + row.scemi <= n &&
        natural(row.executions) &&
        row.executions <= n
      )
    }) ||
    !pref ||
    !natural(pref.questionsCount) ||
    ![
      pref.caviaQuestionsRatio,
      pref.braveMinorityMaxRatio,
      pref.caviaTargetSweetSpotMin,
      pref.caviaTargetSweetSpotMax,
    ].every((n) => Number.isFinite(n) && n >= 0 && n <= 1) ||
    pref.caviaTargetSweetSpotMin > pref.caviaTargetSweetSpotMax ||
    ![
      pref.standardVoteTimeSec,
      pref.caviaVoteTimeSec,
      pref.debateSpeechPerPlayerSec,
      pref.debateRevoteTimeSec,
      pref.allInMultiplier,
    ].every((n) => Number.isFinite(n) && n > 0) ||
    ![
      pref.majorityPoints,
      pref.braveMinorityPoints,
      pref.uniqueDissidentPoints,
      pref.caviaGuesserPoints,
      pref.caviaTargetSweetSpotPoints,
      pref.caviaTargetAllGuessedPoints,
      pref.caviaTargetNoneGuessedPoints,
      pref.debateWinnerPoints,
      pref.debateWinningSidePoints,
    ].every(Number.isFinite) ||
    !Number.isSafeInteger(pref.largeSplitMaxDiff) ||
    pref.largeSplitMaxDiff < 0 ||
    !natural(pref.largeSplitStartsAtPlayers) ||
    typeof pref.allInEnabled !== 'boolean' ||
    !['punish', 'reward'].includes(pref.uniqueDissidentMode) ||
    !meme ||
    !['free_text', 'cards'].includes(meme.mode) ||
    !natural(meme.maxGroupSize) ||
    meme.maxGroupSize < 3 ||
    meme.maxGroupSize > 5 ||
    !natural(meme.singleGroupMaxPlayers) ||
    meme.singleGroupMaxPlayers < 4 ||
    meme.singleGroupMaxPlayers > 5 ||
    ![meme.writeTimeSec, meme.voteTimeSec].every((n) => Number.isFinite(n) && n > 0) ||
    ![meme.winGroupPoints, meme.secondPlacePoints].every(Number.isFinite) ||
    typeof cfg.meta.allowCustomLobbyPhotos !== 'boolean' ||
    !gallery ||
    !['duels', 'fake_titles'].includes(gallery.variant) ||
    !Number.isFinite(gallery.drawTimeSec) ||
    gallery.drawTimeSec <= 0 ||
    !Number.isFinite(gallery.voteTimeSec) ||
    gallery.voteTimeSec <= 0 ||
    !Number.isFinite(gallery.fakeTitleWriteTimeSec) ||
    gallery.fakeTitleWriteTimeSec <= 0 ||
    !Number.isFinite(gallery.trickVoterPoints) ||
    !Number.isFinite(gallery.guessRealTitlePoints) ||
    !Number.isFinite(gallery.winDuelPoints) ||
    !natural(gallery.arenaFreeForAllMaxPlayers) ||
    gallery.arenaFreeForAllMaxPlayers < 3 ||
    !duel ||
    !natural(duel.promptsPerPlayerSmallGroup) ||
    !natural(duel.promptsPerPlayerLargeGroup) ||
    !natural(duel.smallGroupMaxPlayers) ||
    !natural(duel.arenaFreeForAllMaxPlayers) ||
    duel.arenaFreeForAllMaxPlayers < 3 ||
    !Number.isFinite(duel.writeTimeSec) ||
    duel.writeTimeSec <= 0 ||
    !Number.isFinite(duel.voteTimeSec) ||
    duel.voteTimeSec <= 0 ||
    !Number.isFinite(duel.winDuelPoints) ||
    typeof duel.tieSplitPoints !== 'boolean' ||
    !Number.isFinite(duel.panicCardPointMultiplier) ||
    duel.panicCardPointMultiplier < 0 ||
    !Number.isFinite(score.unanimityThresholdRatio) ||
    score.unanimityThresholdRatio < 0 ||
    score.unanimityThresholdRatio > 1 ||
    ![
      score.unanimityBonusMultiplier,
      score.trielloWinMultiplier,
      score.bountyMultiplierOnLeader,
      score.sniperVoteBonusPoints,
      score.zeroVotesPenaltyPoints,
    ].every(Number.isFinite) ||
    !natural(questionsCount) ||
    !Number.isFinite(ratio) ||
    ratio < 0 ||
    ratio > 1 ||
    !natural(score.streakTarget) ||
    ![
      points.quizCorrectPoints,
      points.pollMajorityMatchPoints,
      points.allowSelfVoteMaxPlayersThreshold,
      score.afkPenaltyPoints,
      score.speedBonusPoints,
      score.streakBonusPoints,
    ].every(Number.isSafeInteger) ||
    ![
      answerTimeSec,
      match.timers.reconnectGraceSec,
      match.timers.revealPerItemSec,
      match.timers.roundIntroSec,
      crowd.cooldownSec,
    ].every((n) => Number.isFinite(n) && n > 0) ||
    typeof cfg.meta.drinkingModeEnabled !== 'boolean' ||
    typeof crowd.enabled !== 'boolean' ||
    !Array.isArray(crowd.buttons) ||
    !crowd.buttons.every((b) => reactions.includes(b))
  ) {
    throw new Error('Configurazione non valida. Controlla config.json o ripristina i valori iniziali.')
  }
  parseDebateSettings(debate)
  parseDeceptionSettings(games.deception)
  if (!Number.isFinite(games.deception.speechTimeSec) || games.deception.speechTimeSec <= 0)
    throw new Error('Tempo di presentazione di Deception non valido.')
  parseCodeSettings(games.codenames)
  parseWaveSettings(games.wavelength)
  parseImpostorePack(impostore.pack)
  parseTriviaSelection(games.trivia)
  panicoTotale.validateSettings(games.panico_totale)
  return cfg
}

export function loadConfig(file = 'config.json', reset = false): Config {
  if (reset || !existsSync(file)) writeFileSync(file, JSON.stringify(defaults, null, 2) + '\n')
  const saved = JSON.parse(readFileSync(file, 'utf8'))
  const migrated = {
    ...saved,
    match: { ...saved.match, timers: { transitionSec: defaults.match.timers.transitionSec, ...saved.match.timers } },
    globalScoring: { ...defaults.globalScoring, ...saved.globalScoring },
    games: {
      ...defaults.games,
      ...saved.games,
      deception: { ...defaults.games.deception, ...saved.games?.deception },
      codenames: { ...defaults.games.codenames, ...saved.games?.codenames },
      wavelength: { ...defaults.games.wavelength, ...saved.games?.wavelength },
      trivia: { ...defaults.games.trivia, ...saved.games?.trivia },
      obiezione: { ...defaults.games.obiezione, ...saved.games?.obiezione },
      impostore: { ...defaults.games.impostore, ...saved.games?.impostore },
    },
  }
  if (
    !saved.games?.botta_risposta &&
    JSON.stringify(saved.match.roundOrder) === JSON.stringify(['sputtanamento'])
  )
    migrated.match.roundOrder = defaults.match.roundOrder
  if (
    !saved.games?.galleria_orrori &&
    JSON.stringify(saved.match.roundOrder) === JSON.stringify(['sputtanamento', 'botta_risposta'])
  )
    migrated.match.roundOrder = defaults.match.roundOrder
  if (
    !saved.games?.fabbrica_meme &&
    JSON.stringify(saved.match.roundOrder) ===
      JSON.stringify(['sputtanamento', 'botta_risposta', 'galleria_orrori'])
  )
    migrated.match.roundOrder = defaults.match.roundOrder
  if (
    !saved.games?.preferiresti &&
    JSON.stringify(saved.match.roundOrder) ===
      JSON.stringify(['sputtanamento', 'botta_risposta', 'galleria_orrori', 'fabbrica_meme'])
  )
    migrated.match.roundOrder = defaults.match.roundOrder
  if (
    !saved.games?.infame &&
    JSON.stringify(saved.match.roundOrder) ===
      JSON.stringify([
        'sputtanamento',
        'botta_risposta',
        'galleria_orrori',
        'fabbrica_meme',
        'preferiresti',
      ])
  )
    migrated.match.roundOrder = defaults.match.roundOrder
  if (
    !saved.games?.finale &&
    JSON.stringify(saved.match.roundOrder) ===
      JSON.stringify([
        'sputtanamento',
        'botta_risposta',
        'galleria_orrori',
        'fabbrica_meme',
        'preferiresti',
        'infame',
      ])
  )
    migrated.match.roundOrder = defaults.match.roundOrder
  if (!saved.games?.bunny_hops && JSON.stringify(saved.match.roundOrder) === JSON.stringify([
    'sputtanamento', 'botta_risposta', 'galleria_orrori', 'fabbrica_meme', 'preferiresti', 'infame', 'finale',
  ])) migrated.match.roundOrder = defaults.match.roundOrder
  migrated.meta = { ...defaults.meta, ...saved.meta }
  return validate(migrated)
}

const nonempty = (s: string) => typeof s === 'string' && s.trim().length > 0
for (const pack of Object.keys(codePacks) as (keyof typeof codePacks)[]) {
  const words: CodeWord[] = codeWords[pack]
  for (const language of languagesForPack(pack)) {
    const labels = words.map(word => word[language])
    if (labels.length < 25 || !labels.every(label => label && nonempty(label)) ||
        new Set(labels).size !== labels.length)
      throw new Error('Controlla il mazzo ' + pack + ' (' + language + ') in codenames.json')
  }
}
if (![wavelengthCards.base, wavelengthCards.advanced].every(cards =>
  cards.length >= 2 && cards.length % 2 === 0 && cards.every(card =>
    [card.it, card.en, card.es].every(pair => Array.isArray(pair) && pair.length === 2 && pair.every(nonempty)))))
  throw new Error('Controlla le carte in wavelength.json')
if (![debateCards.bar, debateCards.uncensored].every((cards) =>
  cards.length && cards.every((c) => [c.claim, c.attack, c.defense].every(nonempty))))
  throw new Error('Controlla le carte in obiezione.json')
if (!Object.values(impostoreCards).every((cards) =>
  cards.length && cards.every((c) => nonempty(c.category) && nonempty(c.word) &&
    c.word.length <= 120 && Array.isArray(c.aliases) && c.aliases.every((alias) => nonempty(alias) && alias.length <= 120))))
  throw new Error('Controlla le carte in impostore.json')
if (
  !Object.values(bunnyPlusCards).every((cards) => cards.every(nonempty)) ||
  !Object.values(bunnyCards).every((cards) => cards.length >= 2 && cards.every(nonempty)) ||
  new Set(deck.indovina_parola).size < 3 ||
  !deck.indovina_parola.every(nonempty) ||
  !deck.preferiresti.length ||
  !deck.preferiresti.every((card) => nonempty(card.a) && nonempty(card.b)) ||
  !deck.fabbrica_meme_images.length ||
  !deck.fabbrica_meme_images.every((s) => /^\/meme-\d+\.svg$/.test(s)) ||
  !deck.fabbrica_meme_captions.length ||
  !deck.fabbrica_meme_captions.every(nonempty) ||
  !deck.botta_risposta.length ||
  !deck.botta_risposta.every(nonempty) ||
  !deck.botta_risposta_panic.length ||
  !deck.botta_risposta_panic.every(nonempty) ||
  !deck.sputtanamento_poll.length ||
  !deck.sputtanamento_poll.every(nonempty) ||
  !deck.sputtanamento_quiz.length ||
  !deck.sputtanamento_quiz.every(
    (card) =>
      nonempty(card.q) &&
      card.options.length === 4 &&
      card.options.every(nonempty) &&
      Number.isInteger(card.correctIndex) &&
      card.correctIndex >= 0 &&
      card.correctIndex < 4,
  )
) {
  throw new Error('Controlla le domande di Sputtanamento in deck.json')
}

export type GameRandomness = {
  uuid(): string
  integer(max: number): number
  fraction(): number
}

export const liveRandomness: GameRandomness = {
  uuid: randomUUID,
  integer: randomInt,
  fraction: Math.random,
}

type Piles = Record<string, number[]>

function packPile<T>(contents: { bar: T[]; uncensored: T[] }, randomness: GameRandomness, saved: Piles, key: string) {
  const remaining = {
    bar: saved[key + '.bar'] ??= contents.bar.map((_, i) => i),
    uncensored: saved[key + '.uncensored'] ??= contents.uncensored.map((_, i) => i),
  }
  return (pack: string) => {
    const piles: (keyof typeof contents)[] =
      pack === 'mixed' ? ['bar', 'uncensored'] : [pack === 'uncensored' ? 'uncensored' : 'bar']
    if (piles.every((p) => !remaining[p].length))
      for (const p of piles) remaining[p].push(...contents[p].keys())
    const available = piles.filter((p) => remaining[p].length)
    const packId = available[randomness.integer(available.length)]
    const cards = remaining[packId]
    return contents[packId][cards.splice(randomness.integer(cards.length), 1)[0]]
  }
}

export function createDeck(randomness = liveRandomness, piles: Piles = {}) {
  // Save just the remaining indices, so a replay needs no history from older matches.
  function pile<T>(key: string, cards: T[]) {
    const remaining = piles[key] ??= []
    return () => {
      if (!remaining.length) remaining.push(...cards.keys())
      return cards[remaining.splice(Math.floor(randomness.fraction() * remaining.length), 1)[0]]
    }
  }
  const photos: string[] = []
  let images: string[] = []
  const drawingWord = pile('drawingWord', [...deck.indovina_parola, ...deck.indovina_parola_azioni])
  const legacyDrawingWord = pile('legacyDrawingWord', deck.indovina_parola)
  return {
    randomness,
    piles,
    deceptionSolver: undefined as string | undefined,
    bunnyCards,
    bunnyPlusCards,
    codenames(pack: keyof typeof codePacks) {
      const draw = pile<CodeWord>('codenames.' + pack, codeWords[pack])
      const words = new Set<CodeWord>()
      while (words.size < 25) words.add(draw())
      return [...words]
    },
    wavelength: {
      base: pile('base', wavelengthCards.base),
      advanced: pile('advanced', wavelengthCards.advanced),
      mixed: pile('mixed', [...wavelengthCards.base, ...wavelengthCards.advanced]),
    },
    addPhoto: (photo: string) => {
      photos.push(photo)
      images = []
    },
    clearPhotos: () => {
      photos.length = 0
      images = []
    },
    memeImage: () => {
      if (!images.length) images = [...deck.fabbrica_meme_images, ...photos]
      return images.splice(Math.floor(randomness.fraction() * images.length), 1)[0]
    },
    debate: packPile(debateCards, randomness, piles, 'debate'),
    impostore: packPile(impostoreCards, randomness, piles, 'impostore'),
    dilemma: pile('dilemma', deck.preferiresti),
    memeCaption: pile('memeCaption', deck.fabbrica_meme_captions),
    quiz: pile('quiz', deck.sputtanamento_quiz),
    poll: pile('poll', deck.sputtanamento_poll),
    drawing: pile('drawing', deck.galleria_orrori),
    drawingWord: (legacy = false) => (legacy ? legacyDrawingWord : drawingWord)(),
    prompt: pile('prompt', deck.botta_risposta),
    panic: pile('panic', deck.botta_risposta_panic),
  }
}
export type Deck = ReturnType<typeof createDeck>
