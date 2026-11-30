import { describe, expect, it } from 'vitest'
import { buildGlossary, expandAcronyms } from './acronyms'

const c = (term: string, definition = '') => ({ term, definition, deleted: 0 as const })

describe('acronyms', () => {
  const g = buildGlossary([
    c('Acronym: ACL', 'Access Control List. Rules that permit or deny traffic.'),
    c('Transversus abdominis (TVA)', 'Deepest abdominal muscle'),
    c('UEBA (User and Entity Behavior Analytics)', 'Finds unusual behaviour'),
    c('Acronym: SMR', 'Self-myofascial release (your own wording wins)'),
  ])
  it('builds the glossary from your cards, then the built-in list', () => {
    expect(g.get('ACL')).toBe('Access Control List')
    expect(g.get('TVA')).toBe('Transversus abdominis')
    expect(g.get('UEBA')).toBe('User and Entity Behavior Analytics')
    expect(g.get('SMR')).toBe('Self-myofascial release (your own wording wins)')
    expect(g.get('SAQ')).toBe('speed, agility, and quickness')
  })
  it('spells out the first use only', () => {
    expect(expandAcronyms('Use SAQ drills. More SAQ later.', g)).toBe('Use SAQ (speed, agility, and quickness) drills. More SAQ later.')
  })
  it('leaves it alone when already spelled out or bracketed', () => {
    expect(expandAcronyms('An ACL is an access control list', g)).toBe('An ACL is an access control list')
    expect(expandAcronyms('Draw in the TVA (deep core)', g)).toBe('Draw in the TVA (deep core)')
  })
  it('ignores unknown and lowercase words and parts of words', () => {
    expect(expandAcronyms('The NOT gate and acl', g)).toBe('The NOT gate and acl')
    expect(expandAcronyms('SAQs and PCI-DSS', g)).toBe('SAQs and PCI-DSS')
  })
})
