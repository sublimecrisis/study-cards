import { describe, expect, it } from 'vitest'
import { allowedImageUrl, decodeImageData, keepAsIs, matcher, MAX_EMBED_BYTES, packPicture, parsePack, safeSource, shouldRemove, packResetTags } from './picturePack'
import { examSetOf } from './scope'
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

describe('picture packs v2 (embedded pictures)', () => {
  const png1x1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
  it('accepts a small embedded jpeg/png/webp/gif', () => {
    const b = decodeImageData(png1x1)
    expect(b.type).toBe('image/png')
    expect(b.size).toBe(70)
  })
  it('rejects other types and anything too large', () => {
    expect(() => decodeImageData('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=')).toThrow()
    expect(() => decodeImageData('data:text/html;base64,PGI+aGk8L2I+')).toThrow()
    expect(() => decodeImageData('https://upload.wikimedia.org/x.png')).toThrow()
    expect(() => decodeImageData('data:image/gif;base64,' + 'A'.repeat(Math.ceil((MAX_EMBED_BYTES + 10) / 3) * 4))).toThrow(/too large/)
  })
  it('keeps only https credit links', () => {
    expect(safeSource('https://commons.wikimedia.org/wiki/File:X.gif')).toBe('https://commons.wikimedia.org/wiki/File:X.gif')
    expect(safeSource('http://example.com')).toBe('')
    expect(safeSource('javascript:alert(1)')).toBe('')
    expect(safeSource(undefined)).toBe('')
  })
  it('only pack pictures can be replaced, never your own', () => {
    expect(packPicture({ defImage: 'img', imageCredit: { author: 'a', license: 'CC BY', source: '' } })).toBe(true)
    expect(packPicture({ defImage: 'img', imageCredit: null })).toBe(false)
    expect(packPicture({ defImage: null, imageCredit: null })).toBe(false)
  })
})

describe('removing a wrong pack picture', () => {
  const credit = { author: 'x', license: 'CC BY 4.0', source: 'https://commons.wikimedia.org/wiki/File:A.jpg' }
  it('removes only the exact pack picture it was judged on', () => {
    expect(shouldRemove({ defImage: 'i', termImage: null, imageCredit: credit }, { source: credit.source })).toBe(true)
    expect(shouldRemove({ defImage: 'i', termImage: null, imageCredit: credit }, { source: 'https://commons.wikimedia.org/wiki/File:B.jpg' })).toBe(false)
  })
  it('never removes your own picture', () => {
    expect(shouldRemove({ defImage: 'i', termImage: null, imageCredit: null }, { source: credit.source })).toBe(false)
    expect(shouldRemove({ defImage: 'i', termImage: null, imageCredit: credit }, {})).toBe(false)
  })
})

describe('focus tags', () => {
  it('reads reset_tags but never resets the app\'s own tags', () => {
    expect(packResetTags(JSON.stringify({ kind: 'study-cards-picture-pack', items: [], reset_tags: ['retest', 'essentials', 'exam prep', 'BAD TAG', 7] }))).toEqual(['retest'])
    expect(packResetTags(JSON.stringify({ kind: 'study-cards-picture-pack', items: [] }))).toEqual([])
  })
  it('uses the retest set as the exam set when a course has one', () => {
    const ess = { tags: ['essentials'] }, prep = { tags: ['exam prep'] }, full = { tags: [] as string[] }, focus = { tags: ['essentials', 'retest'] }
    expect(examSetOf([ess, prep, full])).toEqual([ess, prep])
    expect(examSetOf([ess, prep, full, focus])).toEqual([focus])
    const cysa = { tags: ['focus'] }
    expect(examSetOf([full, cysa])).toEqual([cysa])
  })
})
