// Fermer la fenêtre de mail de session sans envoyer ne doit pas dire « envoyé » (02/12) : le clic était transmis
// à onClose et lu comme « envoi fait », d'où « Documents après formation envoyés ! » après un simple Annuler.
import { it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

it('aucun bouton ne transmet son clic à onClose', () => {
  const src = readFileSync(new URL('../src/modules/formation/components/SessionEmailModal.jsx', import.meta.url), 'utf8')
  expect(src).not.toMatch(/onClick=\{onClose\}/)
  expect((src.match(/onClose\(false\)/g) || []).length).toBeGreaterThanOrEqual(2)
})
