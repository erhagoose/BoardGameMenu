import { publicTool } from '../shared/tabletop.js'
import { installPlayers } from './players.js'
import express from 'express'
import { installFamily } from './family.js'
import { localDay, validDay } from '../shared/records.js'
import { DatabaseSync } from 'node:sqlite'
import { randomBytes, randomInt, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { networkInterfaces } from 'node:os'
import { resolve } from 'node:path'
import sharp from 'sharp'
import { examples, search, count, localCover, imageURL, gameData } from '../../catalog/index.js'
import { checkRules, validProjection } from '../shared/scoring.js'
import { types, clean, inShelfOrder, halfStars } from '../shared/library.js'

const app = express()
const port = Number(process.env.PORT || 3721)
const folder = resolve(process.env.DATA_DIR || 'data')
const media = folder + '/media'
mkdirSync(media, { recursive: true, mode: 0o700 })
const db = new DatabaseSync(folder + '/shelf.sqlite')
db.exec(`PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY,value TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS games (id TEXT PRIMARY KEY,body TEXT NOT NULL)`)
const get = (k) => db.prepare('SELECT value FROM settings WHERE key=?').get(k)?.value
const set = (k, v) => db.prepare('INSERT OR REPLACE INTO settings VALUES (?,?)').run(k, v)
const all = () =>
  inShelfOrder(
    db
      .prepare('SELECT body FROM games ORDER BY rowid DESC')
      .all()
      .map((r) => JSON.parse(r.body)),
    JSON.parse(get('shelfOrder') || '[]'),
  )
const find = (id) => JSON.parse(db.prepare('SELECT body FROM games WHERE id=?').get(id)?.body || 'null')
const fail = (message, status = 400) => {
  throw Object.assign(new Error(message), { status })
}
const token = () => randomBytes(32).toString('hex')
const sessions = new Map(),
  attempts = new Map(),
  rooms = new Map()
const sid = (req) => req.headers.cookie?.match(/(?:^|; *)shelf=([0-9a-f]{64})(?:;|$)/)?.[1]
const isAdmin = (req) => sessions.get(sid(req)) > Date.now()
const requireAdmin = (req, res, next) => (isAdmin(req) ? next() : fail('请先登录管理员账号', 401))
const local = (req) =>
  ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) &&
  ['localhost', '127.0.0.1', '[::1]'].includes(req.hostname)
function addresses() {
  const ips = Object.values(networkInterfaces())
    .flat()
    .filter(
      (i) =>
        i.family === 'IPv4' &&
        !i.internal &&
        /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address),
    )
  return ips.map((i) => 'http://' + i.address + ':' + port)
}
function throttle(req, key, limit) {
  const id = req.ip + key
  let t = attempts.get(id)
  if (!t || t.until < Date.now()) attempts.set(id, (t = { until: Date.now() + 60000, n: 0 }))
  if (++t.n > limit) fail('尝试次数过多，请稍等一分钟再试', 429)
}
setInterval(() => {
  const now = Date.now()
  for (const [k, t] of attempts) if (t.until < now) attempts.delete(k)
  for (const [k, t] of sessions) if (t < now) sessions.delete(k)
  for (const [k, t] of rooms) if (t.seen < now - 120000) rooms.delete(k)
}, 60000).unref()

app.disable('x-powered-by')
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy':
      "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'self'",
  })
  if (req.path.startsWith('/api/')) {
    res.set('Cache-Control', 'no-store')
    if (!['GET', 'HEAD'].includes(req.method)) {
      if (
        !req.is('application/json') ||
        (req.get('Origin') && req.get('Origin') !== 'http://' + req.get('host'))
      )
        return fail('请求来源或格式错误', 403)
    }
  }
  next()
})
// Reject unauthorized writes before parsing potentially large images or backups.
app.use('/api/restore', requireAdmin, express.json({ limit: '100mb' }))
app.use(['/api/games', '/api/players'], requireAdmin, express.json({ limit: '12mb' }))
app.use('/api', express.json({ limit: '512kb' }))
const profiles = installPlayers(app, { db, all, fail, str, requireAdmin })
app.get('/api/health', (req, res) => res.json({ app: 'boardgamemenu' }))
app.get('/api/library', (req, res) => {
  const demo = get('official') !== '1'
  res.json({
    games: demo ? examples : all(),
    players: profiles.list(),
    demo,
    admin: isAdmin(req),
    setup: !get('pass'),
    local: local(req),
    addresses: addresses(),
    count,
  })
})
app.post('/api/login', (req, res) => {
  throttle(req, 'login', 10)
  const stored = get('pass'),
    p = req.body.password
  if (typeof p !== 'string' || p.length < 8 || p.length > 128 || !p.trim()) fail('密码需要 8–128 个字符')
  if (!stored) {
    if (!local(req) || req.body.setup !== true)
      fail('请在运行服务的电脑上通过 localhost 设置初始密码', 403)
    const salt = token()
    set('pass', salt + ':' + scryptSync(p, salt, 64).toString('hex'))
  } else {
    if (req.body.setup) fail('密码已设置，请刷新后登录')
    const [salt, hash] = stored.split(':')
    if (!timingSafeEqual(scryptSync(p, salt, 64), Buffer.from(hash, 'hex'))) fail('密码不正确', 401)
  }
  sessions.delete(sid(req))
  const key = token()
  sessions.set(key, Date.now() + 86400000)
  res.cookie('shelf', key, { httpOnly: true, sameSite: 'strict', maxAge: 86400000 }).json({ ok: true })
})
app.post('/api/logout', (req, res) => {
  sessions.delete(sid(req))
  res.clearCookie('shelf').json({ ok: true })
})
app.post('/api/password', requireAdmin, (req, res) => {
  const p = req.body.password
  if (typeof p !== 'string' || p.length < 8 || p.length > 128 || !p.trim()) fail('密码需要 8–128 个字符')
  const salt = token()
  set('pass', salt + ':' + scryptSync(p, salt, 64).toString('hex'))
  sessions.clear()
  res.clearCookie('shelf').json({ ok: true })
})
app.get('/api/search', requireAdmin, (req, res) =>
  res.json(search(String(req.query.q || '').slice(0, 150))),
)
const pending = new Map()
async function compress(buffer) {
  try {
    return await sharp(buffer, { limitInputPixels: 40000000 })
      .rotate()
      .resize(800, 800, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 86 })
      .toBuffer()
  } catch {
    fail('无法读取封面，请选择 JPG、PNG 或 WebP 图片')
  }
}
async function download(id) {
  const file = 'bgg-' + id + '.webp'
  if (existsSync(media + '/' + file)) return '/media/' + file
  if (!imageURL(id)) return ''
  if (!pending.has(id))
    pending.set(
      id,
      (async () => {
        const response = await fetch(imageURL(id), {
          redirect: 'error',
          signal: AbortSignal.timeout(10000),
        })
        if (!response.ok || Number(response.headers.get('content-length')) > 16000000) return ''
        const image = await compress(Buffer.from(await response.arrayBuffer()))
        writeFileSync(media + '/' + file, image)
        return '/media/' + file
      })()
        .catch(() => '')
        .finally(() => pending.delete(id)),
    )
  return pending.get(id)
}
app.get('/api/cover/:id', requireAdmin, async (req, res) => {
  const path = await download(Number(req.params.id))
  if (!path) fail('封面暂时不可用', 404)
  res.redirect(path)
})
function str(v, length, required = false) {
  if (typeof v !== 'string' || v.trim().length > length || (required && !v.trim()))
    fail('请检查文本内容与长度')
  return v.trim()
}
function num(v, min, max) {
  if (!Number.isInteger(v) || v < min || v > max) fail('请检查人数、时长或评分是否在范围内')
  return v
}
async function validate(b, id, { restore = false } = {}) {
  if (!b || !types.includes(b.type) || !Array.isArray(b.ratings) || b.ratings.length > 100)
    fail('游戏类型或评分列表无效')
  const g = {
    id,
    name: str(b.name, 250, true),
    en: str(b.en || '', 300),
    alias: str(b.alias || '', 500),
    min: num(b.min, 1, 999),
    max: num(b.max, 1, 999),
    minutes: num(b.minutes, 1, 10080),
    notes: str(b.notes || '', 3000),
    sponsor: str(b.sponsor ?? '', 24),
    type: b.type,
    ratings: b.ratings.map((r) => {
      if (
        typeof r?.like !== 'number' ||
        !(r.like >= 0.5 && r.like <= 5) ||
        (!restore && !Number.isInteger(r.like * 2))
      )
        fail('喜爱度应为 0.5 到 5 星，每半星一档')
      return {
        name: str(r.name, 24, true),
        ...(r.playerId === undefined
          ? {}
          : { playerId: r.playerId === null ? null : str(r.playerId, 36, true) }),
        like: halfStars(r.like),
        // Retain replay values from older ratings and backups without inventing new ones.
        ...(r.replay === undefined ? {} : { replay: num(r.replay, 0, 100) }),
      }
    }),
  }
  if (new Set(g.ratings.map((r) => r.name)).size !== g.ratings.length) fail('评分人姓名重复')
  if (g.min > g.max) fail('最少人数不能大于最多人数')
  if (b.scoring != null) {
    const error = checkRules(b.scoring)
    if (error) fail(error)
    const { count, win, end, limit, step, initial } = b.scoring
    g.scoring = { count, win, end, limit, step, initial }
  }
  const ref = gameData(b.bgg)
  if (ref) Object.assign(g, { bgg: ref.bgg, year: ref.year, low: ref.low, high: ref.high })
  g.cover = ''
  if (b.cover) {
    if (typeof b.cover !== 'string') fail('无效封面')
    if (b.cover.startsWith('data:image/')) {
      if (!/^data:image\/(png|jpeg|webp);base64,/.test(b.cover) || b.cover.length > 12000000)
        fail('请使用 8 MB 以内的 JPG、PNG 或 WebP')
      const file = '/' + randomUUID() + '.webp'
      writeFileSync(media + file, await compress(Buffer.from(b.cover.split(',')[1], 'base64')))
      g.cover = '/media' + file
    } else if (b.cover === localCover(g.bgg)) g.cover = b.cover
    else if (b.cover === '/api/cover/' + g.bgg && ref) g.cover = await download(g.bgg)
    else if (/^\/media\/[a-z0-9-]+\.webp$/.test(b.cover) && existsSync(folder + b.cover))
      g.cover = b.cover
    else fail('无效的封面路径')
  }
  return g
}
function distinct(g, list) {
  if (
    list.some(
      (other) =>
        other.id !== g.id && ((g.bgg && other.bgg === g.bgg) || clean(other.name) === clean(g.name)),
    )
  )
    fail('这款桌游已在柜中，请直接编辑已有条目', 409)
}
app.post('/api/games', async (req, res) => {
  const g = await validate(req.body, randomUUID())
  g.addedOn = g.savedOn = localDay()
  distinct(g, all())
  db.exec('BEGIN')
  try {
    profiles.link(g)
    db.prepare('INSERT INTO games VALUES(?,?)').run(g.id, JSON.stringify(g))
    set('official', '1')
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
  res.status(201).json(g)
})
app.put('/api/games/order', (req, res) => {
  const { before, after } = req.body || {}
  const ids = all().map((g) => g.id)
  if (!Array.isArray(before) || !Array.isArray(after)) fail('排序格式错误')
  if (ids.length !== before.length || ids.some((id, i) => before[i] !== id))
    fail('桌游库顺序已改变，请重新拖动', 409)
  const next = new Set(after)
  if (after.length !== ids.length || ids.some((id) => !next.has(id))) fail('桌游编号不完整或重复')
  set('shelfOrder', JSON.stringify(after))
  res.json({ ok: true })
})
// Change the loan independently of the game editor, which may have been open for a while.
function changeLoan(req, res) {
  const game = find(req.params.id)
  if (!game) fail('未找到游戏', 404)
  if (req.method === 'POST') {
    if (game.loan) fail('这款桌游已借出，请先登记归还。', 409)
    const playerId = str(req.body?.playerId, 36, true)
    if (!db.prepare('SELECT 1 FROM players WHERE id=?').get(playerId)) fail('请重新选择借用人。', 404)
    game.loan = { id: randomUUID(), playerId, borrowedOn: localDay() }
  } else {
    if (!game.loan || game.loan.id !== req.body?.loanId) fail('借出记录已变化，请刷新后重试。', 409)
    delete game.loan
  }
  game.savedOn = localDay()
  db.prepare('UPDATE games SET body=? WHERE id=?').run(JSON.stringify(game), game.id)
  res.json(game)
}
app.post('/api/games/:id/loan', changeLoan)
app.delete('/api/games/:id/loan', changeLoan)
app.put('/api/games/:id', async (req, res) => {
  const g = await validate(req.body, req.params.id)
  const previous = find(g.id)
  if (!previous) fail('游戏已被删除', 404)
  if (previous.addedOn) g.addedOn = previous.addedOn
  if (previous.loan) g.loan = previous.loan
  g.savedOn = localDay()
  distinct(g, all())
  db.exec('BEGIN')
  try {
    profiles.link(g)
    db.prepare('UPDATE games SET body=? WHERE id=?').run(JSON.stringify(g), g.id)
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
  res.json(g)
})
app.delete('/api/games/:id', (req, res) => {
  if (find(req.params.id)?.loan) fail('这款桌游尚未归还，暂时不能删除。', 409)
  if (!db.prepare('DELETE FROM games WHERE id=?').run(req.params.id).changes) fail('未找到游戏', 404)
  res.json({ ok: true })
})
app.post('/api/demo', requireAdmin, (req, res) => {
  if (all().length) fail('藏库已有游戏')
  set('official', req.body.show ? '0' : '1')
  res.json({ ok: true })
})
app.get('/api/backup', requireAdmin, (req, res) => {
  const games = all().map((g) => {
    if (g.cover.startsWith('/media/'))
      g.cover = 'data:image/webp;base64,' + readFileSync(folder + g.cover).toString('base64')
    return g
  })
  res
    .attachment('shelf-' + localDay() + '.json')
    .json({ version: 2, games, players: profiles.backup(), demo: get('official') !== '1' })
})
app.post('/api/restore', async (req, res) => {
  const { games, version } = req.body
  if (
    ![1, 2].includes(version) ||
    !Array.isArray(games) ||
    (!games.length && !(version === 2 && req.body.players?.length)) ||
    games.length > 2000
  )
    fail('备份格式错误或没有游戏')
  const players = version === 2 ? await profiles.prepareRestore(req.body.players) : null
  const restored = []
  for (const row of games) {
    const g = await validate(row, /^[a-f0-9-]{36}$/.test(row?.id) ? row.id : randomUUID(), {
      restore: true,
    })
    if (restored.some((r) => r.id === g.id)) fail('重复游戏编号')
    for (const k of ['addedOn', 'savedOn']) if (validDay(row[k])) g[k] = row[k]
    if (row.loan != null) {
      const { playerId, borrowedOn } = row.loan
      if (!players?.some((p) => p.id === playerId) || !validDay(borrowedOn))
        fail('《' + g.name + '》的借用人或借出日期无效。')
      g.loan = { id: randomUUID(), playerId, borrowedOn }
    }
    distinct(g, restored)
    restored.push(g)
  }
  db.exec('BEGIN')
  try {
    if (players) profiles.replace(players)
    db.exec('DELETE FROM games')
    set('shelfOrder', '[]')
    const insert = db.prepare('INSERT INTO games VALUES(?,?)')
    for (const g of restored.reverse()) {
      profiles.link(g)
      insert.run(g.id, JSON.stringify(g))
    }
    set('official', !games.length && req.body.demo === true ? '0' : '1')
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
  res.json({ ok: true })
})
installFamily(app, { db, fail, token, isAdmin, requireAdmin, throttle })
// Only a projection of the public menu is paired. Admin sessions stay on the sender.
app.post('/api/tv', (req, res) => {
  throttle(req, 'new', 25)
  if (rooms.size >= 150) fail('在线电视太多，请稍后再试', 429)
  let code
  do {
    code = String(randomInt(100000, 1000000))
  } while (rooms.has(code))
  const viewer = token()
  rooms.set(code, { viewer, seen: Date.now(), rev: 0 })
  res.json({ code, viewer })
})
app.post('/api/tv/:code/:action', (req, res) => {
  const { code, action } = req.params
  const r = rooms.get(code),
    { key } = req.body
  if (action === 'pair') throttle(req, 'pair', 15)
  if (!r || r.seen < Date.now() - 120000) fail('配对码无效或电视已离线', 404)
  if (action === 'pair') {
    if (r.control && r.active > Date.now() - 45000) fail('电视已有遥控器，请先断开连接', 409)
    r.control = token()
    r.active = Date.now()
    r.state = null
    r.rev = 0
    return res.json({ control: r.control })
  }
  if (action === 'read' && key === r.viewer) {
    r.seen = Date.now()
    if (r.active < Date.now() - 45000) {
      r.control = null
      r.state = null
    }
    return res.json({ state: r.state, connected: !!r.control, serverTime: Date.now() })
  }
  if (action === 'exit' && key === r.viewer) {
    rooms.delete(code)
    return res.json({ ok: true })
  }
  if (!r.control || key !== r.control) fail('电视已断开', 403)
  if (action === 'disconnect') {
    r.control = null
    r.state = null
    return res.json({ ok: true })
  }
  if (action === 'send') {
    r.active = Date.now()
    const { ids, detail, page, rev } = req.body
    if (Number.isSafeInteger(rev) && rev > r.rev) {
      if (
        !Array.isArray(ids) ||
        ids.length > 5000 ||
        ids.some((id) => typeof id !== 'string' || id.length > 50) ||
        !Number.isInteger(page) ||
        page < 0 ||
        page > Math.ceil(ids.length / 8)
      )
        fail('无法同步菜单')
      if (req.body.score != null && !validProjection(req.body.score)) fail('计分板数据无效')
      const tool = publicTool(req.body.tool, req.body.sentAt)
      if (tool === false) fail('桌面工具数据无效')
      r.rev = rev
      r.state = { ids, detail: ids.includes(detail) ? detail : null, page }
      if (tool) r.state.tool = tool
      if (req.body.score) {
        const { title, names, values, last, rules, round, finished } = req.body.score
        const { count, win, end, limit, step, initial } = rules
        r.state.score = {
          title,
          names,
          values,
          last,
          round,
          finished,
          rules: { count, win, end, limit, step, initial },
        }
        if (req.body.score.playerIds) r.state.score.playerIds = req.body.score.playerIds
        // Rebase the controller deadline so the TV can use its own wall clock.
        if (req.body.score.timer) {
          const { player, duration, left, deadline } = req.body.score.timer
          const sent = Number.isSafeInteger(req.body.sentAt) ? req.body.sentAt : Date.now()
          r.state.score.timer = {
            player,
            duration,
            left,
            deadline: deadline
              ? Date.now() + Math.min(duration * 1000, Math.max(0, deadline - sent))
              : 0,
          }
        }
      }
    }
    return res.json({ ok: true })
  }

  fail('未知操作', 404)
})
app.use('/api', (req, res) => res.status(404).json({ error: '未找到接口' }))
app.use('/media', express.static(media, { maxAge: '30d', immutable: true }))
app.get('/score-offline.html', (req, res) =>
  res.download(resolve('dist/score-offline.html'), '桌游计分板.html'),
)
app.use(express.static('dist'))
app.get(['/tv', '/score'], (req, res) => res.sendFile(resolve('dist/index.html')))
app.use((err, req, res, next) => {
  const code = err.status || 500
  if (code >= 500) console.error(err)
  res.status(code).json({
    error:
      code === 413
        ? '文件太大，请缩小图片或备份后重试'
        : code >= 500
          ? '保存失败，请检查服务日志'
          : err.message,
  })
})
app.listen(port, process.env.HOST || '0.0.0.0', () => {
  console.log('半日闲已开启。本机 http://localhost:' + port)
  for (const url of addresses()) console.log('局域网 ' + url + '   电视 ' + url + '/tv')
  if (!get('pass')) console.log('首次使用，请在本机打开 localhost，点击右上角管理员，设置家庭密码。')
})
