import { Avatar, lookup, Profiles, SponsorFilter } from './players/profiles'
import { Stars } from './library/stars'
import { PlayerAdmin } from './players/player-admin'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Calculator,
  History,
  LibraryBig,
  Heart,
  Cast,
  UserRound,
  Dices,
  LayoutGrid,
  List,
  Users,
  Clock,
  SlidersHorizontal,
  RotateCcw,
  Shapes,
  ChevronDown,
  ChevronRight,
  ArrowDownWideNarrow,
  Plus,
  PenLine,
  Trash2,
  Info,
  ChevronLeft,
} from 'lucide-react'
import {
  Logo,
  request,
  useLocal,
  SearchBar,
  Dialog,
  Meta,
  Rating,
  Tag,
  Favorite,
  Cover,
  message,
} from './common'
import { Shelf } from './library/shelf'
import { LoanPanel } from './library/loan'
import { inShelfOrder, moveVisible, selectGames, types, timeRanges } from '../shared/library'
import { Account, Editor, Lookup } from './library/admin'
import { Television, CastDialog, useController } from './tv/tv'
import { Scoreboard } from './score/scoreboard'
import './style.css'
import './score/score.css'
import './score/history.css'
import './players/profiles.css'
import './library/loan.css'
import { HistoryDialog } from './score/history'

function currentPage() {
  const url = new URL(location.href)
  return url.pathname.replace(/\/$/, '') === '/score'
    ? { id: url.searchParams.get('game') || '', party: Number(url.searchParams.get('players')) || 0 }
    : null
}

const initial = {
  n: 0,
  availability: '',
  sponsors: [],
  genres: [],
  limits: [],
  q: '',
  order: 'default',
  onlyFav: false,
}
const toggle = (items, item) =>
  items.includes(item) ? items.filter((i) => i !== item) : [...items, item]
function Filter({ filters: f, patch, clear, games }) {
  return (
    <>
      <div className="filter-head">
        <b>
          <SlidersHorizontal />
          筛选条件
        </b>
        <button
          onClick={() => {
            clear()
          }}
        >
          <RotateCcw />
          重置
        </button>
      </div>
      <section>
        <h4>
          <Users />
          游戏人数
        </h4>
        <div className="counts">
          {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <button
              key={n}
              aria-pressed={f.n === n || (n === 8 && f.n > 8)}
              className={f.n === n || (n === 8 && f.n > 8) ? 'selected' : ''}
              onClick={() => {
                patch({ n: n === 8 ? Math.max(8, f.n) : n })
              }}
            >
              {!n ? '不限' : n === 8 ? '8+ 人' : n + ' 人'}
            </button>
          ))}
        </div>
        {f.n >= 8 && (
          <div className="stepper">
            <button aria-label="减少人数" disabled={f.n === 8} onClick={() => patch({ n: f.n - 1 })}>
              −
            </button>
            <span>{f.n} 人</span>
            <button aria-label="增加人数" disabled={f.n >= 999} onClick={() => patch({ n: f.n + 1 })}>
              ＋
            </button>
          </div>
        )}
      </section>
      {(f.availability || games.some((g) => g.loan)) && (
        <section>
          <h4>
            <LibraryBig />
            在架状态
          </h4>
          <div className="counts">
            {Object.entries({ '': '全部', in: '在架', out: '已借出' }).map(([value, label]) => (
              <button
                key={value}
                aria-pressed={f.availability === value}
                className={f.availability === value ? 'selected' : ''}
                onClick={() => patch({ availability: value })}
              >
                {label}
              </button>
            ))}
          </div>
        </section>
      )}
      <SponsorFilter
        games={games}
        selected={f.sponsors}
        toggle={(id) => patch({ sponsors: toggle(f.sponsors, id) })}
      />
      <section>
        <h4>
          <Shapes />
          游戏类型
        </h4>
        {types.map((t) => {
          const count = games.filter((g) => g.type === t).length
          return count || f.genres.includes(t) ? (
            <label key={t} className="check">
              <input
                type="checkbox"
                checked={f.genres.includes(t)}
                onChange={() => patch({ genres: toggle(f.genres, t) })}
              />
              {t}
              <span>{count}</span>
            </label>
          ) : null
        })}
      </section>
      <section>
        <h4>
          <Clock />
          平均时长
        </h4>
        {timeRanges.map((t, i) => (
          <label key={t} className="check">
            <input
              type="checkbox"
              checked={f.limits.includes(i)}
              onChange={() => patch({ limits: toggle(f.limits, i) })}
            />
            {t}
          </label>
        ))}
      </section>
    </>
  )
}
function Details({
  game: g,
  startScoring,
  data,
  liked,
  toggleFav,
  change,
  random,
  reroll,
  remove,
  done,
  close,
}) {
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const demo = !!data.demo
  return (
    <Dialog wide title={random ? '今天就玩这款' : '桌游详情'} onClose={close}>
      <div className="detail">
        <Cover game={g} />
        <div>
          <Tag game={g} />
          <h2>{g.name}</h2>
          {g.en && g.en !== g.name && <div className="en">{g.en}</div>}
          <Meta game={g} />
          <Rating game={g} expanded />
          {g.notes && <p>{g.notes}</p>}
          {g.savedOn && (
            <div>
              <small>
                {g.addedOn && '入库 ' + g.addedOn + ' · '}最近保存 {g.savedOn}
              </small>
            </div>
          )}
          {g.bgg && (
            <small>
              资料来自{' '}
              <a href={'https://boardgamegeek.com/boardgame/' + g.bgg} target="_blank" rel="noreferrer">
                BGG ↗
              </a>
              {g.year > 0 ? ' · ' + g.year + ' 年' : ''}
              {g.low > 0 && g.high > 0
                ? ' · 参考时长 ' + g.low + (g.low === g.high ? '' : '–' + g.high) + ' 分钟'
                : ''}
            </small>
          )}
        </div>
      </div>
      {!demo && (
        <LoanPanel
          key={g.loan?.id || 'in'}
          game={g}
          admin={data.admin}
          manage={() => change({ kind: 'players' })}
          done={done}
        />
      )}
      <div className="reviews">
        <h4>
          大家的评分 <small>{demo ? '示例数据' : g.ratings.length + ' 人'}</small>
        </h4>
        {g.ratings.length ? (
          <>
            <small>喜爱度满分 5 星。</small>
            {g.ratings.map((r) => (
              <div className="review" key={r.name}>
                <Avatar
                  player={
                    (!demo && r.playerId !== null && lookup(data.players || [], r.name, r.playerId)) || {
                      name: r.name,
                    }
                  }
                />
                <span className="review-name">{r.name}</span>
                <Stars value={r.like} /> <b>{r.like.toFixed(1)}</b>
              </div>
            ))}
          </>
        ) : (
          <small>还没有评分。管理员可以在编辑时添加你和朋友的评价。</small>
        )}
      </div>
      {error && <p className="error">{error}</p>}
      {confirm ? (
        <div className="actions">
          <strong>确定从桌游库删除？</strong>
          <button className="outline" onClick={() => setConfirm(false)}>
            取消
          </button>
          <button
            disabled={busy}
            className="danger"
            onClick={async () => {
              setBusy(true)
              try {
                await remove()
              } catch (e) {
                setError(message(e))
                setBusy(false)
              }
            }}
          >
            确认删除
          </button>
        </div>
      ) : (
        <div className="actions">
          {data.admin && !demo && !g.loan && (
            <button className="icon red" aria-label="删除桌游" onClick={() => setConfirm(true)}>
              <Trash2 />
            </button>
          )}
          <Favorite active={liked} toggle={toggleFav} label />
          <button className="outline" onClick={() => change({ kind: 'history', game: g })}>
            <History />
            战绩
          </button>
          <button className="primary" onClick={() => startScoring(g.id)}>
            <Calculator />
            计分板
          </button>
          {data.admin && (
            <button
              className="primary"
              onClick={() =>
                change({ kind: 'editor', game: demo ? { ...g, id: undefined, ratings: [] } : g })
              }
            >
              {demo ? (
                <>
                  <Plus />
                  加入我的桌游库
                </>
              ) : (
                <>
                  <PenLine />
                  编辑与评分
                </>
              )}
            </button>
          )}
          {random && (
            <button className="yellow" onClick={reroll}>
              <Dices />
              换一款
            </button>
          )}
        </div>
      )}
    </Dialog>
  )
}

function App() {
  const [scoreRoute, route] = useState(currentPage)
  const [projection, project] = useState(null)
  const [tool, projectTool] = useState(null)
  useEffect(() => {
    function pop() {
      route(currentPage())
      show(null)
      project(null)
    }
    addEventListener('popstate', pop)
    return () => removeEventListener('popstate', pop)
  }, [])
  function goScore(id = '') {
    const url = new URL('/score', location.origin)
    if (id) url.searchParams.set('game', id)
    if (filters.n) url.searchParams.set('players', filters.n)
    history.pushState({}, '', url)
    show(null)
    project(null)
    route(currentPage())
    window.scrollTo(0, 0)
  }
  function menu() {
    history.pushState({}, '', '/')
    route(null)
    project(null)
    show(null)
    window.scrollTo(0, 0)
  }
  const [data, setData] = useState(null),
    [error, setError] = useState('')
  const [fav, setFav] = useLocal('shelf.favorites', [])
  const [layout, setLayout] = useLocal('shelf.layout', 'grid')
  const [filters, set] = useState(initial),
    [modal, show] = useState(null),
    [toast, notify] = useState('')
  const input = useRef(),
    timer = useRef()
  const flash = (text) => {
    clearTimeout(timer.current)
    notify(text)
    timer.current = setTimeout(() => notify(''), 3000)
  }
  const dragging = useRef(false)
  const savingOrder = useRef(false)
  const revision = useRef(0)
  const refresh = async () => {
    const version = ++revision.current
    const d = await request('library')
    if (dragging.current || savingOrder.current || revision.current !== version) return d
    setData(d)
    setError('')
    return d
  }
  useEffect(() => {
    refresh().catch((e) => setError(message(e)))
    const reload = () => {
      if (!document.hidden) refresh().catch(() => {})
    }
    document.addEventListener('visibilitychange', reload)
    const interval = setInterval(reload, 20000)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', reload)
    }
  }, [])
  useEffect(() => {
    const key = (e) => {
      if (e.key === '/' && !scoreRoute && !modal && e.target !== input.current) {
        e.preventDefault()
        input.current?.focus()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [modal, scoreRoute])
  const patch = (p) => set((prev) => ({ ...prev, ...p }))
  const reset = () => set({ ...initial, onlyFav: filters.onlyFav, order: filters.order })
  const games = data?.games || []
  const [personal, setPersonal] = useLocal('shelf.personalOrder', [])
  const [collection, setCollection] = useLocal('shelf.collectionOrder', [])
  const [pending, setPending] = useState(null)
  const shared = data?.admin && !data.demo && !filters.onlyFav
  const localOrder = filters.onlyFav ? collection : personal
  const setOrder = filters.onlyFav ? setCollection : setPersonal
  const order = shared ? pending : localOrder
  const ordered = useMemo(() => inShelfOrder(games, order), [games, order])
  const results = useMemo(
    () => selectGames(filters.order === 'default' ? ordered : games, filters, fav, data?.players),
    [games, ordered, filters, fav, data?.players],
  )
  async function move(from, to) {
    const after = moveVisible(ordered, results, from, to)
    if (!shared) {
      setOrder(after)
      flash('已在本机保存顺序')
      return
    }
    savingOrder.current = true
    revision.current++
    setPending(after)
    try {
      await request('games/order', { before: games.map((g) => g.id), after }, 'PUT')
      setData((current) => ({ ...current, games: inShelfOrder(current.games, after) }))
      flash('已保存全家共用的默认顺序')
    } catch (e) {
      flash(message(e))
      refresh().catch(() => {})
    } finally {
      savingOrder.current = false
      setPending(null)
    }
  }
  const detail = modal?.kind === 'detail' && games.find((g) => g.id === modal.id)
  const remote = useController(results, detail, flash, projection, tool)
  if (scoreRoute && (!scoreRoute.id || data || error)) {
    const game = games.find((g) => g.id === scoreRoute.id)
    return (
      <Profiles.Provider value={data?.players || []}>
        <Scoreboard
          key={scoreRoute.id}
          game={game}
          gameId={scoreRoute.id}
          games={games}
          party={scoreRoute.party}
          onGame={goScore}
          back={menu}
          projectScore={project}
          projectTool={projectTool}
          connected={remote.connected}
          cast={data ? () => show({ kind: 'cast' }) : null}
        />
        {modal?.kind === 'cast' && data && (
          <CastDialog data={data} remote={remote} close={() => show(null)} />
        )}
        {toast && (
          <div className="toast" role="status">
            {toast}
          </div>
        )}
      </Profiles.Provider>
    )
  }
  if (!data)
    return (
      <div className="loading">
        <Logo />
        {error ? (
          <>
            {error}
            <button className="outline" onClick={() => location.reload()}>
              刷新
            </button>
          </>
        ) : (
          '正在打开半日闲…'
        )}
      </div>
    )
  const { admin, demo } = data
  const { onlyFav } = filters
  const available = results.filter((g) => !g.loan)
  const choose = (id) => {
    let options = available.filter((g) => g.id !== id)
    if (!options.length) options = available
    if (options.length)
      show({ kind: 'detail', random: true, id: options[Math.floor(Math.random() * options.length)].id })
  }
  const close = () => show(null)
  const open = (kind) => show({ kind })
  const done = async (text) => {
    await refresh()
    close()
    if (text) flash(text)
  }
  const changeFav = (id) => {
    setFav((prev) => toggle(prev, id))
    flash(fav.includes(id) ? '已取消收藏' : '已收藏到此设备')
  }
  const filterProps = {
    filters,
    patch,
    clear: reset,
    games: onlyFav ? games.filter((g) => fav.includes(g.id)) : games,
  }
  const filtered = !!(
    filters.n ||
    filters.availability ||
    filters.sponsors.length ||
    filters.genres.length ||
    filters.limits.length ||
    filters.q
  )
  function resultTitle() {
    if (filters.availability === 'out') return '已借出'
    if (filters.availability === 'in') return '在架桌游'
    if (onlyFav) return '已收藏'
    if (filters.n) return filters.n + (available.length === results.length ? ' 人可玩' : ' 人桌游')
    return filtered ? '筛选结果' : '全部桌游'
  }
  const tab = (b, label, icon) => (
    <button className={onlyFav === b ? 'current' : ''} onClick={() => set({ ...initial, onlyFav: b })}>
      {icon}
      {label}
    </button>
  )
  return (
    <Profiles.Provider value={data.players || []}>
      <header>
        <div className="wrap top">
          <Logo />
          <nav>
            {tab(false, '桌游库', <LibraryBig />)}
            {tab(true, '我的收藏', <Heart />)}
            <button onClick={() => goScore()}>
              <Calculator />
              计分板
            </button>
            <button onClick={() => open('history')}>
              <History />
              战绩
            </button>
          </nav>
          <div className="right">
            <SearchBar
              inputRef={input}
              placeholder="搜桌游或玩家"
              value={filters.q}
              onChange={(q) => patch({ q })}
            />
            <button
              className={'cast' + (remote.connected ? ' on' : '')}
              onClick={() => open('cast')}
              aria-label="电视模式"
            >
              <Cast />
              <span>{remote.connected ? '投屏中' : '电视模式'}</span>
            </button>
            <button
              className="account"
              aria-label={admin ? '管理半日闲' : '管理员登录'}
              onClick={() => open('account')}
            >
              <span className="avatar">
                <UserRound />
              </span>
              <span>{admin ? '管理半日闲' : '管理员登录'}</span>
              {admin && <ChevronDown />}
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        <div className="hero">
          <div>
            <h1>
              {onlyFav ? '我的收藏' : '今天玩什么？'}
              <svg width="35" height="36" aria-hidden="true" viewBox="0 0 35 36">
                <path
                  d="M3 15 8 3M12 21 26 10M17 29l13-1"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                />
              </svg>
            </h1>
            <p>
              {onlyFav ? (
                '收藏保存在这台设备上，随时回来挑一款。'
              ) : (
                <>
                  选好人数，
                  <br className="mobile-break" />
                  找一款大家都喜欢的桌游。
                </>
              )}
            </p>
            <button className="yellow" disabled={!available.length} onClick={() => choose()}>
              <Dices />
              {results.length && !available.length ? '暂无在架桌游' : '随机选一款'}
            </button>
          </div>
        </div>
        <div className="body">
          <aside>
            <Filter {...filterProps} />
          </aside>
          <div className="shelf">
            <div className="toolbar">
              <h2>
                {resultTitle()}
                <span>{results.length}</span>
              </h2>
              {demo && !onlyFav && (
                <button className="demo" title="查看示例说明" onClick={() => open('demo')}>
                  示例库
                  <Info />
                </button>
              )}
              <div className="tools">
                {admin && (
                  <button className="primary add" onClick={() => open('lookup')}>
                    <Plus />
                    添加桌游
                  </button>
                )}
                <button
                  className={'outline mobile-filter' + (filtered ? ' on' : '')}
                  onClick={() => open('filter')}
                >
                  <SlidersHorizontal />
                  筛选
                </button>
                <label className="sort">
                  <ArrowDownWideNarrow />
                  <select
                    aria-label="排序方式"
                    value={filters.order}
                    onChange={(e) => patch({ order: e.target.value })}
                  >
                    <option value="default">默认排序</option>
                    <option value="like">喜爱度优先</option>
                    <option value="time">时长从短到长</option>
                    <option value="name">名称排序</option>
                  </select>
                  <ChevronDown />
                </label>
                <div className="layout">
                  {['grid', 'list'].map((l, i) => (
                    <button
                      aria-label={i ? '列表视图' : '网格视图'}
                      key={l}
                      className={layout === l ? 'active' : ''}
                      onClick={() => setLayout(l)}
                    >
                      {i ? <List /> : <LayoutGrid />}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            {results.length ? (
              <Shelf
                games={results}
                layout={layout}
                fav={fav}
                toggle={changeFav}
                open={(id) => show({ kind: 'detail', id })}
                move={move}
                busy={dragging}
                saving={!!pending}
                scope={filters.order !== 'default' ? '' : shared ? '全家共享' : '仅本机'}
                reset={!shared && localOrder.length ? () => setOrder([]) : null}
              />
            ) : (
              <div className="empty">
                {onlyFav && !filtered ? <Heart /> : <LibraryBig />}
                <h3>{filtered ? '没有符合条件的桌游' : onlyFav ? '还没有收藏' : '桌游库还是空的'}</h3>
                {filtered ? (
                  <button className="outline" onClick={reset}>
                    清空筛选条件
                  </button>
                ) : onlyFav ? (
                  <button className="outline" onClick={() => patch({ onlyFav: false })}>
                    去桌游库挑一挑
                  </button>
                ) : (
                  <button className="primary" onClick={() => open(admin ? 'lookup' : 'account')}>
                    {admin ? '添加第一款桌游' : '管理员登录后添加'}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
        <footer>
          半日闲 · {games.length} 款{demo ? '示例' : ''}桌游{' '}
          <button onClick={() => open('about')}>数据来源与说明</button>
        </footer>
      </main>
      {modal?.kind === 'history' && <HistoryDialog game={modal.game} close={close} />}
      {modal?.kind === 'filter' && (
        <Dialog title="筛选桌游" kind="filter-dialog" onClose={close}>
          <Filter {...filterProps} />
          <div className="actions">
            <button className="primary" onClick={close}>
              查看 {results.length} 款桌游
            </button>
          </div>
        </Dialog>
      )}
      {modal?.kind === 'account' && (
        <Account
          players={() => open('players')}
          data={data}
          close={close}
          done={done}
          add={() => open('lookup')}
        />
      )}
      {modal?.kind === 'players' && admin && (
        <PlayerAdmin games={games} refresh={refresh} close={close} />
      )}
      {modal?.kind === 'demo' && (
        <Dialog title="这是示例库" onClose={close}>
          <p>用这 24 款桌游体验筛选和收藏。示例评分是虚构的，不会计入家庭评分。</p>
          <p>管理员可以搜索添加桌游，也可以点开示例直接加入。保存第一款后，菜单只展示自家桌游。</p>
          <div className="actions">
            <button className="primary" onClick={() => open(admin ? 'lookup' : 'account')}>
              {admin ? '添加桌游' : '管理员登录'}
            </button>
          </div>
        </Dialog>
      )}
      {modal?.kind === 'about' && (
        <Dialog title="数据来源与说明" onClose={close}>
          <p>
            本地资料库包含 {data.count.toLocaleString()} 款桌游，来自 Sylvain Ballerini 整理的{' '}
            <a
              href="https://www.kaggle.com/datasets/sylvainballerini/bgg-data-full"
              target="_blank"
              rel="noreferrer"
            >
              BoardGameGeek 数据集
            </a>
            （2026 年 9 月）。索引提取并简化了字段，中文别名及分类由本站整理，按{' '}
            <a
              href="https://creativecommons.org/licenses/by-nc-sa/4.0/"
              target="_blank"
              rel="noreferrer"
            >
              CC BY-NC-SA 4.0
            </a>{' '}
            共享。
          </p>
          <p>默认时长按参考区间中点估算，可编辑。喜爱度取所有评分人的平均值。</p>
          <p>
            封面版权归各自权利人，示例图来自{' '}
            <a
              href="https://www.kaggle.com/datasets/threnjen/board-games-database-from-boardgamegeek"
              target="_blank"
              rel="noreferrer"
            >
              BGG 图像索引
            </a>
            。仅供家庭非商业使用。
          </p>
        </Dialog>
      )}
      {modal?.kind === 'lookup' && (
        <Lookup
          finish={async (text) => {
            await done(text)
            set(initial)
          }}
          data={data}
          close={close}
          edit={(game, q) => show({ kind: 'editor', game, q })}
          query={modal.q}
        />
      )}
      {modal?.kind === 'editor' && (
        <Editor
          game={modal.game}
          close={close}
          back={modal.q !== undefined ? () => show({ kind: 'lookup', q: modal.q }) : null}
          done={async (text) => {
            await done(text)
            set(initial)
          }}
        />
      )}
      {detail && (
        <Details
          key={detail.id}
          startScoring={goScore}
          game={detail}
          data={data}
          liked={fav.includes(detail.id)}
          toggleFav={() => changeFav(detail.id)}
          change={show}
          random={modal.random && !detail.loan && available.length > 1}
          done={done}
          reroll={() => choose(detail.id)}
          remove={async () => {
            await request('games/' + detail.id, {}, 'DELETE')
            await done('已从桌游库删除')
          }}
          close={close}
        />
      )}
      {modal?.kind === 'cast' && <CastDialog data={data} remote={remote} close={close} />}
      {remote.connected && (
        <div className="remote">
          <Cast />
          投屏中
          <button aria-label="电视上一页" disabled={!remote.page} onClick={() => remote.move(-1)}>
            <ChevronLeft />
          </button>
          {remote.page + 1} / {remote.pages}
          <button
            aria-label="电视下一页"
            disabled={remote.page + 1 >= remote.pages}
            onClick={() => remote.move(1)}
          >
            <ChevronRight />
          </button>
          <button onClick={remote.stop}>断开</button>
        </div>
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </Profiles.Provider>
  )
}
createRoot(document.getElementById('root')).render(
  location.protocol === 'file:' ? (
    <Scoreboard offline />
  ) : location.pathname.replace(/\/$/, '') === '/tv' ? (
    <Television />
  ) : (
    <App />
  ),
)
