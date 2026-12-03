// Modèles de séquences proposés dans le catalogue (suivi formatif).
// Ce ne sont que des valeurs de départ : l'organisme les copie dans sa formation puis les modifie librement.
// Rien ici n'est imposé à une formation, et aucun modèle n'est appliqué sans action de l'utilisateur.
//
// Le modèle SST suit le manuel du formateur SST de l'INRS (janvier 2024) : une évaluation formative à l'issue de
// chaque séquence ; après chaque accident simulé, l'apprenant propose une mesure de prévention (C8).
// Les épreuves certificatives ne sont pas des séquences du suivi formatif.
// Les modèles hors SST reprennent les grilles de compétences existantes (à relire avec l'organisme).
// IGPS (B127 a, 28/11) : protection, alerte, PLS, massage et défibrillateur repris de la grille IGPS-2H v2 (RTN
// « Premiers secours citoyen » de juillet 2026, fiches relues le 28/11) ; saignement, étouffement, malaise, plaies et
// brûlures, traumatismes formulés comme le modèle SST (sans chiffre), à relire sur les fiches RTN avant activation.
// `correspondances` : objectifs ↔ compétences proposés par code de formation (courses.objective_competences, 0529),
// remplis dans la fenêtre « Séquences » quand le modèle est appliqué à cette formation ; rien n'est enregistré sans
// « Enregistrer ».

export const MODALITIES = [
  { key: 'oral', label: 'Interrogation orale', short: 'O' },
  { key: 'qcm', label: 'QCM', short: 'Q' },
  { key: 'etude_cas', label: 'Étude de cas', short: 'EC' },
  { key: 'mise_situation', label: 'Mise en situation', short: 'MS' },
  { key: 'demonstration', label: 'Démonstration', short: 'D' },
  { key: 'autre', label: 'Autre', short: 'A' },
]

export const modalityLabel = (k) => MODALITIES.find((m) => m.key === k)?.label || k
export const modalityShort = (k) => MODALITIES.find((m) => m.key === k)?.short || '?'

const SST_ROLES = ['Sauveteur', 'Victime', 'Témoin', 'Observateur']
const sstSecourir = (title, indicators) => ({
  title, competences: ['C5', 'C8'], modality: 'mise_situation', roles: SST_ROLES,
  success_indicators: [...indicators, 'Propose une mesure de prévention et dit à qui la remonter'],
})

// Critères repris de la grille IGPS-2H v2 (28/11, RTN PSC juillet 2026)
const IGPS_PROTEGER = ['Repère les dangers et protège la victime, les témoins et soi-même']
const IGPS_ALERTER = ['Alerte le 15, le 18 ou le 112', 'Donne au minimum : numéro d\'appel, nature du problème, nombre de victimes, lieu précis', 'Répond aux questions, applique les consignes, raccroche quand on le lui dit']
const IGPS_PLS = ['Vérifie que la victime ne répond pas et ne réagit pas', 'Libère les voies aériennes et recherche la respiration (10 secondes au plus)', 'Malaise : met en PLS ; chute ou origine inconnue : laisse sur le dos, voies aériennes libres (PLS si les secours la demandent)', 'Surveille la respiration en permanence']
const IGPS_AC = ['Reconnaît l\'absence de respiration ou une respiration anormale et fait alerter', 'Débute le massage sans attendre : talon de la main au centre de la poitrine, 100 à 120 par minute', 'Met en œuvre le défibrillateur en suivant ses consignes', 'Poursuit jusqu\'au relais']
const IGPS_ROLES = ['Secouriste', 'Victime', 'Témoin', 'Observateur']
const igps = (title, competences, indicators) => ({ title, competences, modality: 'mise_situation', roles: IGPS_ROLES, success_indicators: indicators })

export const SEQUENCE_TEMPLATES = [
  {
    key: 'sst_fi',
    label: 'SST formation initiale',
    sequences: [
      { title: 'Le SST, cadre juridique et limites d\'intervention', competences: ['C1'], modality: 'oral', roles: [], success_indicators: ['Explique les limites de son intervention (temps, moyens, espace)'] },
      { title: 'La prévention, ses enjeux et le rôle du SST', competences: ['C6'], modality: 'oral', roles: [], success_indicators: ['Indique comment il peut contribuer à la prévention dans son entreprise'] },
      { title: 'Repérer des dangers, déterminer des risques, agir en prévention', competences: ['C7', 'C8'], modality: 'etude_cas', roles: [], success_indicators: ['Identifie danger, personne exposée et situation dangereuse', 'Détermine un risque et un dommage potentiel', 'Hiérarchise les actions de prévention'] },
      { title: 'Protéger', competences: ['C2'], modality: 'mise_situation', roles: SST_ROLES, success_indicators: ['Repère le danger persistant et les personnes exposées', 'Supprime, isole ou soustrait sans s\'exposer'] },
      { title: 'Examiner la victime', competences: ['C3'], modality: 'mise_situation', roles: SST_ROLES, success_indicators: ['Recherche les signes de détresse vitale', 'Respecte l\'ordre de l\'examen'] },
      { title: 'Faire alerter ou alerter', competences: ['C4'], modality: 'mise_situation', roles: SST_ROLES, success_indicators: ['Message d\'alerte complet', 'Favorise l\'arrivée des secours au plus près de la victime'] },
      sstSecourir('Secourir : la victime saigne abondamment', ['Arrête le saignement avec la technique adaptée']),
      sstSecourir('Secourir : la victime s\'étouffe', ['Reconnaît l\'obstruction et désobstrue']),
      sstSecourir('Secourir : la victime ne répond pas et ne respire pas', ['Fait alerter et demande le défibrillateur', 'Compressions efficaces, sans interruption longue']),
      sstSecourir('Secourir : la victime ne répond pas mais respire', ['Met en position latérale de sécurité et surveille']),
      sstSecourir('Secourir : la victime se plaint de malaise', ['Met au repos, questionne, alerte si besoin']),
      sstSecourir('Secourir : la victime se plaint de brûlures', ['Arrose la brûlure selon la conduite à tenir']),
      sstSecourir('Secourir : douleur empêchant des mouvements, plaie qui ne saigne pas', ['Ne mobilise pas, protège la plaie, surveille']),
    ],
  },
  {
    key: 'igps_4h',
    label: 'Initiation aux gestes de premiers secours (4 heures)',
    correspondances: { 'IGPS-4H': [['C1'], ['C2'], ['C3', 'C4', 'C5', 'C6']] },
    sequences: [
      igps('Protéger', ['C1'], IGPS_PROTEGER),
      igps('Alerter les secours', ['C2'], IGPS_ALERTER),
      igps('La victime saigne abondamment', ['C3'], ['Arrête le saignement avec la technique adaptée', 'Allonge la victime, fait alerter et surveille']),
      igps('La victime s\'étouffe', ['C4'], ['Reconnaît l\'obstruction et désobstrue avec la technique adaptée']),
      igps('La victime ne réagit pas et respire', ['C5'], IGPS_PLS),
      igps('La victime ne réagit pas et ne respire pas : massage et défibrillateur', ['C6'], IGPS_AC),
      igps('Cas concrets', ['C1', 'C2', 'C3', 'C4', 'C5', 'C6'], ['Enchaîne protection, alerte et geste adapté à la situation']),
    ],
  },
  {
    key: 'igps_7h',
    label: 'Gestes de premiers secours (7 heures)',
    correspondances: { 'IGPS-7H': [['C1'], ['C2'], ['C3', 'C4', 'C5', 'C6', 'C7', 'C8', 'C9']] },
    sequences: [
      igps('Protéger face à un danger', ['C1'], IGPS_PROTEGER),
      { title: 'Alerter les secours, alerte et protection des populations', competences: ['C2'], modality: 'mise_situation', roles: IGPS_ROLES, success_indicators: [...IGPS_ALERTER, 'Connaît le signal national d\'alerte et les consignes de mise à l\'abri'] },
      igps('Obstruction des voies aériennes : la victime s\'étouffe', ['C3'], ['Reconnaît l\'obstruction et désobstrue avec la technique adaptée']),
      igps('Hémorragie : la victime saigne abondamment', ['C4'], ['Arrête le saignement avec la technique adaptée', 'Allonge la victime, fait alerter et surveille']),
      igps('Perte de connaissance : la victime ne réagit pas et respire', ['C5'], IGPS_PLS),
      igps('Arrêt cardiaque : massage et défibrillateur', ['C6'], IGPS_AC),
      igps('La victime se plaint d\'un malaise', ['C7'], ['Met au repos, questionne, alerte si besoin']),
      igps('Plaies et brûlures', ['C8'], ['Protège la plaie selon sa gravité', 'Arrose la brûlure selon la conduite à tenir']),
      igps('Traumatismes : douleur empêchant certains mouvements', ['C9'], ['Ne mobilise pas, fait alerter, surveille']),
      igps('Cas concrets', ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8', 'C9'], ['Enchaîne protection, alerte et geste adapté à l\'état de la victime']),
    ],
  },
  {
    key: 'sst_mac',
    label: 'SST maintien et actualisation des compétences',
    correspondances: { 'SST-MAC': [['C2', 'C3', 'C4', 'C5'], ['C6', 'C7', 'C8'], ['certifie']] },
    sequences: [
      { title: 'Retour d\'expérience et rôle du SST', competences: ['C6'], modality: 'oral', roles: [], success_indicators: ['Partage une action menée en prévention ou en secours'] },
      { title: 'Prévention : de la situation dangereuse aux actions', competences: ['C7', 'C8'], modality: 'etude_cas', roles: [], success_indicators: ['Détermine des risques et propose une action de prévention hiérarchisée'] },
      { title: 'Protéger, examiner, faire alerter', competences: ['C2', 'C3', 'C4'], modality: 'mise_situation', roles: SST_ROLES, success_indicators: ['Protection adaptée', 'Examen dans l\'ordre', 'Alerte complète'] },
      sstSecourir('Secourir : urgences vitales', ['Conduite à tenir conforme pour la détresse présentée']),
      sstSecourir('Secourir : autres situations', ['Conduite à tenir conforme pour la situation présentée']),
      { title: 'Actualisation des gestes et des conduites à tenir', competences: ['C5'], modality: 'demonstration', roles: [], success_indicators: ['Réalise les gestes actualisés'] },
    ],
  },
  {
    key: 'gestes_postures',
    label: 'Gestes et postures',
    correspondances: { 'ERG-GP': [['GP-T1', 'GP-T2', 'GP-T3', 'GP-T4'], ['GP-P1', 'GP-P2', 'GP-P3', 'GP-P4', 'GP-P5', 'GP-P6'], ['GP-P1', 'GP-P2', 'GP-P3', 'GP-P4', 'GP-P5', 'GP-P6', 'GP-P7'], ['GP-A1', 'GP-A2', 'GP-A3', 'GP-A4']] },
    sequences: [
      { title: 'Risques liés à l\'activité physique, TMS', competences: ['GP-T1', 'GP-T3', 'GP-T4'], modality: 'qcm', roles: [], success_indicators: ['Identifie les principaux risques et facteurs aggravants'] },
      { title: 'Notions d\'anatomie du dos', competences: ['GP-T2'], modality: 'oral', roles: [], success_indicators: ['Explique le rôle des vertèbres, disques et muscles'] },
      { title: 'Principes de sécurité et d\'économie d\'effort', competences: ['GP-P1', 'GP-P2', 'GP-P3', 'GP-P4', 'GP-P5', 'GP-P6'], modality: 'mise_situation', roles: ['Opérateur', 'Observateur'], success_indicators: ['Évalue la charge', 'Garde le dos droit et la charge près du corps', 'Pivote sans torsion du tronc'] },
      { title: 'Aides techniques', competences: ['GP-P7'], modality: 'demonstration', roles: ['Opérateur', 'Observateur'], success_indicators: ['Choisit et utilise l\'aide technique adaptée'] },
      { title: 'Analyse et amélioration de son poste de travail', competences: ['GP-A1', 'GP-A2', 'GP-A3', 'GP-A4'], modality: 'etude_cas', roles: [], success_indicators: ['Propose au moins une amélioration de son poste'] },
    ],
  },
  {
    key: 'incendie_epi',
    label: 'Incendie, équipier de première intervention',
    correspondances: { 'INC-EPI': [['INC-T1', 'INC-T2'], ['INC-T4', 'INC-T5'], ['INC-T3', 'INC-P1', 'INC-P2', 'INC-P3', 'INC-P4', 'INC-P5'], ['INC-E1', 'INC-E2', 'INC-E3', 'INC-E4', 'INC-E5']] },
    sequences: [
      { title: 'Le feu : causes, classes de feux, moyens d\'extinction', competences: ['INC-T1', 'INC-T2', 'INC-T3'], modality: 'qcm', roles: [], success_indicators: ['Associe chaque classe de feu à l\'agent extincteur adapté'] },
      { title: 'Consignes et organisation de l\'évacuation', competences: ['INC-T4', 'INC-T5'], modality: 'oral', roles: [], success_indicators: ['Connaît les consignes et le rôle de chacun'] },
      { title: 'Manipulation des extincteurs sur feu réel', competences: ['INC-P1', 'INC-P2', 'INC-P3', 'INC-P4', 'INC-P5'], modality: 'mise_situation', roles: ['Équipier', 'Observateur'], success_indicators: ['Choisit l\'extincteur adapté', 'Distance et posture d\'attaque correctes', 'Éteint le feu en sécurité'] },
      { title: 'Exercice d\'évacuation', competences: ['INC-E1', 'INC-E2', 'INC-E3', 'INC-E4', 'INC-E5'], modality: 'mise_situation', roles: ['Guide-file', 'Serre-file', 'Occupant'], success_indicators: ['Alerte donnée', 'Zone vérifiée', 'Comptage au point de rassemblement'] },
    ],
  },
  {
    key: 'r489',
    label: 'Conduite de chariots (formation interne R489)',
    correspondances: { R489: [['R489-T1', 'R489-T3'], ['R489-T4', 'R489-C1'], ['R489-V1', 'R489-V2', 'R489-V3', 'R489-V4', 'R489-V5'], ['R489-C2', 'R489-C3', 'R489-C4', 'R489-C5', 'R489-C6', 'R489-C7', 'R489-C8'], ['R489-S1', 'R489-S2', 'R489-S3']] },
    sequences: [
      { title: 'Réglementation, risques et responsabilités', competences: ['R489-T1', 'R489-T2', 'R489-T5'], modality: 'qcm', roles: [], success_indicators: ['Connaît le rôle de l\'autorisation de conduite et les principaux risques'] },
      { title: 'Stabilité, plaque de charge, règles de circulation', competences: ['R489-T3', 'R489-T4'], modality: 'etude_cas', roles: [], success_indicators: ['Lit une plaque de charge', 'Applique les règles de circulation'] },
      { title: 'Vérifications de prise de poste', competences: ['R489-V1', 'R489-V2', 'R489-V3', 'R489-V4', 'R489-V5'], modality: 'demonstration', roles: ['Conducteur', 'Observateur'], success_indicators: ['Réalise toutes les vérifications', 'Signale une anomalie'] },
      { title: 'Circulation et prise de charge', competences: ['R489-C1', 'R489-C2', 'R489-C6'], modality: 'mise_situation', roles: ['Conducteur', 'Observateur'], success_indicators: ['Circule en sécurité', 'Prend et dépose la charge sans heurt'] },
      { title: 'Gerbage, stockage, chargement de véhicule', competences: ['R489-C3', 'R489-C4', 'R489-C5', 'R489-C7', 'R489-C8'], modality: 'mise_situation', roles: ['Conducteur', 'Observateur'], success_indicators: ['Gerbe et stocke en sécurité', 'Immobilise le chariot en fin de poste'] },
      { title: 'Situations particulières et conduite à tenir', competences: ['R489-S1', 'R489-S2', 'R489-S3'], modality: 'oral', roles: [], success_indicators: ['Adapte sa conduite et rend compte des anomalies'] },
    ],
  },
  {
    key: 'r485',
    label: 'Conduite de gerbeurs accompagnants (formation interne R485)',
    correspondances: { R485: [['R485-T1', 'R485-T2', 'R485-T3', 'R485-T4'], ['R485-C1'], ['R485-V1', 'R485-V2', 'R485-V3'], ['R485-C2', 'R485-C3', 'R485-C4', 'R485-C5', 'R485-C6', 'R485-C7'], ['R485-S1', 'R485-S2', 'R485-S3']] },
    sequences: [
      { title: 'Réglementation, risques et stabilité', competences: ['R485-T1', 'R485-T2', 'R485-T3', 'R485-T4'], modality: 'qcm', roles: [], success_indicators: ['Connaît les risques propres au gerbeur accompagnant'] },
      { title: 'Vérifications et commandes', competences: ['R485-V1', 'R485-V2', 'R485-V3'], modality: 'demonstration', roles: ['Conducteur', 'Observateur'], success_indicators: ['Réalise les vérifications journalières'] },
      { title: 'Conduite, gerbage et stockage', competences: ['R485-C1', 'R485-C2', 'R485-C3', 'R485-C4', 'R485-C5', 'R485-C6', 'R485-C7'], modality: 'mise_situation', roles: ['Conducteur', 'Observateur'], success_indicators: ['Position au timon correcte', 'Gerbe et stocke en sécurité'] },
      { title: 'Sécurité et coactivité', competences: ['R485-S1', 'R485-S2', 'R485-S3'], modality: 'oral', roles: [], success_indicators: ['Protège ses pieds et respecte les piétons'] },
    ],
  },
  {
    key: 'habilitation_electrique',
    label: 'Habilitation électrique',
    correspondances: { B0H0V: [['HE-1'], ['HE-3'], ['HE-2', 'HE-4'], ['HE-5']] },
    sequences: [
      { title: 'Dangers de l\'électricité et effets sur le corps humain', competences: ['HE-1'], modality: 'qcm', roles: [], success_indicators: ['Cite les effets du courant et les facteurs de gravité'] },
      { title: 'Zones d\'environnement, symboles et limites de l\'habilitation', competences: ['HE-2'], modality: 'qcm', roles: [], success_indicators: ['Identifie les zones et les limites de son habilitation'] },
      { title: 'Équipements de protection et analyse du risque', competences: ['HE-3'], modality: 'etude_cas', roles: [], success_indicators: ['Choisit les protections adaptées à l\'opération'] },
      { title: 'Mise en situation sur les opérations visées', competences: ['HE-4'], modality: 'mise_situation', roles: ['Opérateur', 'Observateur'], success_indicators: ['Réalise l\'opération dans le respect des consignes'] },
      { title: 'Conduite à tenir en cas d\'accident ou d\'incendie d\'origine électrique', competences: ['HE-5'], modality: 'oral', roles: [], success_indicators: ['Décrit la conduite à tenir sans s\'exposer'] },
    ],
  },
  {
    key: 'habilitation_bs_be',
    label: 'Habilitation électrique BS et BE Manœuvre',
    correspondances: { BSBEM: [['HE-1', 'HE-2', 'HE-3', 'HE-4'], ['HE-6'], ['HE-5']] },
    sequences: [
      { title: 'Dangers de l\'électricité et effets sur le corps humain', competences: ['HE-1'], modality: 'qcm', roles: [], success_indicators: ['Cite les effets du courant et les facteurs de gravité'] },
      { title: 'Zones d\'environnement, symboles et limites de l\'habilitation', competences: ['HE-2'], modality: 'qcm', roles: [], success_indicators: ['Identifie les zones et les limites de son habilitation'] },
      { title: 'Équipements de protection et analyse du risque', competences: ['HE-3'], modality: 'etude_cas', roles: [], success_indicators: ['Choisit les protections adaptées à l\'opération'] },
      { title: 'Mise en situation : intervention élémentaire (BS)', competences: ['HE-4'], modality: 'mise_situation', roles: ['Opérateur', 'Observateur'], success_indicators: ['Réalise l\'intervention dans le respect des consignes et de la limite de son habilitation'] },
      { title: 'Mise en situation : manœuvre d\'exploitation (BE Manœuvre)', competences: ['HE-6'], modality: 'mise_situation', roles: ['Opérateur', 'Observateur'], success_indicators: ['Réalise la manœuvre demandée dans le respect des consignes'] },
      { title: 'Conduite à tenir en cas d\'accident ou d\'incendie d\'origine électrique', competences: ['HE-5'], modality: 'oral', roles: [], success_indicators: ['Décrit la conduite à tenir sans s\'exposer'] },
    ],
  },
  {
    key: 'incendie_extincteurs',
    label: 'Manipulation d\'extincteurs',
    correspondances: { 'INC-EXT': [['EXT-1'], ['EXT-3'], ['EXT-2', 'EXT-4']] },
    sequences: [
      { title: 'Le feu : combustion, triangle du feu, propagation, classes de feux', competences: ['EXT-1'], modality: 'qcm', roles: [], success_indicators: ['Explique le triangle du feu', 'Nomme les classes de feux'] },
      { title: 'Prévention, consignes, dispositifs de sécurité, alarme et alerte', competences: ['EXT-2'], modality: 'oral', roles: [], success_indicators: ['Situe les dispositifs de sécurité de l\'entreprise', 'Sait donner l\'alarme et l\'alerte'] },
      { title: 'Types d\'extincteurs et choix selon le feu', competences: ['EXT-3'], modality: 'qcm', roles: [], success_indicators: ['Associe chaque classe de feu à l\'extincteur adapté'] },
      { title: 'Extinction d\'un départ de feu, seul ou à deux', competences: ['EXT-2', 'EXT-4'], modality: 'mise_situation', roles: ['Opérateur', 'Observateur'], success_indicators: ['Donne l\'alarme', 'Choisit l\'extincteur adapté', 'Distance et posture d\'attaque correctes', 'Éteint le feu en sécurité'] },
    ],
  },
  {
    key: 'duerp',
    label: 'Démarche de prévention et DUERP',
    correspondances: { DUERP: [['D2', 'D3'], ['D1', 'D4'], ['D5']] },
    sequences: [
      { title: 'Obligations de l\'employeur, principes généraux de prévention, document unique', competences: ['D1'], modality: 'qcm', roles: [], success_indicators: ['Cite le contenu, la mise à jour, la conservation et l\'accès du document unique'] },
      { title: 'Unités de travail, dangers et situations d\'exposition', competences: ['D2'], modality: 'etude_cas', roles: [], success_indicators: ['Découpe l\'entreprise en unités de travail', 'Repère les dangers et les situations d\'exposition'] },
      { title: 'Cotation des risques : fréquence, gravité, maîtrise', competences: ['D3'], modality: 'etude_cas', roles: [], success_indicators: ['Cote un risque et justifie sa cotation'] },
      { title: 'Plan d\'action : priorités, responsables, échéances', competences: ['D4'], modality: 'etude_cas', roles: [], success_indicators: ['Choisit et priorise des actions de prévention', 'Désigne un responsable et une échéance'] },
      { title: 'Suivi et mise à jour du document', competences: ['D5'], modality: 'oral', roles: [], success_indicators: ['Explique comment suivre les actions et quand mettre à jour le document'] },
      { title: 'Atelier sur une unité de travail de l\'entreprise', competences: ['D2', 'D3', 'D4'], modality: 'mise_situation', roles: [], success_indicators: ['Évalue les risques d\'une unité réelle et propose son plan d\'action'] },
    ],
  },
  {
    key: 'outil_gestion',
    label: 'Formation à un outil de gestion des formations',
    correspondances: { FOR: [['F1'], ['F2'], ['F3']] },
    sequences: [
      { title: 'Environnement de l\'outil : fichiers, base de données, accès', competences: ['F1'], modality: 'demonstration', roles: [], success_indicators: ['Se repère dans l\'outil et ses données'] },
      { title: 'Utilisation au quotidien', competences: ['F2'], modality: 'mise_situation', roles: [], success_indicators: ['Réalise seul les opérations courantes'] },
      { title: 'Étude de cas fil rouge', competences: ['F2'], modality: 'etude_cas', roles: [], success_indicators: ['Mène le cas de bout en bout sans erreur bloquante'] },
      { title: 'Ateliers pratiques et mise en production', competences: ['F3'], modality: 'mise_situation', roles: [], success_indicators: ['Produit un livrable réel avec l\'outil dans sa structure'] },
      { title: 'Plan d\'action à 30 jours', competences: ['F3'], modality: 'autre', roles: [], success_indicators: ['Présente un plan d\'action à 30 jours validé avec le formateur'] },
    ],
  },
]

/** Correspondance objectifs ↔ compétences proposée par un modèle pour une formation (code), si elle colle */
export function correspondanceDuModele(template, course, nbObjectifs) {
  const c = template?.correspondances?.[course?.code]
  return Array.isArray(c) && c.length === nbObjectifs ? c : null
}

export const templateByKey = (key) => SEQUENCE_TEMPLATES.find((t) => t.key === key) || null
