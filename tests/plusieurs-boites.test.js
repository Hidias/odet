// 03/12 : une personne peut avoir sa boîte et des boîtes communes (contact@...). Un envoi sans adresse précisée
// part de la boîte de la personne (profiles.sender_email), jamais d'une boîte commune prise au hasard.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { boitePersonnelle } from '../api/_lib/mailer.js'

const fauxSupabase = (fiche) => ({
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: fiche }) }) }) }),
})
const contact = { email: 'contact@gldsecurite.fr', created_at: '2026-12-03T11:30:00Z' }
const perso = { email: 'hsaidi@gldsecurite.fr', created_at: '2026-12-02T16:19:00Z' }

describe('boîte par défaut quand une personne en a plusieurs', () => {
  it('une seule boîte : elle est prise sans lire la fiche', async () => {
    expect(await boitePersonnelle(null, 'u', [perso])).toBe(perso)
  })
  it('adresse d envoi de la fiche, même si la boîte commune arrive en premier', async () => {
    const r = await boitePersonnelle(fauxSupabase({ sender_email: 'HSaidi@gldsecurite.fr', email: 'x@y.fr' }), 'u', [contact, perso])
    expect(r).toBe(perso)
  })
  it('sinon l adresse de connexion', async () => {
    const r = await boitePersonnelle(fauxSupabase({ sender_email: null, email: 'hsaidi@gldsecurite.fr' }), 'u', [contact, perso])
    expect(r).toBe(perso)
  })
  it('sinon la plus ancienne enregistrée', async () => {
    const r = await boitePersonnelle(fauxSupabase({ sender_email: null, email: 'autre@exemple.fr' }), 'u', [contact, perso])
    expect(r).toBe(perso)
  })
})

describe('base : plusieurs boîtes par personne', () => {
  it('0532 retire la contrainte « une boîte par personne » et interdit la même adresse deux fois', () => {
    const sql = readFileSync('supabase/migrations/0532_plusieurs_boites_par_personne.sql', 'utf8')
    expect(sql).toContain('drop constraint if exists user_email_configs_user_id_key')
    expect(sql).toMatch(/unique index if not exists user_email_configs_user_email_key\s+on public\.user_email_configs \(user_id, lower\(email\)\)/)
  })
})
