// S4 (30/11) : boîtes o2switch. Réglages officiels (faq.o2switch.fr) : serveur nom.o2switch.net pour l'envoi et la
// réception, SMTP 465 SSL, IMAP 993 SSL, identifiant = adresse complète. Aucun serveur en dur ; le serveur saisi une fois
// pour un domaine est repris pour les collègues du même domaine.
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'

vi.mock('../api/_lib/mailer.js', () => ({ getSupabaseAdmin: () => ({}), encrypt: (x) => x }))
vi.mock('../api/_lib/auth.js', () => ({ requireRight: async () => null, OFFICE_WRITE: [] }))

const { SMTP_PRESETS, smtpSettings } = await import('../api/user-email-config.js')

describe('préréglage o2switch', () => {
  it('465 en SSL, sans serveur en dur', () => {
    expect(SMTP_PRESETS.o2switch).toEqual({ smtp_host: '', smtp_port: 465, smtp_secure: true, imap_host: '' })
  })
  it('la réception reprend le serveur d envoi o2switch', () => {
    const r = smtpSettings({ preset: 'o2switch', smtpHost: ' Quad.o2switch.net ', smtpPort: 465, smtpSecure: true })
    expect(r).toEqual({ smtp_host: 'quad.o2switch.net', smtp_port: 465, smtp_secure: true, imap_host: 'quad.o2switch.net' })
  })
  it('les autres fournisseurs ne changent pas', () => {
    expect(smtpSettings({ preset: 'gmail' })).toEqual({ smtp_host: 'smtp.gmail.com', smtp_port: 587, smtp_secure: false, imap_host: 'imap.gmail.com' })
  })
})

describe('écran Ma boîte d envoi', () => {
  const src = readFileSync('src/core/settings/EmailSettings.jsx', 'utf8')
  const api = readFileSync('api/user-email-config.js', 'utf8')
  it('o2switch proposé dans la liste, réglages du serveur ouverts quand il faut saisir le serveur', () => {
    expect(src).toContain("key: 'o2switch', label: 'o2switch'")
    expect(src).toContain("if (key === 'custom' || !p.host) setAvance(true)")
  })
  it('réglages d un collègue du même domaine repris, sans mot de passe ni adresse', () => {
    expect(src).toContain('r.reglages?.smtpHost')
    expect(api).toMatch(/select\('email, smtp_host, smtp_port, smtp_secure, imap_host'\)/)
    expect(api).toMatch(/return ok \? \{ smtpHost: ok\.smtp_host, smtpPort: ok\.smtp_port, smtpSecure: !!ok\.smtp_secure, imapHost: ok\.imap_host \|\| null \} : null/)
  })
  it('reconnaissance o2switch par les serveurs de messagerie du domaine', () => {
    expect(api).toContain("if (/o2switch\\.net/.test(hotes)) return 'o2switch'")
  })
})
