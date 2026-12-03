import jsPDF from 'jspdf'
import { phraseConditions } from '../../interventions/lib/contrat'
import { calcTotals } from '../lib/quoteTotals'
import { chargerRegimeTva, regimeTva, mentionsTvaDevis } from '../../../core/billing/regimeTva'
import { lienEspaceClient } from '../../../core/portail/lienEspace'
import { mentionFinancement } from '../lib/financementDevis'
import 'jspdf-autotable'
import { format } from 'date-fns'
import { buildORG, prepareOrgForPDF } from '../../../core/org/orgUtils'
import { renderCommercialDoc, itemRow, fmtEuro, fmtRate, issuerLines, recipientLines, bankRows } from './commercialLayout'
import { compacterAsync } from '../../../core/pdf/layout'
import { devisDeFormation } from '../lib/metierDevis'
import { mentionsDevis, chargerMentionsDevis, formulaireRetractation } from '../lib/mentionsDevis'
import { photosDuDevis } from '../lib/photosDevis'
import { supabase } from '../../../core/supabase'

// Devis et bon de commande partiel sur la mise en page commune des documents.
// Identité de l'organisme : uniquement depuis organization_settings (options.orgSettings).

function fmtDate(d) {
  if (!d) return ''
  return format(new Date(d), 'dd/MM/yyyy')
}

// Contact affiché sur le document : la personne connectée (options.contactPerson), sinon l'organisme
function contactFor(L, options) {
  const p = options && options.contactPerson
  if (p && p.name) return { name: p.name, phone: p.phone || L.phone, email: p.email || L.email }
  return { name: '', phone: L.phone, email: L.email }
}

async function orgFor(orgSettings) {
  const prepared = (await prepareOrgForPDF(orgSettings || {})) || orgSettings || {}
  return { ...prepared, ...buildORG(prepared) }
}

// Totaux : même calcul que l'écran du devis (quoteTotals) et que les factures ; lignes exonérées à 0 %
// HT seul (demande de Hubert du 16/11, réglage Paramètres › Devis) : devis à un professionnel sans total TTC. Jamais pour
// un particulier : un devis remis à un consommateur porte la somme à payer HT et TTC (DGCCRF, fiche « Devis obligatoire »)
export function devisHtSeul(textes, client) {
  // Client inconnu ou sans type : TTC par défaut (le HT seul n'est jamais déduit, il faut un professionnel identifié)
  return textes?.ht_seul_pros === 'oui' && !!client && !!client.client_type && client.client_type !== 'particulier'
}

function totalsFor(quote, items, regime, htSeul = false) {
  const rate = (quote.tva_rate === null || quote.tva_rate === undefined || quote.tva_rate === '') ? 20 : (parseFloat(quote.tva_rate) || 0)
  const tvaOn = quote.tva_applicable !== false && !regime.franchise
  const dp = parseFloat(quote.discount_percent) || 0
  const t = calcTotals(items, dp, rate, tvaOn)
  const rows = [{ label: 'Total HT', value: fmtEuro(t.subtotalHt), grand: htSeul && dp <= 0 }]
  if (dp > 0) {
    rows.push({ label: (quote.discount_label || 'Remise') + ' (' + fmtRate(dp) + ')', value: '-' + fmtEuro(t.discountAmount), remise: true })
    rows.push({ label: 'Total net HT', value: fmtEuro(t.totalHt), bold: true, grand: htSeul })
  }
  if (htSeul) {
    // Taux rappelé sans montant : la TVA s'ajoute à la facture
    const toutesExo = items.length > 0 && items.every((it) => it.vat_regime === 'exonere')
    rows.push({ label: 'TVA', value: !tvaOn ? 'non applicable' : toutesExo ? 'exonérée' : 'en sus (' + fmtRate(rate) + ')', muted: true })
    return rows
  }
  const toutesExonerees = items.length > 0 && items.every((it) => it.vat_regime === 'exonere')
  if (!tvaOn) rows.push({ label: 'TVA', value: 'non applicable', muted: true })
  else if (toutesExonerees) rows.push({ label: 'TVA', value: 'exonérée', muted: true })
  else rows.push({ label: 'TVA ' + fmtRate(rate), value: fmtEuro(t.totalTva) })
  rows.push({ label: 'Total TTC', value: fmtEuro(t.totalTtc), grand: true })
  return rows
}

// Avenant (0446) : devis signé de rattachement, avenants déjà acceptés avant celui-ci, écart de celui-ci
async function infoAvenant(quote, items) {
  if (!quote?.amendment_of) return null
  const rate = (quote.tva_rate === null || quote.tva_rate === undefined || quote.tva_rate === '') ? 20 : (parseFloat(quote.tva_rate) || 0)
  const ecart = calcTotals(items, parseFloat(quote.discount_percent) || 0, rate, quote.tva_applicable !== false).totalHt
  try {
    const [{ data: base }, { data: autres }] = await Promise.all([
      supabase.from('quotes').select('reference, total_ht, conditions_acceptees, updated_at').eq('id', quote.amendment_of).maybeSingle(),
      supabase.from('quotes').select('id, total_ht, status, amendment_number').eq('amendment_of', quote.amendment_of),
    ])
    const avenants = (autres || []).filter((a) => a.id !== quote.id && ['accepted', 'partial', 'invoiced'].includes(a.status)
      && (Number(a.amendment_number) || 0) < (Number(quote.amendment_number) || 0)).reduce((t, a) => t + (Number(a.total_ht) || 0), 0)
    return { reference: base?.reference || '', signe_le: base?.conditions_acceptees?.acceptees_le || null, montant_devis: Number(base?.total_ht) || 0, avenants, ecart }
  } catch {
    return { reference: '', signe_le: null, montant_devis: 0, avenants: 0, ecart }
  }
}

// Données lues une seule fois pour un devis (réglages, régime de TVA, mentions, avenant, lien de signature, photos) :
// les essais de mise en page (compacterAsync) ne refont que le dessin, jamais les lectures (relecture de #313)
async function prechargerDevis(quote, items, client, options, partial) {
  const enLigneDu = !partial && options.enLigne !== false && !quote.signature_base64 && !['accepted', 'partial', 'refused', 'expired'].includes(quote.status)
  const [L, regime, md, avenant, enLigne, photos] = await Promise.all([
    orgFor(options.orgSettings),
    regimeTva().charge ? regimeTva() : chargerRegimeTva(),
    options.mentionsDevis || chargerMentionsDevis(),
    options.avenant !== undefined ? options.avenant : infoAvenant(quote, items),
    enLigneDu ? lienEspaceClient(client?.id || quote.client_id) : null,
    options.photos || (typeof document !== 'undefined' ? photosDuDevis(items) : []),
  ])
  return { L, regime, md, avenant, enLigne, photos }
}

async function buildQuoteDoc(quote, items, client, contact, options, partial) {
  options = options || {}
  const P = options.precharge || await prechargerDevis(quote, items, client, options, partial)
  const L = P.L
  const regime = P.regime
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true })
  const cb = contactFor(L, options)

  const payment = [
    ['Validité', quote.validity_date ? "jusqu'au " + fmtDate(quote.validity_date) : null],
    ['Mode', quote.payment_method || 'virement bancaire'],
    ['Délai', quote.payment_terms || 'à 30 jours'],
    ...bankRows(L),
  ].filter(r => r[1])

  // Mentions du devis : pénalités au taux BCE + 10 points (L441-10) et indemnité de 40 € seulement envers un
  // professionnel ; pas de mention d'exigibilité de la TVA sur un devis (elle dépend des lignes : biens ou services,
  // et de l'option sur les débits ; la facture la porte, calculée par la base) ; l'exonération de TVA de la formation
  // (261-4-4° du CGI) seulement pour un devis de formation
  const particulier = client && client.client_type === 'particulier'
  // Acheteur public (décision de H, 21/10) : intérêts moratoires du code de la commande publique (réglages de facturation)
  const publicClient = client && client.client_type === 'public'
  const penalitesPublic = [regime.mentions.penalitesPublic, regime.mentions.indemnitePublic].filter(Boolean).join(' ')
  const formation = devisDeFormation(quote, items)
  // Mentions selon le métier et le client (0444) : devis à distance, matériel, acompte, délai, éco-participation,
  // assurances et déchets des travaux, rétractation et garanties légales d'un particulier ; textes des réglages
  const md = P.md
  const avenant = P.avenant
  const mm = mentionsDevis({ quote, items, client, textes: md.textes, pieces: md.pieces, avenant })
  const legal = [
    // Contrat de maintenance proposé (0460) : le client signe ces conditions avec le devis
    quote.contrat ? phraseConditions(quote.contrat) : null,
    particulier ? null : publicClient && penalitesPublic ? penalitesPublic : "En cas de retard de paiement, des pénalités sont exigibles au taux de la Banque centrale européenne majoré de 10 points, ainsi qu'une indemnité forfaitaire de 40 € pour frais de recouvrement (art. L441-10 du Code de commerce).",
    ...(partial ? [] : mm.legal),
    // Mentions de TVA des réglages de l'organisme (franchise, exonération de la formation, autoliquidation)
    ...mentionsTvaDevis(items, quote, regime, formation),
    mentionFinancement(quote),
    // Identité légale (forme, capital, RCS) : une seule fois, en pied de page (24/10)
  ].filter(Boolean)

  // Devis à signer : encadré « Signer en ligne » si le client a un accès à son espace (pas sur un bon de commande
  // partiel ni sur un devis déjà signé ou accepté)
  const enLigne = P.enLigne

  renderCommercialDoc(doc, L, {
    densite: options.densite || 1,
    report: options.report || 0,
    enLigne,
    formation,
    ref: partial ? quote.reference + '-P' : quote.reference,
    docLabel: partial ? 'Bon de commande' : avenant ? 'Avenant' : 'Devis',
    code: partial ? 'BDC' : avenant ? 'AVN' : 'DEV',
    title: partial ? 'Bon de commande partiel' : avenant ? `Avenant n° ${quote.amendment_number || ''}`.trim() : 'Devis',
    subtitle: partial ? 'Lignes acceptées du devis ' + quote.reference + ' du ' + fmtDate(quote.quote_date) + ', montants recalculés sur ces seules lignes'
      : avenant ? `Au devis ${avenant.reference}${quote.amendment_reason ? ' : ' + quote.amendment_reason : ''}. Écart chiffré : lignes en plus, ou en moins (quantité négative).` : null,
    issuerLabel: 'Émetteur',
    issuerLines: issuerLines(L, cb),
    recipientLabel: 'Client',
    recipientLines: recipientLines(client, contact, true),
    meta: [
      [avenant ? 'N° d\'avenant' : 'N° de devis', quote.reference],
      ['Date', fmtDate(quote.quote_date)],
      ['Valable jusqu\'au', quote.validity_date ? fmtDate(quote.validity_date) : null],
      ['N° client', client && client.client_number ? String(client.client_number) : null],
      ['Réf. client', quote.client_reference || null],
    ],
    object: quote.object || null,
    rows: items.map((it) => itemRow(Number(it.eco_ht) > 0
      ? { ...it, description_detail: [it.description_detail, `Dont éco-participation : ${fmtEuro(it.eco_ht)} HT l'unité`].filter(Boolean).join('\n') }
      : it, { signe: true, tvaOn: quote.tva_applicable !== false && !regime.franchise, taux: (quote.tva_rate === null || quote.tva_rate === undefined || quote.tva_rate === '') ? 20 : (parseFloat(quote.tva_rate) || 0) })),
    totals: totalsFor(quote, items, regime, devisHtSeul(P.md?.textes, client)),
    notes: quote.notes || null,
    signature: {
      label: 'Bon pour accord du client',
      // Près de la signature : acceptation des conditions générales jointes (0444), attestation du taux réduit
      hint: [...mm.signature, 'Nom, fonction, date, signature, cachet et mention « Lu et approuvé, bon pour accord »'].join(' '),
      image: quote.signature_base64 || null,
    },
    payment,
    legal,
    // Photos des lignes cochées « dans le PDF » (0445)
    photos: P.photos,
  })
  // Particulier, contrat conclu hors établissement ou à distance : formulaire type de rétractation joint (0444)
  if (!partial && particulier && quote.hors_etablissement) {
    doc.addPage()
    const M = 18
    doc.setFont(undefined, 'bold'); doc.setFontSize(13)
    doc.text('Formulaire de rétractation', M, 24)
    doc.setFont(undefined, 'normal'); doc.setFontSize(9)
    doc.text(`Devis ${quote.reference || ''} du ${fmtDate(quote.quote_date)}`, M, 31)
    let y = 42
    doc.setFontSize(10)
    formulaireRetractation(L).forEach((l) => {
      const lines = doc.splitTextToSize(l, 174)
      doc.text(lines, M, y)
      y += lines.length * 5 + (/:$/.test(l) ? 12 : 4)
    })
  }
  return doc
}

// ============================================================
// DEVIS
// ============================================================
export async function generateQuotePDF(quote, items, client, contact, options) {
  options = options || {}
  // Dernière page presque vide (mentions seules) : devis recomposé plus serré (compacterAsync, 06/11)
  const precharge = await prechargerDevis(quote, items || [], client, options, false)
  const doc = await compacterAsync((densite, report) => buildQuoteDoc(quote, items || [], client, contact || null, { ...options, precharge, densite, report }, false), { reportMax: Math.min(8, (items || []).length - 1) })
  if (!options.skipSave) doc.save(quote.reference + '.pdf')
  return doc
}

// ============================================================
// ACCEPTATION PARTIELLE - BON DE COMMANDE
// ============================================================
export async function generatePartialAcceptancePDF(quote, allItems, client, contact, options) {
  options = options || {}
  const acceptedItems = (allItems || []).filter(it => it.accepted === true)
  if (acceptedItems.length === 0) {
    throw new Error('Aucune ligne acceptée dans ce devis')
  }
  const precharge = await prechargerDevis(quote, acceptedItems, client, options, true)
  const doc = await compacterAsync((densite, report) => buildQuoteDoc(quote, acceptedItems, client, contact || null, { ...options, precharge, densite, report }, true), { reportMax: Math.min(8, acceptedItems.length - 1) })
  if (!options.skipSave) doc.save(quote.reference + '-PARTIEL.pdf')
  return doc
}
