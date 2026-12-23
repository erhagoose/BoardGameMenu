import React from 'react'
import { SlidersHorizontal, ChevronDown } from 'lucide-react'
import { defaults, checkRules, ruleText, maxPlayers } from '../../shared/scoring'

export function numericRules(r) {
  return {
    count: Number(r.count),
    win: r.win,
    end: r.end,
    limit: Number(r.limit),
    initial: Number(r.initial),
    step: Number(r.step),
  }
}
export function RuleFields({ rules: r, onChange, includeCount = false }) {
  function field(key, label, min = 1, max = 999999) {
    return (
      <label>
        {label}
        <input
          required
          type="number"
          inputMode={min < 0 ? undefined : 'numeric'}
          min={min}
          max={max}
          value={r[key]}
          onChange={(e) => onChange({ ...r, [key]: e.target.value })}
        />
      </label>
    )
  }
  return (
    <div className="rule-fields">
      {includeCount && field('count', '默认人数', 1, maxPlayers)}
      <label>
        获胜条件
        <select value={r.win} onChange={(e) => onChange({ ...r, win: e.target.value })}>
          <option value="high">高分胜</option>
          <option value="low">低分胜</option>
        </select>
      </label>
      <label>
        结束提醒
        <select
          value={r.end}
          onChange={(e) =>
            onChange({ ...r, end: e.target.value, limit: e.target.value === 'rounds' ? 5 : 100 })
          }
        >
          <option value="manual">手动结束</option>
          <option value="target">达到目标分</option>
          <option value="rounds">固定轮数</option>
        </select>
      </label>
      {r.end !== 'manual' && field('limit', r.end === 'rounds' ? '轮数' : '目标分')}
      {field('initial', '每人起始分', -999999)}
      {field('step', '每次加减分值')}
    </div>
  )
}
export function GameRules({ game, update }) {
  const r = defaults(game)
  const warning = checkRules(numericRules(r))
  return (
    <details className="game-rules">
      <summary>
        <SlidersHorizontal />
        默认计分设置
        <small>
          {r.count} 人 · {ruleText(r)}
        </small>
        <ChevronDown />
      </summary>
      <RuleFields rules={r} onChange={update} includeCount />
      <div>
        <small>保存后，所有设备从这款游戏新开局时都会使用这套设置。</small>
        {game.scoring && (
          <button type="button" onClick={() => update(null)}>
            恢复推荐设置
          </button>
        )}
      </div>
      {warning && <small className="red">{warning}</small>}
    </details>
  )
}
