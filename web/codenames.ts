import {
  codeLanguages,
  languagesForPack,
  type CodeLanguage,
  type CodeSettings,
} from '../src/match-settings.ts'
import type { CodeView } from '../src/games/codenames.ts'

export function codeLanguagePicker(pack: CodeSettings['pack']) {
  return `<label class="code-language">Carte
    <select id="code-language" aria-label="Lingua delle carte">${languagesForPack(pack)
      .map((lang) => `<option value="${lang}" lang="${lang}">${codeLanguages[lang]}</option>`)
      .join('')}</select>
  </label>`
}

// Change just the labels. The clue form, draft and turn belong to the same board in every language.
export function syncCodeWords(root: HTMLElement, code: CodeView, storageKey: string, change = false) {
  const selector = root.querySelector<HTMLSelectElement>('#code-language')!
  if (change) localStorage.setItem(storageKey, selector.value)
  else {
    const saved = localStorage.getItem(storageKey)
    selector.value = [...selector.options].find((o) => o.value === saved)?.value ?? 'it'
  }
  const lang = selector.value as CodeLanguage
  const word = (i: number) => code.cards[i].word[lang]!
  const compact = !!root.querySelector('.game-screen')
  const tiles = root.querySelectorAll<HTMLButtonElement>('.code-tile')
  tiles.forEach((tile, i) => {
    const label = word(i)
    tile.classList.toggle('long', label.length > 10)
    tile.setAttribute('aria-label', label + tile.dataset.status)
    const span = tile.querySelector('span')!
    span.lang = lang
    span.textContent = compact ? label.slice(0, 1) + label.slice(1).toLowerCase() : label
  })
  const last = root.querySelector<HTMLElement>('.code-last')
  if (last && code.last !== undefined) last.textContent = word(code.last) + ' · '
  const confirm = root.querySelector<HTMLButtonElement>('[data-action=confirm-answer]')
  const selected = root.querySelector<HTMLButtonElement>('.code-tile[aria-pressed=true]')
  if (confirm && selected) confirm.textContent = 'Conferma · ' + word(Number(selected.dataset.value))
}
