import type { GameRandomness } from './config.ts'
import type { Player } from './games/round.ts'

const challenges = {
  timer: {
    title: 'Dieci netti',
    instructions: 'Ferma il cronometro a 10 secondi. Dopo i primi 2 secondi il tempo scompare.',
    scoring: 'Entro 0,25 s guadagni 100 punti, entro 0,60 s ne prendi 60 ed entro 1 s ne prendi 30.',
  },
  intruder: {
    title: 'Intruso lampo',
    instructions: 'Memorizza le sei icone sullo schermo comune. Poi tocca quella nuova sul telefono.',
    scoring: '100 punti se trovi l’intruso.',
  },
  sequence: {
    title: 'Tre indizi, quattro tasti',
    instructions: 'Guarda le tre icone sullo schermo comune. Ripetile in ordine sul telefono.',
    scoring: '100 punti per la sequenza esatta.',
  },
  signal: {
    title: 'Falso via',
    instructions: 'Tocca il pulsante solo quando leggi «VIA!». Hai un solo tentativo.',
    scoring: '100 punti se tocchi durante il secondo del «VIA!».',
  },
  ducks: {
    title: 'Quanti erano?',
    instructions:
      'Conta le paperelle sullo schermo comune. Hai 2 secondi, poi scegli il numero sul telefono.',
    scoring: '100 punti per il numero esatto, 60 se sbagli di una e 30 se sbagli di due.',
  },
  solo: {
    title: 'Uno solo',
    instructions: 'Hai 8 secondi per decidere se premere «Mi butto». La scelta è segreta.',
    scoring: 'Se premi solo tu, vinci 100 punti. Se premono in tanti, tutti a zero!',
  },
}
type Kind = keyof typeof challenges
type Stage = 'intro' | 'watch' | 'play' | 'result'

function take<T>(pool: T[], random: GameRandomness) {
  return pool.splice(random.integer(pool.length), 1)[0]
}

export function flashPlan(rounds: number, random: GameRandomness) {
  const plan = new Map<number, Kind>()
  if (rounds < 4) return plan
  const gaps = Array.from({ length: rounds - 1 }, (_, index) => index)
  const kinds = Object.keys(challenges) as Kind[]
  const first = take(gaps, random)
  plan.set(first, take(kinds, random))
  if (rounds >= 6) {
    const second = take(
      gaps.filter((gap) => Math.abs(gap - first) > 1),
      random,
    )
    plan.set(second, take(kinds, random))
  }
  return plan
}

function puzzle(kind: Kind, random: GameRandomness) {
  const icons = ['🌙', '🐔', '⚡', '🍕', '🚀', '🐸', '🍒', '🎲', '🎸', '👑', '🎈', '🍄']
  const watch: string[] = []
  const options: string[] = []
  const signals: string[] = []
  let solution = ''
  if (kind === 'intruder') {
    for (let i = 0; i < 6; i++) watch.push(take(icons, random))
    solution = take(icons, random)
    const changed = [...watch]
    changed[random.integer(changed.length)] = solution
    while (changed.length) options.push(take(changed, random))
  } else if (kind === 'sequence') {
    for (let i = 0; i < 4; i++) options.push(take(icons, random))
    for (let i = 0; i < 3; i++) {
      const index = random.integer(4)
      watch.push(options[index])
      solution += index
    }
  } else if (kind === 'ducks') {
    for (let i = 6; i <= 17; i++) options.push(String(i))
    solution = options[random.integer(options.length)]
    const cells = Array.from({ length: 24 }, (_, i) => (i < Number(solution) ? '🦆' : ''))
    while (cells.length) watch.push(take(cells, random))
  } else if (kind === 'signal') {
    const decoys = ['VAI?', 'QUASI', 'ORA!', 'VIA?', 'VOLA!', 'DAI!', 'VAI!']
    const count = 2 + random.integer(6)
    for (let i = 0; i < count; i++) signals.push(take(decoys, random))
    signals.push('VIA!')
  }
  return { watch, options, signals, solution }
}

export function createFlash(kind: Kind, players: Player[], random: GameRandomness) {
  const id = random.uuid()
  const { watch, options, signals, solution } = puzzle(kind, random)
  const attempts = new Map<string, string>()
  let stage: Stage = 'intro'
  let seconds = 5
  let signalIndex = 0
  let result: { solution: string; scores: { id: string; label: string; bonus: number }[] } | undefined

  function evaluate(choice: string) {
    switch (kind) {
      case 'timer': {
        const error = Math.abs(Number(choice) - 10000)
        const bonus = error <= 250 ? 100 : error <= 600 ? 60 : error <= 1000 ? 30 : 0
        return { label: (Number(choice) / 1000).toFixed(3).replace('.', ',') + ' s', bonus }
      }
      case 'ducks': {
        const error = Math.abs(Number(choice) - Number(solution))
        return { label: choice, bonus: [100, 60, 30][error] ?? 0 }
      }
      case 'solo':
        return { label: 'Mi butto!', bonus: attempts.size === 1 ? 100 : 0 }
      case 'signal':
        return { label: choice, bonus: choice === 'VIA!' ? 100 : 0 }
      case 'sequence':
        return {
          label: [...choice].map((n) => options[Number(n)]).join(''),
          bonus: choice === solution ? 100 : 0,
        }
      case 'intruder':
        return { label: choice, bonus: choice === solution ? 100 : 0 }
    }
  }

  function reveal() {
    stage = 'result'
    seconds = 5
    const scores = players.map((player) => {
      const choice = attempts.get(player.id)
      const score = choice === undefined ? { label: '—', bonus: 0 } : evaluate(choice)
      player.points += score.bonus
      return { id: player.id, ...score }
    })
    const answers = {
      sequence: watch.join(' '),
      timer: '10,000 s',
      solo:
        attempts.size === 1
          ? 'Un solo coraggioso!'
          : attempts.size === 0
            ? 'Nessuno si è buttato!'
            : 'Si sono buttati in ' + attempts.size,
      signal: 'VIA!',
      intruder: solution,
      ducks: solution + ' 🦆',
    }
    result = { solution: answers[kind], scores }
  }

  function next() {
    if (stage === 'intro' && watch.length) {
      stage = 'watch'
      seconds = kind === 'ducks' ? 2 : 3
    } else if (stage === 'intro' || stage === 'watch') {
      stage = 'play'
      seconds = kind === 'timer' ? 13 : kind === 'signal' ? 1 : 8
    } else if (stage === 'play') {
      if (signalIndex + 1 < signals.length) signalIndex++
      else reveal()
    } else return false
    return true
  }

  function eligible(playerId: string) {
    return (
      stage === 'play' && !attempts.has(playerId) && players.some((player) => player.id === playerId)
    )
  }

  function answer(playerId: string, choice: string, elapsed: number) {
    if (!eligible(playerId)) throw new Error('Tentativo non disponibile.')
    let value = choice
    switch (kind) {
      case 'timer':
      case 'solo':
        if (choice !== 'tap') throw new Error('Tocco non valido.')
        value = String(elapsed)
        break
      case 'signal':
        // A late tap on a decoy must never count as a tap on VIA!
        if (!signals.slice(0, signalIndex + 1).includes(choice)) throw new Error('Segnale non valido.')
        break
      case 'sequence':
        if (!/^[0-3]{3}$/.test(choice)) throw new Error('Sequenza non valida.')
        break
      default:
        if (!options.includes(choice)) throw new Error('Scelta non valida.')
    }
    attempts.set(playerId, value)
    if (attempts.size < players.length || kind === 'solo') return false
    reveal()
    return true
  }

  function view(playerId?: string) {
    return {
      ...challenges[kind],
      id,
      kind,
      stage,
      watch: stage === 'watch' && !playerId ? watch : undefined,
      options: stage === 'play' ? options : undefined,
      signal: stage === 'play' ? signals[signalIndex] : undefined,
      canAnswer: !!playerId && eligible(playerId),
      submitted: !!playerId && attempts.has(playerId),
      result,
    }
  }

  return {
    id,
    next,
    answer,
    view,
    get seconds() {
      return seconds
    },
  }
}
