import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { NetworkInterfaceInfoIPv4 } from 'node:os'
import { inviteUrl, listNetworks } from '../src/network.ts'

function ipv4(address: string): NetworkInterfaceInfoIPv4[] {
  return [
    {
      address,
      family: 'IPv4',
      netmask: '255.255.255.0',
      internal: false,
      mac: '00:00:00:00:00:00',
      cidr: address + '/24',
    },
  ]
}
const ethernet = { en5: ipv4('192.168.1.9'), utun1: ipv4('10.0.0.9') }
const hotspot = { ...ethernet, bridge100: ipv4('192.168.2.1') }

test("l'invito segue la rete condivisa del Mac e torna alla rete locale quando si spegne", () => {
  assert.equal(inviteUrl(3000, listNetworks(ethernet, '')), 'http://192.168.1.9:3000/')
  assert.equal(inviteUrl(3000, listNetworks(hotspot, '')), 'http://192.168.2.1:3000/')
  assert.equal(inviteUrl(3000, listNetworks(ethernet, ''), '192.168.2.1'), 'http://192.168.1.9:3000/')
  assert.equal(inviteUrl(3000, listNetworks({}, '')), 'http://127.0.0.1:3000/play')
})

test('scelta manuale tra reti disponibili, precedenza a LAN_IP e filtro VPN', () => {
  const interfaces = listNetworks(hotspot, '')
  assert.equal(interfaces.length, 2)
  assert.equal(inviteUrl(4000, interfaces, '192.168.1.9'), 'http://192.168.1.9:4000/')
  assert.equal(listNetworks(hotspot, '192.168.1.9')[0].name, 'en5')
  assert.throws(() => listNetworks(hotspot, 'non valido'))
})
