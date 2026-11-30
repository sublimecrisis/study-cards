import { db } from './db'

/** Scroll-feed numbers (XP, badges, Daily Drop), kept in the synced meta table. */
const META_KEY = 'feed-stats'
export interface FeedStats {
  xp: number
  bestCombo: number
  day: string
  dayXp: number
  boxes: number
  drops: number
  rematches: number
  golden: number
  badges: string[]
  dropDay: string
  dropDone: number
  /** Today's drop, fixed when first opened (answers change card weights during the day). */
  dropIds: string[]
  /** Extras between cards: facts read, mini-games played / won / perfect, surprises opened. */
  facts: number
  games: number
  gameWins: number
  perfect: number
  surprises: number
}
const EMPTY: FeedStats = { xp: 0, bestCombo: 0, day: '', dayXp: 0, boxes: 0, drops: 0, rematches: 0, golden: 0, badges: [], dropDay: '', dropDone: 0, dropIds: [], facts: 0, games: 0, gameWins: 0, perfect: 0, surprises: 0 }
export const today = () => new Date().toLocaleDateString('en-CA') // local YYYY-MM-DD

export async function loadStats(): Promise<FeedStats> {
  const v = (await db.meta.get(META_KEY))?.value as Partial<FeedStats> | undefined
  const s = { ...EMPTY, ...v }
  if (s.dropDay !== today()) Object.assign(s, { dropDay: today(), dropDone: 0, dropIds: [] })
  return s.day === today() ? s : { ...s, day: today(), dayXp: 0 }
}
export const saveStats = (s: FeedStats) => db.meta.put({ key: META_KEY, value: s, updatedAt: Date.now(), dirty: 1 })

