import React, { useId, useState } from 'react'
import { Star } from 'lucide-react'

const choices = Array.from({ length: 10 }, (_, i) => (i + 1) / 2)

export function Stars({ value }) {
  return (
    <span className="star-strip" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className="star-cell">
          <Star fill="currentColor" />
          {value >= n - 0.5 && (
            <Star className={value < n ? 'star-half' : 'star-full'} fill="currentColor" />
          )}
        </span>
      ))}
    </span>
  )
}

export function StarPicker({ name, value, onChange, fieldRef }) {
  const group = useId()
  const [preview, show] = useState(null)
  const shown = preview ?? value
  return (
    <div className="star-field" ref={fieldRef}>
      喜爱度
      <div className="star-control">
        <div
          className="star-picker"
          role="radiogroup"
          aria-label={name + '的喜爱度'}
          onPointerLeave={() => show(null)}
          onBlur={() => show(null)}
        >
          <Stars value={shown} />
          {choices.map((score) => (
            <input
              type="radio"
              name={group}
              key={score}
              aria-label={score + ' 星'}
              value={score}
              checked={value === score}
              required
              onChange={() => onChange(score)}
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse') show(score)
              }}
              onKeyDown={() => show(null)}
            />
          ))}
        </div>
        <b aria-hidden="true">{shown ? shown.toFixed(1) : '—'}</b>
      </div>
    </div>
  )
}
