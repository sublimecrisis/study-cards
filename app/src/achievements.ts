import { db } from './db'
import type { CourseProg } from './feed'
import { inExamSet } from './scope'
import { statusOf } from './srs'
import type { Card } from './types'

const known = (c: Card) => {
  const s = statusOf(c)
  return s === 'familiar' || s === 'mastered'
}

/** Course and set progress for the course badges (reads every card once, ~4k cards = a few ms). */
export async function courseProgress(): Promise<{ courses: Record<string, CourseProg>; setsCleared: number }> {
  const [courses, sets, cards] = await Promise.all([db.courses.toArray(), db.sets.toArray(), db.cards.toArray()])
  const live = new Map(courses.filter((c) => !c.deleted && !c.archived).map((c) => [c.id, c]))
  const courseOfSet = new Map(sets.filter((s) => !s.deleted && live.has(s.courseId)).map((s) => [s.id, s.courseId]))
  const out: Record<string, CourseProg> = {}
  for (const [id, c] of live) out[id] = { name: c.name, known: 0, total: 0, examKnown: 0, examTotal: 0 }
  const perSet = new Map<string, { n: number; k: number }>()
  for (const card of cards) {
    if (card.deleted) continue
    const cid = courseOfSet.get(card.setId)
    if (!cid) continue
    const p = out[cid]
    const k = known(card)
    p.total++
    if (k) p.known++
    if (inExamSet(card)) {
      p.examTotal++
      if (k) p.examKnown++
    }
    const s = perSet.get(card.setId) ?? { n: 0, k: 0 }
    s.n++
    if (k) s.k++
    perSet.set(card.setId, s)
  }
  const setsCleared = [...perSet.values()].filter((s) => s.n >= 5 && s.k === s.n).length
  return { courses: out, setsCleared }
}
