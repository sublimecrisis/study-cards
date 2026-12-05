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
  /** v2: the picture itself, embedded by Hermes (data:image/...;base64,...), so any source works. */
  image_data?: string
  provider?: 'wikimedia' | 'openverse' | 'openstax' | 'pexels' | 'pixabay' | string
  /** v2: replace this card's current pack picture (one you flagged as a bad match). */
  replace?: boolean
  /**
   * v2: take this card's pack picture off (it was judged wrong and nothing better was found).
   * Only if the card still shows the picture from `source`, so a newer or own picture is never touched.
   */
  remove?: boolean
  /** Tags to add to the card (e.g. "retest" marks a focused exam set). */
  tags?: string[]
}

const DATA_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
export const MAX_EMBED_BYTES = 4_000_000

/** Decode an embedded picture; throws on anything that isn't a small jpeg/png/webp/gif. */
export function decodeImageData(data: string): Blob {
  const m = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/.exec(data)
  if (!m || !DATA_TYPES.includes(m[1])) throw new Error('not an allowed picture type')
  const b64 = m[2].replace(/\s/g, '')
  const size = Math.floor((b64.length * 3) / 4) - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0)
  if (size > MAX_EMBED_BYTES) throw new Error('picture is too large')
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type: m[1] })
}

/** Credit links must be https; anything else is kept as text only. */
export const safeSource = (u = '') => (/^https:\/\/[^\s]+$/i.test(u) ? u : '')

/** A pack may only replace a picture that came from a pack (never one you added yourself). */
export const packPicture = (c: Pick<Card, 'defImage' | 'imageCredit'>) => !!c.defImage && !!c.imageCredit

/** A remove item only takes off the exact pack picture it was judged on. */
export const shouldRemove = (c: Pick<Card, 'defImage' | 'imageCredit' | 'termImage'>, it: Pick<PackItem, 'source'>) =>
  packPicture(c) && !c.termImage && !!it.source && c.imageCredit!.source === safeSource(it.source)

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

/** Pack tags must be short plain words; essentials / exam prep are the app's own and never reset. */
const okTag = (t: unknown): t is string => typeof t === 'string' && /^[a-z0-9][a-z0-9 -]{0,29}$/.test(t)
const PROTECTED = ['essentials', 'exam prep']

/** v2 pack option: tags to take off every card first, so a re-made focus set replaces the old one. */
export function packResetTags(text: string): string[] {
  const r = JSON.parse(text)?.reset_tags
  return Array.isArray(r) ? r.filter(okTag).filter((t) => !PROTECTED.includes(t)) : []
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

export interface PackResult { captions: number; pictures: number; replaced: number; removed: number; tagged: number; skipped: number; failed: number; missing: number }

/**
 * Apply a pack: save captions, and download + attach pictures to cards that have none
 * (a card's own picture is never replaced). Images go to the answer side.
 */
export async function importPack(
  items: PackItem[],
  onProgress?: (done: number, total: number) => void,
  resetTags: string[] = [],
): Promise<PackResult> {
  const r: PackResult = { captions: 0, pictures: 0, replaced: 0, removed: 0, tagged: 0, skipped: 0, failed: 0, missing: 0 }
  let n = 0
  if (resetTags.length) {
    const had = (await db.cards.toArray()).filter((c) => !c.deleted && c.tags.some((t) => resetTags.includes(t)))
    for (const c of had) await updateCard(c.id, { tags: c.tags.filter((t) => !resetTags.includes(t)) })
  }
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
      const add = (it.tags ?? []).filter(okTag).filter((t) => !card.tags.includes(t))
      if (add.length) {
        card.tags = [...card.tags, ...add]
        await updateCard(card.id, { tags: card.tags })
        r.tagged++
      }
      if (it.remove) {
        if (shouldRemove(card, it)) {
          await updateCard(card.id, { defImage: null, imageCredit: null })
          r.removed++
        } else r.skipped++
        continue
      }
      if (!it.image_url && !it.image_data) continue
      const replacing = !!it.replace && packPicture(card) && !card.termImage
      if (((card.termImage || card.defImage) && !replacing) || card.occlusion || (!it.image_data && !allowedImageUrl(it.image_url!))) {
        r.skipped++
        continue
      }
      try {
        const key = it.image_data ? `data:${it.source}|${it.image_data.length}|${it.image_data.slice(-64)}` : it.image_url!
        let id = fetched.get(key)
        if (!id) {
          let blob: Blob
          if (it.image_data) blob = decodeImageData(it.image_data)
          else {
            const res = await fetch(it.image_url!)
            if (!res.ok) throw new Error(String(res.status))
            blob = await res.blob()
          }
          id = await addImage(await keepOrShrink(blob))
          fetched.set(key, id)
        }
        const by = it.provider && !/wikimedia/i.test(it.provider) ? ` · ${it.provider[0].toUpperCase()}${it.provider.slice(1)}` : ''
        await updateCard(card.id, {
          defImage: id,
          imageCredit: { author: (it.author || 'Wikimedia Commons') + by, license: it.license || '', source: safeSource(it.source || it.image_url) },
        })
        if (replacing) r.replaced++
        r.pictures++
      } catch {
        r.failed++
      }
    }
  }
  onProgress?.(items.length, items.length)
  return r
}
