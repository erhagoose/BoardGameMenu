import React, { useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, Gift } from 'lucide-react'
import { Dialog } from '../common'
import { Avatar, lookup, useProfiles } from './profiles'

function Picker({ sponsor, selected, ratings, choose, close }) {
  const players = useProfiles()
  const [text, setText] = useState('')
  const name = text.trim()
  const used = (p) => ratings.some((r) => r.name === p.name || (p.id && r.playerId === p.id))
  const typed = lookup(players, name) || { name }
  const duplicate = used(typed)
  return (
    <Dialog title={sponsor ? '选择赞助人' : '选择评分玩家'} kind="player-picker" onClose={close}>
      {players.length > 0 && (
        <div className="picker-grid">
          {players.map((p) => {
            const current = selected?.id === p.id
            const disabled = used(p)
            return (
              <button
                key={p.id}
                type="button"
                title={p.name}
                aria-pressed={current}
                disabled={disabled}
                onClick={() => choose(p)}
              >
                <Avatar player={p} />
                <b>{p.name}</b>
                {current && <Check />}
                {disabled && <small>已评分</small>}
              </button>
            )
          })}
        </div>
      )}
      <form
        className="picker-manual"
        onSubmit={(e) => {
          e.preventDefault()
          e.stopPropagation()
          if (name && !duplicate) choose(typed)
        }}
      >
        <label>
          {sponsor ? '新赞助人' : '临时评分人'}
          <input
            maxLength={24}
            placeholder="输入昵称或简称"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <button type="submit" className="primary" disabled={!name || duplicate}>
          确定
        </button>
      </form>
      {duplicate ? (
        <small className="red" role="alert">
          这位玩家已经评过分了。
        </small>
      ) : (
        <small>
          {sponsor ? '保存桌游时，新昵称会加入玩家管理。' : '临时昵称仅用于这款游戏的评分。'}
        </small>
      )}
      {sponsor && selected && (
        <button className="clear-sponsor" type="button" onClick={() => choose({ name: '' })}>
          清空赞助人
        </button>
      )}
    </Dialog>
  )
}

// Portal keeps the nickname form separate from the game editor's form.
export function PlayerSelect({
  sponsor = false,
  name = '',
  id,
  ratings = [],
  onPick,
  disabled,
  label,
  children,
}) {
  const [open, setOpen] = useState(false)
  const profiles = useProfiles()
  const selected = name ? (id === null ? null : lookup(profiles, name, id)) || { name } : null
  const title = sponsor ? '赞助人' : '评分玩家'
  return (
    <>
      {children ? (
        <button type="button" aria-haspopup="dialog" disabled={disabled} onClick={() => setOpen(true)}>
          {children}
        </button>
      ) : (
        <div className="person-field">
          <span>{title}</span>
          <button
            type="button"
            disabled={disabled}
            aria-haspopup="dialog"
            aria-label={label || '选择' + title + (name ? ' ' + name : '')}
            onClick={() => setOpen(true)}
          >
            {selected ? <Avatar player={selected} /> : <Gift />}
            <b>{selected?.name || '选择赞助人（选填）'}</b>
            <ChevronDown />
          </button>
        </div>
      )}
      {open &&
        createPortal(
          <Picker
            sponsor={sponsor}
            selected={selected}
            ratings={ratings}
            close={() => setOpen(false)}
            choose={(player) => {
              onPick(player)
              setOpen(false)
            }}
          />,
          document.body,
        )}
    </>
  )
}
