import test from 'node:test'
import assert from 'node:assert/strict'
import { handle, openPlayer, rooms, update } from '../arena.js'
import { equipment, index, step, SIZE, SPEED } from '../public/rules.js'

const lobbyTime = 10000
const TICK_MS = 50

function connect() {
  const messages = []
  const socket = { readyState: 1, send: raw => messages.push(JSON.parse(raw)) }
  return Object.assign(openPlayer(socket), { messages })
}

function lobby(t, count = 4) {
  const host = connect()
  handle(host, { type: 'create' }, lobbyTime)
  const room = host.room
  t.after(() => rooms.delete(room.code))
  for (let i = 1; i < count; i++) {
    handle(connect(), { type: 'join', code: room.code }, lobbyTime)
  }
  return room
}

function start(room, now) {
  for (const player of room.players) handle(player, { type: 'ready' }, now)
  handle(room.players[0], { type: 'start' }, now)
  assert.equal(room.phase, 'match')
}

function match(t) {
  const room = lobby(t)
  start(room, lobbyTime)
  const [attacker, target] = room.players
  return { room, attacker, target, now: room.start + 4000 }
}

// A client sends its keys and click counters about every tick; this mirrors that.
const counters = new WeakMap()
function send(player, keys = {}, { slot, click = false, rclick = false, yaw, pitch } = {}, now) {
  const c = counters.get(player) ?? { atk: 0, uses: 0 }
  counters.set(player, c)
  if (click) c.atk++
  if (rclick) c.uses++
  handle(player, { type: 'input', serial: player.serial, yaw: yaw ?? player.yaw, pitch: pitch ?? player.pitch,
    slot: slot ?? player.selected, keys, atk: c.atk, uses: c.uses }, now)
}

// Run n ticks, sending the given keys for each player every tick. Returns the time reached.
function run(room, now, n, inputs = []) {
  for (let i = 0; i < n; i++) {
    now += TICK_MS
    for (const [player, keys, extra] of inputs) send(player, keys, extra, now)
    update(room, now)
  }
  return now
}

// The spawn platform has a clear sightline along +X for every terrain seed.
function lineUp(attacker, target) {
  Object.assign(attacker, { x: 3.5, y: 4, z: 19.5, yaw: -Math.PI / 2, pitch: 0 })
  Object.assign(target, { x: 5, y: 4, z: 19.5 })
}

function flatFloor(room) {
  room.map.fill(0)
  for (let x = 0; x < SIZE; x++) {
    for (let z = 0; z < SIZE; z++) room.map[index(x, 3, z)] = 3
  }
}

// One finishing click on the target.
function finishHit(room, attacker, target, now) {
  lineUp(attacker, target)
  send(attacker, {}, {}, now)
  Object.assign(attacker, { selected: 0 })
  Object.assign(target, { hp: 1, hurt: 0, shield: 0 })
  send(attacker, { hold: true }, { click: true }, now + TICK_MS)
  update(room, now + TICK_MS)
  assert.equal(target.hp, 0, 'finishing hit must reach the opponent')
  return now + TICK_MS
}

test('four seats, two per team, and team changes clear readiness', t => {
  const room = lobby(t, 2)
  const [host, guest] = room.players
  handle(host, { type: 'ready' }, lobbyTime)
  handle(host, { type: 'team' }, lobbyTime)
  assert.equal(host.team, guest.team)
  assert.equal(host.ready, false)
  for (let i = 0; i < 2; i++)
    handle(connect(), { type: 'join', code: room.code }, lobbyTime)
  assert.deepEqual(room.players.map(p => p.team).sort(), [0, 0, 1, 1])
  const team = host.team
  handle(host, { type: 'team' }, lobbyTime)
  assert.equal(host.team, team)
  assert.equal(host.messages.at(-1).type, 'error')
  const fifth = connect()
  handle(fifth, { type: 'join', code: room.code }, lobbyTime)
  assert.equal(fifth.room, null)
  assert.equal(fifth.messages.at(-1).type, 'error')
  assert.equal(room.players.length, 4)
})

test('only the host can start with four ready players', t => {
  const room = lobby(t, 3)
  const [host, guest] = room.players
  for (const player of room.players) handle(player, { type: 'ready' }, lobbyTime)
  handle(host, { type: 'start' }, lobbyTime)
  assert.equal(room.phase, 'lobby')
  const fourth = connect()
  handle(fourth, { type: 'join', code: room.code }, lobbyTime)
  handle(host, { type: 'start' }, lobbyTime)
  assert.equal(room.phase, 'lobby')
  handle(fourth, { type: 'ready' }, lobbyTime)
  handle(guest, { type: 'start' }, lobbyTime)
  assert.equal(room.phase, 'lobby')
  handle(host, { type: 'start' }, lobbyTime)
  assert.equal(room.phase, 'match')
})

test('everyone starts with 20 health and the nine-slot hotbar', t => {
  const { room } = match(t)
  for (const p of room.players) {
    assert.equal(p.hp, 20)
    assert.equal(p.bag.slots.length, 9)
    assert.deepEqual(p.bag.slots.map(s => s?.k ?? null),
      ['sword', 'bow', 'pick', 'block', 'block', 'block', 'apple', null, null])
  }
})

test('respawn occurs exactly three seconds after death', t => {
  const { room, attacker, target, now } = match(t)
  const serial = target.serial
  const hitTime = finishHit(room, attacker, target, now)
  update(room, hitTime + 2999)
  assert.equal(target.hp, 0, 'player respawned before 3000 ms')
  update(room, hitTime + 3000)
  assert.equal(target.hp, 20)
  assert.equal(target.serial, serial + 1)
})

test('respawn protection expires exactly three seconds after spawning', t => {
  const { room, attacker, target, now } = match(t)
  const hitTime = finishHit(room, attacker, target, now)
  const respawn = target.dead
  update(room, respawn)
  lineUp(attacker, target)
  Object.assign(attacker, { hurt: 0 })
  send(attacker, { hold: true }, { click: true }, respawn + 2999)
  update(room, respawn + 2999)
  assert.equal(target.hp, 20)
  assert.ok(attacker.messages.some(m => m.type === 'protected'))
  const teammate = room.players[2]
  lineUp(teammate, target)
  send(teammate, {}, {}, respawn + 2999)
  send(teammate, { hold: true }, { click: true }, respawn + 3000)
  update(room, respawn + 3000)
  assert.ok(target.hp < 20)
  assert.ok(hitTime < respawn)
})

test('only the sword can roll legendary, so a loadout never has two', () => {
  const bag = equipment(() => 0.999)
  assert.equal(bag.slots.filter(s => s?.k === 'sword' && s.tier === 4).length, 1)
  assert.equal(bag.slots.filter(s => s?.tier === 4).length, 1)
})

for (const alreadyArmed of [false, true]) {
  test('legendary drop and pickup ' + (alreadyArmed ? 'with a legendary' : 'into an ordinary loadout'), t => {
    const { room, attacker, target, now } = match(t)
    const legend = { k: 'sword', tier: 4 }
    attacker.bag.slots[0] = { k: 'sword', tier: alreadyArmed ? 4 : 0 }
    target.bag.slots[0] = { ...legend }
    const hitTime = finishHit(room, attacker, target, now)
    assert.deepEqual(room.drops.map(d => d.w), [legend])
    assert.deepEqual(target.bag.slots, Array(9).fill(null))
    send(attacker, {}, {}, hitTime + 1000)
    handle(attacker, { type: 'action', mode: 'take', serial: attacker.serial, yaw: 0, pitch: 0 }, hitTime + 1000)
    assert.deepEqual(attacker.bag.slots[0], legend)
    assert.deepEqual(room.drops.map(d => d.w), alreadyArmed ? [legend] : [])
  })
}

test('ten kills win and the same four players can start a fresh match', t => {
  const { room, attacker, target, now } = match(t)
  const ids = room.players.map(p => p.id)
  let time = now
  for (let score = 1; score <= 10; score++) {
    time = finishHit(room, attacker, target, time)
    assert.deepEqual(room.score, [score, 0])
    assert.equal(room.phase, score < 10 ? 'match' : 'end')
    if (score < 10) {
      update(room, time + 4000)
      time += 8000
    }
  }
  for (const player of room.players)
    assert.deepEqual(player.messages.findLast(m => m.type === 'end'), { type: 'end', winner: attacker.team })
  handle(attacker, { type: 'again' }, time)
  assert.equal(room.phase, 'lobby')
  assert.ok(room.players.every(p => !p.ready && p.room === room))
  assert.deepEqual(room.players.map(p => p.id), ids)
  start(room, time + 1000)
  assert.deepEqual(room.score, [0, 0])
  assert.ok(room.players.every(p => p.hp === 20 && p.kills === 0 && p.deaths === 0))
})

test('clicks deal full damage after the 10 tick grace window and holding does not repeat the hit', t => {
  const { room, attacker, target, now } = match(t)
  lineUp(attacker, target)
  Object.assign(target, { shield: 0, hurt: 0 })
  attacker.bag.slots[0] = { k: 'sword', tier: 2 }
  let time = run(room, now, 1, [[attacker, { hold: true }, { click: true }]])
  assert.equal(target.hp, 13, 'the first packet can carry a tier 2 sword hit for 7')
  assert.ok(target.vx > 0.1)
  assert.equal(attacker.messages.find(m => m.type === 'hit').value, 7)
  lineUp(attacker, target)
  time = run(room, time, 1, [[attacker, { hold: true }, { click: true }]])
  assert.equal(target.hp, 13, 'the grace window rejects the second hit')
  time = run(room, time, 9, [[attacker, { hold: true }, {}]])
  lineUp(attacker, target)
  Object.assign(target, { vx: 0, vy: 0, vz: 0, ground: true })
  time = run(room, time, 1, [[attacker, { hold: true }, {}]])
  assert.equal(target.hp, 13, 'holding beyond the grace window does not attack again')
  lineUp(attacker, target)
  run(room, time, 1, [[attacker, { hold: true }, { click: true }]])
  assert.equal(target.hp, 6, 'both successful clicks deal full damage')
})

for (const sprint of [false, true]) {
  test(`an off-center ${sprint ? 'sprint' : 'standing'} hit applies ground knockback in the correct directions`, t => {
    const { room, attacker, target, now } = match(t)
    lineUp(attacker, target)
    target.z += .2
    target.shield = 0
    const before = { ...target }
    const yaw = -Math.PI / 2 + .1
    const keys = sprint ? { w: true, sprint: true } : {}

    run(room, now, 1, [[attacker, keys, { yaw, click: true }]])

    assert.ok(target.hp < 20, 'the off-center ray must hit')
    const dx = before.x - attacker.x
    const dz = before.z - attacker.z
    const distance = Math.hypot(dx, dz)
    // The target starts at rest and moves by the applied impulse on its tick.
    const expectedX = .4 * dx / distance - (sprint ? .5 * Math.sin(yaw) : 0)
    const expectedZ = .4 * dz / distance - (sprint ? .5 * Math.cos(yaw) : 0)
    assert.ok(Math.abs(target.x - before.x - expectedX) < 1e-9, 'X knockback')
    assert.ok(Math.abs(target.z - before.z - expectedZ) < 1e-9, 'Z knockback')
    assert.ok(Math.abs(target.y - before.y - (sprint ? .5 : .4)) < 1e-9, 'vertical knockback')
  })
}

test('A13–A14: ground knockback from two blocks away matches measured travel and sprint ratio', t => {
  const travel = sprint => {
    const { room, attacker, target, now } = match(t)
    flatFloor(room)
    lineUp(attacker, target)
    Object.assign(target, { x: 10, shield: 0 })
    // Establish a grounded, stationary target and bring the attacker into the hit.
    Object.assign(attacker, { x: sprint ? 4 : 8 })
    const movement = sprint ? { w: true, sprint: true } : {}
    let time = run(room, now, sprint ? 10 : 2, [[attacker, movement, {}]])
    const next = { ...attacker }
    step(next, movement, room.map)
    const from = next.x + 2
    target.x = from
    time = run(room, time, 1, [[attacker, movement, { click: true }]])
    assert.ok(Math.abs(from - attacker.x - 2) < 1e-9)
    assert.ok(target.hp < 20, 'the sword hit must land')
    run(room, time, 80)
    assert.ok(target.ground && Math.abs(target.vx) < 1e-12, 'knockback settles on the floor')
    return target.x - from
  }
  const normal = travel(false)
  const sprint = travel(true)
  const ratio = sprint / normal
  assert.ok(Math.abs(normal - 1.98) <= .15, `standing knockback: ${normal}`)
  assert.ok(ratio >= 2.4 && ratio <= 2.6, `sprint knockback: ${sprint}, ratio: ${ratio}`)
  t.diagnostic(`standing ${normal.toFixed(3)} blocks, sprint ${sprint.toFixed(3)} blocks, ratio ${ratio.toFixed(3)}`)
})

test('a falling sword hit can be critical while sprinting', t => {
  const { room, attacker, target, now } = match(t)
  lineUp(attacker, target)
  Object.assign(target, { shield: 0, y: 5 })
  attacker.bag.slots[0] = { k: 'sword', tier: 2 }
  Object.assign(attacker, { y: 5, ground: false, vy: -0.3, fall: 1 })
  run(room, now, 1, [[attacker, { w: true, sprint: true }, { click: true }]])
  assert.equal(target.hp, 9, '7 damage becomes 10.5 and rounds to 11')
  assert.equal(attacker.messages.find(m => m.type === 'hit').crit, true)
  assert.equal(attacker.sprintLock, true)
})

test('a falling target is knocked upward by a standing sword hit', t => {
  const { room, attacker, target, now } = match(t)
  lineUp(attacker, target)
  Object.assign(target, { shield: 0, y: 4.5, ground: false, vy: -.2 })
  run(room, now, 1, [[attacker, {}, { click: true }]])
  assert.ok(target.hp < 20)
  assert.ok(Math.abs(target.y - 4.8) < 1e-9)
})

test('a sprint hit slows the attacker and locks sprint until W is released', t => {
  const { room, attacker, target, now } = match(t)
  lineUp(attacker, target)
  target.shield = 0
  const keys = { w: true, sprint: true }
  const moving = { ...attacker }
  step(moving, keys, room.map)
  let time = run(room, now, 1, [[attacker, keys, { click: true }]])
  assert.equal(attacker.vx, moving.vx * .6)
  assert.equal(attacker.vz, moving.vz * .6)
  assert.equal(attacker.sprint, false)
  assert.ok(target.vx > .4 && target.vy > .3)
  time = run(room, time, 1, [[attacker, keys, {}]])
  assert.equal(attacker.sprint, false)
  send(attacker, {}, {}, time + 1)
  run(room, time, 1, [[attacker, keys, {}]])
  assert.equal(attacker.sprint, true)
})

for (const [side, yaw, hp] of [['front', Math.PI / 2, 16], ['behind', -Math.PI / 2, 13], ['perpendicular', 0, 13]]) {
  test('sword blocking against a hit from ' + side, t => {
    const { room, attacker, target, now } = match(t)
    lineUp(attacker, target)
    target.shield = 0
    attacker.bag.slots[0] = { k: 'sword', tier: 2 }
    const time = run(room, now, 1, [[attacker, {}, { click: true }], [target, { use: true }, { yaw }]])
    assert.equal(target.hp, hp)
    const state = attacker.messages.filter(m => m.type === 'state').at(-1)
    assert.equal(state.players.find(p => p.id === target.id).blocking, true)
    assert.equal(state.players.find(p => p.id === target.id).cool, 1)
    const next = run(room, time, 1, [[target, { use: true }, { slot: 1 }]])
    assert.equal(target.blocking, false, 'switching out of the sword clears blocking')
    run(room, next, 1, [[target, { use: true }, { slot: 0 }]])
    assert.equal(target.blocking, true)
  })
}

test('A15: five seconds of sword blocking covers one fifth of normal walking distance', t => {
  const walk = blocking => {
    const { room, attacker, now } = match(t)
    flatFloor(room)
    Object.assign(attacker, { x: .5, z: 14.5 })
    const inputs = [[attacker, { w: true, use: blocking }, { slot: 0 }]]
    const time = run(room, now, 16, inputs)
    const start = attacker.x
    run(room, time, 100, inputs)
    assert.equal(attacker.blocking, blocking)
    return attacker.x - start
  }
  const walking = walk(false)
  const blocked = walk(true)
  // The original's absolute distance uses SPEED=1. The live server uses 1.5.
  const referenceSpeed = blocked / (5 * SPEED)
  assert.ok(Math.abs(blocked / walking - .2) < 1e-9)
  assert.ok(Math.abs(referenceSpeed - .86) <= .04, `normalized blocking speed: ${referenceSpeed}`)
  t.diagnostic(`blocked ${blocked.toFixed(3)} blocks in 5 s, normalized to ${(blocked / SPEED).toFixed(3)} blocks`)
})

test('sword blocking offers no protection from falling', t => {
  const { room, attacker, now } = match(t)
  const start = attacker.x
  const time = run(room, now, 1, [[attacker, { w: true, use: true }, {}]])
  const blockedWalk = attacker.x - start
  Object.assign(attacker, { x: start, vx: 0, vy: 0, vz: 0, ground: true })
  run(room, time, 1, [[attacker, { w: true }, {}]])
  assert.ok(Math.abs(blockedWalk / (attacker.x - start) - .2) < 1e-9)
  Object.assign(attacker, { y: 4.1, vy: -.5, ground: false, fall: 6.9, shield: 0 })
  run(room, time + TICK_MS, 1, [[attacker, { use: true }, {}]])
  assert.equal(attacker.blocking, true)
  assert.equal(attacker.hp, 16)
})

test('death clears blocking and sprint lock, and a fresh life accepts its first click', t => {
  const { room, attacker, target, now } = match(t)
  Object.assign(target, { sprintLock: true })
  send(target, { w: true, use: true }, {}, now)
  const serial = target.serial
  const time = finishHit(room, attacker, target, now)
  assert.equal(target.blocking, false)
  assert.equal(target.sprintLock, false)
  handle(target, { type: 'input', serial, keys: { hold: true, use: true }, atk: 10 }, time)
  update(room, time + 3000)
  handle(target, { type: 'input', serial, keys: { hold: true }, atk: 10 }, time + 3001)
  assert.equal(target.atk, 0)
  lineUp(target, attacker)
  Object.assign(attacker, { shield: 0, hurt: 0, vx: 0, vz: 0 })
  target.bag.slots[0] = { k: 'sword', tier: 2 }
  run(room, time + 3000, 1, [[target, {}, { click: true }]])
  assert.equal(attacker.hp, 13)
})

test('blocks near a spawn are refused with a notice, and placed elsewhere', t => {
  const { room, attacker, now } = match(t)
  const stone = attacker.bag.slots[4]
  const place = (time, x) => {
    Object.assign(attacker, { x, y: 4, z: 19.5, yaw: -Math.PI / 2, pitch: -0.8, selected: 4 })
    send(attacker, { use: true }, { slot: 4, rclick: true }, time)
    update(room, time)
  }
  send(attacker, {}, {}, now)
  const count = stone.n
  place(now + TICK_MS, 3.5)
  assert.ok(attacker.messages.some(m => m.type === 'denied'))
  assert.equal(stone.n, count)
  place(now + 1000, 12.5)
  assert.ok(attacker.messages.some(m => m.type === 'block' && m.value === 3))
  assert.equal(stone.n, count - 1)
})

test('breaking a block takes time: quick with the pick, slow by hand, and progress is reported', t => {
  const { room, attacker, now } = match(t)
  let time = now
  const dig = (block, slot, aimed) => {
    Object.assign(attacker, { x: 12.5, y: 4, z: 19.5, yaw: -Math.PI / 2, pitch: -0.9, selected: slot, hp: 20 })
    const res = [Math.floor(12.5 + 1.4), 3, 19]
    room.map[index(...res)] = block
    let ticks = 0
    for (; room.map[index(...res)] === block && ticks < 400; ticks++) {
      time = run(room, time, 1, [[attacker, { hold: true }, { slot, pitch: aimed }]])
    }
    return ticks
  }
  const withPick = dig(3, 2, -0.9)
  assert.ok(withPick >= 6 && withPick <= 10, `stone with the pick took ${withPick} ticks`)
  assert.ok(attacker.messages.some(m => m.type === 'crack' && m.stage >= 0))
  assert.ok(attacker.messages.some(m => m.type === 'crack' && m.stage === -1))
  // Aim at the next block immediately and keep holding through the break delay.
  const next = index(13, 3, 19)
  room.map[next] = 3
  time = run(room, time, 5, [[attacker, { hold: true }, { slot: 0, pitch: -.9 }]])
  assert.equal(attacker.mine, null)
  time = run(room, time, 1, [[attacker, { hold: true }, { slot: 0, pitch: -.9 }]])
  assert.equal(attacker.mine?.pos, next)
  const byHand = dig(3, 0, -0.9)
  assert.ok(byHand >= 140 && byHand <= 160, `stone by hand took ${byHand} ticks`)
  const dirt = dig(2, 0, -0.9)
  assert.ok(dirt >= 17 && dirt <= 23, `dirt by hand after the break delay took ${dirt} ticks`)
})

test('A16: sustained mining waits five full ticks before starting the next block', t => {
  const { room, attacker, now } = match(t)
  flatFloor(room)
  Object.assign(attacker, { x: 10.5, z: 19.5 })
  const blocks = [12, 13, 14].map(x => index(x, 5, 19))
  for (const pos of blocks) room.map[pos] = 3
  const inputs = [[attacker, { hold: true }, { slot: 2 }]]
  let time = run(room, now, 8, inputs)
  assert.deepEqual(blocks.map(pos => room.map[pos]), [0, 3, 3])
  for (const pos of blocks.slice(1)) {
    const broke = time
    for (let delay = 1; delay <= 5; delay++) {
      time = run(room, time, 1, inputs)
      assert.equal(attacker.mine, null, `mining must wait on tick ${delay}`)
      assert.equal(room.map[pos], 3)
    }
    time = run(room, time, 1, inputs)
    assert.equal(time - broke, 300)
    assert.equal(attacker.mine?.pos, pos)
    time = run(room, time, 6, inputs)
    assert.equal(room.map[pos], 3)
    time = run(room, time, 1, inputs)
    assert.equal(room.map[pos], 0)
    assert.equal(time - broke, 650)
  }
})

test('the bow charges for a second, arrows fly with gravity, and a full draw hits for 6–10', t => {
  const { room, attacker, target, now } = match(t)
  Object.assign(attacker, { x: 3.5, y: 4, z: 19.5, yaw: -Math.PI / 2, pitch: 0 })
  Object.assign(target, { x: 15.5, y: 4, z: 19.5, shield: 0, hurt: 0 })
  room.rand = () => 0
  const bow = attacker.bag.slots[1], arrows = bow.arrows
  send(attacker, {}, { slot: 1 }, now)
  let time = run(room, now, 25, [[attacker, { use: true }, { slot: 1 }]])
  assert.equal(attacker.draw, 25)
  time = run(room, time, 1, [[attacker, {}, { slot: 1 }]])
  assert.equal(bow.arrows, arrows - 1)
  assert.equal(room.arrows.length, 1)
  assert.ok(Math.abs(Math.hypot(room.arrows[0].vx, room.arrows[0].vy, room.arrows[0].vz) - 3) < 0.2)
  const arrow = { ...room.arrows[0] }
  assert.ok(Math.abs(arrow.y - 5.52) < 1e-9)
  assert.ok(Math.abs(arrow.z - 19.66) < 1e-9)
  for (const [random, damage] of [[0, 6], [.999, 10]]) {
    room.rand = () => random
    room.arrows = [{ ...arrow }]
    Object.assign(target, { hp: 20, hurt: 0 })
    run(room, time, 8, [[attacker, {}, { slot: 1 }]])
    assert.equal(target.hp, 20 - damage)
    assert.equal(room.arrows.length, 0)
  }
})

test('bow spread uses injected Gaussian draws and arrows reach the expanded body box', t => {
  const { room, attacker, target, now } = match(t)
  lineUp(attacker, target)
  target.x = 15.5
  const draws = [0, 0, 0, 0, 1 - Math.exp(-.5), 0]
  room.rand = () => draws.shift()
  let time = run(room, now, 20, [[attacker, { use: true }, { slot: 1 }]])
  time = run(room, time, 1, [[attacker, {}, { slot: 1 }]])
  const [arrow] = room.arrows
  assert.equal(draws.length, 0)
  assert.ok(Math.abs(arrow.vz / .99 - .0075 * 3) < 1e-9)

  room.rand = () => 0
  Object.assign(target, { shield: 0, x: 5, y: 4, vy: 0 })
  Object.assign(arrow, { x: 4.5, y: 5.99, z: target.z + .5, vx: .6, vy: 0, vz: 0 })
  run(room, time, 1)
  assert.ok(target.hp < 20, 'the arrow grazes both the side and the top of the body')
  assert.equal(room.arrows.length, 0)
})

test('eating a golden apple takes 32 ticks, then adds absorption and regeneration', t => {
  const { room, attacker, now } = match(t)
  send(attacker, {}, { slot: 6 }, now)
  attacker.hp = 10
  const apple = attacker.bag.slots[6]
  let time = run(room, now, 31, [[attacker, { use: true }, { slot: 6 }]])
  assert.equal(apple.n, 2)
  time = run(room, time, 1, [[attacker, { use: true }, { slot: 6 }]])
  assert.equal(apple.n, 1)
  assert.equal(attacker.absorb, 4)
  time = run(room, time, 100, [[attacker, {}, { slot: 6 }]])
  assert.ok(attacker.hp >= 14, `regeneration restored health to ${attacker.hp}`)
  time = run(room, time, 2299)
  assert.equal(attacker.absorb, 4)
  run(room, time, 1)
  assert.equal(attacker.absorb, 0)
})

test('absorption takes damage first', t => {
  const { room, attacker, target, now } = match(t)
  lineUp(attacker, target)
  Object.assign(target, { shield: 0, hurt: 0, absorb: 4 })
  attacker.bag.slots[0] = { k: 'sword', tier: 1 }
  send(attacker, {}, {}, now)
  send(attacker, { hold: true }, { click: true }, now + TICK_MS)
  update(room, now + TICK_MS)
  assert.equal(target.absorb, 0)
  assert.equal(target.hp, 18)
})

test('a stronger hit compares defended damage before absorption without renewing grace', t => {
  const { room, attacker, target, now } = match(t)
  let time = now
  Object.assign(target, { shield: 0, absorb: 6, yaw: Math.PI / 2 })
  const hit = (tier, blocking) => {
    lineUp(attacker, target)
    Object.assign(target, { vx: 0, vy: 0, vz: 0, ground: true })
    attacker.bag.slots[0] = { k: 'sword', tier }
    time = run(room, time, 1, [[attacker, {}, { click: true }], [target, { use: blocking }, {}]])
  }
  hit(2, true)
  assert.deepEqual([target.hp, target.absorb, target.hurt], [20, 2, 10])
  hit(4, true)
  assert.deepEqual([target.hp, target.absorb, target.hurt], [20, 1, 9])
  hit(3, false)
  assert.deepEqual([target.hp, target.absorb, target.hurt], [18, 0, 8])
  hit(4, true)
  assert.deepEqual([target.hp, target.absorb, target.hurt], [18, 0, 7])
  hit(4, false)
  assert.deepEqual([target.hp, target.absorb, target.hurt], [17, 0, 6])
  assert.deepEqual(attacker.messages.filter(m => m.type === 'hit').map(m => m.value), [4, 1, 3, 1])
})

test('equal hits are blocked until tick ten regardless of player iteration order', t => {
  for (const targetFirst of [false, true]) {
    const { room, attacker, target, now } = match(t)
    if (targetFirst) room.players.reverse()
    attacker.bag.slots[0] = { k: 'sword', tier: 0 }
    target.shield = 0
    for (let elapsed = 0; elapsed <= 10; elapsed++) {
      lineUp(attacker, target)
      Object.assign(target, { vx: 0, vy: 0, vz: 0, ground: true })
      run(room, now + elapsed * TICK_MS, 1, [[attacker, {}, { click: true }]])
      assert.equal(target.hp, elapsed === 10 ? 10 : 15)
    }
  }
})

test('every drop has its own id and a swapped-out legendary gets a fresh timer', t => {
  const { room, attacker, target, now } = match(t)
  const [a, b] = [room.players[2], room.players[3]]
  const legend = { k: 'sword', tier: 4 }
  for (const victim of [target, b]) victim.bag.slots[0] = { ...legend }
  const first = finishHit(room, attacker, target, now)
  lineUp(a, b)
  Object.assign(a, { x: 3.5, z: 19.5 })
  send(a, {}, {}, first)
  Object.assign(b, { hp: 1, hurt: 0, shield: 0 })
  send(a, { hold: true }, { click: true }, first + TICK_MS)
  update(room, first + TICK_MS)
  assert.equal(room.drops.length, 2)
  assert.equal(new Set(room.drops.map(d => d.id)).size, 2)
  attacker.bag.slots[0] = { ...legend }
  const drop = room.drops[0]
  Object.assign(attacker, { x: drop.x, y: drop.y - 0.45, z: drop.z })
  const late = first + 20000
  handle(attacker, { type: 'action', mode: 'take', serial: attacker.serial, yaw: 0, pitch: 0 }, late)
  assert.equal(room.drops[0].expires, late + 30000)
})

test('players standing inside each other are pushed apart, but not when far apart or at different heights', t => {
  const { room, attacker, target, now } = match(t)
  Object.assign(attacker, { x: 20, y: 4, z: 19.5, vx: 0, vz: 0 })
  Object.assign(target, { x: 20.75, y: 4, z: 19.5, vx: 0, vz: 0 })
  run(room, now, 1, [[attacker, {}, {}], [target, {}, {}]])
  assert.ok(attacker.vx < 0 && target.vx > 0, 'players within 0.8 blocks move apart')
  let time = now + 50
  time = run(room, time, 40, [[attacker, {}, {}], [target, {}, {}]])
  assert.ok(target.x - attacker.x > 0.55, `ended ${target.x - attacker.x} apart`)
  Object.assign(attacker, { x: 25, y: 4, z: 19.5, vx: 0, vz: 0 })
  Object.assign(target, { x: 25.8125, y: 4, z: 19.5, vx: 0, vz: 0 })
  run(room, time, 1, [[attacker, {}, {}], [target, {}, {}]])
  assert.equal(attacker.vx, 0)
  Object.assign(target, { x: 25.1, y: 7, z: 19.5, vx: 0, vz: 0 })
  Object.assign(attacker, { vx: 0 })
  run(room, time + 50, 1, [[attacker, {}, {}], [target, {}, {}]])
  assert.ok(Math.abs(attacker.vx) < 0.01, 'one stacked above the other is not pushed')
})

test('when the winning kill lands, nothing else in that tick scores or ends the match again', t => {
  const { room, attacker, target, now } = match(t)
  const [, , blue2, red2] = room.players
  room.score = [9, 9]
  lineUp(attacker, target)
  Object.assign(target, { hp: 1, hurt: 0, shield: 0 })
  Object.assign(blue2, { x: 20, y: 4, z: 10, hp: 20, hurt: 0, shield: 0 })
  Object.assign(red2, { x: 20.5, y: 4, z: 10, hp: 1, hurt: 0, shield: 0 })
  send(attacker, {}, {}, now)
  send(attacker, { hold: true }, { click: true }, now + TICK_MS)
  update(room, now + TICK_MS)
  const ends = attacker.messages.filter(m => m.type === 'end')
  assert.equal(ends.length, 1)
  assert.deepEqual(room.score, [10, 9])
  // A later tick in the ended room changes nothing.
  Object.assign(blue2, { yaw: -Math.PI / 2, pitch: 0 })
  send(blue2, { hold: true }, { click: true }, now + 2 * TICK_MS)
  update(room, now + 2 * TICK_MS)
  assert.deepEqual(room.score, [10, 9])
  assert.equal(attacker.messages.filter(m => m.type === 'end').length, 1)
})

test('a stalled connection is not a bow release, and an arrow that cannot hurt keeps flying', t => {
  const { room, attacker, target, now } = match(t)
  Object.assign(attacker, { x: 3.5, y: 4, z: 19.5, yaw: -Math.PI / 2, pitch: 0 })
  const bow = attacker.bag.slots[1], arrows = bow.arrows
  send(attacker, {}, { slot: 1 }, now)
  let time = run(room, now, 25, [[attacker, { use: true }, { slot: 1 }]])
  assert.equal(attacker.draw, 25)
  update(room, time + 800)
  assert.equal(bow.arrows, arrows, 'silence for 800 ms must not fire the bow')
  assert.equal(room.arrows.length, 0)
  assert.equal(attacker.draw, 0)
  // An arrow reaching a protected target is not used up.
  Object.assign(target, { x: 12, y: 4, z: 19.5, shield: time + 60000 })
  time += 800
  room.arrows.push({ id: 99, x: 11, y: 5.2, z: 19.5, vx: 1, vy: 0, vz: 0, owner: attacker.id, team: attacker.team, power: 1, age: 0 })
  update(room, time + TICK_MS)
  assert.equal(target.hp, 20)
  assert.equal(room.arrows.length, 1, 'the arrow flew on through the protected player')
})

test('a miner who dies has their crack overlay cleared', t => {
  const { room, attacker, target, now } = match(t)
  Object.assign(target, { x: 12.5, y: 4, z: 19.5, yaw: -Math.PI / 2, pitch: -0.9, selected: 0 })
  room.map[index(13, 3, 19)] = 3
  send(target, { hold: true }, {}, now)
  run(room, now, 5, [[target, { hold: true }, { slot: 0 }]])
  assert.ok(target.mine, 'the target started mining')
  target.hp = 1
  lineUp(attacker, target)
  Object.assign(target, { x: 5, z: 19.5, hurt: 0, shield: 0 })
  finishHit(room, attacker, target, now + 1000)
  assert.ok(target.messages.some(m => m.type === 'crack' && m.stage === -1))
  assert.equal(target.mine, null)
})
