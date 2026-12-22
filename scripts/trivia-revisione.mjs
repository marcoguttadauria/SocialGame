import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'

const cardsUrl = new URL('../docs/trivia-domande-bozza.json', import.meta.url)
const ledgerUrl = new URL('../docs/trivia-revisione.tsv', import.meta.url)
const cards = JSON.parse(readFileSync(cardsUrl, 'utf8')).carte
const statuses = ['verificata', 'parziale', 'da-verificare']
const header = 'id\tstato\timpronta\triscontro'

function fingerprint(card) {
  const { deck, category, q, options, correctIndex, explanation, source } = card
  const content = JSON.stringify([deck, category, q, options, correctIndex, explanation, source])
  return createHash('sha256').update(content).digest('hex')
}

const [fileHeader, ...lines] = readFileSync(ledgerUrl, 'utf8').trimEnd().split('\n')
if (fileHeader !== header) throw new Error('Intestazione del registro non valida.')

const rows = new Map()
for (const line of lines) {
  const [id, status, stamp = '', evidence = '', ...extra] = line.split('\t')
  if (!id || !statuses.includes(status) || extra.length || rows.has(id)) {
    throw new Error(`Riga del registro non valida: ${id}`)
  }
  rows.set(id, { status, stamp, evidence })
}

const [action, ...args] = process.argv.slice(2)
if (action === '--registra') {
  const [id, status, ...note] = args
  const card = cards.find((entry) => entry.id === id)
  const evidence = note.join(' ').trim()
  if (!card || !statuses.includes(status) || !evidence || /[\t\r\n]/.test(evidence)) {
    throw new Error('Uso: --registra ID verificata|parziale|da-verificare "Riscontro"')
  }
  rows.set(id, { status, stamp: fingerprint(card), evidence })
  const updated = [...cards].sort((a, b) => {
    const left = [a.category, a.deck, a.id].join('\t')
    const right = [b.category, b.deck, b.id].join('\t')
    return left < right ? -1 : left > right ? 1 : 0
  }).map(({ id }) => {
    const row = rows.get(id)
    return [id, row?.status ?? 'da-verificare', row?.stamp ?? '', row?.evidence ?? '']
      .join('\t')
      .trimEnd()
  })
  writeFileSync(ledgerUrl, [header, ...updated, ''].join('\n'))
} else if (action !== undefined && action !== '--aperte') {
  throw new Error('Usa --aperte per elencare le carte ancora da verificare.')
}

const counts = Object.fromEntries(statuses.map((status) => [status, 0]))
for (const card of cards) {
  const row = rows.get(card.id)
  const stale = Boolean(row?.stamp && row.stamp !== fingerprint(card))
  const status = stale ? 'da-verificare' : (row?.status ?? 'da-verificare')
  counts[status]++
  if (action === '--aperte' && status !== 'verificata') {
    const reason = stale ? 'Contenuto modificato dopo il controllo.' : (row?.evidence ?? '')
    console.log([card.category, card.deck, card.id, status, reason].join('\t'))
  }
}
console.log(counts)
