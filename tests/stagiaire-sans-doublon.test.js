// « Créer et ajouter » (fiche session) : un seul enregistrement à la fois (02/12). Des clics répétés pendant
// l'enregistrement avaient créé 9 fiches identiques en 18 secondes.
import { it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

const src = readFileSync(new URL('../src/modules/formation/pages/SessionDetail.jsx', import.meta.url), 'utf8')

it('le bouton est désactivé pendant l\'enregistrement', () => {
  expect(src).toMatch(/onClick=\{handleCreateNewTrainee\} disabled=\{creationStagiaire\}/)
})

it('un second appel pendant l\'enregistrement est ignoré', () => {
  const debut = src.indexOf('const handleCreateNewTrainee = async')
  const bloc = src.slice(debut, debut + 400)
  expect(bloc).toMatch(/if \(creationStagiaireEnCours\.current\) return/)
  expect(bloc).toMatch(/finally \{\s*creationStagiaireEnCours\.current = false/)
})
