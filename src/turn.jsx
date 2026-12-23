import React, { useState, useEffect } from 'react'
import { PlayerFace } from './scoreview'
import { Timer, Pause, Play, RotateCcw, SkipForward, X } from 'lucide-react'

const remaining = (t) => (t.deadline ? Math.max(t.deadline - Date.now(), 0) : t.left)
function useSeconds(timer) {
  const [, tick] = useState(0)
  useEffect(() => {
    if (!timer?.deadline || !remaining(timer)) return
    const id = setInterval(() => {
      tick((n) => n + 1)
      if (!remaining(timer)) clearInterval(id)
    }, 200)
    return () => clearInterval(id)
  }, [timer?.deadline])
  return timer ? Math.ceil(remaining(timer) / 1000) : 0
}
function display(seconds) {
  const pad = (n) => String(n).padStart(2, '0')
  return pad(Math.floor(seconds / 60)) + ':' + pad(seconds % 60)
}
const fresh = (duration = 60, player = 0) => ({ duration, player, left: duration * 1000, deadline: 0 })
export function TurnTimer({ timer, names, playerIds, set }) {
  const seconds = useSeconds(timer)
  if (!timer)
    return (
      <button className="timer-toggle score-link" onClick={() => set(fresh())}>
        <Timer />
        行动计时
      </button>
    )
  const { duration, player, deadline } = timer
  const running = !!deadline && seconds > 0
  function toggle() {
    if (running) set({ ...timer, left: remaining(timer), deadline: 0 })
    else set({ ...timer, deadline: Date.now() + (remaining(timer) || duration * 1000) })
  }
  function next() {
    const turn = fresh(duration, (player + 1) % names.length)
    set({ ...turn, deadline: Date.now() + turn.left })
  }
  return (
    <div className={'turn-clock' + (seconds ? '' : ' expired')}>
      <div className="turn-person">
        <PlayerFace name={names[player]} id={playerIds?.[player]} />
        <select
          aria-label="行动玩家"
          value={player}
          onChange={(e) => set(fresh(duration, Number(e.target.value)))}
        >
          {names.map((n, i) => (
            <option value={i} key={i}>
              {n}
            </option>
          ))}
        </select>
      </div>
      <strong role="timer">{display(seconds)}</strong>
      <select
        aria-label="每人时间"
        value={duration}
        onChange={(e) => set(fresh(Number(e.target.value), player))}
      >
        {[15, 30, 60, 90, 120, 180, 300].map((d) => (
          <option key={d} value={d}>
            {d} 秒
          </option>
        ))}
      </select>
      <div className="turn-actions">
        <button className="primary" onClick={toggle}>
          {running ? <Pause /> : <Play />}
          {running
            ? '暂停'
            : seconds
              ? deadline || timer.left !== duration * 1000
                ? '继续'
                : '开始'
              : '时间到 · 重计'}
        </button>
        <button className="icon" aria-label="重置计时" onClick={() => set(fresh(duration, player))}>
          <RotateCcw />
        </button>
        <button className="outline" onClick={next}>
          <SkipForward />
          下一位
        </button>
        <button aria-label="关闭计时" className="icon" onClick={() => set(null)}>
          <X />
        </button>
      </div>
    </div>
  )
}
export function TVTimer({ timer, names, playerIds }) {
  const seconds = useSeconds(timer)
  return (
    <div className={'tv-clock' + (seconds ? '' : ' expired')}>
      <PlayerFace name={names[timer.player]} id={playerIds?.[timer.player]} />
      <b>{names[timer.player]}</b>
      <strong>{seconds ? display(seconds) : '时间到'}</strong>
      {seconds && !timer.deadline ? '已暂停' : ''}
    </div>
  )
}
