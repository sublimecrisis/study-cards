import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { db, updateCard } from '../db'
import { animatedEmojiUrl, applySpin, comboMult, hash, levelOf, nextBatch, posterOf, spin, XP, type FeedItem, type Spin } from '../feed'
import QuestionView from '../QuestionView'
import { makeQuestion, type Question } from '../quizgen'
import { CardImage, RichText } from '../rich'
import { loadCoursePools, loadScope, readScope } from '../scope'
import { CELEBRATE, giphySearch } from '../giphy'
import { recordOutcome } from '../srs'
import { getSettings } from '../stats'
import { twinIndex } from '../twinStore'
import { oncePerConcept } from '../twins'
import type { Card } from '../types'

const META_KEY = 'feed-stats'
interface FeedStats { xp: number; bestCombo: number; day: string; dayXp: number }
const today = () => new Date().toLocaleDateString('en-CA') // local YYYY-MM-DD

async function loadStats(): Promise<FeedStats> {
  const v = (await db.meta.get(META_KEY))?.value as FeedStats | undefined
  const s = v ?? { xp: 0, bestCombo: 0, day: today(), dayXp: 0 }
  return s.day === today() ? s : { ...s, day: today(), dayXp: 0 }
}
const saveStats = (s: FeedStats) => db.meta.put({ key: META_KEY, value: s, updatedAt: Date.now(), dirty: 1 })

const PULL = 80 // px of pull-down at the top that triggers the randomizer

/**
 * Scroll: an endless TikTok-style feed. Reels (term, picture, tap to reveal) are
 * ungraded; every few swipes a multiple-choice quiz drops in, and those answers
 * count toward the review schedule. Pull down at the top to spin the randomizer.
 */
export default function Feed() {
  const [params] = useSearchParams()
  const scope = readScope(params)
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
  const [celebrate, setCelebrate] = useState<{ url: string; id: number } | null>(null)
  const seq = useRef(0)
  const sinceQuiz = useRef(0)
  const recent = useRef<string[]>([])
  const viewed = useRef(new Set<string>())
  const answered = useRef(new Map<string, boolean>())
  const scroller = useRef<HTMLDivElement>(null)

  const more = useCallback((n: number, reset = false) => {
    if (reset) {
      recent.current = []
      sinceQuiz.current = 0
    }
    const batch = nextBatch(pool.current, n, { recent: new Set(recent.current), sinceQuiz: sinceQuiz.current, seq: seq.current })
    seq.current += batch.length
    for (const it of batch) {
      sinceQuiz.current = it.kind === 'quiz' ? 0 : sinceQuiz.current + 1
      recent.current.push(it.card.id)
    }
    recent.current = recent.current.slice(-Math.max(10, Math.floor(pool.current.length * 0.6)))
    setItems((cur) => (reset ? batch : [...cur, ...batch]))
  }, [])

  useEffect(() => {
    ;(async () => {
      const [{ cards, sets, label }, pools, twins, st, settings] = await Promise.all([loadScope(scope), loadCoursePools(), twinIndex(), loadStats(), getSettings()])
      const once = oncePerConcept(cards, twins.group)
      poolOf.current = pools
      pool.current = once
      setSetNames(new Map([...sets.values()].map((s) => [s.id, s.name])))
      setAll(once)
      setLabel(label)
      setStats(st)
      setGiphyKey(settings.giphyKey)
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
  const gain = useCallback((base: number, why?: string) => {
    const b = boostRef.current
    const mult = b?.mult ?? 1
    if (b) setBoostBoth(b.left > 1 ? { ...b, left: b.left - 1 } : null)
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
    if (it.kind === 'reel' && !viewed.current.has(it.key)) {
      viewed.current.add(it.key)
      gain(XP.view)
    }
    if (active >= items.length - 4) more(10)
  }, [active, items, gain, more])

  const scrollTo = (idx: number) => {
    const el = scroller.current
    const n = el?.querySelector<HTMLElement>(`[data-idx="${idx}"]`)
    if (el && n) el.scrollTo({ top: n.offsetTop, behavior: 'smooth' })
  }

  const onAnswer = (it: FeedItem, idx: number) => (correct: boolean, guessed = false, ms = 0) => {
    if (answered.current.has(it.key)) return
    const ok = correct && !guessed
    answered.current.set(it.key, ok)
    void recordOutcome(it.card, correct, 'quiz', ms, guessed)
    if (ok) {
      const c = combo + 1
      setCombo(c)
      const m = comboMult(c)
      if (giphyKey && m > comboMult(combo)) {
        // A reward GIF when the multiplier steps up (3, 6, 10 in a row).
        void giphySearch(giphyKey, CELEBRATE[Math.floor(Math.random() * CELEBRATE.length)]).then((urls) => {
          if (urls.length) setCelebrate({ url: urls[Math.floor(Math.random() * urls.length)], id: Date.now() })
        })
      }
      gain(XP.right * m, m > 1 ? `🔥 ${c} combo ×${m}` : '✓ Right')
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
    }
    setTimeout(() => scrollTo(idx + 1), 250)
  }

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
        <span className="feed-chip" title="XP today">⚡ {stats.dayXp}</span>
        {combo >= 2 && <span className="feed-chip combo">🔥 {combo}{comboMult(combo) > 1 ? ` ×${comboMult(combo)}` : ''}</span>}
        {boost && <span className="feed-chip boost">{boost.mult}× · {boost.left}</span>}
        <button className="feed-dice" onClick={runSpin} aria-label="Spin the randomizer">🎲</button>
      </div>

      <div className="feed-pull" style={{ height: pull, opacity: pull / PULL }}>
        {pull >= PULL ? 'Let go to spin 🎲' : 'Pull to spin'}
      </div>

      <div ref={scroller} className="feed" onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
        {items.map((it, idx) => (
          <section key={it.key} className={`feed-item ${it.kind}`} data-idx={idx}>
            {it.kind === 'reel' ? (
              <Reel card={it.card} setName={setNames.get(it.card.setId)} giphyKey={giphyKey} onStar={() => updateCard(it.card.id, { starred: it.card.starred ? 0 : 1 })} />
            ) : Math.abs(idx - active) <= 0 && poolOf.current ? (
              <QuizItem card={it.card} pool={poolOf.current(it.card)} done={answered.current.get(it.key)} onAnswer={onAnswer(it, idx)} />
            ) : (
              <div className="feed-quiz-teaser">🧠 Quiz time{answered.current.has(it.key) ? (answered.current.get(it.key) ? ' · ✓' : ' · ✕') : ''}</div>
            )}
          </section>
        ))}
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
      {gifUrl ? (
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

function Reel({ card, setName, giphyKey, onStar }: { card: Card; setName?: string; giphyKey: string; onStar: () => void }) {
  const [shown, setShown] = useState(false)
  const [heart, setHeart] = useState(0)
  const [starred, setStarred] = useState(!!card.starred)
  const lastTap = useRef(0)
  const img = card.termImage ?? card.defImage
  const poster = img ? null : posterOf(card, setName)
  const tap = () => {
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
        <PosterArt card={card} emoji={poster!.emoji} gifQuery={poster!.gifQuery} gif={poster!.gif} giphyKey={giphyKey} />
      )}
      <div className="reel-text">
        {setName && <span className="reel-set">{setName}</span>}
        <h2><RichText text={card.term} /></h2>
        {shown ? (
          <p className="reel-def"><RichText text={card.definition} mark={card.keyword} /></p>
        ) : (
          <p className="reel-hint">Tap to reveal · double-tap to ⭐</p>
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
      {heart > 0 && <span key={heart} className="reel-heart">★</span>}
    </div>
  )
}

function QuizItem({ card, pool, done, onAnswer }: { card: Card; pool: Card[]; done?: boolean; onAnswer: (correct: boolean, guessed?: boolean, ms?: number) => void }) {
  const [q] = useState<Question>(() => makeQuestion(card, pool, 'mc', 'both'))
  if (done !== undefined) return <div className="feed-quiz-teaser">{done ? '✓ Nailed it' : '✕ Back on your schedule soon'}</div>
  return (
    <div className="feed-quiz" onTouchStart={(e) => e.stopPropagation()}>
      <span className="feed-quiz-tag">🧠 Quiz · counts toward your schedule</span>
      <QuestionView q={q} onAnswer={onAnswer} />
    </div>
  )
}
