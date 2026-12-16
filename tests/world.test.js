import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  SIZE, HEIGHT, SPEED, terrain, index, at, height, intersects, step,
  aim, eye, trace, targetDistance, equipment
} from '../public/rules.js'

function flatWorld() {
  const map = new Uint8Array(SIZE * SIZE * HEIGHT)
  map.fill(7, 0, SIZE * SIZE)
  return map
}

function player() {
  return { x: 4.5, y: 1, z: 4.5, yaw: 0, pitch: 0, ground: true, vy: 0 }
}

function close(actual, expected, tolerance = 1e-8) {
  assert.ok(Math.abs(actual - expected) < tolerance, `expected ${expected}, got ${actual}`)
}

// Load the same rules at the original acceleration scale without changing the game module.
const source = readFileSync(new URL('../public/rules.js', import.meta.url), 'utf8')
const originalScale = await import('data:text/javascript,' +
  encodeURIComponent(source.replace('export const SPEED=1.5', 'export const SPEED=1')))

function movementTest(name, check) {
  for (const rules of [originalScale, { SPEED, step }]) {
    test(`${name} (SPEED=${rules.SPEED})`, () => check(rules.step, rules.SPEED))
  }
}

function inRange(actual, min, max) {
  assert.ok(actual >= min && actual <= max, `expected ${min}–${max}, got ${actual}`)
}

function travelSpeed(step, keys, { warmup = 0, ticks = 20, ceiling = false } = {}) {
  const map = flatWorld()
  const p = { ...player(), x: 10.5, yaw: -Math.PI / 2, crouch: !!keys.crouch }
  if (ceiling) map.fill(6, 3 * SIZE * SIZE, 4 * SIZE * SIZE)
  let distance = 0
  for (let tick = 0; tick < warmup + ticks; tick++) {
    // Recenter on uniform terrain to extend the course beyond the finite map.
    p.x = 10.5
    step(p, keys, map)
    if (tick >= warmup) distance += p.x - 10.5
  }
  return distance * 20 / ticks
}

test('같은 시드는 지형 전체를 재현하고 다른 시드는 다른 지형을 만든다', () => {
  const first = terrain(42)
  assert.equal(first.length, SIZE * SIZE * HEIGHT)
  assert.deepEqual(terrain(42), first)
  assert.notDeepEqual(terrain(43), first)
})

test('장식과 기반암을 포함한 지형 전체가 180도 회전 대칭이다', () => {
  for (const seed of [0, 42, -7]) {
    const map = terrain(seed)
    for (let x = 0; x < SIZE / 2; x++) {
      for (let z = 0; z < SIZE; z++) {
        for (let y = 0; y < HEIGHT; y++) {
          assert.equal(at(map, x, y, z), at(map, SIZE - 1 - x, y, SIZE - 1 - z),
            `seed=${seed} cell=(${x},${y},${z})`)
        }
      }
    }
  }
})

test('실제 게임 이동 배율은 1.5다', () => {
  assert.equal(SPEED, 1.5)
  assert.equal(originalScale.SPEED, 1)
})

movementTest('A1–A3 걷기·달리기·웅크리기의 정상 속도', (step, scale) => {
  for (const [keys, min, max, expected] of [
    [{ w: true }, 4.30, 4.34, 4.317],
    [{ w: true, sprint: true }, 5.5, 5.8, 5.612],
    [{ w: true, crouch: true }, 1.28, 1.32, 1.295]
  ]) {
    const speed = travelSpeed(step, keys, { warmup: 40 })
    inRange(speed, min * scale, max * scale)
    close(speed, expected * scale, 0.03)
  }
})

movementTest('A4 제자리 출발 후 15초간 연속 달리기 점프', (step, scale) => {
  const speed = travelSpeed(step, { w: true, sprint: true, jump: true }, { ticks: 300 })
  if (scale === 1) inRange(speed, 7.0, 7.2)
  // The fixed 0.2 sprint-jump impulse keeps this from scaling by 1.5.
  close(speed, scale === 1 ? 7.011 : 9.510, 0.01)
})

movementTest('A11 높이 2.0 터널에서 10초간 점프하며 전진', (step, scale) => {
  const speed = travelSpeed(step, { w: true, jump: true }, { ticks: 200, ceiling: true })
  if (scale === 1) inRange(speed, 3.97, 4.17)
  close(speed, scale === 1 ? 4.043 : 6.065, 0.01)
})

test('이동 중 몸통은 벽과 지도 경계를 통과하지 않는다', () => {
  const map = flatWorld()
  const p = player()
  map[index(6, 1, 4)] = 6
  for (let i = 0; i < 30; i++) step(p, { d: true }, map)
  close(p.x, 6 - 0.3)
  assert.equal(intersects(p, 6, 1, 4), false)
  assert.equal(intersects({ ...p, x: 5.8 }, 6, 1, 4), true)
  for (let i = 0; i < 60; i++) step(p, { a: true }, map)
  close(p.x, 0.3)
})

test('점프는 지상에서만 시작하고 높이는 약 1.25블록이며 한 칸 위는 오르고 두 칸은 못 오른다', () => {
  const map = flatWorld()
  const p = player()
  let top = p.y
  step(p, { jump: true }, map)
  assert.equal(p.ground, false)
  const launch = p.vy
  step(p, { jump: true }, map)
  assert.ok(p.vy < launch, '공중에서는 다시 뛰지 못한다')
  for (let i = 0; i < 40; i++) { step(p, {}, map); top = Math.max(top, p.y) }
  assert.equal(p.ground, true)
  close(top - 1, 1.252, 0.02)
  const one = flatWorld(); one[index(4, 1, 3)] = 3
  const climber = player()
  step(climber, { jump: true, w: true }, one)
  for (let i = 0; i < 8; i++) step(climber, { w: true }, one)
  assert.ok(climber.y === 2 && climber.ground, '한 칸 벽은 점프로 올라가 윗면에 선다')
  const two = flatWorld(); two[index(4, 1, 3)] = 3; two[index(4, 2, 3)] = 3
  const blocked = player()
  let nearest = blocked.z
  for (let i = 0; i < 60; i++) { step(blocked, { jump: true, w: true }, two); nearest = Math.min(nearest, blocked.z) }
  assert.ok(nearest > 4.2, '두 칸 벽은 계속 점프해도 넘지 못한다')
})

movementTest('A9 몸 높이는 1.8이고 1.5 및 1.75 높이의 틈에서 막힌다', (step) => {
  const map = flatWorld()
  map[index(5, 3, 4)] = 6
  for (const clearance of [1.5, 1.75, 2]) {
    // Offset the feet to model a fractional gap under a voxel ceiling.
    const p = { ...player(), y: 3 - clearance, vx: 1, ground: false, crouch: true }
    close(height(p), 1.8)
    step(p, { crouch: true }, map)
    close(p.x, clearance === 2 ? 5.5 : 4.7)
  }
})

movementTest('A11 낮은 천장 아래에서 점프를 누르면 10틱 간격으로 다시 뛴다', (step) => {
  const map = flatWorld(), p = player()
  map[index(4, 3, 4)] = 6
  const held = { jump: true }
  step(p, held, map)
  close(p.y, 1.2)
  for (let elapsed = 1; elapsed < 10; elapsed++) {
    step(p, held, map)
    assert.ok(p.y < 1.2, `unexpected jump after ${elapsed} ticks`)
  }
  assert.equal(p.ground, true)
  step(p, held, map)
  close(p.y, 1.2)
})

test('낮은 천장 아래에서 점프키를 뗐다 다시 누르면 대기 중에도 뛴다', () => {
  const map = flatWorld(), p = player()
  map[index(4, 3, 4)] = 6
  const held = { jump: true }
  step(p, held, map)
  for (let elapsed = 1; elapsed <= 2; elapsed++) step(p, held, map)
  assert.equal(p.ground, true)
  step(p, {}, map)
  step(p, held, map)
  close(p.y, 1.2)
})

movementTest('A12 낙하 피해는 ceil(낙하 거리 - 3)이다', (step) => {
  const landed = height => {
    const map = flatWorld(), p = { ...player(), y: 1 + height, ground: false }
    for (let i = 0; i < 200; i++) {
      const damage = step(p, {}, map)
      if (p.ground) return damage
    }
    throw new Error('never landed')
  }
  assert.equal(landed(2.9), 0)
  assert.equal(landed(3), 0)
  assert.equal(landed(4), 1)
  assert.equal(landed(7.5), 5)
  assert.equal(landed(8), 5)
  assert.equal(landed(13), 10)
})

movementTest('A5–A6 걷거나 달릴 때 벽 면에서 0.3블록 앞에 멈춘다', (step) => {
  const map = flatWorld()
  map[index(4, 1, 6)] = 6
  for (const sprint of [false, true]) {
    const p = { ...player(), yaw: Math.PI }
    for (let i = 0; i < 30; i++) step(p, { w: true, sprint }, map)
    inRange(6 - p.z, 0.295, 0.305)
    close(p.z, 5.7)
    close(p.vz, 0)
  }
})

movementTest('A7 벽을 치워도 W를 뗄 때까지 걷기 속도로 움직인다', (step, scale) => {
  for (const [yaw, wall, axis] of [
    [-Math.PI / 2, [5, 1, 4], 'x'],
    [Math.PI, [4, 1, 5], 'z']
  ]) {
    const map = flatWorld(), p = { ...player(), yaw }
    map[index(...wall)] = 6
    const held = { w: true, sprint: true }
    step(p, held, map)
    assert.equal(p.sprint, true)
    step(p, held, map)
    close(p[axis], 4.7)
    assert.equal(p.sprint, false)
    assert.equal(p.sprintLock, true)

    map[index(...wall)] = 0
    step(p, held, map)
    close(p[axis] - 4.7, 0.98 * 0.1 * scale)
    for (let i = 0; i < 4; i++) {
      step(p, held, map)
      assert.equal(p.sprint, false)
      assert.equal(p.sprintLock, true)
    }
    assert.ok(p[axis] > 4.7)
    step(p, { sprint: true }, map)
    assert.equal(p.sprintLock, false)
    step(p, held, map)
    assert.equal(p.sprint, true)
  }
})

test('달리며 천장에 닿거나 착지해도 달리기가 잠기지 않는다', () => {
  const map = flatWorld(), p = { ...player(), sprintLock: false }
  for (let z = 0; z <= 4; z++) map[index(4, 3, z)] = 6
  step(p, { w: true, sprint: true, jump: true }, map)
  close(p.y, 1.2)
  assert.equal(p.sprint, true)
  assert.equal(p.sprintLock, false)
  for (let i = 0; i < 2; i++) {
    step(p, { w: true, sprint: true }, map)
    assert.equal(p.sprint, true)
    assert.equal(p.sprintLock, false)
  }
  close(p.y, 1)
  assert.equal(p.ground, true)
})

test('한 틱에 벽을 가로지르는 이동도 접촉면에서 멈추고 옆으로 미끄러진다', () => {
  const map = flatWorld()
  for (let z = 0; z < SIZE; z++) map[index(1, 1, z)] = 6
  const p = { ...player(), vx: -4, vy: -0.1, vz: 0.4 }
  for (let i = 0; i < 2; i++) {
    p.vx = -4
    step(p, {}, map)
    close(p.x, 2.3)
    close(p.vx, 0)
  }
  close(p.z, 4.5 + 0.4 * (1 + 0.546))
  assert.equal(p.ground, true)
})

test('충돌은 Y, X, Z 순서로 처리해 낙하와 모서리의 접촉 위치를 결정한다', () => {
  const map = flatWorld()
  map[index(4, 1, 4)] = 6
  map[index(5, 2, 5)] = 6
  const p = { ...player(), y: 2.4, ground: false, vx: 0.6, vy: -0.6, vz: 0.6 }
  step(p, {}, map)
  close(p.y, 2)
  close(p.x, 5.1)
  close(p.z, 4.7)
  assert.equal(p.ground, true)
})

movementTest('달리기 점프에서 가속만 배율을 적용한다', (step, scale) => {
  const p = player()
  step(p, { w: true, jump: true, sprint: true }, flatWorld())
  const displacement = 0.2 + 0.98 * 0.13 * scale
  close(4.5 - p.z, displacement)
  close(p.vz, -displacement * 0.546)
  close(p.y, 1.42)
  close(p.vy, (0.42 - 0.08) * 0.98)
})

movementTest('A8 웅크리면 낭떠러지 경계를 0.28~0.30블록 넘어 멈춘다', (step) => {
  for (const drop of [1, 3]) {
    const map = flatWorld()
    for (let x = 0; x < SIZE; x++) {
      for (let z = 0; z < SIZE; z++) map[index(x, z < 6 ? 3 : 3 - drop, z)] = 7
    }
    const approach = { ...player(), x: 10, y: 4, z: 5.2, yaw: Math.PI }
    const sneaker = { ...approach, crouch: true }
    for (let i = 0; i < 80; i++) step(sneaker, { w: true, crouch: true }, map)
    close(sneaker.y, 4)
    const overhang = sneaker.z - 6
    inRange(overhang, 0.28, 0.30)
    const walker = { ...approach }
    for (let i = 0; i < 40; i++) step(walker, { w: true }, map)
    close(walker.y, approach.y - drop)
  }
})

test('조준 벡터에 좌우 회전과 상하 각도가 반영된다', () => {
  const p = player()
  p.yaw = Math.PI / 2
  p.pitch = Math.PI / 6
  const [x, y, z] = aim(p)
  close(x, -Math.sqrt(3) / 2)
  close(y, 0.5)
  close(z, 0)
  close(eye(p)[1], 2.62)
})

test('A10 웅크린 눈높이는 발에서 1.54블록이다', () => {
  const p = { ...player(), y: 4, crouch: true }
  for (const getEye of [originalScale.eye, eye]) {
    const height = getEye(p)[1] - p.y
    inRange(height, 1.52, 1.56)
    close(height, 1.54)
  }
})

test('조준선은 사거리 안의 첫 블록과 직전 칸을 돌려준다', () => {
  const map = flatWorld()
  const p = player()
  map[index(4, 2, 2)] = 6
  map[index(4, 2, 1)] = 4
  assert.deepEqual(trace(p, map, 1.49), { dist: 1.49 })
  assert.deepEqual(trace(p, map, 1.5), {
    cell: [4, 2, 2], prev: [4, 2, 3], dist: 1.5, block: 6
  })
})

test('조준선 앞의 표적까지 거리를 계산하고 옆이나 뒤의 표적은 제외한다', () => {
  const p = player()
  close(targetDistance(p, { ...p, z: 1.5 }), 2.6)
  assert.equal(targetDistance(p, { ...p, x: 5, z: 1.5 }), Infinity)
  assert.equal(targetDistance(p, { ...p, z: 6 }), Infinity)
})

test('시작 장비는 검 등급 경계와 9칸 핫바 구성, 수량 양 끝값을 따른다', () => {
  for (const [roll, expectedTier] of [
    [0, 0], [0.3999, 0], [0.4, 1], [0.6999, 1], [0.7, 2],
    [0.8999, 2], [0.9, 3], [0.9799, 3], [0.98, 4]
  ]) {
    for (const variant of [0, 0.9999]) {
      const rolls = [roll, variant, variant, variant, variant]
      const loadout = equipment(() => rolls.shift())
      const blocks = variant > 0.5 ? 20 : 12
      assert.deepEqual(loadout, {
        slots: [
          { k: 'sword', tier: expectedTier },
          { k: 'bow', arrows: variant > 0.5 ? 30 : 20 },
          { k: 'pick' },
          { k: 'block', m: 4, n: blocks },
          { k: 'block', m: 3, n: blocks },
          { k: 'block', m: 6, n: blocks },
          { k: 'apple', n: 2 },
          null,
          null
        ],
        material: 4
      })
    }
  }
})
