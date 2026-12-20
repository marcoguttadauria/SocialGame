import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  hotspotInterface,
  inspectProfile,
  runMacAction,
  type MacDriver,
  type MacStatus,
  type Services,
} from '../src/macos.ts'

const ours: Services = {
  testId: {
    UserDefinedName: 'SocialGame LAN',
    Interface: { DeviceName: 'lo0' },
    IPv4: { ConfigMethod: 'Manual', Addresses: ['10.10.10.1'], SubnetMasks: ['255.255.255.255'] },
  },
}

test('rete offline già creata, preesistente, disattivata o in conflitto', () => {
  assert.equal(inspectProfile({}, '', false), 'missing')
  assert.equal(inspectProfile(ours, 'testId', false), 'ready')
  assert.equal(inspectProfile(ours, '', false), 'existing')
  assert.equal(inspectProfile(ours, 'testId', true), 'conflict')
  const disabled = structuredClone(ours)
  disabled.testId.__INACTIVE__ = 1
  assert.equal(inspectProfile(disabled, 'testId', false), 'disabled')
  assert.equal(inspectProfile({ other: { Interface: { DeviceName: 'lo0' } } }, '', false), 'conflict')
  const modified = structuredClone(ours)
  modified.testId.IPv4!.Addresses = ['10.0.0.9']
  assert.equal(inspectProfile(modified, 'testId', false), 'conflict')
})

test('il bridge della macchina virtuale non è un hotspot', () => {
  const output =
    'bridge100: flags\n  inet 192.168.3.1 netmask\n  member: vmenet0 flags\nap1: flags\n  status: active'
  assert.equal(hotspotInterface(output), undefined)
  assert.equal(
    hotspotInterface(output + '\nbridge101: flags\n  member: ap1 flags\n  inet 192.168.4.1 netmask'),
    'bridge101',
  )
})

test('servizi preesistenti e hotspot attivi non sono rimossi o alterati', async () => {
  const current: MacStatus = { profile: 'existing' }
  const driver: MacDriver = {
    inspect: async () => current,
    prepare: async () => assert.fail(),
    settings: async () => {},
    stop: async () => assert.fail(),
    remove: async () => assert.fail(),
  }
  await runMacAction(driver, 'remove')
  current.profile = 'conflict'
  await runMacAction(driver, 'prepare')
  current.profile = 'ready'
  current.hotspot = 'bridge100'
  await runMacAction(driver, 'remove')
})

test('riattivazione e autorizzazione annullata', async () => {
  let current: MacStatus = { profile: 'disabled' }
  let opened = false
  const driver: MacDriver = {
    inspect: async () => current,
    prepare: async (disabled) => {
      if (!disabled) throw new Error('Autorizzazione annullata')
      current = { profile: 'ready' }
    },
    settings: async () => {
      opened = true
    },
    stop: async () => assert.fail(),
    remove: async () => {
      current = { profile: 'missing' }
    },
  }
  assert.equal((await runMacAction(driver, 'prepare')).profile, 'ready')
  assert.ok(opened)
  assert.equal((await runMacAction(driver, 'remove')).profile, 'missing')
  opened = false
  await assert.rejects(runMacAction(driver, 'prepare'), /annullata/)
  assert.equal(opened, false)
})

test('disattiva solo la condivisione associata al profilo SocialGame', async () => {
  let state: MacStatus = { profile: 'ready', hotspot: 'bridge100', sharingOurs: false }
  let stopped = 0
  const driver: MacDriver = {
    inspect: async () => state,
    prepare: async () => {},
    settings: async () => {},
    remove: async () => {},
    stop: async () => {
      stopped++
      state = { profile: 'ready' }
    },
  }
  assert.match((await runMacAction(driver, 'stop')).message!, /non risulta associata/)
  assert.equal(stopped, 0)
  state.sharingOurs = true
  assert.match((await runMacAction(driver, 'stop')).message!, /disattivata/)
  assert.equal(stopped, 1)
})
