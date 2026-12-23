// Scores are changes per round. Ranking and the threshold for ending a game are independent.
export const templates = [
  {
    id: 13,
    title: '卡坦岛',
    names: ['卡坦岛', '卡坦島', 'Catan', '卡坦'],
    limit: 10,
    initial: 2,
    tip: '每人从 2 分开始。只填本回合的变化，在自己的回合达到 10 分时确认胜利。',
  },
  {
    id: 420087,
    title: '七连翻',
    names: ['七连翻', '7连翻', '七連翻', '翻转七', '翻七', '翻翻七', 'Flip 7'],
    limit: 200,
    tip: '填入每人本轮得分，爆牌记 0 分。七连翻的 15 分奖励请计入本轮得分。',
  },
  { id: 2223, title: 'UNO', names: ['UNO', '优诺', '乌诺'], limit: 500 },
  { id: 204135, title: 'Skyjo', names: ['Skyjo'], limit: 100, win: 'low' },
  {
    id: 163930,
    title: '出包魔法师',
    names: ['出包魔法师', 'Abracada...What?'],
    limit: 8,
    tip: '到达塔顶时确认胜负。若有多人到达，请按游戏规则核对末轮得分和生命标记。',
  },
]
export function templateFor(game) {
  if (!game) return
  if (game.bgg) return templates.find((t) => t.id === game.bgg)
  const normalize = (s) => s?.toLowerCase().replace(/\s/g, '')
  return templates.find((t) =>
    t.names.some((n) => [normalize(game.name), normalize(game.en)].includes(normalize(n))),
  )
}
export const maxPlayers = 100
export function defaults(game, party = 0) {
  if (game?.scoring) return { ...game.scoring }
  const t = templateFor(game)
  const count = Math.min(
    maxPlayers,
    Math.max(+game?.min || 1, Math.min(party || 4, +game?.max || maxPlayers)),
  )
  return {
    count,
    initial: t?.initial ?? 0,
    win: t?.win || 'high',
    end: t ? 'target' : 'manual',
    limit: t?.limit || 100,
    step: 1,
  }
}
export const validScore = (n) => Number.isInteger(n) && Math.abs(n) <= 999999
export function checkRules(r) {
  if (!Number.isInteger(r?.count) || r.count < 1 || r.count > maxPlayers) return '请填写 1–100 名玩家'
  if (!['high', 'low'].includes(r.win) || !['manual', 'target', 'rounds'].includes(r.end))
    return '请选择有效的计分方式'
  if (!validScore(r.initial) || !validScore(r.step) || r.step < 1)
    return '起始分须为整数，调整步长须为正整数'
  if (!validScore(r.limit) || r.limit < 1) return '请填写有效的目标分或轮数'
  if (r.end === 'target' && r.limit <= r.initial) return '目标分需要高于起始分'
  return ''
}
export function ruleText(r) {
  const end =
    r.end === 'manual' ? '手动结束' : r.end === 'rounds' ? r.limit + ' 轮' : '达 ' + r.limit + ' 分提醒'
  return (r.win === 'low' ? '低分胜' : '高分胜') + ' · ' + end
}
export function totals(board) {
  const result = board.names.map(() => board.rules.initial)
  for (const row of board.rounds)
    row.forEach((delta, i) => {
      result[i] += delta
    })
  return result
}
export function reached(r, rounds, values) {
  return r.end === 'target' ? values.some((n) => n >= r.limit) : r.end === 'rounds' && rounds >= r.limit
}
export function standings(names, values, win) {
  const rows = names.map((name, i) => ({ name, i, total: values[i] }))
  rows.sort((a, b) => (win === 'low' ? 1 : -1) * (a.total - b.total))
  rows.forEach((row, i) => {
    row.rank = i && row.total === rows[i - 1].total ? rows[i - 1].rank : i + 1
  })
  return rows
}
// Only fields already present in the public TV snapshot participate in the result.
export function finalStandings({ names, values, rules, last }) {
  const ordered = standings(names, values, rules.win)
  const rows = ordered.map((row) => ({
    ...row,
    last: last[row.i],
    gap: Math.abs(row.total - ordered[0].total),
  }))
  const winners = rows.filter((row) => row.rank === 1)
  return { rows, winners, lead: winners.length === 1 && rows.length > 1 ? rows[1].gap : null }
}

export function project(board) {
  const { title, names, rules, rounds, finished } = board
  return {
    title,
    names,
    rules,
    finished,
    ...(board.playerIds ? { playerIds: board.playerIds } : {}),
    round: rounds.length,
    values: totals(board),
    last: rounds.at(-1) || names.map(() => 0),
  }
}
function validTimer(t, count) {
  return (
    t == null ||
    (Number.isInteger(t.player) &&
      t.player >= 0 &&
      t.player < count &&
      Number.isInteger(t.duration) &&
      t.duration > 0 &&
      t.duration <= 3600 &&
      Number.isInteger(t.left) &&
      t.left >= 0 &&
      t.left <= t.duration * 1000 &&
      Number.isSafeInteger(t.deadline) &&
      t.deadline >= 0)
  )
}
export function validPlayerIds(ids, count) {
  if (ids === undefined) return true
  if (!Array.isArray(ids) || ids.length !== count) return false
  const known = ids.filter((id) => id !== null)
  return (
    known.every((id) => typeof id === 'string' && /^[a-f0-9-]{36}$/.test(id)) &&
    new Set(known).size === known.length
  )
}
export function validProjection(p) {
  return (
    p &&
    typeof p.title === 'string' &&
    p.title.length <= 250 &&
    !checkRules(p.rules) &&
    typeof p.finished === 'boolean' &&
    validTimer(p.timer, p.rules.count) &&
    validPlayerIds(p.playerIds, p.rules.count) &&
    Number.isSafeInteger(p.round) &&
    p.round >= 0 &&
    [p.names, p.values, p.last].every((a) => Array.isArray(a) && a.length === p.rules.count) &&
    p.names.every((s) => typeof s === 'string' && s.trim() && s.length <= 24) &&
    p.values.every(Number.isSafeInteger) &&
    p.last.every(validScore)
  )
}
