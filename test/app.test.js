import { finishMatch, saveRound, localDay } from '../src/shared/records.js'
import test from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import sharp from 'sharp'
import { installPlayers } from '../src/server/players.js'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { search, examples, gameData, count } from '../catalog/index.js'
import {
  defaults,
  project,
  standings,
  finalStandings,
  reached,
  checkRules,
} from '../src/shared/scoring.js'
import { selectGames, stats, inShelfOrder, moveVisible } from '../src/shared/library.js'

test('catalog and Chinese aliases', () => {
  assert.ok(count > 140000)
  for (const [term, id] of [
    ['卡坦島', 13],
    ['SPLENDOR', 148228],
    ['阿瓦隆', 128882],
    ['三国杀', 35188],
    ['花砖物语', 230802],
    ['266192', 266192],
    ['七连翻', 420087],
    ['7连翻', 420087],
  ]) {
    const g = search(term)[0]
    assert.equal(g.bgg, id)
    assert.ok(g.min && g.max && g.minutes)
    assert.equal(g.ratings.length, 0)
  }
  assert.equal(gameData(13).minutes, 90)
  assert.equal(examples.length, 24)
  for (const g of examples) assert.ok(readFileSync('public' + g.cover).length > 1024)
})
test('joint filters, score averages and open ranges', () => {
  const f = { n: 4, genres: [], limits: [], q: '', order: 'default', onlyFav: false }
  assert.ok(selectGames(examples, f, []).every((g) => g.min <= 4 && g.max >= 4))
  assert.equal(selectGames(examples, { ...f, n: 10 }, []).length, 1)
  assert.equal(
    selectGames(examples, { ...f, genres: ['策略'], limits: [0], q: 'splen' }, [])[0].name,
    '璀璨宝石',
  )
  assert.deepEqual(
    selectGames(examples, { ...f, onlyFav: true }, [examples[0].id]),
    examples.slice(0, 1),
  )
  const sponsored = { ...examples[0], sponsor: '小夏' }
  assert.deepEqual(selectGames([sponsored, examples[1]], { ...f, q: '小夏' }, []), [sponsored])
  assert.deepEqual(stats({ ratings: [{ like: 5 }, { like: 3, replay: 95 }] }), { like: '4.0' })
  assert.deepEqual(stats(examples[0]), { like: '4.8' })
  assert.deepEqual(stats({ ratings: [] }), { like: null })
  assert.deepEqual(stats({ ratings: [{ like: 3, replay: 0 }] }), { like: '3.0' })
})
test('availability combines with player search, party size and favorites', () => {
  const f = { n: 4, genres: [], limits: [], q: '' }
  const a = { ...gameData(13), id: 'a' }
  const b = { ...gameData(148228), id: 'b', loan: { playerId: 'p' } }
  const games = [a, b]
  assert.deepEqual(selectGames(games, f, []), games)
  assert.deepEqual(selectGames(games, { ...f, availability: 'in' }, []), [a])
  assert.deepEqual(selectGames(games, { ...f, availability: 'out' }, []), [b])
  assert.deepEqual(selectGames(games, { ...f, q: '小青' }, [], [{ id: 'p', name: '小青' }]), [b])
  assert.deepEqual(selectGames(games, { ...f, availability: 'out', onlyFav: true }, ['a']), [])
})
test('rating order compares unrounded averages and ranks unrated games last', () => {
  const games = [[], [4], [...Array(10).fill(4), 4.5]].map((scores) => ({
    ratings: scores.map((like) => ({ like })),
  }))
  const f = { order: 'like', genres: [], limits: [], q: '' }
  assert.equal(stats(games[1]).like, stats(games[2]).like)
  assert.deepEqual(selectGames(games, f, []), [games[2], games[1], games[0]])
})
test('moving filtered games preserves hidden slots, while automatic orders use game data', () => {
  const games = [1, 4, 2, 3].map((like) => ({
    id: 'g' + like,
    ratings: [{ like }],
    minutes: like * 5,
    name: 'game' + like,
  }))
  const ids = moveVisible(games, [games[0], games[2], games[3]], 2, 0)
  assert.deepEqual(ids, ['g3', 'g4', 'g1', 'g2'])
  const moved = inShelfOrder(games, ids)
  assert.deepEqual(moveVisible(moved, moved, 0, 3), ['g4', 'g1', 'g2', 'g3'])
  assert.deepEqual(
    inShelfOrder([{ id: 'new' }, ...games.slice(1)], ids).map((g) => g.id),
    ['new', 'g3', 'g4', 'g2'],
  )
  const sorted = (order) =>
    selectGames(moved, { order, genres: [], limits: [], q: '' }, []).map((g) => g.id)
  assert.deepEqual(sorted('like'), ['g4', 'g3', 'g2', 'g1'])
  assert.deepEqual(sorted('time'), ['g1', 'g2', 'g3', 'g4'])
  assert.deepEqual(sorted('name'), ['g1', 'g2', 'g3', 'g4'])
  assert.deepEqual(sorted('default'), ids)
})
test('sponsor filters support multiple profiles, unassigned games and intersecting conditions', () => {
  const f = { q: '', n: 4, genres: [], limits: [], sponsors: ['b', 'a'] }
  const games = ['a', 'b', null, 'c'].map((sponsorId, i) => ({
    sponsorId,
    min: 2,
    max: i === 1 ? 3 : 5,
  }))
  assert.deepEqual(selectGames(games, f, []), [games[0]])
  assert.deepEqual(selectGames(games, { ...f, n: 0 }, []), games.slice(0, 2))
  assert.deepEqual(selectGames(games, { ...f, sponsors: [''] }, []), [games[2]])
})
test('v1.3 sponsor migration keeps scores and links matching names once across restarts', (t) => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  db.exec('CREATE TABLE games(id TEXT PRIMARY KEY,body TEXT)')
  const rows = ['阿青', '阿青', ''].map((sponsor, i) => ({
    id: String(i),
    sponsor,
    ratings: [{ name: '小白', like: 4 }],
  }))
  for (const row of rows) db.prepare('INSERT INTO games VALUES(?,?)').run(row.id, JSON.stringify(row))
  const all = () =>
    db
      .prepare('SELECT body FROM games ORDER BY id')
      .all()
      .map((r) => JSON.parse(r.body))
  const start = () => installPlayers({ get() {}, put() {}, post() {}, delete() {} }, { db, all })
  const [player] = start().list()
  assert.deepEqual(start().list(), [player])
  assert.equal(player.name, '阿青')
  assert.deepEqual(
    all(),
    rows.map((r) => (r.sponsor ? { ...r, sponsorId: player.id } : r)),
  )
})
test('legacy player and guest ratings round to half stars once without changing metadata', (t) => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  db.exec('CREATE TABLE games(id TEXT PRIMARY KEY,body TEXT)')
  const game = {
    id: 'test',
    savedOn: '2026-01-01',
    ratings: [
      { name: '甲', playerId: 'existing', like: 4.6, replay: 88 },
      { name: '乙', playerId: null, like: 4.75 },
      { name: '丙', like: 2.24 },
      { name: '丁', like: 2.25 },
    ],
  }
  db.prepare('INSERT INTO games VALUES(?,?)').run(game.id, JSON.stringify(game))
  const all = () => [JSON.parse(db.prepare('SELECT body FROM games').get().body)]
  const start = () => installPlayers({ get() {}, put() {}, post() {}, delete() {} }, { db, all })
  start()
  const expected = game.ratings.map((r, i) => ({ ...r, like: [4.5, 5, 2, 2.5][i] }))
  assert.deepEqual(all(), [{ ...game, ratings: expected }])
  start()
  assert.deepEqual(all(), [{ ...game, ratings: expected }])
  assert.ok(examples.every((g) => g.ratings.every((r) => Number.isInteger(r.like * 2))))
})
test('isolated LAN service', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'shelf-test-'))
  const listener = createServer().listen(0, '127.0.0.1')
  await once(listener, 'listening')
  const port = listener.address().port
  listener.close()
  let server
  async function boot() {
    // Background launchers can start the server outside the project directory.
    server = spawn(process.execPath, [join(import.meta.dirname, '..', 'server.js')], {
      cwd: directory,
      env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), DATA_DIR: directory },
      stdio: ['ignore', 'pipe', 'inherit'],
    })
    await once(server.stdout, 'data')
  }
  async function stop() {
    if (server?.exitCode === null && server.signalCode === null) {
      server.kill()
      await once(server, 'exit')
    }
  }
  t.after(async () => {
    await stop()
    rmSync(directory, { recursive: true, force: true })
  })
  await boot()
  const root = 'http://127.0.0.1:' + port
  let cookie = ''
  async function api(path, body, status = 200, method = body ? 'POST' : 'GET', headers = {}) {
    const res = await fetch(root + '/api/' + path, {
      method,
      headers: { Cookie: cookie, 'Content-Type': 'application/json', Origin: root, ...headers },
      body: body && JSON.stringify(body),
    })
    const value = await res.json()
    assert.equal(res.status, status, path + ' ' + JSON.stringify(value).slice(0, 170))
    if (res.headers.has('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0]
    return value
  }
  const password = 'Only for automated tests'
  let id, backup
  const scoring = { ...defaults(), count: 3, win: 'low', end: 'rounds', limit: 5, initial: 2, step: 3 }
  await t.test('TV links and update checks serve the same 半日闲 build as the menu', async () => {
    const menu = await (await fetch(root + '/')).text()
    assert.match(menu, /<title>半日闲/)
    for (const path of ['/tv', '/tv?v=previous', '/tv?check=123', '/tv?build=next']) {
      const tv = await fetch(root + path)
      assert.equal(tv.status, 200)
      assert.equal(await tv.text(), menu)
    }
  })
  await t.test('direct score page and self-contained download', async () => {
    const page = await fetch(root + '/score')
    assert.equal(page.status, 200)
    assert.match(await page.text(), /id="root"/)
    const offline = await fetch(root + '/score-offline.html')
    assert.equal(offline.status, 200)
    assert.match(offline.headers.get('content-disposition'), /attachment/)
    const html = await offline.text()
    assert.ok(html.includes('开始计分'))
    assert.doesNotMatch(html, /<script[^>]+ src=/)
  })
  await t.test('read-only visitors and setup', async () => {
    const lib = await api('library')
    assert.equal(lib.games.length, 24)
    assert.ok(lib.demo && lib.setup && !lib.admin)
    await api('players', { name: '访客' }, 401)
    await api('players/test', {}, 401, 'PUT')
    await api('players/test', {}, 401, 'DELETE')
    await api('games', {}, 401)
    await api('games/order', { before: [], after: [] }, 401, 'PUT')
    await api('games/no', {}, 401, 'DELETE')
    await api('games/no/loan', { playerId: 'p' }, 401)
    await api('games/no/loan', {}, 401, 'DELETE')
    await api('search?q=abc', null, 401)
    await api('backup', null, 401)
    await api('records', null, 403)
    await api('scorers', null, 401)
    await api('login', { password }, 403)
    await api('login', { password, setup: true }, 403, 'POST', { Origin: 'http://other.invalid' })
    await api('login', { password, setup: true })
    assert.ok((await api('library')).admin)
  })
  await t.test('validation, owned game, rating, image, backup', async () => {
    const [game] = await api('search?q=' + encodeURIComponent('卡坦岛'))
    await api('games', { ...game, max: 2 }, 400)
    await api('games', { ...game, ratings: [{ name: 'a', like: 5, replay: 120 }] }, 400)
    await api('games', { ...game, cover: 'http://example.invalid/' }, 400)
    await api('games', { ...game, scoring: { ...scoring, step: 0 } }, 400)
    await api('games', { ...game, sponsor: '长'.repeat(25) }, 400)
    await api('games', { ...game, sponsor: 123 }, 400)
    const saved = await api('games', game, 201)
    assert.equal(saved.sponsor, '')
    assert.equal(saved.addedOn, localDay())
    assert.equal(saved.savedOn, saved.addedOn)
    id = saved.id
    assert.equal(saved.ratings.length, 0)
    const lib = await api('library')
    assert.ok(!lib.demo && lib.games.length === 1)
    await api('games', game, 409)
    const edited = await api(
      'games/' + id,
      {
        ...game,
        minutes: 85,
        scoring,
        sponsor: '  小夏  ',
        ratings: [
          { name: '家人', like: 4, replay: 90 },
          { name: '小夏', like: 5 },
        ],
        cover: 'data:image/webp;base64,' + readFileSync('public/covers/13.webp').toString('base64'),
      },
      200,
      'PUT',
    )
    assert.equal(edited.sponsor, '小夏')
    assert.equal(edited.ratings[1].playerId, edited.sponsorId)
    assert.equal(edited.ratings[0].replay, 90)
    assert.ok(!Object.hasOwn(edited.ratings[1], 'replay'))
    assert.equal(edited.addedOn, saved.addedOn)
    assert.equal(edited.savedOn, localDay())
    assert.ok(edited.cover.startsWith('/media/'))
    assert.equal((await fetch(root + edited.cover)).status, 200)
    backup = await api('backup')
    assert.equal(backup.games[0].sponsor, '小夏')
    assert.ok(backup.games[0].cover.startsWith('data:image/webp;base64,'))
    await api('restore', { ...backup, games: [...backup.games, { max: -1 }] }, 400)
    assert.equal((await api('library')).games[0].minutes, 85)
  })
  await t.test(
    'loans survive edits, player changes and backup, and require the current loan to return',
    async () => {
      const path = 'games/' + id
      const lend = path + '/loan'
      const player = await api('players', { name: '借用人' }, 201)
      const borrower = { playerId: player.id }
      const before = (await api('library')).games[0]
      await api(lend, {}, 400)
      await api(lend, { playerId: 'missing' }, 404)
      const { loan } = await api(lend, borrower)
      assert.equal(loan.borrowedOn, localDay())
      assert.equal(loan.playerId, player.id)
      await api(lend, borrower, 409)
      await api(path, {}, 409, 'DELETE')
      await api('players/' + player.id, {}, 409, 'DELETE')
      await api('players/' + player.id, { name: '新昵称' }, 200, 'PUT')
      const edited = await api(path, before, 200, 'PUT')
      assert.deepEqual(edited.loan, loan)
      const saved = await api('backup')
      assert.deepEqual(saved.games[0].loan, loan)
      const invalid = structuredClone(saved)
      invalid.games[0].loan.borrowedOn = '2025-02-29'
      await api('restore', invalid, 400)
      await api('restore', { ...saved, players: backup.players }, 400)
      await api(lend, { loanId: loan.id }, 200, 'DELETE')
      assert.ok(!(await api(path, edited, 200, 'PUT')).loan)
      await api('restore', saved)
      const library = await api('library')
      const restored = library.games[0].loan
      assert.equal(restored.borrowedOn, loan.borrowedOn)
      assert.equal(library.players.find((p) => p.id === restored.playerId).name, '新昵称')
      await api(lend, { loanId: loan.id }, 409, 'DELETE')
      await api(lend, { loanId: restored.id }, 200, 'DELETE')
      await api('players/' + player.id, {}, 200, 'DELETE')
      assert.ok(!(await api('library')).games[0].loan)
    },
  )
  await t.test('rating endpoints enforce ten half-star steps and restore old decimals', async () => {
    const game = (await api('library')).games[0]
    const save = (ratings, status = 200) => api('games/' + id, { ...game, ratings }, status, 'PUT')
    for (const like of [0, 0.1, 1.2, 4.75, 5.5, null, '5']) await save([{ name: '甲', like }], 400)
    const steps = Array.from({ length: 10 }, (_, i) => ({ name: '玩家' + i, like: (i + 1) / 2 }))
    assert.deepEqual(
      (await save(steps)).ratings.map((r) => r.like),
      steps.map((r) => r.like),
    )
    const legacy = structuredClone(backup)
    legacy.games[0].ratings[0].like = 4.3
    legacy.games[0].ratings[1].like = 4.8
    await api('restore', legacy)
    const restored = (await api('library')).games[0]
    assert.deepEqual(
      restored.ratings.map((r) => r.like),
      [4.5, 5],
    )
    assert.equal(restored.ratings[0].replay, 90)
    await api('restore', backup)
  })
  await t.test('shared order rejects stale and invalid moves and survives backups', async () => {
    const other = await api('games', gameData(148228), 201)
    const before = [other.id, id],
      after = [id, other.id]
    const reorder = (before, after, status = 200) => api('games/order', { before, after }, status, 'PUT')
    const order = async () => (await api('library')).games.map((g) => g.id)
    await reorder(before, [id, id], 400)
    await reorder(before, [id, 'unknown'], 400)
    await reorder(before, [id], 400)
    assert.deepEqual(await order(), before)
    await reorder(before, after)
    await reorder(before, before, 409)
    assert.deepEqual(await order(), after)
    const saved = await api('backup')
    assert.deepEqual(
      saved.games.map((g) => g.id),
      after,
    )
    await reorder(after, before)
    await api('restore', saved)
    assert.deepEqual(await order(), after)
    const third = await api('games', gameData(266192), 201)
    assert.deepEqual(await order(), [third.id, ...after])
    await api('games/' + third.id, {}, 200, 'DELETE')
    await api('games/' + other.id, {}, 200, 'DELETE')
    assert.deepEqual(await order(), [id])
  })
  let profile
  await t.test(
    'players share an avatar with sponsors, support renames and survive backup and restore',
    async () => {
      const [sponsor] = (await api('library')).players
      const url = 'players/' + sponsor.id
      assert.equal(backup.games[0].sponsorId, sponsor.id)
      await api('players', { name: ' 小夏 ' }, 409)
      await api('players', { name: ' ' }, 400)
      await api('players', { name: '错误', avatar: 'data:image/png;base64,QQ==' }, 400)
      await api('players', { name: '错误', avatar: 'https://example.invalid/avatar' }, 400)
      const avatar = backup.games[0].cover
      profile = await api(url, { name: '小夏', avatar }, 200, 'PUT')
      const response = await fetch(root + profile.avatar)
      assert.equal(response.headers.get('content-type'), 'image/webp')
      const meta = await sharp(Buffer.from(await response.arrayBuffer())).metadata()
      assert.equal(meta.width, 192)
      assert.equal(meta.height, 192)
      const another = await api('players', { name: '小青' }, 201)
      await api(url, { name: '小青' }, 409, 'PUT')
      await api(url, {}, 409, 'DELETE')
      const renamed = await api(url, { name: '夏夏' }, 200, 'PUT')
      assert.equal(renamed.avatar, profile.avatar)
      const updated = (await api('library')).games[0]
      assert.equal(updated.sponsor, '夏夏')
      assert.deepEqual(updated.ratings[1], { name: '夏夏', playerId: sponsor.id, like: 5 })
      await api(url, { name: '小夏' }, 200, 'PUT')
      backup = await api('backup')
      assert.equal(backup.version, 2)
      assert.match(backup.players[0].avatar, /^data:image.webp/)
      await api('restore', { ...backup, players: [sponsor, sponsor] }, 400)
      assert.equal((await api('library')).players.length, 2)
      await api('players/' + another.id, {}, 200, 'DELETE')
      const cleared = await api(url, { name: '小夏', avatar: '' }, 200, 'PUT')
      assert.equal(cleared.avatar, '')
      assert.equal((await fetch(root + profile.avatar)).status, 404)
      await api('restore', backup)
      const restored = (await api('library')).players
      assert.equal(restored.length, 2)
      assert.equal(restored[0].id, profile.id)
      assert.equal((await fetch(root + restored[0].avatar)).status, 200)
      await api('restore', { version: 1, games: backup.games })
      assert.deepEqual((await api('library')).players, restored)
    },
  )
  await t.test(
    'profile-linked ratings reject duplicates and keep their scores after deletion',
    async () => {
      const game = (await api('library')).games[0]
      const path = 'games/' + game.id
      const reviewer = await api('players', { name: '阿星' }, 201)
      const linked = { playerId: reviewer.id, name: '阿星', like: 4.5 }
      const save = (ratings, status = 200) => api(path, { ...game, ratings }, status, 'PUT')
      await save([...game.ratings, linked, { ...linked, name: '另一个名字' }], 409)
      await save([{ ...linked, playerId: 'missing' }], 404)
      const rated = await save([...game.ratings, linked])
      assert.deepEqual(rated.ratings.at(-1), linked)
      await api('players/' + reviewer.id, { name: '家人' }, 409, 'PUT')
      assert.equal((await api('library')).games[0].ratings.at(-1).name, '阿星')
      await api('players/' + reviewer.id, { name: '星星' }, 200, 'PUT')
      assert.equal((await api('library')).games[0].ratings.at(-1).name, '星星')
      await api('players/' + reviewer.id, {}, 200, 'DELETE')
      const replacement = await api('players', { name: '星星' }, 201)
      const frozen = (await api('library')).games[0].ratings
      assert.deepEqual((await save(frozen)).ratings.at(-1), { name: '星星', like: 4.5, playerId: null })
      await api('players/' + replacement.id, {}, 200, 'DELETE')
      await save(game.ratings)
    },
  )
  const match = finishMatch(
    saveRound(
      {
        title: '年度聚会',
        gameId: id,
        names: ['A', 'B', 'C'],
        playerIds: [profile.id, null, null],
        started: Date.now(),
        rules: scoring,
        rounds: [],
      },
      [4, 2, 5],
      0,
    ),
  )
  await t.test('save family history independently of the library', async () => {
    await api('records', { record: { ...match, playerIds: [profile.id, profile.id, null] } }, 400)
    const saved = await api('records', { record: match })
    assert.deepEqual(saved.playerIds, match.playerIds)
    assert.equal(saved.author, '管理员')
    assert.deepEqual(saved.roundDates, match.roundDates)
    assert.equal(saved.playedOn, match.playedOn)
  })
  await t.test('restart, sign-in, delete, restore and sign-out', async () => {
    await stop()
    await boot()
    const current = await api('library')
    assert.equal(current.games[0].ratings[0].name, '家人')
    assert.ok(!current.admin)
    await api('login', { password: 'wrong password' }, 401)
    await api('login', { password })
    await api('games/' + id, {}, 200, 'DELETE')
    assert.equal((await api('library')).games.length, 0)
    backup.games[0].addedOn = '2024-02-29'
    await api('restore', backup)
    assert.equal((await api('library')).games[0].addedOn, '2024-02-29')
    assert.equal((await api('library')).games[0].id, id)
    const restored = (await api('library')).games[0]
    assert.deepEqual(restored.scoring, scoring)
    assert.equal(restored.sponsor, '小夏')
    assert.deepEqual(restored.ratings, backup.games[0].ratings)
    const cleared = await api('games/' + id, { ...restored, sponsor: '  ' }, 200, 'PUT')
    assert.equal(cleared.sponsor, '')
    assert.deepEqual(cleared.ratings, restored.ratings)
    const [persisted] = await api('records')
    assert.equal(persisted.id, match.id)
    assert.deepEqual(persisted.playerIds, match.playerIds)
    assert.deepEqual(persisted.values, [6, 4, 7])
    await api('logout', {})
    await api('records', null, 403)
    await api('games/' + id, {}, 401, 'DELETE')
  })
  await t.test('TV pairing is isolated and revocable', async () => {
    const { code, viewer } = await api('tv', {})
    const prefix = 'tv/' + code + '/'
    const { control } = await api(prefix + 'pair', {})
    await api(prefix + 'pair', {}, 409)
    await api(prefix + 'send', { key: viewer }, 403)
    await api(prefix + 'send', { key: control, ids: [id], detail: id, page: 0, rev: 2 })
    await api(prefix + 'send', { key: control, ids: [], page: 0, rev: 1 })
    const r = await api(prefix + 'read', { key: viewer })
    assert.equal(r.state.detail, id)
    const score = project({
      title: '局域网记分',
      playerIds: match.playerIds,
      names: ['甲', '乙', '丙'],
      rules: scoring,
      rounds: [[4, -1, 0]],
      finished: false,
    })
    await api(
      prefix + 'send',
      { key: control, ids: [], page: 0, rev: 3, score: { ...score, values: [42] } },
      400,
    )
    await api(prefix + 'send', {
      key: control,
      ids: [],
      page: 0,
      rev: 4,
      score: { ...score, draft: [1, 2, 3] },
    })
    assert.deepEqual((await api(prefix + 'read', { key: viewer })).state.score, score)
    const timer = { duration: 60, player: 1, left: 60000, deadline: 65000 }
    const castTimer = (timer) => ({
      key: control,
      ids: [],
      page: 0,
      rev: 5,
      sentAt: 15000,
      score: { ...score, timer },
    })
    await api(prefix + 'send', castTimer({ ...timer, player: 3 }), 400)
    await api(prefix + 'send', castTimer({ ...timer, extra: 'omit' }))
    const projected = await api(prefix + 'read', { key: viewer })
    assert.ok(Math.abs(projected.state.score.timer.deadline - projected.serverTime - 50000) < 1000)
    assert.equal(projected.state.score.timer.extra, undefined)
    const finished = { ...score, finished: true }
    await api(prefix + 'send', {
      key: control,
      ids: [],
      page: 0,
      rev: 6,
      score: { ...finished, draft: [100, 200, 300], note: 'private' },
    })
    const result = (await api(prefix + 'read', { key: viewer })).state.score
    assert.deepEqual(result, finished)
    assert.equal(finalStandings(result).winners[0].name, '乙')
    await api(prefix + 'send', { key: control, ids: [], page: 0, rev: 7, score: null })
    assert.equal((await api(prefix + 'read', { key: viewer })).state.score, undefined)
    const tool = {
      kind: 'dice',
      dice: [{ sides: 6, value: 5, held: false }],
      at: 5,
      bonus: 1,
      animate: true,
    }
    const showTool = (tool, rev, status = 200) =>
      api(prefix + 'send', { key: control, ids: [], page: 0, rev, tool }, status)
    await showTool({ ...tool, dice: [] }, 8, 400)
    await showTool({ ...tool, history: [1, 2] }, 8)
    assert.deepEqual((await api(prefix + 'read', { key: viewer })).state.tool, tool)
    await showTool(null, 9)
    assert.equal((await api(prefix + 'read', { key: viewer })).state.tool, undefined)
    await api('games', {}, 401)
    await api('games/order', { before: [], after: [] }, 401, 'PUT')
    await api(prefix + 'disconnect', { key: control })
    assert.equal((await api(prefix + 'read', { key: viewer })).connected, false)
    await api(prefix + 'exit', { key: viewer })
    await api(prefix + 'pair', {}, 404)
  })
})

test('Chinese lookup table only references available games', () => {
  const rows = readFileSync('catalog/names.txt', 'utf8').trim().split('\n')
  const ids = rows.map((row) => Number(row.split(' ')[0]))
  assert.equal(ids.length, new Set(ids).size)
  for (const id of ids) assert.ok(gameData(id), String(id))
})
test('game presets, filtered party size and manual game names', () => {
  const catan = defaults(gameData(13), 3)
  assert.deepEqual(catan, { initial: 2, win: 'high', limit: 10, count: 3, step: 1, end: 'target' })
  assert.equal(defaults(gameData(13), 8).count, 4)
  assert.equal(defaults(gameData(420087)).limit, 200)
  assert.equal(defaults({ name: '七连翻' }).limit, 200)
  assert.equal(defaults({ name: '未知游戏', min: 5, max: 10 }).count, 5)
  assert.equal(defaults({ bgg: 13, scoring: { ...catan, limit: 12 } }).limit, 12)
  assert.ok(checkRules({ ...catan, limit: 1 }))
  assert.ok(checkRules({ ...catan, count: 0 }))
  assert.ok(checkRules({ ...catan, step: 1.5 }))
})
test('negative scores, corrections, tied ranks, high and low scores, ending reminders', () => {
  const board = {
    title: '测试',
    names: ['小何', '小林', '阿杰'],
    rules: defaults(gameData(13), 3),
    rounds: [
      [1, 0, -1],
      [3, 4, 1],
    ],
    finished: false,
  }
  const result = project(board)
  assert.deepEqual(result.values, [6, 6, 2])
  assert.deepEqual(
    standings(board.names, result.values, 'high').map((r) => r.rank),
    [1, 1, 3],
  )
  assert.equal(standings(board.names, result.values, 'low')[0].name, '阿杰')
  assert.equal(reached(board.rules, 2, result.values), false)
  board.rounds[0] = [5, 0, -1]
  assert.equal(reached(board.rules, 2, project(board).values), true)
  board.rounds.pop()
  assert.deepEqual(project(board).values, [7, 2, 1])
  assert.equal(reached({ end: 'rounds', limit: 3 }, 3, []), true)
  assert.equal(reached({ end: 'manual' }, 10, [100]), false)
})

test('final TV standings preserve the correct last round and gap for each seat', () => {
  const snapshot = project({
    names: ['小林', '阿禾', '南风', '圆圆'],
    rules: defaults({ bgg: 13 }),
    rounds: [
      [1, 4, 2, 0],
      [0, -1, 4, 3],
    ],
    finished: true,
  })
  const result = finalStandings(snapshot)
  assert.deepEqual(
    result.rows.map(({ name, rank, last, total, gap }) => [name, rank, last, total, gap]),
    [
      ['南风', 1, 4, 8, 0],
      ['阿禾', 2, -1, 5, 3],
      ['圆圆', 2, 3, 5, 3],
      ['小林', 4, 0, 3, 5],
    ],
  )
  assert.equal(result.lead, 3)
  assert.equal(result.winners[0].i, 2)
  assert.deepEqual(snapshot.names, ['小林', '阿禾', '南风', '圆圆'])
})

test('low-score ties, all tied and solo results do not invent a second-place margin', () => {
  const scores = {
    names: ['甲', '乙', '丙'],
    rules: { win: 'low' },
    values: [0, -2, -2],
    last: [1, 2, 3],
  }
  const tied = finalStandings(scores)
  assert.deepEqual(
    tied.winners.map((r) => r.name),
    ['乙', '丙'],
  )
  assert.deepEqual(
    tied.rows.map((r) => [r.rank, r.gap]),
    [
      [1, 0],
      [1, 0],
      [3, 2],
    ],
  )
  assert.equal(tied.lead, null)
  assert.equal(finalStandings({ ...scores, values: [-5, -2, 7] }).lead, 3)
  assert.equal(finalStandings({ ...scores, values: [0, 0, 0] }).winners.length, 3)
  const solo = finalStandings({ ...scores, names: ['甲'], values: [-8], last: [-8] })
  assert.equal(solo.lead, null)
  assert.equal(solo.winners[0].total, -8)
})
