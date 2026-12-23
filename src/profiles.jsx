import React, { createContext, useContext, useState } from 'react'
import { Check, Gift, UserRound } from 'lucide-react'

export const Profiles = createContext([])
export const useProfiles = () => useContext(Profiles)
export function lookup(players, name, id) {
  return id ? players.find((p) => p.id === id) : players.find((p) => p.name === name?.trim())
}
export function identify(players, names) {
  return names.map((name) => lookup(players, name)?.id || null)
}
export function Avatar({ player, alt = '', className = '', fallback }) {
  const [failed, setFailed] = useState('')
  const url = player?.avatar
  if (url && failed !== url)
    return <img className={'portrait ' + className} alt={alt} src={url} onError={() => setFailed(url)} />
  if (fallback !== undefined) return fallback
  return (
    <span className={'portrait initials ' + className} aria-hidden="true">
      {Array.from(player?.name || '')[0] || <UserRound />}
    </span>
  )
}
export function SponsorFilter({ games, selected, toggle }) {
  const profiles = useProfiles()
  const options = new Map()
  for (const g of games) {
    const id = g.sponsorId || g.sponsor || ''
    options.set(id, (options.get(id) || 0) + 1)
  }
  for (const id of selected) if (!options.has(id)) options.set(id, 0)
  const choices = [...options].sort(([a], [b]) => Number(!a) - Number(!b))
  return (
    <section>
      <h4>
        <Gift />
        赞助人
      </h4>
      {choices.map(([id, count]) => {
        const player = profiles.find((p) => p.id === id)
        return (
          <label className="check sponsor-choice" key={id}>
            <input type="checkbox" checked={selected.includes(id)} onChange={() => toggle(id)} />
            {id && <Avatar player={player} />}
            <b>{id ? player?.name || '原赞助人' : '未填赞助人'}</b>
            <span>{count}</span>
          </label>
        )
      })}
      {!choices.length && <small>暂无桌游</small>}
    </section>
  )
}
export function PlayerChoices({ choose, selected }) {
  const profiles = useProfiles()
  if (!profiles.length) return null
  return (
    <div className="player-choices">
      {profiles.map((p) => (
        <button
          key={p.id}
          type="button"
          aria-pressed={selected === p.name}
          onClick={() => choose(p.name)}
        >
          <Avatar player={p} />
          <b>{p.name}</b>
          {selected === p.name && <Check />}
        </button>
      ))}
    </div>
  )
}

// Score sheets keep the nickname as a fallback for offline play and deleted profiles.
export function withPlayerNames(board, players) {
  if (!board?.playerIds || !players.length) return board
  const names = board.names.map((n, i) => players.find((p) => p.id === board.playerIds[i])?.name || n)
  if (new Set(names).size !== names.length || names.every((n, i) => n === board.names[i])) return board
  return { ...board, names }
}
