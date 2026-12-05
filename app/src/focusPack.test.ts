import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { db } from './db'
import { planImport, runImport } from './importers'
import { importPack } from './picturePack'
import { loadScope } from './scope'

describe('focus (retest) packs', () => {
  it('tags cards, replaces an older focus set, and becomes the exam set', async () => {
    const rows = ['Phase 1 tempo', 'Phase 4 rest', 'Protein kcal', 'History of NASM'].map((term) => ({
      term, definition: `${term} answer`, course: 'Focus Test', set: 'Ch 1 (Essentials)', tags: ['essentials'], notes: '', needsCheck: 0 as const,
    }))
    await runImport(planImport(rows, true))
    const course = (await db.courses.toArray()).find((c) => c.name === 'Focus Test')!
    const scope = { kind: 'course' as const, id: course.id, filter: 'exam' as const }
    expect((await loadScope(scope)).cards).toHaveLength(4) // no focus yet: Essentials

    const cards = await db.cards.toArray()
    const id = (t: string) => cards.find((c) => c.term === t)!.id
    let r = await importPack([{ id: id('Phase 1 tempo'), tags: ['retest'] }, { id: id('History of NASM'), tags: ['retest'] }])
    expect(r.tagged).toBe(2)
    expect((await loadScope(scope)).cards.map((c) => c.term).sort()).toEqual(['History of NASM', 'Phase 1 tempo'])

    // A re-made focus set replaces the old one; essentials tags are untouched.
    r = await importPack([{ id: id('Phase 1 tempo'), tags: ['retest'] }, { id: id('Phase 4 rest'), tags: ['retest'] }], undefined, ['retest'])
    expect((await loadScope(scope)).cards.map((c) => c.term).sort()).toEqual(['Phase 1 tempo', 'Phase 4 rest'])
    expect((await db.cards.get(id('History of NASM')))!.tags).toEqual(['essentials'])
  })
})
