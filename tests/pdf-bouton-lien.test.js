// Bouton cliquable à la place de l'adresse en clair (02/12, demande de H) : convocation et encadré « Signer en ligne »
import { it, expect, vi } from 'vitest'
import { writeFileSync } from 'node:fs'
globalThis.fetch = vi.fn(async () => { throw new Error('hors ligne') })
import { jsPDF } from 'jspdf'
import { PDFDocument, PDFName } from 'pdf-lib'
import { generatePDF, setOrganization } from '../src/modules/formation/pdf/pdfGenerator'
import { dessinerEncadreEnLigne, hauteurEncadreEnLigne } from '../src/core/portail/lienEspace'

const JETON = 'd2151936ec4b040fdf63cf7d98597c8660e744dfb8fe4a540224f134e183706a'

async function liensDe(bytes) {
  const pdf = await PDFDocument.load(bytes)
  const liens = []
  for (const page of pdf.getPages()) {
    const annots = page.node.Annots()
    if (!annots) continue
    for (let i = 0; i < annots.size(); i++) {
      const a = pdf.context.lookup(annots.get(i))
      const action = a.lookup(PDFName.of('A'))
      const uri = action?.lookup(PDFName.of('URI'))
      if (uri) liens.push(uri.decodeText ? uri.decodeText() : String(uri.value || uri))
    }
  }
  return { liens, texte: Buffer.from(bytes).toString('latin1') }
}

it('convocation : un seul lien, entier, porté par le bouton, et toujours une page', async () => {
  setOrganization({ name: 'Organisme essai', address: '1 rue des Essais', postal_code: '29000', city: 'Quimper' })
  const session = {
    reference: 'SES-ESSAI', start_date: '2026-12-07', end_date: '2026-12-07', start_time: '09:00:00', end_time: '17:00:00', attendance_token: JETON,
    location_name: 'Salle', location_city: 'Quimper', clients: { name: 'Entreprise essai' },
    courses: { title: 'Sauveteur secouriste du travail', duration_hours: 7, objectives: 'Objectif' },
  }
  const out = await generatePDF('convocation', session, { trainee: { first_name: 'Léa', last_name: 'Martin' }, trainer: { first_name: 'A', last_name: 'B' } })
  const bytes = Buffer.from(out.base64, 'base64')
  if (process.env.SORTIE_PDF) writeFileSync(`${process.env.SORTIE_PDF}/convocation.pdf`, bytes)
  const { liens } = await liensDe(bytes)
  const portail = liens.filter(l => l.includes('/#/portail/'))
  expect(portail).toHaveLength(1)
  expect(portail[0].endsWith(JETON)).toBe(true)
  expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1)
}, 30000)

it('encadré « Signer en ligne » : bouton à la place de l\'adresse, hauteur cohérente', async () => {
  const doc = new jsPDF()
  const theme = { accent: [200, 30, 40], text: [20, 20, 20], muted: [120, 120, 120], surface: [245, 245, 245], line: [220, 220, 220] }
  const qr = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
  const lien = { url: `https://espace.example.fr/#/entreprise/${JETON}`, code: '123456', codeApart: false, qr }
  const h = dessinerEncadreEnLigne(doc, theme, 15, 20, 180, lien)
  expect(h).toBe(hauteurEncadreEnLigne(doc, 180, lien))
  dessinerEncadreEnLigne(doc, theme, 15, 80, 110, lien, true)
  const bytes = Buffer.from(doc.output('arraybuffer'))
  if (process.env.SORTIE_PDF) writeFileSync(`${process.env.SORTIE_PDF}/encadre.pdf`, bytes)
  const { liens } = await liensDe(bytes)
  expect(liens).toEqual([lien.url, lien.url])
})
