import { finishMatch, saveRound, localDay } from '../records.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { search, examples, gameData, count } from '../catalog/index.js'
import { defaults, project, standings, reached, checkRules } from '../scoring.js'
import { selectGames, stats } from '../shared.js'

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
test('isolated LAN service', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'shelf-test-'))
  const listener = createServer().listen(0, '127.0.0.1')
  await once(listener, 'listening')
  const port = listener.address().port
  listener.close()
  let server
  async function boot() {
    server = spawn(process.execPath, ['server.js'], {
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
    await api('games', {}, 401)
    await api('games/no', {}, 401, 'DELETE')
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
  const match = finishMatch(
    saveRound(
      {
        title: '年度聚会',
        gameId: id,
        names: ['A', 'B', 'C'],
        started: Date.now(),
        rules: scoring,
        rounds: [],
      },
      [4, 2, 5],
      0,
    ),
  )
  await t.test('save family history independently of the library', async () => {
    const saved = await api('records', { record: match })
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
    await api(prefix + 'send', { key: control, ids: [], page: 0, rev: 6, score: null })
    assert.equal((await api(prefix + 'read', { key: viewer })).state.score, undefined)
    await api('games', {}, 401)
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
