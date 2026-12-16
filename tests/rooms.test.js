import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { on, once } from 'node:events'
import { createInterface } from 'node:readline'
import test from 'node:test'
import WebSocket from 'ws'

async function startServer(t) {
  const child = spawn(process.execPath, ['server.js'], {
    cwd: new URL('../', import.meta.url),
    env: { ...process.env, HOST: '127.0.0.1', PORT: '0' },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const exited = once(child, 'exit')
  t.after(async () => {
    child.kill()
    await exited
  })
  const output = createInterface({ input: child.stdout })
  try {
    const [line] = await once(output, 'line', { signal: AbortSignal.timeout(5000) })
    const match = line.match(/http:\/\/localhost:(\d+)/)
    assert.ok(match, 'Server announces its assigned port')
    return 'ws://127.0.0.1:' + match[1]
  } finally {
    output.close()
  }
}

async function connect(t, url) {
  const socket = new WebSocket(url)
  const messages = on(socket, 'message', { signal: AbortSignal.timeout(10000) })
  t.after(() => {
    messages.return()
    socket.terminate()
  })
  await once(socket, 'open', { signal: AbortSignal.timeout(5000) })
  return {
    send(type, fields = {}) {
      socket.send(JSON.stringify({ type, ...fields }))
    },
    async receive(type) {
      for (;;) {
        const { value, done } = await messages.next()
        assert.ok(!done, 'Socket closed while waiting for ' + type)
        const packet = JSON.parse(value[0].toString())
        if (packet.type === type) return packet
        assert.notEqual(packet.type, 'error', packet.text)
        assert.equal(packet.type, 'state', 'Unexpected packet while waiting for ' + type)
      }
    },
  }
}

test('four clients start a match and return to the lobby under a new host', async t => {
  const url = await startServer(t)
  const clients = await Promise.all(Array.from({ length: 4 }, () => connect(t, url)))
  const ids = []
  let code

  for (const [index, client] of clients.entries()) {
    client.send(index === 0 ? 'create' : 'join', { name: 'Player ' + index, code })
    ids.push((await client.receive('self')).id)
    for (const member of clients.slice(0, index + 1)) {
      const lobby = await member.receive('lobby')
      code ??= lobby.code
      assert.match(code, /^\d{6}$/)
      assert.equal(lobby.code, code)
      assert.equal(lobby.host, ids[0])
      assert.deepEqual(lobby.players.map(p => p.id), ids)
    }
  }
  assert.equal(new Set(ids).size, 4)

  for (const [index, client] of clients.entries()) {
    client.send('ready')
    for (const member of clients) {
      const lobby = await member.receive('lobby')
      assert.deepEqual(lobby.players.filter(p => p.ready).map(p => p.id), ids.slice(0, index + 1))
    }
  }

  clients[0].send('start')
  for (const client of clients) {
    const begin = await client.receive('begin')
    assert.deepEqual(begin.players.map(p => p.id), ids)
    assert.deepEqual(begin.players.map(p => p.team).sort(), [0, 0, 1, 1])
    const state = await client.receive('state')
    assert.deepEqual(state.score, [0, 0])
  }

  clients[0].send('leave')
  for (const client of clients.slice(1)) {
    const lobby = await client.receive('lobby')
    assert.equal(lobby.code, code)
    assert.equal(lobby.host, ids[1])
    assert.deepEqual(lobby.players.map(p => p.id), ids.slice(1))
    assert.ok(lobby.players.every(p => p.ready === false))
  }
})

test('duel rooms enforce one player per team and start with two ready players', async t => {
  const url = await startServer(t)
  const [host, guest, extra] = await Promise.all(Array.from({ length: 3 }, () => connect(t, url)))
  host.send('create', { name: 'Host', teamSize: 1 })
  await host.receive('self')
  const { code, teamSize } = await host.receive('lobby')
  assert.equal(teamSize, 1)

  host.send('start')
  assert.match((await host.receive('error')).text, /준비/)
  guest.send('join', { name: 'Guest', code })
  await guest.receive('self')
  assert.deepEqual((await guest.receive('lobby')).players.map(p => p.team), [0, 1])
  await host.receive('lobby')

  extra.send('join', { name: 'Extra', code })
  assert.match((await extra.receive('error')).text, /가득/)
  guest.send('team')
  assert.match((await guest.receive('error')).text, /가득/)

  for (const player of [host, guest]) {
    player.send('ready')
    await Promise.all([host.receive('lobby'), guest.receive('lobby')])
  }
  host.send('start')
  for (const player of [host, guest]) {
    const begin = await player.receive('begin')
    assert.equal(begin.teamSize, 1)
    assert.deepEqual(begin.players.map(p => p.team), [0, 1])
  }
})

test('random matching separates modes, supports cancellation, and starts full teams automatically', async t => {
  const url = await startServer(t)
  const [cancelled, duelA, duelB, ...squad] = await Promise.all(
    Array.from({ length: 7 }, () => connect(t, url)),
  )
  cancelled.send('matchmake', { teamSize: 1 })
  await cancelled.receive('self')
  const firstQueue = await cancelled.receive('lobby')
  assert.equal(firstQueue.matchmaking, true)
  cancelled.send('leave')
  cancelled.send('join', { code: firstQueue.code })
  await cancelled.receive('error')

  duelA.send('matchmake', { teamSize: 1 })
  await duelA.receive('self')
  assert.equal((await duelA.receive('lobby')).players.length, 1)

  for (const [index, client] of squad.slice(0, 3).entries()) {
    client.send('matchmake', { teamSize: 2 })
    await client.receive('self')
    for (const member of squad.slice(0, index + 1)) {
      const queue = await member.receive('lobby')
      assert.equal(queue.teamSize, 2)
      assert.equal(queue.players.length, index + 1)
    }
  }

  duelB.send('matchmake', { teamSize: 1 })
  await duelB.receive('self')
  for (const client of [duelA, duelB]) {
    const match = await client.receive('begin')
    assert.equal(match.matchmaking, true)
    assert.deepEqual(match.players.map(p => p.team).sort(), [0, 1])
  }
  duelA.send('leave')
  await duelB.receive('matchmaking-ended')

  squad[3].send('matchmake', { teamSize: 2 })
  await squad[3].receive('self')
  for (const client of squad) {
    const match = await client.receive('begin')
    assert.equal(match.matchmaking, true)
    assert.deepEqual(match.players.map(p => p.team).sort(), [0, 0, 1, 1])
  }
})
