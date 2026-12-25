import type { QuestionView } from '../src/games/round.ts'

const powerLabels = {
  investigate: 'Indagine',
  special: 'Elezione speciale',
  peek: 'Ispezione',
  execute: 'Esecuzione',
}
const shortPower = { investigate: 'Indaga', special: 'Nomina', peek: 'Mazzo', execute: 'Elimina' }
const labels = {
  nominate: 'Proponi un Cancelliere',
  vote: 'Vota la fiducia',
  discard: 'Scarta una legge',
  enact: 'Approva una legge',
  veto: 'Decidi sul veto',
  investigate: 'Scegli su chi indagare',
  execute: 'Scegli chi eliminare',
  special: 'Nomina il Presidente',
  roles: '',
  peek: '',
  report: '',
  result: '',
}
const symbols = {
  investigate: 'M15 15l6 6M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0',
  special: 'M3 9l9-6 9 6H3ZM6 12v6m6-6v6m6-6v6M3 21h18',
  peek: 'M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  execute: 'M5 5l14 14M19 5 5 19M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
  win: 'M6 3h12v5a6 6 0 0 1-12 0ZM6 5H2q0 7 5 7m11-7h4q0 7-5 7m-5 2v6m-5 1h10',
  law: 'M5 2h10l4 4v16H5ZM9 8h4m-4 4h6m-6 4h6',
  check: 'M4 13l5 5L20 6',
}
function mark(symbol: keyof typeof symbols) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${symbols[symbol]}"/></svg>`
}

export function parliamentBoard(
  q: QuestionView,
  esc: (s: string) => string,
  action: (q: QuestionView, id: string) => string,
  confirm: (q: QuestionView, label: string) => string,
) {
  const b = q.parliament!
  const { stage, identity, ballot } = b
  const secret = (title: string, body: string) =>
    `<details class="sh-secret"><summary>${title}</summary>${body}</details>`
  const policy = stage === 'discard' || stage === 'enact'
  const selected = q.options.find((o) => o.id === q.draft)
  const controls = !q.canAnswer
    ? ''
    : !q.canRevise
      ? `<button class="primary" ${action(q, q.options[0].id)}>${esc(q.options[0].label)}</button>`
      : `<div class="sh-controls"><strong>${labels[stage]}</strong>
    <div class="sh-choices ${policy ? 'sh-hand' : ''}">${q.options
      .map((o) => {
        const card = policy && o.id !== 'veto'
        return `<button class="sh-choice ${card ? o.label : o.id === 'veto' ? 'sh-veto' : ''}" ${action(q, o.id)}>
      ${card ? mark('law') : ''}${esc(o.label)}</button>`
      })
      .join('')}</div>${confirm(q, selected ? 'Conferma · ' + esc(selected.label) : 'Conferma')}</div>`
  let personal = ''
  if (identity) {
    const { role, allies } = identity
    const info =
      role === 'Liberale'
        ? 'Proteggi la maggioranza. Scopri chi è Hitler.'
        : role === 'Hitler'
          ? 'Fatti eleggere Cancelliere dopo la terza legge fascista.'
          : 'Proteggi Hitler e fai approvare leggi fasciste.'
    personal = secret(
      'Il tuo ruolo · Riservato',
      `<div class="sh-id"><i class="sh-portrait ${role}"></i>
      <div><b>${role}</b>${info}${allies.map((a) => `<strong>${esc(a)}</strong>`).join('')}</div></div>${stage === 'roles' ? controls : ''}`,
    )
    if (b.eliminated)
      personal = '<strong>Sei fuori gioco. Segui la partita in silenzio.</strong>' + personal
    else if (policy && q.canAnswer) personal = secret('Mostra le leggi · Riservato', controls) + personal
    else if (b.report)
      personal =
        secret('Esito dell’indagine · Riservato', `<p>${esc(b.report)}</p>${controls}`) + personal
    else if (b.peek)
      personal =
        secret(
          'Ispeziona il mazzo · Riservato',
          `<p>Dall’alto in ordine di pesca</p><div class="sh-peek">${b.peek.map((c, i) => `<b class="${c}">${i + 1} · ${c}</b>`).join('')}</div>${controls}`,
        ) + personal
    else if (stage !== 'roles') personal = controls + personal
  }
  function track(blue: boolean) {
    const count = blue ? b.liberal : b.fascist
    const length = blue ? 5 : 6
    return `<div class="sh-track ${blue ? 'Liberale' : 'Fascista'}">
      <strong>Leggi ${blue ? 'liberali' : 'fasciste'} <span>${count} / ${length}</span></strong>
      <div>${Array.from({ length }, (_, i) => {
        const power = blue ? null : b.powers[i]
        const end = i === length - 1
        const title = end
          ? 'Vittoria'
          : power
            ? powerLabels[power] + (i === 4 ? ' e veto' : '')
            : 'Legge'
        const caption = end ? 'Vittoria' : power ? shortPower[power] + (i === 4 ? ' + veto' : '') : i + 1
        return `<div class="sh-slot ${i < count ? 'passed' : ''}" aria-label="${i + 1} · ${title}${i < count ? ' · approvata' : ''}">
          ${mark(i < count ? 'check' : end ? 'win' : (power ?? 'law'))}<small>${caption}</small></div>`
      }).join('')}</div></div>`
  }
  const waiting = stage === 'roles' || stage === 'vote'
  const status = waiting
    ? `<p>${identity && !b.eliminated && !q.canAnswer ? (stage === 'vote' ? 'Voto inviato · ' : 'Ruolo letto · ') : ''}<span data-sh-count>${q.received}</span> / ${q.expected} ${stage === 'vote' ? 'voti' : 'conferme'}</p>`
    : policy || stage === 'veto'
      ? '<p>Sessione legislativa · Presidente e Cancelliere restano in silenzio.</p>'
      : ''
  const votes = ballot
    ? `<div class="sh-ballot"><strong>Ultimo voto · ${esc(ballot.government)} · ${ballot.passed ? 'Fiducia' : 'Respinto'}</strong>
    <div>${ballot.votes.map((v) => `<span>${esc(v.name)} <b class="${v.yes ? 'sh-yes' : 'sh-no'}">${v.yes ? 'Sì' : 'No'}</b></span>`).join('')}</div></div>`
    : ''
  return `<div class="sh-board" data-stage="${stage}">
    ${stage === 'roles' || q.result ? '' : `<div class="sh-gov"><div><small>Presidente${b.special ? ' speciale' : ''}</small>${esc(b.president)}</div><div><small>Cancelliere</small>${esc(b.chancellor ?? 'Da scegliere')}</div></div>`}
    ${status}
    ${b.fascist >= 3 && !q.result ? '<strong class="sh-alert">Se Hitler diventa Cancelliere, vincono i fascisti.' + (b.fascist === 5 ? ' Veto disponibile.' : '') + '</strong>' : ''}
    ${personal}
    ${b.history.length ? `<div class="sh-news">${esc(b.history[0])}</div>` : ''}
    <div class="sh-floor">
      <div class="sh-laws">${track(true)}${track(false)}
        <div class="sh-counts"><strong>Caos · ${b.failures} / 3</strong><span>Mazzo ${b.draw} · Scarti ${b.discarded}</span></div>
      </div>
      <div class="sh-seats"><strong>${q.result ? 'Ruoli rivelati' : 'Ordine di presidenza'}</strong>
      <div>${b.roster.map((p, i) => `<div><b>${i + 1} · ${esc(p.name)}</b><small>${p.role ?? ''}${p.dead ? (p.role ? ' · Fuori' : 'Fuori') : q.result ? '' : p.name === b.president ? 'Presidente' : p.name === b.chancellor ? 'Cancelliere' : p.blocked ? 'Non candidabile' : p.investigated ? 'Indagine svolta' : ''}</small></div>`).join('')}</div></div>
    </div>
    ${votes}
    ${b.history.length > 1 ? `<details class="sh-log"><summary>Registro della partita</summary>${b.history.map((h) => `<p>${esc(h)}</p>`).join('')}</details>` : ''}
  </div>`
}
