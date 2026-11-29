import { describe, expect, it } from 'vitest'
import { allowedImageUrl, keepAsIs, matcher, parsePack } from './picturePack'
import type { Card } from './types'

const card = (id: string, term: string, definition: string, extra: Partial<Card> = {}): Card => ({
  id, setId: 's', position: 0, term, definition, notes: '', tags: [], starred: 0, needsCheck: 0,
  termImage: null, defImage: null, createdAt: 0, updatedAt: 0, deleted: 0, dirty: 0, ...extra,
})

describe('picture pack matching', () => {
  const cards = [
    card('a', 'Skeletal system', 'Bones and joints'),
    card('b', 'Skeletal  System', 'bones and joints'), // twin in another chapter
    card('c', 'Nutrition', 'Edited definition'),
    card('d', 'Port 22', 'SSH'),
    card('e', 'Port 22', 'Secure Shell'),
    card('f', 'Gone', 'x', { deleted: 1 }),
  ]
  const find = matcher(cards)

  it('uses the id when it is a real card', () => {
    expect(find({ id: 'd', term: 'whatever' }).map((c) => c.id)).toEqual(['d'])
  })
  it('falls back to term + definition, ignoring case and spacing, and hits twins', () => {
    expect(find({ id: 'csv-1', term: 'skeletal system', definition: 'Bones and  joints' }).map((c) => c.id)).toEqual(['a', 'b'])
  })
  it('uses a unique term when the definition was edited since', () => {
    expect(find({ id: '', term: 'Nutrition', definition: 'Original' }).map((c) => c.id)).toEqual(['c'])
  })
  it('does not guess between different cards with the same term', () => {
    expect(find({ id: '', term: 'Port 22', definition: 'Something else' })).toEqual([])
  })
  it('skips deleted cards', () => {
    expect(find({ id: 'f', term: 'Gone', definition: 'x' })).toEqual([])
  })
})

describe('pack files', () => {
  it('rejects other JSON', () => {
    expect(() => parsePack('{"kind":"other"}')).toThrow()
  })
  it('only fetches from Wikimedia image hosts', () => {
    expect(allowedImageUrl('https://thumb.wikimedia.org/wikipedia/commons/thumb/a/b.png')).toBe(true)
    expect(allowedImageUrl('https://upload.wikimedia.org/x.png')).toBe(true)
    expect(allowedImageUrl('https://evil.example/upload.wikimedia.org/x.png')).toBe(false)
  })
})

describe('animated GIFs', () => {
  it('keeps small GIFs as they are and shrinks everything else', () => {
    expect(keepAsIs({ type: 'image/gif', size: 900_000 })).toBe(true)
    expect(keepAsIs({ type: 'image/gif', size: 9_000_000 })).toBe(false)
    expect(keepAsIs({ type: 'image/jpeg', size: 100_000 })).toBe(false)
  })
})
