import React, { useEffect, useRef, useState } from 'react'
import { Dices, Timer, Play, Pause, Flag, Volume2, VolumeX, RotateCcw } from 'lucide-react'
import { clockValue, clockDone, pauseClock, timeLabel, maxTime } from '../tabletop'
import { Dialog, useLocal } from './common'
import { CastDice, DicePanel, starter } from './dice'
import './table-tools.css'

const fresh = (mode = 'down', duration = 60000) => ({
  kind: 'clock',
  mode,
  duration,
  started: 0,
  elapsed: 0,
  laps: [],
})
const fineTime = (ms) => timeLabel(ms) + '.' + String(Math.floor((ms % 1000) / 10)).padStart(2, '0')
function useTime(clock, fine = false) {
  const [, tick] = useState(0)
  const value = clockValue(clock)
  const running = !!clock.started && !clockDone(clock)
  useEffect(() => {
    if (!running) return
    const t = setInterval(() => tick((n) => n + 1), fine ? 50 : 200)
    return () => clearInterval(t)
  }, [running, fine])
  return value
}

function ClockFace({ clock }) {
  const down = clock.mode === 'down'
  const ms = useTime(clock, !down)
  const done = clockDone(clock)
  return (
    <div className={'clock-face' + (done ? ' done' : '')}>
      <small>
        {done
          ? '时间到'
          : (down ? '倒计时' : '秒表') +
            (clock.started ? ' · 计时中' : clock.elapsed ? ' · 已暂停' : '')}
      </small>
      <strong role="timer">{down ? timeLabel(ms, true) : fineTime(ms)}</strong>
      {down && (
        <div className="clock-track">
          <div style={{ transform: 'scaleX(' + ms / clock.duration + ')' }} />
        </div>
      )}
    </div>
  )
}

function ClockPanel({ clock, set, sound, mute, unlock, switchMode }) {
  const { mode, duration, elapsed, started, laps } = clock
  const down = mode === 'down'
  const [minutes, min] = useState(String(Math.floor(duration / 60000)))
  const [seconds, sec] = useState(String((duration / 1000) % 60))
  useEffect(() => {
    min(String(Math.floor(duration / 60000)))
    sec(String((duration / 1000) % 60))
  }, [mode])
  function parseDuration(m, s) {
    const ms = (Number(m) * 60 + Number(s)) * 1000
    return /^\d{0,4}$/.test(m) && /^\d{0,2}$/.test(s) && Number(s) < 60 && ms >= 1000 && ms <= maxTime
      ? ms
      : 0
  }
  function adjust(m, s) {
    min(m)
    sec(s)
    const ms = parseDuration(m, s)
    if (ms) set(fresh('down', ms))
  }
  const custom = parseDuration(minutes, seconds)
  const valid = custom > 0
  const done = clockDone(clock)
  const running = !!started && !done
  const ready = !running && (!elapsed || done)
  function preset(ms) {
    min(String(Math.floor(ms / 60000)))
    sec(String((ms / 1000) % 60))
    set(fresh(mode, ms))
  }
  function toggle() {
    if (running) return set(pauseClock(clock))
    if (down && sound) unlock()
    const next = ready ? fresh(mode, down ? custom : duration) : clock
    set({ ...next, started: Date.now() })
  }
  return (
    <>
      <div className="clock-tabs">
        {['down', 'up'].map((m) => (
          <button
            key={m}
            disabled={running && mode !== m}
            aria-pressed={mode === m}
            onClick={() => mode !== m && switchMode(m)}
          >
            {m === 'down' ? '倒计时' : '秒表'}
          </button>
        ))}
      </div>
      <ClockFace clock={clock} />
      {down && ready && (
        <>
          <div className="preset-quick">
            {[30, 60, 180, 300, 600].map((s) => (
              <button key={s} aria-pressed={s * 1000 === custom} onClick={() => preset(s * 1000)}>
                {s < 60 ? s + ' 秒' : s / 60 + ' 分'}
              </button>
            ))}
          </div>
          <div className="clock-units">
            <label>
              <input
                aria-label="倒计时分钟"
                inputMode="numeric"
                maxLength={4}
                value={minutes}
                onChange={(e) => adjust(e.target.value, seconds)}
              />
              分
            </label>
            <label>
              <input
                aria-label="倒计时秒数"
                inputMode="numeric"
                maxLength={2}
                value={seconds}
                onChange={(e) => adjust(minutes, e.target.value)}
              />
              秒
            </label>
          </div>
          {!valid && (
            <small role="alert" className="red">
              时长限 1 秒至 24 小时，秒数须小于 60。
            </small>
          )}
        </>
      )}
      <div className="clock-actions">
        <button className="outline" aria-label="重置计时器" onClick={() => preset(duration)}>
          <RotateCcw />
          重置
        </button>
        <button className="primary" data-focus disabled={down && ready && !valid} onClick={toggle}>
          {running ? <Pause /> : <Play />}
          {running ? '暂停' : done ? '再来一次' : elapsed ? '继续' : '开始'}
        </button>
        {down ? (
          <button
            className="outline"
            disabled={done || (ready && !valid) || (ready ? custom : duration) > maxTime - 30000}
            onClick={() => {
              if (ready) return preset(custom + 30000)
              const ms = duration + 30000
              min(String(Math.floor(ms / 60000)))
              sec(String((ms / 1000) % 60))
              set({ ...clock, duration: ms })
            }}
          >
            +30 秒
          </button>
        ) : (
          <button
            className="outline"
            disabled={!running || laps.length >= 100}
            onClick={() => set({ ...clock, laps: [...laps, clockValue(clock)] })}
          >
            <Flag />
            计次
          </button>
        )}
      </div>
      <div className="clock-note">
        <small>关闭面板后仍会计时</small>
        {down && (
          <button
            aria-pressed={sound}
            onClick={() => {
              if (!sound) unlock()
              mute(!sound)
            }}
          >
            {sound ? <Volume2 /> : <VolumeX />}
            {sound ? '提示音已开' : '提示音已关'}
          </button>
        )}
      </div>
      {!down && laps.length > 0 && (
        <div className="lap-log">
          {laps
            .map((v, i) => (
              <div key={i}>
                <span>第 {i + 1} 次</span>
                <small>+{fineTime(v - (laps[i - 1] || 0))}</small>
                <b>{fineTime(v)}</b>
              </div>
            ))
            .reverse()}
        </div>
      )}
    </>
  )
}

function chime(ctx) {
  if (!ctx || ctx.state !== 'running') return
  for (const [i, hz] of [659, 880, 1046].entries()) {
    const tone = ctx.createOscillator(),
      gain = ctx.createGain()
    const t = ctx.currentTime + 0.17 * i
    tone.frequency.value = hz
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(0.12, t + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6)
    tone.connect(gain).connect(ctx.destination)
    tone.start(t)
    tone.stop(t + 0.62)
  }
}

export function TableTools({ gameId, board, change, draft, projectTool, children }) {
  const key = 'shelf.tools.' + (gameId || 'general')
  const [dice, setDice] = useLocal(key + '.dice', { config: starter, current: null, history: [] })
  const [clock, setClock] = useLocal(key + '.clock', fresh())
  const [paused, stash] = useLocal(key + '.otherClock', null)
  function switchMode(mode) {
    stash(clock)
    setClock(paused?.mode === mode ? paused : fresh(mode))
  }
  const [sound, mute] = useLocal('shelf.clock.sound', true)
  const [panel, open] = useState('')
  const value = useTime(clock)
  const done = clockDone(clock)
  const audio = useRef(null)
  function unlock() {
    try {
      audio.current ||= new AudioContext()
      audio.current.resume().catch(() => {})
    } catch {}
  }
  useEffect(
    () => () => {
      audio.current?.close()
    },
    [],
  )
  useEffect(() => {
    if (done && clock.started) {
      if (sound && clock.mode === 'down') chime(audio.current)
      setClock(pauseClock(clock))
    }
  }, [clock, done, sound, setClock])
  const displayed = panel === 'clock' ? clock : panel === 'dice' ? dice.current : null
  useEffect(() => {
    if (!projectTool) return
    if (displayed?.kind === 'clock') {
      const { kind, mode, duration, elapsed, started } = displayed
      projectTool({ kind, mode, duration, elapsed, started })
    } else if (displayed?.kind === 'dice') {
      const { kind, dice, at, bonus } = displayed
      projectTool({ kind, dice, at, bonus, animate: Date.now() - at < 1000 })
    } else projectTool(null)
    return () => projectTool?.(null)
  }, [displayed, projectTool])
  const trigger = useRef(null)
  function launch(e, name) {
    trigger.current = e.currentTarget
    open(name)
  }
  function close() {
    open('')
    requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }))
  }
  return (
    <>
      <div className="table-tools">
        <button onClick={(e) => launch(e, 'dice')}>
          <Dices />
          掷骰子
        </button>
        <button
          className={done ? 'expired' : ''}
          onClick={(e) => launch(e, 'clock')}
          aria-label="计时器"
        >
          <Timer />
          {done
            ? '时间到'
            : clock.started || clock.elapsed
              ? timeLabel(value, clock.mode === 'down')
              : '计时器'}
        </button>
        {children}
      </div>
      {done && (
        <div className="alarm-note" role="alert">
          计时结束<button onClick={() => setClock(fresh(clock.mode, clock.duration))}>知道了</button>
        </div>
      )}
      {panel === 'dice' && (
        <Dialog kind="tool-dialog" title="掷骰子" onClose={close}>
          <DicePanel
            data={dice}
            set={setDice}
            board={board}
            draft={draft}
            change={change}
            close={close}
          />
        </Dialog>
      )}
      {panel === 'clock' && (
        <Dialog kind="tool-dialog" title="计时器" onClose={close}>
          <ClockPanel
            switchMode={switchMode}
            clock={clock}
            set={setClock}
            sound={sound}
            mute={mute}
            unlock={unlock}
          />
        </Dialog>
      )}
    </>
  )
}

export function ToolTV({ tool }) {
  return (
    <div className="tool-tv">
      {tool.kind === 'dice' ? <CastDice key={tool.at} roll={tool} /> : <ClockFace clock={tool} />}
    </div>
  )
}
