import { describe, it, expect } from 'vitest'
import { existsSync } from 'node:fs'
import { buildSignatureHTML } from '../api/_lib/mailer.js'

// Signature des emails : logo Qualiopi officiel et mention obligatoire des catégories certifiées
// (charte graphique Qualiopi, mars 2023), seulement pour un organisme certifié.
const sender = { name: 'Hicham Saidi', title: 'Responsable Département Formation', phone: '06 00 00 00 00', email: 'h@exemple.fr' }
const base = { name: 'Organisme', phone: '02 00 00 00 00', app_url: 'https://app.exemple.fr' }

describe('signature et logo Qualiopi', () => {
  it('affiche le logo et la mention pour un organisme certifié', () => {
    const html = buildSignatureHTML(sender, { ...base, qualiopi: true, qualiopi_categories: ['Actions de formation'] })
    expect(html).toContain('https://app.exemple.fr/branding/qualiopi-processus-certifie.png')
    expect(html).toContain('catégorie d’action suivante')
    expect(html).toContain('ACTIONS DE FORMATION')
    expect(html).not.toContain('Organisme de formation certifié Qualiopi')
  })

  it('accorde la mention au pluriel avec plusieurs catégories', () => {
    const html = buildSignatureHTML(sender, { ...base, qualiopi: true, qualiopi_categories: ['Actions de formation', 'Actions de formation par apprentissage'] })
    expect(html).toContain('catégories d’actions suivantes')
    expect(html).toContain('ACTIONS DE FORMATION PAR APPRENTISSAGE')
  })

  it("garde la ligne de texte sans adresse publique de l'application", () => {
    const html = buildSignatureHTML(sender, { ...base, app_url: '', qualiopi: true })
    expect(html).not.toContain('qualiopi-processus-certifie.png')
    expect(html).toContain('Organisme de formation certifié Qualiopi')
  })

  it("n'affiche rien de Qualiopi pour un organisme non certifié", () => {
    const html = buildSignatureHTML(sender, { ...base, qualiopi: false })
    expect(html).not.toMatch(/qualiopi/i)
  })

  it('le fichier du logo est servi par l’application', () => {
    expect(existsSync(new URL('../public/branding/qualiopi-processus-certifie.png', import.meta.url))).toBe(true)
  })
})

describe('nom de l’expéditeur', async () => {
  const { expediteur } = await import('../api/_lib/mailer.js')
  it('affiche « Prénom Nom | Organisme » pour la boîte d’une personne', () => {
    expect(expediteur({ name: 'Hicham Saidi', isOrg: false }, { name: 'GLD Sécurité' }, 'hsaidi@gldsecurite.fr'))
      .toBe('"Hicham Saidi | GLD Sécurité" <hsaidi@gldsecurite.fr>')
  })
  it('affiche l’organisme seul pour une boîte commune', () => {
    expect(expediteur({ name: 'GLD Sécurité', isOrg: true }, { name: 'GLD Sécurité' }, 'contact@gldsecurite.fr'))
      .toBe('"GLD Sécurité" <contact@gldsecurite.fr>')
  })
  it('retire les guillemets et chevrons qui casseraient l’en-tête', () => {
    expect(expediteur({ name: 'A "B" <C>', isOrg: false }, { name: 'Org' }, 'a@b.fr')).toBe('"A B C | Org" <a@b.fr>')
  })
})
