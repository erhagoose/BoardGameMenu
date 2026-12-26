import { randomUUID } from 'node:crypto'
import sharp from 'sharp'
import { halfStars } from '../shared/library.js'

export function installPlayers(app, { db, all, fail, str, requireAdmin }) {
  db.exec(
    'CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY,name TEXT NOT NULL UNIQUE, photo BLOB, revision TEXT UNIQUE)',
  )
  const byName = db.prepare('SELECT id FROM players WHERE name=?')
  const insert = db.prepare('INSERT INTO players(id,name,photo,revision) VALUES(?,?,?,?)')
  const saveGame = db.prepare('UPDATE games SET body=? WHERE id=?')
  const nameOf = (v) => str(v, 24, true)
  const get = (id) => {
    const player = db.prepare('SELECT id,name,revision FROM players WHERE id=?').get(id)
    if (!player) fail('玩家不存在，请刷新后重试', 404)
    return player
  }
  const summary = ({ id, name, revision }) => ({
    id,
    name,
    avatar: revision ? '/api/avatars/' + revision : '',
  })
  const list = () => db.prepare('SELECT id,name,revision FROM players ORDER BY rowid').all().map(summary)
  function linkSponsor(game) {
    if (!game.sponsor) {
      delete game.sponsorId
      return
    }
    const found = byName.get(game.sponsor)
    game.sponsorId = found?.id || randomUUID()
    if (!found) insert.run(game.sponsorId, game.sponsor, null, null)
  }
  function linkRatings(game) {
    for (const rating of game.ratings) {
      // A null ID is a detached rating. Never attribute it to a reused nickname.
      if (rating.playerId === null) continue
      if (rating.playerId) {
        const player = get(rating.playerId)
        rating.name = player.name
      } else {
        const profile = byName.get(rating.name)
        if (profile) rating.playerId = profile.id
      }
    }
    checkNames(game)
  }
  function checkNames(game) {
    if (new Set(game.ratings.map((r) => r.name)).size !== game.ratings.length)
      fail('《' + game.name + '》已有这个昵称的评分，请先修改评分人。', 409)
  }
  function link(game) {
    linkSponsor(game)
    linkRatings(game)
  }
  // Resolve legacy sponsors before matching any name-only reviews across games.
  db.exec('BEGIN')
  try {
    const games = all()
    const changed = new Set()
    for (const game of games) {
      if (!game.sponsor || game.sponsorId) continue
      linkSponsor(game)
      changed.add(game)
    }
    for (const game of games) {
      for (const rating of game.ratings) {
        // Normalize even reviews that already have a player ID. Preserve dates and legacy fields.
        const rounded = halfStars(rating.like)
        if (rounded !== rating.like) {
          rating.like = rounded
          changed.add(game)
        }
        if (rating.playerId !== undefined) continue
        const profile = byName.get(rating.name)
        if (!profile) continue
        rating.playerId = profile.id
        changed.add(game)
      }
    }
    for (const game of changed) saveGame.run(JSON.stringify(game), game.id)
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }

  function updateReferences(id, name) {
    for (const game of all()) {
      if (!name && game.loan?.playerId === id) fail('请先登记归还《' + game.name + '》。', 409)
      let changed = false
      if (game.sponsorId === id) {
        if (!name) fail('请先在对应桌游中更换或清空赞助人。', 409)
        game.sponsor = name
        changed = true
      }
      for (const rating of game.ratings) {
        if (rating.playerId !== id) continue
        if (name) rating.name = name
        else rating.playerId = null
        changed = true
      }
      if (changed) {
        checkNames(game)
        saveGame.run(JSON.stringify(game), game.id)
      }
    }
  }

  async function photo(value) {
    if (value === '' || value === null) return null
    if (typeof value !== 'string' || !/^data:image\/(jpeg|png|webp);base64,/.test(value))
      fail('头像须为 JPG、PNG 或 WebP 图片')
    const buffer = Buffer.from(value.split(',')[1], 'base64')
    if (buffer.length > 8 * 1024 * 1024) fail('头像不能超过 8 MB')
    try {
      const image = sharp(buffer, { limitInputPixels: 40000000 })
      if (!['jpeg', 'png', 'webp'].includes((await image.metadata()).format)) throw Error()
      return await image.rotate().resize(192, 192, { fit: 'cover' }).webp({ quality: 85 }).toBuffer()
    } catch {
      fail('无法读取头像，请换一张 JPG、PNG 或 WebP 图片')
    }
  }
  app.get('/api/avatars/:revision', (req, res) => {
    const row = db.prepare('SELECT photo FROM players WHERE revision=?').get(req.params.revision)
    if (!row) fail('头像已更新或移除', 404)
    res.set('Cache-Control', 'private, max-age=86400').type('image/webp').send(Buffer.from(row.photo))
  })
  async function save(req, res) {
    const { id } = req.params
    const name = nameOf(req.body.name)
    const changed = req.body.avatar !== undefined
    const picture = changed ? await photo(req.body.avatar) : null
    const old = id ? get(id) : null
    const found = byName.get(name)
    if (found && found.id !== id) fail('这个昵称已被使用，请换一个简称。', 409)
    const revision = picture ? randomUUID() : null
    if (!old) {
      const key = randomUUID()
      insert.run(key, name, picture, revision)
      return res.status(201).json(summary(get(key)))
    }
    db.exec('BEGIN')
    try {
      if (changed)
        db.prepare('UPDATE players SET name=?,photo=?,revision=? WHERE id=?').run(
          name,
          picture,
          revision,
          id,
        )
      else db.prepare('UPDATE players SET name=? WHERE id=?').run(name, id)
      if (old.name !== name) updateReferences(id, name)
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
    res.json(summary(get(id)))
  }
  app.post('/api/players', requireAdmin, save)
  app.put('/api/players/:id', requireAdmin, save)
  app.delete('/api/players/:id', requireAdmin, (req, res) => {
    const { id } = get(req.params.id)
    db.exec('BEGIN')
    try {
      updateReferences(id, null)
      db.prepare('DELETE FROM players WHERE id=?').run(id)
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
    res.json({ ok: true })
  })

  function backup() {
    return db
      .prepare('SELECT id,name,photo FROM players ORDER BY rowid')
      .all()
      .map(({ id, name, photo }) => ({
        id,
        name,
        avatar: photo ? 'data:image/webp;base64,' + Buffer.from(photo).toString('base64') : '',
      }))
  }
  async function prepareRestore(rows) {
    if (!Array.isArray(rows)) fail('缺少玩家名单')
    const ids = new Set(),
      names = new Set(),
      result = []
    for (const row of rows) {
      const name = nameOf(row?.name)
      if (
        typeof row.id !== 'string' ||
        !/^[a-f0-9-]{36}$/.test(row.id) ||
        ids.has(row.id) ||
        names.has(name)
      )
        fail('玩家编号或昵称无效、重复')
      ids.add(row.id)
      names.add(name)
      result.push({ id: row.id, name, picture: await photo(row.avatar) })
    }
    return result
  }
  function replace(rows) {
    db.exec('DELETE FROM players')
    for (const { id, name, picture } of rows)
      insert.run(id, name, picture, picture ? randomUUID() : null)
  }
  return { link, list, backup, prepareRestore, replace }
}
