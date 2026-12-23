import React, { useState, useEffect } from 'react'
import { ShieldCheck, Smartphone, RefreshCw, Trash2 } from 'lucide-react'
import { Dialog, request, message } from '../common'

export function useAccess(offline) {
  const [identity, set] = useState(null)
  useEffect(() => {
    if (offline) return
    let alive = true
    function refresh() {
      request('scorers/me')
        .then((v) => {
          if (alive) {
            set(v)
            if (v.label)
              try {
                sessionStorage.removeItem('score.request')
              } catch {}
          }
        })
        // A network interruption must not discard an edit. Every write rechecks access.
        .catch(() => {})
    }
    refresh()
    const timer = setInterval(refresh, 5000)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [offline])
  return identity?.admin ? '管理员' : identity?.label
}
export function PairScoreDevice() {
  const [error, warn] = useState('')
  const [pending, set] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem('score.request'))
    } catch {
      return null
    }
  })
  const [now, clock] = useState(Date.now())
  const [sending, send] = useState(false)
  useEffect(() => {
    const id = setInterval(() => clock(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  const apply = async (e) => {
    e.preventDefault()
    const label = new FormData(e.currentTarget).get('label')
    send(true)
    try {
      const next = { ...(await request('scorers/request', { label })), label }
      clock(Date.now())
      set(next)
      warn('')
      try {
        sessionStorage.setItem('score.request', JSON.stringify(next))
      } catch {}
    } catch (err) {
      warn(message(err))
    } finally {
      send(false)
    }
  }
  return (
    <div className="pair-score">
      <ShieldCheck />
      <h3>申请家庭战绩权限</h3>
      <p>授权后可以查看家庭战绩、保存对局和修改自己提交的记录。无需共享管理员密码。</p>
      {pending?.until > now ? (
        <>
          <div className="pair-number">{pending.code}</div>
          <p>
            请管理员在「管理半日闲 → 计分设备」输入此码。
            <br />
            {pending.label} · 剩余 {Math.ceil((pending.until - now) / 1000)} 秒，批准后自动进入。
          </p>
        </>
      ) : (
        <form onSubmit={apply}>
          <input
            name="label"
            maxLength={32}
            required
            aria-label="设备名称"
            placeholder="设备名称，例如客厅电视"
          />
          <button disabled={sending} className="primary">
            获取申请码
          </button>
        </form>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  )
}
export function Devices({ close }) {
  const [info, set] = useState({ waiting: [], devices: [] })
  const [status, tell] = useState('')
  const [device, confirm] = useState(null)
  const load = () =>
    request('scorers')
      .then(set)
      .catch((e) => tell(message(e)))
  useEffect(() => {
    load()
    const t = setInterval(load, 5000)
    return () => clearInterval(t)
  }, [])
  async function approve(e) {
    e.preventDefault()
    const form = e.currentTarget,
      code = new FormData(form).get('code')
    try {
      const result = await request('scorers/approve', { code })
      form.reset()
      tell('已授权 ' + result.label)
      load()
    } catch (e) {
      tell(message(e))
    }
  }
  return (
    <Dialog title="计分设备" onClose={close} kind="devices">
      <p>
        让家人在「战绩 → 家庭战绩」获取申请码。核对设备名称和申请码后授权，该设备只能管理自己提交的战绩。
      </p>
      <form onSubmit={approve}>
        <input
          name="code"
          required
          inputMode="numeric"
          placeholder="6 位申请码"
          pattern="[0-9]{6}"
          maxLength={6}
          aria-label="申请码"
        />
        <button className="primary">确认授权</button>
      </form>
      <small role="status">{status}</small>
      <h4>
        等待授权（{info.waiting.length}）
        <button className="icon" aria-label="刷新申请" onClick={load}>
          <RefreshCw />
        </button>
      </h4>
      {info.waiting.map((p, i) => (
        <div className="device-line" key={i}>
          <Smartphone />
          <b>{p.label}</b>
          <small>待核对</small>
        </div>
      ))}
      <h4>已授权（{info.devices.length}）</h4>
      {info.devices.map((d) => (
        <div key={d.id} className="device-line">
          <ShieldCheck />
          <b>{d.label}</b>
          <small>{new Date(d.created).toLocaleDateString('zh-CN')}</small>
          <button className="icon red" aria-label={'撤销授权 ' + d.label} onClick={() => confirm(d)}>
            <Trash2 />
          </button>
        </div>
      ))}
      {device && (
        <div>
          <p>确定撤销「{device.label}」的权限？已有战绩将保留。</p>
          <div className="actions">
            <button className="outline" onClick={() => confirm(null)}>
              取消
            </button>
            <button
              className="danger"
              onClick={async () => {
                try {
                  await request('scorers/' + device.id, {}, 'DELETE')
                  tell('已撤销授权')
                  confirm(null)
                  load()
                } catch (err) {
                  tell(message(err))
                }
              }}
            >
              确认撤销
            </button>
          </div>
        </div>
      )}
    </Dialog>
  )
}
