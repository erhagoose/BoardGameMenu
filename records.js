import { checkRules, validScore, validPlayerIds } from './scoring.js'
// Store the day as observed by the scoring device, independent of later time zone changes.
export function localDay(time = Date.now()) {
  const date = new Date(time)
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}
export function validDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(value + 'T00:00:00Z')
  return !isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}
export function newMatchId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
}
export function saveRound(board, row, index, time = Date.now()) {
  const rounds = board.rounds.slice()
  const roundDates = board.roundDates?.slice() || board.rounds.map(() => null)
  rounds[index] = row
  if (index === board.rounds.length) roundDates.push(localDay(time))
  return { ...board, rounds, roundDates, savedOn: localDay(time) }
}
export function removeRound(board, index) {
  return {
    ...board,
    rounds: board.rounds.filter((_, i) => i !== index),
    roundDates: board.roundDates?.filter((_, i) => i !== index),
    savedOn: localDay(),
  }
}
export function finishMatch(board, time = Date.now()) {
  return {
    ...board,
    finished: true,
    id: board.id || newMatchId(),
    finishedAt: time,
    playedOn: localDay(time),
    savedOn: localDay(time),
  }
}
export function normalizedRecord(board, gameId) {
  // v1.1 only kept the starting instant. Do not pretend to know the original finish date.
  return {
    ...board,
    gameId: board.gameId ?? gameId,
    id: board.id || 'legacy-' + board.started + '-' + (gameId || 'general'),
    playedOn: board.playedOn || localDay(board.started),
  }
}

export function validateMatch(b, fail) {
  const bad = () => fail('对局日期、玩家或分数无效')
  if (
    !b ||
    typeof b.id !== 'string' ||
    !/^[\w-]{8,100}$/.test(b.id) ||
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
    !validPlayerIds(b.playerIds, count) ||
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
    ...(b.playerIds ? { playerIds: b.playerIds } : {}),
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

// Imported copies are local. Never restore device permissions or overwrite an existing match.
export function importMatches(data, knownIds) {
  if (!validDay(data?.exportedOn) || !Array.isArray(data.matches) || !data.matches.length)
    throw Error('请选择由战绩页导出的 JSON 文件。')
  const seen = new Set(knownIds)
  const result = []
  for (const row of data.matches) {
    const clean = validateMatch(row, (reason) => {
      throw Error(reason)
    })
    if (seen.has(clean.id)) continue
    seen.add(clean.id)
    if (validDay(row.savedOn)) clean.savedOn = row.savedOn
    result.push(clean)
  }
  return result
}
