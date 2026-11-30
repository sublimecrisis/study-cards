import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { db, updateCard } from '../db'
import {
  animatedEmojiUrl, applySpin, comboMult, dailyDrop, DROP_SIZE, gamesFor, hash, levelOf, newBadges, nextBatch, openBox, posterOf, spin,
  sprinkle, SPICY_PHOTOS, SPICY_SEARCHES, stillSearches, wikiSearches, wowSearches, XP, type CourseProg, type ExtrasState, type FeedItem, type Prize, type Spin,
} from '../feed'
import { markFactSeen, nextFact, topicsFor, type Fact, type FactTopic } from '../facts'
import { courseProgress } from '../achievements'
import MiniGame from '../MiniGame'
import { statusOf } from '../srs'
import QuestionView from '../QuestionView'
import { makeQuestion, type Question } from '../quizgen'
import { CardImage, RichText } from '../rich'
import { loadCoursePools, loadScope, readScope } from '../scope'
import { CELEBRATE, giphySearch, unsplashSearch, wikiGifSearch } from '../giphy'
import { recordOutcome } from '../srs'
import { activeNow } from '../studyClock'
import { FocusPill } from '../FocusLayer'
import { getSettings, loadDayStats } from '../stats'
import { loadStats, saveStats, today, type FeedStats } from '../feedStats'
import { twinIndex } from '../twinStore'
import { oncePerConcept } from '../twins'
import type { Card } from '../types'

const PULL = 80 // px of pull-down at the top that triggers the randomizer
const REVEAL_MS = 3000 // autoplay: answer shows after this long
const NEXT_MS = 7000 // autoplay: next item after this long
const ITEM_CAP_MS = 180_000 // time-studied cap per feed item

// Cards you swipe straight past (and already know) show up less: a per-device memory.
const SKIP_KEY = 'study-cards:feed-skips'
function loadSkips(): Map<string, number> {
  try {
    return new Map(Object.entries(JSON.parse(localStorage.getItem(SKIP_KEY) ?? '{}') as Record<string, number>))
  } catch {
    return new Map()
  }
}
function saveSkips(m: Map<string, number>) {
  try {
    localStorage.setItem(SKIP_KEY, JSON.stringify(Object.fromEntries([...m].slice(-800))))
  } catch {
    /* fine */
  }
}
const readPref = (k: string) => {
  try {
    return localStorage.getItem(k) === '1'
  } catch {
    return false
  }
}

/**
 * Scroll: an endless TikTok-style feed. Reels (term, picture, tap to reveal) are
 * ungraded; every few swipes a multiple-choice quiz drops in, and those answers
 * count toward the review schedule. Pull down at the top to spin the randomizer.
 */
export default function Feed() {
  const [params] = useSearchParams()
  const scope = readScope(params)
  const dropMode = params.get('drop') === '1'
  const [all, setAll] = useState<Card[] | null>(null)
  const [label, setLabel] = useState('')
  const [setNames, setSetNames] = useState(new Map<string, string>())
  const pool = useRef<Card[]>([])
  const poolOf = useRef<((c: Card) => Card[]) | null>(null)
  const [items, setItems] = useState<FeedItem[]>([])
  const [active, setActive] = useState(0)
  const [stats, setStats] = useState<FeedStats | null>(null)
  const [combo, setCombo] = useState(0)
  const [boost, setBoost] = useState<{ mult: number; left: number } | null>(null)
  const [toast, setToast] = useState<{ text: string; id: number } | null>(null)
  const [spinning, setSpinning] = useState<{ labels: string[]; final: Spin } | null>(null)
  const [pull, setPull] = useState(0)
  const [giphyKey, setGiphyKey] = useState('')
  const [unsplashKey, setUnsplashKey] = useState('')
  const [celebrate, setCelebrate] = useState<{ url: string; id: number } | null>(null)
  const [streak, setStreak] = useState(0)
  const [autoplay, setAutoplay] = useState(() => readPref('study-cards:autoplay'))
  const [dropLeft, setDropLeft] = useState(0)
  const [prog, setProg] = useState<{ courses: Record<string, CourseProg>; setsCleared: number } | null>(null)
  const extras = useRef<ExtrasState>({ sinceFact: 3, sinceGame: 10, sinceSurprise: 4, seq: 0 })
  const extraOpts = useRef<{ topics: Set<FactTopic>; giphy: boolean; unsplash?: boolean; spicy: boolean }>({ topics: new Set(), giphy: false, spicy: false })
  const answeredCount = useRef(0)
  const skips = useRef(loadSkips())
  const revealed = useRef(new Set<string>())
  const shownAt = useRef(Date.now())
  const seq = useRef(0)
  const sinceQuiz = useRef(0)
  const recent = useRef<string[]>([])
  const viewed = useRef(new Set<string>())
  const answered = useRef(new Map<string, boolean>())
  const rated = useRef(new Map<string, boolean>()) // reels you marked 👍 / 👎
  const scroller = useRef<HTMLDivElement>(null)
  // Time studied: every second on every item counts (pauses excluded, max 3 min per item so
  // a phone left on the table doesn't count). It's saved with the next answer you give.
  const enterAt = useRef(activeNow())
  const pending = useRef(0)
  const dwell = () => Math.min(activeNow() - enterAt.current, ITEM_CAP_MS)
  const takeSpent = () => {
    const s = pending.current + dwell()
    pending.current = 0
    enterAt.current = activeNow()
    return s
  }

  const more = useCallback((n: number, reset = false) => {
    if (reset) {
      recent.current = []
      sinceQuiz.current = 0
    }
    const batch = nextBatch(pool.current, n, {
      recent: new Set(recent.current),
      sinceQuiz: sinceQuiz.current,
      seq: seq.current,
      bias: (c) => skips.current.get(c.id) ?? 1,
    })
    seq.current += batch.length
    for (const it of batch) {
      sinceQuiz.current = it.kind === 'quiz' ? 0 : sinceQuiz.current + 1
      recent.current.push(it.card.id)
    }
    recent.current = recent.current.slice(-Math.max(10, Math.floor(pool.current.length * 0.6)))
    const o = extraOpts.current
    const full = sprinkle(batch, extras.current, {
      fact: () => nextFact(o.topics),
      games: gamesFor(pool.current),
      wow: o.giphy ? wowSearches(o.topics) : [],
      wiki: wikiSearches(o.topics),
      stills: stillSearches(o.topics),
      spicy: o.giphy && o.spicy ? SPICY_SEARCHES : [],
      spicyStills: o.unsplash && o.spicy ? SPICY_PHOTOS : [],
    })
    setItems((cur) => (reset ? full : [...cur, ...full]))
  }, [])

  useEffect(() => {
    ;(async () => {
      const [{ cards, sets, label }, pools, twins, st, settings, day, courseList] = await Promise.all([
        loadScope(scope), loadCoursePools(), twinIndex(), loadStats(), getSettings(), loadDayStats(), db.courses.toArray(),
      ])
      const courseNameOf = new Map(courseList.map((c) => [c.id, c.name]))
      const once = oncePerConcept(cards, twins.group)
      poolOf.current = pools
      pool.current = once
      setSetNames(new Map([...sets.values()].map((s) => [s.id, s.name])))
      setAll(once)
      setLabel(label)
      setStats(st)
      setGiphyKey(settings.giphyKey)
      setUnsplashKey(settings.unsplashKey ?? '')
      setStreak(day.streak)
      const courseNames = [...new Set([...sets.values()].map((x) => x.courseId))].map((id) => courseNameOf.get(id) ?? '')
      extraOpts.current = { topics: topicsFor(courseNames), giphy: !!settings.giphyKey, unsplash: !!settings.unsplashKey, spicy: !!settings.spicy }
      void courseProgress().then(setProg)
      if (dropMode) {
        // Daily Drop: today's 10 cards as quizzes, minus the ones already answered today.
        const byId = new Map(once.map((c) => [c.id, c]))
        let ids = st.dropIds.filter((id) => byId.has(id))
        if (!ids.length) {
          ids = dailyDrop(once, today()).map((c) => c.id)
          st.dropIds = ids
          void saveStats(st)
        }
        const drop = ids.slice(st.dropDone).map((id) => byId.get(id)!)
        setDropLeft(drop.length)
        setItems(drop.map((card, i) => ({ key: `drop-${i}-${card.id}`, kind: 'quiz', card })))
        return
      }
      more(12, true)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.toString()])

  const flash = (text: string) => setToast({ text, id: Date.now() })
  useEffect(() => {
    if (!celebrate) return
    const t = setTimeout(() => setCelebrate(null), 2200)
    return () => clearTimeout(t)
  }, [celebrate])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 1400)
    return () => clearTimeout(t)
  }, [toast])

  // Boost lives in a ref too, so gain() reads it synchronously (state updaters run later, in hook order).
  const boostRef = useRef<{ mult: number; left: number } | null>(null)
  const setBoostBoth = (b: { mult: number; left: number } | null) => {
    boostRef.current = b
    setBoost(b)
  }
  const gain = useCallback((base: number, why?: string, boosted = true) => {
    const b = boostRef.current
    const mult = boosted ? (b?.mult ?? 1) : 1
    if (b && boosted) setBoostBoth(b.left > 1 ? { ...b, left: b.left - 1 } : null)
    setStats((s) => {
      if (!s) return s
      const before = levelOf(s.xp).level
      const amt = base * mult
      const next = { ...s, xp: s.xp + amt, dayXp: s.dayXp + amt }
      const after = levelOf(next.xp).level
      void saveStats(next)
      if (after > before) flash(`🎉 Level ${after}!`)
      else if (why) flash(`${why} +${amt} XP`)
      return next
    })
  }, [])

  // Which item is on screen: award view XP, and keep the feed topped up.
  useEffect(() => {
    const el = scroller.current
    if (!el) return
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue
          const idx = Number((e.target as HTMLElement).dataset.idx)
          setActive(idx)
        }
      },
      { root: el, threshold: 0.6 },
    )
    el.querySelectorAll('.feed-item').forEach((n) => io.observe(n))
    return () => io.disconnect()
  }, [items])

  useEffect(() => {
    const it = items[active]
    if (!it) return
    // Learn from the item just left: swiped past in under 1.5 s without revealing, on a card you
    // already know → show it less. (Weak cards keep coming; that's the point.)
    const prev = prevActive.current
    prevActive.current = active
    const left = items[prev]
    if (left && prev !== active && left.kind === 'reel' && Date.now() - shownAt.current < 1500 && !revealed.current.has(left.key)) {
      const st = statusOf(left.card)
      if (st === 'familiar' || st === 'mastered') {
        skips.current.set(left.card.id, Math.max(0.2, (skips.current.get(left.card.id) ?? 1) * 0.5))
        saveSkips(skips.current)
      }
    }
    shownAt.current = Date.now()
    if (prev !== active) {
      pending.current += dwell()
      enterAt.current = activeNow()
    }
    if (it.kind === 'reel' && !viewed.current.has(it.key)) {
      viewed.current.add(it.key)
      gain(XP.view)
    }
    if (!dropMode && active >= items.length - 4) more(10)
  }, [active, items, gain, more, dropMode])
  const prevActive = useRef(0)

  const scrollTo = (idx: number) => {
    const el = scroller.current
    const n = el?.querySelector<HTMLElement>(`[data-idx="${idx}"]`)
    if (el && n) el.scrollTo({ top: n.offsetTop, behavior: 'smooth' })
  }

  const onAnswer = (it: FeedItem, idx: number) => (correct: boolean, guessed = false, ms = 0) => {
    if (answered.current.has(it.key)) return
    const ok = correct && !guessed
    answered.current.set(it.key, ok)
    void recordOutcome(it.card, correct, 'quiz', ms, guessed, takeSpent()).then(bumpProgress)
    if (dropMode) {
      const leftNow = dropLeft - 1
      setDropLeft(leftNow)
      setStats((s) => {
        if (!s) return s
        const next = { ...s, dropDone: Math.min(DROP_SIZE, s.dropDone + 1), drops: s.drops + (leftNow === 0 ? 1 : 0) }
        void saveStats(next)
        return next
      })
      if (leftNow === 0) setTimeout(() => gain(100, '📦 Daily Drop done!', false), 700)
    }
    const golden = !!it.golden
    if (ok) {
      const c = combo + 1
      setCombo(c)
      const m = comboMult(c) * (golden ? 3 : 1) * (dropMode ? 2 : 1)
      if (giphyKey && m > comboMult(combo)) {
        // A reward GIF when the multiplier steps up (3, 6, 10 in a row).
        void giphySearch(giphyKey, CELEBRATE[Math.floor(Math.random() * CELEBRATE.length)]).then((urls) => {
          if (urls.length) setCelebrate({ url: urls[Math.floor(Math.random() * urls.length)], id: Date.now() })
        })
      }
      const why = golden ? `🌟 Golden! ×${m}` : it.rematch ? '🥊 Rematch won' : comboMult(c) > 1 ? `🔥 ${c} combo ×${m}` : dropMode ? '⏳ Drop ×2' : '✓ Right'
      gain(XP.right * m + (it.rematch ? 5 : 0), why)
      if (golden || it.rematch) {
        setStats((s) => {
          if (!s) return s
          const next = { ...s, golden: s.golden + (golden ? 1 : 0), rematches: s.rematches + (it.rematch ? 1 : 0) }
          void saveStats(next)
          return next
        })
      }
      setStats((s) => {
        if (!s || c <= s.bestCombo) return s
        const next = { ...s, bestCombo: c }
        void saveStats(next)
        return next
      })
    } else {
      if (combo >= 3) flash(`💔 Combo lost (${combo})`)
      setCombo(0)
      gain(XP.wrong)
      if (!dropMode && !it.rematch) {
        // Rematch: the card comes back as a quiz a few items later.
        const back: FeedItem = { key: `${seq.current++}-rm-${it.card.id}`, kind: 'quiz', card: it.card, rematch: true }
        const at = idx + 4 + Math.floor(Math.random() * 3)
        setItems((cur) => [...cur.slice(0, at), back, ...cur.slice(at)])
      }
    }
    setTimeout(() => scrollTo(idx + 1), 250)
  }

  // Course badges: recount course progress every 10 answers (cards move to Familiar as you go).
  const bumpProgress = () => {
    if (++answeredCount.current % 10 === 0) void courseProgress().then(setProg)
  }
  const bump = (k: 'facts' | 'games' | 'gameWins' | 'perfect' | 'surprises') =>
    setStats((s) => {
      if (!s) return s
      const next = { ...s, [k]: (s[k] ?? 0) + 1 }
      void saveStats(next)
      return next
    })

  const onPrize = (idx: number) => (p: Prize) => {
    setStats((s) => {
      if (!s) return s
      const next = { ...s, boxes: s.boxes + 1 }
      void saveStats(next)
      return next
    })
    if (p.kind === 'xp') gain(p.xp, p.label, false)
    else {
      flash(p.label)
      if (p.kind === 'boost') setBoostBoth({ mult: p.mult, left: p.left })
      else
        setItems((cur) => {
          // Golden: the next quiz after the box.
          const j = cur.findIndex((x, k) => k > idx && x.kind === 'quiz' && !answered.current.has(x.key))
          return j < 0 ? cur : cur.map((x, k) => (k === j ? { ...x, golden: true } : x))
        })
    }
  }

  // Badges: check whenever the numbers change.
  useEffect(() => {
    if (!stats) return
    const got = newBadges({ ...stats, streak, ...(prog ?? {}) }, stats.badges)
    if (!got.length) return
    const next = { ...stats, badges: [...stats.badges, ...got.map((b) => b.id)] }
    setStats(next)
    void saveStats(next)
    setTimeout(() => flash(`🏅 Badge: ${got[0].icon} ${got[0].name}${got.length > 1 ? ` +${got.length - 1}` : ''}`), 900)
  }, [stats, streak, prog])

  // Autoplay: reels reveal, then the feed moves on by itself; boxes open themselves; quizzes wait for you.
  useEffect(() => {
    try {
      localStorage.setItem('study-cards:autoplay', autoplay ? '1' : '0')
    } catch {
      /* fine */
    }
    const it = items[active]
    if (!autoplay || !it || it.kind === 'quiz' || it.kind === 'game' || (it.kind === 'surprise' && it.surprise?.spicy)) return
    const t = setTimeout(() => scrollTo(active + 1), it.kind === 'box' ? 4000 : NEXT_MS)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoplay, active, items.length])

  // ---- pull down at the top → randomizer ----
  const startY = useRef<number | null>(null)
  const onTouchStart = (e: React.TouchEvent) => {
    startY.current = scroller.current && scroller.current.scrollTop <= 0 ? e.touches[0].clientY : null
  }
  const onTouchMove = (e: React.TouchEvent) => {
    if (startY.current === null) return
    const d = e.touches[0].clientY - startY.current
    setPull(d > 0 ? Math.min(d * 0.5, PULL * 1.4) : 0)
  }
  const onTouchEnd = () => {
    if (pull >= PULL) runSpin()
    startY.current = null
    setPull(0)
  }

  const runSpin = () => {
    if (!all || spinning) return
    const final = spin(all, setNames)
    const labels = Array.from({ length: 10 }, () => spin(all, setNames).label)
    setSpinning({ labels: [...labels, final.label], final })
    setTimeout(() => {
      setSpinning(null)
      if (final.kind === 'boost') setBoostBoth({ mult: final.mult, left: 20 })
      pool.current = applySpin(final, all, pool.current)
      viewed.current.clear()
      more(12, true)
      setActive(0)
      scroller.current?.scrollTo({ top: 0 })
      flash(final.label)
    }, 1500)
  }

  if (!all || !stats) return null
  const back = scope.kind === 'set' ? `/set/${scope.id}` : scope.kind === 'course' ? `/course/${scope.id}` : '/'
  if (!all.length) return <p>No cards here. <Link to={back}>Back</Link></p>
  const lv = levelOf(stats.xp)

  return (
    <div className="feed-shell">
      <div className="feed-hud">
        <Link to={back} className="feed-back" aria-label={`Back to ${label}`}>✕</Link>
        <div className="feed-level" title={`${lv.into} / ${lv.need} XP to level ${lv.level + 1}`}>
          <b>Lv {lv.level}</b>
          <span className="feed-bar"><span style={{ width: `${(lv.into / lv.need) * 100}%` }} /></span>
        </div>
        <div className="feed-chips">
        <span className="feed-chip" title="XP today">⚡ {stats.dayXp}</span>
        {streak > 0 && <span className="feed-chip" title="Day streak">📆 {streak}</span>}
        {dropMode && <span className="feed-chip drop">⏳ {dropLeft} · 2×</span>}
        {combo >= 2 && <span className="feed-chip combo">🔥 {combo}{comboMult(combo) > 1 ? ` ×${comboMult(combo)}` : ''}</span>}
        {boost && <span className="feed-chip boost">{boost.mult}× · {boost.left}</span>}
        </div>
        <FocusPill />
        <button className={`feed-dice ${autoplay ? 'on' : ''}`} onClick={() => setAutoplay(!autoplay)} aria-label={autoplay ? 'Stop autoplay' : 'Autoplay'} title="Autoplay">
          {autoplay ? '⏸' : '▶️'}
        </button>
        {!dropMode && <button className="feed-dice" onClick={runSpin} aria-label="Spin the randomizer">🎲</button>}
      </div>

      <div className="feed-pull" style={{ height: pull, opacity: pull / PULL }}>
        {pull >= PULL ? 'Let go to spin 🎲' : 'Pull to spin'}
      </div>

      <div ref={scroller} className="feed" onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
        {items.map((it, idx) => (
          <section key={it.key} className={`feed-item kind-${it.kind}`} data-idx={idx}>
            {it.kind === 'reel' ? (
              <Reel
                card={it.card}
                setName={setNames.get(it.card.setId)}
                giphyKey={giphyKey}
                playing={autoplay && idx === active}
                onReveal={() => revealed.current.add(it.key)}
                rated={rated.current.get(it.key)}
                onKnew={(knew) => {
                  if (rated.current.has(it.key)) return
                  rated.current.set(it.key, knew)
                  const spent = takeSpent()
                  void recordOutcome(it.card, knew, 'quiz', Math.min(spent, 120_000), false, spent).then(bumpProgress)
                  gain(knew ? XP.view * 3 : XP.view)
                  setTimeout(() => scrollTo(idx + 1), 350)
                }}
                onStar={() => updateCard(it.card.id, { starred: it.card.starred ? 0 : 1 })}
              />
            ) : it.kind === 'box' ? (
              <MysteryBox auto={autoplay && idx === active} onOpen={onPrize(idx)} />
            ) : it.kind === 'fact' && it.fact ? (
              <FactItem
                fact={it.fact}
                onRead={() => {
                  if (viewed.current.has(it.key)) return
                  viewed.current.add(it.key)
                  markFactSeen(it.fact!.id)
                  bump('facts')
                  gain(3, '💡 Did you know')
                }}
                active={idx === active}
              />
            ) : it.kind === 'surprise' && it.surprise ? (
              <SurpriseItem
                query={it.surprise.query}
                spicy={it.surprise.spicy}
                source={it.surprise.source}
                unsplashKey={unsplashKey}
                giphyKey={giphyKey}
                active={Math.abs(idx - active) <= 1}
                onOpen={() => {
                  if (viewed.current.has(it.key)) return
                  viewed.current.add(it.key)
                  bump('surprises')
                  gain(5, it.surprise!.spicy ? '🌶 Spicy' : '🎢 Surprise')
                }}
              />
            ) : it.kind === 'game' && it.game ? (
              idx === active || answered.current.has(it.key) ? (
                <MiniGame
                  kind={it.game}
                  cards={pool.current}
                  done={answered.current.get(it.key)}
                  onDone={(won, perfect, xp) => {
                    if (answered.current.has(it.key)) return
                    answered.current.set(it.key, won)
                    bump('games')
                    if (won) bump('gameWins')
                    if (perfect) bump('perfect')
                    gain(xp, won ? (perfect ? '💎 Perfect game' : '🕹️ Game won') : '🎮 Good try', false)
                  }}
                  onPick={(card, correct, ms) => {
                    // Speed round answers count like a Scroll quiz: a miss brings the card back sooner.
                    void recordOutcome(card, correct, 'quiz', ms, false, takeSpent()).then(bumpProgress)
                  }}
                />
              ) : (
                <div className="feed-quiz-teaser">🕹️ Mini-game</div>
              )
            ) : Math.abs(idx - active) <= 0 && poolOf.current ? (
              <QuizItem card={it.card} pool={poolOf.current(it.card)} golden={it.golden} rematch={it.rematch} done={answered.current.get(it.key)} onAnswer={onAnswer(it, idx)} />
            ) : (
              <div className="feed-quiz-teaser">
                {it.golden ? '🌟 Golden quiz' : it.rematch ? '🥊 Rematch' : '🧠 Quiz time'}
                {answered.current.has(it.key) ? (answered.current.get(it.key) ? ' · ✓' : ' · ✕') : ''}
              </div>
            )}
          </section>
        ))}
        {dropMode && (
          <section className="feed-item end" data-idx={items.length}>
            <div className="feed-end">
              <div className="feed-end-icon">{dropLeft === 0 ? '📦' : '⏳'}</div>
              <h2>{dropLeft === 0 ? 'Daily Drop done!' : `${dropLeft} left in today's drop`}</h2>
              <p className="muted">A new drop lands at midnight.</p>
              <Link to="/study/feed?scope=all" className="btn primary">Keep scrolling</Link>
              <Link to="/" className="btn">Home</Link>
            </div>
          </section>
        )}
      </div>

      {toast && <div key={toast.id} className="feed-toast">{toast.text}</div>}
      {celebrate && (
        <div key={celebrate.id} className="feed-celebrate" aria-hidden>
          <img src={celebrate.url} alt="" />
          <small>Powered by GIPHY</small>
        </div>
      )}
      {spinning && (
        <div className="feed-spin" role="status">
          <div className="feed-spin-window">
            <div className="feed-spin-reel">
              {spinning.labels.map((l, i) => <div key={i}>{l}</div>)}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function PosterArt({ card, emoji, gifQuery, gif, giphyKey }: { card: Card; emoji: string; gifQuery: string; gif: boolean; giphyKey: string }) {
  const [gifUrl, setGifUrl] = useState<string | null>(null)
  const [emojiFailed, setEmojiFailed] = useState(false)
  useEffect(() => {
    if (!gif || !giphyKey) return
    let live = true
    void giphySearch(giphyKey, gifQuery).then((urls) => {
      if (live && urls.length) setGifUrl(urls[hash(card.id) % urls.length])
    })
    return () => {
      live = false
    }
  }, [gif, giphyKey, gifQuery, card.id])
  return (
    <div className="reel-poster-art" aria-hidden>
      {gif && gifUrl ? (
        <figure className="reel-gif">
          <img src={gifUrl} alt="" />
          <figcaption>Powered by GIPHY</figcaption>
        </figure>
      ) : emojiFailed ? (
        <span className="reel-emoji">{emoji}</span>
      ) : (
        <img className="reel-emoji" src={animatedEmojiUrl(emoji)} alt="" onError={() => setEmojiFailed(true)} />
      )}
    </div>
  )
}

const HIDDEN_GIFS = 'study-cards:hidden-gifs'
function hiddenGifs(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(HIDDEN_GIFS) || '[]'))
  } catch {
    return new Set()
  }
}
function hideGif(id: string) {
  const s = hiddenGifs()
  s.add(id)
  try {
    localStorage.setItem(HIDDEN_GIFS, JSON.stringify([...s]))
  } catch {
    /* private mode: hidden for this visit only */
  }
}

function Reel({ card, setName, giphyKey, playing, onReveal, onStar, rated, onKnew }: {
  card: Card
  setName?: string
  giphyKey: string
  playing: boolean
  onReveal: () => void
  onStar: () => void
  rated?: boolean
  onKnew: (knew: boolean) => void
}) {
  const [shown, setShown] = useState(false)
  const [mine, setMine] = useState<boolean | undefined>(rated)
  useEffect(() => {
    if (shown) onReveal()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown])
  useEffect(() => {
    if (!playing) return
    const t = setTimeout(() => setShown(true), REVEAL_MS)
    return () => clearTimeout(t)
  }, [playing])
  const [heart, setHeart] = useState(0)
  const [starred, setStarred] = useState(!!card.starred)
  const [flagged, setFlagged] = useState(!!card.needsCheck)
  const [menu, setMenu] = useState(false)
  const [picGone, setPicGone] = useState(false)
  const [confirmPic, setConfirmPic] = useState(false)
  const [undo, setUndo] = useState<null | (() => void)>(null)
  const undoTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [gifHidden, setGifHidden] = useState(() => hiddenGifs().has(card.id))
  const lastTap = useRef(0)
  const img = picGone ? null : card.termImage ?? card.defImage
  const poster = img ? null : posterOf(card, setName)
  const showsGif = !!poster && poster.gif && !!giphyKey && !gifHidden
  const imported = !!img && !!card.imageCredit && img === card.defImage
  const tap = () => {
    if (menu) return setMenu(false)
    const now = Date.now()
    if (now - lastTap.current < 300) {
      // Double tap = star it (like a heart), TikTok-style.
      if (!starred) {
        setStarred(true)
        onStar()
      }
      setHeart(now)
    } else setShown((s) => !s)
    lastTap.current = now
  }
  return (
    <div className={`reel ${poster ? 'poster' : ''} ${poster && card.term.length + (shown ? card.definition.length : 0) > 140 ? 'long' : ''}`} onClick={tap} style={poster ? { background: `linear-gradient(${poster.angle}deg, ${poster.from}, ${poster.to})` } : undefined}>
      {img ? (
        <CardImage id={img} className="reel-img" />
      ) : (
        <PosterArt card={card} emoji={poster!.emoji} gifQuery={poster!.gifQuery} gif={poster!.gif && !gifHidden} giphyKey={giphyKey} />
      )}
      <div className="reel-text">
        {setName && <span className="reel-set">{setName}</span>}
        <h2><RichText text={card.term} /></h2>
        {shown ? (
          <p className="reel-def"><RichText text={card.definition} mark={card.keyword} expand /></p>
        ) : (
          <p className="reel-hint">Tap to reveal · double-tap to ⭐</p>
        )}
        {shown && (
          <div className="reel-knew" onClick={(e) => e.stopPropagation()}>
            {mine === undefined ? (
              <>
                <button onClick={() => { setMine(false); onKnew(false) }}>👎 Didn't know</button>
                <button onClick={() => { setMine(true); onKnew(true) }}>👍 Knew it</button>
              </>
            ) : (
              <span>{mine ? '👍 Knew it · counted' : '👎 Coming back soon'}</span>
            )}
          </div>
        )}
        {card.feedCaption && <p className="reel-caption">💬 {card.feedCaption}</p>}
        {card.imageCredit && <p className="reel-credit">📷 {card.imageCredit.author} · {card.imageCredit.license}</p>}
      </div>
      <button
        className={`reel-star ${starred ? 'on' : ''}`}
        onClick={(e) => {
          e.stopPropagation()
          setStarred(!starred)
          onStar()
        }}
        aria-label={starred ? 'Unstar' : 'Star'}
      >
        {starred ? '★' : '☆'}
      </button>
      <button
        className={`reel-flag ${flagged ? 'on' : ''}`}
        onClick={(e) => {
          e.stopPropagation()
          setMenu((m) => !m)
        }}
        aria-label="Flag or fix this card"
      >
        {flagged ? '⚑' : '⚐'}
      </button>
      {menu && (
        <div className="reel-menu" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={() => {
              setFlagged(!flagged)
              updateCard(card.id, { needsCheck: flagged ? 0 : 1 })
              setMenu(false)
            }}
          >
            {flagged ? '⚑ Unflag this card' : '⚐ Flag card to check later'}
          </button>
          {imported && !confirmPic && (
            <button onClick={() => setConfirmPic(true)}>🗑 Wrong picture: remove it (card stays)</button>
          )}
          {imported && confirmPic && (
            <button
              className="danger"
              onClick={() => {
                const before = { defImage: card.defImage, imageCredit: card.imageCredit ?? null }
                updateCard(card.id, { defImage: null, imageCredit: null })
                setPicGone(true)
                setMenu(false)
                setConfirmPic(false)
                clearTimeout(undoTimer.current)
                setUndo(() => () => {
                  updateCard(card.id, before)
                  setPicGone(false)
                  setUndo(null)
                })
                undoTimer.current = setTimeout(() => setUndo(null), 6000)
              }}
            >
              Yes, remove only the picture
            </button>
          )}
          {showsGif && (
            <button
              onClick={() => {
                hideGif(card.id)
                setGifHidden(true)
                setMenu(false)
              }}
            >
              🙈 Wrong GIF: hide it
            </button>
          )}
          <button className="muted" onClick={() => { setMenu(false); setConfirmPic(false) }}>Cancel</button>
        </div>
      )}
      {undo && (
        <div className="reel-undo" onClick={(e) => e.stopPropagation()}>
          Picture removed · the card is still here
          <button onClick={undo}>Undo</button>
        </div>
      )}
      {heart > 0 && <span key={heart} className="reel-heart">★</span>}
      {playing && <span className="reel-progress" style={{ animationDuration: `${NEXT_MS}ms` }} />}
    </div>
  )
}

function MysteryBox({ auto, onOpen }: { auto: boolean; onOpen: (p: Prize) => void }) {
  const [prize, setPrize] = useState<Prize | null>(null)
  const open = () => {
    if (prize) return
    const p = openBox()
    setPrize(p)
    onOpen(p)
  }
  useEffect(() => {
    if (!auto || prize) return
    const t = setTimeout(open, 1200)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto])
  return (
    <button className={`feed-box ${prize ? 'open' : ''}`} onClick={open}>
      {prize ? (
        <>
          <span className="feed-box-burst" aria-hidden />
          <span className="feed-box-prize">{prize.label}</span>
          <span className="muted small">Swipe for more</span>
        </>
      ) : (
        <>
          <span className="feed-box-icon">🎁</span>
          <b>Mystery box</b>
          <span className="muted small">Tap to open</span>
        </>
      )}
    </button>
  )
}

function QuizItem({ card, pool, golden, rematch, done, onAnswer }: {
  card: Card
  pool: Card[]
  golden?: boolean
  rematch?: boolean
  done?: boolean
  onAnswer: (correct: boolean, guessed?: boolean, ms?: number) => void
}) {
  const [q] = useState<Question>(() => makeQuestion(card, pool, 'mc', 'both'))
  if (done !== undefined) return <div className="feed-quiz-teaser">{done ? '✓ Nailed it' : '✕ Back on your schedule soon'}</div>
  return (
    <div className={`feed-quiz ${golden ? 'golden' : ''}`} onTouchStart={(e) => e.stopPropagation()}>
      <span className="feed-quiz-tag">
        {golden ? '🌟 Golden quiz · 3× XP' : rematch ? '🥊 Rematch · you missed this one' : '🧠 Quiz · counts toward your schedule'}
      </span>
      <QuestionView q={q} onAnswer={onAnswer} />
    </div>
  )
}

function FactItem({ fact, onRead, active }: { fact: Fact; onRead: () => void; active: boolean }) {
  const [shown, setShown] = useState(!fact.q)
  useEffect(() => {
    if (active && shown) onRead()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, shown])
  return (
    <div className="feed-fact" onClick={() => setShown(true)}>
      <span className="feed-fact-tag">{fact.q ? '❓ Trivia' : '💡 Did you know?'}</span>
      {fact.q && <h2>{fact.q}</h2>}
      {shown ? <p className="feed-fact-a">{fact.a}</p> : <p className="reel-hint">Tap for the answer</p>}
    </div>
  )
}

function SurpriseItem({ query, spicy, source = 'giphy', giphyKey, unsplashKey, active, onOpen }: { query: string; spicy: boolean; source?: 'giphy' | 'wiki' | 'still' | 'unsplash'; giphyKey: string; unsplashKey: string; active: boolean; onOpen: () => void }) {
  const [gif, setGif] = useState<{ url: string; credit: string; page?: string } | null>(null)
  const url = gif?.url
  const [none, setNone] = useState(false)
  const [peek, setPeek] = useState(!spicy)
  useEffect(() => {
    if (!active || url || none) return
    let live = true
    const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)]
    const load: Promise<{ url: string; credit: string; page?: string }[]> =
      source === 'unsplash'
        ? unsplashSearch(unsplashKey, query)
        : source === 'wiki' || source === 'still'
        ? wikiGifSearch(query, source === 'still')
        : giphySearch(giphyKey, query, spicy ? 'r' : 'g').then((us) => us.map((u) => ({ url: u, credit: 'Powered by GIPHY' })))
    void load.then((xs) => {
      if (!live) return
      if (xs.length) setGif(pick(xs))
      else setNone(true)
    })
    return () => {
      live = false
    }
  }, [active, url, none, giphyKey, unsplashKey, query, spicy, source])
  useEffect(() => {
    if (active && peek && url) onOpen()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, peek, url])
  if (none) return <div className="feed-quiz-teaser">🎢 Surprise didn't load · swipe on</div>
  return (
    <div className={`feed-surprise ${spicy ? 'spicy' : ''}`} onClick={() => setPeek(true)}>
      <span className="feed-fact-tag">{spicy ? '🌶 Spicy surprise' : '🎢 Surprise'}</span>
      {url ? (
        <figure className={peek ? '' : 'blurred'}>
          <img src={url} alt="" />
          <figcaption>
            {gif!.page ? (
              <a href={gif!.page} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
                {gif!.credit}
              </a>
            ) : (
              gif!.credit
            )}
          </figcaption>
        </figure>
      ) : (
        <div className="feed-surprise-wait">…</div>
      )}
      {!peek && <span className="feed-surprise-peek">Tap to peek 👀</span>}
    </div>
  )
}
