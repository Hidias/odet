// S5 (30/11) : aucun compte ne se crée avec un rôle par défaut (décision du 28/11). Le rôle se choisit à l'invitation,
// à l'écran comme sur le serveur.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

describe('invitation sans rôle par défaut', () => {
  const api = readFileSync('api/admin-users.js', 'utf8')
  const reglages = readFileSync('src/core/settings/Settings.jsx', 'utf8')
  const assistant = readFileSync('src/core/setup/SetupWizard.jsx', 'utf8')

  it("le serveur refuse une invitation sans rôle et ne retombe plus sur « gestionnaire »", () => {
    expect(api).toMatch(/if \(!role\) return res\.status\(400\)/)
    expect(api).not.toMatch(/role \|\| 'gestionnaire'/)
  })
  it("Paramètres › Utilisateurs : rôle vide au départ, choix obligatoire avant d'inviter", () => {
    expect(reglages).toMatch(/const INVITE_VIDE = \{[^}]*role: '' \}/)
    expect(reglages).toContain('<option value="" disabled>Choisir un rôle</option>')
    expect(reglages).toContain('disabled={busy || !invite.email || !invite.role}')
  })
  it("assistant de configuration : même règle", () => {
    expect(assistant).not.toContain("role: 'gestionnaire', sent: false")
    expect(assistant).toContain('<option value="" disabled>Choisir un rôle</option>')
    expect(assistant).toContain('disabled={!inv.email || !inv.role}')
  })
})
