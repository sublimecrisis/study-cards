import { describe, expect, it } from 'vitest'
import { courseBadges, gamesFor, newBadges, nextBatch, posterOf, sprinkle, type ExtrasState, type Progress } from './feed'
import { FACTS, nextFact, topicsFor } from './facts'
import type { Card } from './types'

const card = (id: string, extra: Partial<Card> = {}): Card => ({
  id, setId: 's1', position: 0, term: id, definition: `def ${id}`, notes: '', tags: [], starred: 0, needsCheck: 0,
  termImage: null, defImage: null, createdAt: 0, updatedAt: 0, deleted: 0, dirty: 0, ...extra,
})
const seeded = (seed = 1) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
const cards = Array.from({ length: 40 }, (_, i) => card(`c${i}`))
const opts = (o: Partial<Parameters<typeof sprinkle>[2]> = {}) => ({ fact: () => FACTS[0], games: gamesFor(cards), wow: ['wow'], spicy: [], rnd: seeded(3), ...o })
const fresh = (): ExtrasState => ({ sinceFact: 0, sinceGame: 0, sinceSurprise: 0, seq: 0 })

describe('extras between cards', () => {
  it('adds facts, surprises and games at their gaps, never two in a row, never before a quiz', () => {
    const st = fresh()
    const out = [0, 1, 2, 3, 4, 5].flatMap((k) => sprinkle(nextBatch(cards, 20, { rnd: seeded(k + 1), seq: k * 20 }), st, opts()))
    const kinds = out.map((x) => x.kind)
    expect(kinds.filter((k) => k === 'fact').length).toBeGreaterThanOrEqual(8)
    expect(kinds.filter((k) => k === 'surprise').length).toBeGreaterThanOrEqual(4)
    expect(kinds.filter((k) => k === 'game').length).toBeGreaterThanOrEqual(2)
    const extra = (k: string) => k === 'fact' || k === 'game' || k === 'surprise'
    for (let i = 1; i < kinds.length; i++) {
      if (extra(kinds[i])) {
        expect(extra(kinds[i - 1])).toBe(false)
        expect(kinds[i - 1]).toBe('reel')
      }
    }
    expect(new Set(out.map((x) => x.key)).size).toBe(out.length)
  })

  it('about two in three games are speed rounds', () => {
    const out = sprinkle(nextBatch(cards, 2000, { rnd: seeded(9) }), fresh(), opts({ rnd: seeded(11) }))
    const games = out.filter((x) => x.kind === 'game')
    const speed = games.filter((x) => x.game === 'speed').length / games.length
    expect(games.length).toBeGreaterThan(60)
    expect(speed).toBeGreaterThan(0.55)
    expect(speed).toBeLessThan(0.8)
  })

  it('no Giphy key = no surprises; spicy only when switched on', () => {
    const none = sprinkle(nextBatch(cards, 120, { rnd: seeded(2) }), fresh(), opts({ wow: [], spicy: [] }))
    expect(none.some((x) => x.kind === 'surprise')).toBe(false)
    const off = sprinkle(nextBatch(cards, 120, { rnd: seeded(2) }), fresh(), opts())
    expect(off.filter((x) => x.kind === 'surprise').every((x) => !x.surprise!.spicy)).toBe(true)
    const on = sprinkle(nextBatch(cards, 200, { rnd: seeded(2) }), fresh(), opts({ spicy: ['sexy'] }))
    expect(on.some((x) => x.surprise?.spicy)).toBe(true)
  })

  it('surprises also come from Wikimedia, even without a Giphy key; spicy never does', () => {
    const wikiOnly = sprinkle(nextBatch(cards, 120, { rnd: seeded(2) }), fresh(), opts({ wow: [], wiki: ['beating heart'] }))
    const s1 = wikiOnly.filter((x) => x.kind === 'surprise')
    expect(s1.length).toBeGreaterThan(0)
    expect(s1.every((x) => x.surprise!.source === 'wiki')).toBe(true)
    const both = sprinkle(nextBatch(cards, 400, { rnd: seeded(5) }), fresh(), opts({ wiki: ['beating heart'], spicy: ['sexy'] }))
    const s2 = both.filter((x) => x.kind === 'surprise')
    expect(new Set(s2.map((x) => x.surprise!.source))).toEqual(new Set(['giphy', 'wiki']))
    expect(s2.filter((x) => x.surprise!.spicy).every((x) => x.surprise!.source === 'giphy')).toBe(true)
    const hot = sprinkle(nextBatch(cards, 400, { rnd: seeded(9) }), fresh(), opts({ spicy: ['bikini'], spicyStills: ['woman bikini'] }))
    const hs = hot.filter((x) => x.surprise?.spicy)
    expect(new Set(hs.map((x) => x.surprise!.source))).toEqual(new Set(['giphy', 'unsplash']))
    const all = sprinkle(nextBatch(cards, 400, { rnd: seeded(7) }), fresh(), opts({ wow: [], wiki: ['heart'], stills: ['galaxy'] }))
    expect(new Set(all.filter((x) => x.kind === 'surprise').map((x) => x.surprise!.source))).toEqual(new Set(['wiki', 'still']))
  })

  it('games need enough short cards; spot needs pictures', () => {
    expect(gamesFor(cards.slice(0, 3))).toEqual([])
    expect(gamesFor(cards)).toEqual(['match', 'speed'])
    expect(gamesFor(cards.map((c) => ({ ...c, defImage: 'img' })))).toContain('spot')
    expect(gamesFor(cards.map((c) => ({ ...c, definition: 'x'.repeat(200) })))).toEqual([])
  })
})

describe('facts', () => {
  it('picks topics from course names and prefers unseen facts', () => {
    expect([...topicsFor(['NASM CPT7'])]).toEqual(expect.arrayContaining(['fitness', 'nutrition', 'general']))
    expect(topicsFor(['CompTIA CySA+']).has('cyber')).toBe(true)
    expect(topicsFor(['Post-Quantum Cryptography']).has('cyber')).toBe(true)
    expect(topicsFor(['CompTIA CySA+']).has('fitness')).toBe(false)
    const t = topicsFor(['Game Theory'])
    const seen = FACTS.filter((f) => t.has(f.topic)).slice(1).map((f) => f.id)
    const only = FACTS.filter((f) => t.has(f.topic))[0]
    expect(nextFact(t, Math.random, seen).id).toBe(only.id)
  })
  it('fact ids are unique', () => {
    expect(new Set(FACTS.map((f) => f.id)).size).toBe(FACTS.length)
  })
})

describe('course badges', () => {
  const base: Progress = { xp: 0, bestCombo: 0, streak: 0, boxes: 0, drops: 0, rematches: 0, golden: 0 }
  const courses = { n: { name: 'NASM CPT7', known: 300, total: 3300, examKnown: 1700, examTotal: 2100 }, g: { name: 'Game Theory', known: 10, total: 40, examKnown: 0, examTotal: 0 } }
  it('makes tiers that fit each course, plus exam ready', () => {
    const ids = courseBadges(courses).map((b) => b.id)
    expect(ids).toEqual(['c:n:k50', 'c:n:k250', 'c:n:k1000', 'c:n:exam', 'c:n:all', 'c:g:all'])
  })
  it('awards course badges from progress', () => {
    const got = newBadges({ ...base, courses }, []).map((b) => b.id)
    expect(got).toEqual(expect.arrayContaining(['c:n:k50', 'c:n:k250', 'c:n:exam']))
    expect(got).not.toContain('c:n:k1000')
    expect(newBadges({ ...base, facts: 10, gameWins: 1, setsCleared: 1 }, []).map((b) => b.id)).toEqual(expect.arrayContaining(['fact10', 'game1', 'set1']))
  })
})

describe('women in fitness GIFs', () => {
  it('about half the fitness GIF searches ask for women', () => {
    const qs = Array.from({ length: 60 }, (_, i) => posterOf({ term: `squat ${i}`, definition: 'muscle strength', setId: 's' }).gifQuery)
    const w = qs.filter((q) => q.startsWith('woman ')).length
    expect(w).toBeGreaterThan(15)
    expect(w).toBeLessThan(45)
    expect(posterOf({ term: 'phishing', definition: 'scam email', setId: 's' }).gifQuery).toBe('phishing scam')
  })
})
