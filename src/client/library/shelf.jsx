import React, { useEffect, useRef, useEffectEvent } from 'react'
import Sortable from 'sortablejs'
import { GripVertical } from 'lucide-react'
import { Card } from '../common'

export function Shelf({ games, layout, fav, toggle, open, move, scope, reset, busy, saving }) {
  const list = useRef()
  const drop = useEffectEvent(move)
  const enabled = !!scope && games.length > 1
  const movable = enabled && !saving
  useEffect(() => {
    if (!movable) return
    const sortable = Sortable.create(list.current, {
      animation: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180,
      delay: 300,
      delayOnTouchOnly: true,
      touchStartThreshold: 5,
      fallbackTolerance: 5,
      forceFallback: true,
      filter: '.fav',
      preventOnFilter: false,
      ghostClass: 'shelf-slot',
      chosenClass: 'shelf-held',
      scrollSensitivity: 75,
      onChoose() {
        busy.current = true
      },
      onUnchoose() {
        busy.current = false
      },
      onEnd({ from, item, oldIndex, newIndex }) {
        if (oldIndex === newIndex) return
        // Restore React's DOM order before reconciling the new keyed children.
        item.remove()
        from.insertBefore(item, from.children[oldIndex] || null)
        drop(oldIndex, newIndex)
      },
    })
    return () => {
      sortable.destroy()
      busy.current = false
    }
  }, [movable, busy])
  function keyboard(e) {
    if (!movable || !e.altKey || !e.target.matches('.titleline button')) return
    const step = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key]
    if (!step) return
    e.preventDefault()
    const from = games.findIndex((g) => g.id === e.target.closest('.card').dataset.game)
    if (!games[from + step]) return
    const control = e.target
    move(from, from + step)
    requestAnimationFrame(() => control.focus())
  }
  return (
    <>
      {scope && (enabled || reset) && (
        <div className="order-note">
          <GripVertical aria-hidden="true" />
          {saving ? '保存中… · ' : enabled && '拖动排序，手机长按后拖动 · '}
          {scope}
          {reset && <button onClick={reset}>恢复默认</button>}
        </div>
      )}
      <div ref={list} className={layout + (movable ? ' movable' : '')} onKeyDown={keyboard}>
        {games.map((g) => (
          <Card
            key={g.id}
            game={g}
            liked={fav.includes(g.id)}
            toggle={() => toggle(g.id)}
            onOpen={() => open(g.id)}
          />
        ))}
      </div>
    </>
  )
}
