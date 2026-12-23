import type { WaveView } from '../src/games/wavelength.ts'

const pivot = '200 200'

// The same 8° sectors used for scoring, clipped at both ends of the visible arc.
function wedges(target: number, coop: boolean) {
  return ['#ffb928', '#ff594a', '#45a7bb', '#ff594a', '#ffb928']
    .map((color, i) => {
      const angle = target - 90 + (i - 2) * 8
      const points = [2, 3, coop ? 3 : 4, 3, 2][i]
      return `<g transform="rotate(${angle} ${pivot})">
      <path d="M200 200L187 14H213Z" fill="${color}"/>
      <text x="200" y="46" fill="#121833" text-anchor="middle" font-size="15" font-weight="850">${points}</text>
    </g>`
    })
    .join('')
}

export function waveDial(wave: WaveView, interactive: boolean) {
  const { target, dial } = wave
  const rim = Array.from(
    { length: 37 },
    (_, i) => `<path d="M200 9v${i % 3 ? 3 : 7}" transform="rotate(${i * 5 - 90} ${pivot})"/>`,
  ).join('')
  const control = interactive
    ? `role="slider" tabindex="0" aria-label="Lancetta" aria-valuemin="0" aria-valuemax="180" aria-valuenow="${dial}"`
    : `role="img" aria-label="${target === undefined ? 'Quadrante coperto' : 'Bersaglio scoperto'}"`
  return `<svg class="wave-dial" viewBox="0 0 400 232" ${control}>
    <defs>
      <clipPath id="wave-window"><path d="M22 200a178 178 0 0 1 356 0Z"/></clipPath>
      <linearGradient id="wave-cover" x2="0" y2="1">
        <stop stop-color="#98e4d7"/><stop offset="1" stop-color="#54a7b3"/>
      </linearGradient>
    </defs>
    <path d="M3 200a197 197 0 0 1 394 0q0 11-11 11H14Q3 211 3 200Z" fill="#131830" stroke="#fff4dd" stroke-width="5"/>
    <g stroke="#fff4dd" stroke-width="2" stroke-linecap="round">${rim}</g>
    <g clip-path="url(#wave-window)">
      ${target === undefined ? '' : `<path fill="#fff3de" d="M0 0H400V200H0Z"/>${wedges(target, wave.remaining !== undefined)}`}
      <g class="${target === undefined ? '' : 'wave-open'}">
        <path fill="url(#wave-cover)" d="M22 200a178 178 0 0 1 356 0Z"/>
        <g fill="none" stroke="#dbfff6" stroke-width="2" opacity=".34">
          ${[47, 85, 123, 161].map((r) => `<path d="M${200 - r} 200a${r} ${r} 0 0 1 ${2 * r} 0"/>`).join('')}
        </g>
      </g>
    </g>
    ${
      dial === undefined
        ? ''
        : `<g class="wave-needle" transform="rotate(${dial - 90} ${pivot})">
      <path d="M193 200L198 59Q200 53 202 59L207 200Z" fill="#ee293e" stroke="#96132f" stroke-width="1.5"/>
      <path d="M199 160l1-94" stroke="#ff9b83" stroke-width="1.5"/>
    </g>`
    }
    <circle cx="200" cy="200" r="29" fill="#131830"/>
    <circle cx="200" cy="200" r="25" fill="#b71935"/>
    <circle cx="200" cy="197" r="22" fill="#ef3545"/>
    <path d="M185 194q3-11 14-12" fill="none" stroke="#ff8577" stroke-width="4" stroke-linecap="round"/>
  </svg>`
}

function rotate(svg: SVGSVGElement, dial: number) {
  svg.querySelector('.wave-needle')!.setAttribute('transform', `rotate(${dial - 90} ${pivot})`)
  if (svg.getAttribute('role') === 'slider') svg.setAttribute('aria-valuenow', String(dial))
}

export function syncWaveDial(root: HTMLElement, dial: number) {
  const svg = root.querySelector<SVGSVGElement>('.wave-dial')
  if (svg && !svg.hasAttribute('data-dragging')) rotate(svg, dial)
}

export function mountWaveDial(root: HTMLElement, submit: (choice: string) => void) {
  const svg = root.querySelector<SVGSVGElement>('.wave-dial[role=slider]')
  if (!svg) return
  const value = () => Number(svg.getAttribute('aria-valuenow'))
  function change(n: number) {
    const angle = Math.max(0, Math.min(180, n))
    rotate(svg!, angle)
    submit('move:' + angle)
  }
  function drag(event: PointerEvent) {
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(
      svg!.getScreenCTM()!.inverse(),
    )
    const x = point.x - 200
    const y = Math.max(0, 200 - point.y)
    if (Math.hypot(x, y) < 15) return
    rotate(svg!, Math.round((Math.atan2(y, -x) * 180) / Math.PI))
  }
  // Preview locally during the gesture. Publish one position when the finger lifts.
  svg.onpointerdown = (event) => {
    if (!event.isPrimary) return
    svg.setPointerCapture(event.pointerId)
    svg.dataset.dragging = 'true'
    drag(event)
  }
  svg.onpointermove = (event) => {
    if (svg.hasPointerCapture(event.pointerId)) drag(event)
  }
  svg.onlostpointercapture = () => {
    delete svg.dataset.dragging
    if (svg.isConnected) change(value())
  }
  svg.onkeydown = (event) => {
    const keys: Record<string, number> = {
      ArrowLeft: value() - 1,
      ArrowRight: value() + 1,
      ArrowDown: value() - 1,
      ArrowUp: value() + 1,
      Home: 0,
      End: 180,
    }
    if (!Object.hasOwn(keys, event.key)) return
    event.preventDefault()
    change(keys[event.key])
  }
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-wave-step]'))
    button.onclick = () => change(value() + Number(button.dataset.waveStep))
}
