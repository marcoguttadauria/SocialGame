import type { QuestionView } from '../src/games/round.ts'
import type { DeceptionView } from '../src/games/deception.ts'

type Hand = DeceptionView['hands'][number]
const eventText = {
  countdown: 'Cambiate due tessere. Il caso si chiude dopo queste presentazioni.',
  mistake: 'Il medico sposta un segnalino su un’altra voce della stessa tessera.',
  twist: 'Chi ha risolto il caso precedente ha un tentativo extra gratuito.',
  witness: 'Il testimone sceglie in segreto la tessera da sostituire.',
  exclude: 'In senso antiorario, ognuno esclude un proprio indizio in silenzio.',
  useful: 'Il medico sceglie una delle cinque nuove tessere.',
}

export function caseBoard(
  q: QuestionView,
  me: string | undefined,
  esc: (value: string) => string,
  players: { id: string; name: string }[],
) {
  const d = q.deception!
  const { role, stage, acting, hands, solution } = d
  const button = (value: string, label: string) =>
    `<button type="button" class="secondary" data-action="answer" data-value="${value}">${esc(label)}</button>`
  const action = (value: string, label: string) =>
    `<button class="primary" data-action="answer" data-value="${value}">${esc(label)}</button>`
  const solved = stage === 'counter' || (q.result && !q.result.forfeit)
  const pair = solution
    ? `<div class="dec-solution"><strong>${esc(solution.name)}</strong> · <b>${esc(solution.tool)}</b> + <em>${esc(solution.clue)}</em></div>`
    : ''
  function cards(h: Hand, choice?: string) {
    const column = (type: 'tool' | 'clue', list: string[]) =>
      `<div class="dec-column"><small>${type === 'tool' ? 'Strumenti' : 'Indizi'}</small>${list
        .map((text, i) => {
          const css = 'dec-' + type
          if (type === 'clue' && h.excluded === i) return `<del class="${css}">${esc(text)}</del>`
          if (choice && stage === 'lab')
            return `<label class="${css}"><input type="radio" name="card" value="${type}:${i}" required><span>${esc(text)}</span></label>`
          if (!choice) return `<span class="${css}">${esc(text)}</span>`
          return `<label class="${css}"><input type="radio" name="${type}" value="${i}" required><span>${esc(text)}</span></label>`
        })
        .join('')}</div>`
    const grid = `<div class="dec-pair">${column('tool', h.tools)}${column('clue', h.clues)}</div>`
    if (!choice) return grid
    const label =
      stage === 'lab'
        ? 'Analizza la carta'
        : choice === 'crime'
          ? 'Conferma il crimine'
          : stage === 'bonus'
            ? 'Usa il tentativo extra'
            : 'Usa il distintivo contro ' + h.name
    return `<form data-case="${choice}" data-suspect="${esc(h.name)}">${grid}<button class="primary">${esc(label)}</button></form>`
  }
  const own = hands.find((h) => h.id === me)
  function secret() {
    if (!role || solved || q.result) return ''
    const description = {
      Assassino: 'Scegli una tua carta per colore. Poi depista il gruppo.',
      Complice: 'Aiuta l’assassino a non farsi scoprire.',
      'Medico legale': 'Guida il gruppo solo con i segnalini. Niente parole o gesti.',
      Testimone: 'Conosci i colpevoli. Evita di farti riconoscere.',
      'Guardia del corpo': 'Proteggi il testimone sviando i sospetti. Vinci con gli investigatori.',
      'Tecnico di laboratorio':
        'Dopo le prime presentazioni puoi verificare una carta. Vinci con gli investigatori.',
      Infiltrato:
        'Vinci con l’assassino, ma non sai chi sia. Dopo le prime presentazioni togli un distintivo.',
      Investigatore: 'Trova l’arma e la prova chiave di un altro giocatore.',
    }[role]
    return `<details class="dec-secret"><summary>Il tuo ruolo segreto${d.analysis ? ' · Analisi pronta' : ''}</summary><strong>${role}</strong> · ${description}
    ${d.ally ? `<div>${role === 'Complice' ? 'Assassino' : 'Complice'} · ${esc(d.ally)}</div>` : ''}
    ${d.suspects ? `<div>Hai visto ${d.suspects.map(esc).join(' e ')}. Non sai chi dei due ha ucciso.</div>` : ''}
    ${d.protectedWitness ? `<div class="dec-protected">Testimone da proteggere · ${esc(d.protectedWitness)}</div>` : ''}
    ${d.analysis ? `<div class="dec-analysis"><strong>${esc(d.analysis.owner)} · ${esc(d.analysis.card)}</strong><br>${d.analysis.match ? 'Fa parte della soluzione.' : 'Non fa parte della soluzione.'}</div>` : ''}
    ${pair}${stage === 'crime' && acting ? cards(own!, 'crime') : ''}</details>`
  }
  function commands() {
    if (!acting) return ''
    if (stage === 'lab') return button('pass', 'Rinuncia all’analisi')
    if (stage === 'revoke')
      return `<form data-case="revoke"><select name="target" aria-label="Distintivo da ritirare" required><option value="">Scegli un distintivo</option>${hands.map((h, i) => (h.badge ? `<option value="${i}">${esc(h.name)}</option>` : '')).join('')}</select><button class="primary">Ritira il distintivo</button></form>`
    if (d.locations)
      return `<div class="dec-locations">${d.locations.map((items, i) => button('location:' + i, items.join(' · '))).join('')}</div>`
    if (d.incoming)
      return d.incoming
        .map(
          (
            t,
            j,
          ) => `<div class="dec-new"><strong>${esc(t.title)}</strong><div>${t.options.map(esc).join(' · ')}</div>
    <div class="dec-buttons">${d.tiles.map((old, i) => (old.replaceable ? button('replace:' + i + ':' + j, 'Al posto di ' + old.title) : '')).join('')}</div></div>`,
        )
        .join('')
    if (stage === 'discussion') return action('present', 'Inizia le presentazioni')
    if (stage === 'present')
      return action(
        'done',
        q.index === q.count && me === hands.at(-1)?.id ? 'Concludi il caso' : 'Ho finito',
      )
    if (stage === 'bonus') return button('pass', 'Rinuncia al tentativo extra')
    if (stage === 'exclude')
      return `<div class="dec-buttons">${own!.clues.map((text, i) => (role === 'Assassino' && solution?.clue === text ? '' : button('exclude:' + i, text))).join('')}</div>`
    if (stage === 'remove')
      return `<div class="dec-buttons">${d.tiles
        .map((t, i) => (t.replaceable ? button('remove:' + i, t.title) : ''))
        .join('')}</div>`
    if (stage === 'counter')
      return `<form data-case="identify"><label>Confrontati con il complice e indica il testimone</label><select required name="target" aria-label="Testimone"><option value="">Scegli una persona</option>${hands.map((h, i) => (h.id === me || h.name === d.ally ? '' : `<option value="${i}">${esc(h.name)}</option>`)).join('')}</select><button class="primary">Conferma il nome</button></form>`
    return ''
  }
  const hint = {
    lab: acting
      ? 'Seleziona una carta e conferma l’analisi. Solo tu vedrai l’esito nel ruolo segreto.'
      : 'Il tecnico verifica una carta. Tenete coperti i telefoni.',
    revoke: acting
      ? 'Ritira un distintivo ancora disponibile. Puoi scegliere anche il tuo.'
      : 'L’infiltrato sceglie in segreto. Tenete coperti i telefoni.',
    crime: 'Tutti aprono il proprio ruolo sul telefono. Tenete lo schermo coperto.',
    location: acting
      ? 'Apri il ruolo per vedere la soluzione, poi scegli il luogo.'
      : 'Il medico legale sceglie il luogo del crimine.',
    mark: acting
      ? 'Tocca una voce per fissare il segnalino.'
      : d.tiles.some((t) => t.mark !== undefined)
        ? 'Potete discutere gli indizi.'
        : 'Aspettate il primo segnalino in silenzio.',
    discussion: 'Il medico dà il via alle presentazioni.',
    present: 'Solo chi tenta di risolvere il caso può interrompere.',
    replace: 'Il medico decide quale tessera cambiare.',
    move: 'Il medico corregge una voce.',
    remove: 'Tenete coperti i telefoni.',
    bonus: 'Il tentativo non consuma il distintivo.',
    exclude: 'Niente discussioni durante gli scarti.',
    counter: 'L’assassino può ribaltare il verdetto se riconosce il testimone.',
    result: q.result?.forfeit ? 'Partita interrotta · nessun punto' : 'Vincitori · +300 punti',
  }[stage]
  const tiles = d.tiles
    .map((tile, i) => {
      const editable = acting && (stage === 'move' || (stage === 'mark' && tile.mark === undefined))
      const rows = tile.options
        .map((text, j) =>
          tile.mark === j
            ? `<b class="dec-mark"><small>${tile.order}</small>${esc(text)}</b>`
            : editable
              ? `<button data-action="answer" data-value="mark:${i}:${j}">${esc(text)}</button>`
              : `<span>${esc(text)}</span>`,
        )
        .join('')
      return `<div class="dec-tile" data-fixed="${tile.fixed ?? ''}"><strong>${esc(tile.title)}</strong>${rows}</div>`
    })
    .join('')
  const handList = hands
    .map((h, i) => {
      const selected = h.id === q.actorId
      const choice =
        stage === 'lab' && acting ? 'check:' + i : d.canGuess && me !== h.id ? 'guess:' + i : undefined
      const status = h.role ?? (h.badge ? '◆ Distintivo' : 'Esaurito')
      return `<section class="dec-hand${selected ? ' speaking' : ''}"><div><strong>${esc(h.name)}${me === h.id ? ' · Tu' : ''}</strong><small>${status}</small></div>
     ${solved ? '' : cards(h, choice)}</section>`
    })
    .join('')
  const winners = players.filter((p) => q.result?.winners.includes(p.id))
  return `<div class="dec-board">
   <div class="dec-info"><strong>Medico legale · ${esc(d.doctor)}</strong><span>${hint}</span></div>
   ${q.result && !q.result.forfeit ? `<strong>${winners.map((h) => esc(h.name)).join(' · ')}</strong>` : ''}
   ${d.event && !solved ? `<div class="dec-event"><strong>${d.event.name}</strong> · ${eventText[d.event.id]}</div>` : ''}
   ${q.detail ? `<div class="dec-detail" role="status">${esc(q.detail)}</div>` : ''}
   ${solved ? pair : secret()}${commands()}
   ${tiles ? `<div class="dec-tiles">${tiles}</div>` : ''}
   ${d.canGuess ? `<div class="dec-help">Scegli uno strumento e un indizio della stessa persona. ${stage === 'bonus' ? 'Tentativo gratuito.' : 'Hai un solo tentativo.'}</div>` : ''}
   <div class="dec-hands${hands.length > 4 ? ' dec-many' : ''}${hands.length > 8 ? ' dec-full' : ''}" style="--seats:${hands.length > 12 ? 5 : Math.min(4, hands.length)}">${handList}</div>
 </div>`
}

// An accusation can span several markers and speeches. Keep it local until the player submits.
export function rememberCaseSelection(root: HTMLElement) {
  const checked = [...root.querySelectorAll<HTMLInputElement>('[data-case] input:checked')].map(
    (input) => ({
      form: input.form!.dataset.case,
      name: input.name,
      value: input.value,
    }),
  )
  const open = !!root.querySelector('.dec-secret[open]')
  return () => {
    if (open) root.querySelector('.dec-secret')?.setAttribute('open', '')
    let restored = false
    for (const { form, name, value } of checked) {
      const input = root.querySelector<HTMLInputElement>(
        `[data-case="${form}"] input[name="${name}"][value="${value}"]`,
      )
      if (input) {
        input.checked = true
        restored = true
      }
    }
    return restored
  }
}
