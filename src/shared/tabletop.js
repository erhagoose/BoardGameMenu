// Shared by the live board, the offline file and the TV relay.
export const maxDice = 20
export const maxTime = 24 * 60 * 60 * 1000
const int = (v, min, max) => Number.isInteger(v) && v >= min && v <= max

export function compileDice({ groups, bonus }) {
  if (!groups.length || groups.length > 6) throw Error('可混掷 1 至 6 组骰子')
  const pool = []
  for (const { count, type, sides, text } of groups) {
    if (!int(count, 1, maxDice) || pool.length + count > maxDice) throw Error('每次最多掷 20 颗骰子')
    let faces = null
    if (type === 'text') {
      faces = text.split(/[,，、\n]/).map((s) => s.trim())
      if (!int(faces.length, 2, 100) || faces.some((s) => !s || s.length > 12))
        throw Error('请用逗号分隔 2 至 100 个骰面，每面 1 至 12 个字符')
    }
    const size = faces ? faces.length : Number(type === 'number' ? sides : type)
    if (!int(size, 2, 1000)) throw Error('请输入 2 至 1000 之间的整数面数')
    for (let i = 0; i < count; i++) pool.push({ size, faces })
  }
  if (bonus === '' || !int(Number(bonus), -999, 999)) throw Error('修正值须为 −999 至 999 的整数')
  return { pool, bonus: Number(bonus) }
}

// Rejection sampling gives each face equal probability, including non-powers of two.
function randomIndex(size) {
  const bytes = new Uint32Array(1)
  const limit = 2 ** 32 - (2 ** 32 % size)
  do {
    crypto.getRandomValues(bytes)
  } while (bytes[0] >= limit)
  return bytes[0] % size
}

export function rollDice(config, previous, held = [], pick = randomIndex) {
  const { pool, bonus } = compileDice(config)
  const dice = pool.map(({ size, faces }, i) => {
    if (held.includes(i) && previous?.dice[i]) return { ...previous.dice[i], held: true }
    const index = pick(size)
    return { sides: faces ? 0 : size, value: faces ? faces[index] : index + 1, held: false }
  })
  return { kind: 'dice', dice, bonus, at: Date.now() }
}

export function diceTotal(roll) {
  let sum = roll.bonus,
    numeric = false
  for (const { value } of roll.dice) {
    if (typeof value !== 'number' && !/^[+-]?\d{1,6}$/.test(value)) continue
    sum += Number(value)
    numeric = true
  }
  return numeric ? sum : null
}

export function clockValue(clock, now = Date.now()) {
  const elapsed = clock.elapsed + (clock.started ? Math.max(0, now - clock.started) : 0)
  return clock.mode === 'down' ? Math.max(0, clock.duration - elapsed) : Math.min(maxTime, elapsed)
}
export function clockDone(clock, now) {
  return clockValue(clock, now) === (clock.mode === 'down' ? 0 : maxTime)
}
export function pauseClock(clock, now) {
  const value = clockValue(clock, now)
  return { ...clock, started: 0, elapsed: clock.mode === 'down' ? clock.duration - value : value }
}
export function timeLabel(ms, roundUp = false) {
  const sec = roundUp ? Math.ceil(ms / 1000) : Math.floor(ms / 1000)
  const pad = (n) => String(n).padStart(2, '0')
  return (
    (sec >= 3600 ? pad(Math.floor(sec / 3600)) + ':' : '') +
    pad(Math.floor(sec / 60) % 60) +
    ':' +
    pad(sec % 60)
  )
}

// Only the displayed roll or clock goes to the TV. Never send drafts, lap lists or custom face lists.
export function publicTool(tool, sent, now = Date.now()) {
  if (tool == null) return null
  if (tool.kind === 'dice') {
    const { dice, bonus, at } = tool
    if (
      !Array.isArray(dice) ||
      !int(dice.length, 1, maxDice) ||
      !int(bonus, -999, 999) ||
      !Number.isSafeInteger(at)
    )
      return false
    const items = []
    for (const die of dice) {
      if (!die || typeof die.held !== 'boolean') return false
      const { sides, value, held } = die
      if (
        sides === 0
          ? typeof value !== 'string' || !value.trim() || value.length > 12
          : !int(sides, 2, 1000) || !int(value, 1, sides)
      )
        return false
      items.push({ sides, value, held })
    }
    return { kind: 'dice', dice: items, bonus, at, animate: tool.animate === true }
  }
  if (tool.kind === 'clock') {
    const { mode, duration, elapsed, started } = tool
    if (
      !['up', 'down'].includes(mode) ||
      !int(duration, 1000, maxTime) ||
      !int(elapsed, 0, mode === 'down' ? duration : maxTime) ||
      !int(started, 0, Number.MAX_SAFE_INTEGER)
    )
      return false
    return {
      kind: 'clock',
      mode,
      duration,
      elapsed,
      started: started
        ? now - Math.min(maxTime, Math.max(0, (Number.isSafeInteger(sent) ? sent : now) - started))
        : 0,
    }
  }
  return false
}
