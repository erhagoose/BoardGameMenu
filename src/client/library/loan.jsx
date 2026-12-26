import React, { useState } from 'react'
import { ArrowUpRight, LibraryBig, RotateCcw } from 'lucide-react'
import { Dialog, message, request } from '../common'
import { Avatar, lookup, PlayerChoices, useProfiles } from '../players/profiles'

export function LoanInfo({ loan }) {
  const borrower = lookup(useProfiles(), '', loan.playerId)
  return (
    <div className="loan-info">
      <Avatar player={borrower} />
      <div>
        <b>已借给 {borrower?.name || '未知玩家'}</b>
        <small>
          <time dateTime={loan.borrowedOn}>{loan.borrowedOn}</time> 借出
        </small>
      </div>
    </div>
  )
}

function LoanDialog({ game, close, manage, done }) {
  const players = useProfiles()
  const [playerId, select] = useState('')
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const selected = players.find((p) => p.id === playerId)
  const { loan } = game
  async function save() {
    wait(true)
    try {
      const path = 'games/' + game.id + '/loan'
      if (loan) await request(path, { loanId: loan.id }, 'DELETE')
      else await request(path, { playerId })
      await done(
        loan ? '《' + game.name + '》已归还上架' : '《' + game.name + '》已借给' + selected.name,
      )
    } catch (e) {
      warn(message(e))
      wait(false)
    }
  }
  return (
    <Dialog kind="loan-dialog" title={loan ? '登记归还' : '登记借出'} onClose={() => !busy && close()}>
      {loan ? (
        <>
          <p>确认《{game.name}》已归还并放回架上？</p>
          <LoanInfo loan={loan} />
        </>
      ) : (
        <>
          <p>谁借走了《{game.name}》？</p>
          <PlayerChoices selected={selected?.name} choose={(_, id) => select(id)} />
          <small>
            {players.length ? '借出期间，随机选游戏会跳过这款桌游。' : '请先在玩家管理中添加借用人。'}
          </small>
        </>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="actions">
        {!loan && (
          <button className="back" disabled={busy} onClick={manage}>
            玩家管理
          </button>
        )}
        <button className="outline" disabled={busy} onClick={close}>
          取消
        </button>
        <button className="primary" disabled={busy || (!loan && !selected)} onClick={save}>
          {loan ? '确认归还' : '确认借出'}
        </button>
      </div>
    </Dialog>
  )
}

export function LoanPanel({ game, admin, manage, done }) {
  const [open, show] = useState(false)
  if (!admin && !game.loan) return null
  return (
    <>
      <div className={'loan-panel' + (game.loan ? ' out' : '')}>
        {game.loan ? (
          <LoanInfo loan={game.loan} />
        ) : (
          <b>
            <LibraryBig />
            在架
          </b>
        )}
        {admin && (
          <button className="outline" aria-haspopup="dialog" onClick={() => show(true)}>
            {game.loan ? (
              <>
                <RotateCcw />
                登记归还
              </>
            ) : (
              <>
                <ArrowUpRight />
                登记借出
              </>
            )}
          </button>
        )}
      </div>
      {open && <LoanDialog game={game} close={() => show(false)} manage={manage} done={done} />}
    </>
  )
}
