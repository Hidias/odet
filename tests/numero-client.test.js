import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

const lire = (p) => readFileSync(p, 'utf8')

describe('Numéro client (0536, retour d’Anthony 11e1edc3)', () => {
  it('la base donne le numéro au passage en client et le fige', () => {
    const m = lire('supabase/migrations/0536_numero_client.sql')
    expect(m).toMatch(/create trigger clients_numero before insert or update on public\.clients/)
    expect(m).toMatch(/new\.client_number := old\.client_number/)
    expect(m).toMatch(/current_user in \('authenticated', 'anon'\) then\s+new\.client_number := null/)
    expect(m).toMatch(/new\.type = 'client'/)
  })
  it('devis et factures impriment le numéro du client', () => {
    expect(lire('src/modules/commercial/pdf/quoteGenerator.js')).toMatch(/\['N° client', client && client\.client_number/)
    expect(lire('src/modules/commercial/pdf/invoiceGenerator.js')).toMatch(/\['N° client', displayClient && displayClient\.client_number/)
    expect(lire('src/modules/commercial/pages/Quotes.jsx')).toMatch(/select\('id, name, client_number,/)
    expect(lire('src/modules/commercial/pages/Invoices.jsx')).toMatch(/select\('id,name,client_number,siret,address,postal_code,city,contact_name,contact_email,status/)
  })
  it('la liste affiche le numéro à droite du nom et le cherche, avec ou sans « N° »', () => {
    const src = lire('src/modules/commercial/pages/Clients.jsx')
    expect(src).toMatch(/N° \{client\.client_number\}/)
    const normaliser = (s) => /^n[°o]?\s*\d+$/.test(s.trim().toLowerCase()) ? s.trim().toLowerCase().replace(/^n[°o]?\s*/, '') : s.toLowerCase()
    expect(src).toContain("/^n[°o]?\\s*\\d+$/.test(search.trim().toLowerCase())")
    expect(['N° 213', 'n213', 'No 5', '213', 'Nord'].map(normaliser)).toEqual(['213', '213', '5', '213', 'nord'])
  })
})
