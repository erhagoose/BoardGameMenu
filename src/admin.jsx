import { PlayerSelect } from './player-select'
import { Devices } from './family'
import React, { useState, useEffect, useRef } from 'react'
import {
  Plus,
  Trash2,
  ShieldCheck,
  Users,
  ImagePlus,
  ChevronDown,
  ChevronRight,
  LogOut,
  Download,
  Upload,
  KeyRound,
  ArrowLeft,
  UserRoundPlus,
  LibraryBig,
  EyeOff,
  Eye,
} from 'lucide-react'
import { request, message, Dialog, SearchBar, Submit, Cover, QR, address } from './common'
import { GameRules, numericRules } from './rules'
import { Batch } from './batch'
import { types, players } from '../shared'

function useAction() {
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  async function run(fn) {
    setBusy(true)
    setError('')
    try {
      await fn()
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  return {
    run,
    busy,
    setError,
    warning: error && (
      <p role="alert" className="error">
        {error}
      </p>
    ),
  }
}
export function Account({ data, close, done, add, players }) {
  const [change, setChange] = useState(false),
    [restore, setRestore] = useState(null),
    [visible, toggle] = useState(false)
  const { run, busy, warning, setError } = useAction()
  const { admin, setup, local, demo } = data
  const label = change ? '修改家庭密码' : setup ? '设置管理员密码' : '管理员登录'
  const input = useRef()
  const [devices, manage] = useState(false)
  if (devices && admin) return <Devices close={close} />
  if (!admin || change)
    return (
      <Dialog title={label} onClose={close}>
        {setup && !local ? (
          <p>
            还未设置密码。请在运行服务的电脑上打开 http://localhost:{location.port}
            ，点击「管理员登录」创建密码，再回到这里刷新登录。
          </p>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const fd = new FormData(e.currentTarget),
                password = fd.get('password')
              if ((setup || change) && password !== fd.get('repeat')) return setError('两次密码不一致')
              run(async () => {
                await request(change ? 'password' : 'login', { password, setup })
                await done(change ? '密码已更新，请重新登录' : '已进入管理员模式')
              })
            }}
          >
            <p>
              {change
                ? '修改后所有已登录设备会退出登录。'
                : setup
                  ? '首次使用，请为家人设置一个共享密码。此密码只保存在本机服务中。'
                  : '输入家庭密码，管理桌游和大家的评分。'}
            </p>
            <label>
              家庭密码
              <div className="pass">
                <input
                  data-focus
                  name="password"
                  minLength="8"
                  maxLength="128"
                  placeholder="至少 8 个字符"
                  type={visible ? 'text' : 'password'}
                  autoComplete={change || setup ? 'new-password' : 'current-password'}
                  required
                />
                <button type="button" aria-label="切换密码显示" onClick={() => toggle(!visible)}>
                  {visible ? <EyeOff /> : <Eye />}
                </button>
              </div>
            </label>
            {(change || setup) && (
              <label>
                确认密码
                <input
                  name="repeat"
                  type="password"
                  required
                  autoComplete="new-password"
                  placeholder="再次输入密码"
                />
              </label>
            )}
            {warning}
            <div className="actions">
              <button type="button" className="outline" onClick={close}>
                取消
              </button>
              <Submit busy={busy}>{change ? '确认修改' : setup ? '设置并登录' : '登录'}</Submit>
            </div>
          </form>
        )}
      </Dialog>
    )
  return (
    <Dialog title="管理桌游柜" onClose={close}>
      {restore ? (
        <>
          <h3>用备份替换当前藏库？</h3>
          <p>
            将恢复 {restore.games.length} 款桌游，当前游戏和评分会被覆盖。
            {restore.version === 2 && '玩家档案和头像也会替换。'}建议先
            <a href="/api/backup" download>
              下载当前备份
            </a>
            。
          </p>
          {warning}
          <div className="actions">
            <button className="outline" onClick={() => setRestore(null)}>
              取消
            </button>
            <button
              className="danger"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await request('restore', restore)
                  await done('已恢复桌游柜')
                })
              }
            >
              确认替换
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="menu">
            <button onClick={players}>
              <Users />
              玩家管理
              <ChevronRight />
            </button>
            <button onClick={() => manage(true)}>
              <ShieldCheck />
              计分设备
              <ChevronRight />
            </button>
            <button onClick={add}>
              <Plus />
              添加桌游
              <ChevronRight />
            </button>
            {(demo || !data.games.length) && (
              <button
                onClick={() =>
                  run(async () => {
                    await request('demo', { show: !demo })
                    await done()
                  })
                }
              >
                <LibraryBig />
                {demo ? '隐藏示例，使用空白桌游柜' : '查看示例库'}
              </button>
            )}
            {((!demo && data.games.length > 0) || data.players?.length > 0) && (
              <a download href="/api/backup">
                <Download />
                备份桌游、评分和玩家
              </a>
            )}
            <button onClick={() => input.current.click()}>
              <Upload />
              从备份恢复
            </button>
            <input
              ref={input}
              type="file"
              hidden
              accept=".json"
              onChange={(e) => {
                const file = e.target.files[0]
                e.target.value = ''
                if (file)
                  run(async () => {
                    let d
                    try {
                      d = JSON.parse(await file.text())
                    } catch {}
                    if (
                      ![1, 2].includes(d?.version) ||
                      !Array.isArray(d.games) ||
                      (!d.games.length && !d.players?.length)
                    )
                      throw Error('请选择有效的桌游柜 JSON 备份')
                    setRestore(d)
                  })
              }}
            />
            <button onClick={() => setChange(true)}>
              <KeyRound />
              修改密码
            </button>
            <button
              onClick={() =>
                run(async () => {
                  await request('logout', {})
                  await done('已退出管理员模式')
                })
              }
            >
              <LogOut />
              退出登录
            </button>
          </div>
          {warning}
          <div className="qrRow">
            <QR url={address(data)} />
            <div>
              <strong>分享家庭菜单</strong>
              <p>连接同一 Wi-Fi 后，用手机扫码打开。</p>
              <small>{address(data)}</small>
            </div>
          </div>
        </>
      )}
    </Dialog>
  )
}
export function Lookup({ data, close, edit, finish, query = '' }) {
  const [bulk, setBulk] = useState(false),
    [q, set] = useState(query),
    [rows, update] = useState(null),
    [error, setError] = useState('')
  useEffect(() => {
    update(null)
    setError('')
    let live = true
    if (!q.trim()) return
    const timer = setTimeout(
      () =>
        request('search?q=' + encodeURIComponent(q.trim()))
          .then((r) => {
            if (live) update(r)
          })
          .catch((e) => {
            if (live) setError(message(e))
          }),
      230,
    )
    return () => {
      clearTimeout(timer)
      live = false
    }
  }, [q])
  if (bulk) return <Batch data={data} finish={finish} close={close} back={() => setBulk(false)} />
  return (
    <Dialog title="添加桌游" onClose={close} kind="lookup">
      <SearchBar autoFocus value={q} onChange={set} placeholder="输入中文名、英文名或 BGG 编号" />
      <div className="hits">
        {error ? (
          <p className="error">{error}</p>
        ) : !q.trim() ? (
          <>
            <p>
              本地可查 {data.count.toLocaleString()} 款桌游。部分游戏支持中文名，找不到时请试试英文原名。
            </p>
            <h4>试试搜索</h4>
            <div className="suggestions">
              {['璀璨宝石', '阿瓦隆', '卡坦岛', '花砖物语', '三国杀', 'Wingspan'].map((s) => (
                <button className="outline" key={s} onClick={() => set(s)}>
                  {s}
                </button>
              ))}
            </div>
          </>
        ) : !rows ? (
          <p>正在查询…</p>
        ) : !rows.length ? (
          <p>没找到相关桌游，试试英文原名或手动添加。</p>
        ) : (
          rows.map((g) => {
            const exists = !data.demo && data.games.some((r) => g.bgg === r.bgg)
            return (
              <button key={g.bgg} className="hit" disabled={exists} onClick={() => edit(g, q)}>
                <div>
                  <b>{g.name}</b>
                  {g.name !== g.en && <small>{g.en}</small>}
                  <small>
                    {[
                      g.year || '',
                      g.type,
                      g.min && g.max ? players(g) : '人数待补充',
                      g.minutes ? g.minutes + ' 分钟' : '时长待补充',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </small>
                </div>
                {exists ? <small>已在柜中</small> : <ChevronRight />}
              </button>
            )
          })
        )}
      </div>
      <div className="actions">
        <button className="outline" onClick={() => setBulk(true)}>
          <LibraryBig />
          批量添加
        </button>
        <button
          className="outline"
          onClick={() =>
            edit(
              {
                name: q.trim(),
                min: '',
                max: '',
                type: '策略',
                minutes: '',
                notes: '',
                ratings: [],
                cover: '',
              },
              q,
            )
          }
        >
          <Plus />
          手动添加
        </button>
      </div>
    </Dialog>
  )
}

export function Editor({ game, close, done, back }) {
  const [g, set] = useState(() => ({
    ...game,
    min: game.min || '',
    max: game.max || '',
    minutes: game.minutes || '',
  }))
  const { warning, run, busy, setError } = useAction(),
    picker = useRef()
  const patch = (values) => set((old) => ({ ...old, ...values }))
  const lastScore = useRef(null)
  const adding = useRef(false)
  useEffect(() => {
    if (!adding.current) return
    adding.current = false
    const field = lastScore.current
    field.focus({ preventScroll: true })
    field.select()
    field.scrollIntoView({ block: 'center' })
  }, [g.ratings.length])
  const rate = (i, v) => patch({ ratings: g.ratings.map((r, j) => (i === j ? { ...r, ...v } : r)) })
  const number = (key, label, max) => (
    <label>
      {label}
      <input
        type="number"
        required
        min={1}
        max={max}
        value={g[key]}
        onChange={(e) => patch({ [key]: e.target.value })}
      />
    </label>
  )
  const read = (file) => {
    if (!file) return
    if (file.size > 8 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
      return setError('请选择 8 MB 以内的 JPG、PNG 或 WebP')
    const reader = new FileReader()
    reader.onload = () => {
      patch({ cover: reader.result })
      setError('')
    }
    reader.readAsDataURL(file)
  }
  return (
    <Dialog title={g.id ? '编辑桌游' : '确认桌游资料'} wide onClose={close} kind="editor">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          run(async () => {
            const body = {
              ...g,
              min: +g.min,
              max: +g.max,
              minutes: +g.minutes,
              scoring: g.scoring ? numericRules(g.scoring) : null,
              ratings: g.ratings.map((r) => ({ ...r, like: +r.like })),
            }
            const saved = await request(g.id ? 'games/' + g.id : 'games', body, g.id ? 'PUT' : 'POST')
            await done(
              g.cover && !saved.cover
                ? '资料已保存，封面下载失败，可稍后编辑补充'
                : g.id
                  ? '修改已保存'
                  : '已加入桌游柜',
            )
          })
        }}
      >
        <div className="edit-top">
          <div>
            <Cover game={g} />
            <input
              ref={picker}
              hidden
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => read(e.target.files[0])}
            />
            <button type="button" className="cover-btn" onClick={() => picker.current.click()}>
              <ImagePlus />
              {g.cover ? '更换封面' : '上传封面'}
            </button>
            {g.bgg && !g.cover && (
              <button
                type="button"
                className="cover-btn"
                onClick={() => patch({ cover: '/api/cover/' + g.bgg })}
              >
                获取在线封面
              </button>
            )}
          </div>
          <div>
            <label>
              桌游名称
              <input
                required
                data-focus
                maxLength={250}
                value={g.name}
                onChange={(e) => patch({ name: e.target.value })}
              />
            </label>
            <div className="two">
              <label>
                英文名或别名
                <input
                  maxLength={300}
                  value={g.en || ''}
                  onChange={(e) => patch({ en: e.target.value })}
                />
              </label>
              <label>
                游戏类型
                <span className="type-select">
                  <select value={g.type} onChange={(e) => patch({ type: e.target.value })}>
                    {types.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                  <ChevronDown aria-hidden="true" />
                </span>
              </label>
            </div>
            <div className="three">
              {number('min', '最少人数', 999)}
              {number('max', '最多人数', 999)}
              {number('minutes', '时长（分）', 10080)}
            </div>
            {g.bgg && (
              <small>
                BGG #{g.bgg}
                {g.low && g.high
                  ? ' · 参考 ' + g.low + (g.low === g.high ? '' : '–' + g.high) + ' 分钟'
                  : ''}{' '}
                · 可按实际体验调整
              </small>
            )}
          </div>
        </div>
        <PlayerSelect
          sponsor
          name={g.sponsor}
          id={g.sponsorId}
          onPick={(p) => patch({ sponsor: p.name, sponsorId: p.id })}
        />
        <label>
          玩法简介或备注
          <textarea
            rows={2}
            maxLength="3000"
            placeholder="选填，例如适合新手、扩展放在哪里…"
            value={g.notes}
            onChange={(e) => patch({ notes: e.target.value })}
          />
        </label>
        <GameRules game={g} update={(scoring) => patch({ scoring })} />
        <div className="rateHeader">
          <b>大家的评分</b>
          <PlayerSelect
            ratings={g.ratings}
            onPick={(p) => {
              adding.current = true
              patch({ ratings: [...g.ratings, { name: p.name, playerId: p.id ?? null, like: 5 }] })
            }}
          >
            <UserRoundPlus />
            添加评分
          </PlayerSelect>
        </div>
        <small>按人记录喜爱度（1–5 分），未评分时无需添加。</small>
        {g.ratings.map((r, i) => (
          <div className="rateRow" key={i}>
            <PlayerSelect
              name={r.name}
              id={r.playerId}
              ratings={g.ratings.filter((_, j) => j !== i)}
              onPick={(p) => rate(i, { name: p.name, playerId: p.id ?? null })}
            />
            <label>
              喜爱度
              <input
                required
                min={1}
                max={5}
                ref={i === g.ratings.length - 1 ? lastScore : null}
                step=".1"
                type="number"
                value={r.like}
                onChange={(e) => rate(i, { like: e.target.value })}
              />
            </label>
            <button
              className="icon red"
              aria-label="移除评分"
              type="button"
              onClick={() => patch({ ratings: g.ratings.filter((_, j) => i !== j) })}
            >
              <Trash2 />
            </button>
          </div>
        ))}
        {warning}
        <div className="actions">
          {back && (
            <button type="button" className="back" onClick={back}>
              <ArrowLeft />
              返回搜索
            </button>
          )}
          <button className="outline" type="button" onClick={close}>
            取消
          </button>
          <Submit busy={busy}>{busy ? '保存中…' : g.id ? '保存修改' : '确认入库'}</Submit>
        </div>
      </form>
    </Dialog>
  )
}
