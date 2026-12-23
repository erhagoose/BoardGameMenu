import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Converter } from 'opencc-js'
import { clean, halfStars } from '../src/shared/library.js'
import { samples } from './demo.js'
const read = (file) => readFileSync(new URL(file, import.meta.url))
const names = new Map(
  read('names.txt')
    .toString()
    .trim()
    .split('\n')
    .map((line) => {
      const [id, ...rest] = line.split(' ')
      return [Number(id), rest]
    }),
)
const titles = JSON.parse(gunzipSync(read('games.json.gz')))
export const count = titles.length
const byId = new Map(titles.map((row) => [row[0], row]))
const demos = new Map(samples.map((r) => [r[0], r]))
const extraTypes = {
  366013: '家庭',
  31481: '家庭',
  39463: '策略',
  12: '策略',
  170042: '策略',
  15817: '策略',
  145344: '卡牌',
  32288: '卡牌',
  2393: '抽象',
  11929: '抽象',
  14538: '家庭',
  2065: '抽象',
  4031: '抽象',
  128882: '推理',
  925: '推理',
  35188: '卡牌',
  240980: '推理',
  2223: '卡牌',
  2944: '聚会',
  364073: '策略',
  98778: '合作',
  9220: '推理',
  811: '抽象',
  172225: '聚会',
  254640: '聚会',
  31260: '策略',
  169654: '聚会',
}
export function imageURL(id) {
  const path = byId.get(id)?.[8]
  return path && !path.startsWith('http') ? 'https://cf.geekdo-images.com/' + path : ''
}
export function localCover(id) {
  return demos.has(id) ? '/covers/' + id + '.webp' : ''
}
export function gameData(id) {
  if (!byId.has(id)) return null
  const [, en, year, min, max, low, high, cat] = byId.get(id)
  const [name, ...alias] = names.get(id) || [en]
  const [, type, , , , notes] = demos.get(id) || []
  return {
    bgg: id,
    name,
    en,
    alias: alias.join(' '),
    year,
    min,
    max,
    low,
    high,
    minutes: Math.round(((low || high) + (high || low)) / 2),
    type: type || extraTypes[id] || cat,
    notes: notes || '',
    cover: localCover(id) || (imageURL(id) ? '/api/cover/' + id : ''),
    ratings: [],
  }
}
export const examples = samples.map(([id, , minutes, like, replay]) => ({
  ...gameData(id),
  id: 'demo-' + id,
  minutes,
  ratings: [
    { name: '小林', like: halfStars(like - 0.1), replay: replay - 3 },
    { name: '阿禾', like: halfStars(like + 0.1), replay: replay + 3 },
  ],
}))
let indexed, convert
export function search(text) {
  const q = clean(text)
  if (!q) return []
  let query = q
  if (/[\u3400-\u9fff]/.test(q)) {
    convert ??= Converter({ from: 'tw', to: 'cn' })
    query = convert(q)
  }
  indexed ??= titles.map(([id, en]) => [id, [clean(en), ...(names.get(id) || []).map(clean)]])
  const buckets = [[], [], []]
  for (const [id, keys] of indexed) {
    const tier =
      id + '' === q || keys.includes(query)
        ? 0
        : keys.some((k) => k.startsWith(query))
          ? 1
          : keys.some((k) => k.includes(query))
            ? 2
            : -1
    if (tier !== -1 && buckets[tier].length < 24) buckets[tier].push(id)
  }
  return buckets.flat().slice(0, 24).map(gameData)
}
