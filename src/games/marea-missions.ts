type Effect =
  | 'base'
  | 'pass'
  | 'rotate'
  | 'ban'
  | 'forehead'
  | 'draw'
  | 'open'
  | 'refund'
  | 'together'
  | 'reverse'
  | 'memory'
  | 'edge'
  | 'blind'
  | 'unique'
  | 'link'
  | 'extreme'
  | 'reef'
  | 'swap'
export type Mission = {
  name: string
  effect: Effect
  size: number
  rule: string
  value?: number
  expert?: boolean
}
export const training: Mission = {
  name: 'Acque calme',
  effect: 'base',
  size: 5,
  rule: 'Nessuna missione. Vince la carta più alta.',
}

// Le quantità e le varianti non illustrate nel foglio italiano sono proprie di Alta Marea.
function buildMissions() {
  const cards: Mission[] = []
  let expert = false
  function add(effect: Effect, name: string, sizes: number[], rule: string, value?: number) {
    for (const size of sizes) cards.push({ effect, name, size, rule, value, expert })
  }
  for (const direction of [1, -1]) {
    const side = direction === 1 ? 'sinistra' : 'destra'
    for (const count of [1, 2])
      add(
        'pass',
        'Corrente',
        [count + 3, count + 5],
        `Dopo le puntate passa ${count === 1 ? 'una carta' : 'due carte'} a ${side}.`,
        direction * count,
      )
    add('rotate', 'Vortice', [6], `Dopo le puntate passa tutta la mano a ${side}.`, direction)
  }
  for (const n of [0, 1]) add('ban', 'Divieto', [4, 6], `Non puoi puntare ${n}.`, n)
  add('forehead', 'Specchio', [1, 3], 'Vedi le mani altrui. Scopri la tua solo dopo aver puntato.')
  add('draw', 'Rinforzi', [2], 'Punta su tre prese. Dopo le puntate pesca una terza carta.')
  add('open', 'Acqua limpida', [4, 6], 'Dopo le puntate tutte le mani sono visibili.')
  add('refund', 'Salvagente', [5, 7], 'Se indovini la puntata, scarta altrettante penalità.')
  add('together', 'Onda unica', [4, 5, 6], 'A ogni presa giocate insieme a carte coperte.')
  expert = true
  add('reverse', 'Riflusso', [5, 7], 'Vince la carta più bassa.')
  add('memory', 'Lampo', [5], 'Guarda le carte per 3 secondi. Poi punta a memoria.')
  for (const n of [1, 2, 3])
    add(
      'edge',
      'Frangente',
      [4 + n],
      `Una penalità extra per chi vince ${n === 1 ? 'la prima presa' : n === 2 ? 'l’ultima presa' : 'la prima o l’ultima presa (per ciascuna)'}.`,
      n,
    )
  add('blind', 'Nebbia', [4], 'Guarda le carte per 5 secondi, poi punta e gioca al buio.')
  add('unique', 'Eco', [5], 'Non ripetere la puntata precedente.')
  add(
    'link',
    'In tandem',
    [4],
    'Dopo le puntate scegli un compagno. Somma alle tue penalità della mano anche le sue.',
  )
  add('extreme', 'Estremi', [6], 'Puoi giocare solo la carta più alta o più bassa.')
  add('reef', 'Scogliera', [5], 'Chi prende almeno un valore da 3 a 8 riceve una penalità extra.')
  add(
    'swap',
    'Baratto',
    [5],
    'Dopo ogni presa chi vince sceglie con chi scambiare una carta. Ognuno sceglie la propria.',
  )
  return cards
}
export const missions = buildMissions()
