import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

describe('Signature du dirigeant gardée en base (0538)', () => {
  it('Paramètres enregistre l’image en base et vide l’ancienne adresse publique', () => {
    const src = readFileSync('src/core/settings/Settings.jsx', 'utf8')
    expect(src).toMatch(/onFile\('dirigeant_signature_base64', 'base64', \[\], \['dirigeant_signature_url'\]\)/)
    expect(src).not.toMatch(/onFile\('dirigeant_signature_url', 'storage'\)/)
    expect(src).toMatch(/'dirigeant_signature_url', 'dirigeant_signature_base64', /)
  })
  it('les espaces reçoivent la signature par leurs fonctions', () => {
    const m = readFileSync('supabase/migrations/0538_signature_dirigeant_privee.sql', 'utf8')
    for (const f of ['app.org_documents(uuid)', 'public.ent_org()', 'public.client_portal_org(text,text)']) expect(m).toContain(`'${f}'`)
  })
})
