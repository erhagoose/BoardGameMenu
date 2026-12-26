export const types = ['策略', '家庭', '聚会', '卡牌', '推理', '合作', '抽象', '冒险', '其他']
export const halfStars = (value) => Math.round(value * 2) / 2
function average({ ratings }) {
  return ratings.length ? ratings.reduce((sum, r) => sum + r.like, 0) / ratings.length : null
}
export function stats(game) {
  return { like: average(game)?.toFixed(1) ?? null }
}
export function players(game) {
  return game.min === game.max ? game.min + ' 人' : game.min + '–' + game.max + ' 人'
}
export const clean = (s) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\s\p{P}\p{M}]/gu, '')
export const timeRanges = ['30 分钟以内', '31–60 分钟', '61–90 分钟', '90 分钟以上']
export function selectGames(all, filters, favorites, profiles = []) {
  const { q, n, genres, limits, sponsors = [], order, onlyFav } = filters
  const query = clean(q)
  const borrowers = new Set(
    query ? profiles.filter((p) => clean(p.name).includes(query)).map((p) => p.id) : [],
  )
  let result = all.filter(
    (g) =>
      (filters.availability !== 'in' || !g.loan) &&
      (filters.availability !== 'out' || !!g.loan) &&
      (!onlyFav || favorites.includes(g.id)) &&
      (!query ||
        clean([g.name, g.en, g.alias].join(' ')).includes(query) ||
        clean(g.sponsor || '').includes(query) ||
        borrowers.has(g.loan?.playerId)) &&
      (!n || (g.min <= n && g.max >= n)) &&
      (!sponsors.length || sponsors.includes(g.sponsorId || g.sponsor || '')) &&
      (!genres.length || genres.includes(g.type)) &&
      (!limits.length || limits.includes(Math.min(3, Math.floor((g.minutes - 1) / 30)))),
  )
  if (order === 'like') result.sort((a, b) => (average(b) ?? -1) - (average(a) ?? -1))
  if (order === 'time') result.sort((a, b) => a.minutes - b.minutes)
  if (order === 'name') result.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
  return result
}

// Keep new arrivals at the front and ignore entries removed since the last sort.
export function inShelfOrder(games, ids) {
  if (!Array.isArray(ids) || !ids.length) return games
  const positions = new Map(ids.map((id, i) => [id, i]))
  return [...games].sort((a, b) => (positions.get(a.id) ?? -1) - (positions.get(b.id) ?? -1))
}

// Filtered-out games keep their slots in the full shelf.
export function moveVisible(games, visible, from, to) {
  const moved = [...visible]
  moved.splice(to, 0, ...moved.splice(from, 1))
  const slots = new Set(visible.map((g) => g.id))
  let index = 0
  return games.map((game) => (slots.has(game.id) ? moved[index++].id : game.id))
}
