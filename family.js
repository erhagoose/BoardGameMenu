import { createHash, randomInt, randomUUID } from 'node:crypto'
import { checkRules, validScore, project } from './scoring.js'
import { validDay, localDay } from './records.js'

function validate(b, fail) {
  const bad = () => fail('对局日期、玩家或分数无效')
  if (
    !b ||
    !/^[\w-]{8,100}$/.test(b.id) ||
    typeof b.id !== 'string' ||
    checkRules(b.rules) ||
    !validDay(b.playedOn)
  )
    bad()
  const {
    id,
    playedOn,
    names,
    rounds,
    started,
    finishedAt = null,
    gameId = '',
    roundDates,
    title,
    note = '',
  } = b
  const { count, win, limit, initial, end, step } = b.rules
  const text = (s, max) => typeof s === 'string' && s.length <= max
  const instant = (n) => Number.isSafeInteger(n) && n > 0 && n < 8640000000000000
  if (
    !text(gameId, 64) ||
    !text(title, 250) ||
    !title.trim() ||
    !text(note, 500) ||
    !instant(started) ||
    (finishedAt !== null && !instant(finishedAt))
  )
    bad()
  if (
    !Array.isArray(names) ||
    names.length !== count ||
    names.some((n) => !text(n, 24) || !n.trim()) ||
    new Set(names.map((n) => n.trim())).size !== count
  )
    bad()
  if (
    !Array.isArray(rounds) ||
    !rounds.length ||
    rounds.length > 5000 ||
    rounds.some((r) => !Array.isArray(r) || r.length !== count || !r.every(validScore))
  )
    bad()
  if (
    roundDates != null &&
    (!Array.isArray(roundDates) ||
      roundDates.length !== rounds.length ||
      roundDates.some((d) => d !== null && !validDay(d)))
  )
    bad()
  return {
    id,
    gameId,
    title: title.trim(),
    names: names.map((n) => n.trim()),
    started,
    finishedAt,
    playedOn,
    note,
    finished: true,
    rounds,
    roundDates: roundDates || null,
    rules: { count, win, limit, initial, end, step },
    savedOn: localDay(),
  }
}

export function installFamily(app, { db, fail, token, isAdmin, requireAdmin, throttle }) {
  db.exec(`CREATE TABLE IF NOT EXISTS scorers (id TEXT PRIMARY KEY, label TEXT NOT NULL, digest TEXT UNIQUE NOT NULL, created INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS matches (id TEXT PRIMARY KEY, owner TEXT NOT NULL, author TEXT NOT NULL, version INTEGER NOT NULL, body TEXT NOT NULL)`)
  const pending = new Map()
  const digest = (value) => createHash('sha256').update(value).digest('hex')
  function device(req) {
    const secret = req.headers.cookie?.match(/(?:^|; *)score_device=([0-9a-f]{64})(?:;|$)/)?.[1]
    return secret ? db.prepare('SELECT id,label FROM scorers WHERE digest=?').get(digest(secret)) : null
  }
  function actor(req) {
    if (isAdmin(req)) return { id: 'admin', label: '管理员', admin: true }
    return device(req) || fail('请先申请计分设备授权', 403)
  }
  function prune() {
    for (const [id, p] of pending) if (p.until <= Date.now()) pending.delete(id)
  }
  app.get('/api/scorers/me', (req, res) => {
    const d = device(req)
    res.json({ admin: isAdmin(req), label: d?.label || '' })
  })
  app.post('/api/scorers/request', (req, res) => {
    throttle(req, 'request-device', 6)
    prune()
    if (device(req)) fail('这台设备已授权', 409)
    if (pending.size >= 80) fail('待处理的申请过多，请稍后再试', 429)
    const { label } = req.body
    if (typeof label !== 'string' || !label.trim() || label.length > 32)
      fail('请填写设备名称，最多 32 个字符')
    const secret = token()
    let code
    do {
      code = String(randomInt(100000, 1000000))
    } while (pending.has(code))
    const until = Date.now() + 600000
    pending.set(code, { label: label.trim(), digest: digest(secret), until })
    res
      .cookie('score_device', secret, { httpOnly: true, sameSite: 'strict', maxAge: 34560000000 })
      .json({ code, until })
  })
  app.get('/api/scorers', requireAdmin, (req, res) => {
    prune()
    res.json({
      devices: db.prepare('SELECT id,label,created FROM scorers ORDER BY created DESC').all(),
      waiting: [...pending.values()].map(({ label, until }) => ({ label, until })),
    })
  })
  app.post('/api/scorers/approve', requireAdmin, (req, res) => {
    throttle(req, 'approve', 15)
    prune()
    const { code } = req.body
    const p = pending.get(code)
    if (!p) fail('申请码不正确或已过期')
    db.prepare('INSERT INTO scorers VALUES(?,?,?,?)').run(randomUUID(), p.label, p.digest, Date.now())
    pending.delete(code)
    res.json({ label: p.label })
  })
  app.delete('/api/scorers/:id', requireAdmin, (req, res) => {
    db.prepare('DELETE FROM scorers WHERE id=?').run(req.params.id)
    res.json({ ok: true })
  })
  const lookup = (id) => db.prepare('SELECT * FROM matches WHERE id=?').get(id)
  function view(row, user, full) {
    const { owner, author, version } = row
    const board = JSON.parse(row.body)
    const { rounds, roundDates, ...base } = board
    const { values, round } = project(board)
    return {
      ...(full ? board : base),
      values,
      round,
      author,
      version,
      editable: !!user.admin || owner === user.id,
    }
  }
  app.get('/api/records', (req, res) => {
    const user = actor(req)
    const list = []
    for (const row of db.prepare('SELECT * FROM matches').iterate()) list.push(view(row, user, false))
    res.json(list)
  })
  app.get('/api/records/:id', (req, res) => {
    const user = actor(req)
    const row = lookup(req.params.id)
    if (!row) fail('找不到这场对局', 404)
    res.json(view(row, user, true))
  })
  function writable(row, user, version) {
    if (row.owner !== user.id && !user.admin) fail('只能修改本设备提交的战绩', 403)
    if (version !== row.version) fail('战绩已有新版本，请刷新后重试', 409)
  }
  app.post('/api/records', (req, res) => {
    const user = actor(req)
    throttle(req, 'save-' + user.id, 40)
    const { record, version } = req.body
    const body = validate(record, fail)
    const row = lookup(body.id)
    const serialized = JSON.stringify(body)
    if (Buffer.byteLength(serialized) > 256000) fail('对局过大，已保留本机记录', 413)
    if (row) {
      writable(row, user, version)
      db.prepare('UPDATE matches SET body=?,version=version+1 WHERE id=?').run(serialized, body.id)
    } else {
      if (version != null) fail('战绩已删除，请刷新后重试', 409)
      if (
        !user.admin &&
        db.prepare('SELECT count(*) AS n FROM matches WHERE owner=?').get(user.id).n >= 3000
      )
        fail('设备战绩已达上限，请联系管理员', 429)
      db.prepare('INSERT INTO matches VALUES (?,?,?,1,?)').run(body.id, user.id, user.label, serialized)
    }
    res.json(view(lookup(body.id), user, true))
  })
  app.delete('/api/records/:id', (req, res) => {
    const user = actor(req)
    const row = lookup(req.params.id)
    if (!row) fail('战绩已删除', 404)
    writable(row, user, req.body.version)
    db.prepare('DELETE FROM matches WHERE id=?').run(row.id)
    res.json({ ok: true })
  })
}
