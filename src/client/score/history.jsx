import { useProfiles, identify, lookup, withPlayerNames } from '../players/profiles'
import React, { useEffect, useState, useRef } from 'react'
import {
  ArrowLeft,
  ChevronRight,
  ChevronDown,
  Trash2,
  Trophy,
  PenLine,
  CloudUpload,
  RefreshCw,
  CalendarDays,
  Download,
  Upload,
} from 'lucide-react'
import { Dialog, message, request } from '../common'
import { Leaderboard, RoundTable, WinnerNames, PlayerFace } from './scoreview'
import { project, standings, validScore } from '../../shared/scoring'
import { localDay, normalizedRecord, validDay, importMatches } from '../../shared/records'
import { PairScoreDevice, useAccess } from './family'

const prefix = 'shelf.score.v1.'
function localList(known) {
  const result = []
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(prefix)) continue
    let book
    try {
      book = JSON.parse(localStorage.getItem(key))
    } catch {
      continue
    }
    if (!book) continue
    if (book.active?.id) known?.add(book.active.id)
    const gameId = key === prefix + 'general' ? '' : key.slice(prefix.length)
    for (const b of [book.active, ...(book.archive || [])]) {
      if (!b?.finished) continue
      const { values, round } = project(b)
      known?.add(normalizedRecord(b, gameId).id)
      result.push({ ...normalizedRecord(b, gameId), values, round, editable: true, storage: key })
    }
  }
  return result
}
function updateLocal(row, changes, notify) {
  const { storage, gameId, id } = row
  const book = JSON.parse(localStorage.getItem(storage))
  const same = (b) => b?.finished && normalizedRecord(b, gameId).id === id
  const apply = (b) => (changes ? { ...b, ...changes, id, savedOn: localDay() } : null)
  if (same(book.active)) book.active = apply(book.active)
  else {
    const i = book.archive.findIndex(same)
    if (i < 0) throw Error('该记录已改变，请刷新战绩。')
    if (changes) book.archive[i] = apply(book.archive[i])
    else book.archive.splice(i, 1)
  }
  localStorage.setItem(storage, JSON.stringify(book))
  notify?.(storage, book)
}
function ranks(row) {
  return standings(row.names, row.values, row.rules.win)
}
function winners(row) {
  return ranks(row).filter((r) => r.rank === 1)
}
function participant(row, i, players) {
  const name = row.names[i]
  const id = row.playerIds?.[i] || lookup(players, name)?.id
  return { key: id || 'guest:' + name, id, name }
}
function summarize(rows, players) {
  const stats = new Map()
  rows.forEach((row) =>
    ranks(row).forEach((p) => {
      const person = participant(row, p.i, players)
      const item = stats.get(person.key) || { ...person, plays: 0, wins: 0 }
      item.plays++
      if (p.rank === 1) item.wins++
      stats.set(item.key, item)
    }),
  )
  return [...stats.values()].sort((a, b) => b.wins - a.wins || b.plays - a.plays)
}
function PlayerFilter({ people, value, change }) {
  const [open, show] = useState(false)
  const selected = people.get(value)
  function pick(key) {
    change(key)
    show(false)
  }
  return (
    <>
      <button
        className="history-player"
        aria-haspopup="dialog"
        aria-label={'战绩玩家 · ' + (selected?.name || '全部玩家')}
        onClick={() => show(true)}
      >
        {selected && <PlayerFace id={selected.id} name={selected.name} />}
        <span>{selected?.name || '全部玩家'}</span>
        <ChevronDown />
      </button>
      {open && (
        <Dialog title="战绩玩家" kind="player-picker" onClose={() => show(false)}>
          <div className="picker-grid">
            <button aria-pressed={!value} onClick={() => pick('')}>
              全部玩家
            </button>
            {Array.from(people.values(), ({ key, id, name }) => (
              <button key={key} aria-pressed={value === key} onClick={() => pick(key)}>
                <PlayerFace name={name} id={id} />
                <b>{name}</b>
              </button>
            ))}
          </div>
        </Dialog>
      )}
    </>
  )
}
function EditRecord({ row, save, cancel, busy }) {
  const [warn, tell] = useState('')
  const [labels, setLabels] = useState(row.names)
  function submit(e) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const names = form.getAll('name').map((s) => s.trim())
    const rounds = row.rounds.map((line, i) => line.map((_, j) => Number(form.get(i + '-' + j))))
    const playedOn = form.get('playedOn')
    if (
      !validDay(playedOn) ||
      names.some((n) => !n) ||
      new Set(names).size !== names.length ||
      rounds.some((a) => !a.every(validScore))
    )
      return tell('请检查日期、昵称和得分，昵称不能重复。')
    save({ names, rounds, playedOn, note: form.get('note').trim() })
  }
  return (
    <form onSubmit={submit} className="edit-record">
      <label>
        对局日期
        <input type="date" name="playedOn" required defaultValue={row.playedOn} />
      </label>
      <label>
        聚会笔记
        <textarea
          name="note"
          maxLength="500"
          placeholder="这局有什么值得记住的事？"
          defaultValue={row.note}
        />
      </label>
      <div className="round-scroll">
        <table>
          <thead>
            <tr>
              <th>玩家</th>
              {row.names.map((n, i) => (
                <th key={i}>
                  <PlayerFace
                    name={labels[i] || n}
                    id={labels[i] === n ? row.playerIds?.[i] : undefined}
                  />
                  <input
                    name="name"
                    onChange={(e) =>
                      setLabels(labels.map((label, j) => (i === j ? e.target.value.trim() : label)))
                    }
                    required
                    maxLength={24}
                    aria-label={'玩家 ' + (i + 1)}
                    defaultValue={n}
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {row.rounds.map((line, i) => (
              <tr key={i}>
                <th>第 {i + 1} 轮</th>
                {line.map((v, j) => (
                  <td key={j}>
                    <input
                      type="number"
                      required
                      min="-999999"
                      max="999999"
                      defaultValue={v}
                      name={i + '-' + j}
                      aria-label={row.names[j] + ' 第 ' + (i + 1) + ' 轮'}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {warn && <small className="red">{warn}</small>}
      <div className="actions">
        <button type="button" onClick={cancel} className="outline">
          取消
        </button>
        <button disabled={busy} className="primary">
          保存战绩
        </button>
      </div>
    </form>
  )
}
export function HistoryDialog({ close, offline = false, game, notify }) {
  const [family, switchTo] = useState(false)
  const [rows, setRows] = useState([])
  const [day, date] = useState(''),
    [title, select] = useState(game?.name || ''),
    [person, filter] = useState('')
  const [row, view] = useState(null),
    [mode, change] = useState(''),
    [error, warn] = useState(''),
    [busy, wait] = useState(false)
  const [refresh, reload] = useState(0)
  const access = useAccess(offline)
  const players = useProfiles()
  const [notice, tell] = useState('')
  const reset = () => {
    date('')
    select('')
    filter('')
  }
  const back = () => {
    change('')
    view(null)
    warn('')
  }
  useEffect(() => {
    let live = true
    setRows([])
    back()
    async function load() {
      try {
        const items = family ? (access ? await request('records') : []) : localList()
        if (live)
          setRows(
            items.sort(
              (a, b) =>
                b.playedOn.localeCompare(a.playedOn) ||
                (b.finishedAt || b.started) - (a.finishedAt || a.started),
            ),
          )
      } catch (e) {
        if (live) warn(message(e))
      }
    }
    load()
    return () => {
      live = false
    }
  }, [family, family && access, refresh])
  async function run(fn) {
    wait(true)
    warn('')
    tell('')
    try {
      await fn()
    } catch (e) {
      warn(message(e))
    } finally {
      wait(false)
    }
  }
  const resolved = rows.map((r) => withPlayerNames(r, players))
  const people = new Map()
  for (const r of resolved)
    r.names.forEach((_, i) => {
      const entry = participant(r, i, players)
      people.set(entry.key, entry)
    })
  const activePerson = people.has(person) ? person : ''
  const matches = resolved.filter(
    (r) =>
      (!day || r.playedOn === day) &&
      (!title || r.title === title || (game?.name === title && game.id === r.gameId)) &&
      (!activePerson || r.names.some((_, i) => participant(r, i, players).key === activePerson)),
  )
  const stats = summarize(matches, players)
  const games = [...new Set([...(game ? [game.name] : []), ...rows.map((r) => r.title)])]
  function updated(text) {
    back()
    tell(text)
    reload((n) => n + 1)
  }
  const save = (changes) =>
    run(async () => {
      if (changes) {
        const ids = identify(players, changes.names)
        changes.playerIds = ids.map((id, i) =>
          changes.names[i] === row.names[i] ? row.playerIds?.[i] || id : id,
        )
      }
      if (family) {
        if (changes) await request('records', { record: { ...row, ...changes }, version: row.version })
        else await request('records/' + row.id, { version: row.version }, 'DELETE')
      } else updateLocal(row, changes, notify)
      updated(changes ? '已更新战绩' : '已删除这场战绩')
    })
  const share = () =>
    run(async () => {
      const existing =
        mode === 'replace' ? row.replacing : (await request('records')).find((d) => d.id === row.id)
      if (existing && !existing.editable) throw Error('此战绩已由其他设备保存。')
      if (existing && mode !== 'replace') {
        view({ ...row, replacing: existing })
        change('replace')
        return
      }
      await request('records', { record: row, version: existing?.version })
      updated('已保存到家庭战绩')
      switchTo(true)
    })
  const file = useRef()
  const restore = (source) =>
    run(async () => {
      if (source.size > 32 * 1024 * 1024) throw Error('文件过大，请分批导出后再导入。')
      let data
      try {
        data = JSON.parse(await source.text())
      } catch {
        throw Error('无法读取战绩文件。')
      }
      const known = new Set()
      localList(known)
      const fresh = importMatches(data, known)
      const key = prefix + 'imported'
      const book = JSON.parse(localStorage.getItem(key)) || { archive: [] }
      if (fresh.length) {
        book.archive.push(...fresh)
        try {
          localStorage.setItem(key, JSON.stringify(book))
        } catch {
          throw Error('浏览器存储空间不足，导入未生效。')
        }
      }
      reset()
      updated(
        '已导入本机 ' + fresh.length + ' 场，跳过重复 ' + (data.matches.length - fresh.length) + ' 场。',
      )
    })
  const download = () =>
    run(async () => {
      const list = []
      for (const match of matches) {
        const { storage, editable, version, values, round, ...record } = family
          ? await request('records/' + match.id)
          : match
        list.push(record)
      }
      const url = URL.createObjectURL(
        new Blob([JSON.stringify({ exportedOn: localDay(), matches: list }, null, 2)], {
          type: 'application/json',
        }),
      )
      const a = document.createElement('a')
      a.href = url
      a.download = '桌游战绩-' + localDay() + '.json'
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 10000)
    })
  return (
    <Dialog title={row ? row.title : '对局战绩'} onClose={close} wide kind="history-dialog">
      {row ? (
        <>
          <div className="history-back">
            <button onClick={back}>
              <ArrowLeft />
              返回战绩
            </button>
            <small>
              {row.playedOn} · {row.author || '本机记录'}
            </small>
          </div>
          {mode === 'edit' ? (
            <EditRecord row={row} cancel={() => change('')} busy={busy} save={save} />
          ) : (
            <>
              {row.note && <p className="match-note">{row.note}</p>}
              <Leaderboard snapshot={project(row)} />
              <RoundTable board={row} />
              <small>
                {row.finishedAt
                  ? '结束于 ' + new Date(row.finishedAt).toLocaleString('zh-CN')
                  : '旧版记录，初始日期取自开局时间'}
                {row.savedOn ? ' · 最近保存 ' + row.savedOn : ''}
              </small>
              {mode === 'delete' || mode === 'replace' ? (
                <>
                  <p>
                    {mode === 'delete'
                      ? '确定删除这条' + (family ? '家庭' : '本机') + '战绩？无法撤销。'
                      : '已有这场对局。要用当前本机版本覆盖家庭记录吗？'}
                  </p>
                  <div className="actions">
                    <button className="outline" onClick={() => change('')}>
                      取消
                    </button>
                    <button
                      disabled={busy}
                      className="danger"
                      onClick={() => (mode === 'delete' ? save(null) : share())}
                    >
                      {mode === 'delete' ? '确认删除' : '确认覆盖'}
                    </button>
                  </div>
                </>
              ) : (
                <div className="actions">
                  {row.editable && (
                    <>
                      <button className="red" onClick={() => change('delete')}>
                        <Trash2 />
                        删除
                      </button>
                      <button className="outline" onClick={() => change('edit')}>
                        <PenLine />
                        编辑战绩
                      </button>
                    </>
                  )}
                  {!family && access && (
                    <button disabled={busy} className="primary" onClick={share}>
                      <CloudUpload />
                      保存到家庭
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </>
      ) : (
        <>
          <div className="history-tools">
            <div>
              {!offline && (
                <>
                  <button
                    className={!family ? 'picked' : ''}
                    onClick={() => {
                      switchTo(false)
                      filter('')
                      tell('')
                    }}
                  >
                    本机战绩
                  </button>
                  <button
                    className={family ? 'picked' : ''}
                    onClick={() => {
                      switchTo(true)
                      filter('')
                      tell('')
                    }}
                  >
                    家庭战绩
                  </button>
                </>
              )}
            </div>
            {!family && (
              <>
                <input
                  type="file"
                  hidden
                  ref={file}
                  accept=".json,application/json"
                  onChange={(e) => {
                    const source = e.target.files[0]
                    e.target.value = ''
                    if (source) restore(source)
                  }}
                />
                <button
                  className="icon"
                  title="导入到本机，跳过重复战绩"
                  aria-label="导入到本机"
                  disabled={busy}
                  onClick={() => file.current.click()}
                >
                  <Upload />
                </button>
              </>
            )}
            <button
              className="icon"
              title="刷新战绩"
              aria-label="刷新战绩"
              onClick={() => reload((n) => n + 1)}
            >
              <RefreshCw />
            </button>
            <button
              aria-label="导出筛选结果"
              title="导出筛选结果"
              className="icon"
              disabled={busy || !matches.length}
              onClick={download}
            >
              <Download />
            </button>
          </div>
          {family && !access ? (
            <PairScoreDevice />
          ) : (
            <>
              <div className="history-filters">
                <select aria-label="战绩游戏" value={title} onChange={(e) => select(e.target.value)}>
                  <option value="">全部游戏</option>
                  {games.map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
                <PlayerFilter people={people} value={activePerson} change={filter} />
                <input
                  aria-label="战绩日期"
                  type="date"
                  value={day}
                  onChange={(e) => date(e.target.value)}
                />
                <button className="score-link" onClick={reset}>
                  重置
                </button>
              </div>
              {notice && <p className="score-tip">{notice}</p>}
              {matches.length ? (
                <>
                  <div className="match-stats">
                    <div>
                      <Trophy />
                      <b>{matches.length} 场对局</b>
                      <span> · {stats.length} 位玩家</span>
                    </div>
                    <div className="match-leaders">
                      {stats.slice(0, 3).map((p) => (
                        <div key={p.key}>
                          <div className="named-player">
                            <PlayerFace name={p.name} id={p.id} />
                            <b>{p.name}</b>
                          </div>
                          <small>
                            {p.plays} 场 · {p.wins} 胜
                          </small>
                        </div>
                      ))}
                    </div>
                    <details>
                      <summary>全部玩家胜率 · 并列第一计胜</summary>
                      {stats.map((p) => (
                        <div className="win-item" key={p.key}>
                          <PlayerFace name={p.name} id={p.id} />
                          <b>{p.name}</b>
                          <span>
                            {p.plays} 场 · {p.wins} 胜
                          </span>
                          <strong>{Math.round((100 * p.wins) / p.plays)}%</strong>
                        </div>
                      ))}
                    </details>
                  </div>
                  {matches.map((m, i) => {
                    const best = winners(m)
                    return (
                      <React.Fragment key={m.id}>
                        {matches[i - 1]?.playedOn !== m.playedOn && (
                          <h4 className="match-day">
                            <CalendarDays />
                            {m.playedOn}
                          </h4>
                        )}
                        <button
                          className="match-summary"
                          disabled={busy}
                          onClick={() =>
                            run(async () =>
                              view(
                                family ? withPlayerNames(await request('records/' + m.id), players) : m,
                              ),
                            )
                          }
                        >
                          <span>
                            <b>{m.title}</b>
                            <small>
                              {m.names.length} 人 · {m.round} 轮{m.author ? ' · ' + m.author : ''}
                              {!m.finishedAt ? ' · 按开局日' : ''}
                            </small>
                          </span>
                          <span>
                            <WinnerNames winners={best} playerIds={m.playerIds} />
                            <small>
                              {best.length > 1 ? '并列第一 · ' : ''}
                              {best[0].total} 分
                            </small>
                          </span>
                          <ChevronRight />
                        </button>
                      </React.Fragment>
                    )
                  })}
                </>
              ) : (
                <div className="history-empty">
                  <CalendarDays />
                  <h3>{rows.length ? '没有符合条件的对局' : '还没有战绩'}</h3>
                  <small>
                    {rows.length
                      ? '试试重置筛选条件。'
                      : family
                        ? '在结束对局时选择同时保存到家庭，或从本机战绩中提交。'
                        : '结束对局后，成绩会自动按当天日期保存到这里。'}
                  </small>
                </div>
              )}
            </>
          )}
        </>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </Dialog>
  )
}
