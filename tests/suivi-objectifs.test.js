import { describe, it, expect } from 'vitest'
import {
  CERTIFIE, objectivesOf, normaliserCorrespondance, aUneCorrespondance, texteVersCodes, codesVersTexte,
  etatCompetence, proposerObjectifs, aValider, methodeSansSequence,
} from '../src/modules/suivi/lib/objectifs'
import { indexEvaluations } from '../src/modules/suivi/lib/sfData'

const seq = (id, competences, group_status = null) => ({ id, competences, group_status })
const ev = (sid, tid, status) => ({ session_sequence_id: sid, trainee_id: tid, status })

describe('correspondance objectifs ↔ compétences', () => {
  it('découpe les objectifs comme l\'onglet Objectifs', () => {
    expect(objectivesOf({ objectives: 'A\n\n B \nC' })).toEqual(['A', 'B', 'C'])
    expect(objectivesOf(null)).toEqual([])
  })
  it('normalise : une case par objectif, majuscules, sans doublon, « certifie » gardé', () => {
    expect(normaliserCorrespondance([['c1', 'C1', ' '], ['Certifie']], 3)).toEqual([['C1'], [CERTIFIE], []])
    expect(normaliserCorrespondance(null, 2)).toEqual([[], []])
  })
  it('repère une correspondance non vide', () => {
    expect(aUneCorrespondance([[], ['C1']])).toBe(true)
    expect(aUneCorrespondance([[], ['  ']])).toBe(false)
    expect(aUneCorrespondance(null)).toBe(false)
  })
  it('texte de saisie ↔ codes', () => {
    expect(texteVersCodes('c1, C2 ;c3 certifie')).toEqual(['C1', 'C2', 'C3', CERTIFIE])
    expect(codesVersTexte(['C1', 'C2'])).toBe('C1, C2')
  })
})

describe('état d\'une compétence pour un stagiaire', () => {
  const seqs = [seq('s1', ['C5']), seq('s2', ['C5', 'C8']), seq('s3', ['C1'])]
  it('acquise si la dernière séquence notée est « Acquis »', () => {
    const idx = indexEvaluations([ev('s1', 't', 'en_cours'), ev('s2', 't', 'acquis')])
    expect(etatCompetence('C5', seqs, idx, 't').acquise).toBe(true)
  })
  it('un « À revoir » individuel n\'est pas levé par une note de groupe', () => {
    const s = [seq('s1', ['C5']), seq('s2', ['C5'], 'acquis')]
    const idx = indexEvaluations([ev('s1', 't', 'a_revoir')])
    expect(etatCompetence('C5', s, idx, 't')).toEqual({ acquise: false, raison: 'C5 à revoir sans reprise' })
  })
  it('un « À revoir » repris en « Acquis » individuel ensuite est levé', () => {
    const idx = indexEvaluations([ev('s1', 't', 'a_revoir'), ev('s2', 't', 'acquis')])
    expect(etatCompetence('C5', seqs, idx, 't').acquise).toBe(true)
  })
  it('la note du groupe compte quand il n\'y a pas de note individuelle', () => {
    const s = [seq('s1', ['C1'], 'acquis')]
    expect(etatCompetence('C1', s, indexEvaluations([]), 't').acquise).toBe(true)
  })
  it('non notée, ou sans séquence', () => {
    expect(etatCompetence('C1', seqs, indexEvaluations([]), 't')).toEqual({ acquise: false, raison: 'C1 non noté' })
    expect(etatCompetence('C9', seqs, indexEvaluations([]), 't')).toEqual({ acquise: false, raison: 'C9 : aucune séquence' })
  })
  it('dernière note « En cours » : pas acquise, avec le libellé', () => {
    const idx = indexEvaluations([ev('s1', 't', 'acquis'), ev('s2', 't', 'en_cours')])
    expect(etatCompetence('C5', seqs, idx, 't')).toEqual({ acquise: false, raison: 'C5 en cours' })
  })
})

describe('proposition de validation (IGPS-2H et SST-FI)', () => {
  it('IGPS-2H : 1 = C1, 2 = C2, 3 = C3', () => {
    const seqs = [seq('a', ['C1']), seq('b', ['C2']), seq('c', ['C3'])]
    const p = proposerObjectifs({
      objectives: ['Protéger', 'Réagir', 'Masser'],
      correspondance: [['C1'], ['C2'], ['C3']],
      sequences: seqs,
      evaluations: [ev('a', 't1', 'acquis'), ev('b', 't1', 'acquis'), ev('c', 't1', 'a_revoir')],
      traineeIds: ['t1'],
    })
    expect(p.get('t1').map((l) => l.acquis)).toEqual([true, true, false])
    expect(p.get('t1')[2].manque).toEqual(['C3 à revoir sans reprise'])
  })
  it('SST-FI : le troisième objectif suit la case « candidat certifié »', () => {
    const seqs = [seq('a', ['C1'], 'acquis'), seq('b', ['C6'], 'acquis')]
    const args = { objectives: ['Intervenir', 'Prévenir', 'Certificat'], correspondance: [['C1'], ['C6'], [CERTIFIE]], sequences: seqs, evaluations: [], traineeIds: ['t1', 't2'] }
    const p = proposerObjectifs({ ...args, certifies: new Set(['t1']) })
    expect(p.get('t1')[2].acquis).toBe(true)
    expect(p.get('t2')[2]).toMatchObject({ acquis: false, manque: ['pas encore certifié (fiche SST)'] })
  })
  it('objectif sans correspondance : rien de proposé (reste à la main)', () => {
    const p = proposerObjectifs({ objectives: ['A', 'B'], correspondance: [['C1']], sequences: [seq('a', ['C1'], 'acquis')], traineeIds: ['t'] })
    expect(p.get('t')[1]).toEqual({ index: 1, codes: [], acquis: null, manque: [] })
  })
  it('à écrire : seulement le proposé « acquis », pas déjà validé, et stagiaire autorisé ; jamais de décoche', () => {
    const p = new Map([
      ['t1', [{ index: 0, acquis: true }, { index: 1, acquis: false }, { index: 2, acquis: true }]],
      ['t2', [{ index: 0, acquis: true }]],
    ])
    const deja = [{ trainee_id: 't1', objective_index: 0, validated: true }, { trainee_id: 't1', objective_index: 1, validated: true }]
    expect(aValider(p, deja, new Set(['t1']))).toEqual([{ traineeId: 't1', index: 2 }])
  })
})

describe('méthode d\'évaluation annoncée sans séquence (écart n° 9)', () => {
  const grille = { evaluation_methods: 'Évaluation des acquis par le formateur pendant les mises en situation (grille d’observation).' }
  it('signale une grille annoncée sans séquence', () => {
    expect(methodeSansSequence({ ...grille, formative_enabled: false }, 0)).toMatch(/aucune séquence/)
  })
  it('signale un suivi désactivé alors que des séquences existent', () => {
    expect(methodeSansSequence({ ...grille, formative_enabled: false }, 3)).toMatch(/désactivé/)
  })
  it('rien à signaler quand le suivi porte l\'évaluation, ou quand rien d\'observé n\'est annoncé', () => {
    expect(methodeSansSequence({ ...grille, formative_enabled: true }, 3)).toBeNull()
    expect(methodeSansSequence({ evaluation_methods: 'Questionnaire de satisfaction en fin de formation.' }, 0)).toBeNull()
  })
  it('reconnaît les épreuves de conduite et les exercices pratiques', () => {
    expect(methodeSansSequence({ evaluation_methods: 'pratique (épreuve de conduite)' }, 0)).toMatch(/épreuve de conduite/)
    expect(methodeSansSequence({ evaluation_methods: 'exercices pratiques sur l\'outil' }, 0)).toMatch(/exercices pratiques/)
  })
})

describe('test de fin dans la fiche session', async () => {
  const { dernierTestParStagiaire, pourcentage } = await import('../src/modules/formation/components/TestFinSession.jsx')
  it('garde la dernière tentative notée de chaque stagiaire', () => {
    const m = dernierTestParStagiaire([
      { trainee_id: 'a', score: 6, max_score: 10, finished_at: '2026-11-26T10:00:00Z' },
      { trainee_id: 'a', score: 9, max_score: 10, finished_at: '2026-11-26T11:00:00Z' },
      { trainee_id: 'b', score: null, max_score: 10, finished_at: '2026-11-26T11:00:00Z' },
    ])
    expect(m.get('a').score).toBe(9)
    expect(m.has('b')).toBe(false)
    expect(pourcentage(m.get('a'))).toBe(90)
  })
})
