import { db } from './db'
import type { Card } from './types'

/**
 * Acronyms spelled out in brackets, e.g. "SMR (self-myofascial release)".
 * Only used where the answer is already showing (answer side, Browse, Scroll after reveal),
 * never in questions or answer options, so it can't give an answer away.
 * The glossary comes from your own cards ("Acronym: ACL", "Transversus abdominis (TVA)",
 * "UEBA (User and Entity Behavior Analytics)") plus the common ones below.
 */
export const CURATED: Record<string, string> = {
  // NASM / fitness
  SMR: 'self-myofascial release', OPT: 'Optimum Performance Training', SAQ: 'speed, agility, and quickness', CPT: 'Certified Personal Trainer',
  AED: 'automated external defibrillator', CPR: 'cardiopulmonary resuscitation', HDL: 'high-density lipoprotein', LDL: 'low-density lipoprotein',
  DHA: 'docosahexaenoic acid', EPA: 'eicosapentaenoic acid', FITTE: 'frequency, intensity, time, type, enjoyment', TFL: 'tensor fasciae latae',
  MPS: 'muscle protein synthesis', RDL: 'Romanian deadlift', RD: 'registered dietitian', CVD: 'cardiovascular disease', SCM: 'sternocleidomastoid',
  BMD: 'bone mineral density', RM: 'repetition maximum', CEU: 'continuing education unit', FDA: 'Food and Drug Administration',
  WADA: 'World Anti-Doping Agency', DV: 'Daily Value', SMART: 'specific, measurable, attainable, realistic, timely', VMO: 'vastus medialis oblique',
  TVA: 'transversus abdominis', OHSA: 'overhead squat assessment', RPE: 'rating of perceived exertion', TDEE: 'total daily energy expenditure',
  RMR: 'resting metabolic rate', NEAT: 'non-exercise activity thermogenesis', TEF: 'thermic effect of food', DOMS: 'delayed-onset muscle soreness',
  ROM: 'range of motion', BMI: 'body mass index', ATP: 'adenosine triphosphate', 'PAR-Q': 'Physical Activity Readiness Questionnaire',
  // CySA+ / IT
  IP: 'Internet Protocol', IOC: 'indicator of compromise', DNS: 'Domain Name System', AI: 'artificial intelligence', OS: 'operating system',
  RAM: 'random access memory', PCI: 'Payment Card Industry', DSS: 'Data Security Standard', URL: 'uniform resource locator', IT: 'information technology',
  JSON: 'JavaScript Object Notation', SQL: 'Structured Query Language', AWS: 'Amazon Web Services', TCP: 'Transmission Control Protocol',
  UDP: 'User Datagram Protocol', IPS: 'intrusion prevention system', IDS: 'intrusion detection system', CPU: 'central processing unit',
  XML: 'Extensible Markup Language', SHA: 'Secure Hash Algorithm', RPO: 'recovery point objective', RTO: 'recovery time objective',
  HTTP: 'Hypertext Transfer Protocol', VM: 'virtual machine', PID: 'process ID', LDAP: 'Lightweight Directory Access Protocol', ZAP: 'Zed Attack Proxy',
}

const ACR = /^[A-Z][A-Za-z0-9&+/-]{1,8}$/
const isAcr = (s: string) => ACR.test(s) && (s.match(/[A-Z]/g) ?? []).length >= 2

/** Build acronym -> spelled-out form from the cards themselves (yours win over the built-in list). */
export function buildGlossary(cards: Pick<Card, 'term' | 'definition' | 'deleted'>[]): Map<string, string> {
  const g = new Map<string, string>()
  for (const c of cards) {
    if (c.deleted) continue
    let m = /^Acronym:\s*(\S+)$/.exec(c.term)
    if (m && isAcr(m[1])) {
      if (!g.has(m[1])) g.set(m[1], c.definition.split(/\.\s|\.$/)[0].trim())
      continue
    }
    m = /^(.+?)\s*\(([A-Za-z0-9&+/-]{2,9})\)\s*$/.exec(c.term) // "Transversus abdominis (TVA)"
    if (m && isAcr(m[2]) && m[1].trim().includes(' ') && !g.has(m[2])) g.set(m[2], m[1].trim())
    m = /^([A-Za-z0-9&+/-]{2,9})\s*\((.+)\)\s*$/.exec(c.term) // "UEBA (User and Entity Behavior Analytics)"
    if (m && isAcr(m[1]) && m[2].includes(' ') && !g.has(m[1])) g.set(m[1], m[2].trim())
  }
  for (const [k, v] of Object.entries(CURATED)) if (!g.has(k)) g.set(k, v)
  return g
}


/**
 * Add "(spelled out)" after the first use of each known acronym, unless the text already
 * spells it out (anywhere) or it's already followed by brackets.
 */
export function expandAcronyms(text: string, g: Map<string, string>): string {
  if (!g.size || !/[A-Z]{2}/.test(text)) return text
  const lower = text.toLowerCase()
  const done = new Set<string>()
  return text.replace(/(?<![A-Za-z0-9&+/-])([A-Z][A-Za-z0-9&+/-]{1,8})(?![A-Za-z0-9&+/-])(?!\s*[([])/g, (w) => {
    const full = g.get(w)
    if (!full || done.has(w)) return w
    done.add(w)
    if (lower.includes(full.toLowerCase().slice(0, Math.min(full.length, 18)))) return w
    return `${w} (${full})`
  })
}

// One glossary for the app, rebuilt at launch and whenever cards change a lot.
let glossary = new Map<string, string>()
export const getGlossary = () => glossary
export async function loadGlossary() {
  glossary = buildGlossary(await db.cards.toArray())
}
