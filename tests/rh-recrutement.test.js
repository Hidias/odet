// Recrutement (0539) : contrôles de l'offre, de la proposition, du CV, rangement par étape, conservation
import { describe, it, expect } from 'vitest'
import {
  controlerOffre, controlerProposition, erreurFichierCv, parEtape, texteConservation, finConservation, nomCandidat, ETAPES,
  valeursProposition, conditionsProposition, kindProposition, messageCandidat, lienMail, contenuIcsEntretien,
} from '../src/modules/rh/lib/rhRecrutement'

describe('Contrôles d\'une offre', () => {
  const base = { title: 'Technicien de maintenance (H/F)', missions: 'Vérifier les extincteurs', salary: '[montant]' }
  it('offre correcte : ni erreur ni point d\'attention', () => {
    expect(controlerOffre(base)).toEqual({ erreurs: [], attention: [] })
  })
  it('limite d\'âge : erreur (L5331-2)', () => {
    expect(controlerOffre({ ...base, profile: 'Candidat de moins de 30 ans' }).erreurs.join()).toMatch(/L5331-2/)
    expect(controlerOffre({ ...base, profile: '25 ans maximum' }).erreurs.join()).toMatch(/L5331-2/)
    expect(controlerOffre({ ...base, profile: 'Âge maximum : 40' }).erreurs.join()).toMatch(/L5331-2/)
  })
  it('critère discriminatoire : erreur (L1132-1)', () => {
    expect(controlerOffre({ ...base, profile: 'Bonne présentation exigée' }).erreurs.join()).toMatch(/L1132-1/)
  })
  it('sans H/F ni rémunération : points d\'attention seulement', () => {
    const c = controlerOffre({ title: 'Technicien', missions: 'x' })
    expect(c.erreurs).toEqual([])
    expect(c.attention.join()).toMatch(/H\/F/)
    expect(c.attention.join()).toMatch(/Rémunération/)
  })
  it('anglicismes : rappel du français (L5331-4)', () => {
    expect(controlerOffre({ ...base, missions: 'Reporting au manager' }).attention.join()).toMatch(/L5331-4.*reporting|L5331-4.*manager/)
  })
  it('missions vides : erreur', () => {
    expect(controlerOffre({ title: 'Technicien (H/F)', missions: ' ' }).erreurs).toContain('Missions à décrire')
  })
})

describe('Contrôles d\'une proposition', () => {
  const p = { job_title: 'Technicien', start_on: '2027-01-04', salary: '[montant]', reply_by: '2026-12-20', contract_type: 'cdi' }
  it('complète : aucune erreur', () => expect(controlerProposition(p, '2026-12-04')).toEqual([]))
  it('délai de réponse obligatoire et à venir', () => {
    expect(controlerProposition({ ...p, reply_by: '' }, '2026-12-04')).toContain('Délai de réponse obligatoire')
    expect(controlerProposition({ ...p, reply_by: '2026-12-01' }, '2026-12-04')).toContain('Le délai de réponse est déjà passé')
  })
  it('CDD : fin obligatoire et après le début', () => {
    expect(controlerProposition({ ...p, contract_type: 'cdd' }, '2026-12-04')).toContain('Date de fin du CDD à indiquer')
    expect(controlerProposition({ ...p, contract_type: 'cdd', end_on: '2026-12-31' }, '2026-12-04')).toContain('La fin est avant le début')
  })
})

describe('CV, étapes, conservation', () => {
  it('fichier : type et taille', () => {
    expect(erreurFichierCv({ type: 'application/pdf', size: 1000 })).toBeNull()
    expect(erreurFichierCv({ type: 'application/zip', size: 1000 })).toMatch(/PDF/)
    expect(erreurFichierCv({ type: 'application/pdf', size: 4 * 1024 * 1024 })).toMatch(/3 Mo/)
    expect(erreurFichierCv(null)).toBeNull()
  })
  it('rangement par étape, plus récentes d\'abord, toutes les colonnes présentes', () => {
    const r = parEtape([{ id: 1, stage: 'recue', created_at: '2026-12-01' }, { id: 2, stage: 'recue', created_at: '2026-12-03' }, { id: 3, stage: 'entretien', created_at: '2026-12-02' }])
    expect(Object.keys(r)).toEqual(ETAPES.map((e) => e.id))
    expect(r.recue.map((a) => a.id)).toEqual([2, 1])
    expect(r.entretien).toHaveLength(1)
  })
  it('conservation : archive 5 ans après le poste pourvu, vivier 2 ans après le dernier contact', () => {
    expect(finConservation('2026-12-04T10:00:00Z')).toBe('04/12/2031')
    expect(texteConservation({ archived_at: '2026-12-10T10:00:00Z' }, { status: 'pourvue', closed_at: '2026-12-04T10:00:00Z' })).toMatch(/04\/12\/2031, 5 ans après le poste pourvu/)
    expect(texteConservation({ talent_pool: true, last_contact_at: '2026-12-04T10:00:00Z' })).toMatch(/04\/12\/2028/)
    expect(texteConservation({})).toMatch(/archivée 5 ans/)
  })
  it('nom lisible', () => expect(nomCandidat({ first_name: 'Léa', last_name: 'Martin' })).toBe('Léa MARTIN'))
})


describe('Proposition en PDF (0540)', () => {
  const societe = { legal_name: 'SOCIETE ESSAI', legal_form: 'SARL', siren: '000000000', address: '1 rue', postal_code: '29000', city: 'Quimper' }
  const candidature = { first_name: 'Léa', last_name: 'Martin' }
  const p = { form: 'promesse', contract_type: 'cdd', job_title: 'Technicien', start_on: '2027-01-04', end_on: '2027-06-30', weekly_hours: 35, salary: '[montant]', reply_by: '2026-12-20', candidate_address: '2 rue, 29000 Quimper' }
  it('valeurs : employeur, candidat, dates en toutes lettres, heures', () => {
    const v = valeursProposition({ societe, candidature, p })
    expect(v.candidat_nom).toBe('Léa MARTIN')
    expect(v.employeur_adresse).toBe('1 rue, 29000 Quimper')
    expect(v.date_debut).toBe('4 janvier 2027')
    expect(v.duree_travail).toBe('35 heures par semaine.')
    expect(v.contrat_type).toBe('CDD')
  })
  it('conditions : fin, essai et préavis seulement s\'ils sont remplis', () => {
    expect([...conditionsProposition(p)]).toEqual(['avec_fin'])
    expect([...conditionsProposition({ trial_period: '2 mois', notice_period: 'x' })].sort()).toEqual(['essai', 'preavis', 'sans_fin'])
  })
  it('modèle selon la forme', () => {
    expect(kindProposition('promesse')).toBe('promesse_embauche')
    expect(kindProposition('offre')).toBe('offre_embauche')
  })
})

describe('Messages préparés et agenda', () => {
  const a = { first_name: 'Léa', last_name: 'Martin', email: 'lea@invalid.test', talent_pool: true }
  it('réponse négative : vouvoiement, vivier rappelé', () => {
    const m = messageCandidat('refus', { candidature: a, offre: { title: 'Technicien (H/F)' }, societe: 'Société essai' })
    expect(m.objet).toBe('Votre candidature : Technicien (H/F)')
    expect(m.corps).toMatch(/^Bonjour Léa,/)
    expect(m.corps).toMatch(/deux ans au plus/)
    expect(m.corps).not.toMatch(/—/)
  })
  it('lien mailto encodé', () => {
    expect(lienMail('lea@invalid.test', { objet: 'A B', corps: 'x\ny' })).toBe('mailto:lea%40invalid.test?subject=A%20B&body=x%0Ay')
  })
  it('fichier agenda : horaires en UTC, une heure, texte échappé', () => {
    const c = contenuIcsEntretien({ id: 'e1', planned_at: '2026-12-08T09:00:00Z', place: 'Plomelin, atelier' }, { candidature: a, maintenant: new Date('2026-12-04T08:00:00Z') })
    expect(c).toMatch(/DTSTART:20261208T090000Z/)
    expect(c).toMatch(/DTEND:20261208T100000Z/)
    expect(c).toMatch(/LOCATION:Plomelin\\, atelier/)
    expect(contenuIcsEntretien({ id: 'e2' }, { candidature: a })).toBeNull()
  })
})

describe('Conservation des documents du personnel', async () => {
  const { finConservationDoc, CONSERVATION } = await import('../src/modules/rh/lib/rhDocuments')
  it('bulletin : 5 ans après la date du document (L3243-4)', () => {
    expect(finConservationDoc('bulletin', '2026-11-30')).toBe('2031-11-30')
    expect(CONSERVATION.bulletin.source).toMatch(/L3243-4/)
  })
  it('autres catégories : aucune durée inventée', () => {
    expect(finConservationDoc('contrat', '2026-11-30')).toBeNull()
    expect(finConservationDoc('sante', '2026-11-30')).toBeNull()
  })
})
