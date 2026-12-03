import { describe, it, expect } from 'vitest'
import { SEQUENCE_TEMPLATES, correspondanceDuModele, templateByKey } from '../src/modules/suivi/lib/sequenceTemplates'
import { CERTIFIE } from '../src/modules/suivi/lib/objectifs'

// Nombre d'objectifs des fiches formation en base au 28/11 (une ligne = un objectif)
const NB_OBJECTIFS = { 'IGPS-4H': 3, 'IGPS-7H': 3, 'SST-MAC': 3, 'ERG-GP': 4, 'INC-EPI': 4, R489: 5, R485: 5, B0H0V: 4, BSBEM: 3, 'INC-EXT': 3, DUERP: 3, FOR: 3 }

describe('modèles de séquences B127 a', () => {
  it('chaque formation sans séquence au 28/11 a un modèle avec sa correspondance', () => {
    const couvertes = new Set(SEQUENCE_TEMPLATES.flatMap((t) => Object.keys(t.correspondances || {})))
    for (const code of Object.keys(NB_OBJECTIFS)) expect(couvertes.has(code), code).toBe(true)
  })
  for (const t of SEQUENCE_TEMPLATES) {
    for (const [code, corr] of Object.entries(t.correspondances || {})) {
      it(`${t.key} → ${code} : une case par objectif, chaque code porté par une séquence`, () => {
        expect(corr.length).toBe(NB_OBJECTIFS[code])
        const portes = new Set(t.sequences.flatMap((s) => s.competences))
        for (const cell of corr) {
          expect(cell.length).toBeGreaterThan(0)
          for (const c of cell) if (c !== CERTIFIE) expect(portes.has(c), `${code} ${c}`).toBe(true)
        }
      })
    }
  }
  it('chaque séquence a un titre, une modalité connue et au moins un critère', () => {
    for (const t of SEQUENCE_TEMPLATES) for (const s of t.sequences) {
      expect(s.title).toBeTruthy()
      expect(['oral', 'qcm', 'etude_cas', 'mise_situation', 'demonstration', 'autre']).toContain(s.modality)
      expect(s.success_indicators.length).toBeGreaterThan(0)
      expect(s.competences.length).toBeGreaterThan(0)
    }
  })
  it('la correspondance n\'est proposée que pour la bonne formation et le bon nombre d\'objectifs', () => {
    const t = templateByKey('igps_4h')
    expect(correspondanceDuModele(t, { code: 'IGPS-4H' }, 3)).toEqual([['C1'], ['C2'], ['C3', 'C4', 'C5', 'C6']])
    expect(correspondanceDuModele(t, { code: 'IGPS-4H' }, 4)).toBeNull()
    expect(correspondanceDuModele(t, { code: 'IGPS-7H' }, 3)).toBeNull()
  })
  it('aucun tiret cadratin dans les textes proposés', () => {
    expect(JSON.stringify(SEQUENCE_TEMPLATES)).not.toMatch(/—/)
  })
})
