import { useTVSound, SoundButton } from './tv-sound'
import { ToolTV } from '../tools/table-tools'
import { Profiles } from '../players/profiles'
import { LoanInfo } from '../library/loan'
import React, { useEffect, useRef, useState } from 'react'
import { Cast, Expand, Monitor, ChevronLeft, ChevronRight, Minimize, X } from 'lucide-react'
import {
  Dialog,
  Logo,
  Card,
  request,
  message,
  address,
  QR,
  Tag,
  Rating,
  Meta,
  Cover,
  Submit,
} from '../common'

import { ScoreTV, Scoreboard } from '../score/scoreboard'
import { version } from '../../../package.json'

const tvPath = '/tv?v=' + version

export function useController(games, detail, flash, score, tool) {
  const [link, setLink] = useState(null),
    [index, setIndex] = useState(0)
  const seq = useRef(0)
  const ids = games.map((g) => g.id),
    idsKey = ids.join(','),
    pages = Math.max(1, Math.ceil(ids.length / 8))
  const page = Math.min(index, pages - 1)
  async function pair(code) {
    const { control } = await request('tv/' + code + '/pair', {})
    setLink({ code, key: control })
    flash('已连接电视')
  }
  function stop() {
    if (link) request('tv/' + link.code + '/disconnect', link).catch(() => {})
    setLink(null)
  }
  useEffect(() => {
    const url = new URL(location.href)
    const code = url.searchParams.get('pair')
    if (code && /^\d{6}$/.test(code)) {
      history.replaceState(null, '', '/')
      pair(code).catch((e) => flash(message(e)))
    }
  }, [])
  useEffect(() => {
    setIndex(0)
  }, [idsKey])
  useEffect(() => {
    if (!link) return
    const end = () => {
      fetch('/api/tv/' + link.code + '/disconnect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(link),
        keepalive: true,
      }).catch(() => {})
      setLink(null)
    }
    window.addEventListener('pagehide', end)
    return () => window.removeEventListener('pagehide', end)
  }, [link])
  useEffect(() => {
    if (!link) return
    let live = true
    const send = () =>
      request('tv/' + link.code + '/send', {
        ...link,
        ids,
        page,
        detail: detail?.id,
        score,
        tool: tool?.kind === 'dice' && Date.now() - tool.at > 2000 ? { ...tool, animate: false } : tool,
        sentAt: Date.now(),
        rev: ++seq.current,
      }).catch((e) => {
        if (live) {
          setLink(null)
          flash(message(e))
        }
      })
    send()
    const id = setInterval(send, 12000)
    return () => {
      live = false
      clearInterval(id)
    }
  }, [link, page, idsKey, detail?.id, score, tool])
  return { page, pages, move: (n) => setIndex(page + n), pair, connected: !!link, stop }
}
export function CastDialog({ data, close, remote }) {
  const [code, setCode] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const url = address(data) + tvPath
  return (
    <Dialog title="电视模式" onClose={close}>
      {remote.connected ? (
        <>
          <p>电视正在同步菜单、已保存的分数或打开的骰子与计时器。</p>
          <button
            className="outline"
            onClick={() => {
              remote.stop()
              close()
            }}
          >
            断开连接
          </button>
        </>
      ) : (
        <>
          <div className="qrRow">
            <QR url={url} />
            <div>
              <strong>在电视上打开</strong>
              <p>连接同一 Wi-Fi，在电视浏览器输入</p>
              <a href={tvPath} target="_blank" rel="noreferrer">
                {url}
              </a>
            </div>
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              setBusy(true)
              try {
                await remote.pair(code)
                close()
              } catch (e) {
                setError(message(e))
                setBusy(false)
              }
            }}
          >
            <p>输入电视右上角的 6 位配对码，即可用本设备选游戏、翻页或展示详情。</p>
            <div className="pair">
              <input
                required
                placeholder="6 位配对码"
                inputMode="numeric"
                aria-label="配对码"
                maxLength="6"
                pattern="[0-9]{6}"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              />
              <Submit busy={busy}>
                <Cast />
                连接电视
              </Submit>
            </div>
            {error && <p className="error">{error}</p>}
          </form>
        </>
      )}
      <hr />
      <strong>使用系统投屏</strong>
      <p>也可以用 AirPlay 屏幕镜像或浏览器的投放功能，将本机画面投到电视。</p>
      <a className="outline" href={tvPath} target="_blank" rel="noreferrer">
        <Monitor />
        打开大屏菜单
      </a>
    </Dialog>
  )
}
// Vite fingerprints both assets. Check the entry page even when only the CSS changed.
function buildId(doc) {
  const script = doc.querySelector('script[type="module"][src]')?.getAttribute('src')
  const style = doc.querySelector('link[rel="stylesheet"]')?.getAttribute('href')
  if (!script || !style) return null
  return [script, style].map((path) => path.split('/').pop()).join('-')
}

function useTVUpdate(idle) {
  const [updateURL, setUpdateURL] = useState('')
  useEffect(() => {
    const current = buildId(document)
    if (!current) return
    let busy = false
    const controller = new AbortController()
    async function check() {
      if (busy || document.hidden) return
      busy = true
      try {
        const res = await fetch('/tv?check=' + Date.now(), {
          cache: 'no-store',
          signal: controller.signal,
        })
        if (!res.ok) return
        const latest = buildId(new DOMParser().parseFromString(await res.text(), 'text/html'))
        if (!latest) return
        const url = new URL(location.href)
        url.searchParams.set('build', latest)
        setUpdateURL(latest !== current && url.href !== location.href ? url.href : '')
      } catch {
        // Keep the open menu usable during a rebuild or a network outage.
      } finally {
        busy = false
      }
    }
    check()
    const interval = setInterval(check, 60000)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('pageshow', check)
    return () => {
      controller.abort()
      clearInterval(interval)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('pageshow', check)
    }
  }, [])
  useEffect(() => {
    if (!idle || !updateURL) return
    let timeout
    const postpone = () => {
      clearTimeout(timeout)
      if (!document.hidden) timeout = setTimeout(() => location.replace(updateURL), 15000)
    }
    postpone()
    const events = ['keydown', 'pointerdown', 'visibilitychange']
    events.forEach((event) => document.addEventListener(event, postpone))
    return () => {
      clearTimeout(timeout)
      events.forEach((event) => document.removeEventListener(event, postpone))
    }
  }, [idle, updateURL])
  return updateURL
}

export function Television() {
  const [data, set] = useState(null),
    [room, update] = useState(null),
    [state, sync] = useState(null),
    [connected, setConnected] = useState(false),
    [scoreId, scoreGame] = useState(null),
    [selection, select] = useState(null),
    [page, go] = useState(0),
    [full, setFull] = useState(false),
    [error, alert] = useState('')
  const sound = useTVSound(state)
  const active = useRef(null)
  const fullscreenButton = useRef(null)
  const previousControl = useRef(null)
  const updateURL = useTVUpdate(
    !!data && !error && !connected && !full && !selection && scoreId === null,
  )
  useEffect(() => {
    let ended = false,
      timeout,
      room,
      lastRead = 0,
      roster = ''
    async function tick() {
      try {
        if (!room) {
          room = await request('tv', {})
          if (!ended) update(room)
        }
        const resp = await request('tv/' + room.code + '/read', { key: room.viewer })
        if (ended) return
        setConnected(resp.connected)
        const score = resp.state?.score
        const players = score ? JSON.stringify(score.playerIds || score.names) : ''
        if (
          !lastRead ||
          (players && players !== roster) ||
          Date.now() - lastRead > 15000 ||
          resp.state?.ids.some((id) => !active.current?.ids.has(id))
        ) {
          const d = await request('library')
          if (ended) return
          active.current = { ids: new Set(d.games.map((g) => g.id)) }
          set(d)
          lastRead = Date.now()
        }
        roster = players
        const timer = resp.state?.score?.timer
        if (timer?.deadline) timer.deadline += Date.now() - resp.serverTime
        const clock = resp.state?.tool
        if (clock?.kind === 'clock' && clock.started) clock.started += Date.now() - resp.serverTime
        sync(resp.state || null)
        if (resp.connected) {
          select(null)
          scoreGame(null)
        }
        alert('')
      } catch (e) {
        alert('连接中断，正在重试…')
        if (!(e instanceof TypeError)) room = null
      }
      if (!ended) timeout = setTimeout(tick, 900)
    }
    tick()
    const exit = () => {
      if (room)
        fetch('/api/tv/' + room.code + '/exit', {
          method: 'POST',
          keepalive: true,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key: room.viewer }),
        }).catch(() => {})
    }
    const resize = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', resize)
    window.addEventListener('pagehide', exit)
    return () => {
      ended = true
      clearTimeout(timeout)
      exit()
      document.removeEventListener('fullscreenchange', resize)
      window.removeEventListener('pagehide', exit)
    }
  }, [])
  const games = data?.games || [],
    map = new Map(games.map((g) => [g.id, g]))
  const shown = state ? state.ids.map((id) => map.get(id)).filter(Boolean) : games
  const max = Math.max(1, Math.ceil(shown.length / 8))
  const index = Math.min(max - 1, state ? state.page : page)
  const detail = map.get(state ? state.detail : selection)
  const visible = shown.slice(index * 8, index * 8 + 8)
  useEffect(() => {
    const key = (e) => {
      if (scoreId !== null && !state) return
      const focused = document.activeElement
      const inHeader = focused.closest('.tvHead')
      const arrow = e.key.startsWith('Arrow')
      const back = e.key === 'Escape' || e.key === 'Backspace'
      if (inHeader && (arrow || back)) {
        e.preventDefault()
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          const buttons = Array.from(inHeader.querySelectorAll('button, a[href]'))
          const direction = e.key === 'ArrowLeft' ? -1 : 1
          buttons[buttons.indexOf(focused) + direction]?.focus()
        } else if (!state && (e.key === 'ArrowDown' || back)) {
          const target = previousControl.current
          if (target?.isConnected) target.focus()
          else document.querySelector('.tvDetail button, .tvGrid .titleline button')?.focus()
        }
        return
      }
      const cards = Array.from(document.querySelectorAll('.tvGrid .titleline button'))
      const pos = cards.indexOf(focused)
      // The phone controls the content when paired, but the TV still owns its toolbar.
      if (arrow && (state || (!detail && !cards.length) || (e.key === 'ArrowUp' && pos < 4))) {
        e.preventDefault()
        previousControl.current = !state && (pos >= 0 || focused.closest('.tv-actions')) ? focused : null
        fullscreenButton.current?.focus()
        return
      }
      if (state) return
      if (back) {
        e.preventDefault()
        select(null)
        return
      }
      if (detail) {
        if (arrow) {
          e.preventDefault()
          const controls = Array.from(document.querySelectorAll('.tvDetail button'))
          controls.find((el) => el !== document.activeElement)?.focus()
        }
        return
      }
      const step = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: -4, ArrowDown: 4 }[e.key]
      if (!step) return
      e.preventDefault()
      const next = pos < 0 ? 0 : pos + step
      if (cards[next]) cards[next].focus()
      else if (index + Math.sign(step) >= 0 && index + Math.sign(step) < max) {
        go(index + Math.sign(step))
        setTimeout(() => {
          const els = document.querySelectorAll('.tv .titleline button')
          els[step > 0 ? 0 : els.length - 1]?.focus()
        }, 50)
      }
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [index, max, state, detail, scoreId])
  if (scoreId !== null && !state)
    return (
      <Profiles.Provider value={data?.players || []}>
        <Scoreboard
          tvMode
          tvSound={sound}
          key={scoreId}
          gameId={scoreId}
          game={map.get(scoreId)}
          games={games}
          onGame={scoreGame}
          back={() => scoreGame(null)}
        />
      </Profiles.Provider>
    )
  const expand = async () => {
    try {
      if (full) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      window.alert('浏览器不支持全屏，请使用系统全屏模式。')
    }
  }
  return (
    <Profiles.Provider value={data?.players || []}>
      <div className="tv">
        <div className="tvHead">
          <Logo />
          {data?.demo && !state?.score && <span>示例库</span>}
          <div className="tvLink">
            {error ||
              (state ? (
                <>
                  <Cast />
                  已连接遥控器
                </>
              ) : (
                room &&
                data && (
                  <>
                    <div>
                      扫码遥控 · 配对码<b>{room.code}</b>
                    </div>
                    <QR url={address(data) + '/?pair=' + room.code} />
                  </>
                )
              ))}
          </div>
          {state && (
            <button
              className="outline"
              onClick={async () => {
                await request('tv/' + room.code + '/exit', { key: room.viewer })
                location.reload()
              }}
            >
              断开
            </button>
          )}
          <SoundButton sound={sound} />
          {updateURL && !connected && (
            <button className="yellow" onClick={() => location.replace(updateURL)}>
              更新页面
            </button>
          )}
          <button
            ref={fullscreenButton}
            className="icon"
            aria-label={full ? '退出全屏' : '全屏'}
            onClick={expand}
          >
            {full ? <Minimize /> : <Expand />}
          </button>
          <a className="icon" aria-label="退出电视模式" href="/">
            <X />
          </a>
        </div>
        {state?.tool ? (
          <ToolTV tool={state.tool} />
        ) : state?.score ? (
          <ScoreTV data={state.score} />
        ) : detail ? (
          <div className="tvDetail">
            <Cover game={detail} />
            <div>
              <Tag game={detail} />
              <h1>{detail.name}</h1>
              <p>{detail.en !== detail.name && detail.en}</p>
              <Meta game={detail} />
              <Rating game={detail} expanded />
              {detail.loan && <LoanInfo loan={detail.loan} />}
              <p>{detail.notes}</p>
              {!state && (
                <div className="tv-actions">
                  <button autoFocus className="yellow" onClick={() => scoreGame(detail.id)}>
                    计分板
                  </button>
                  <button className="outline" onClick={() => select(null)}>
                    返回菜单
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
          <>
            <div className="tvGrid">
              {visible.map((g) => (
                <Card
                  game={g}
                  key={g.id}
                  onOpen={() => {
                    if (!state) select(g.id)
                  }}
                />
              ))}
              {!visible.length && <h2>{data ? '没有符合条件的游戏' : '正在连接…'}</h2>}
            </div>
            <div className="tvFoot">
              <span>共 {shown.length} 款桌游</span>
              <button
                disabled={!!state || index === 0}
                onClick={() => go(index - 1)}
                aria-label="上一页"
              >
                <ChevronLeft />
              </button>
              {index + 1} / {max}
              <button
                disabled={!!state || index + 1 >= max}
                onClick={() => go(index + 1)}
                aria-label="下一页"
              >
                <ChevronRight />
              </button>
              <span>{state ? '手机控制中 · ↑ 全屏按钮' : '首排 ↑ 全屏按钮 · 确认键查看'}</span>
            </div>
          </>
        )}
      </div>
    </Profiles.Provider>
  )
}
