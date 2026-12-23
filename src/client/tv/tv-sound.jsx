import React, { useEffect, useRef, useState } from 'react'
import { Volume2, VolumeX } from 'lucide-react'
import { useLocal } from '../common'
import { chime, clatter } from '../tools/sound'

// TV polls rebase deadlines on each response. Only a running -> expired
// transition should ring, including when the controller already stopped at zero.
export function useAlarm(deadline, finished, sound) {
  const armed = useRef(false)
  const rang = useRef(0)
  useEffect(() => {
    if (!sound) return
    const due = deadline - Date.now()
    const ring = () => {
      if (armed.current) {
        armed.current = false
        const now = Date.now()
        if (now - rang.current > 300) sound.chime()
        rang.current = now
      }
    }
    if (due > 0) {
      armed.current = true
      const timeout = setTimeout(ring, due)
      return () => clearTimeout(timeout)
    }
    if (deadline || finished) ring()
    else armed.current = false
  }, [deadline, finished, sound])
}

export function useTVSound(state) {
  const [enabled, enable] = useLocal('shelf.tv.sound', true)
  const [ready, setReady] = useState(false)
  const context = useRef(null)
  const last = useRef(null)
  function release() {
    const ctx = context.current
    context.current = null
    if (ctx) {
      ctx.onstatechange = null
      ctx.close().catch(() => {})
    }
  }
  function unlock() {
    try {
      const ctx = (context.current ||= new (window.AudioContext || window.webkitAudioContext)())
      ctx.onstatechange = () => setReady(ctx.state === 'running')
      if (ctx.state !== 'running') ctx.resume().catch(() => {})
      setReady(ctx.state === 'running')
      return ctx
    } catch {
      return null
    }
  }
  useEffect(() => release, [])
  useEffect(() => {
    if (!enabled || ready) return
    const activate = (e) => {
      if (!e.target.closest?.('[data-tv-sound]')) unlock()
    }
    const events = ['keydown', 'pointerup', 'click']
    events.forEach((k) => window.addEventListener(k, activate, true))
    return () => events.forEach((k) => window.removeEventListener(k, activate, true))
  }, [enabled, ready])
  const sound = {
    enabled,
    ready,
    toggle() {
      if (enabled && ready) {
        enable(false)
        setReady(false)
        release()
      } else {
        enable(true)
        const ctx = unlock()
        if (!ctx) window.alert('此浏览器不支持电视音效。')
        else
          ctx
            .resume()
            .then(() => chime(ctx))
            .catch(() => {})
      }
    },
    chime() {
      if (enabled) chime(context.current || unlock())
    },
    roll(dice, motion) {
      if (enabled) clatter(context.current || unlock(), dice, motion)
    },
  }
  const tool = state?.tool
  const clock = tool?.kind === 'clock' && tool.mode === 'down' ? tool : null
  useAlarm(
    clock?.started ? clock.started + clock.duration - clock.elapsed : 0,
    !!clock && clock.elapsed === clock.duration,
    sound,
  )
  useAlarm(state?.score?.timer?.deadline, false, sound)
  useEffect(() => {
    if (tool?.kind !== 'dice' || last.current === tool.at) return
    last.current = tool.at
    if (tool.animate) sound.roll(tool.dice, !matchMedia('(prefers-reduced-motion: reduce)').matches)
  }, [tool, sound])
  return sound
}

export function SoundButton({ sound }) {
  const playing = sound.enabled && sound.ready
  const label = playing ? '关闭电视音效' : '开启电视音效'
  return (
    <button
      className="icon"
      data-tv-sound
      aria-label={label}
      title={label}
      aria-pressed={playing}
      onClick={sound.toggle}
    >
      {playing ? <Volume2 /> : <VolumeX />}
    </button>
  )
}
