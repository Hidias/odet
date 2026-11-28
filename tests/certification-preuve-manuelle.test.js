import { describe, it, expect } from 'vitest'
import { evaluateIndicators, RULES } from '../src/modules/certification/lib/proofs'

// Décision de H du 28/11 (V87) : une preuve ajoutée à la main compte pour le statut des indicateurs 8 et 11
const evidence = {
  settings: {},
  courses: { total: 14, withPositioning: 0 },
  n: { positioning: 70, objectivesValidated: 21, results: 7, formativeSheets: 0, formativeSessions: 0 },
  formativeOn: true,
}

describe('preuve manuelle des indicateurs 8 et 11', () => {
  it('sans preuve ajoutée : « À compléter »', () => {
    const [i8, i11] = evaluateIndicators([{ number: 8 }, { number: 11 }], evidence)
    expect(i8.status).toBe('a_completer')
    expect(i11.status).toBe('a_completer')
  })
  it('avec une preuve ajoutée : « Preuves trouvées », l\'élément manquant reste affiché comme couvert', () => {
    const [i8, i11] = evaluateIndicators([{ number: 8 }, { number: 11 }], evidence, { proofs: [{ indicator_number: 8 }, { indicator_number: 11 }] })
    expect(i8.status).toBe('preuves')
    expect(i11.status).toBe('preuves')
    expect(i8.items.find((it) => !it.ok).leve).toBe(true)
  })
  it('les autres indicateurs ne changent pas : la preuve manuelle ne couvre pas un élément calculé manquant', () => {
    const ev = { ...evidence, n: { ...evidence.n, attendance: 0, partial: 0 }, docs: {}, roles: {} }
    const [i12] = evaluateIndicators([{ number: 12 }], ev, { proofs: [{ indicator_number: 12 }] })
    expect(i12.status).toBe('a_completer')
  })
  it('libellé de l\'indicateur 11 : grille d\'observation', () => {
    const r = RULES[11]({ ...evidence, n: { ...evidence.n, formativeSheets: 2, formativeSessions: 1 } })
    expect(r.items.map((i) => i.label).join(' ')).toMatch(/Grille d'observation/)
  })
})
