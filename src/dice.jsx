import React, { useEffect, useState } from 'react'
import { Dices, LockKeyhole, Minus, Plus, Trash2, RotateCcw, Bookmark, Check } from 'lucide-react'
import { diceTotal, maxDice, rollDice } from '../tabletop'
import { validScore } from '../scoring'
import { useLocal } from './common'

const standard = [2, 4, 6, 8, 10, 12, 20, 100]
const group = (count = 1, type = '6') => ({ count, type, sides: '16', text: '' })
export const starter = { groups: [group(2)], bonus: '0' }
const dots = [[], [5], [1, 9], [1, 5, 9], [1, 3, 7, 9], [1, 3, 5, 7, 9], [1, 3, 4, 6, 7, 9]]
const rotations = [
  'rotateY(0deg)',
  'rotateY(180deg)',
  'rotateY(90deg)',
  'rotateY(-90deg)',
  'rotateX(90deg)',
  'rotateX(-90deg)',
]
const turns = [
  '',
  '',
  'rotateY(-90deg)',
  'rotateX(-90deg)',
  'rotateX(90deg)',
  'rotateY(90deg)',
  'rotateY(180deg)',
]
function Die({ die: { value, sides }, index }) {
  const hue = [39, 13, 184, 267, 211, 338][index % 6]
  return (
    <span
      className="die-flight"
      aria-hidden="true"
      style={{
        '--hue': hue,
        '--lag': (index % 5) * 32 + 'ms',
        '--drift': (index % 2 ? 1 : -1) * 0.12 + 'em',
      }}
    >
      {sides === 6 ? (
        <span className="die-cube" style={{ '--face': turns[value] || 'rotateY(0deg)' }}>
          {[1, 6, 2, 5, 3, 4].map((face, i) => (
            <span key={face} style={{ transform: rotations[i] + ' translateZ(.49em)' }}>
              {dots[face].map((dot) => (
                <i key={dot} style={{ gridArea: Math.ceil(dot / 3) + ' / ' + (((dot - 1) % 3) + 1) }} />
              ))}
            </span>
          ))}
        </span>
      ) : (
        <span
          data-sides={sides}
          className={'gem-die ' + (sides === 2 ? 'coin' : !sides ? 'symbol' : 'poly')}
        >
          <b
            style={{
              fontSize:
                !sides && String(value).length > 6
                  ? '.16em'
                  : String(value).length >= 3
                    ? '.24em'
                    : '.36em',
            }}
          >
            {value}
          </b>
        </span>
      )}
    </span>
  )
}
const signed = (n) => (n > 0 ? '+' + n : String(n))
function notation(config) {
  return (
    config.groups
      .map((g) =>
        g.type === 'text'
          ? g.count + ' 颗图案骰'
          : g.count + 'D' + (g.type === 'number' ? g.sides : g.type),
      )
      .join(' + ') + (Number(config.bonus) ? ' ' + signed(Number(config.bonus)) : '')
  )
}
export function DiceStage({ roll, lock, rolling = false, preview = false }) {
  const total = diceTotal(roll)
  const count = roll.dice.length
  return (
    <div className={'dice-stage' + (rolling ? ' tossing' : '')} aria-live="polite">
      <div
        className={'dice-tray ' + (count > 12 ? 'many' : count > 6 ? 'several' : count > 3 ? 'few' : '')}
      >
        {roll.dice.map((die, i) => {
          const fixed = die.held
          const label =
            '第 ' + (i + 1) + ' 颗，' + (die.sides ? 'D' + die.sides : '图案骰') + '，' + die.value
          const face = (
            <>
              <Die die={die} index={i} />
              <small>
                {fixed && <LockKeyhole />}
                {count > 6 && !rolling && !preview
                  ? String(die.value)
                  : die.sides
                    ? 'D' + die.sides
                    : '自定义'}
                {count <= 6 && die.sides === 6 && !rolling && !preview ? ' · ' + die.value : ''}
              </small>
            </>
          )
          return lock && !preview ? (
            <button
              key={i}
              className={'die-tile' + (fixed ? ' held' : '')}
              aria-pressed={fixed}
              aria-label={label}
              onClick={() => !rolling && lock(i)}
            >
              {face}
            </button>
          ) : (
            <div key={i} className={'die-tile' + (die.held ? ' held' : '')} aria-label={label}>
              {face}
            </div>
          )
        })}
      </div>
      <div className="roll-total">
        {preview ? (
          '准备掷骰'
        ) : rolling ? (
          '掷骰中…'
        ) : total === null ? (
          '已掷出 ' + count + ' 颗'
        ) : (
          <>
            {roll.dice.some((d) => !d.sides) ? '数字合计' : '合计'} <strong>{total}</strong>
            {!!roll.bonus && <span>含修正 {signed(roll.bonus)}</span>}
          </>
        )}
      </div>
    </div>
  )
}
export function CastDice({ roll }) {
  const [rolling, set] = useState(!!roll.animate)
  useEffect(() => {
    const t = setTimeout(() => set(false), 940)
    return () => clearTimeout(t)
  }, [])
  return <DiceStage roll={roll} rolling={rolling} />
}

function Pool({ config, update }) {
  const { groups, bonus } = config
  const count = groups.reduce((sum, g) => sum + g.count, 0)
  function patch(i, change) {
    update({ ...config, groups: groups.map((g, j) => (i === j ? { ...g, ...change } : g)) })
  }
  return (
    <>
      {groups.map((g, i) => (
        <div className="dice-group" key={i}>
          <div className="pool-row">
            <select
              aria-label={'第 ' + (i + 1) + ' 组骰子类型'}
              value={g.type}
              onChange={(e) => patch(i, { type: e.target.value })}
            >
              {standard.map((n) => (
                <option value={n} key={n}>
                  D{n} · {n} 面
                </option>
              ))}
              <option value="number">自定义面数</option>
              <option value="text">文字与图案</option>
            </select>
            <div className="dice-count">
              <button
                aria-label="减少骰子"
                disabled={g.count <= 1}
                onClick={() => patch(i, { count: g.count - 1 })}
              >
                <Minus />
              </button>
              <b>{g.count} 颗</b>
              <button
                aria-label="增加骰子"
                disabled={count >= maxDice}
                onClick={() => patch(i, { count: g.count + 1 })}
              >
                <Plus />
              </button>
            </div>
            {groups.length > 1 && (
              <button
                aria-label="删除这组"
                className="icon"
                onClick={() => update({ ...config, groups: groups.filter((_, j) => j !== i) })}
              >
                <Trash2 />
              </button>
            )}
          </div>
          {g.type === 'number' && (
            <label>
              面数（2–1000）
              <input
                type="number"
                inputMode="numeric"
                value={g.sides}
                min={2}
                max={1000}
                onChange={(e) => patch(i, { sides: e.target.value })}
              />
            </label>
          )}
          {g.type === 'text' && (
            <label>
              骰面内容
              <textarea
                value={g.text}
                maxLength={1300}
                rows={2}
                placeholder="进攻，防御，防御，🍀，休息，重掷"
                onChange={(e) => patch(i, { text: e.target.value })}
              />
              <small>逗号或换行分隔，每项代表一面。重复填写可增加出现概率。</small>
            </label>
          )}
        </div>
      ))}
      <div className="pool-more">
        <button
          className="score-link"
          disabled={groups.length >= 6 || count >= maxDice}
          onClick={() => update({ ...config, groups: [...groups, group()] })}
        >
          <Plus />
          混掷另一组
        </button>
        <label>
          修正值
          <input
            type="number"
            min="-999"
            max="999"
            value={bonus}
            onChange={(e) => update({ ...config, bonus: e.target.value })}
          />
        </label>
      </div>
    </>
  )
}

function AddScore({ names, draft, change, total, done }) {
  const [seat, select] = useState('')
  const next = Number(draft[seat] || 0) + total
  const valid = seat !== '' && validScore(next)
  return (
    <div className="roll-apply">
      <select aria-label="加到本轮得分" value={seat} onChange={(e) => select(e.target.value)}>
        <option value="">选择玩家记分</option>
        {names.map((n, i) => (
          <option key={i} value={i}>
            {n}
          </option>
        ))}
      </select>
      <button
        className="outline"
        disabled={!valid}
        onClick={() => {
          change(draft.map((v, i) => (i === Number(seat) ? String(next) : v)))
          done()
        }}
      >
        本轮 {signed(total)}
      </button>
      {seat !== '' && !valid && <small className="red">请检查本轮得分是否超出范围</small>}
    </div>
  )
}

export function DicePanel({ data, set, board, draft, change, close }) {
  const { config, history, current } = data
  const held = current?.dice.flatMap((d, i) => (d.held ? [i] : [])) || []
  function lock(index) {
    const dice = current.dice.map((d, i) => (i === index ? { ...d, held: !d.held } : d))
    set({ ...data, current: { ...current, dice } })
  }
  const [rolling, animate] = useState(false)
  const [favorites, save] = useLocal('shelf.dice.presets', [])
  const [title, name] = useState('')
  useEffect(() => {
    if (!rolling) return
    const timer = setTimeout(() => animate(false), 940)
    return () => clearTimeout(timer)
  }, [rolling])
  let warning = '',
    preview
  try {
    preview = rollDice(config, null, [], (size) => Math.floor(size / 2))
  } catch (e) {
    warning = e.message
  }
  function update(next) {
    set({ ...data, config: next, current: null })
  }
  function toss(keep) {
    if (rolling || warning) return
    const result = rollDice(config, current, keep)
    const entry = { ...result, label: notation(config) }
    set({ ...data, current: result, history: [entry, ...history].slice(0, 20) })
    animate(true)
  }
  const allHeld = current && held.length === current.dice.length
  const total = current && diceTotal(current)
  return (
    <>
      {current || preview ? (
        <DiceStage roll={current || preview} rolling={rolling} preview={!current} lock={lock} />
      ) : (
        <p className="error" role="alert">
          {warning}
        </p>
      )}
      <div className="toss-row">
        <button
          className="primary"
          data-focus
          aria-disabled={!!warning || rolling}
          onClick={() => toss(allHeld ? [] : held)}
        >
          <Dices />
          {rolling
            ? '掷骰中…'
            : held.length
              ? allHeld
                ? '全部重掷'
                : '重掷未锁定的骰子'
              : current
                ? '再掷一次'
                : '掷骰子'}
        </button>
        {!!held.length && !allHeld && (
          <button className="outline" disabled={rolling} onClick={() => toss([])}>
            全部重掷
          </button>
        )}
      </div>
      {current && !rolling && <small className="dice-help">点骰子可锁定，重掷时保留点数。</small>}
      {board && current && !rolling && total !== null && !current.applied && (
        <AddScore
          names={board.names}
          draft={draft}
          change={change}
          total={total}
          done={() => {
            set({ ...data, current: { ...current, applied: true } })
            close()
          }}
        />
      )}
      <fieldset disabled={rolling} className="dice-options">
        <Pool config={config} update={update} />
        <details>
          <summary>
            <Bookmark />
            常用组合{favorites.length ? ' · ' + favorites.length : ''}
          </summary>
          <div className="preset-quick">
            {[
              [1, '6'],
              [2, '6'],
              [3, '6'],
              [1, '20'],
            ].map(([count, type]) => (
              <button
                key={count + type}
                onClick={() => update({ groups: [group(count, type)], bonus: '0' })}
              >
                {count}D{type}
              </button>
            ))}
          </div>
          {favorites.map((p) => (
            <div key={p.name} className="saved-roll">
              <button onClick={() => update(p.config)}>
                {p.name}
                <small>{notation(p.config)}</small>
              </button>
              <button
                className="icon"
                aria-label={'删除组合 ' + p.name}
                onClick={() => save(favorites.filter((x) => x !== p))}
              >
                <Trash2 />
              </button>
            </div>
          ))}
          <div className="pool-row">
            <input
              aria-label="组合名"
              placeholder="给当前组合起名"
              value={title}
              maxLength={20}
              onChange={(e) => name(e.target.value)}
            />
            <button
              className="outline"
              disabled={!!warning || !title.trim()}
              onClick={() => {
                save([
                  { name: title.trim(), config },
                  ...favorites.filter((p) => p.name !== title.trim()),
                ])
                name('')
              }}
            >
              <Check />
              {favorites.some((p) => p.name === title.trim()) ? '更新组合' : '保存组合'}
            </button>
          </div>
        </details>
      </fieldset>
      {!!history.length && (
        <details className="roll-log">
          <summary>
            <RotateCcw />
            最近掷骰 · {history.length}
          </summary>
          {history.map((r) => (
            <div key={r.at}>
              <time>{new Date(r.at).toLocaleTimeString('zh-CN', { hour12: false })}</time>
              <span>
                <small>{r.label}</small>
                {r.dice.map((d) => d.value).join(' · ')}
              </span>
              <b>{diceTotal(r) ?? '—'}</b>
            </div>
          ))}
        </details>
      )}
    </>
  )
}
