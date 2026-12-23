import test from 'node:test'
import assert from 'node:assert/strict'
import {
  compileDice,
  diceTotal,
  maxTime,
  rollDice,
  clockDone,
  clockValue,
  pauseClock,
  timeLabel,
  publicTool,
} from '../src/shared/tabletop.js'

const mixed = {
  groups: [
    { type: '6', count: 2 },
    { type: 'number', sides: '17', count: 1 },
    { type: 'text', text: '进攻，防御, 防御\n🍀', count: 1 },
  ],
  bonus: '-2',
}
test('mixed dice, repeated symbols, modifiers and locked rerolls', () => {
  const { pool } = compileDice(mixed)
  assert.deepEqual(pool[3].faces, ['进攻', '防御', '防御', '🍀'])
  const roll = rollDice(mixed, null, [], (size) => size - 1)
  assert.deepEqual(
    roll.dice.map((d) => d.value),
    [6, 6, 17, '🍀'],
  )
  assert.equal(diceTotal(roll), 27)
  let calls = 0
  const again = rollDice(mixed, roll, [0, 3], () => {
    calls++
    return 0
  })
  assert.equal(calls, 2)
  assert.deepEqual(
    again.dice.map((d) => d.value),
    [6, 1, 1, '🍀'],
  )
  assert.equal(diceTotal(again), 6)
  assert.equal(roll.dice[0].held, false)
  assert.equal(again.dice[0].held, true)
  const symbols = { groups: [{ type: 'text', count: 1, text: '进攻，-4' }], bonus: '2' }
  assert.equal(diceTotal(rollDice(symbols, null, [], () => 0)), null)
  assert.equal(diceTotal(rollDice(symbols, null, [], () => 1)), -2)
})
test('dice limits and built-in random rolls', () => {
  for (const group of [
    { type: '6', count: 21 },
    { type: '1001', count: 1 },
    { type: '1', count: 1 },
    { type: 'text', text: 'a,,b', count: 1 },
    { type: 'text', text: 'abc', count: 1 },
  ])
    assert.throws(() => compileDice({ groups: [group], bonus: 0 }))
  assert.throws(() => compileDice({ ...mixed, bonus: 1.5 }))
  for (const size of [2, 4, 6, 8, 10, 12, 20, 100, 1000]) {
    const roll = rollDice({ groups: [{ type: String(size), count: 20 }], bonus: 0 })
    assert.equal(roll.dice.length, 20)
    assert.ok(roll.dice.every((d) => Number.isInteger(d.value) && d.value >= 1 && d.value <= size))
  }
})
const timer = { kind: 'clock', mode: 'down', duration: 30000, started: 5000, elapsed: 2200 }
test('clock preserves fractions across pause, refresh, extra time and expiry', () => {
  const paused = pauseClock(timer, 6300)
  assert.equal(clockValue(paused, 9000), 26500)
  assert.equal(timeLabel(clockValue(paused), true), '00:27')
  const resumed = JSON.parse(JSON.stringify({ ...paused, started: 10000 }))
  assert.equal(clockDone(resumed, 36499), false)
  assert.equal(clockDone(resumed, 36500), true)
  assert.equal(clockValue(resumed, 60000), 0)
  assert.equal(clockValue({ ...resumed, duration: 60000 }, 36500), 30000)
  assert.equal(timeLabel(3600500), '01:00:00')
  const sw = { ...timer, mode: 'up' }
  assert.equal(clockValue(sw, 6300), 3500)
  assert.equal(clockValue(sw, maxTime + 5000), maxTime)
})
test('TV clock uses viewer time, roll and clock omit private fields', () => {
  const cast = publicTool({ ...timer, laps: [1, 2] }, 9000, 50000)
  assert.equal(clockValue(cast, 50000), clockValue(timer, 9000))
  assert.equal(cast.laps, undefined)
  assert.equal(publicTool({ ...timer, duration: 0 }), false)
  assert.equal(publicTool({ ...timer, elapsed: 35000 }), false)
  const result = rollDice(mixed)
  const view = publicTool({ ...result, history: [result], config: mixed })
  assert.deepEqual(view.dice, result.dice)
  assert.equal(view.config, undefined)
  assert.equal(view.history, undefined)
  assert.equal(publicTool({ ...result, dice: [{ sides: 6, value: 7, held: false }] }), false)
  assert.equal(publicTool({ ...result, dice: Array(21).fill(result.dice[0]) }), false)
})
