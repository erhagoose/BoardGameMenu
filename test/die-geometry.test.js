import test from 'node:test'
import assert from 'node:assert/strict'
import {
  faces,
  pose,
  core,
  radius,
  projectPoint,
  rollDelay,
  rollDuration,
  rollTime,
} from '../src/client/tools/die-geometry.js'

import { modelFor, orient, polyPose } from '../src/client/tools/polyhedra.js'
import { diceParts, prepare } from '../src/client/tools/poly-paint.js'
import { rollSamples } from '../src/client/tools/sound.js'

test('every D6 result faces upward and is the largest visible face at rest', () => {
  for (let value = 1; value <= 6; value++)
    for (let i = 0; i < 20; i++) {
      const { axes, height, support } = pose(value, i, 1)
      assert.equal(height, 0)
      assert.ok(Math.abs(support - 0.5) < 1e-10)
      for (const face of faces) {
        const normal = axes[face.axis].map((n) => n * face.sign)
        const depth = projectPoint(normal)[2]
        if (face.value === value) {
          assert.equal(face.dots.length, value)
          assert.ok(normal[1] > 0.999999 && depth > 0.9)
        } else assert.ok(normal[1] < 0.00001 && depth < 0.41)
      }
    }
})

test('tumbling dice retain their shape, clear the table and finish before the result appears', () => {
  for (let i = 0; i < 20; i++) {
    assert.ok(rollDuration + rollDelay(i) <= rollTime)
    for (let j = 0; j <= 100; j++) {
      const { axes, support, height, center } = pose(1 + (i % 6), i, j / 100)
      assert.ok(height >= 0)
      for (let k = 0; k < 3; k++) {
        const axis = axes[k]
        assert.ok(Math.abs(Math.hypot(...axis) - 1) < 1e-10)
        assert.ok(Math.abs(axis.reduce((dot, v, m) => dot + v * axes[(k + 1) % 3][m], 0)) < 1e-10)
      }
      const lowest = support + height - core * axes.reduce((sum, a) => sum + Math.abs(a[1]), 0) - radius
      assert.ok(lowest >= -1e-10)
      const reach = radius + core * axes.reduce((sum, a) => sum + Math.abs(projectPoint(a)[1]), 0)
      assert.ok(center[1] - reach > -1.75 && center[1] + reach < 1.25)
    }
  }
})

test('solid dice have closed edges, planar facets, and the requested result uppermost', () => {
  for (const [sides, corners] of [
    [4, 3],
    [8, 3],
    [10, 4],
    [12, 5],
    [20, 3],
  ]) {
    const { vertices, faces } = modelFor(sides)
    assert.equal(faces.length, sides)
    const edges = new Map()
    for (const f of faces) {
      assert.equal(f.ids.length, corners)
      for (const [i, a] of f.ids.entries()) {
        const b = f.ids[(i + 1) % corners]
        const edge = [a, b].sort().join(',')
        edges.set(edge, (edges.get(edge) || 0) + 1)
        const distance = f.normal.reduce((d, n, j) => d + n * (vertices[a][j] - f.center[j]), 0)
        assert.ok(Math.abs(distance) < 1e-8)
      }
    }
    assert.ok([...edges.values()].every((n) => n === 2))
    assert.equal(vertices.length - edges.size + sides, 2)
  }
  for (let sides = 2; sides <= 24; sides++)
    for (let value = 1; value <= sides; value++) {
      const m = orient(modelFor(sides), value)
      const { rotate, world, support } = polyPose(m, value, 1)
      const rest = world.filter((v) => Math.abs(v[1] + support) < 1e-8)
      assert.ok(rest.length >= 3)
      if (sides === 4) {
        assert.equal(rest.length, 3)
        assert.ok(world[value - 1][1] > 0.8)
        assert.equal(m.faces.filter((f) => f.corners.some((c) => c.value === value)).length, 3)
      } else {
        const top = m.faces.filter((f) => rotate(f.normal)[1] > 0.999999)
        assert.equal(top.length, 1)
        assert.equal(top[0].value, value)
      }
    }
})

test('a D100 shows tens and units, including 00 + 0 for 100', () => {
  for (let value = 1; value <= 100; value++) {
    const [tens, units] = diceParts(100, value).map(prepare)
    assert.equal(tens.digits, 2)
    assert.equal(units.digits, 1)
    assert.equal((tens.value - 1) * 10 + units.value - 1 || 100, value)
  }
  for (const [sides, value] of [
    [1000, 1000],
    [0, '进攻🍀'],
  ])
    assert.equal(prepare(diceParts(sides, value)[0]).symbol, String(value))
})

test('polyhedra stay above the table and in the camera during flight and rebound', () => {
  for (const sides of [2, 4, 8, 10, 12, 16, 20, 23, 100, 1000]) {
    const m = prepare(diceParts(sides, sides)[0])
    for (let i = 0; i <= 100; i++) {
      const { world, center, support, height } = polyPose(m, i % 2, i / 100)
      for (const p of world) {
        assert.ok(p[1] + support + height >= -1e-8)
        const [x, y] = projectPoint(p)
        assert.ok(Math.abs(x + center[0]) < 1.25)
        assert.ok(y + center[1] > -1.75 && y + center[1] < 1.25)
      }
    }
  }
})

test('TV clatter follows all three landings and ignores held dice', () => {
  const rate = 12000
  const samples = (dice, motion = true) => rollSamples(rate, dice, motion, () => 0.4)
  const free = { held: false },
    held = { held: true }
  const audio = samples([free])
  const peak = (ms) =>
    Math.max(...audio.slice(Math.floor((rate * ms) / 1000), Math.floor((rate * (ms + 85)) / 1000)))
  assert.equal(peak(0), 0)
  const [a, b, c] = [0.46, 0.74, 0.9].map((t) => peak(rollDuration * t))
  assert.ok(a > b && b > c && c > 0)
  assert.ok(samples([held, held]).every((v) => v === 0))
  assert.deepEqual(samples([free, held]), audio)
  assert.ok(samples([free], false).length <= rate * 0.25)
  assert.ok(samples(Array(20).fill(free)).every((v) => Math.abs(v) <= 1))
})
