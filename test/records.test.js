import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import express from 'express'
import { installFamily } from '../src/server/family.js'
import {
  importMatches,
  localDay,
  validDay,
  normalizedRecord,
  finishMatch,
  saveRound,
  removeRound,
} from '../src/shared/records.js'
import { defaults } from '../src/shared/scoring.js'

const before = new Date(2026, 11, 23, 23, 59).getTime(),
  after = before + 120000
const base = {
  names: ['甲', '乙'],
  title: '卡坦岛',
  gameId: 'test',
  started: before,
  rules: defaults(null, 2),
  rounds: [],
}
test('local calendar day follows saves across midnight and legacy dates stay explicit', () => {
  assert.equal(localDay(after), '2026-12-24')
  assert.equal(validDay('2026-02-29'), false)
  const first = saveRound(base, [2, -4], 0, before)
  const second = saveRound(first, [1, 3], 1, after)
  const corrected = saveRound(second, [5, -4], 0, after)
  assert.deepEqual(corrected.roundDates, ['2026-12-23', '2026-12-24'])
  assert.deepEqual(removeRound(corrected, 0).roundDates, ['2026-12-24'])
  assert.equal(finishMatch(corrected, after).playedOn, '2026-12-24')
  assert.equal(normalizedRecord(base, 'test').playedOn, '2026-12-23')
})
test('device approval, record ownership, optimistic edits, revocation and date checks', async (t) => {
  const app = express()
  const db = new DatabaseSync(':memory:')
  const isAdmin = (req) => req.get('X-Admin') === 'yes'
  app.use(express.json())
  installFamily(app, {
    db,
    token: () => randomBytes(32).toString('hex'),
    isAdmin,
    requireAdmin: (req, res, next) => (isAdmin(req) ? next() : res.sendStatus(401)),
    throttle: () => {},
    fail: (text, status = 400) => {
      throw Object.assign(Error(text), { status })
    },
  })
  app.use((err, req, res, next) => res.status(err.status || 500).json({ error: err.message }))
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.close()
    db.close()
  })
  const cookies = {}
  async function api(user, path, body, status = 200, method = body ? 'POST' : 'GET') {
    const r = await fetch('http://127.0.0.1:' + server.address().port + '/api/' + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Admin': user === 'admin' ? 'yes' : 'no',
        Cookie: cookies[user] || '',
      },
      body: body && JSON.stringify(body),
    })
    assert.equal(r.status, status, user + ' ' + path)
    if (r.headers.has('set-cookie')) cookies[user] = r.headers.get('set-cookie').split(';')[0]
    return r.json().catch(() => null)
  }
  const match = finishMatch(saveRound(base, [1, 3], 0, before), after)
  await api('a', 'records', { record: match }, 403)
  for (const label of ['a', 'b']) {
    const { code } = await api(label, 'scorers/request', { label })
    await api(label, 'scorers/approve', { code }, 401)
    await api('admin', 'scorers/approve', { code })
    await api('admin', 'scorers/approve', { code }, 400)
    assert.equal((await api(label, 'scorers/me')).label, label)
  }
  await api('a', 'records', { record: { ...match, playedOn: '2026-02-30' } }, 400)
  await api('a', 'records', { record: { ...match, rounds: [[3]] } }, 400)
  const saved = await api('a', 'records', { record: match })
  const url = 'records/' + saved.id
  assert.equal((await api('b', url)).editable, false)
  await api('b', url, { version: 1 }, 403, 'DELETE')
  await api('a', 'records', { record: match }, 409)
  const edited = await api('admin', 'records', { record: { ...match, note: '周末' }, version: 1 })
  assert.equal(edited.version, 2)
  await api('a', 'records', { record: match, version: 1 }, 409)
  const { devices } = await api('admin', 'scorers')
  await api('admin', 'scorers/' + devices.find((d) => d.label === 'a').id, {}, 200, 'DELETE')
  await api('a', 'records', null, 403)
  assert.equal((await api('b', 'records'))[0].note, '周末')
  await api('admin', url, { version: 2 }, 200, 'DELETE')
  assert.equal((await api('admin', 'records')).length, 0)
})

test('import validates all rows, skips known matches and drops permissions', () => {
  const record = finishMatch(saveRound(base, [2, 1], 0, before), after)
  const exported = {
    exportedOn: record.playedOn,
    matches: [{ ...record, editable: true, owner: 'test', version: 42 }, record],
  }
  const restored = importMatches(exported, [])
  assert.equal(restored.length, 1)
  assert.equal(restored[0].savedOn, record.savedOn)
  assert.equal(restored[0].editable, undefined)
  assert.equal(restored[0].owner, undefined)
  assert.deepEqual(restored[0].roundDates, record.roundDates)
  assert.deepEqual(importMatches(exported, [record.id]), [])
  assert.throws(() =>
    importMatches({ ...exported, matches: [record, { ...record, roundDates: [] }] }, []),
  )
})
