// Badge « Test » et export ZIP (02/12) : getSession ne lisait pas positioning_test_completed, le badge restait gris
// et l'export joignait un test vierge même quand le stagiaire l'avait rempli.
import { it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

it('la fiche session lit positioning_test_completed des stagiaires', () => {
  const src = readFileSync(new URL('../src/core/store.js', import.meta.url), 'utf8')
  const debut = src.indexOf('getSession: async')
  const bloc = src.slice(debut, src.indexOf("data.session_trainees = sessionTrainees", debut))
  expect(bloc).toMatch(/from\('session_trainees'\)[\s\S]*positioning_test_completed/)
})
