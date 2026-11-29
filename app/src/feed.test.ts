import { describe, expect, it } from 'vitest'
import { applySpin, comboMult, levelOf, nextBatch, animatedEmojiUrl, posterOf, spin, QUIZ_EVERY } from './feed'
import type { Card } from './types'

const card = (id: string, extra: Partial<Card> = {}): Card => ({
  id, setId: 's1', position: 0, term: id, definition: `def ${id}`, notes: '', tags: [], starred: 0, needsCheck: 0,
  termImage: null, defImage: null, createdAt: 0, updatedAt: 0, deleted: 0, dirty: 0, ...extra,
})

// Small deterministic PRNG so batches are reproducible.
const seeded = (seed = 1) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646

describe('nextBatch', () => {
  const cards = Array.from({ length: 30 }, (_, i) => card(`c${i}`))

  it('makes n items with unique keys and no repeats inside a batch', () => {
    const b = nextBatch(cards, 12, { rnd: seeded() })
    expect(b).toHaveLength(12)
    expect(new Set(b.map((x) => x.key)).size).toBe(12)
    expect(new Set(b.map((x) => x.card.id)).size).toBe(12)
  })

  it('drops a quiz in every few reels', () => {
    const b = nextBatch(cards, 30, { rnd: seeded(7) })
    const quizzes = b.filter((x) => x.kind === 'quiz').length
    expect(quizzes).toBeGreaterThanOrEqual(Math.floor(30 / (QUIZ_EVERY + 1)))
    let run = 0
    for (const x of b) {
      run = x.kind === 'quiz' ? 0 : run + 1
      expect(run).toBeLessThanOrEqual(QUIZ_EVERY)
    }
  })

  it('skips recently shown cards while others are left', () => {
    const recent = new Set(cards.slice(0, 20).map((c) => c.id))
    const b = nextBatch(cards, 8, { recent, rnd: seeded(3) })
    expect(b.every((x) => !recent.has(x.card.id))).toBe(true)
  })

  it('still works with fewer cards than the batch', () => {
    expect(nextBatch(cards.slice(0, 2), 6, { rnd: seeded() })).toHaveLength(6)
    expect(nextBatch([], 6)).toEqual([])
  })
})

describe('XP', () => {
  it('levels up at 100, 250, 450', () => {
    expect(levelOf(0).level).toBe(1)
    expect(levelOf(99).level).toBe(1)
    expect(levelOf(100)).toEqual({ level: 2, into: 0, need: 150 })
    expect(levelOf(250).level).toBe(3)
    expect(levelOf(450).level).toBe(4)
  })
  it('combo multipliers', () => {
    expect([0, 2, 3, 6, 10].map(comboMult)).toEqual([1, 1, 2, 3, 5])
  })
})

describe('randomizer', () => {
  it('a set spin narrows to that set, and an empty result falls back to everything', () => {
    const all = [card('a'), card('b', { setId: 's2' })]
    expect(applySpin({ kind: 'set', setId: 's2', label: '' }, all, all).map((c) => c.id)).toEqual(['b'])
    expect(applySpin({ kind: 'starred', label: '' }, all, all)).toHaveLength(2)
  })
  it('always lands on something with a label', () => {
    const all = [card('a', { starred: 1 }), card('b', { setId: 's2' })]
    const names = new Map([['s1', 'One'], ['s2', 'Two']])
    const rnd = seeded(11)
    for (let i = 0; i < 50; i++) expect(spin(all, names, rnd).label).toBeTruthy()
  })
})

describe('poster look for cards without a picture', () => {
  it('keeps one colour scheme per set and picks a topic emoji', () => {
    const a = posterOf({ setId: 's1', term: 'Firewall', definition: 'Blocks traffic' })
    const b = posterOf({ setId: 's1', term: 'Cardiac output', definition: 'Heart rate x stroke volume' })
    expect([a.from, a.to]).toEqual([b.from, b.to])
    expect(a.emoji).toBe('🔥')
    expect(b.emoji).toBe('🫀')
  })
})

describe('animated emoji', () => {
  it('builds Noto animated emoji urls, including joined emoji', () => {
    expect(animatedEmojiUrl('🧠')).toBe('https://fonts.gstatic.com/s/e/notoemoji/latest/1f9e0/512.webp')
    expect(animatedEmojiUrl('☁️')).toBe('https://fonts.gstatic.com/s/e/notoemoji/latest/2601_fe0f/512.webp')
    expect(animatedEmojiUrl('😮‍💨')).toBe('https://fonts.gstatic.com/s/e/notoemoji/latest/1f62e_200d_1f4a8/512.webp')
  })
})
