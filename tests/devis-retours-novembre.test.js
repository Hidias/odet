import { describe, it, expect, vi } from 'vitest'

vi.mock('../src/core/supabase', () => ({ supabase: {} }))

describe('retours devis de novembre', () => {
  it('un devis suivi dans une affaire ouverte n\'est plus « sans réponse » (76b02823)', async () => {
    const { etatRelanceDevis, indexAffairesOuvertes } = await import('../src/modules/prospection/components/suivi/suiviUtils')
    const auj = '2026-12-03'
    const aff = indexAffairesOuvertes([
      { quote_id: 'q1', client_id: 'c1', stage: 'negociation' },
      { quote_id: 'q9', client_id: 'c9', stage: 'gagnee' },
      { quote_id: null, client_id: 'c2', stage: 'a_qualifier' },
    ])
    const q = (id, client_id, extra = {}) => ({ id, client_id, status: 'sent', quote_date: '2026-11-01', ...extra })
    expect(etatRelanceDevis(q('q1', 'cx'), auj, aff)).toEqual({ type: 'affaire' })
    expect(etatRelanceDevis(q('qx', 'c2'), auj, aff)).toEqual({ type: 'affaire' })
    // Affaire fermée : le rappel revient
    expect(etatRelanceDevis(q('q9', 'c9'), auj, aff).type).toBe('sans_reponse')
    // Sans index (lecture impossible) : comportement d'avant
    expect(etatRelanceDevis(q('q1', 'c1'), auj).type).toBe('sans_reponse')
    // Relance datée prioritaire
    expect(etatRelanceDevis(q('q1', 'c1', { next_followup_date: '2026-12-10' }), auj, aff)).toEqual({ type: 'relance', date: '2026-12-10' })
    // Devis accepté : rien
    expect(etatRelanceDevis(q('q1', 'c1', { status: 'accepted' }), auj, aff)).toBeNull()
  })

  it('HT seul : professionnels seulement, et seulement si le réglage est coché (5b94166c)', async () => {
    const { devisHtSeul } = await import('../src/modules/commercial/pdf/quoteGenerator')
    expect(devisHtSeul({ ht_seul_pros: 'oui' }, { client_type: 'entreprise' })).toBe(true)
    expect(devisHtSeul({ ht_seul_pros: 'oui' }, { client_type: 'public' })).toBe(true)
    expect(devisHtSeul({ ht_seul_pros: 'oui' }, { client_type: 'particulier' })).toBe(false)
    expect(devisHtSeul({ ht_seul_pros: '' }, { client_type: 'entreprise' })).toBe(false)
    expect(devisHtSeul({}, null)).toBe(false)
    expect(devisHtSeul({ ht_seul_pros: 'oui' }, null)).toBe(false)
    expect(devisHtSeul({ ht_seul_pros: 'oui' }, { name: 'X' })).toBe(false)
  })
})
