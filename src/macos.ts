import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { readFile, writeFile, unlink } from 'node:fs/promises'
import { networkInterfaces } from 'node:os'

const exec = promisify(execFile)
const name = 'SocialGame LAN'
const ip = '10.10.10.1'
const mask = '255.255.255.255'
const marker = '.socialgame-lan-id'
const preferences = '/Library/Preferences/SystemConfiguration/preferences.plist'
const setup = '/usr/sbin/networksetup'

type Service = {
  Interface?: { DeviceName?: string }
  UserDefinedName?: string
  IPv4?: { ConfigMethod?: string; Addresses?: string[]; SubnetMasks?: string[]; Router?: string }
  __INACTIVE__?: number
}
export type Services = Record<string, Service>
export type Profile = 'missing' | 'ready' | 'existing' | 'disabled' | 'conflict' | 'unavailable'
export type MacStatus = {
  profile: Profile
  hotspot?: string
  sharingOurs?: boolean
  busy?: boolean
  message?: string
}

export function inspectProfile(services: Services, owner: string, occupied: boolean): Profile {
  const match = Object.entries(services).find(([, s]) => s.UserDefinedName === name)
  if (!match) {
    if (occupied || Object.values(services).some((s) => s.Interface?.DeviceName === 'lo0'))
      return 'conflict'
    return 'missing'
  }
  const [id, service] = match
  const v4 = service.IPv4
  if (
    service.Interface?.DeviceName !== 'lo0' ||
    v4?.ConfigMethod !== 'Manual' ||
    v4.Addresses?.length !== 1 ||
    v4.Addresses[0] !== ip ||
    v4.SubnetMasks?.[0] !== mask ||
    v4.Router ||
    occupied
  )
    return 'conflict'
  if (service.__INACTIVE__) return id === owner ? 'disabled' : 'conflict'
  return id === owner ? 'ready' : 'existing'
}

export function hotspotInterface(output: string) {
  // Un bridge di una VM può chiamarsi bridge100. Cerchiamo la porta Wi-Fi del punto di accesso.
  for (const section of output.split(/\n(?=\S)/)) {
    const bridge = section.match(/^(bridge\d+):/)?.[1]
    if (bridge && /member: ap\d+\b/.test(section) && /\binet \d+\./.test(section)) return bridge
  }
  return undefined
}

async function currentServices(): Promise<Services> {
  const { stdout } = await exec('/usr/bin/plutil', [
    '-extract',
    'NetworkServices',
    'json',
    '-o',
    '-',
    preferences,
  ])
  return JSON.parse(stdout)
}

export async function inspectMac(): Promise<MacStatus> {
  if (process.platform !== 'darwin') return { profile: 'unavailable' }
  const [services, owner, interfaces, nat] = await Promise.all([
    currentServices(),
    readFile(marker, 'utf8').catch(() => ''),
    exec('/sbin/ifconfig', ['-a']),
    exec('/usr/bin/plutil', [
      '-extract',
      'NAT',
      'json',
      '-o',
      '-',
      '/Library/Preferences/SystemConfiguration/com.apple.nat.plist',
    ])
      .then((r) => JSON.parse(r.stdout))
      .catch(() => null),
  ])
  const occupied = Object.entries(networkInterfaces()).some(
    ([device, entries]) => device !== 'lo0' && entries?.some((entry) => entry.address === ip),
  )
  return {
    profile: inspectProfile(services, owner.trim(), occupied),
    hotspot: hotspotInterface(interfaces.stdout),
    sharingOurs: !!owner.trim() && nat?.Enabled === 1 && nat?.PrimaryService === owner.trim(),
  }
}

// I comandi amministrativi sono costanti. Nessun campo inviato dal browser viene
// interpolato nel codice eseguito da macOS.
const create = `
set -eu
if ${setup} -listallnetworkservices | /usr/bin/grep -Eq '^\\*?SocialGame LAN$'; then exit 1; fi
${setup} -createnetworkservice 'SocialGame LAN' lo0
if ! ${setup} -setmanual 'SocialGame LAN' 10.10.10.1 255.255.255.255; then
  ${setup} -removenetworkservice 'SocialGame LAN' || ${setup} -setnetworkserviceenabled 'SocialGame LAN' off
  exit 1
fi`
const enable = `${setup} -setnetworkserviceenabled 'SocialGame LAN' on`
const remove = `${setup} -removenetworkservice 'SocialGame LAN' || ${setup} -setnetworkserviceenabled 'SocialGame LAN' off`
const stop = `/usr/bin/defaults write /Library/Preferences/SystemConfiguration/com.apple.nat NAT -dict-add Enabled -int 0`

async function authorize(command: string, stopping = false) {
  const prompt =
    command === remove
      ? 'ZeroChiacchiere vuole rimuovere la rete virtuale SocialGame LAN.'
      : stopping
        ? 'ZeroChiacchiere vuole disattivare la condivisione Internet della partita.'
        : 'ZeroChiacchiere vuole configurare la rete virtuale SocialGame LAN per giocare offline.'
  const script =
    'do shell script ' +
    JSON.stringify(command) +
    ' with administrator privileges with prompt ' +
    JSON.stringify(prompt)
  try {
    await exec('/usr/bin/osascript', ['-e', script], { timeout: 120000 })
  } catch (error) {
    const cancelled = error instanceof Error && error.message.includes('(-128)')
    throw new Error(
      cancelled
        ? 'Autorizzazione annullata.'
        : 'macOS non ha completato la modifica. Verifica le impostazioni di rete e i permessi di amministratore.',
    )
  }
}

export interface MacDriver {
  inspect(): Promise<MacStatus>
  prepare(disabled: boolean): Promise<void>
  remove(): Promise<void>
  settings(): Promise<void>
  stop(): Promise<void>
}

export const macDriver: MacDriver = {
  inspect: inspectMac,
  async prepare(disabled) {
    await authorize(disabled ? enable : create)
    if (disabled) return
    const services = await currentServices()
    const id = Object.keys(services).find((id) => services[id].UserDefinedName === name)
    if (!id || inspectProfile(services, id, false) !== 'ready')
      throw new Error(
        'Configurazione incompleta. Controlla SocialGame LAN in Impostazioni di Sistema → Rete.',
      )
    await writeFile(marker, id, { mode: 0o600 })
  },
  async remove() {
    await authorize(remove)
    if ((await inspectMac()).profile === 'missing') await unlink(marker).catch(() => {})
  },
  async settings() {
    await exec('/usr/bin/open', ['x-apple.systempreferences:com.apple.Sharing-Settings.extension'])
  },
  async stop() {
    const owner = (await readFile(marker, 'utf8')).trim()
    if (!/^[0-9a-fA-F-]{36}$/.test(owner)) throw new Error('Identificativo di rete non valido.')
    const guard = `test "$(/usr/bin/plutil -extract NAT.PrimaryService raw /Library/Preferences/SystemConfiguration/com.apple.nat.plist)" = '${owner}' && `
    await authorize(guard + stop, true)
  },
}

export type MacAction = 'inspect' | 'prepare' | 'remove' | 'settings' | 'stop'
export async function runMacAction(driver: MacDriver, action: MacAction): Promise<MacStatus> {
  const current = await driver.inspect()
  if (action === 'inspect' || current.profile === 'unavailable') return current
  if (action === 'settings') {
    await driver.settings()
    return current
  }
  if (action === 'stop') {
    if (current.profile !== 'ready' || !current.sharingOurs)
      return {
        ...current,
        message: 'La condivisione attiva non risulta associata alla rete SocialGame LAN.',
      }
    await driver.stop()
    await new Promise((resolve) => setTimeout(resolve, 2000))
    const after = await driver.inspect()
    return {
      ...after,
      message:
        after.sharingOurs || after.hotspot
          ? 'Verifica in Condivisione Internet che la rete sia disattivata.'
          : 'Condivisione Internet disattivata.',
    }
  }
  if (current.hotspot) return { ...current, message: 'Prima disattiva Condivisione Internet sul Mac.' }
  if (action === 'remove') {
    if (current.profile !== 'ready' && current.profile !== 'disabled')
      return { ...current, message: 'Nessuna rete creata da questa installazione da rimuovere.' }
    await driver.remove()
    const after = await driver.inspect()
    return {
      ...after,
      message:
        after.profile === 'disabled'
          ? 'macOS ha mantenuto il servizio disattivato. Puoi riattivarlo qui.'
          : after.profile === 'missing'
            ? 'Rete virtuale rimossa.'
            : 'Impossibile rimuovere il profilo.',
    }
  }
  if (current.profile === 'missing' || current.profile === 'disabled') {
    await driver.prepare(current.profile === 'disabled')
  }
  const after = await driver.inspect()
  if (after.profile === 'ready' || after.profile === 'existing') {
    try {
      await driver.settings()
    } catch {
      return { ...after, message: 'Apri Impostazioni di Sistema → Generali → Condivisione.' }
    }
  }
  return after
}
