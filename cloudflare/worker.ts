import { createHmac, timingSafeEqual } from 'node:crypto'
import QRCode from 'qrcode'
import { Match } from './match.ts'
import { TvCodes } from './tv-codes.ts'

export { Match, TvCodes }

export interface Env {
  ASSETS: Fetcher
  HOST_PASSWORD?: string
}

const inviteFormat = /^([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\.(\d{13})\.([a-zA-Z0-9_-]{43})$/
const lifetime = 12 * 60 * 60 * 1000
const passwordFormat = /^[a-f0-9]{48}$/
const headers = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy':
    "default-src 'self'; connect-src 'self' wss:; img-src 'self' data:; media-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'",
}

function authorized(candidate: string, password?: string) {
  return (
    !!password &&
    passwordFormat.test(password) &&
    passwordFormat.test(candidate) &&
    timingSafeEqual(new TextEncoder().encode(candidate), new TextEncoder().encode(password))
  )
}

function inviteSignature(room: string, expires: string, password: string) {
  return createHmac('sha256', password)
    .update('socialgame invite ' + room + '.' + expires)
    .digest()
}

function validRoom(invite: string, password?: string) {
  if (!password) return
  const match = inviteFormat.exec(invite)
  if (!match) return
  const [, room, expires, signature] = match
  if (Number(expires) <= Date.now()) return
  const expected = inviteSignature(room, expires, password)
  if (timingSafeEqual(Buffer.from(signature, 'base64url'), expected)) return room
}

function login(message = '', status = 200, tv = false) {
  return new Response(
    `<!doctype html><html lang="it"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ZeroChiacchiere · ${tv ? 'Collega TV' : 'Crea partita'}</title><link rel="stylesheet" href="/app.css">
<body class="phone"><div id="shell"><main class="cloud-login">
<section class="banner"><div><div class="tag">Partita online</div><h1>ZeroChiacchiere</h1></div>
<img class="mascot" src="/mascot.svg" alt=""></section>
<form class="panel" action="${tv ? '/tv' : '/host'}" method="post">
${tv ? `<h2>Collega la TV</h2>
<p>Sullo schermo comune scegli TV → Genera codice TV.</p>
<label for="code">Codice TV</label>
<input id="code" name="code" inputmode="numeric" autocomplete="off" maxlength="11" autofocus required>` :
`<h2>Crea una partita</h2>
<p>Apri la lobby sullo schermo comune. Gli amici entreranno col QR dal telefono.</p>
<label for="password">Password host</label>
<input id="password" name="password" type="password" autocomplete="current-password" maxlength="48" required>`}
${message ? `<p role="alert">${message}</p>` : ''}
<button class="primary">${tv ? 'Collega TV' : 'Crea partita'}</button>
<a class="login-link" href="${tv ? '/host' : '/tv'}">${tv ? 'Crea una partita' : 'Collega una TV'}</a></form></main></div></body></html>`,
    {
      status,
      headers: {
        ...headers,
        'Referrer-Policy': 'same-origin',
        'Content-Type': 'text/html; charset=utf-8',
      },
    },
  )
}

export default {
  async fetch(request, env, ctx) {
    const matches = (ctx.exports as { Match: DurableObjectNamespace<Match> }).Match
    const url = new URL(request.url)
    const { pathname } = url
    const invite = url.searchParams.get('room') ?? ''
    const id = validRoom(invite, env.HOST_PASSWORD)
    const origin = request.headers.get('Origin')
    const cookie =
      request.headers.get('Cookie')?.match(/(?:^|;\s*)socialgame_host=([a-f0-9]{48})(?:;|$)/)?.[1] ?? ''
    const host = authorized(cookie, env.HOST_PASSWORD)

    if (pathname === '/tv/code' || (pathname === '/tv' && !id)) {
      if (pathname === '/tv' && request.method === 'GET')
        return login(invite ? 'Partita non disponibile. Richiedi un nuovo codice.' : '', 200, true)
      if (request.method !== 'POST' || origin !== url.origin)
        return new Response('Accesso negato.', { status: 403, headers })
      const codes = (ctx.exports as { TvCodes: DurableObjectNamespace<TvCodes> }).TvCodes.getByName('tv')
      if (pathname === '/tv/code') {
        if (!host || !id) return new Response('Accesso negato.', { status: 403, headers })
        return new Response(await codes.issue(invite), { headers })
      }
      const length = Number(request.headers.get('Content-Length'))
      if (!length || length > 64) return login('Codice non valido.', 400, true)
      const code = new URLSearchParams(await request.text()).get('code')?.replace(/ /g, '')
      const paired = code && /^\d{10}$/.test(code) ? await codes.redeem(code) : undefined
      if (!paired || !validRoom(paired, env.HOST_PASSWORD))
        return login('Codice non valido o scaduto. Generane uno nuovo.', 400, true)
      return new Response(null, { status: 303, headers: { ...headers, Location: '/tv?room=' + paired } })
    }

    if (pathname === '/' || pathname === '/host') {
      if (request.method === 'GET' && host && !invite) {
        const last = request.headers.get('Cookie')?.match(/(?:^|;\s*)socialgame_last=([^;]+)/)?.[1] ?? ''
        const previous = validRoom(last, env.HOST_PASSWORD)
        if (previous && await matches.getByName(previous).interrupted())
          return new Response(null, { status: 303, headers: { ...headers, Location: '/host?room=' + last } })
      }
      if (pathname === '/host' && request.method === 'POST') {
        if (origin !== url.origin) return new Response('Accesso negato.', { status: 403, headers })
        if (!env.HOST_PASSWORD) return login('Configura la password host per pubblicare.', 503)
        const length = Number(request.headers.get('Content-Length'))
        if (!length || length > 128) return login('Richiesta non valida.', 400)
        const form = await request.text()
        const password = new URLSearchParams(form).get('password') ?? ''
        if (form.length > 128 || !authorized(password, env.HOST_PASSWORD))
          return login('Password errata.', 403)
        const room = crypto.randomUUID()
        const expires = String(Date.now() + lifetime)
        const signature = inviteSignature(room, expires, env.HOST_PASSWORD).toString('base64url')
        await matches.getByName(room).initialize(Number(expires))
        return new Response(null, {
          status: 303,
          headers: {
            ...headers,
            Location: '/host?room=' + room + '.' + expires + '.' + signature,
            'Set-Cookie':
              'socialgame_host=' +
              password +
              '; Path=/; Max-Age=43200; HttpOnly; Secure; SameSite=Strict',
          },
        })
      }
      if (!host || !id) return login()
    }

    if (pathname === '/ws/host' || pathname === '/ws/play' || pathname === '/ws/tv') {
      if (!id || origin !== url.origin || (pathname === '/ws/host' && !host))
        return new Response('Accesso negato.', { status: 403, headers })
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket')
        return new Response('WebSocket richiesto.', { status: 426, headers })
      return matches.getByName(id).fetch(request)
    }

    if (((pathname === '/qr.svg' && host) || pathname === '/tv/qr.svg') && id) {
      const joinUrl = new URL('/play?room=' + invite, url)
      const qr = await QRCode.toString(joinUrl.href, {
        type: 'svg',
        margin: 4,
        errorCorrectionLevel: 'M',
      })
      return new Response(qr, { headers: { ...headers, 'Content-Type': 'image/svg+xml' } })
    }

    if (pathname === '/host' || ((pathname === '/play' || pathname === '/tv') && id)) {
      const page = await env.ASSETS.fetch(new URL('/index.html', url))
      const pageHeaders = new Headers({ ...Object.fromEntries(page.headers), ...headers })
      if (pathname === '/host')
        pageHeaders.append('Set-Cookie', 'socialgame_last=' + invite + '; Path=/; Max-Age=43200; HttpOnly; Secure; SameSite=Strict')
      return new Response(page.body, {
        status: page.status,
        headers: pageHeaders,
      })
    }

    return new Response('Invito alla partita non valido.', { status: 404, headers })
  },
} satisfies ExportedHandler<Env>
