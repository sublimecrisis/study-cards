import { useState } from 'react'
import { Link } from 'react-router-dom'
import { STATUS_LABEL, type Status } from './srs'
import { scopeQuery, type Scope } from './scope'
import type { Breakdown } from './stats'
import type { QuizResult } from './types'

// Ordinal one-hue ramp (validated light & dark); "not studied" is the neutral track.
const ORDER: Status[] = ['mastered', 'familiar', 'learning', 'new']

/** Stacked memory-status bar + legend. */
export function ProgressBar({ b, compact }: { b: Breakdown; compact?: boolean }) {
  if (!b.total) return null
  const pct = (n: number) => (n / b.total) * 100
  return (
    <div className="progress">
      <div className="pbar" role="img" aria-label={ORDER.map((s) => `${STATUS_LABEL[s]} ${b[s]}`).join(', ')}>
        {ORDER.map((s) =>
          b[s] ? <span key={s} className={`seg seg-${s}`} style={{ width: `${pct(b[s])}%` }} title={`${STATUS_LABEL[s]}: ${b[s]} (${Math.round(pct(b[s]))}%)`} /> : null,
        )}
      </div>
      {!compact && (
        <div className="plegend">
          {ORDER.map((s) => (
            <span key={s}>
              <i className={`swatch seg-${s}`} /> {STATUS_LABEL[s]} <b>{b[s]}</b>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

/** Mode buttons for a set / course / everything; with `filters`, also its own filter chips, else uses `filter`. */
export function StudyLauncher(props: { base: Omit<Scope, 'filter'>; due: number; filters?: { f: Scope['filter']; label: string }[]; filter?: Scope['filter'] }) {
  const { base, due, filters = [] } = props
  const [own, setFilter] = useState<Scope['filter']>('all')
  const filter = props.filter ?? own
  const q = scopeQuery({ ...base, filter })
  return (
    <div className="launcher">
      {filters.length > 1 && (
        <div className="chips">
          <span className="muted small">Study:</span>
          {filters.map(({ f, label }) => (
            <button key={f} className={`chip ${f === filter ? 'on' : ''}`} onClick={() => setFilter(f)}>
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="modes">
        <Link className="mode" to={`/study/review?${q}`}>
          <span className="mode-icon">↻</span>
          <span>
            Review
            <small>{due ? `${due} due` : 'spaced repetition'}</small>
          </span>
        </Link>
        <Link className="mode" to={`/study/learn?${q}`}>
          <span className="mode-icon">◎</span>
          <span>
            Learn<small>guided rounds</small>
          </span>
        </Link>
        <Link className="mode" to={`/study/flashcards?${q}`}>
          <span className="mode-icon">▭</span>
          <span>
            Flashcards<small>flip & sort</small>
          </span>
        </Link>
        <Link className="mode" to={`/study/practice?${q}`}>
          <span className="mode-icon">☑</span>
          <span>
            Practice<small>multiple choice, no schedule</small>
          </span>
        </Link>
        <Link className="mode" to={`/study/feed?${q}`}>
          <span className="mode-icon">🔥</span>
          <span>
            Scroll<small>endless feed, XP & combos</small>
          </span>
        </Link>
        <Link className="mode" to={`/study/browse?${q}`}>
          <span className="mode-icon">☰</span>
          <span>
            Browse<small>read through</small>
          </span>
        </Link>
        <Link className="mode" to={`/quiz?${q}`}>
          <span className="mode-icon">✓</span>
          <span>
            Quiz<small>quick or custom</small>
          </span>
        </Link>
      </div>
    </div>
  )
}

/** Quiz score history: one column per quiz, oldest → newest. */
export function ScoreChart({ results, title = 'Quiz scores' }: { results: QuizResult[]; title?: string }) {
  const [hover, setHover] = useState<number | null>(null)
  if (!results.length) return null
  const last = results.slice(-20)
  const W = 320, H = 110, T = 8, L = 30, B = 14, gap = 2
  const bw = Math.min(24, (W - L) / last.length - gap)
  const y = (p: number) => T + (H - B - T) * (1 - p)
  const h = hover !== null ? last[hover] : null
  const avg = Math.round((last.reduce((n, r) => n + r.correct / r.total, 0) / last.length) * 100)
  return (
    <figure className="chart">
      <figcaption>
        <strong>{title}</strong> <span className="muted small">last {last.length} · average {avg}%</span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}, average ${avg}%`} onMouseLeave={() => setHover(null)}>
        {[0, 0.5, 1].map((p) => (
          <g key={p}>
            <line x1={L} x2={W} y1={y(p)} y2={y(p)} className="grid" />
            <text x={L - 4} y={y(p) + 3} className="tick" textAnchor="end">
              {p * 100}%
            </text>
          </g>
        ))}
        {last.map((r, i) => {
          const p = r.correct / r.total
          const x = L + 4 + i * (bw + gap)
          const top = y(p)
          return (
            <g key={r.id} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)}>
              <rect x={x - gap / 2} y={T} width={bw + gap} height={H - B - T} fill="transparent" />
              <path
                className={`col ${hover === i ? 'on' : ''}`}
                d={p > 0 ? `M${x},${H - B} V${top + Math.min(4, H - B - top)} q0,-4 4,-4 h${bw - 8} q4,0 4,4 V${H - B} Z` : ''}
              />
            </g>
          )
        })}
        <line x1={L} x2={W} y1={H - B} y2={H - B} className="axis" />
      </svg>
      <div className="chart-tip small">
        {h ? (
          <>
            {new Date(h.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · <b>{Math.round((h.correct / h.total) * 100)}%</b> ({h.correct}/{h.total}) · {h.label}
          </>
        ) : (
          <span className="muted">Hover or tap a column for details.</span>
        )}
      </div>
      <details className="small">
        <summary>Table</summary>
        <table className="tbl">
          <tbody>
            {[...last].reverse().map((r) => (
              <tr key={r.id}>
                <td>{new Date(r.at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</td>
                <td>{r.label}</td>
                <td>
                  {r.correct}/{r.total}
                </td>
                <td>{Math.round((r.correct / r.total) * 100)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}

/** Thin top progress line for study sessions. */
export const SessionBar = ({ done, total }: { done: number; total: number }) => (
  <div className="session-bar" role="progressbar" aria-valuenow={done} aria-valuemax={total}>
    <span style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
  </div>
)

export function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="kbd">{children}</kbd>
}

/** "Right, but I guessed": counts the answer as shaky so the card comes back sooner. */
export const GuessedButton = ({ onClick }: { onClick: () => void }) => (
  <button type="button" className="btn small guessed" title="Treat this as a miss so it comes back sooner" onClick={onClick}>
    I guessed
  </button>
)

export interface Col {
  key: string
  tick: string // x-axis label (only a few are drawn)
  value: number
  tip: React.ReactNode
}

/** Single-series column chart: hover/tap a column for its value, table underneath. */
export function ColumnChart({ title, sub, cols, fmt, table }: { title: string; sub?: string; cols: Col[]; fmt: (v: number) => string; table: [string, string] }) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 320, H = 110, T = 8, L = 30, B = 14, gap = 2
  const raw = Math.max(2, ...cols.map((c) => c.value))
  const step = 10 ** Math.floor(Math.log10(raw))
  const max = [2, 4, 6, 8, 10].map((m) => m * step).find((m) => m >= raw)! // even axis top so the midline is a whole number
  const bw = (W - L - 4) / cols.length - gap
  const y = (v: number) => T + (H - B - T) * (1 - v / max)
  const ticks = new Set([0, Math.floor((cols.length - 1) / 2), cols.length - 1])
  const h = hover !== null ? cols[hover] : null
  return (
    <figure className="chart">
      <figcaption>
        <strong>{title}</strong> {sub && <span className="muted small">{sub}</span>}
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title} onMouseLeave={() => setHover(null)}>
        {[0, max / 2, max].map((v) => (
          <g key={v}>
            <line x1={L} x2={W} y1={y(v)} y2={y(v)} className="grid" />
            <text x={L - 4} y={y(v) + 3} className="tick" textAnchor="end">
              {fmt(v)}
            </text>
          </g>
        ))}
        {cols.map((c, i) => {
          const x = L + 4 + i * (bw + gap)
          const top = y(c.value)
          const r = Math.min(4, bw / 2, H - B - top)
          return (
            <g key={c.key} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)}>
              <rect x={x - gap / 2} y={T} width={bw + gap} height={H - B - T + 12} fill="transparent" />
              <path className={`col ${hover === i ? 'on' : ''}`} d={c.value > 0 ? `M${x},${H - B} V${top + r} q0,-${r} ${r},-${r} h${bw - 2 * r} q${r},0 ${r},${r} V${H - B} Z` : ''} />
              {ticks.has(i) && (
                <text x={x + bw / 2} y={H - B + 11} className="tick" textAnchor={i === 0 ? 'start' : i === cols.length - 1 ? 'end' : 'middle'}>
                  {c.tick}
                </text>
              )}
            </g>
          )
        })}
        <line x1={L} x2={W} y1={H - B} y2={H - B} className="axis" />
      </svg>
      <div className="chart-tip small">{h ? h.tip : <span className="muted">Hover or tap a column for details.</span>}</div>
      <details className="small">
        <summary>Table</summary>
        <table className="tbl">
          <thead>
            <tr>
              <th>{table[0]}</th>
              <th>{table[1]}</th>
            </tr>
          </thead>
          <tbody>
            {cols.map((c) => (
              <tr key={c.key}>
                <td>{c.tick}</td>
                <td>{fmt(c.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}

// ---- Stats visuals: donut, heatmap, stacked histogram (plain SVG, hover + table) ----

export interface Slice {
  key: string
  label: string
  value: number
  className: string // fill comes from CSS (theme + dark mode)
}

/** Donut of parts of a whole; the centre shows `center`. */
export function DonutChart({ title, sub, slices, center, centerSub }: { title: string; sub?: string; slices: Slice[]; center: string; centerSub: string }) {
  const [hover, setHover] = useState<string | null>(null)
  const total = slices.reduce((n, s) => n + s.value, 0)
  const R = 52, r = 34, C = 60
  let a = -Math.PI / 2
  const arc = (from: number, to: number) => {
    const p = (ang: number, rad: number) => `${C + rad * Math.cos(ang)},${C + rad * Math.sin(ang)}`
    const big = to - from > Math.PI ? 1 : 0
    return `M${p(from, R)} A${R},${R} 0 ${big} 1 ${p(to, R)} L${p(to, r)} A${r},${r} 0 ${big} 0 ${p(from, r)} Z`
  }
  const h = slices.find((s) => s.key === hover)
  const pctOf = (v: number) => (total ? Math.round((v / total) * 100) : 0)
  return (
    <figure className="chart">
      <figcaption>
        <strong>{title}</strong> {sub && <span className="muted small">{sub}</span>}
      </figcaption>
      <div className="donut-wrap">
        <svg viewBox="0 0 120 120" className="donut" role="img" aria-label={`${title}: ${slices.map((s) => `${s.label} ${s.value}`).join(', ')}`} onMouseLeave={() => setHover(null)}>
          {total > 0 &&
            slices.map((s) => {
              if (!s.value) return null
              const span = (s.value / total) * Math.PI * 2
              const from = a
              a += span
              // a full circle can't be drawn as one arc: split it
              const d = span >= Math.PI * 2 - 1e-6 ? arc(from, from + Math.PI) + arc(from + Math.PI, from + Math.PI * 2 - 1e-4) : arc(from, a)
              return <path key={s.key} d={d} className={`${s.className} ${hover === s.key ? 'on' : ''}`} onMouseEnter={() => setHover(s.key)} onClick={() => setHover(s.key)} />
            })}
          <text x={C} y={C + 2} textAnchor="middle" className="donut-num">{center}</text>
          <text x={C} y={C + 15} textAnchor="middle" className="tick">{centerSub}</text>
        </svg>
        <ul className="legend small">
          {slices.map((s) => (
            <li key={s.key} className={hover === s.key ? 'on' : ''} onMouseEnter={() => setHover(s.key)} onMouseLeave={() => setHover(null)}>
              <span className={`swatch ${s.className}`} /> {s.label} <b>{s.value}</b> <span className="muted">{pctOf(s.value)}%</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="chart-tip small">{h ? <>{h.label} · <b>{h.value}</b> cards · {pctOf(h.value)}%</> : <span className="muted">Hover or tap a slice for details.</span>}</div>
    </figure>
  )
}

export interface HeatDay {
  day: number // local midnight
  minutes: number
  answers: number
}

/** Calendar heatmap: one column per week (Mon at top), shaded by minutes studied. */
export function Heatmap({ title, sub, days, levels }: { title: string; sub?: string; days: HeatDay[]; levels: number[] }) {
  const [hover, setHover] = useState<HeatDay | null>(null)
  const S = 13, G = 3, L = 18, T = 4
  const first = new Date(days[0].day)
  const offset = (first.getDay() + 6) % 7 // Monday = 0
  const weeks = Math.ceil((days.length + offset) / 7)
  // 0 = nothing studied; then one shade per band (<levels[0], …, ≥ last level)
  const level = (d: HeatDay) => {
    if (!d.answers && d.minutes <= 0) return 0
    const i = levels.findIndex((t) => d.minutes < t)
    return i === -1 ? levels.length + 1 : i + 1
  }
  const W = L + weeks * (S + G), H = T + 7 * (S + G)
  const fmt = (d: number) => new Date(d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
  return (
    <figure className="chart">
      <figcaption>
        <strong>{title}</strong> {sub && <span className="muted small">{sub}</span>}
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="heatmap" role="img" aria-label={title} onMouseLeave={() => setHover(null)}>
        {['M', 'W', 'F'].map((t, i) => (
          <text key={t} x={0} y={T + (i * 2) * (S + G) + S - 3} className="tick">{t}</text>
        ))}
        {days.map((d, i) => {
          const k = i + offset
          return (
            <rect
              key={d.day}
              x={L + Math.floor(k / 7) * (S + G)}
              y={T + (k % 7) * (S + G)}
              width={S}
              height={S}
              rx={3}
              className={`heat l${level(d)} ${hover?.day === d.day ? 'on' : ''}`}
              onMouseEnter={() => setHover(d)}
              onClick={() => setHover(d)}
            />
          )
        })}
      </svg>
      <div className="legend small heat-legend">
        {[0, ...levels, Infinity].map((t, i, a) => (
          <span key={i} className="heat-key">
            <span className={`swatch heat l${i}`} /> {i === 0 ? 'none' : t === Infinity ? `${a[i - 1]}+ min` : i === 1 ? `<${t} min` : `${a[i - 1]}–${t} min`}
          </span>
        ))}
      </div>
      <div className="chart-tip small">{hover ? <>{fmt(hover.day)} · <b>{hover.minutes} min</b> · {hover.answers} answers</> : <span className="muted">Hover or tap a day for details.</span>}</div>
      <details className="small">
        <summary>Table</summary>
        <table className="tbl">
          <tbody>
            {[...days].reverse().filter((d) => d.answers).map((d) => (
              <tr key={d.day}><td>{fmt(d.day)}</td><td>{d.minutes} min</td><td>{d.answers} answers</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}

export interface Bin {
  label: string
  right: number
  wrong: number
}

/** Histogram with right (bottom) and wrong (top) stacked in each bin. */
export function StackedHistogram({ title, sub, bins }: { title: string; sub?: string; bins: Bin[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 320, H = 120, T = 8, L = 30, B = 16, gap = 6
  const raw = Math.max(2, ...bins.map((b) => b.right + b.wrong))
  const step = 10 ** Math.floor(Math.log10(raw))
  const max = [2, 4, 6, 8, 10].map((m) => m * step).find((m) => m >= raw)!
  const bw = (W - L - 4) / bins.length - gap
  const y = (v: number) => T + (H - B - T) * (1 - v / max)
  const h = hover !== null ? bins[hover] : null
  const pct = (b: Bin) => (b.right + b.wrong ? Math.round((b.right / (b.right + b.wrong)) * 100) : 0)
  return (
    <figure className="chart">
      <figcaption>
        <strong>{title}</strong> {sub && <span className="muted small">{sub}</span>}
      </figcaption>
      <div className="legend small">
        <span><span className="swatch hist-right" /> Right</span> <span><span className="swatch hist-wrong" /> Wrong</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title} onMouseLeave={() => setHover(null)}>
        {[0, max / 2, max].map((v) => (
          <g key={v}>
            <line x1={L} x2={W} y1={y(v)} y2={y(v)} className="grid" />
            <text x={L - 4} y={y(v) + 3} className="tick" textAnchor="end">{Math.round(v)}</text>
          </g>
        ))}
        {bins.map((b, i) => {
          const x = L + 4 + i * (bw + gap)
          const yr = y(b.right), yt = y(b.right + b.wrong)
          return (
            <g key={b.label} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} className={hover === i ? 'on' : ''}>
              <rect x={x - gap / 2} y={T} width={bw + gap} height={H - T} fill="transparent" />
              {b.right > 0 && <rect x={x} y={yr} width={bw} height={H - B - yr} className="hist-right" />}
              {b.wrong > 0 && <rect x={x} y={yt} width={bw} height={Math.max(0, yr - yt - (b.right ? 2 : 0))} rx={3} className="hist-wrong" />}
              <text x={x + bw / 2} y={H - 3} className="tick" textAnchor="middle">{b.label}</text>
            </g>
          )
        })}
        <line x1={L} x2={W} y1={H - B} y2={H - B} className="axis" />
      </svg>
      <div className="chart-tip small">{h ? <>{h.label} · <b>{h.right + h.wrong}</b> answers · {pct(h)}% right</> : <span className="muted">Hover or tap a bar for details.</span>}</div>
      <details className="small">
        <summary>Table</summary>
        <table className="tbl">
          <thead><tr><th>Time</th><th>Right</th><th>Wrong</th><th>% right</th></tr></thead>
          <tbody>{bins.map((b) => <tr key={b.label}><td>{b.label}</td><td>{b.right}</td><td>{b.wrong}</td><td>{pct(b)}%</td></tr>)}</tbody>
        </table>
      </details>
    </figure>
  )
}
