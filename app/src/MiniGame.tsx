import { useEffect, useMemo, useRef, useState } from 'react'
import { sample, shortCard, type GameKind } from './feed'
import { CardImage, RichText } from './rich'
import type { Card } from './types'

/**
 * Mini-games that pop up in Scroll now and then, built from your own cards:
 * - match: pair 4 terms with their answers before the clock runs out
 * - speed: 5 quick "which answer?" picks against the clock
 * - spot: name what's in 3 of your card pictures
 * Speed-round picks count toward the review schedule like a Scroll quiz (via `onPick`);
 * match and spot give XP only.
 */
const SECS: Record<GameKind, number> = { match: 45, speed: 25, spot: 30 }
const TITLE: Record<GameKind, string> = { match: '🧩 Match the pairs', speed: '⚡ Speed round', spot: '🔍 Spot it' }
const HOW: Record<GameKind, string> = {
  match: 'Tap a term, then its answer. 4 pairs.',
  speed: '5 quick picks. Get 4 right to win. Counts toward your schedule.',
  spot: 'Name what each picture shows. Get 2 of 3.',
}

const shuffle = <T,>(a: T[]) => {
  const b = [...a]
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[b[i], b[j]] = [b[j], b[i]]
  }
  return b
}

export default function MiniGame({ kind, cards, done, onDone, onPick }: {
  kind: GameKind
  cards: Card[]
  done?: boolean
  onDone: (won: boolean, perfect: boolean, xp: number) => void
  /** Speed round: each answer, for the review schedule. */
  onPick?: (card: Card, correct: boolean, ms: number) => void
}) {
  const [started, setStarted] = useState(false)
  const [left, setLeft] = useState(SECS[kind])
  const [result, setResult] = useState<{ won: boolean; perfect: boolean; xp: number } | null>(null)
  const endRef = useRef<(timeUp: boolean) => void>(() => {})

  useEffect(() => {
    if (!started || result) return
    const end = Date.now() + left * 1000
    const t = setInterval(() => {
      const s = Math.max(0, Math.ceil((end - Date.now()) / 1000))
      setLeft(s)
      if (s === 0) endRef.current(true)
    }, 250)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, result])

  const finish = (won: boolean, perfect: boolean, xp: number) => {
    if (result) return
    setResult({ won, perfect, xp })
    onDone(won, perfect, xp)
  }

  if (done !== undefined && !result) return <div className="feed-quiz-teaser">{done ? '🕹️ Game won' : '🎮 Game over'}</div>

  return (
    <div className="feed-game" onTouchStart={(e) => e.stopPropagation()}>
      <div className="feed-game-head">
        <span className="feed-fact-tag">{TITLE[kind]}</span>
        {started && !result && <span className={`feed-game-clock ${left <= 5 ? 'low' : ''}`}>⏱ {left}s</span>}
      </div>
      {!started ? (
        <div className="feed-game-start">
          <p>{HOW[kind]}</p>
          <p className="muted small">{SECS[kind]} seconds · {kind === 'speed' ? 'misses come back sooner' : "XP only, your schedule isn't touched"}</p>
          <button className="btn primary" onClick={() => setStarted(true)}>Play</button>
        </div>
      ) : result ? (
        <div className="feed-game-start">
          <div className="feed-end-icon">{result.perfect ? '💎' : result.won ? '🏆' : '⌛'}</div>
          <h2>{result.perfect ? 'Perfect!' : result.won ? 'You won!' : 'Time!'}</h2>
          <p>+{result.xp} XP · swipe for more</p>
        </div>
      ) : kind === 'match' ? (
        <Match cards={cards} left={left} endRef={endRef} finish={finish} />
      ) : kind === 'speed' ? (
        <Speed cards={cards} left={left} endRef={endRef} finish={finish} onPick={onPick} />
      ) : (
        <Spot cards={cards} left={left} endRef={endRef} finish={finish} />
      )}
    </div>
  )
}

interface GameProps {
  cards: Card[]
  left: number
  endRef: React.MutableRefObject<(timeUp: boolean) => void>
  finish: (won: boolean, perfect: boolean, xp: number) => void
  onPick?: (card: Card, correct: boolean, ms: number) => void
}

function Match({ cards, left, endRef, finish }: GameProps) {
  const pairs = useMemo(() => sample(cards.filter(shortCard), 4), [cards])
  const answers = useMemo(() => shuffle(pairs), [pairs])
  const [pick, setPick] = useState<string | null>(null)
  const [got, setGot] = useState<Set<string>>(new Set())
  const [miss, setMiss] = useState(0)
  const [wrong, setWrong] = useState<string | null>(null)
  endRef.current = () => finish(false, false, got.size * 5)
  const choose = (id: string) => {
    if (!pick || got.has(id)) return
    if (id === pick) {
      const g = new Set(got).add(id)
      setGot(g)
      setPick(null)
      if (g.size === pairs.length) finish(true, miss === 0, pairs.length * 10 + Math.round(left / 2) + (miss === 0 ? 20 : 0))
    } else {
      setMiss(miss + 1)
      setWrong(id)
      setTimeout(() => setWrong(null), 400)
      setPick(null)
    }
  }
  return (
    <div className="game-match">
      <div className="game-col">
        {pairs.map((c) => (
          <button key={c.id} disabled={got.has(c.id)} className={`game-tile ${pick === c.id ? 'on' : ''} ${got.has(c.id) ? 'got' : ''}`} onClick={() => setPick(c.id)}>
            <RichText text={c.term} />
          </button>
        ))}
      </div>
      <div className="game-col">
        {answers.map((c) => (
          <button key={c.id} disabled={got.has(c.id)} className={`game-tile ans ${got.has(c.id) ? 'got' : ''} ${wrong === c.id ? 'shake' : ''}`} onClick={() => choose(c.id)}>
            <RichText text={c.definition} />
          </button>
        ))}
      </div>
      <p className="muted small center">{got.size} / {pairs.length} · {miss} miss{miss === 1 ? '' : 'es'}</p>
    </div>
  )
}

/** Rounds of "pick the right one" (speed: the answer for a term; spot: the term for a picture). */
function useRounds(make: () => { card: Card; options: Card[] }[], need: number, { left, endRef, finish, onPick }: Omit<GameProps, 'cards'>, per: number) {
  const rounds = useMemo(make, []) // eslint-disable-line react-hooks/exhaustive-deps
  const [i, setI] = useState(0)
  const shownAt = useRef(Date.now())
  const [right, setRight] = useState(0)
  const [flash, setFlash] = useState<string | null>(null)
  const end = (r: number) => finish(r >= need, r === rounds.length, r * per + (r >= need ? Math.round(left / 2) : 0) + (r === rounds.length ? 15 : 0))
  endRef.current = () => end(right)
  const answer = (id: string) => {
    if (flash) return
    const ok = id === rounds[i].card.id
    onPick?.(rounds[i].card, ok, Date.now() - shownAt.current)
    const r = right + (ok ? 1 : 0)
    setRight(r)
    setFlash(ok ? 'right' : 'wrong')
    setTimeout(() => {
      setFlash(null)
      if (i + 1 >= rounds.length) end(r)
      else {
        shownAt.current = Date.now()
        setI(i + 1)
      }
    }, ok ? 350 : 800)
  }
  return { rounds, i, right, flash, answer }
}

function options(card: Card, from: Card[], n: number): Card[] {
  return shuffle([card, ...sample(from.filter((c) => c.term.toLowerCase() !== card.term.toLowerCase() && c.definition !== card.definition), n - 1)])
}

function Speed(p: GameProps) {
  const short = p.cards.filter(shortCard)
  const g = useRounds(() => sample(short, 5).map((card) => ({ card, options: options(card, short, 2) })), 4, p, 8)
  const r = g.rounds[g.i]
  return (
    <div className={`game-round ${g.flash ?? ''}`}>
      <p className="muted small">{g.i + 1} / {g.rounds.length} · {g.right} right</p>
      <h2><RichText text={r.card.term} /></h2>
      {r.options.map((o) => (
        <button key={o.id} className={`game-tile ans ${g.flash && o.id === r.card.id ? 'got' : ''}`} onClick={() => g.answer(o.id)}>
          <RichText text={o.definition} />
        </button>
      ))}
    </div>
  )
}

function Spot(p: GameProps) {
  const pics = p.cards.filter((c) => (c.defImage || c.termImage) && !c.occlusion && c.term.length <= 60)
  const g = useRounds(() => sample(pics, 3).map((card) => ({ card, options: options(card, pics, 4) })), 2, p, 12)
  const r = g.rounds[g.i]
  return (
    <div className={`game-round ${g.flash ?? ''}`}>
      <p className="muted small">{g.i + 1} / {g.rounds.length} · {g.right} right</p>
      <CardImage id={(r.card.defImage ?? r.card.termImage)!} className="game-pic" />
      <div className="game-grid">
        {r.options.map((o) => (
          <button key={o.id} className={`game-tile ${g.flash && o.id === r.card.id ? 'got' : ''}`} onClick={() => g.answer(o.id)}>
            <RichText text={o.term} />
          </button>
        ))}
      </div>
    </div>
  )
}
