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
