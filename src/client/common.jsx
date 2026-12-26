import { Avatar, lookup, useProfiles } from './players/profiles'
import React, { useEffect, useState, useRef } from 'react'
import { X, Heart, Users, Clock, Star, Search, LibraryBig, LoaderCircle } from 'lucide-react'
import { players, stats, types } from '../shared/library'
import QRCode from 'qrcode'
export async function request(path, body, method = body ? 'POST' : 'GET') {
  const res = await fetch('/api/' + path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  })
  const result = await res.json()
  if (!res.ok) throw Error(result.error || '请求失败')
  return result
}
export const message = (e) =>
  e instanceof TypeError ? '连接失败，请检查网络和服务是否已启动' : e.message
export function useLocal(key, initial) {
  const [value, set] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? initial
    } catch {
      return initial
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {}
  }, [value])
  return [value, set]
}
export function Logo() {
  return (
    <div className="logo">
      <img src="/dice.svg" alt="" />
      半日闲
    </div>
  )
}
export function SearchBar({ value, onChange, placeholder = '搜索桌游…', inputRef, autoFocus = false }) {
  return (
    <div className="search">
      <Search />
      <input
        type="search"
        data-focus={autoFocus || undefined}
        aria-label={placeholder}
        ref={inputRef}
        placeholder={placeholder}
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {value ? (
        <button aria-label="清空搜索" onClick={() => onChange('')}>
          <X />
        </button>
      ) : (
        inputRef && <kbd>/</kbd>
      )}
    </div>
  )
}
export function Dialog({ children, title, onClose, wide = false, kind = '' }) {
  const ref = useRef()
  useEffect(() => {
    const el = ref.current
    el.showModal()
    el.querySelector('[autofocus], [data-focus]')?.focus()
    return () => el.close()
  }, [])
  return (
    <dialog
      aria-label={title}
      ref={ref}
      className={(wide ? 'wide ' : '') + kind}
      onCancel={(e) => {
        e.stopPropagation()
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
    >
      <div className="dialog-content">
        <div className="dialog-head">
          <h2>{title}</h2>
          <button className="icon" aria-label="关闭" onClick={onClose}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Submit({ busy, children }) {
  return (
    <button type="submit" className="primary" disabled={busy}>
      {busy && <LoaderCircle className="spin" />}
      {children}
    </button>
  )
}
const theme = {
  13: '#f6e3ca',
  266192: '#d5e9ef',
  148228: '#e6e1d6',
  230802: '#d3e9e4',
  39856: '#fae2bc',
  237182: '#e9dbc7',
  199792: '#e1e7ce',
  178900: '#f5dbd5',
  9209: '#ebdecd',
  181304: '#cbdfe2',
  295947: '#dce5d5',
  167791: '#f1d8c7',
  147949: '#e7dfca',
  158600: '#f4dbdf',
  30549: '#cee2e0',
  822: '#dce6c9',
  68448: '#eee0cf',
  129622: '#f3d9d2',
  163412: '#dce8eb',
  192291: '#f9dfc9',
  316554: '#ebe0d7',
  342942: '#d4e8da',
  174430: '#e5d4c4',
  169786: '#d0dedd',
}
export function Cover({ game, children }) {
  const [failed, setFailed] = useState('')
  const bg =
    theme[game.bgg] || ['#d7e7df', '#f0dbce', '#e2e1ee', '#e9decd', '#d4e6eb'][game.name.length % 5]
  return (
    <div className="art" style={{ backgroundColor: bg }}>
      {game.cover && failed !== game.cover ? (
        <img
          className="box"
          loading="lazy"
          src={game.cover}
          alt={game.name + ' 封面'}
          onError={() => setFailed(game.cover)}
        />
      ) : (
        <div className="placeholder">
          <LibraryBig />
          {game.name || '半日闲'}
        </div>
      )}
      {children}
    </div>
  )
}
export function Tag({ game }) {
  return <span className={'tag t' + types.indexOf(game.type)}>{game.type}</span>
}
export function Rating({ game, expanded = false }) {
  const { like } = stats(game)
  const player = lookup(useProfiles(), game.sponsor, game.sponsorId) || { name: game.sponsor }
  return (
    <div className="scores">
      <span title="喜爱度 · 满分 5 星">
        <Star size={16} fill="currentColor" />
        {like || '—'}
        {expanded && <small>喜爱度</small>}
      </span>
      {game.sponsor &&
        (expanded ? (
          <span className="sponsor-tag">
            <Avatar player={player} />
            <b>赞助人 · {game.sponsor}</b>
          </span>
        ) : (
          <span className="card-sponsor" role="img" aria-label={'赞助人 · ' + game.sponsor}>
            <Avatar player={player} />
          </span>
        ))}
    </div>
  )
}
export function Meta({ game }) {
  return (
    <div className="meta">
      <span>
        <Users />
        {players(game)}
      </span>
      <span>
        <Clock />
        {game.minutes} 分钟
      </span>
    </div>
  )
}
export function Favorite({ active, toggle, label = false }) {
  return (
    <button
      className={'fav ' + (active ? 'liked' : '') + (label ? ' label' : '')}
      aria-label={active ? '取消收藏' : '加入收藏'}
      title={active ? '取消收藏' : '加入收藏'}
      aria-pressed={active}
      onClick={toggle}
    >
      <Heart fill={active ? 'currentColor' : 'none'} />
      {label && (active ? '已收藏' : '收藏')}
    </button>
  )
}
export function Card({ game, onOpen, liked, toggle }) {
  return (
    <article className="card" data-game={game.id}>
      <Cover game={game}>
        {game.loan && <span className="loan-badge">已借出</span>}
        {toggle && <Favorite active={liked} toggle={toggle} />}
      </Cover>
      <div className="info">
        <div className="titleline">
          <h3>
            <button onClick={onOpen} title={game.name}>
              {game.name}
            </button>
          </h3>
          <Tag game={game} />
        </div>
        <Meta game={game} />
        <Rating game={game} />
      </div>
    </article>
  )
}
export function QR({ url }) {
  const [qr, set] = useState('')
  useEffect(() => {
    QRCode.toDataURL(url, { width: 260, margin: 1, color: { dark: '#123f34' } }).then(set)
  }, [url])
  return qr && <img className="qr" width="112" height="112" alt="扫码连接" src={qr} />
}
export function address(data) {
  const host = location.hostname
  return ['127.0.0.1', 'localhost', '[::1]'].includes(host)
    ? data.addresses[0] || location.origin
    : location.origin
}
