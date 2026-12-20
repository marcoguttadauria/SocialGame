import { networkInterfaces } from 'node:os'
import { isIPv4 } from 'node:net'

export type Network = { name: string; ip: string }

// La condivisione Wi-Fi di macOS può aggiungere un bridge dopo l'avvio.
// L'host può scegliere un altro indirizzo se ci sono anche macchine virtuali.
export function listNetworks(interfaces = networkInterfaces(), pinned = process.env.LAN_IP): Network[] {
  const options = Object.entries(interfaces)
    .filter(([name]) => !/^(utun|docker|veth|awdl|llw)/.test(name))
    .flatMap(([name, list]) =>
      (list ?? [])
        .filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
        .map((a) => ({ name, ip: a.address })),
    )
  if (pinned) {
    if (!isIPv4(pinned)) throw new Error('LAN_IP deve essere un indirizzo IPv4.')
    if (!options.some((n) => n.ip === pinned)) options.push({ name: 'LAN_IP', ip: pinned })
  }
  const priority = (n: Network) =>
    n.ip === pinned
      ? 0
      : n.name === 'bridge100'
        ? 1
        : /^ap\d+$/.test(n.name)
          ? 2
          : n.name.startsWith('bridge')
            ? 4
            : 3
  return options.sort((a, b) => priority(a) - priority(b))
}

export function inviteUrl(port: number, networks: Network[], selected?: string) {
  const network = networks.find((n) => n.ip === selected) ?? networks[0]
  return network ? 'http://' + network.ip + ':' + port + '/' : 'http://127.0.0.1:' + port + '/play'
}
