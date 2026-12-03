import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'

vi.mock('../src/core/supabase', () => ({ supabase: {} }))

const { estLue } = await import('../src/core/notificationsLecture.js')
const { mailValidation } = await import('../api/validations-mail.js')
const { enAttente } = await import('../src/modules/rh/lib/rhData.js')

describe('0535 : lecture des notifications par compte', () => {
  it('lue si marquée avant 0535 (commune) ou lue par ce compte', () => {
    expect(estLue({ read_at: '2026-12-01T10:00:00Z' })).toBe(true)
    expect(estLue({ read_at: null, notification_reads: [{ read_at: '2026-12-03T10:00:00Z' }] })).toBe(true)
    expect(estLue({ read_at: null, notification_reads: [] })).toBe(false)
    expect(estLue({ read_at: null })).toBe(false)
  })
  it('la cloche et le tableau de bord n\'écrivent plus la lecture commune', () => {
    for (const f of ['src/app/Layout.jsx', 'src/modules/dashboard/Dashboard.jsx']) {
      const src = readFileSync(f, 'utf8')
      expect(src).not.toMatch(/update\(\{\s*read_at/)
      expect(src).toMatch(/chargerNotifications\(20\)/)
    }
  })
})

describe('0535 : absences en deux étapes', () => {
  it('une demande à l\'étape d\'une autre personne dit qui l\'attend', () => {
    expect(enAttente({ etapeLibelle: 'direction' })).toBe('En attente de la direction')
    expect(enAttente({ etapeLibelle: 'RH' })).toBe('En attente de la RH')
    expect(enAttente({})).toBe('En attente d\'une autre personne')
  })
  it('mail au valideur : prénom, lien vers la demande, vouvoiement, sans tiret cadratin', () => {
    const m = mailValidation({ title: 'Absence à valider (étape 2 sur 2)', message: 'Léandra Poupard : Congés payés du 22/12/2026 au 26/12/2026', link: '/collaborateurs/absences' }, 'Hubert', 'https://espace.exemple.fr')
    expect(m.sujet).toBe('Absence à valider (étape 2 sur 2)')
    expect(m.texte.startsWith('Bonjour Hubert,')).toBe(true)
    expect(m.texte).toContain('https://espace.exemple.fr/collaborateurs/absences')
    expect(m.texte).toContain('votre validation')
    expect(m.html).toContain('href="https://espace.exemple.fr/collaborateurs/absences"')
    expect(m.texte + m.html).not.toMatch(/—/)
  })
  it('sans prénom : « Bonjour, » ; texte du message échappé dans le HTML', () => {
    const m = mailValidation({ title: 'Absence à valider', message: '<b>x</b>', link: null }, '', 'https://a.fr')
    expect(m.texte.startsWith('Bonjour,')).toBe(true)
    expect(m.html).toContain('&lt;b&gt;x&lt;/b&gt;')
    expect(m.texte).toContain('https://a.fr/')
  })
})

describe('0535 : raison sociale en majuscules', () => {
  it('la fiche client ne met pas un particulier en majuscules', () => {
    const src = readFileSync('src/modules/commercial/pages/Clients.jsx', 'utf8')
    expect(src).toMatch(/type === 'particulier' \? value : value\.toUpperCase\(\)/)
    expect(src).toContain('formatCompanyName(e.target.value, form.client_type)')
  })
  it('la migration pose le déclencheur sauf pour les particuliers', () => {
    const sql = readFileSync('supabase/migrations/0535_notifications_absences_majuscules.sql', 'utf8')
    expect(sql).toMatch(/coalesce\(new\.client_type, 'entreprise'\) <> 'particulier'/)
    expect(sql).toMatch(/before insert or update of name, client_type on public\.clients/)
  })
})
