import { drawing } from '../drawing.ts'
import type { CommitChoice, ChainEntry, Game, Outcome, Player, QuestionView } from './round.ts'

type Chain = { owner: Player; entries: ChainEntry[] }
type Task = { chain: Chain; player: Player; input?: ChainEntry }

function taskKind(task: Task): ChainEntry['kind'] {
  if (!task.input) return 'phrase'
  return task.input.kind === 'drawing' ? 'description' : 'drawing'
}

export const catenaDisegni: Game = {
  title: 'Catena di disegni',
  create(cfg, players, deck, legacyRules) {
    const rules = cfg.games.catena_disegni
    const chains: Chain[] = players.map((owner) => ({ owner, entries: [] }))
    const stepCount = players.length >= 5 ? 5 : 3
    const tasks = new Map<string, Task>()
    const submitted = new Set<string>()
    const seen = new Set<string>()
    const votes = new Map<string, string>()
    let finished: Chain[] = []
    let step = -1
    let showing = -1
    let stage: 'contribute' | 'chain_show' | 'chain_vote' = 'contribute'
    let id = ''
    let sharedPrompt = ''
    let result: QuestionView['result']
    const voters = () => players.filter((p) => !p.expired && finished.some((c) => c.owner.id !== p.id))
    const viewers = () => players.filter((p) => !p.expired || seen.has(p.id))

    function next() {
      if (stage === 'chain_vote') return false
      if (stage === 'contribute') {
        while (++step < stepCount) {
          tasks.clear()
          submitted.clear()
          for (const [index, chain] of chains.entries()) {
            const player = players[(index + step) % players.length]
            const input = chain.entries.at(-1)
            if (!player.expired && (step === 0 || input)) tasks.set(player.id, { chain, player, input })
          }
          if (tasks.size) {
            const drawers = [...tasks.values()].filter((task) => taskKind(task) === 'drawing').length
            sharedPrompt = step === 0 ? 'Scrivete una frase'
              : drawers === tasks.size ? 'Disegnate la frase ricevuta'
                : drawers === 0 ? 'Descrivete il disegno ricevuto'
                  : 'Disegnate o descrivete ciò che avete ricevuto'
            id = deck.randomness.uuid()
            return true
          }
        }
        finished = chains.filter(({ entries }) => entries.length > 1)
        if (!finished.length) return false
        stage = 'chain_show'
      }
      showing++
      seen.clear()
      if (showing >= finished.length) {
        stage = 'chain_vote'
        if (!voters().length) return false
      }
      id = deck.randomness.uuid()
      return true
    }

    function canAnswer(who?: string) {
      if (!who || result) return false
      if (stage === 'chain_vote') return voters().some((p) => p.id === who) && !votes.has(who)
      if (stage === 'chain_show') return !seen.has(who) && viewers().some((p) => p.id === who)
      const task = tasks.get(who)
      return stage === 'contribute' && !!task && !task.player.expired && !submitted.has(who)
    }

    function answer(who: string, value: string, commit: CommitChoice = (apply) => apply()) {
      if (!canAnswer(who)) throw new Error('Azione non disponibile.')
      if (stage === 'chain_show') {
        if (value !== 'seen') throw new Error('Conferma di aver visualizzato la catena.')
        seen.add(who)
        return
      }
      if (stage === 'chain_vote') {
        if (value === who || !finished.some((chain) => chain.owner.id === value))
          throw new Error('Scegli una delle altre catene.')
        commit(() => votes.set(who, value))
        return
      }
      const task = tasks.get(who)!
      const kind = taskKind(task)
      const entry = kind === 'drawing' ? drawing(value) : value.trim()
      if (!entry || (kind !== 'drawing' && entry.length > 180))
        throw new Error('Scrivi una frase di massimo 180 caratteri.')
      task.chain.entries.push({ author: task.player.name, kind, value: entry })
      submitted.add(who)
    }

    function reveal() {
      if (stage !== 'chain_vote' || result) return
      const totals: Record<string, number> = Object.fromEntries(
        finished.map(({ owner }) => [owner.id, 0]),
      )
      for (const vote of votes.values()) totals[vote]++
      const max = Math.max(0, ...Object.values(totals))
      const winners = max ? Object.keys(totals).filter((owner) => totals[owner] === max) : []
      const outcomes: Record<string, Outcome> = {}
      for (const winner of winners) {
        const delta = Math.floor(rules.winPoints / winners.length)
        const owner = finished.find((chain) => chain.owner.id === winner)!.owner
        owner.points += delta
        outcomes[winner] = { delta, afk: false, fast: false, streak: false }
      }
      result = { winners, totals, outcomes, forfeit: false }
    }

    return {
      get duration() {
        if (stage === 'chain_show') return rules.showTimeSec
        if (stage === 'chain_vote') return rules.voteTimeSec
        if (step === 0 && !legacyRules) return undefined
        return Math.max(
          ...[...tasks.values()].map((task) =>
            taskKind(task) === 'drawing' ? rules.drawTimeSec : rules.writeTimeSec,
          ),
        )
      },
      get skipReveal() {
        return stage !== 'chain_vote'
      },
      get completeOnExpiry() {
        return (stage === 'contribute' && step === 0 && !legacyRules) ||
          (stage === 'chain_show' && seen.size > 0)
      },
      next,
      answer,
      reveal,
      complete() {
        if (stage === 'chain_vote') return voters().every((p) => votes.has(p.id))
        if (stage === 'chain_show') return viewers().every((p) => seen.has(p.id))
        return (
          stage === 'contribute' &&
          [...tasks.values()].every(({ player }) => player.expired || submitted.has(player.id))
        )
      },
      view(who) {
        const task = who ? tasks.get(who) : undefined
        const kind = task ? taskKind(task) : undefined
        const chain = stage === 'chain_show' ? finished[showing] : undefined
        const prompt =
          stage === 'chain_vote'
            ? 'Quale catena ti ha fatto più ridere?'
            : chain
              ? `La catena di ${chain.owner.name}`
              : kind === 'drawing'
                ? task!.input!.value
                : kind === 'description'
                  ? 'Descrivi il disegno'
                  : kind === 'phrase'
                    ? 'Inventa una frase da disegnare'
                    : sharedPrompt
        return {
          id,
          kind: stage === 'contribute' ? (kind === 'drawing' ? 'chain_draw' : 'chain_write') : stage,
          prompt,
          drawing: stage === 'contribute' && kind === 'description' ? task!.input!.value : undefined,
          chainSteps: chain?.entries,
          chainInitial: stage === 'contribute' && step === 0 && !legacyRules,
          options:
            stage === 'chain_vote'
              ? finished.map(({ owner, entries }, index) => ({
                  id: owner.id,
                  label: `${index + 1}. ${entries[0].value}`,
                }))
              : [],
          index: stage === 'contribute' ? step + 1 : stage === 'chain_show' ? showing + 1 : 1,
          count: stage === 'contribute' ? stepCount : finished.length,
          received: stage === 'chain_vote' ? votes.size : chain ? seen.size : submitted.size,
          expected: stage === 'chain_vote' ? voters().length : chain ? viewers().length :
            [...tasks.values()].filter(({ player }) => !player.expired || submitted.has(player.id)).length,
          selected: who
            ? stage === 'chain_vote'
              ? votes.get(who)
              : (chain ? seen : submitted).has(who)
                ? 'inviato'
                : undefined
            : undefined,
          ownOption: who,
          noSelf: true,
          canAnswer: canAnswer(who),
          canRevise: stage === 'chain_vote',
          result,
        }
      },
    }
  },
}
