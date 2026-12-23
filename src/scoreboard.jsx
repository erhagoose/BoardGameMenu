import React, { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Calculator,
  Cast,
  Check,
  ChevronRight,
  Crown,
  Download,
  Flag,
  History,
  ListOrdered,
  Minus,
  PenLine,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Trophy,
  Users,
  Undo2,
} from 'lucide-react'
import { Dialog } from './common'
import { RuleFields, numericRules } from './rules'
import {
  templates,
  templateFor,
  defaults,
  checkRules,
  maxPlayers,
  standings,
  project,
  reached,
  validScore,
  ruleText,
} from '../scoring'

const noop = () => {}
const emptyScores = (count) => Array(count).fill('')
const defaultName = (i) => '玩家 ' + (i + 1)
const points = (value) => (value > 0 ? '+' + value : String(value))
const storageKey = (id) => 'shelf.score.v1.' + (id || 'general')
const recentKey = 'shelf.score.recent'
function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback
  } catch {
    return fallback
  }
}
function namesFor(names, count) {
  return Array.from({ length: count }, (_, i) => names[i]?.trim() || defaultName(i))
}
function Badge({ index }) {
  return <span className={'player-badge badge-' + (index % 6)}>{index + 1}</span>
}

function Setup({ game, games, party, previous, onGame, onStart, cancel }) {
  const [preset, pick] = useState(previous?.preset || 0)
  const [custom, setCustom] = useState(previous?.finished && game ? null : previous?.rules || null)
  const [names, rename] = useState(() => previous?.names || read(recentKey, []))
  const [error, showError] = useState('')
  const selected = templates.find((t) => t.id === preset)
  const rules = custom || defaults(game || { bgg: preset }, party)
  const rec = templateFor(game || { bgg: preset })
  const count = rules.count
  function adjust(value) {
    setCustom({ ...rules, count: Math.min(maxPlayers, Math.max(1, value)) })
  }
  function choose(value) {
    if (value.startsWith('game:')) return onGame(value.slice(5))
    if (game) return onGame('')
    const next = Number(value)
    pick(next)
    setCustom(null)
    showError('')
  }
  const submit = (e) => {
    e.preventDefault()
    const settings = numericRules(rules)
    const warning = checkRules(settings)
    if (warning) return showError(warning)
    const roster = namesFor(names, count)
    if (new Set(roster).size !== count) return showError('有玩家重名，请用不同昵称区分。')
    const title = game?.name || selected?.title || '通用计分板'
    onStart({
      title,
      names: roster,
      rules: settings,
      rounds: [],
      finished: false,
      preset,
      started: Date.now(),
    })
  }
  return (
    <form className="score-grid" onSubmit={submit}>
      <div className="score-panel">
        <div className="score-sub">
          <h2>
            <Users />
            参与玩家
          </h2>
          <div className="roster-size">
            <button
              type="button"
              aria-label="减少玩家"
              disabled={count <= 1}
              onClick={() => adjust(count - 1)}
            >
              <Minus />
            </button>
            <strong>{count} 人</strong>
            <button
              type="button"
              aria-label="增加玩家"
              disabled={count >= maxPlayers}
              onClick={() => adjust(count + 1)}
            >
              <Plus />
            </button>
          </div>
        </div>
        <div className="player-names">
          {Array.from({ length: count }, (_, i) => (
            <label key={i}>
              <Badge index={i} />
              <input
                aria-label={'玩家 ' + (i + 1) + ' 昵称'}
                placeholder={defaultName(i)}
                maxLength={24}
                value={names[i] || ''}
                onFocus={(e) => e.target.select()}
                onChange={(e) => {
                  const copy = names.slice()
                  copy[i] = e.target.value
                  rename(copy)
                }}
              />
            </label>
          ))}
        </div>
        <small>
          {game && (count < game.min || count > game.max)
            ? '人数超出这款游戏的建议范围，也可以继续。'
            : '昵称可以留空。计分时会按这个顺序显示。'}
        </small>
      </div>
      <div className="score-panel">
        <div className="score-sub">
          <h2>
            <SlidersHorizontal />
            计分设置
          </h2>
          {custom && (
            <button
              className="score-link"
              type="button"
              onClick={() => {
                setCustom(null)
                showError('')
              }}
            >
              恢复默认
            </button>
          )}
        </div>
        <label>
          游戏与预设
          <select value={game ? 'game:' + game.id : preset} onChange={(e) => choose(e.target.value)}>
            <option value="0">通用计分板</option>
            {!!games.length && (
              <optgroup label="我的桌游">
                {games.map((g) => (
                  <option key={g.id} value={'game:' + g.id}>
                    {g.name}
                  </option>
                ))}
              </optgroup>
            )}
            {!game && (
              <optgroup label="常用预设">
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>
        <RuleFields rules={rules} onChange={setCustom} />
        {rec?.tip && !custom && !game?.scoring && <div className="score-tip">{rec.tip}</div>}
        {game?.scoring && !custom && <small>已载入桌游柜为这款游戏保存的默认设置。</small>}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div className="score-buttons">
          {previous && (
            <button type="button" className="outline" onClick={cancel}>
              取消
            </button>
          )}
          <button className="primary" type="submit">
            开始计分 <ArrowRight />
          </button>
        </div>
      </div>
    </form>
  )
}

function Leaderboard({ snapshot }) {
  const { names, values, rules, round, finished, last } = snapshot
  const ordered = standings(names, values, rules.win)
  return (
    <div className="score-panel leaderboard">
      <div className="score-sub">
        <h2>
          <Trophy />
          {finished ? '最终排名' : '实时排名'}
        </h2>
        <small>{rules.win === 'high' ? '高分胜' : '低分胜'}</small>
      </div>
      {ordered.map(({ i, name, total, rank }) => (
        <div className={'rank-item ' + (rank === 1 && round ? 'leading' : '')} key={i}>
          <span>{rank === 1 && round ? <Crown /> : rank}</span>
          <Badge index={i} />
          <b>{name}</b>
          <small>{round ? points(last[i]) : ''}</small>
          <strong>{total}</strong>
        </div>
      ))}
    </div>
  )
}

function Entries({ names, draft, change, step, values }) {
  return (
    <div className="score-entries">
      {names.map((name, i) => {
        const value = draft[i]
        function set(v) {
          change(draft.map((n, j) => (i === j ? String(v) : n)))
        }
        const current = Number(value) || 0
        return (
          <div className="score-entry" key={i}>
            <Badge index={i} />
            <div className="score-person">
              <b>{name}</b>
              {values && (
                <small>
                  累计 {values[i]}
                  {current !== 0 && validScore(current) ? ' → ' + (values[i] + current) : ''}
                </small>
              )}
            </div>
            <div className="adjust-score">
              <button
                type="button"
                aria-label={name + ' 减 ' + step + ' 分'}
                onClick={() => set(current - step)}
              >
                <Minus />
              </button>
              <input
                aria-label={name + ' 得分'}
                inputMode="numeric"
                pattern="-?[0-9]+"
                maxLength={7}
                placeholder="0"
                value={value}
                onFocus={(e) => e.target.select()}
                onChange={(e) => set(e.target.value.replace('−', '-'))}
              />
              <button
                type="button"
                aria-label={name + ' 加 ' + step + ' 分'}
                onClick={() => set(current + step)}
              >
                <Plus />
              </button>
            </div>
            <button
              type="button"
              className="flip-sign"
              aria-label={name + ' 切换正负'}
              onClick={() => set(value.startsWith('-') ? value.slice(1) : '-' + value)}
            >
              ±
            </button>
          </div>
        )
      })}
    </div>
  )
}
function RoundTable({ board, edit }) {
  const { names, rounds, rules } = board
  const sums = project(board).values
  return (
    <div className="score-panel round-log">
      <div className="score-sub">
        <h2>
          <ListOrdered />
          每轮明细
        </h2>
        <small>共 {rounds.length} 轮</small>
      </div>
      {!rounds.length ? (
        <small>保存第一轮后，可以在这里查看和修改每轮分数。</small>
      ) : (
        <div className="round-scroll">
          <table>
            <thead>
              <tr>
                <th>轮次</th>
                {names.map((n, i) => (
                  <th key={i}>{n}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rounds
                .map((row, i) => (
                  <tr key={i}>
                    <th>
                      {edit ? (
                        <button onClick={() => edit(i)}>
                          第 {i + 1} 轮<PenLine />
                        </button>
                      ) : (
                        '第 ' + (i + 1) + ' 轮'
                      )}
                    </th>
                    {row.map((v, j) => (
                      <td key={j}>{points(v)}</td>
                    ))}
                  </tr>
                ))
                .reverse()}
              {rules.initial !== 0 && (
                <tr>
                  <th>起始分</th>
                  {names.map((_, i) => (
                    <td key={i}>{rules.initial}</td>
                  ))}
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr>
                <th>合计</th>
                {sums.map((s, i) => (
                  <td key={i}>{s}</td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  )
}
function Result({ snapshot }) {
  const { names, values, rules } = snapshot
  const best = standings(names, values, rules.win).filter((row) => row.rank === 1)
  return (
    <div className="score-winner">
      <Trophy />
      <h2>{best.map((row) => row.name).join('、')}</h2>
      <b>
        {best[0].total} 分 · {best.length > 1 ? '并列第一' : '本局第一'}
      </b>
    </div>
  )
}

export function Scoreboard({
  game,
  gameId = '',
  games = [],
  party = 0,
  onGame,
  back,
  cast,
  connected,
  offline,
  projectScore = noop,
}) {
  const key = storageKey(gameId)
  const [book, save] = useState(() => read(key, { active: null, draft: [], archive: [] }))
  const [unsaved, warn] = useState(false)
  const [dialog, show] = useState(null)
  const [resetting, reset] = useState(false)
  const [error, setError] = useState('')
  const board = book.active
  const draft = book.draft
  const setup = !board || resetting
  const close = () => show(null)
  const snapshot = useMemo(() => (board && !setup ? project(board) : null), [board, setup])
  useEffect(() => {
    const old = document.title
    document.title = (game ? game.name + ' · ' : '') + '计分板'
    return () => {
      document.title = old
    }
  }, [game?.name])
  useEffect(() => {
    projectScore(snapshot)
    return () => projectScore(null)
  }, [snapshot, projectScore])
  useEffect(() => {
    const sync = (e) => {
      if (e.key === key && e.newValue) {
        save(JSON.parse(e.newValue))
        close()
        reset(false)
      }
    }
    addEventListener('storage', sync)
    return () => removeEventListener('storage', sync)
  }, [key])
  function commit(changes) {
    const next = { ...book, ...changes }
    save(next)
    try {
      localStorage.setItem(key, JSON.stringify(next))
      warn(false)
    } catch {
      warn(true)
    }
  }
  function start(active) {
    const archive = board?.finished ? [board, ...book.archive].slice(0, 10) : book.archive
    commit({ active, archive, draft: emptyScores(active.names.length) })
    try {
      localStorage.setItem(recentKey, JSON.stringify(active.names))
    } catch {}
    reset(false)
    setError('')
    close()
    window.scrollTo(0, 0)
  }
  function write(row, index) {
    if (row.some((n) => !/^(-?\d+)?$/.test(n) || !validScore(Number(n)))) {
      setError('请为每位玩家填写 -999999 至 999999 的整数')
      return
    }
    if (row.every((n) => n === '')) {
      setError('请输入本轮得分。全员零分时，请至少填写一个 0。')
      return
    }
    const rounds = board.rounds.slice()
    rounds[index] = row.map(Number)
    const appending = index === board.rounds.length
    commit({ active: { ...board, rounds }, draft: appending ? emptyScores(board.names.length) : draft })
    close()
    setError('')
    if (appending) window.scrollTo(0, 0)
  }
  function erase(index) {
    commit({ active: { ...board, rounds: board.rounds.filter((_, i) => i !== index) } })
    setError('')
    close()
  }
  const hit = snapshot && reached(board.rules, snapshot.round, snapshot.values)
  const edit = (index) => {
    setError('')
    show({ kind: 'edit', index, row: board.rounds[index].map(String) })
  }
  const label = setup ? game?.name || '通用计分板' : board.title
  const changeDraft = (row) => {
    commit({ draft: row })
    setError('')
  }
  const dirty = draft.some((v) => v !== '')
  const finish = () => {
    commit({ active: { ...board, finished: true }, draft: emptyScores(board.names.length) })
    close()
    window.scrollTo(0, 0)
  }
  return (
    <div className="score-app">
      <header>
        <div className="score-width score-top">
          {back && (
            <button className="icon" aria-label="返回桌游库" onClick={back}>
              <ArrowLeft />
            </button>
          )}
          <span className="score-brand">
            <Calculator />
            计分板
          </span>
          <div className="score-utils">
            {book.archive.length > 0 && (
              <button onClick={() => show({ kind: 'archive' })} aria-label="对局记录">
                <History />
                <span>对局记录</span>
              </button>
            )}
            {!offline && (
              <a
                download="桌游计分板.html"
                href="/score-offline.html"
                aria-label="下载离线计分板"
                title="下载单文件，在电脑上离线计分"
              >
                <Download />
                <span>下载离线版</span>
              </a>
            )}
            {cast && (
              <button onClick={cast} aria-label="计分板投屏">
                <Cast />
                <span>{connected ? '投屏中' : '投屏'}</span>
              </button>
            )}
          </div>
        </div>
      </header>
      <main className="score-width">
        <div className="score-banner">
          <div>
            <small>
              {setup
                ? '准备开局'
                : board.finished
                  ? '对局结束'
                  : '已完成 ' + board.rounds.length + ' 轮'}
              {connected ? ' · 正在投屏' : ''}
            </small>
            <h1>{label}</h1>
            {!setup && (
              <p>
                {board.names.length} 人 · {ruleText(board.rules)}
              </p>
            )}
          </div>
          {!setup && !board.finished && (
            <button
              className="yellow"
              onClick={() => show({ kind: board.rounds.length ? 'finish' : 'cancel' })}
            >
              <Flag />
              {board.rounds.length ? '结束对局' : '重新设置'}
            </button>
          )}
          {!setup && board.finished && (
            <button className="yellow" onClick={() => reset(true)}>
              <RotateCcw />
              再来一局
            </button>
          )}
        </div>
        {unsaved && (
          <p className="error" role="alert">
            浏览器存储不可用，当前记录仅在本页有效，请勿关闭页面。
          </p>
        )}
        {setup && gameId && !game ? (
          <div className="score-panel">
            未找到这款桌游或服务暂时离线。
            <button className="outline" onClick={() => onGame('')}>
              使用通用计分板
            </button>
          </div>
        ) : setup ? (
          <Setup
            game={game}
            games={games}
            previous={board}
            party={party}
            onGame={onGame}
            onStart={start}
            cancel={() => reset(false)}
          />
        ) : (
          <>
            {hit && !board.finished && (
              <div className="goal-notice" role="status">
                <Trophy />
                <b>
                  {board.rules.end === 'rounds'
                    ? '已完成设定轮数'
                    : '已达到 ' + board.rules.limit + ' 分'}
                </b>
                <span>请核对本轮分数，可结束对局或继续记分。</span>
              </div>
            )}
            <div className="score-grid">
              {board.finished ? (
                <div className="score-panel final-panel">
                  <Result snapshot={snapshot} />
                  <button
                    className="outline"
                    onClick={() => commit({ active: { ...board, finished: false } })}
                  >
                    继续计分
                  </button>
                </div>
              ) : (
                <div className="score-panel score-input-panel">
                  <div className="score-sub">
                    <h2>第 {board.rounds.length + 1} 轮</h2>
                    <button
                      className="score-link"
                      onClick={() => show({ kind: 'rename', names: board.names })}
                    >
                      <PenLine />
                      修改昵称
                    </button>
                  </div>
                  <small>输入本轮增减分，留空记 0。加减按钮每次调整 {board.rules.step} 分。</small>
                  <Entries
                    names={board.names}
                    draft={draft}
                    change={changeDraft}
                    step={board.rules.step}
                    values={snapshot.values}
                  />
                  {error && !dialog && (
                    <p role="alert" className="error">
                      {error}
                    </p>
                  )}
                  <div className="score-buttons">
                    <button
                      className="outline"
                      disabled={!board.rounds.length}
                      onClick={() => show({ kind: 'delete', index: board.rounds.length - 1 })}
                    >
                      <Undo2 />
                      撤销上轮
                    </button>
                    <button className="primary" onClick={() => write(draft, board.rounds.length)}>
                      <Check />
                      保存本轮
                    </button>
                  </div>
                </div>
              )}
              <Leaderboard snapshot={snapshot} />
            </div>
            <RoundTable board={board} edit={board.finished ? null : edit} />
            {!board.finished && board.rounds.length > 0 && (
              <button className="score-link new-board" onClick={() => show({ kind: 'cancel' })}>
                重新开局
              </button>
            )}
          </>
        )}
        <footer>
          {unsaved ? '未保存' : '对局和草稿保存在当前浏览器'}
          {connected ? ' · 电视仅显示已保存的成绩' : ''}
        </footer>
      </main>
      {dialog?.kind === 'edit' && (
        <Dialog
          title={'修改第 ' + (dialog.index + 1) + ' 轮'}
          onClose={() => {
            close()
            setError('')
          }}
          wide
        >
          <Entries
            names={board.names}
            step={board.rules.step}
            draft={dialog.row}
            change={(row) => {
              show({ ...dialog, row })
              setError('')
            }}
          />
          {error && <p className="error">{error}</p>}
          <div className="actions">
            <button className="red" onClick={() => show({ ...dialog, kind: 'delete' })}>
              <Trash2 />
              删除本轮
            </button>
            <button className="primary" onClick={() => write(dialog.row, dialog.index)}>
              保存修改
            </button>
          </div>
        </Dialog>
      )}
      {dialog?.kind === 'delete' && (
        <Dialog title={'删除第 ' + (dialog.index + 1) + ' 轮？'} onClose={close}>
          <p>本轮分数将移除，总分和排名会重新计算。</p>
          <div className="actions">
            <button className="outline" onClick={close}>
              取消
            </button>
            <button className="danger" onClick={() => erase(dialog.index)}>
              确认删除
            </button>
          </div>
        </Dialog>
      )}
      {dialog?.kind === 'rename' && (
        <Dialog title="修改昵称" onClose={close}>
          <div className="player-names">
            {dialog.names.map((name, i) => (
              <label key={i}>
                <Badge index={i} />
                <input
                  aria-label={defaultName(i) + ' 昵称'}
                  maxLength={24}
                  value={name}
                  placeholder={defaultName(i)}
                  onChange={(e) =>
                    show({
                      ...dialog,
                      names: dialog.names.map((v, j) => (i === j ? e.target.value : v)),
                    })
                  }
                />
              </label>
            ))}
          </div>
          {dialog.warning && <small className="red">请使用不同的昵称</small>}
          <div className="actions">
            <button
              className="primary"
              onClick={() => {
                const names = namesFor(dialog.names, board.names.length)
                if (new Set(names).size !== names.length) return show({ ...dialog, warning: true })
                commit({ active: { ...board, names } })
                close()
              }}
            >
              保存昵称
            </button>
          </div>
        </Dialog>
      )}
      {dialog?.kind === 'finish' && (
        <Dialog title="结束对局？" onClose={close}>
          {dirty ? (
            <p className="error">还有本轮得分未保存。请先保存本轮，或选择丢弃本轮输入。</p>
          ) : (
            <p>将按已保存的 {board.rounds.length} 轮得分结算。结束后仍可继续计分。</p>
          )}
          <div className="actions">
            <button className="outline" onClick={close}>
              返回计分
            </button>
            <button className="primary" onClick={finish}>
              {dirty ? '丢弃本轮并结束' : '确认结束'}
            </button>
          </div>
        </Dialog>
      )}
      {dialog?.kind === 'cancel' && (
        <Dialog title="重新设置对局？" onClose={close}>
          <p>重新开始后，未结束的对局和草稿将被替换。想保留成绩，请先结束对局。</p>
          <div className="actions">
            <button className="outline" onClick={close}>
              取消
            </button>
            <button
              className="primary"
              onClick={() => {
                close()
                reset(true)
                window.scrollTo(0, 0)
              }}
            >
              重新设置
            </button>
          </div>
        </Dialog>
      )}
      {dialog?.kind === 'archive' && (
        <Dialog title="对局记录" onClose={close}>
          <p>保留当前计分板最近 10 场已归档的对局。</p>
          {book.archive.map((a, i) => (
            <button className="past-game" key={i} onClick={() => show({ kind: 'review', past: a })}>
              <div>
                <b>{a.title}</b>
                <small>
                  {new Date(a.started).toLocaleString('zh-CN')} · {a.rounds.length} 轮
                </small>
              </div>
              <ChevronRight />
            </button>
          ))}
        </Dialog>
      )}
      {dialog?.kind === 'review' && (
        <Dialog title={dialog.past.title} wide onClose={close}>
          <Leaderboard snapshot={project(dialog.past)} />
          <RoundTable board={dialog.past} />
          <div className="actions">
            <button className="outline" onClick={() => show({ kind: 'archive' })}>
              返回记录
            </button>
          </div>
        </Dialog>
      )}
    </div>
  )
}

export function ScoreTV({ data }) {
  const [page, setPage] = useState(0)
  const ordered = standings(data.names, data.values, data.rules.win)
  const pages = Math.ceil(ordered.length / 8)
  useEffect(() => {
    setPage(0)
    if (pages <= 1) return
    const id = setInterval(() => setPage((p) => (p + 1) % pages), 6500)
    return () => clearInterval(id)
  }, [pages, data.round])
  return (
    <div className="score-tv">
      <div>
        <h1>{data.title}</h1>
        <span>
          {data.finished ? '对局结束' : '已完成 ' + data.round + ' 轮'} · {ruleText(data.rules)}{' '}
          {pages > 1 && ' · ' + (page + 1) + ' / ' + pages}
        </span>
      </div>
      <div className="tv-ranks">
        {ordered.slice(page * 8, page * 8 + 8).map(({ i, name, total, rank }) => (
          <div className={rank === 1 && data.round ? 'winner' : ''} key={i}>
            <em>{rank === 1 && data.round ? <Crown /> : rank}</em>
            <div>
              <b>{name}</b>
              <span>{data.round ? '上轮 ' + points(data.last[i]) : '起始分'}</span>
            </div>
            <strong>{total}</strong>
          </div>
        ))}
      </div>
    </div>
  )
}
