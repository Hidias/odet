import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

// S6 (30/11) : reprise de la numérotation d'Henrri (AA-MM-N, un seul compteur pour factures et avoirs).
const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const mig = lire('supabase/migrations/0531_numerotation_compteur_commun.sql')
const retour = lire('supabase/rollback/0531_numerotation_compteur_commun_retour.sql')
const ecran = lire('src/core/settings/facturation/NumerotationFactures.jsx')

describe('0531 : compteur commun et année sur 2 chiffres', () => {
  it('ajoute le repère {AA} après {AAAA} (sinon {AAAA} serait coupé)', () => {
    const iAAAA = mig.indexOf("'{AAAA}', to_char(p_day, 'YYYY')")
    const iAA = mig.indexOf("'{AA}', to_char(p_day, 'YY')")
    expect(iAAAA).toBeGreaterThan(0)
    expect(iAA).toBeGreaterThan(iAAAA)
  })
  it('le compteur commun est faux par défaut : rien ne change pour les autres sociétés', () => {
    expect(mig).toMatch(/shared_counter boolean not null default false/)
  })
  it('le préfixe reste obligatoire sans compteur commun', () => {
    expect(mig).toMatch(/\(shared_counter or number_format ~ '\\\{PREFIXE\\\}'\)/)
  })
  it('billing_issue est modifié par remplacements contrôlés, chacun obligatoire', () => {
    expect(mig).toMatch(/remplacement % introuvable dans billing_issue/)
    expect(mig).toMatch(/q\.series = v_series for update/)
    expect(mig).not.toMatch(/^begin;|^commit;/m)
  })
  it('le retour arrière refuse de casser un compteur commun déjà utilisé', () => {
    expect(retour).toMatch(/Retour de 0531 refusé : le compteur commun a déjà servi/)
    expect(retour).toMatch(/drop column if exists shared_counter/)
  })
})

describe('écran Numérotation', () => {
  it('propose la case « même compteur » et l\'enregistre', () => {
    expect(ecran).toMatch(/Les avoirs suivent le même compteur que les factures/)
    expect(ecran).toMatch(/shared_counter: !!r\.shared_counter/)
  })
  it('compteur commun : pas de dernier numéro d\'avoir séparé, un seul prochain numéro affiché', () => {
    expect(ecran).toMatch(/credit_last_number_before: r\.shared_counter \? null/)
    expect(ecran).toMatch(/Prochain numéro \(facture ou avoir\)/)
  })
  it('la case se verrouille dès que le compteur est lancé', () => {
    expect(ecran).toMatch(/checked=\{!!r\.shared_counter\} disabled=\{lance\.invoice \|\| lance\.credit_note\}/)
  })
})
