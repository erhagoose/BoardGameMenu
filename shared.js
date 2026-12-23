export const types = ['策略', '家庭', '聚会', '卡牌', '推理', '合作', '抽象', '冒险', '其他']
export function stats(game) {
  const total = game.ratings.reduce((sum, r) => sum + r.like, 0)
  return { like: game.ratings.length ? (total / game.ratings.length).toFixed(1) : null }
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
export function selectGames(all, filters, favorites) {
  const { q, n, genres, limits, sponsors = [], order, onlyFav } = filters
  const query = clean(q)
  let result = all.filter(
    (g) =>
      (!onlyFav || favorites.includes(g.id)) &&
      (!query ||
        clean([g.name, g.en, g.alias].join(' ')).includes(query) ||
        clean(g.sponsor || '').includes(query)) &&
      (!n || (g.min <= n && g.max >= n)) &&
      (!sponsors.length || sponsors.includes(g.sponsorId || g.sponsor || '')) &&
      (!genres.length || genres.includes(g.type)) &&
      (!limits.length || limits.includes(Math.min(3, Math.floor((g.minutes - 1) / 30)))),
  )
  if (order === 'like') result.sort((a, b) => (stats(b)[order] ?? -1) - (stats(a)[order] ?? -1))
  if (order === 'time') result.sort((a, b) => a.minutes - b.minutes)
  if (order === 'name') result.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
  return result
}
