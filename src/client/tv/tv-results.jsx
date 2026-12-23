import React, { useState, useEffect } from 'react'
import { Crown, Trophy, Users, Layers, Flag, ListOrdered, Sparkle } from 'lucide-react'
import { finalStandings } from '../../shared/scoring'
import { PlayerFace, points } from '../score/scoreview'
import './tv-results.css'

function Laurels() {
  return (
    <svg className="victory-leaves" viewBox="0 0 240 160" aria-hidden="true">
      {[1, -1].map((s) => (
        <g key={s} transform={s < 0 ? 'translate(240 0) scale(-1 1)' : undefined}>
          <path d="M91 146 Q27 132 35 48" fill="none" stroke="currentColor" strokeWidth="2.4" />
          {[0, 1, 2, 3, 4, 5].map((i) => {
            const t = i / 6
            const x = 35 * (1 - t) ** 2 + 54 * t * (1 - t) + 91 * t * t,
              y = 48 * (1 - t) ** 2 + 264 * t * (1 - t) + 146 * t * t
            return (
              <g key={i} transform={'translate(' + x + ' ' + y + ') rotate(' + i * -13 + ')'}>
                <path d="M0 5 Q-17 -1 -14 -21 Q0 -14 0 5" />
                <path d="M0 6 Q2 -10 16 -12 Q14 2 0 6" />
              </g>
            )
          })}
        </g>
      ))}
    </svg>
  )
}

function scoreNumber(n) {
  const length = String(n).length
  if (length <= 6) return n
  return <span className={length > 10 ? 'huge-total' : 'big-total'}>{n}</span>
}

function Champion({ winners, lead, playerIds, cycle }) {
  const offset = (cycle % Math.ceil(winners.length / 4)) * 4
  const group = winners.slice(offset, offset + 4)
  const tied = winners.length > 1
  const total = winners[0].total
  return (
    <section className="tv-champ" aria-label={tied ? '并列冠军' : '本局冠军'}>
      <h2>
        <Trophy />
        {tied ? '并列冠军' : '本局冠军'}
      </h2>
      <div className={'champ-portraits count-' + group.length}>
        {group.map(({ i, name }) => (
          <div className="champ-person" key={i}>
            <div className="champ-medal">
              {group.length === 1 && (
                <>
                  <Laurels />
                  <Sparkle className="glint left" />
                  <Sparkle className="glint right" />
                </>
              )}
              <PlayerFace name={name} id={playerIds?.[i]} />
              <Crown />
            </div>
            <b title={name}>{name}</b>
          </div>
        ))}
      </div>
      <div className="champ-total">
        <strong className={String(total).length > 7 ? 'long-score' : ''}>{total}</strong> 分
      </div>
      <div className="champ-note">
        {tied
          ? winners.length + ' 人并列第一'
          : lead === null
            ? '单人挑战'
            : '领先第二名 ' + lead + ' 分'}
      </div>
    </section>
  )
}

export function TVResults({ data }) {
  const { names, playerIds, rules, round, title } = data
  const { rows, winners, lead } = finalStandings(data)
  const pages = Math.ceil(rows.length / 8)
  const [cycle, advance] = useState(0)
  useEffect(() => {
    advance(0)
    if (pages === 1 && winners.length <= 4) return
    const id = setInterval(() => advance((n) => n + 1), 6500)
    return () => clearInterval(id)
  }, [pages, winners.length, title, round])
  const page = cycle % pages
  const entries = rows.slice(page * 8, page * 8 + 8)
  return (
    <section className="tv-results" aria-label="对局结算">
      <div className="tv-result-title">
        <span>对局结束</span>
        <h1 title={title}>{title}</h1>
        <div>
          <Users />
          {names.length} 人
        </div>
        <div>
          <Layers />
          {round} 轮
        </div>
        <div>
          <Flag />
          {rules.win === 'low' ? '低分胜' : '高分胜'}
        </div>
      </div>
      <div className="tv-result-body">
        <Champion winners={winners} lead={lead} playerIds={playerIds} cycle={cycle} />
        <section className="tv-standings">
          <h2>
            <ListOrdered />
            最终排名
            {pages > 1 && (
              <span>
                第 {page + 1} / {pages} 页
              </span>
            )}
          </h2>
          <table className={entries.length > 5 ? 'dense' : ''} aria-label="最终排名">
            <thead>
              <tr>
                <th>名次</th>
                <th>玩家</th>
                <th>末轮变化</th>
                <th>距第一名</th>
                <th>总分</th>
              </tr>
            </thead>
            <tbody>
              {entries.map(({ i, name, total, rank, last, gap }, j) => (
                <tr
                  key={i}
                  className={
                    rank === 1 ? (entries[j + 1]?.rank === 1 ? 'winning' : 'winning last-winner') : ''
                  }
                >
                  <td>
                    <span data-rank={rank}>{rank}</span>
                  </td>
                  <th scope="row">
                    <div>
                      <PlayerFace name={name} id={playerIds?.[i]} />
                      <b title={name}>{name}</b>
                    </div>
                  </th>
                  <td>{points(last)}</td>
                  <td>{gap ? scoreNumber(gap) : '—'}</td>
                  <td>{scoreNumber(total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </section>
  )
}
