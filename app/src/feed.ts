import { isDue, statusOf } from './srs'
import type { Card } from './types'

/**
 * Scroll feed: an endless TikTok-style stream of cards. Most items are "reels"
 * (term + answer + picture, nothing graded); every few items a multiple-choice
 * "quiz" item appears, and that one counts toward the spaced-repetition schedule.
 */
export type FeedItem = {
  key: string
  kind: 'reel' | 'quiz' | 'box'
  card: Card
  /** Quiz worth 3× XP (a random surprise). */
  golden?: boolean
  /** Quiz brought back because you missed this card a few items ago. */
  rematch?: boolean
}

/** Chance that a reel slot holds a mystery box instead, and that a quiz is golden. */
export const BOX_CHANCE = 0.06
export const GOLDEN_CHANCE = 0.12

/** A quiz drops in after this many reels (randomized a little so it isn't predictable). */
export const QUIZ_EVERY = 4

/** How likely a card is to be picked: weak, due and starred cards show up more. */
export function weight(c: Card, now = Date.now()): number {
  let w = 1
  if (c.starred) w += 1.5
  if (c.termImage || c.defImage) w += 0.5 // pictures make better reels
  const s = statusOf(c)
  if (s === 'learning') w += 1.5
  else if (s === 'familiar') w += 0.5
  else if (s === 'mastered') w *= 0.4
  if (isDue(c, now)) w += 2
  if (c.srs?.lapses) w += Math.min(c.srs.lapses, 3) * 0.5
  return w
}

/** Picks one item from `pool` with probability proportional to weight. */
function pick(pool: Card[], ws: number[], total: number, rnd: () => number): number {
  let r = rnd() * total
  for (let i = 0; i < pool.length; i++) {
    r -= ws[i]
    if (r <= 0) return i
  }
  return pool.length - 1
}

/**
 * The next `n` feed items. Avoids repeating anything in `recent` (card ids shown lately)
 * while there are enough other cards. Quiz items prefer cards that are new or due, since
 * that's where an answer actually moves the schedule.
 */
export function nextBatch(
  cards: Card[],
  n: number,
  opts: { recent?: Set<string>; sinceQuiz?: number; seq?: number; rnd?: () => number; now?: number; bias?: (c: Card) => number } = {},
): FeedItem[] {
  const { recent = new Set(), rnd = Math.random, now = Date.now(), bias } = opts
  let seq = opts.seq ?? 0
  let sinceQuiz = opts.sinceQuiz ?? 0
  if (!cards.length) return []
  const fresh = cards.filter((c) => !recent.has(c.id))
  const pool = fresh.length >= Math.min(n, cards.length) ? fresh : cards
  const used = new Set<string>()
  const out: FeedItem[] = []
  for (let k = 0; k < n; k++) {
    const left = pool.filter((c) => !used.has(c.id))
    const from = left.length ? left : pool
    const quiz = sinceQuiz >= QUIZ_EVERY - 1 + (rnd() < 0.5 ? 0 : 1)
    const ws = from.map((c) => {
      const w = weight(c, now) * (bias?.(c) ?? 1)
      return quiz && (statusOf(c) === 'new' || isDue(c, now)) ? w * 3 : w
    })
    const total = ws.reduce((a, b) => a + b, 0)
    const card = from[pick(from, ws, total, rnd)]
    // Now and then a reel slot is a mystery box instead (never in the first few items).
    if (!quiz && seq >= 3 && rnd() < BOX_CHANCE) {
      out.push({ key: `${seq++}-box`, kind: 'box', card })
      sinceQuiz++
      continue
    }
    used.add(card.id)
    if (quiz) out.push({ key: `${seq++}-${card.id}`, kind: 'quiz', card, ...(rnd() < GOLDEN_CHANCE ? { golden: true } : {}) })
    else out.push({ key: `${seq++}-${card.id}`, kind: 'reel', card })
    sinceQuiz = quiz ? 0 : sinceQuiz + 1
  }
  return out
}

// ---- XP, levels, combo ----

export const XP = { view: 1, right: 10, wrong: 2 } as const

/** Combo multiplier from consecutive right quiz answers: 1×, then 2× at 3, 3× at 6, 5× at 10. */
export const comboMult = (streak: number) => (streak >= 10 ? 5 : streak >= 6 ? 3 : streak >= 3 ? 2 : 1)

/** Level from total XP: each level needs 50 more XP than the last (L2 at 100, L3 at 250, …). */
export function levelOf(xp: number): { level: number; into: number; need: number } {
  let level = 1
  let need = 100
  let left = Math.max(0, xp)
  while (left >= need) {
    left -= need
    level++
    need += 50
  }
  return { level, into: left, need }
}

// ---- pull-to-refresh randomizer ----

export type Spin =
  | { kind: 'all'; label: string }
  | { kind: 'set'; setId: string; label: string }
  | { kind: 'weak'; label: string }
  | { kind: 'starred'; label: string }
  | { kind: 'pictures'; label: string }
  | { kind: 'boost'; mult: 2 | 3; label: string }

/** What pulling down to refresh lands on: a random set, a themed mix, or an XP boost. */
export function spin(cards: Card[], setNames: Map<string, string>, rnd = Math.random): Spin {
  const setIds = [...new Set(cards.map((c) => c.setId))]
  const options: Spin[] = [{ kind: 'all', label: '🎲 Everything, reshuffled' }]
  for (const id of setIds) options.push({ kind: 'set', setId: id, label: `📚 ${setNames.get(id) ?? 'One set'}` })
  if (cards.some((c) => statusOf(c) === 'learning' || (c.srs?.lapses ?? 0) > 0)) options.push({ kind: 'weak', label: '🎯 Weak spots only' })
  if (cards.some((c) => c.starred)) options.push({ kind: 'starred', label: '⭐ Starred cards' })
  if (cards.filter((c) => c.termImage || c.defImage).length >= 8) options.push({ kind: 'pictures', label: '🖼 Picture cards' })
  // Boosts are rarer than themes.
  const r = rnd()
  if (r < 0.12) return { kind: 'boost', mult: 3, label: '⚡ 3× XP for 20 cards!' }
  if (r < 0.3) return { kind: 'boost', mult: 2, label: '⚡ 2× XP for 20 cards!' }
  return options[Math.floor(rnd() * options.length)]
}

/** The cards a spin narrows the feed to (boosts keep whatever was showing). */
export function applySpin(s: Spin, all: Card[], current: Card[]): Card[] {
  const f =
    s.kind === 'set' ? all.filter((c) => c.setId === s.setId)
    : s.kind === 'weak' ? all.filter((c) => statusOf(c) === 'learning' || (c.srs?.lapses ?? 0) > 0)
    : s.kind === 'starred' ? all.filter((c) => c.starred)
    : s.kind === 'pictures' ? all.filter((c) => c.termImage || c.defImage)
    : s.kind === 'boost' ? current
    : all
  return f.length ? f : all
}

/** Colour schemes for cards without a picture; each set keeps the same one. */
export const POSTER_PALETTES: [string, string][] = [
  ['#7c3aed', '#db2777'], ['#2563eb', '#06b6d4'], ['#059669', '#84cc16'], ['#ea580c', '#facc15'],
  ['#dc2626', '#f97316'], ['#0891b2', '#6366f1'], ['#9333ea', '#3b82f6'], ['#be123c', '#7c3aed'],
  ['#0f766e', '#22d3ee'], ['#b45309', '#ef4444'],
]

// First match wins, so specific topics come before broad ones. Every emoji here has a
// Noto animated version; the last field is what to search Giphy for.
const TOPICS: [RegExp, string, string][] = [
  [/\b(phish|spam|social engineer|pretext)/, '🎣', 'phishing scam'],
  [/\b(malware|virus|worm|trojan|ransom|rootkit|botnet|keylog)/, '🦠', 'computer virus'],
  [/\b(encrypt|cipher|crypt|hash|certificate|pki|tls|ssl|key pair)/, '🔒', 'secret code'],
  [/\b(password|authenticat|mfa|credential|login|identity|sso|kerberos)/, '🔒', 'password'],
  [/\b(firewall|ids|ips|waf|perimeter)/, '🔥', 'you shall not pass'],
  [/\b(network|port|tcp|udp|dns|ip address|router|switch|packet|vlan|subnet)/, '🚦', 'internet network'],
  [/\b(cloud|saas|iaas|paas|container|kubernetes)/, '☁️', 'cloud computing'],
  [/\b(log|siem|monitor|alert|detect)/, '📊', 'surveillance monitor'],
  [/\b(vulnerab|exploit|cve|patch|scan|pentest|penetration)/, '🐛', 'bug fix'],
  [/\b(incident|forensic|breach|attack|threat|adversar)/, '🚨', 'hacker'],
  [/\b(risk|compliance|policy|regulat|audit|governance|gdpr|hipaa|pci)/, '🧐', 'paperwork'],
  [/\b(ai|machine learning|automat|bot)\b/, '🤖', 'robot'],
  [/\b(server|database|sql|code|script|api|software|application)/, '💻', 'coding'],
  [/\b(heart|cardio|blood|pulse|aerobic|vo2)/, '🫀', 'cardio workout'],
  [/\b(lung|breath|respirat|oxygen)/, '😮‍💨', 'deep breath'],
  [/\b(bone|skelet|joint|spine|vertebra|pelvi)/, '🦴', 'skeleton dance'],
  [/\b(brain|nerv|neural|neuro|proprioce)/, '🧠', 'brain'],
  [/\b(protein|carb|fat|nutri|diet|calori|vitamin|mineral|food|meal|eat)/, '🥗', 'healthy food'],
  [/\b(water|hydrat|fluid)/, '💧', 'drink water'],
  [/\b(stretch|flexib|mobility|myofascial|foam roll)/, '💃', 'stretching'],
  [/\b(balance|stabil|core)/, '🦩', 'balance'],
  [/\b(run|sprint|speed|agility|quickness|plyometric|jump)/, '🚀', 'sprint'],
  [/\b(muscle|strength|hypertrophy|lift|squat|press|curl|row|resistance|rep|set)/, '💪', 'workout'],
  [/\b(posture|kinetic chain|alignment|compensation)/, '👀', 'bad posture'],
  [/\b(client|coach|trainer|behavio|motivat|goal|communicat)/, '🗣️', 'personal trainer'],
  [/\b(business|sales|market|career|liabilit|insurance)/, '🤝', 'business deal'],
  [/\b(assess|test|measure|bmi|body comp)/, '📊', 'measuring'],
]
const FALLBACK: [string, string][] = [['✨', 'mind blown'], ['💡', 'idea'], ['📚', 'studying'], ['🎯', 'nailed it'], ['🤯', 'mind blown']]

/** Google's Noto animated emoji (CC BY 4.0), e.g. https://fonts.gstatic.com/s/e/notoemoji/latest/1f9e0/512.webp */
export const animatedEmojiUrl = (emoji: string) =>
  `https://fonts.gstatic.com/s/e/notoemoji/latest/${[...emoji].map((ch) => ch.codePointAt(0)!.toString(16)).join('_')}/512.webp`

export const hash = (s: string) => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

/** How a card with no picture is drawn: its set's colours and an emoji for its topic. */
export function posterOf(c: Pick<Card, 'term' | 'definition' | 'setId'>, setName = '') {
  const [from, to] = POSTER_PALETTES[hash(c.setId) % POSTER_PALETTES.length]
  const text = `${c.term} ${c.definition} ${setName}`.toLowerCase()
  const t = TOPICS.find(([re]) => re.test(text))
  const [emoji, gifQuery] = t ? [t[1], t[2]] : FALLBACK[hash(c.term) % FALLBACK.length]
  // About one card in three gets a GIF (when a Giphy key is set); the rest get the moving emoji.
  return { from, to, emoji, gifQuery, gif: hash(`${c.term}|gif`) % 3 === 0, angle: 120 + (hash(c.term) % 90) }
}

// ---- mystery boxes ----

export type Prize =
  | { kind: 'xp'; xp: number; label: string }
  | { kind: 'boost'; mult: 2 | 3; left: number; label: string }
  | { kind: 'golden'; label: string }

/** What a mystery box holds: usually some XP, sometimes a boost, rarely a jackpot. */
export function openBox(rnd = Math.random): Prize {
  const r = rnd()
  if (r < 0.03) return { kind: 'xp', xp: 250, label: '💰 JACKPOT! +250 XP' }
  if (r < 0.2) return { kind: 'golden', label: '🌟 Next quiz is golden (3× XP)' }
  if (r < 0.42) return rnd() < 0.3 ? { kind: 'boost', mult: 3, left: 10, label: '⚡ 3× XP for 10 cards' } : { kind: 'boost', mult: 2, left: 10, label: '⚡ 2× XP for 10 cards' }
  const xp = [15, 20, 25, 30, 50, 75][Math.floor(rnd() * 6)]
  return { kind: 'xp', xp, label: `✨ +${xp} XP` }
}

// ---- daily drop ----

/** Small seeded random generator, so everyone (every device) gets the same drop on a given day. */
export function seeded(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const DROP_SIZE = 10

/** Today's drop: 10 cards picked (weak and due ones more often) the same way on every device. */
export function dailyDrop(cards: Card[], day: string, now = Date.now()): Card[] {
  const rnd = seeded(hash(`drop|${day}`))
  const left = [...cards].sort((a, b) => (a.id < b.id ? -1 : 1))
  const out: Card[] = []
  while (out.length < DROP_SIZE && left.length) {
    const ws = left.map((c) => weight(c, now))
    const i = pick(left, ws, ws.reduce((a, b) => a + b, 0), rnd)
    out.push(left.splice(i, 1)[0])
  }
  return out
}

/** "5h 12m" until local midnight. */
export function untilMidnight(now = new Date()) {
  const end = new Date(now)
  end.setHours(24, 0, 0, 0)
  const m = Math.max(0, Math.round((end.getTime() - now.getTime()) / 60000))
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`
}

// ---- badges ----

export interface Progress {
  xp: number
  bestCombo: number
  streak: number
  boxes: number
  drops: number
  rematches: number
  golden: number
}

export interface Badge { id: string; icon: string; name: string; desc: string; goal: number; have: (p: Progress) => number }
/** Each badge = a number you're building up and the goal it needs (so Stats can show progress). */
export const BADGES: Badge[] = [
  { id: 'lv5', icon: '🌱', name: 'Getting going', desc: 'Reach level 5', goal: 5, have: (p) => levelOf(p.xp).level },
  { id: 'lv10', icon: '🌳', name: 'Rooted', desc: 'Reach level 10', goal: 10, have: (p) => levelOf(p.xp).level },
  { id: 'lv20', icon: '👑', name: 'Royalty', desc: 'Reach level 20', goal: 20, have: (p) => levelOf(p.xp).level },
  { id: 'combo5', icon: '🔥', name: 'On fire', desc: '5 right in a row', goal: 5, have: (p) => p.bestCombo },
  { id: 'combo10', icon: '☄️', name: 'Unstoppable', desc: '10 right in a row', goal: 10, have: (p) => p.bestCombo },
  { id: 'combo25', icon: '🧠', name: 'Big brain', desc: '25 right in a row', goal: 25, have: (p) => p.bestCombo },
  { id: 'streak3', icon: '📅', name: 'Habit forming', desc: '3-day streak', goal: 3, have: (p) => p.streak },
  { id: 'streak7', icon: '🗓️', name: 'Full week', desc: '7-day streak', goal: 7, have: (p) => p.streak },
  { id: 'streak30', icon: '🏆', name: 'Iron will', desc: '30-day streak', goal: 30, have: (p) => p.streak },
  { id: 'box1', icon: '🎁', name: 'Lucky', desc: 'Open a mystery box', goal: 1, have: (p) => p.boxes },
  { id: 'box25', icon: '🎰', name: 'Collector', desc: 'Open 25 mystery boxes', goal: 25, have: (p) => p.boxes },
  { id: 'drop1', icon: '⏳', name: 'Right on time', desc: 'Finish a Daily Drop', goal: 1, have: (p) => p.drops },
  { id: 'drop10', icon: '📦', name: 'Regular', desc: 'Finish 10 Daily Drops', goal: 10, have: (p) => p.drops },
  { id: 'rematch10', icon: '🥊', name: 'Comeback', desc: 'Win 10 rematches', goal: 10, have: (p) => p.rematches },
  { id: 'golden10', icon: '🌟', name: 'Golden touch', desc: 'Get 10 golden quizzes right', goal: 10, have: (p) => p.golden },
]
export const earned = (b: Badge, p: Progress) => b.have(p) >= b.goal

/** Badges this progress earns that aren't in `have` yet. */
export const newBadges = (p: Progress, have: string[]) => BADGES.filter((b) => !have.includes(b.id) && earned(b, p))
