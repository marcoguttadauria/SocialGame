import saved from '../docs/trivia-domande-bozza.json' with { type: 'json' }

const decks = {
  facile: 'Facile',
  medio: 'Medio',
  difficile: 'Difficile',
  divertenti: 'Divertenti',
}

export const triviaCategories = {
  storia: 'Storia',
  geografia: 'Geografia',
  'scienza-natura': 'Scienza e natura',
  'sport-giochi': 'Sport e giochi',
  'cinema-serie-tv': 'Cinema e serie TV',
  musica: 'Musica',
}

export const triviaQuestionCount = 10
export type TriviaSelection = { decks: string[]; categories: string[] }

export function triviaCards(selection: TriviaSelection) {
  return saved.carte.filter(
    (card) => selection.decks.includes(card.deck) && selection.categories.includes(card.category),
  )
}

function isSelection(value: unknown, labels: Record<string, string>): value is string[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((id) => typeof id === 'string' && Object.hasOwn(labels, id))
  )
}

export function parseTriviaSelection(input: unknown): TriviaSelection {
  const selection = input as Partial<TriviaSelection> | null | undefined
  if (!isSelection(selection?.decks, decks) || !isSelection(selection?.categories, triviaCategories))
    throw new Error('Per Trivia scegli almeno un mazzo e una categoria.')
  const unique = { decks: [...new Set(selection.decks)], categories: [...new Set(selection.categories)] }
  if (triviaCards(unique).length < triviaQuestionCount)
    throw new Error(
      `Per Trivia seleziona mazzi e categorie con almeno ${triviaQuestionCount} domande disponibili.`,
    )
  return unique
}

export const triviaOptions = {
  decks: Object.entries(decks),
  categories: Object.entries(triviaCategories),
  groups: Object.keys(decks).flatMap((deck) =>
    Object.keys(triviaCategories).map((category) => ({
      deck,
      category,
      count: triviaCards({ decks: [deck], categories: [category] }).length,
    })),
  ),
  questionCount: triviaQuestionCount,
}
