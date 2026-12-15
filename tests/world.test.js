import test from 'node:test'
import assert from 'node:assert/strict'
import {
  SIZE, HEIGHT, SPEED, terrain, index, at, intersects, step,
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

// Distance covered per second once the speed has settled (ticks are 50 ms).
function settledSpeed(keys) {
  const map = flatWorld(), p = { ...player(), x: 2.5, z: 30 }
  p.yaw = Math.PI / 2 * 3 // facing +x
  for (let i = 0; i < 40; i++) step(p, keys, map)
  const start = p.x
  for (let i = 0; i < 20; i++) step(p, keys, map)
  return p.x - start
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

test('걷기 4.317, 달리기 5.612, 웅크리기 1.295 블록/초의 1.5배로 움직인다', () => {
  assert.equal(SPEED, 1.5)
  close(settledSpeed({ w: true }), 4.317 * SPEED, 0.03)
  close(settledSpeed({ w: true, sprint: true }), 5.612 * SPEED, 0.03)
  close(settledSpeed({ w: true, crouch: true }), 1.295 * SPEED, 0.03)
})

test('이동 중 몸통은 벽과 지도 경계를 통과하지 않는다', () => {
  const map = flatWorld()
  const p = player()
  map[index(6, 1, 4)] = 6
  for (let i = 0; i < 30; i++) step(p, { d: true }, map)
  assert.ok(p.x > 5.5 && p.x + 0.3 <= 6)
  assert.equal(intersects(p, 6, 1, 4), false)
  assert.equal(intersects({ ...p, x: 5.8 }, 6, 1, 4), true)
  for (let i = 0; i < 60; i++) step(p, { a: true }, map)
  assert.ok(p.x >= 0.3 && p.x < 0.5)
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

test('3블록까지는 낙하 피해가 없고 그 위로는 블록당 반 칸씩 피해를 받는다', () => {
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
})

test('웅크리면 가장자리에서 떨어지지 않고 서 있을 때는 떨어진다', () => {
  const edge = () => {
    const map = new Uint8Array(SIZE * SIZE * HEIGHT)
    for (let x = 0; x < 6; x++) for (let z = 0; z < SIZE; z++) map[index(x, 0, z)] = 7
    return map
  }
  const sneaker = { ...player(), x: 5.5, z: 10, yaw: Math.PI / 2 * 3 }
  const map = edge()
  for (let i = 0; i < 80; i++) step(sneaker, { w: true, crouch: true }, map)
  assert.equal(sneaker.y, 1)
  assert.ok(sneaker.x < 6.31, `sneaker stopped at ${sneaker.x}`)
  const walker = { ...player(), x: 5.5, z: 10, yaw: Math.PI / 2 * 3 }
  for (let i = 0; i < 40; i++) step(walker, { w: true }, map)
  assert.ok(walker.y < 0.5, '서서 걸으면 가장자리 밖으로 떨어진다')
})

test('조준 벡터에 좌우 회전과 상하 각도가 반영되고 웅크리면 눈높이가 낮아진다', () => {
  const p = player()
  p.yaw = Math.PI / 2
  p.pitch = Math.PI / 6
  const [x, y, z] = aim(p)
  close(x, -Math.sqrt(3) / 2)
  close(y, 0.5)
  close(z, 0)
  close(eye(p)[1], 2.62)
  close(eye({ ...p, crouch: true })[1], 2.27)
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
