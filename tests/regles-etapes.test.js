import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

describe('Circuits : étapes supplémentaires et lecture par la direction (0537)', () => {
  it('l’écran des règles propose l’étape direction des absences et l’enregistre', () => {
    const src = readFileSync('src/core/rights/ReglesGestion.jsx', 'utf8')
    expect(src).toMatch(/etapes: \[\{ code: 'rh\.absences\.direction'/)
    expect(src).toMatch(/if \(etapes !== undefined\) ligne\.extra_steps = etapes/)
  })
  it('le droit direction lit les demandes d’absence', () => {
    expect(readFileSync('supabase/migrations/0537_absences_direction.sql', 'utf8')).toMatch(/societes_avec_droit\('rh\.absences\.direction'\)/)
  })
})
