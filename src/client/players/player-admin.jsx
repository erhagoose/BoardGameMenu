import React, { useState, useRef } from 'react'
import { ImagePlus, PenLine, Plus, Trash2, Users } from 'lucide-react'
import { Avatar, useProfiles } from './profiles'
import { Dialog, message, request } from '../common'

export function PlayerAdmin({ games, close, refresh }) {
  const players = useProfiles()
  const [editing, edit] = useState(null),
    [photo, setPhoto] = useState(),
    [removing, remove] = useState(false)
  const [busy, wait] = useState(false),
    [error, warn] = useState(''),
    [notice, tell] = useState('')
  const file = useRef()
  const count = (p) => games.filter((g) => g.sponsorId === p.id).length
  const loans = new Map()
  for (const g of games) {
    if (!g.loan) continue
    const id = g.loan.playerId
    if (!loans.has(id)) loans.set(id, [])
    loans.get(id).push(g.name)
  }
  const outstanding = loans.get(editing?.id) || []
  function select(p) {
    edit(p)
    setPhoto(undefined)
    warn('')
    tell('')
    remove(false)
  }
  function read(image) {
    if (!image) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(image.type) || image.size > 8 * 1024 * 1024)
      return warn('请选择不超过 8 MB 的 JPG、PNG 或 WebP 图片。')
    const reader = new FileReader()
    wait(true)
    warn('')
    reader.onload = () => setPhoto(reader.result)
    reader.onerror = () => warn('读取失败，请重新选择图片。')
    reader.onloadend = () => wait(false)
    reader.readAsDataURL(image)
  }
  async function submit(e) {
    e.preventDefault()
    wait(true)
    warn('')
    try {
      const path = editing.id ? 'players/' + editing.id : 'players'
      const name = editing.name.trim()
      await request(
        path,
        removing ? {} : { name, avatar: photo },
        removing ? 'DELETE' : editing.id ? 'PUT' : 'POST',
      )
      await refresh()
      select(null)
      tell((removing ? '已删除' : editing.id ? '已更新' : '已添加') + '「' + name + '」')
    } catch (err) {
      warn(message(err))
    } finally {
      wait(false)
    }
  }
  const avatar = photo ?? editing?.avatar
  return (
    <Dialog
      kind="players-dialog"
      title={editing ? (removing ? '删除玩家？' : editing.id ? '编辑玩家' : '添加玩家') : '玩家管理'}
      onClose={close}
    >
      {!editing ? (
        <>
          <p>给常来的朋友建一份档案。赞助、借用、评分和计分共用头像和昵称，局域网访客可见。</p>
          <div className="people-bar">
            <b>
              <Users />
              {players.length} 位玩家
            </b>
            <button className="primary" onClick={() => select({ name: '' })}>
              <Plus />
              添加玩家
            </button>
          </div>
          {notice && <small role="status">{notice}</small>}
          {players.map((p) => (
            <button
              className="person-row"
              aria-label={'编辑玩家 ' + p.name}
              key={p.id}
              onClick={() => select(p)}
            >
              <Avatar player={p} />
              <b>{p.name}</b>
              <small>
                {count(p) ? '赞助 ' + count(p) + ' 款' : '未赞助'}
                {loans.has(p.id) && <> · 借用 {loans.get(p.id).length} 款</>}
              </small>
              <PenLine />
            </button>
          ))}
          {!players.length && <div className="people-empty">还没有玩家，先添加一位吧。</div>}
        </>
      ) : (
        <form onSubmit={submit}>
          {removing ? (
            <>
              <p>删除「{editing.name}」及其头像？已有评分和战绩会保留昵称和分数。</p>
              <div className="actions">
                <button type="button" className="outline" onClick={() => remove(false)}>
                  取消
                </button>
                <button className="danger" disabled={busy}>
                  确认删除
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="photo-edit">
                <Avatar player={{ ...editing, avatar }} />
                <div>
                  <input
                    type="file"
                    hidden
                    ref={file}
                    aria-label="选择头像图片"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => {
                      read(e.target.files[0])
                      e.target.value = ''
                    }}
                  />
                  <button
                    type="button"
                    className="outline"
                    disabled={busy}
                    onClick={() => file.current.click()}
                  >
                    <ImagePlus />
                    {avatar ? '更换头像' : '上传头像'}
                  </button>
                  {avatar && (
                    <button type="button" disabled={busy} className="red" onClick={() => setPhoto('')}>
                      移除头像
                    </button>
                  )}
                </div>
              </div>
              <small>上传后居中裁成方形。支持 JPG、PNG、WebP，最大 8 MB。</small>
              <label>
                昵称或简称
                <input
                  required
                  data-focus
                  maxLength={24}
                  placeholder="例如 小夏"
                  value={editing.name}
                  onChange={(e) => edit({ ...editing, name: e.target.value })}
                />
              </label>
              {editing.id && count(editing) > 0 && (
                <small>
                  改名将同步到 {count(editing)} 款桌游。删除档案前，请先更换或清空这些桌游的赞助人。
                </small>
              )}
              {editing.id && outstanding.length > 0 && (
                <p>
                  尚未归还
                  {outstanding.map((name) => '《' + name + '》').join('、')}
                  。请先在桌游详情中登记归还，再删除玩家。
                </p>
              )}
              <div className="actions">
                {editing.id && (
                  <button
                    type="button"
                    className="red"
                    disabled={busy || !!count(editing) || !!outstanding.length}
                    onClick={() => remove(true)}
                  >
                    <Trash2 />
                    删除
                  </button>
                )}
                <button type="button" className="outline" disabled={busy} onClick={() => select(null)}>
                  取消
                </button>
                <button className="primary" disabled={busy || !editing.name.trim()}>
                  保存玩家
                </button>
              </div>
            </>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </form>
      )}
    </Dialog>
  )
}
