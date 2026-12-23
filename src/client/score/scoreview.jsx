import { Avatar, lookup, useProfiles } from '../players/profiles'
import React from 'react'
import { Crown, Trophy, ListOrdered, PenLine } from 'lucide-react'
import { project, standings } from '../../shared/scoring'
export const points = (value) => (value > 0 ? '+' + value : String(value))
export function Badge({ index, name, id }) {
  if (!name?.trim()) return <span className={'player-badge badge-' + (index % 6)}>{index + 1}</span>
  return <PlayerFace name={name} id={id} className="player-badge" />
}

export function PlayerFace({ name, id, className }) {
  const player = lookup(useProfiles(), name, id)
  const label = name.trim()
  const seat = !player && /^玩家 (\d+)$/.exec(label)
  return <Avatar player={player || { name: label }} className={className} fallback={seat?.[1]} />
}

export function WinnerNames({ winners, playerIds }) {
  return (
    <span className="winner-names">
      {winners.map(({ name, i }) => (
        <span className="named-player" key={i}>
          <PlayerFace name={name} id={playerIds?.[i]} />
          <b>{name}</b>
        </span>
      ))}
    </span>
  )
}

export function Leaderboard({ snapshot }) {
  const { names, values, rules, round, finished, last } = snapshot
  const ordered = standings(names, values, rules.win)
  return (
    <div className="score-panel leaderboard">
      <div className="score-sub">
        <h2>
          <Trophy />
          {finished ? '最终排名' : '实时排名'}
        </h2>
        <small>{rules.win === 'high' ? '高分胜' : '低分胜'}</small>
      </div>
      {ordered.map(({ i, name, total, rank }) => (
        <div className={'rank-item ' + (rank === 1 && round ? 'leading' : '')} key={i}>
          <span>{rank === 1 && round ? <Crown /> : rank}</span>
          <PlayerFace name={name} id={snapshot.playerIds?.[i]} />
          <b>{name}</b>
          <small>{round ? points(last[i]) : ''}</small>
          <strong>{total}</strong>
        </div>
      ))}
    </div>
  )
}

export function RoundTable({ board, edit }) {
  const { names, rounds, rules } = board
  const sums = project(board).values
  return (
    <div className="score-panel round-log">
      <div className="score-sub">
        <h2>
          <ListOrdered />
          每轮明细
        </h2>
        <small>共 {rounds.length} 轮</small>
      </div>
      {!rounds.length ? (
        <small>保存第一轮后，可以在这里查看和修改每轮分数。</small>
      ) : (
        <div className="round-scroll">
          <table>
            <thead>
              <tr>
                <th>轮次</th>
                {names.map((n, i) => (
                  <th key={i}>
                    <span className="named-player">
                      <PlayerFace name={n} id={board.playerIds?.[i]} />
                      {n}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rounds
                .map((row, i) => (
                  <tr key={i}>
                    <th>
                      {edit ? (
                        <button onClick={() => edit(i)}>
                          第 {i + 1} 轮<PenLine />
                        </button>
                      ) : (
                        '第 ' + (i + 1) + ' 轮'
                      )}
                      {board.roundDates?.[i] && (
                        <small className="round-date">{board.roundDates[i]}</small>
                      )}
                    </th>
                    {row.map((v, j) => (
                      <td key={j}>{points(v)}</td>
                    ))}
                  </tr>
                ))
                .reverse()}
              {rules.initial !== 0 && (
                <tr>
                  <th>起始分</th>
                  {names.map((_, i) => (
                    <td key={i}>{rules.initial}</td>
                  ))}
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr>
                <th>合计</th>
                {sums.map((s, i) => (
                  <td key={i}>{s}</td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  )
}
