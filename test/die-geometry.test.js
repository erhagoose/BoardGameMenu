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
} from '../src/die-geometry.js'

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
