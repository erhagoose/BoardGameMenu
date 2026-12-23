import React, { useId, useLayoutEffect, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'

// The trigger retains focus so a TV remote can change a value with left/right
// or open the full list with OK, without leaving the scoring dialog.
export function ToolSelect({ label, value, options, onChange, disabled = false }) {
  const id = useId(),
    root = useRef(null),
    list = useRef(null)
  const selected = options.findIndex((o) => o.value === value)
  const [cursor, set] = useState(-1)
  const open = cursor >= 0 && !disabled
  const current = options[selected]
  function choose(i) {
    if (options[i]) onChange(options[i].value)
    set(-1)
  }
  useLayoutEffect(() => {
    if (!open) return
    const menu = list.current
    const place = () => {
      const r = root.current.getBoundingClientRect()
      const below = window.innerHeight - r.bottom - 14,
        above = r.top - 14
      const height = Math.min(430, menu.scrollHeight + 2, Math.max(above, below))
      const width = Math.min(window.innerWidth - 20, Math.max(175, r.width))
      Object.assign(menu.style, {
        width: width + 'px',
        maxHeight: height + 'px',
        left: Math.max(10, Math.min(r.left, window.innerWidth - width - 10)) + 'px',
        top: (below >= height ? r.bottom + 5 : r.top - height - 5) + 'px',
      })
    }
    const outside = (e) => {
      if (!root.current.contains(e.target)) set(-1)
    }
    const scroll = (e) => {
      if (!menu.contains(e.target)) place()
    }
    place()
    window.addEventListener('resize', place)
    document.addEventListener('pointerdown', outside)
    document.addEventListener('scroll', scroll, true)
    document.addEventListener('focusin', outside)
    return () => {
      window.removeEventListener('resize', place)
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('scroll', scroll, true)
      document.removeEventListener('focusin', outside)
    }
  }, [open])
  useLayoutEffect(() => {
    const row = list.current?.children[cursor]
    if (row) {
      const menu = list.current
      if (row.offsetTop < menu.scrollTop) menu.scrollTop = row.offsetTop - 5
      if (row.offsetTop + row.offsetHeight > menu.scrollTop + menu.clientHeight)
        menu.scrollTop = row.offsetTop + row.offsetHeight - menu.clientHeight + 5
    }
  }, [cursor])
  function key(e) {
    const remote = !!root.current.closest('.remote-score')
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]
    const horizontal = e.key === 'ArrowRight' || e.key === 'ArrowLeft'
    if (!open && remote && step && !horizontal) return
    if (!open && step && horizontal) choose(selected + step)
    else if (step)
      set(open ? Math.max(0, Math.min(options.length - 1, cursor + step)) : Math.max(0, selected))
    else if (open && ['Escape', 'Backspace', 'BrowserBack'].includes(e.key)) set(-1)
    else if (open && e.key === 'Home') set(0)
    else if (open && e.key === 'End') set(options.length - 1)
    else if (open && (e.key === 'Enter' || e.key === ' ')) choose(cursor)
    else {
      if (e.key === 'Tab') set(-1)
      return
    }
    e.preventDefault()
    e.stopPropagation()
  }
  return (
    <div className="tool-select" ref={root}>
      <button
        type="button"
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-activedescendant={open ? id + '-' + cursor : undefined}
        disabled={disabled}
        onKeyDown={key}
        onClick={(e) => {
          e.currentTarget.focus({ preventScroll: true })
          set(open ? -1 : Math.max(0, selected))
        }}
      >
        {current?.icon}
        <span>{current?.label}</span>
        <ChevronDown />
      </button>
      {open && (
        <div className="tool-options" role="listbox" id={id} aria-label={label} ref={list}>
          {options.map((o, i) => (
            <div
              role="option"
              key={o.value}
              id={id + '-' + i}
              aria-selected={selected === i}
              className={cursor === i ? 'highlight' : ''}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(i)}
            >
              {o.icon}
              <span>{o.label}</span>
              {selected === i && <Check />}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
