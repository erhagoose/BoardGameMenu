import React, { useState } from 'react'
import { Dialog, request, message, SponsorOptions } from './common'
import { clean, players } from '../shared'
import { ArrowLeft, Search } from 'lucide-react'

function eligible(game) {
  return game && game.min > 0 && game.max >= game.min && game.max <= 999 && game.minutes > 0
}
export function Batch({ data, back, close, finish }) {
  const [names, setNames] = useState(''),
    [rows, setRows] = useState([])
  const [busy, setBusy] = useState(false),
    [progress, setProgress] = useState(''),
    [error, setError] = useState('')
  const [saved, setSaved] = useState(0)
  const owned = new Set(data.demo ? [] : data.games.map((g) => g.bgg))
  const selected = rows.filter((row) => row.game && !row.saved)
  const queries = [
    ...new Set(
      names
        .split(/\n/)
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ]
  function update(row, values) {
    setRows((prev) => prev.map((r) => (r.q === row.q ? { ...r, ...values } : r)))
  }
  async function match() {
    setError('')
    setBusy(true)
    try {
      const matches = []
      for (const q of queries) {
        setProgress('正在匹配 ' + (matches.length + 1) + ' / ' + queries.length)
        const hits = await request('search?q=' + encodeURIComponent(q))
        const exact = hits.filter((g) =>
          [g.name, g.en, String(g.bgg), ...g.alias.split(' ')].some((k) => clean(k) === clean(q)),
        )
        const pick = exact.length === 1 && exact[0]
        const game =
          eligible(pick) && !owned.has(pick.bgg) && !matches.some((m) => m.game?.bgg === pick.bgg)
            ? pick
            : null
        matches.push({ q, hits, game })
      }
      setRows(matches)
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
      setProgress('')
    }
  }
  async function save() {
    setBusy(true)
    setError('')
    let total = saved,
      failed = 0,
      noCover = 0
    for (const [i, row] of selected.entries()) {
      setProgress('正在入库 ' + (i + 1) + ' / ' + selected.length)
      try {
        const g = await request('games', { ...row.game, sponsor: row.sponsor })
        if (!g.cover) noCover++
        update(row, { saved: true, error: '' })
        setSaved(++total)
      } catch (e) {
        update(row, { error: message(e) })
        failed++
      }
    }
    setBusy(false)
    setProgress('已添加 ' + total + ' 款' + (noCover ? '，其中 ' + noCover + ' 款暂无封面' : ''))
    if (failed) setError(failed + ' 款未能保存，请检查下方提示。')
  }
  const leave = () => {
    if (!busy) {
      if (saved) finish('已添加 ' + saved + ' 款桌游')
      else close()
    }
  }
  return (
    <Dialog title="批量添加" wide onClose={leave} kind="batch">
      {!rows.length ? (
        <>
          <p>每行一个桌游名称或 BGG 编号，每批最多 30 款。下一步可以核对匹配结果。</p>
          <textarea
            data-focus
            rows={9}
            placeholder={'卡坦岛\n展翅翱翔\nSplendor'}
            value={names}
            disabled={busy}
            onChange={(e) => setNames(e.target.value)}
          />
          <small>共 {queries.length} 行，重复的名称只查一次。</small>
        </>
      ) : (
        <>
          <p>
            已自动选中唯一精确匹配。请核对版本，也可以从下拉列表改选或跳过。缺少人数或时长的游戏请单独添加。
          </p>
          <SponsorOptions games={data.games} />
          <div className="batchRows">
            {rows.map((row) => (
              <div key={row.q}>
                <label>
                  {row.q}
                  <select
                    aria-label={row.q + ' 匹配结果'}
                    value={row.game?.bgg || ''}
                    disabled={busy || row.saved || !row.hits.length}
                    onChange={(e) =>
                      update(row, { game: row.hits.find((g) => g.bgg === +e.target.value), error: '' })
                    }
                  >
                    <option value="">{row.hits.length ? '跳过此项' : '未找到，请尝试英文名'}</option>
                    {row.hits.map((g) => {
                      const why = owned.has(g.bgg)
                        ? '已在柜中'
                        : !eligible(g)
                          ? '资料不全'
                          : rows.some((r) => r !== row && r.game?.bgg === g.bgg)
                            ? '已选'
                            : ''
                      return (
                        <option key={g.bgg} value={g.bgg} disabled={!!why}>
                          {g.name} {g.year || ''} {why ? ' · ' + why : ''}
                        </option>
                      )
                    })}
                  </select>
                </label>
                {row.game && (
                  <small>
                    {row.saved ? '✓ 已入库 · ' : ''}
                    {row.game.type} · {players(row.game)} · {row.game.minutes} 分钟 · #{row.game.bgg}
                  </small>
                )}
                {row.game && !row.saved && (
                  <label className="batch-sponsor">
                    赞助人
                    <input
                      aria-label={row.q + ' 赞助人'}
                      list="sponsors"
                      placeholder="选填"
                      maxLength={24}
                      disabled={busy}
                      value={row.sponsor || ''}
                      onChange={(e) => update(row, { sponsor: e.target.value })}
                    />
                  </label>
                )}
                {row.error && <small className="red">{row.error}</small>}
              </div>
            ))}
          </div>
        </>
      )}
      {error && <p className="error">{error}</p>}
      <div className="actions">
        {progress && <small role="status">{progress}</small>}
        {!saved && !busy && (
          <button
            className="back"
            onClick={
              rows.length
                ? () => {
                    setRows([])
                    setError('')
                  }
                : back
            }
          >
            <ArrowLeft />
            返回
          </button>
        )}
        {saved > 0 && (
          <button className="outline" disabled={busy} onClick={leave}>
            完成
          </button>
        )}
        {!rows.length ? (
          <button
            className="primary"
            disabled={!queries.length || queries.length > 30 || busy}
            onClick={match}
          >
            <Search />
            匹配资料
          </button>
        ) : (
          (!saved || selected.length > 0) && (
            <button className="primary" disabled={!selected.length || busy} onClick={save}>
              确认入库 {selected.length} 款
            </button>
          )
        )}
      </div>
    </Dialog>
  )
}
