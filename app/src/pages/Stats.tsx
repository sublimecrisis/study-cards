import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ColumnChart, DonutChart, Heatmap, ScoreChart, StackedHistogram, type Bin, type Col, type HeatDay } from '../components'
import { inExamSet } from '../scope'
import { db } from '../db'
import { startOfDay, statusOf } from '../srs'
import { loadDayStats, studied } from '../stats'
import type { BlockSummary } from '../focus'
import { activePairs, loadPairs } from '../confusions'
import { BADGES, courseBadges, levelOf, type Badge, type Progress } from '../feed'
import { courseProgress } from '../achievements'
import { loadStats } from '../feedStats'

const DAY = 86_400_000
const short = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
const pct = (x: number) => `${Math.round(x * 100)}%`

function Badges() {
  const f = useLiveQuery(async () => ({ ...(await loadStats()), streak: (await loadDayStats()).streak, ...(await courseProgress()) }))
  if (!f) return null
  const lv = levelOf(f.xp)
  const grid = (list: Badge[]) => (
    <div className="badge-grid">
      {list.map((b) => {
        const got = f.badges.includes(b.id)
        const n = Math.min(b.goal, b.have(f as Progress))
        return (
          <div key={b.id} className={`sbadge ${got ? 'got' : ''}`} title={b.desc}>
            <span className="sbadge-icon">{b.icon}</span>
            <b>{b.name}</b>
            <span className="muted small">{b.desc}</span>
            {!got && (
              <>
                <span className="mini-bar sbadge-bar"><span style={{ width: `${(n / b.goal) * 100}%` }} /></span>
                <span className="muted small">{n.toLocaleString()} / {b.goal.toLocaleString()}</span>
              </>
            )}
          </div>
        )
      })}
    </div>
  )
  const byCourse = Object.entries(f.courses).filter(([, c]) => c.total > 0)
  const owned = (list: Badge[]) => list.filter((b) => f.badges.includes(b.id)).length
  return (
    <section className="panel">
      <h2>Badges</h2>
      <p className="muted small">
        Level {lv.level} · {f.xp} XP · best combo {f.bestCombo} · {f.boxes} mystery boxes · {f.drops} Daily Drops · {f.gameWins} games won · {f.facts} facts
      </p>
      <h3 className="badge-head">Scroll · {owned(BADGES)} / {BADGES.length}</h3>
      {grid(BADGES)}
      {byCourse.map(([id, c]) => {
        const list = courseBadges({ [id]: c })
        return (
          <div key={id}>
            <h3 className="badge-head">{c.name} · {owned(list)} / {list.length}</h3>
            {grid(list)}
          </div>
        )
      })}
      <p className="muted small">Course badges unlock the next time you open Scroll.</p>
    </section>
  )
}

/** Progress over time: study time, upcoming reviews, accuracy by chapter, practice exams. */
export default function Stats() {
  const [courseId, setCourseId] = useState<string>('all')
  const data = useLiveQuery(async () => {
    const [courses, sets, cards, reviews, quizzes] = await Promise.all([
      db.courses.filter((c) => !c.deleted).toArray(),
      db.sets.filter((s) => !s.deleted).toArray(),
      db.cards.filter((c) => !c.deleted).toArray(),
      db.reviews.where('at').above(Date.now() - 120 * DAY).toArray(),
      db.quizzes.orderBy('at').toArray(),
    ])
    const blocks = ((await db.meta.get('focus-history'))?.value as BlockSummary[] | undefined) ?? []
    const pairs = activePairs(await loadPairs())
    return { courses, sets, cards, reviews, quizzes, blocks, pairs }
  })
  if (!data) return null

  const { courses, sets } = data
  const today = startOfDay(Date.now())
  const setCourse = new Map(sets.map((s) => [s.id, s.courseId]))
  const inCourse = (setId: string) => courseId === 'all' || setCourse.get(setId) === courseId
  const cards = data.cards.filter((c) => inCourse(c.setId))
  const reviews = data.reviews.filter((r) => inCourse(r.setId))
  const courseSetIds = new Set(sets.filter((s) => inCourse(s.id)).map((s) => s.id))
  const exams = data.quizzes.filter((q) => q.label.startsWith('Practice exam') && (courseId === 'all' || q.scope.includes(courseId)))

  // Headline numbers: last 7 days
  const week = reviews.filter((r) => r.at >= today - 6 * DAY)
  const weekMin = Math.round(week.reduce((n, r) => n + studied(r), 0) / 60_000)
  const weekAcc = week.length ? week.filter((r) => r.correct).length / week.length : 0
  const activeDays = new Set(week.map((r) => startOfDay(r.at))).size

  // Minutes studied per day, last 14 days
  const minutes: Col[] = Array.from({ length: 14 }, (_, k) => {
    const d = today - (13 - k) * DAY
    const day = reviews.filter((r) => r.at >= d && r.at < d + DAY)
    const m = Math.round(day.reduce((n, r) => n + studied(r), 0) / 60_000)
    return {
      key: String(d),
      tick: k === 13 ? 'Today' : short(d),
      value: m,
      tip: (
        <>
          {short(d)} · <b>{m} min</b> · {day.length} answers
        </>
      ),
    }
  })

  // Reviews coming due, next 30 days (today includes anything overdue)
  const due = new Array(30).fill(0)
  for (const c of cards) {
    if (statusOf(c) === 'new' || c.occlusion) continue
    const k = Math.max(0, Math.floor((startOfDay(c.srs!.due) - today) / DAY))
    if (k < 30) due[k]++
  }
  const forecast: Col[] = due.map((n, k) => ({
    key: String(k),
    tick: k === 0 ? 'Today' : short(today + k * DAY),
    value: n,
    tip: (
      <>
        {k === 0 ? 'Today (incl. overdue)' : short(today + k * DAY)} · <b>{n}</b> reviews due
      </>
    ),
  }))

  // Accuracy by chapter: last 14 days vs the 14 before
  const recent = today - 13 * DAY
  const before = recent - 14 * DAY
  const chapters = sets
    .filter((s) => courseSetIds.has(s.id))
    .map((s) => {
      const rs = reviews.filter((r) => r.setId === s.id && r.mode !== 'flashcards')
      const now = rs.filter((r) => r.at >= recent)
      const then = rs.filter((r) => r.at >= before && r.at < recent)
      const acc = (xs: typeof rs) => (xs.length ? xs.filter((r) => r.correct).length / xs.length : null)
      return { s, n: now.length, acc: acc(now), prev: acc(then) }
    })
    .sort((a, b) => a.s.name.localeCompare(b.s.name, undefined, { numeric: true }))
  const tried = chapters.filter((c) => c.acc !== null)

  // Card status donut: the exam set when this scope has one, else every card.
  const examCards = cards.filter((c) => !c.occlusion && inExamSet(c))
  const donutCards = examCards.length ? examCards : cards.filter((c) => !c.occlusion)
  const status = { new: 0, learning: 0, familiar: 0, mastered: 0 }
  for (const c of donutCards) status[statusOf(c)]++
  const known = donutCards.length ? Math.round(((status.familiar + status.mastered) / donutCards.length) * 100) : 0
  const firstSeen = new Map<string, number>()
  for (const r of data.reviews) if (!firstSeen.has(r.cardId) || r.at < firstSeen.get(r.cardId)!) firstSeen.set(r.cardId, r.at)
  const startedRecently = donutCards.filter((c) => c.srs && (firstSeen.get(c.id) ?? 0) >= today - 13 * DAY).length

  // Heatmap: last 12 weeks, minutes per day
  const heat: HeatDay[] = Array.from({ length: 84 }, (_, k) => {
    const d = today - (83 - k) * DAY
    const day = reviews.filter((r) => r.at >= d && r.at < d + DAY)
    return { day: d, minutes: Math.round(day.reduce((n, r) => n + studied(r), 0) / 60_000), answers: day.length }
  })

  // Answer speed: graded answers (not flashcards), last 14 days
  const BINS: [string, number][] = [['0–2s', 2e3], ['2–5s', 5e3], ['5–10s', 10e3], ['10–20s', 20e3], ['20–60s', 60e3], ['60s+', Infinity]]
  const bins: Bin[] = BINS.map(([label]) => ({ label, right: 0, wrong: 0 }))
  for (const r of reviews) {
    if (r.mode === 'flashcards' || r.at < today - 13 * DAY || !r.ms) continue
    const b = bins[BINS.findIndex(([, t]) => r.ms < t)]
    if (r.correct) b.right++
    else b.wrong++
  }
  const fast = bins[0].right + bins[0].wrong

  return (
    <div className="stats-page">
      <h1>Stats</h1>
      <Badges />
      <div className="chips">
        <button className={`chip ${courseId === 'all' ? 'on' : ''}`} onClick={() => setCourseId('all')}>
          All courses
        </button>
        {courses.map((c) => (
          <button key={c.id} className={`chip ${courseId === c.id ? 'on' : ''}`} onClick={() => setCourseId(c.id)}>
            {c.name}
          </button>
        ))}
      </div>

      <div className="stat-tiles">
        <div className="stat-tile">
          <div className="stat-num">{weekMin} min</div>
          <div className="muted small">studied, last 7 days</div>
        </div>
        <div className="stat-tile">
          <div className="stat-num">{week.length ? pct(weekAcc) : '—'}</div>
          <div className="muted small">accuracy, {week.length} answers</div>
        </div>
        <div className="stat-tile">
          <div className="stat-num">{activeDays} / 7</div>
          <div className="muted small">days studied</div>
        </div>
      </div>

      <DonutChart
        title={examCards.length ? 'Exam set progress' : 'Card progress'}
        sub={`${donutCards.length} cards · ${startedRecently} started in the last 14 days`}
        center={`${known}%`}
        centerSub="familiar+"
        slices={[
          { key: 'mastered', label: 'Mastered', value: status.mastered, className: 's-mastered' },
          { key: 'familiar', label: 'Familiar', value: status.familiar, className: 's-familiar' },
          { key: 'learning', label: 'Learning', value: status.learning, className: 's-learning' },
          { key: 'new', label: 'New', value: status.new, className: 's-new' },
        ]}
      />
      <Heatmap title="Study calendar" sub="minutes per day, last 12 weeks" days={heat} levels={[30, 90]} />
      <ColumnChart title="Time studied" sub="minutes per day, last 14 days" cols={minutes} fmt={(v) => `${Math.round(v)}`} table={['Day', 'Minutes']} />
      <ColumnChart title="Reviews coming up" sub="cards due per day, next 30 days" cols={forecast} fmt={(v) => `${Math.round(v)}`} table={['Day', 'Due']} />

      <StackedHistogram
        title="Answer speed"
        sub={`graded answers, last 14 days${fast ? ` · under 2 s: ${Math.round((bins[0].right / fast) * 100)}% right` : ''}`}
        bins={bins}
      />

      <section className="chart">
        <strong>Accuracy by chapter</strong> <span className="muted small">last 14 days · change vs the 14 before</span>
        {tried.length ? (
          <ul className="exam-sets acc-sets">
            {tried.map(({ s, n, acc, prev }) => {
              const delta = prev === null ? null : Math.round((acc! - prev) * 100)
              return (
                <li key={s.id}>
                  <Link to={`/set/${s.id}`}>{s.name}</Link>
                  <span className="mini-bar">
                    <span style={{ width: pct(acc!) }} />
                  </span>
                  <span className="small">
                    <b>{pct(acc!)}</b>{' '}
                    <span className="muted">
                      · {n}
                      {delta !== null && delta !== 0 && <> · {delta > 0 ? `▲ ${delta}` : `▼ ${-delta}`}</>}
                    </span>
                  </span>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="muted small">No answers in the last 14 days yet.</p>
        )}
        {chapters.length > tried.length && <p className="muted small">{chapters.length - tried.length} chapters not studied in the last 14 days.</p>}
      </section>

      <section className="chart">
        <strong>Most mixed-up pairs</strong> <span className="muted small">cards whose answers you swap</span>
        {(() => {
          const byId = new Map(data.cards.map((c) => [c.id, c]))
          const shown = data.pairs.filter((p) => byId.has(p.a) && byId.has(p.b) && (courseId === 'all' || (inCourse(byId.get(p.a)!.setId) && inCourse(byId.get(p.b)!.setId))))
          return shown.length ? (
            <>
              <table className="tbl small">
                <tbody>
                  {shown.slice(0, 6).map((p) => (
                    <tr key={p.a + p.b}>
                      <td>
                        {byId.get(p.a)!.term} ⇄ {byId.get(p.b)!.term}
                      </td>
                      <td className="muted">{p.count}×</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Link className="btn small" to="/mixed">
                See all {shown.length} and drill them
              </Link>
            </>
          ) : (
            <p className="muted small">No mix-ups yet. When you pick another card's answer, the pair shows up here.</p>
          )
        })()}
      </section>

      <section className="chart">
        <strong>Focus blocks</strong> <span className="muted small">accuracy and cards/min: watch for a drop late in the block</span>
        {data.blocks.length ? (
          <table className="tbl small">
            <tbody>
              {[...data.blocks]
                .reverse()
                .slice(0, 8)
                .map((b) => (
                  <tr key={b.id}>
                    <td>{short(b.at)}</td>
                    <td>{b.minutesFocused} min</td>
                    <td>{b.accuracy === null ? '—' : pct(b.accuracy)}</td>
                    <td>{b.perMin != null ? `${b.perMin}/min` : ''}{b.newCards ? ` · ${b.newCards} new` : ''}</td>
                    <td className="muted">{b.rounds.map((r) => `R${r.round} ${r.accuracy === null ? '—' : pct(r.accuracy)}`).join(' · ')}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        ) : (
          <p className="muted small">
            Finish a block on the <Link to="/focus">Focus</Link> page to see how your accuracy holds up round by round.
          </p>
        )}
      </section>

      {exams.length ? (
        <ScoreChart results={exams} title="Practice exam scores" />
      ) : (
        <section className="chart">
          <strong>Practice exam scores</strong>
          <p className="muted small">Take a practice exam from a course page to start your score trend.</p>
        </section>
      )}
    </div>
  )
}
