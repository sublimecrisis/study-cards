import { addImage, db, updateCard } from './db'
import { shrinkImage } from './rich'
import type { Card } from './types'

/** One card's result from a Hermes picture pack (see the study-cards-pictures Hermes skill). */
export interface PackItem {
  /** Card id, or '' when the pack was built from the CSV files (then term + definition find the card). */
  id: string
  term?: string
  definition?: string
  caption?: string
  image_url?: string
  author?: string
  license?: string
  source?: string
}

/** Cards as Hermes needs them: ids so the pack can come back to the right card. */
export async function exportForHermes(): Promise<string> {
  const [courses, sets] = await Promise.all([db.courses.toArray(), db.sets.toArray()])
  const course = new Map(courses.filter((c) => !c.deleted && !c.archived).map((c) => [c.id, c.name]))
  const setOf = new Map(sets.filter((s) => !s.deleted && course.has(s.courseId)).map((s) => [s.id, s]))
  const cards: object[] = []
  await db.cards.each((c) => {
    const s = setOf.get(c.setId)
    if (c.deleted || !s || c.occlusion) return // diagram-label cards already are pictures
    cards.push({
      id: c.id, course: course.get(s.courseId), set: s.name, term: c.term, definition: c.definition,
      hasImage: !!(c.termImage || c.defImage), hasCaption: !!c.feedCaption,
    })
  })
  return JSON.stringify({ kind: 'study-cards-export', version: 1, cards }, null, 1)
}

export function parsePack(text: string): PackItem[] {
  const j = JSON.parse(text)
  if (j?.kind !== 'study-cards-picture-pack' || !Array.isArray(j.items)) throw new Error('This is not a Study Cards picture pack.')
  return j.items.filter((x: PackItem) => typeof x?.id === 'string' || typeof x?.term === 'string')
}

const norm = (s = '') => s.toLowerCase().replace(/\s+/g, ' ').trim()

/**
 * Finds the cards a pack item belongs to: by id when it has one; otherwise every live card
 * with the same term + definition (twins in other chapters get it too), else the one card
 * with that term (covers a definition you've edited since importing).
 */
export function matcher(cards: Card[]) {
  const live = cards.filter((c) => !c.deleted)
  const byId = new Map(live.map((c) => [c.id, c]))
  const byBoth = new Map<string, Card[]>()
  const byTerm = new Map<string, Card[]>()
  for (const c of live) {
    const k = `${norm(c.term)}\u0000${norm(c.definition)}`
    ;(byBoth.get(k) ?? byBoth.set(k, []).get(k)!).push(c)
    ;(byTerm.get(norm(c.term)) ?? byTerm.set(norm(c.term), []).get(norm(c.term))!).push(c)
  }
  return (it: PackItem): Card[] => {
    const hit = it.id ? byId.get(it.id) : undefined
    if (hit) return [hit]
    if (!it.term) return []
    const both = byBoth.get(`${norm(it.term)}\u0000${norm(it.definition)}`)
    if (both?.length) return both
    const t = byTerm.get(norm(it.term))
    return t?.length === 1 ? t : []
  }
}

/** Only fetch pictures from Wikimedia's image server. */
export const allowedImageUrl = (u: string) => /^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(u)

/** GIFs up to this size are stored as they are, so animations keep moving. */
export const MAX_GIF_BYTES = 4_000_000

/** Is this a GIF small enough to keep as is (animated)? Larger ones become a still picture. */
export const keepAsIs = (b: Pick<Blob, 'type' | 'size'>) => b.type === 'image/gif' && b.size <= MAX_GIF_BYTES

async function keepOrShrink(blob: Blob): Promise<Blob> {
  if (keepAsIs(blob)) return blob
  // 800px keeps ~4,000 pictures well inside Supabase's free 1 GB of storage.
  return shrinkImage(new File([blob], 'pic', { type: blob.type }), 800)
}

export interface PackResult { captions: number; pictures: number; skipped: number; failed: number; missing: number }

/**
 * Apply a pack: save captions, and download + attach pictures to cards that have none
 * (a card's own picture is never replaced). Images go to the answer side.
 */
export async function importPack(items: PackItem[], onProgress?: (done: number, total: number) => void): Promise<PackResult> {
  const r: PackResult = { captions: 0, pictures: 0, skipped: 0, failed: 0, missing: 0 }
  let n = 0
  const find = matcher(await db.cards.toArray())
  const fetched = new Map<string, string>() // image url -> stored image id (twins share one download)
  for (const it of items) {
    onProgress?.(n++, items.length)
    const targets = find(it)
    if (!targets.length) {
      r.missing++
      continue
    }
    for (const card of targets) {
      const caption = it.caption?.trim().slice(0, 140)
      if (caption && caption !== card.feedCaption) {
        await updateCard(card.id, { feedCaption: caption })
        r.captions++
      }
      if (!it.image_url) continue
      if (card.termImage || card.defImage || card.occlusion || !allowedImageUrl(it.image_url)) {
        r.skipped++
        continue
      }
      try {
        let id = fetched.get(it.image_url)
        if (!id) {
          const res = await fetch(it.image_url)
          if (!res.ok) throw new Error(String(res.status))
          const blob = await res.blob()
          id = await addImage(await keepOrShrink(blob))
          fetched.set(it.image_url, id)
        }
        await updateCard(card.id, {
          defImage: id,
          imageCredit: { author: it.author || 'Wikimedia Commons', license: it.license || '', source: it.source || it.image_url },
        })
        r.pictures++
      } catch {
        r.failed++
      }
    }
  }
  onProgress?.(items.length, items.length)
  return r
}
