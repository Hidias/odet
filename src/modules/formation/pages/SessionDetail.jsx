import { utilisateurConnecte } from '../../../core/session/utilisateur'
import { Tabs } from '../../../ui/Tabs'
import { retirerAvecAnnulation } from '../../../ui/retirerAvecAnnulation'
import { PageHeader } from '../../../ui/PageHeader'
import { fichierDeLInstance } from '../../../core/fichiersInstance'
import { StatusBadge } from '../../../ui/StatusBadge'
import { orgName } from '../../../core/org/currentOrg'
import { Fragment, useEffect, useRef, useState } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { useDataStore, useAuthStore } from '../../../core/store'
import { downloadDocument, downloadAllDocuments, generatePDF, generateAllPDF, setOrganization } from '../pdf/pdfGenerator'
import { documentAvecPreuve } from '../../../core/signature/preuve'
import { loadPdfOrg } from '../../../core/pdf/pdfOrg'
import { missingOrgFields } from '../../../core/org/orgUtils'
import { computePresenceHours, formatHours, jourDeFormation } from '../lib/presence'
import { sansFinanceurPrevu } from '../lib/financement'
import { 
  ArrowLeft, Calendar, MapPin, Users, Clock, FileText, QrCode, UserPlus, UserMinus,
  Download, CheckCircle, AlertCircle, Copy, ExternalLink, X, Edit, Trash2, Save,
  FileSignature, Send, Upload, Eye, Star, ThumbsUp, ClipboardCheck, UserCheck, HelpCircle, Home, Target,
  Sun, Moon, Plus, ChevronDown, Search, LogOut, MessageSquare, CheckCircle2, FileCheck, Mail, Archive, Receipt,
  Briefcase, Check, User, PenLine, UserX, Smartphone, Loader2
} from 'lucide-react'
import { format, eachDayOfInterval, parseISO, differenceInDays } from 'date-fns'
import { fr } from 'date-fns/locale'
import toast from 'react-hot-toast'
import QRCode from 'qrcode'
import { supabase } from '../../../core/supabase'
import { apiFetch } from '../../../core/api'
import { enregistrer, estAucuneLigne } from '../../../core/enregistrer'
import { buildStorageFileName, ouvrirFichier, readableUrl } from '../../../core/storageUtils'
import SessionDocumentAccess from '../components/SessionDocumentAccess'
import SSTCertificationTab from '../../prevention/components/SSTCertificationTab'
import { estFormationSST } from '../lib/sst'
import { homonymes } from '../lib/homonymes'
import AvisFormationTab from '../components/AvisFormationTab'
import RegularisationEmargements from '../components/RegularisationEmargements'
import SignatureEnLigne from '../components/SignatureEnLigne'
import { avecHeuresRealisees, signaturesFormateur } from '../lib/emargementControle'
import { figerDocuments, formationAVenir } from '../lib/documentsEmis'
import { avecObjectifs, blocageFinFormation, nonEvalues } from '../lib/finFormation'
import BpfCategories from '../components/BpfCategories'
import SuiviFormatifTab from '../../suivi/components/SuiviFormatifTab'
import FormativeSummary, { useFormativeSummary } from '../../suivi/components/FormativeSummary'
import ReprendreSuiviFormatif, { peutReprendre } from '../../suivi/components/ReprendreSuiviFormatif'
import TestFinSession from '../components/TestFinSession'
import DateTimePickerModal from '../../../ui/DateTimePickerModal'
import SessionChecklist from '../components/SessionChecklist'
import SessionNeedsAnalysis from '../components/SessionNeedsAnalysis'
import SessionEmailModal from '../components/SessionEmailModal'
import ChoixGroupeEnvoi from '../components/ChoixGroupeEnvoi'
import CircuitSession from '../components/CircuitSession'
import DemandesNirSession from '../components/DemandesNirSession'
import DepotsClient from '../../../core/signature/DepotsClient'
import StageEmailModal from '../components/StageEmailModal'
import { SignatureAuditBadge } from '../../../ui/signature/SignaturePad'
import { getNeedsAnalysisPDFBytes } from '../pdf/needsAnalysisPDF'
import { generateSatisfactionDOPDF } from '../pdf/satisfactionDOPDF'
import SearchSelect, { clientOptions } from '../../../ui/SearchSelect'
import PickerMenu from '../../../ui/PickerMenu'
import { useDroit, useDroits } from '../../../core/rights/useDroit'
import { BarreReponse, BoutonReponse, EtatReponse, evaluationRecue, reponsesDe } from '../components/ReponseEvaluation'

import { confirmer, demander } from '../../../ui/Confirm'
import { alerteConventionSignee } from '../lib/conventionSignee'
import { bilanSession, blocageSuppressionSession, alerteSuppressionSession, erreurSuppressionSession, alerteAnnulationSession } from '../lib/alertesAction'
import ChoixSiteSession from '../components/ChoixSiteSession'
import SessionGroupes from '../components/SessionGroupes'
import PiloteSession from '../../pilote/PiloteSession'
import BilanAttentes from '../components/BilanAttentes'
import RessentiSession from '../components/RessentiSession'
import { SuiviModules } from '../components/ModulesEnLigne'
import AvisEntrepriseSession from '../components/AvisEntrepriseSession'
import SeuilMaintien from '../components/SeuilMaintien'
import EffectifPrerequis from '../components/EffectifPrerequis'
import CodesPortail from '../components/CodesPortail'
import QuizFlashSession from '../components/QuizFlashSession'
import { sommaireDossier } from '../lib/sommaireDossier'
import { BadgeTest, BandeauTest } from '../../../core/demo/BadgeTest'
import { etatConvention, CONVENTION } from '../lib/etatConvention'
import { envoiParGroupe, sessionDuGroupe, groupesActifs, inscritsDuGroupe, refusPublicationGroupe, signataireDuGroupe, groupeDuStagiaire, SELECT_GROUPE } from '../lib/conventionGroupe'
import { confirmationDecocherConventionEnvoyee } from '../../../core/portail/alertesPublication'
import { pluriel } from '../../../core/genre'
import ChoixFormateurs from '../components/ChoixFormateurs'
import ClotureSession from '../components/ClotureSession'
import { formateursAEnvoyer } from '../../../core/session/formateursSession'
import { money } from '../../../core/utils'
import { Q } from '../lib/indicateursDocuments'
const statusLabels = {
  draft: { label: 'Brouillon', class: 'badge-gray' },
  planned: { label: 'Planifiée', class: 'badge-blue' },
  confirmed: { label: 'Confirmée', class: 'badge-brand' },
  in_progress: { label: 'En cours', class: 'badge-yellow' },
  to_close: { label: 'À clôturer', class: 'badge-warning' },
  to_invoice: { label: 'À facturer', class: 'badge-info' },
  completed: { label: 'Terminée', class: 'badge-green' },
  cancelled: { label: 'Annulée', class: 'badge-red' },
}

const docTypes = [
  { id: 'convention', name: 'Convention', icon: FileSignature, forAll: true, qualiopi: Number(Q.convention) },
  { id: 'programme', name: 'Programme', icon: FileText, forAll: true, qualiopi: Number(Q.programme) },
  { id: 'convocation', name: 'Convocation', icon: Send, forEach: true },
  { id: 'ficheRenseignements', name: 'Fiche renseignements', icon: FileText, forEach: true, qualiopi: Number(Q.ficheRenseignements) },
  { id: 'emargement', name: 'Émargement', icon: FileText, forAll: true, qualiopi: Number(Q.emargement) },
  { id: 'attestation', name: 'Attestation', icon: FileText, forEach: true },
  { id: 'certificat', name: 'Certificat', icon: CheckCircle, forEach: true, qualiopi: 11 },
  { id: 'fin_formation', name: 'Fin de formation', icon: CheckCircle, forEach: true, qualiopi: 11 },
  { id: 'evaluation', name: 'Éval. à chaud', icon: ClipboardCheck, forEach: true, qualiopi: 30 },
  { id: 'evaluationFroid', name: 'Éval. à froid', icon: ClipboardCheck, forEach: true, qualiopi: 30 },
  { id: 'positionnement', name: 'Test positionnement', icon: FileText, forEach: true, qualiopi: 8 },
]

const uploadCategories = [
  { id: 'emargement', label: 'Émargement signé' },
  { id: 'evaluation', label: 'Évaluations remplies' },
  { id: 'certification_sst', label: 'Certification SST' },
  { id: 'needs_analysis', label: 'Analyse du besoin' },
  { id: 'autre', label: 'Autre document' },
]

// Helper module : charge la signature d'un formateur depuis Storage et renvoie un data URL base64
// Utilisé pour injecter la signature formateur dans le PDF d'émargement
async function fetchTrainerSignatureBase64(trainerId) {
  if (!trainerId) return null
  try {
    const { data: trainer } = await supabase
      .from('trainers')
      .select('signature_url')
      .eq('id', trainerId)
      .maybeSingle()
    if (!trainer?.signature_url) return null
    // Bucket privé : lien signé de courte durée
    const signed = await readableUrl(trainer.signature_url)
    if (!signed) return null
    const resp = await fetch(signed)
    if (!resp.ok) return null
    const blob = await resp.blob()
    return await new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onloadend = () => resolve(reader.result)
      reader.onerror = reject
      reader.readAsDataURL(blob)
    })
  } catch (e) {
    console.warn('Erreur chargement signature formateur:', e)
    return null
  }
}


// Dernière signature en ligne valide de la convention par le client (0402), ou null
async function signatureEnLigneConvention(sessionId) {
  const { data } = await supabase.from('document_signatures').select('*').eq('session_id', sessionId).eq('document_type', 'convention')
    .eq('signer_type', 'client').eq('status', 'valid').order('signed_at', { ascending: false }).limit(1)
  return data?.[0] || null
}

export default function SessionDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { 
    sessions, fetchSessions, updateSession, deleteSession, getSession,
    trainees, fetchTrainees, addTraineeToSession, removeTraineeFromSession,
    trainers, fetchTrainers, clients, fetchClients,
    attendances, fetchAttendances,
    fetchAttendance, upsertAttendance,
    fetchTraineeEvaluations, upsertTraineeEvaluation,
    fetchTrainerEvaluation,
    fetchColdEvaluations, enregistrerEvaluation, supprimerEvaluation, suiviEvaluationFroid,
    fetchSessionDocuments, uploadSessionDocument, deleteSessionDocument, getSessionDocumentUrl,
    fetchCourseQuestions,
    organization, fetchOrganization,
    fetchTraineeObjectives, initializeTraineeObjectives, toggleTraineeObjective, updateTraineeResult, forceTraineeResult,
    updateRemediationProposal, updatePresenceComplete,
  } = useDataStore()
  
  const { user } = useAuthStore()
  const suiviFormatifOn = (useAuthStore((st) => st.modules) || []).includes('suivi_formatif')
  const formativeSummary = useFormativeSummary(id)
  // Gardes des boutons d'écriture (branche ecrans/gardes)
  const d = useDroits({
    modifier: ['formation.sessions.modifier', 'formation.sessions.modifier_siennes'],
    // Changer les formateurs d'une session : écriture dans session_trainers, réservée à ce droit (C6)
    formateurs: 'formation.sessions.modifier',
    supprimer: 'formation.sessions.supprimer',
    preparer: ['formation.sessions.preparer', 'formation.sessions.modifier_siennes'],
    suivi: ['formation.suivi.gerer', 'formation.sessions.modifier_siennes'],
    inscrire: 'formation.inscriptions.gerer',
    creerStagiaire: 'formation.stagiaires.creer',
    envoyer: 'formation.convocations.envoyer',
    couts: 'formation.couts.gerer',
    factures: 'facturation.factures.modifier',
  })
  
  const [session, setSession] = useState(null)
  // Conventions des groupes d'une session inter (angle mort A2) : l'en-tête suit l'état groupe par groupe
  // null : pas encore lus (ou illisibles) ; la carte d'une inter n'annonce alors pas « Ajoutez d'abord les groupes »
  const [groupesConvention, setGroupesConvention] = useState(null)
  // Relu après un envoi par groupe (état « envoyé » du groupe)
  const [rechargeGroupes, setRechargeGroupes] = useState(0)
  // Autre session : groupes inconnus jusqu'à la lecture ; une relecture après un envoi garde la liste affichée
  useEffect(() => { setGroupesConvention(null) }, [session?.id])
  useEffect(() => {
    if (!session?.id || session.session_type !== 'inter') { setGroupesConvention([]); return }
    let actif = true
    supabase.from('session_groups').select(SELECT_GROUPE).eq('session_id', session.id).order('created_at')
      .then(({ data, error }) => { if (actif && !error) setGroupesConvention(data || []) })
    return () => { actif = false }
  }, [session?.id, session?.session_type, rechargeGroupes])
  // Envoi d'une session inter suivie par groupes : { type, groupes, session } relus en base à l'ouverture, puis
  // { groupe, session vue du groupe } une fois le groupe choisi
  const [choixGroupeEnvoi, setChoixGroupeEnvoi] = useState(null)
  const [groupeEnvoi, setGroupeEnvoi] = useState(null)

  // Groupes et rattachements relus en base (jamais une liste en mémoire, qui peut dater d'avant un déplacement de
  // stagiaire) ; null si la lecture échoue : rien n'est préparé
  const lireGroupesEtRattachements = async () => {
    const [{ data: gs, error: eG }, { data: rs, error: eR }] = await Promise.all([
      supabase.from('session_groups').select(SELECT_GROUPE).eq('session_id', session.id).order('created_at'),
      supabase.from('session_trainees').select('trainee_id, group_id').eq('session_id', session.id),
    ])
    if (eG || eR || !gs || !rs) return null
    const rattache = new Map(rs.map((r) => [r.trainee_id, r.group_id || null]))
    return {
      groupes: gs,
      session: { ...session, session_trainees: (session.session_trainees || []).map((st) => ({ ...st, group_id: rattache.get(st.trainee_id) ?? null })) },
    }
  }

  // « Avant formation » et « Après formation » : une inter qui a des groupes s'envoie groupe par groupe
  const ouvrirEnvoi = async (type) => {
    if (session?.session_type === 'inter') {
      const lu = await lireGroupesEtRattachements()
      if (!lu) return toast.error('Groupes de la session illisibles : réessayez dans un instant.')
      setGroupesConvention(lu.groupes)
      if (envoiParGroupe(lu.session, lu.groupes)) return setChoixGroupeEnvoi({ type, ...lu })
    }
    setSessionEmailType(type)
    setShowSessionEmailModal(true)
  }
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('overview')
  const [showAddTrainee, setShowAddTrainee] = useState(false)
  const [showEdit, setShowEdit] = useState(false)
  const [showSessionEmailModal, setShowSessionEmailModal] = useState(false)
  const [showStageEmailModal, setShowStageEmailModal] = useState(false)
  const [sessionEmailType, setSessionEmailType] = useState(null) // 'before' ou 'after'
  const [showInvoicePrompt, setShowInvoicePrompt] = useState(false)
  const [sessionHasInvoice, setSessionHasInvoice] = useState(null) // null = loading, true/false
  const [qrCodeUrl, setQrCodeUrl] = useState('')
  const [qrSignatureUrl, setQrSignatureUrl] = useState('')   // QR réservé au formateur
  const [halfDaySignatures, setHalfDaySignatures] = useState({}) // clés stagiaire_date_période signées
  const [traineeFilterClient, setTraineeFilterClient] = useState('')
  const [traineeSearch, setTraineeSearch] = useState('')
  const [editForm, setEditForm] = useState({})
  
  // Suivi
  const [presenceData, setPresenceData] = useState({})
  const [evaluationsData, setEvaluationsData] = useState({})
  const [coldEvaluationsData, setColdEvaluationsData] = useState({})
  const [trainerEval, setTrainerEval] = useState(null)
  const [froidEnvois, setFroidEnvois] = useState([])
  const [saisieOuverte, setSaisieOuverte] = useState(null)
  const [saisieAvant, setSaisieAvant] = useState(null)
  const [saisieEnCours, setSaisieEnCours] = useState(false)
  const superAdmin = useDroit('plateforme.administrer', ['superadmin'])
  const [sessionDocs, setSessionDocs] = useState([])
  const [uploadCategory, setUploadCategory] = useState('autre')
  const [uploading, setUploading] = useState(false)
  const [sendingHotEvalReminder, setSendingHotEvalReminder] = useState(false)
  
  // Fiches de renseignement
  const [infoSheets, setInfoSheets] = useState({}) // { traineeId: infoSheetData }
  const [showInfoSheet, setShowInfoSheet] = useState(false)
  const [selectedTraineeInfo, setSelectedTraineeInfo] = useState(null)
  
  // Test de positionnement
  const [showPositioningTest, setShowPositioningTest] = useState(false)
  const [selectedPositioningTest, setSelectedPositioningTest] = useState(null)
  const [loadingPositioningTest, setLoadingPositioningTest] = useState(false)
  
  // Suivi convention
  const [uploadingConvention, setUploadingConvention] = useState(false)
  
  // Modals date/heure pour tracking documents
  const [dateTimeModal, setDateTimeModal] = useState({
    isOpen: false,
    type: null, // 'convention_sent' ou 'convention_signed'
    currentDate: null
  })
  
  // Questions positionnement
  const [questions, setQuestions] = useState([])
  
  // Objectifs stagiaires
  const [objectivesData, setObjectivesData] = useState([])
  const [traineeResults, setTraineeResults] = useState({})
  
  // Présence demi-journées
  const [halfDayAttendance, setHalfDayAttendance] = useState({}) // { traineeId_date_period: boolean }
  
  // Coûts supplémentaires session
  const [sessionCosts, setSessionCosts] = useState([])
  const [showAddCost, setShowAddCost] = useState(false)
  const [costForm, setCostForm] = useState({
    cost_type: 'material',
    label: '',
    amount: '',
    per_trainee: false,
    notes: ''
  })
  
  // Financements multi-financeurs
  const [sessionFundings, setSessionFundings] = useState([])
  const [showAddFunding, setShowAddFunding] = useState(false)
  const [editingFunding, setEditingFunding] = useState(null)
  const [fundingForm, setFundingForm] = useState({
    funder_type: 'entreprise',
    funder_name: '',
    funder_client_id: '',
    funder_contact_name: '',
    funder_contact_email: '',
    funder_address: '',
    funder_siret: '',
    amount_ht: '',
    percentage: '',
    dossier_number: '',
    notes: '',
    agreement_date: '',
    subrogation: false,
    required_documents: '',
    use_percentage: false
  })

  const FUNDER_TYPES = [
    { value: 'entreprise', label: 'Entreprise', color: 'blue' },
    { value: 'opco', label: 'OPCO', color: 'purple' },
    { value: 'cpf', label: 'CPF', color: 'green' },
    { value: 'pole_emploi', label: 'France Travail', color: 'orange' },
    { value: 'region', label: 'Région', color: 'teal' },
    { value: 'stagiaire', label: 'Stagiaire', color: 'yellow' },
    { value: 'autre', label: 'Autre', color: 'gray' },
  ]

  // Modal forçage résultat
  const [showForceModal, setShowForceModal] = useState(false)
  const [forceModalData, setForceModalData] = useState({ traineeId: null, newResult: null, reason: '' })
  
  // Modal certificat Non Acquis
  const [showCertificatModal, setShowCertificatModal] = useState(false)
  const [certificatModalData, setCertificatModalData] = useState({ trainee: null, proposal: '' })
  
  // Sélection documents/stagiaires
  const [docSelection, setDocSelection] = useState({
    selectedTrainees: [], // IDs des stagiaires sélectionnés
    expandedDoc: null, // ID du document dont le dropdown est ouvert
  })
  
  // Matériel session
  const [sessionEquipment, setSessionEquipment] = useState([])
  const [equipmentCatalog, setEquipmentCatalog] = useState([])
  const [showAddEquipmentModal, setShowAddEquipmentModal] = useState(false)
  
  // Propositions de remédiation par stagiaire
  const [remediationProposals, setRemediationProposals] = useState({})
  
  // Modal création nouveau stagiaire
  const [showNewTraineeModal, setShowNewTraineeModal] = useState(false)
  // Verrou de création : un seul enregistrement à la fois, même si on clique plusieurs fois
  const creationStagiaireRef = useRef(false)
  const [creationStagiaire, setCreationStagiaire] = useState(false)
  const [newTraineeForm, setNewTraineeForm] = useState({
    first_name: '', last_name: '', email: '', phone: '', client_id: '', gender: ''
  })
  
  // Présence partielle : arrivée tardive et/ou départ anticipé (heures locales)
  const EMPTY_PARTIAL = { has_arrival: false, arrival_date: '', arrival_time: '', has_departure: false, departure_date: '', departure_time: '', departure_reason: '', presence_hours: '' }
  const [showDepartureModal, setShowDepartureModal] = useState(false)
  const [departureTrainee, setDepartureTrainee] = useState(null)
  const [departureForm, setDepartureForm] = useState(EMPTY_PARTIAL)
  
  // Codes d'accès stagiaires
  const [accessCodes, setAccessCodes] = useState({}) // { trainee_id: { code, attempts, locked } }
  
  // Modal Attentes & Observations
  const [showExpectationsModal, setShowExpectationsModal] = useState(false)
  const [expectationsModalData, setExpectationsModalData] = useState({
    trainee: null,
    expectations: '',
    observation: '',
    stId: null // session_trainees.id
  })
  const [savingExpectations, setSavingExpectations] = useState(false)
  
  const costTypes = [
    { value: 'material', label: 'Matériel (extincteurs, mannequins, etc.)' },
    { value: 'pedagogical', label: 'Coûts pédagogiques' },
    { value: 'travel', label: 'Déplacement' },
    { value: 'misc', label: 'Divers' },
    { value: 'other', label: 'Autre' }
  ]
  
  // Charger les codes d'accès
  const loadAccessCodes = async (sessionId) => {
    const { data, error } = await supabase
      .from('session_trainees')
      .select('trainee_id, access_code, access_code_attempts, access_code_locked')
      .eq('session_id', sessionId)
    
    if (!error && data) {
      const codes = {}
      data.forEach(st => {
        codes[st.trainee_id] = {
          code: st.access_code,
          attempts: st.access_code_attempts || 0,
          locked: st.access_code_locked || false
        }
      })
      setAccessCodes(codes)
    }
  }
  
  // Régénérer un code d'accès
  const handleRegenerateCode = async (traineeId) => {
    const stData = session.session_trainees?.find(st => st.trainee_id === traineeId)
    if (!stData) {
      toast.error('Stagiaire non trouvé')
      return
    }
    
    const { data, error } = await supabase.rpc('admin_regenerate_access_code', {
      p_session_trainee_id: stData.id
    })
    
    if (error) {
      toast.error('Erreur lors de la régénération du code')
      console.error(error)
      return
    }
    
    if (data?.success) {
      toast.success(`Code régénéré : ${data.code}`)
      await loadAccessCodes(session.id)
    } else {
      toast.error(data?.error || 'Erreur lors de la régénération')
    }
  }
  
  // Ouvrir le modal attentes/observations
  const openExpectationsModal = (trainee) => {
    const stData = session.session_trainees?.find(st => st.trainee_id === trainee.id)
    const infoSheet = infoSheets[trainee.id]
    
    setExpectationsModalData({
      trainee,
      expectations: infoSheet?.training_expectations || '',
      observation: stData?.admin_observation || '',
      stId: stData?.id
    })
    setShowExpectationsModal(true)
  }
  
  // Déterminer la couleur de l'icône attentes
  const getExpectationsIconColor = (trainee) => {
    const infoSheet = infoSheets[trainee.id]
    const stData = session.session_trainees?.find(st => st.trainee_id === trainee.id)
    
    const hasExpectations = infoSheet?.training_expectations && infoSheet.training_expectations.trim().length > 0
    const hasObservation = stData?.admin_observation && stData.admin_observation.trim().length > 0
    
    if (!hasExpectations && !hasObservation) {
      // Rien de saisi → transparent/gris
      return 'text-gray-300 hover:text-gray-500'
    }
    if (hasExpectations && !hasObservation) {
      // Stagiaire a saisi mais pas d'observation → rouge
      return 'text-[rgb(var(--c-danger))] hover:text-[rgb(var(--c-danger))]'
    }
    // Observation présente → bleu
    return 'text-[rgb(var(--c-info))] hover:text-[rgb(var(--c-info))]'
  }
  
  // Sauvegarder attentes et observation
  const handleSaveExpectations = async () => {
    setSavingExpectations(true)
    try {
      const { trainee, expectations, observation, stId } = expectationsModalData
      
      // DEBUG: Afficher les valeurs
      console.log('Sauvegarde attentes/observation:', {
        trainee_id: trainee?.id,
        trainee_name: `${trainee?.first_name} ${trainee?.last_name}`,
        stId,
        expectations,
        observation
      })
      
      // 1. Mettre à jour les attentes dans trainee_info_sheets (si modifiées)
      if (infoSheets[trainee.id]) {
        await supabase
          .from('trainee_info_sheets')
          .update({ training_expectations: expectations })
          .eq('id', infoSheets[trainee.id].id)
        
        // Mettre à jour le state local
        setInfoSheets(prev => ({
          ...prev,
          [trainee.id]: { ...prev[trainee.id], training_expectations: expectations }
        }))
      } else if (expectations) {
        // Créer une fiche si elle n'existe pas mais qu'on a des attentes
        const { data: newSheet } = await supabase
          .from('trainee_info_sheets')
          .insert({
            session_id: session.id,
            trainee_id: trainee.id,
            training_expectations: expectations
          })
          .select()
          .single()
        
        if (newSheet) {
          setInfoSheets(prev => ({
            ...prev,
            [trainee.id]: newSheet
          }))
        }
      }
      
      // 2. Mettre à jour l'observation dans session_trainees
      console.log('Mise à jour session_trainees avec:', { stId, observation })
      
      const { data: updateData, error: updateError } = await enregistrer(supabase
        .from('session_trainees')
        .update({ admin_observation: observation || null })
        .eq('id', stId), { attendu: 1 })
      
      console.log('Résultat update session_trainees:', { updateData, updateError })
      
      if (updateError) {
        throw updateError
      }
      
      // 3. Créer notification si attentes stagiaire ET pas encore de notification
      const hasExpectations = expectations && expectations.trim().length > 0
      const hasObservation = observation && observation.trim().length > 0
      const stData = session.session_trainees?.find(st => st.trainee_id === trainee.id)
      
      if (hasExpectations && !hasObservation && !stData?.expectations_notification_sent) {
        // Trouver le formateur assigné
        const assignedTrainer = session.trainer_id || session.session_trainers?.[0]?.trainer_id
        if (assignedTrainer) {
          // Créer la notification
          await supabase.from('notifications').insert({
            type: 'expectations',
            title: 'Nouvelles attentes stagiaire',
            message: `${trainee.first_name} ${trainee.last_name} a renseigné ses attentes pour la session ${session.reference}`,
            link: `/sessions/${session.id}`,
            metadata: {
              session_id: session.id,
              trainee_id: trainee.id,
              trainee_name: `${trainee.first_name} ${trainee.last_name}`
            }
          })
          
          // Marquer la notification comme envoyée
          // Écriture d'appoint après l'envoi : un refus est seulement journalisé (au pire, une seconde notification)
          const { error: errNotif } = await enregistrer(supabase
            .from('session_trainees')
            .update({ expectations_notification_sent: true })
            .eq('id', stId))
          if (errNotif) console.warn('Notification des attentes non marquée envoyée :', errNotif.message)
        }
      }
      
      toast.success('Enregistré')
      setShowExpectationsModal(false)
      
      // Recharger la session pour mettre à jour l'affichage
      await fetchSessions()
      
    } catch (err) {
      console.error('Erreur sauvegarde:', err)
      toast.error('Erreur lors de la sauvegarde')
    } finally {
      setSavingExpectations(false)
    }
  }
  
  useEffect(() => {
    const loadData = async () => {
      await Promise.all([fetchSessions(), fetchTrainees(), fetchTrainers(), fetchClients(), fetchOrganization()])
      setLoading(false)
    }
    loadData()
  }, [])
  
  // Charger les fiches de renseignements
  const loadInfoSheets = async (sessionId) => {
    try {
      const { data, error } = await supabase
        .from('trainee_info_sheets')
        .select('*')
        .eq('session_id', sessionId)
      
      if (error) {
        console.error('Erreur chargement infoSheets:', error)
        return
      }
      
      // Transformer en objet { traineeId: infoSheet }
      const sheetsMap = {}
      data?.forEach(sheet => {
        sheetsMap[sheet.trainee_id] = sheet
      })
      
      setInfoSheets(sheetsMap)
      console.log('InfoSheets chargées:', sheetsMap)
    } catch (err) {
      console.error('Erreur loadInfoSheets:', err)
    }
  }
  
  // Mettre à jour les infos organisation pour les PDF
  useEffect(() => {
    if (organization) {
      setOrganization(organization)
    }
  }, [organization])
  
  useEffect(() => {
    const found = sessions.find(s => s.id === id)
    if (found) {
      setSession(found)
      fetchAttendances(id)
      loadSuiviData(found)
      loadQuestions(found)
      loadObjectives(found)
      loadSessionEquipment(found.id)
      loadAccessCodes(found.id) // Charger les codes d'accès
      loadInfoSheets(found.id) //  Charger les fiches de renseignements
      
      // Vérifier si une facture existe pour cette session
      // (facture mono-session via invoices.session_id, ou facture multi-sessions via invoice_sessions)
      Promise.all([
        supabase.from('invoices').select('id').eq('session_id', found.id).limit(1),
        supabase.from('invoice_sessions').select('invoice_id').eq('session_id', found.id).limit(1),
      ]).then(([direct, linked]) => {
        setSessionHasInvoice((direct.data?.length > 0) || (linked.data?.length > 0))
      })
      
      // QR Code unifié - Portail stagiaire
      if (found.attendance_token) {
        const portalUrl = `${window.location.origin}/#/portail/${found.attendance_token}`
        QRCode.toDataURL(portalUrl, { width: 256, margin: 2 })
          .then(setQrCodeUrl)
          .catch(err => console.error('Erreur génération QR:', err))
      }

      // QR Code formateur - signature sur son téléphone (compte utilisateur obligatoire)
      QRCode.toDataURL(`${window.location.origin}/#/signature/${found.id}`, { width: 256, margin: 2 })
        .then(setQrSignatureUrl)
        .catch(err => console.error('Erreur génération QR formateur:', err))
      
      const currentTrainer = found.trainer_id || ''
      
      // Formater les dates au format YYYY-MM-DD pour les inputs date
      const formatDate = (d) => d ? d.substring(0, 10) : ''
      
      setEditForm({
        start_date: formatDate(found.start_date),
        end_date: formatDate(found.end_date),
        start_time: found.start_time || '09:00',
        end_time: found.end_time || '17:00',
        location_name: found.location_name || found.location || '',
        site_id: found.site_id || null,
        status: found.status,
        notes: found.notes || '',
        total_price: found.total_price || '',
        is_public: !!found.is_public,
        public_price_per_person: found.public_price_per_person ?? '',
        max_participants: found.max_participants ?? '',
        is_intra: found.is_intra || false,
        trainer_id: currentTrainer,
        autres_formateurs_ids: found.autres_formateurs ? found.autres_formateurs.map(t => t.id) : null,
        requires_forprev: found.requires_forprev || false,
        forprev_done: found.forprev_done || false,
        contact_id: found.contact_id || '',
        signatory_name: found.signatory_name || '',
        signatory_role: found.signatory_role || '',
        // Sous-traitance
        subcontract_course_title: found.subcontract_course_title || '',
        subcontract_client_ref: found.subcontract_client_ref || '',
        subcontract_nb_trainees: found.subcontract_nb_trainees || 0,
        subcontract_daily_rate: found.subcontract_daily_rate || '',
      })
    }
  }, [sessions, id])
  
  // Charger le matériel de la session
  const loadSessionEquipment = async (sessionId) => {
    // Charger le catalogue
    const { data: catalog } = await supabase
      .from('equipment_catalog')
      .select('*')
      .order('theme')
      .order('name')
    setEquipmentCatalog(catalog || [])
    
    // Charger le matériel de la session
    const { data: equipment } = await supabase
      .from('session_equipment')
      .select('*, equipment_catalog(*)')
      .eq('session_id', sessionId)
    setSessionEquipment(equipment || [])
  }
  
  // Générer/recalculer le matériel depuis la formation
  const generateEquipmentFromCourse = async () => {
    if (!session) return
    
    const nbTrainees = sessionTrainees.length || 1
    
    // Récupérer le matériel de la formation
    const { data: courseEquipment } = await supabase
      .from('course_equipment')
      .select('equipment_id, equipment_catalog(ratio_per_persons)')
      .eq('course_id', session.course_id)
    
    if (!courseEquipment || courseEquipment.length === 0) {
      toast.error('Aucun matériel configuré pour cette formation')
      return
    }
    
    // Supprimer l'existant : 0 ligne est normal (session sans matériel), seule l'erreur compte
    const { error: errVidage } = await supabase.from('session_equipment').delete().eq('session_id', session.id)
    if (errVidage) return toast.error(`Matériel non recalculé : ${errVidage.message}`)
    
    // Calculer et insérer
    let echecs = 0
    for (const ce of courseEquipment) {
      const ratio = ce.equipment_catalog?.ratio_per_persons
      const quantity = ratio ? Math.ceil(nbTrainees / ratio) : 1
      
      const { error: errAjout } = await supabase.from('session_equipment').insert({
        session_id: session.id,
        equipment_id: ce.equipment_id,
        quantity_required: quantity
      })
      if (errAjout) echecs++
    }
    
    await loadSessionEquipment(session.id)
    if (echecs) toast.error(`Matériel incomplet : ${echecs} article${echecs > 1 ? 's' : ''} sur ${courseEquipment.length} non ajouté${echecs > 1 ? 's' : ''}`)
    else toast.success(`Matériel généré pour ${nbTrainees} stagiaire(s)`)
  }
  
  // Toggle préparé
  const toggleEquipmentPrepared = async (eqId, isPrepared) => {
    const { error } = await enregistrer(supabase
      .from('session_equipment')
      .update({ 
        is_prepared: isPrepared,
        prepared_by: isPrepared ? user?.email : null,
        prepared_at: isPrepared ? new Date().toISOString() : null
      })
      .eq('id', eqId), { attendu: 1 })
    if (error) return toast.error(error.message)
    
    setSessionEquipment(sessionEquipment.map(eq => 
      eq.id === eqId ? { 
        ...eq, 
        is_prepared: isPrepared,
        prepared_by: isPrepared ? user?.email : null,
        prepared_at: isPrepared ? new Date().toISOString() : null
      } : eq
    ))
  }
  
  // Ajouter un équipement à la session
  const addEquipmentToSession = async (equipmentId) => {
    const equipment = equipmentCatalog.find(e => e.id === equipmentId)
    if (!equipment) return
    
    const nbTrainees = sessionTrainees.length || 1
    const quantity = equipment.ratio_per_persons 
      ? Math.ceil(nbTrainees / equipment.ratio_per_persons) 
      : 1
    
    const { error } = await supabase.from('session_equipment').insert({
      session_id: session.id,
      equipment_id: equipmentId,
      quantity_required: quantity
    })
    
    if (error) {
      if (error.code === '23505') {
        toast.error('Équipement déjà ajouté')
      } else {
        toast.error('Erreur lors de l\'ajout')
      }
      return
    }
    
    await loadSessionEquipment(session.id)
    setShowAddEquipmentModal(false)
    toast.success('Équipement ajouté')
  }
  
  // Supprimer un équipement de la session
  const removeEquipmentFromSession = async (eqId) => {
    const { error } = await enregistrer(supabase.from('session_equipment').delete().eq('id', eqId), { attendu: 1 })
    if (error) return toast.error(error.message)
    setSessionEquipment(sessionEquipment.filter(eq => eq.id !== eqId))
    toast.success('Équipement retiré')
  }
  
  const loadSuiviData = async (sess) => {
    const { data: attendance } = await fetchAttendance(sess.id)
    const presMap = {}
    attendance?.forEach(a => {
      const key = `${a.trainee_id}_${a.date}`
      presMap[key] = a.present
    })
    setPresenceData(presMap)
    
    // Charger les présences demi-journées
    const { data: halfDays, error: halfDaysError } = await supabase
      .from('attendance_halfdays')
      .select('*')
      .eq('session_id', sess.id)
    
    console.log('=== Chargement présences ===')
    console.log('session_id:', sess.id)
    console.log('halfDays from DB:', halfDays)
    console.log('halfDaysError:', halfDaysError)
    
    const halfDayMap = {}
    halfDays?.forEach(h => {
      // Normaliser le format de date
      const dateStr = typeof h.date === 'string' ? h.date.substring(0, 10) : format(new Date(h.date), 'yyyy-MM-dd')
      
      console.log('Processing halfday:', h, 'dateStr:', dateStr)
      
      // Format avec colonnes morning/afternoon (format actuel)
      if (h.morning !== null && h.morning !== undefined) {
        const isMorningPresent = h.morning === true || h.morning === 't' || h.morning === 'true'
        halfDayMap[`${h.trainee_id}_${dateStr}_morning`] = isMorningPresent
        console.log(`morning: ${isMorningPresent}`)
      }
      if (h.afternoon !== null && h.afternoon !== undefined) {
        const isAfternoonPresent = h.afternoon === true || h.afternoon === 't' || h.afternoon === 'true'
        halfDayMap[`${h.trainee_id}_${dateStr}_afternoon`] = isAfternoonPresent
        console.log(`afternoon: ${isAfternoonPresent}`)
      }
      
      // Compatibilité ancien format avec period/present (si jamais)
      if (h.period && h.present !== null && h.present !== undefined) {
        const isPresent = h.present === true || h.present === 't' || h.present === 'true'
        halfDayMap[`${h.trainee_id}_${dateStr}_${h.period}`] = isPresent
        console.log(`period ${h.period}: ${isPresent}`)
      }
    })
    console.log('halfDayMap final:', halfDayMap)
    setHalfDayAttendance(halfDayMap)

    // Demi-journées portant une vraie signature de stagiaire
    const sigMap = {}
    halfDays?.forEach(h => {
      const dateStr = typeof h.date === 'string' ? h.date.substring(0, 10) : format(new Date(h.date), 'yyyy-MM-dd')
      if (h.signature_morning) sigMap[`${h.trainee_id}_${dateStr}_morning`] = true
      if (h.signature_afternoon) sigMap[`${h.trainee_id}_${dateStr}_afternoon`] = true
    })
    setHalfDaySignatures(sigMap)
    
    // Charger les fiches de renseignement
    const { data: infoSheetsData } = await supabase
      .from('trainee_info_sheets')
      .select('*')
      .eq('session_id', sess.id)
    const infoMap = {}
    infoSheetsData?.forEach(info => {
      infoMap[info.trainee_id] = info
    })
    setInfoSheets(infoMap)
    
    const { data: evals } = await fetchTraineeEvaluations(sess.id)
    const evalMap = {}
    evals?.forEach(e => { evalMap[e.trainee_id] = e })
    
    // Initialiser les valeurs par défaut pour les stagiaires sans évaluation
    // Les notes sont à NULL par défaut - l'utilisateur doit cliquer pour donner une note
    const defaultEvalValues = {
      questionnaire_submitted: false,
      // Organisation - NULL par défaut
      q_org_documents: null,
      q_org_accueil: null,
      q_org_locaux: null,
      q_org_materiel: null,
      // Contenu - NULL par défaut
      q_contenu_organisation: null,
      q_contenu_supports: null,
      q_contenu_duree: null,
      q_contenu_programme: null,
      // Formateur - NULL par défaut
      q_formateur_pedagogie: null,
      q_formateur_expertise: null,
      q_formateur_progression: null,
      q_formateur_moyens: null,
      // Perception globale - NULL par défaut
      q_global_adequation: null,
      q_global_competences: null,
      would_recommend: null,
      // Commentaires
      comment_general: '',
      comment_projet: '',
      // Compatibilité anciennes questions - NULL par défaut
      q1_objectives: null,
      q2_content: null,
      q3_trainer: null,
      q4_methods: null,
      q5_materials: null,
      q6_organization: null,
      q7_duration: null,
      q8_applicability: null,
      satisfaction_score: null
    }
    
    // Pour chaque stagiaire, vérifier si évaluation existe
    const traineesIds = sess.session_trainees?.map(st => st.trainee_id) || []
    for (const traineeId of traineesIds) {
      const existing = evalMap[traineeId]
      // Si pas d'évaluation, créer une entrée vide (sans notes par défaut)
      if (!existing) {
        evalMap[traineeId] = { ...defaultEvalValues }
        // Créer l'entrée en BDD sans notes (juste pour lier le stagiaire à la session)
        await upsertTraineeEvaluation(sess.id, traineeId, { questionnaire_submitted: false })
      }
    }
    
    setEvaluationsData(evalMap)
    
    // Évaluations à froid
    const { data: coldEvals } = await fetchColdEvaluations(sess.id)
    const coldEvalMap = {}
    coldEvals?.forEach(e => { coldEvalMap[e.trainee_id] = e })
    setColdEvaluationsData(coldEvalMap)
    // Trace des envois et relances à froid (0482)
    supabase.from('froid_envois').select('trainee_id, cible, rang, statut, envoye_le').eq('session_id', sess.id).eq('statut', 'envoye')
      .then(({ data }) => setFroidEnvois(data || []))
    
    const { data: tEval } = await fetchTrainerEvaluation(sess.id)
    setTrainerEval(tEval)
    
    const { data: docs } = await fetchSessionDocuments(sess.id)
    setSessionDocs(docs || [])
    
    // Charger les coûts supplémentaires
    const { data: costs } = await supabase
      .from('session_costs')
      .select('*')
      .eq('session_id', sess.id)
      .order('created_at', { ascending: true })
    setSessionCosts(costs || [])
    
    // Charger les financements multi-financeurs
    const { data: fundings } = await supabase
      .from('session_fundings')
      .select('*, clients:funder_client_id(name, siret, address, postal_code, city)')
      .eq('session_id', sess.id)
      .order('created_at', { ascending: true })
    setSessionFundings(fundings || [])
  }
  
  const loadQuestions = async (sess) => {
    if (sess.course_id) {
      const { data } = await fetchCourseQuestions(sess.course_id)
      setQuestions(data || [])
    }
  }
  
  const loadObjectives = async (sess) => {
    const data = await fetchTraineeObjectives(sess.id)
    setObjectivesData(data || [])
    
    // Charger les résultats et propositions de remédiation depuis session_trainees
    const results = {}
    const proposals = {}
    sess.session_trainees?.forEach(st => {
      results[st.trainee_id] = st.result
      if (st.remediation_proposal) {
        proposals[st.trainee_id] = st.remediation_proposal
      }
    })
    setTraineeResults(results)
    setRemediationProposals(proposals)
  }
  
  // Parser les objectifs de la formation
  const getObjectivesList = () => {
    const objectives = session?.courses?.objectives || ''
    return objectives.split('\n').map(o => o.trim()).filter(o => o.length > 0)
  }
  
  // Initialiser les objectifs pour tous les stagiaires
  const handleInitObjectives = async () => {
    const objectives = getObjectivesList()
    if (objectives.length === 0) {
      toast.error('Aucun objectif défini pour cette formation')
      return
    }
    
    await initializeTraineeObjectives(session.id, sessionTrainees, objectives)
    await loadObjectives(session)
    toast.success('Objectifs initialisés')
  }
  
  // Valider/invalider un objectif pour un stagiaire
  const handleToggleObjective = async (traineeId, objectiveIndex, currentValue) => {
    const newValue = !currentValue
    const result = await toggleTraineeObjective(session.id, traineeId, objectiveIndex, newValue)
    
    // Mettre à jour local - ajouter si n'existe pas, modifier sinon
    setObjectivesData(prev => {
      const exists = prev.some(o => o.trainee_id === traineeId && o.objective_index === objectiveIndex)
      if (exists) {
        return prev.map(o => 
          (o.trainee_id === traineeId && o.objective_index === objectiveIndex) 
            ? { ...o, validated: newValue }
            : o
        )
      } else {
        // Ajouter le nouvel objectif
        return [...prev, {
          id: result.data?.id,
          session_id: session.id,
          trainee_id: traineeId,
          objective_index: objectiveIndex,
          validated: newValue
        }]
      }
    })
    
    // Recalculer le résultat du stagiaire
    const traineeResult = await updateTraineeResult(session.id, traineeId)
    setTraineeResults(prev => ({ ...prev, [traineeId]: traineeResult.result }))
  }
  
  // Objectifs proposés par le suivi formatif et confirmés par le formateur (B127 b) : on coche, on ne décoche jamais
  const handleValiderDepuisSuivi = async (items) => {
    let echecs = 0
    const touches = new Set()
    for (const it of items) {
      const r = await toggleTraineeObjective(session.id, it.traineeId, it.index, true)
      if (r?.error || !r?.data) echecs += 1
      else touches.add(it.traineeId)
    }
    for (const tid of touches) {
      const res = await updateTraineeResult(session.id, tid)
      setTraineeResults(prev => ({ ...prev, [tid]: res.result }))
    }
    await loadObjectives(session)
    const faits = items.length - echecs
    if (echecs) toast.error(`${faits} objectif${faits > 1 ? 's' : ''} validé${faits > 1 ? 's' : ''}, ${echecs} refusé${echecs > 1 ? 's' : ''} : vérifiez vos droits ou rechargez la page.`)
    else toast.success(`${faits} objectif${faits > 1 ? 's' : ''} validé${faits > 1 ? 's' : ''} à partir du suivi formatif`)
  }

  // Mettre à jour le commentaire de remédiation pour un objectif
  const handleUpdateRemediationComment = async (traineeId, objectiveIndex, comment) => {
    const objData = objectivesData.find(o => o.trainee_id === traineeId && o.objective_index === objectiveIndex)
    if (!objData?.id) return
    
    // Mettre à jour en BDD
    const { error } = await supabase
      .from('trainee_objectives')
      .update({ remediation_comment: comment || null })
      .eq('id', objData.id)
    
    if (error) {
      console.error('Erreur mise à jour commentaire:', error)
      toast.error('Erreur lors de la sauvegarde')
      return
    }
    
    // Mettre à jour local
    setObjectivesData(prev => prev.map(o => 
      o.id === objData.id ? { ...o, remediation_comment: comment } : o
    ))
  }
  
  // Marquer tous les objectifs comme acquis pour tous les stagiaires
  const handleMarkAllAcquired = async () => {
    if (!await confirmer('Marquer tous les objectifs comme acquis pour tous les stagiaires ?')) return
    
    const objectives = getObjectivesList()
    if (objectives.length === 0 || sessionTrainees.length === 0) return
    
    // Créer la liste complète des objectifs pour l'état local
    const newObjectivesData = []
    sessionTrainees.forEach(trainee => {
      objectives.forEach((_, idx) => {
        newObjectivesData.push({
          session_id: session.id,
          trainee_id: trainee.id,
          objective_index: idx,
          validated: true
        })
      })
    })
    setObjectivesData(newObjectivesData)
    
    // Sauvegarder en base et recalculer les résultats
    for (const trainee of sessionTrainees) {
      for (let idx = 0; idx < objectives.length; idx++) {
        // Toujours créer/mettre à jour l'objectif
        await toggleTraineeObjective(session.id, trainee.id, idx, true)
      }
      
      // Recalculer le résultat du stagiaire
      const result = await updateTraineeResult(session.id, trainee.id)
      if (result?.result) {
        setTraineeResults(prev => ({ ...prev, [trainee.id]: result.result }))
      }
    }
    
    toast.success('Tous les objectifs marqués acquis ')
  }
  
  // Ouvrir la modal de forçage du résultat
  const openForceModal = (traineeId, newResult) => {
    setForceModalData({ traineeId, newResult, reason: '' })
    setShowForceModal(true)
  }
  
  // Confirmer le forçage du résultat
  const handleConfirmForce = async () => {
    const { traineeId, newResult, reason } = forceModalData
    if (!reason.trim()) {
      toast.error('Veuillez saisir une justification')
      return
    }
    
    const result = await forceTraineeResult(session.id, traineeId, newResult, reason)
    setTraineeResults(prev => ({ ...prev, [traineeId]: result.result }))
    setShowForceModal(false)
    setForceModalData({ traineeId: null, newResult: null, reason: '' })
    toast.success(`Résultat forcé : ${newResult === 'acquired' ? 'ACQUIS' : 'NON ACQUIS'}`)
  }
  
  // Ouvrir la modal certificat Non Acquis
  const openCertificatNonAcquisModal = (trainee) => {
    const courseTitle = session?.courses?.title || 'la formation'
    // Proposition déjà enregistrée reprise (avant : seule celle saisie depuis l'ouverture de la page l'était)
    const enregistree = session?.session_trainees?.find(st => st.trainee_id === trainee.id)?.remediation_proposal
    const existingProposal = remediationProposals[trainee.id] || enregistree || `Repasser le module ${courseTitle}`
    setCertificatModalData({ trainee, proposal: existingProposal })
    setShowCertificatModal(true)
  }
  
  // Télécharger le certificat Non Acquis après validation de la proposition
  const handleDownloadCertificatNonAcquis = async () => {
    const { trainee, proposal } = certificatModalData
    
    // Sauvegarder la proposition en base
    await updateRemediationProposal(session.id, trainee.id, proposal)
    setRemediationProposals(prev => ({ ...prev, [trainee.id]: proposal }))
    
    // Récupérer les objectifs non validés avec leurs commentaires
    const traineeObjectives = objectivesData.filter(o => o.trainee_id === trainee.id)
    const failedObjectivesWithComments = traineeObjectives
      .filter(o => !o.validated)
      .map(o => ({
        text: getObjectivesList()[o.objective_index],
        comment: o.remediation_comment || null
      }))
      .filter(o => o.text) // Ne garder que ceux qui ont un texte
    
    // Générer le certificat avec les infos supplémentaires
    const trainer = session.trainers
    const stData = session.session_trainees?.find(st => st.trainee_id === trainee.id)
    const enrichedTrainee = { 
      ...trainee, 
      result: stData?.result || traineeResults[trainee.id] || 'not_acquired',
      remediation_proposal: proposal,
      failed_objectives: failedObjectivesWithComments.map(o => o.text), // Garder la compat
      failed_objectives_with_comments: failedObjectivesWithComments // Nouveau format
    }
    
    const [avecHeures] = (await preparerHeures([enrichedTrainee], 'certificat')) || []
    if (!avecHeures) return
    downloadDocument('certificat', session, { trainee: avecHeures, trainer })
    setShowCertificatModal(false)
    toast.success('Certificat généré')
  }
  
  // === Gestion des coûts supplémentaires ===
  const handleAddCost = async () => {
    if (!costForm.label || !costForm.amount) {
      toast.error('Veuillez remplir le libellé et le montant')
      return
    }
    
    const { data, error } = await supabase
      .from('session_costs')
      .insert({
        session_id: session.id,
        cost_type: costForm.cost_type,
        label: costForm.label,
        amount: parseFloat(costForm.amount),
        per_trainee: costForm.per_trainee,
        notes: costForm.notes || null,
      })
      .select()
      .single()
    
    if (error) {
      console.error('Error adding cost:', error)
      toast.error('Erreur lors de l\'ajout du coût')
      return
    }
    
    setSessionCosts(prev => [...prev, data])
    setCostForm({ cost_type: 'material', label: '', amount: '', per_trainee: false, notes: '' })
    setShowAddCost(false)
    toast.success('Coût ajouté ')
  }
  
  const handleDeleteCost = async (costId) => {
    if (!await confirmer('Supprimer ce coût ?')) return
    
    const { error } = await enregistrer(supabase
      .from('session_costs')
      .delete()
      .eq('id', costId), { attendu: 1 })
    
    if (error) {
      toast.error(estAucuneLigne(error) ? error.message : 'Erreur lors de la suppression')
      return
    }
    
    setSessionCosts(prev => prev.filter(c => c.id !== costId))
    toast.success('Coût supprimé')
  }

  // ============================================================
  // GESTION FINANCEMENTS MULTI-FINANCEURS
  // ============================================================

  const getSessionTotalHT = () => {
    const basePrice = parseFloat(session?.total_price || session?.courses?.price_ht || 0)
    const costsTotal = calculateTotalCosts()
    return basePrice + costsTotal
  }

  const getFundingTotal = () => {
    return sessionFundings.reduce((sum, f) => sum + parseFloat(f.amount_ht || 0), 0)
  }

  const getFundingCoverage = () => {
    const total = getSessionTotalHT()
    if (!total) return 0
    return Math.round((getFundingTotal() / total) * 100)
  }

  const resetFundingForm = () => {
    setFundingForm({
      funder_type: 'entreprise', funder_name: '', funder_client_id: '',
      funder_contact_name: '', funder_contact_email: '', funder_address: '',
      funder_siret: '', amount_ht: '', percentage: '', dossier_number: '', notes: '',
      agreement_date: '', subrogation: false, required_documents: '',
      use_percentage: false
    })
    setEditingFunding(null)
  }

  const handleAddFunding = async () => {
    if (!fundingForm.funder_name) {
      toast.error('Veuillez indiquer le nom du financeur')
      return
    }
    const totalHT = getSessionTotalHT()
    let amountHt = parseFloat(fundingForm.amount_ht || 0)
    let pct = parseFloat(fundingForm.percentage || 0)

    if (fundingForm.use_percentage && pct > 0 && totalHT > 0) {
      amountHt = Math.round((totalHT * pct / 100) * 100) / 100
    } else if (amountHt > 0 && totalHT > 0) {
      pct = Math.round((amountHt / totalHT) * 10000) / 100
    }

    if (amountHt <= 0) {
      toast.error('Le montant doit être supérieur à 0')
      return
    }

    const payload = {
      session_id: session.id,
      funder_type: fundingForm.funder_type,
      funder_name: fundingForm.funder_name,
      funder_client_id: fundingForm.funder_client_id || null,
      funder_contact_name: fundingForm.funder_contact_name || null,
      funder_contact_email: fundingForm.funder_contact_email || null,
      funder_address: fundingForm.funder_address || null,
      funder_siret: fundingForm.funder_siret || null,
      amount_ht: amountHt,
      percentage: pct || null,
      dossier_number: fundingForm.dossier_number || null,
      notes: fundingForm.notes || null,
      // Accord de financement (0368) : subrogation seulement si l'accord la prévoit
      agreement_date: fundingForm.agreement_date || null,
      subrogation: fundingForm.funder_type === 'opco' ? !!fundingForm.subrogation : false,
      required_documents: fundingForm.required_documents || null,
      status: 'pending'
    }

    if (editingFunding) {
      const { data: lignes, error } = await enregistrer(supabase
        .from('session_fundings')
        .update(payload)
        .eq('id', editingFunding.id)
        .select('*, clients:funder_client_id(name, siret, address, postal_code, city)'), { attendu: 1 })

      if (error) { toast.error(estAucuneLigne(error) ? error.message : 'Erreur modification'); console.error(error); return }
      setSessionFundings(prev => prev.map(f => f.id === editingFunding.id ? lignes[0] : f))
      toast.success('Financement modifié ')
    } else {
      const { data, error } = await supabase
        .from('session_fundings')
        .insert(payload)
        .select('*, clients:funder_client_id(name, siret, address, postal_code, city)')
        .single()

      if (error) { toast.error('Erreur ajout financement'); console.error(error); return }
      setSessionFundings(prev => [...prev, data])
      toast.success('Financement ajouté ')
    }

    resetFundingForm()
    setShowAddFunding(false)
  }

  const handleDeleteFunding = async (fundingId) => {
    if (!await confirmer('Supprimer ce financement ?')) return
    const { error } = await enregistrer(supabase.from('session_fundings').delete().eq('id', fundingId), { attendu: 1 })
    if (error) { toast.error(estAucuneLigne(error) ? error.message : 'Erreur suppression'); return }
    setSessionFundings(prev => prev.filter(f => f.id !== fundingId))
    toast.success('Financement supprimé')
  }

  const handleEditFunding = (funding) => {
    setEditingFunding(funding)
    setFundingForm({
      funder_type: funding.funder_type,
      funder_name: funding.funder_name || '',
      funder_client_id: funding.funder_client_id || '',
      funder_contact_name: funding.funder_contact_name || '',
      funder_contact_email: funding.funder_contact_email || '',
      funder_address: funding.funder_address || '',
      funder_siret: funding.funder_siret || '',
      amount_ht: funding.amount_ht || '',
      percentage: funding.percentage || '',
      dossier_number: funding.dossier_number || '',
      notes: funding.notes || '',
      agreement_date: funding.agreement_date || '',
      subrogation: !!funding.subrogation,
      required_documents: funding.required_documents || '',
      use_percentage: false
    })
    setShowAddFunding(true)
  }

  const handleFundingStatus = async (fundingId, newStatus) => {
    const { error } = await enregistrer(supabase
      .from('session_fundings')
      .update({ status: newStatus })
      .eq('id', fundingId), { attendu: 1 })
    if (error) { toast.error(estAucuneLigne(error) ? error.message : 'Erreur changement statut'); return }
    setSessionFundings(prev => prev.map(f => f.id === fundingId ? { ...f, status: newStatus } : f))
    toast.success(`Statut → ${newStatus}`)
  }

  const handleGenerateFundingInvoice = (funding) => {
    // Rediriger vers la page factures avec pré-remplissage
    // La page Factures prépare la facture selon l'accord (0368) : subrogation, part financée, reste à charge
    const params = new URLSearchParams({ from_session: session.id, funding_id: funding.id })
    navigate(`/factures?${params.toString()}`)
  }

  const handlePrefillClientFunding = (clientId) => {
    const client = clients.find(c => c.id === clientId)
    if (client) {
      setFundingForm(prev => ({
        ...prev,
        funder_client_id: clientId,
        funder_name: prev.funder_name || client.name,
        funder_siret: prev.funder_siret || client.siret || '',
        funder_address: prev.funder_address || [client.address, client.postal_code, client.city].filter(Boolean).join(', '),
        funder_contact_email: prev.funder_contact_email || client.contact_email || ''
      }))
    }
  }
  
  // ============================================================
  // GESTION SUIVI CONVENTION
  // ============================================================
  
  // Marquer la convention comme envoyée
  const handleConventionSent = async (checked) => {
    if (checked) {
      // Ouvrir le popup pour choisir la date/heure
      setDateTimeModal({
        isOpen: true,
        type: 'convention_sent',
        currentDate: session.convention_sent_date || new Date().toISOString()
      })
    } else {
      // Décocher = supprimer la date, après confirmation (B15)
      if (!await confirmer(confirmationDecocherConventionEnvoyee(session.convention_sent_date))) return
      const updateData = {
        convention_sent: false,
        convention_sent_date: null
      }
      
      const { error } = await enregistrer(supabase
        .from('sessions')
        .update(updateData)
        .eq('id', id), { attendu: 1 })
      
      if (error) {
        toast.error(estAucuneLigne(error) ? error.message : 'Erreur lors de la mise à jour')
        console.error(error)
        return
      }
      
      setSession({ ...session, ...updateData })
      toast.success('Envoi annulé')
    }
  }
  
  // Sauvegarder la date d'envoi de convention
  const saveConventionSentDate = async (datetime) => {
    const updateData = {
      convention_sent: true,
      convention_sent_date: datetime
    }
    
    const { error } = await enregistrer(supabase
      .from('sessions')
      .update(updateData)
      .eq('id', id), { attendu: 1 })
    
    if (error) {
      toast.error(estAucuneLigne(error) ? error.message : 'Erreur lors de la mise à jour')
      console.error(error)
      return
    }
    
    setSession({ ...session, ...updateData })
    toast.success('Convention marquée comme envoyée')
  }
  
  // Modifier la date d'envoi de convention
  const editConventionSentDate = () => {
    setDateTimeModal({
      isOpen: true,
      type: 'convention_sent',
      currentDate: session.convention_sent_date
    })
  }
  
  // Upload de la convention signée
  const handleUploadConvention = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    
    // Vérifier que c'est un PDF
    if (file.type !== 'application/pdf') {
      toast.error('Seuls les fichiers PDF sont acceptés')
      return
    }
    
    // Vérifier la taille (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Le fichier est trop volumineux (max 10MB)')
      return
    }
    
    setUploadingConvention(true)
    
    try {
      const filePath = `${id}/convention-signee.pdf`
      
      // Supprimer l'ancien fichier s'il existe
      if (session.convention_signed_file_url) {
        await supabase.storage
          .from('signed-conventions')
          .remove([session.convention_signed_file_url])
      }
      
      // Upload du nouveau fichier
      const { error: uploadError } = await supabase.storage
        .from('signed-conventions')
        .upload(filePath, file, { upsert: true })
      
      if (uploadError) {
        throw uploadError
      }
      
      // Ouvrir le popup pour choisir la date/heure de réception
      setDateTimeModal({
        isOpen: true,
        type: 'convention_signed',
        currentDate: new Date().toISOString(),
        filePath: filePath // Stocker le filePath pour l'utiliser après
      })
      
      setUploadingConvention(false)
    } catch (error) {
      console.error('Erreur upload:', error)
      toast.error('Erreur lors de l\'upload')
    } finally {
      setUploadingConvention(false)
      // Reset input
      e.target.value = ''
    }
  }
  
  // Sauvegarder la date de réception de la convention signée
  const saveConventionSignedDate = async (datetime) => {
    const updateData = {
      convention_signed: true,
      convention_signed_date: datetime,
      convention_signed_file_url: dateTimeModal.filePath
    }
    
    const { error } = await enregistrer(supabase
      .from('sessions')
      .update(updateData)
      .eq('id', id), { attendu: 1 })
    
    if (error) {
      toast.error(estAucuneLigne(error) ? error.message : 'Erreur lors de la mise à jour')
      console.error(error)
      return
    }
    
    setSession({ ...session, ...updateData })
    toast.success('Convention signée déposée')
  }
  
  // Modifier la date de réception de la convention signée
  const editConventionSignedDate = () => {
    setDateTimeModal({
      isOpen: true,
      type: 'convention_signed',
      currentDate: session.convention_signed_date
    })
  }
  
  // Handler général pour le modal date/heure
  const handleDateTimeSave = (datetime) => {
    if (dateTimeModal.type === 'convention_sent') {
      saveConventionSentDate(datetime)
    } else if (dateTimeModal.type === 'convention_signed') {
      saveConventionSignedDate(datetime)
    }
  }
  
  // Télécharger la convention signée
  const handleDownloadConvention = async () => {
    if (!session.convention_signed_file_url) return
    
    try {
      const { data, error } = await supabase.storage
        .from('signed-conventions')
        .download(session.convention_signed_file_url)
      
      if (error) {
        throw error
      }
      
      // Signée en ligne (27/10, retour de H : « la signature du client ne ressort pas ») : le fichier rangé est celui
      // présenté au client, sans tracé ; la signature est reportée dans son cadre et la page de preuve ajoutée
      const sig = await signatureEnLigneConvention(session.id)
      let fichier = data
      if (sig) {
        const ORG = await loadPdfOrg(true)
        const b64 = await documentAvecPreuve(await data.arrayBuffer(), ORG, { ...sig, consentement: sig.metadata?.consentement, canal: sig.metadata?.canal }, { titre: 'Convention de formation', reference: session.reference, code: 'CONV' })
        fichier = new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'application/pdf' })
      }
      // Créer un lien de téléchargement
      const url = URL.createObjectURL(fichier)
      const a = document.createElement('a')
      a.href = url
      a.download = `Convention_Signee_${session.reference}.pdf`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
      
      toast.success('Convention téléchargée')
    } catch (error) {
      console.error('Erreur téléchargement:', error)
      toast.error('Erreur lors du téléchargement')
    }
  }
  
  // Calculer le total des coûts supplémentaires
  const calculateTotalCosts = () => {
    const nbTrainees = sessionTrainees.length || 1
    return sessionCosts.reduce((sum, cost) => {
      const amount = parseFloat(cost.amount) || 0
      return sum + (cost.per_trainee ? amount * nbTrainees : amount)
    }, 0)
  }
  
  // Vérifier si un stagiaire a tous ses objectifs validés
  const getTraineeObjectiveStatus = (traineeId) => {
    const traineeObjectives = objectivesData.filter(o => o.trainee_id === traineeId)
    if (traineeObjectives.length === 0) return null
    const validated = traineeObjectives.filter(o => o.validated).length
    return { validated, total: traineeObjectives.length, complete: validated === traineeObjectives.length }
  }
  
  // Vérifier la présence totale d'un stagiaire
  const getTraineePresenceStatus = (traineeId) => {
    const days = sessionDays
    if (days.length === 0) return { present: 0, total: 0, complete: true }
    
    let presentCount = 0
    days.forEach(day => {
      const key = `${traineeId}_${format(day, 'yyyy-MM-dd')}`
      if (presenceData[key]) presentCount++
    })
    
    return { present: presentCount, total: days.length, complete: presentCount === days.length }
  }
  
  const getSessionDays = () => {
    if (!session?.start_date || !session?.end_date) return []
    try {
      // Parser les dates sans problème de fuseau horaire (YYYY-MM-DD)
      const startParts = session.start_date.substring(0, 10).split('-')
      const endParts = session.end_date.substring(0, 10).split('-')
      const start = new Date(parseInt(startParts[0]), parseInt(startParts[1]) - 1, parseInt(startParts[2]))
      const end = new Date(parseInt(endParts[0]), parseInt(endParts[1]) - 1, parseInt(endParts[2]))
      return eachDayOfInterval({ start, end })
    } catch { return [] }
  }
  
  // Calculer le nombre de demi-journées basé sur la durée
  const getHalfDaysCount = () => {
    // Si session demi-journée : 1 demi-journée par jour de session
    if (session?.day_type === 'half') {
      return getSessionDays().length
    }
    const durationHours = session?.courses?.duration_hours || session?.courses?.duration || 7
    // 7h = 2 demi-journées (1 jour), 3.5h = 1 demi-journée, 14h = 4 demi-journées
    return Math.ceil(durationHours / 3.5)
  }
  
  // Générer la liste des demi-journées
  const getHalfDaysList = () => {
    const days = getSessionDays()
    const totalHalfDays = getHalfDaysCount()
    const halfDays = []
    
    // Si day_type === 'half', une seule période par jour
    const isHalfDaySession = session?.day_type === 'half'
    const halfDayPeriod = isHalfDaySession && session?.start_time && parseInt(session.start_time.split(':')[0], 10) >= 12 ? 'afternoon' : 'morning'
    
    let remaining = totalHalfDays
    for (const day of days) {
      if (remaining <= 0) break
      const dateStr = format(day, 'yyyy-MM-dd')
      
      if (isHalfDaySession) {
        // Session demi-journée : une seule case par jour
        halfDays.push({ date: day, dateStr, period: halfDayPeriod, label: halfDayPeriod === 'afternoon' ? 'Après-midi' : 'Matin' })
        remaining--
      } else {
        // Session journée complète : matin + après-midi
        // Ajouter matin si il reste des demi-journées
        if (remaining > 0) {
          halfDays.push({ date: day, dateStr, period: 'morning', label: 'Matin' })
          remaining--
        }
        // Ajouter après-midi si il reste des demi-journées
        if (remaining > 0) {
          halfDays.push({ date: day, dateStr, period: 'afternoon', label: 'Après-midi' })
          remaining--
        }
      }
    }
    return halfDays
  }
  
  // Marquer / annuler l'absence d'un stagiaire sur toute la session
  const handleToggleAbsent = async (trainee, absent) => {
    if (absent) {
      const motif = await demander(`Noter ${trainee.first_name} ${trainee.last_name?.toUpperCase()} absent sur toute la session ?\n\nMotif (facultatif) :`, { title: 'Absence sur toute la session' })
      if (motif === null) return
      const { data, error } = await supabase.rpc('set_trainee_absent', {
        p_session_id: session.id, p_trainee_id: trainee.id, p_absent: true,
        p_reason: motif || null, p_by: user?.email || null,
      })
      if (error || !data?.ok) { toast.error(error?.message || data?.error || 'Erreur'); return }
      toast.success('Stagiaire noté absent - son accès par QR code est bloqué')
    } else {
      const { data, error } = await supabase.rpc('set_trainee_absent', {
        p_session_id: session.id, p_trainee_id: trainee.id, p_absent: false,
      })
      if (error || !data?.ok) { toast.error(error?.message || data?.error || 'Erreur'); return }
      toast.success('Absence annulée')
    }
    await fetchSessions()
  }

  // Ouverture / fermeture des signatures du portail stagiaire
  const handleSignatureMode = async (mode) => {
    const { error } = await enregistrer(supabase.from('sessions').update({ signature_mode: mode }).eq('id', session.id), { attendu: 1 })
    if (error) { toast.error(error.message); return }
    toast.success(mode === 'ferme' ? 'Signatures fermées' : mode === 'ouvert' ? 'Signatures ouvertes' : 'Créneaux normaux rétablis')
    await fetchSessions()
  }

  // Stagiaires notés absents sur toute la session (pour la feuille d'émargement)
  const getAbsentTraineeIds = () =>
    (session?.session_trainees || []).filter(st => st.absent).map(st => st.trainee_id)

  // Heures réellement suivies (0398) avant l'attestation et le certificat ; null si l'on préfère régulariser d'abord
  // puis document figé une fois émis (0399) : une correction devient une nouvelle version datée du jour
  const preparerHeures = async (liste, kind) => {
    const r = await avecHeuresRealisees(session, liste)
    if (r.aRegulariser > 0 && !await confirmer(`${r.aRegulariser} demi-journée${r.aRegulariser > 1 ? 's' : ''} sans émargement à régulariser (${r.noms.join(', ')}) : onglet Présence.\n\nGénérer quand même ? ${r.aRegulariser > 1 ? 'Elles seront comptées' : 'Elle sera comptée'} comme suivie${r.aRegulariser > 1 ? 's' : ''}.`)) return null
    return figerDocuments(session, kind, r.liste)
  }

  // Attestation de fin de formation (0476) : objectifs et résultat de chacun depuis l'onglet Suivi ; on écarte ceux
  // qui ne peuvent pas en avoir (absent, sans résultat, formation sans objectifs) et on signale les objectifs non
  // évalués avant d'émettre, puisque le document est ensuite figé
  const preparerFinFormation = async (liste) => {
    const absents = getAbsentTraineeIds()
    const avec = avecObjectifs(liste, session?.courses, objectivesData)
    const bloques = avec.map(t => ({ t, motif: blocageFinFormation(t, { absent: absents.includes(t.id) }) })).filter(x => x.motif)
    const ok = avec.filter(t => !bloques.some(b => b.t.id === t.id))
    if (!ok.length) { toast.error(bloques[0]?.motif || 'Aucune attestation de fin de formation à générer'); return null }
    if (bloques.length) toast(`${bloques.length} stagiaire${bloques.length > 1 ? 's' : ''} sans attestation de fin de formation : ${bloques[0].motif.toLowerCase()}`, { icon: '⚠️', duration: 7000 })
    const aEvaluer = ok.filter(t => nonEvalues(t) > 0)
    if (aEvaluer.length && !await confirmer(`Objectifs pas encore évalués pour ${aEvaluer.map(t => `${t.first_name || ''} ${(t.last_name || '').toUpperCase()}`.trim()).join(', ')} (onglet Suivi).\n\nIls figureront « Non évalué » sur un document qui sera figé. Générer quand même ?`)) return null
    return preparerHeures(ok, 'fin_formation')
  }

  // Nombre de demi-journées signées par un stagiaire
  const getSignedCount = (traineeId) => {
    const list = getHalfDaysList()
    const signees = list.filter(hd => halfDaySignatures[`${traineeId}_${hd.dateStr}_${hd.period}`]).length
    return { signees, total: list.length }
  }

  // Gérer le changement de présence demi-journée
  const handleHalfDayChange = async (traineeId, dateStr, period, present) => {
    console.log('=== handleHalfDayChange ===', { traineeId, dateStr, period, present })
    
    const key = `${traineeId}_${dateStr}_${period}`
    const newAttendance = { ...halfDayAttendance, [key]: present }
    setHalfDayAttendance(newAttendance)
    
    // Récupérer l'état actuel des deux demi-journées
    const morningKey = `${traineeId}_${dateStr}_morning`
    const afternoonKey = `${traineeId}_${dateStr}_afternoon`
    const currentMorning = period === 'morning' ? present : (newAttendance[morningKey] || false)
    const currentAfternoon = period === 'afternoon' ? present : (newAttendance[afternoonKey] || false)
    
    const updateData = {
      session_id: session.id,
      trainee_id: traineeId,
      date: dateStr,
      morning: currentMorning,
      afternoon: currentAfternoon,
      validated_by: session.trainers ? `${session.trainers.first_name} ${session.trainers.last_name}` : 'Formateur',
      validated_at: new Date().toISOString(),
    }
    
    console.log('updateData:', updateData)
    
    // Vérifier si une entrée existe déjà
    const { data: existing, error: selectError } = await supabase
      .from('attendance_halfdays')
      .select('id')
      .eq('session_id', session.id)
      .eq('trainee_id', traineeId)
      .eq('date', dateStr)
      .maybeSingle()
    
    console.log('existing:', existing, 'selectError:', selectError)
    
    if (existing?.id) {
      // Mettre à jour l'entrée existante
      const { data, error } = await enregistrer(supabase
        .from('attendance_halfdays')
        .update(updateData)
        .eq('id', existing.id)
        .select(), { attendu: 1 })
      console.log('UPDATE result:', data, 'error:', error)
      if (error) {
        console.error('Erreur update présence:', error)
        toast.error(estAucuneLigne(error) ? error.message : 'Présence non enregistrée')
      }
    } else {
      // Créer une nouvelle entrée
      const { data, error } = await supabase
        .from('attendance_halfdays')
        .insert(updateData)
        .select()
      console.log('INSERT result:', data, 'error:', error)
      if (error) {
        console.error('Erreur insert présence:', error)
        toast.error('Présence non enregistrée')
      }
    }
    
    // Vérifier si 100% et mettre à jour presence_complete
    const halfDays = getHalfDaysList()
    let presentCount = 0
    halfDays.forEach(hd => {
      const k = `${traineeId}_${hd.dateStr}_${hd.period}`
      if (newAttendance[k]) presentCount++
    })
    const isComplete = presentCount === halfDays.length && halfDays.length > 0
    await updatePresenceComplete(session.id, traineeId, isComplete)
  }
  
  // Marquer tous les stagiaires présents à toutes les demi-journées
  const handleMarkAllPresent = async () => {
    if (!await confirmer('Marquer tous les stagiaires présents à toutes les demi-journées ?')) return
    
    const halfDays = getHalfDaysList()
    if (halfDays.length === 0 || sessionTrainees.length === 0) return
    
    // Mettre à jour l'état local immédiatement
    const newAttendance = { ...halfDayAttendance }
    sessionTrainees.forEach(trainee => {
      halfDays.forEach(hd => {
        const key = `${trainee.id}_${hd.dateStr}_${hd.period}`
        newAttendance[key] = true
      })
    })
    setHalfDayAttendance(newAttendance)
    
    // Sauvegarder en base
    const validatedBy = session.trainers ? `${session.trainers.first_name} ${session.trainers.last_name}` : 'Formateur'
    const validatedAt = new Date().toISOString()
    const isHalfDaySession = session?.day_type === 'half'
    const isAfternoonHalf = isHalfDaySession && session?.start_time && parseInt(session.start_time.split(':')[0], 10) >= 12
    
    let echecs = 0
    for (const trainee of sessionTrainees) {
      // Grouper les demi-journées par date
      const dates = [...new Set(halfDays.map(hd => hd.dateStr))]
      
      for (const dateStr of dates) {
        const updateData = {
          session_id: session.id,
          trainee_id: trainee.id,
          date: dateStr,
          morning: isAfternoonHalf ? false : true,
          afternoon: isHalfDaySession && !isAfternoonHalf ? false : true,
          validated_by: validatedBy,
          validated_at: validatedAt,
        }
        
        // Vérifier si une entrée existe déjà
        const { data: existing } = await supabase
          .from('attendance_halfdays')
          .select('id')
          .eq('session_id', session.id)
          .eq('trainee_id', trainee.id)
          .eq('date', dateStr)
          .maybeSingle()
        
        const { error: errPresence } = existing?.id
          ? await enregistrer(supabase.from('attendance_halfdays').update(updateData).eq('id', existing.id), { attendu: 1 })
          : await supabase.from('attendance_halfdays').insert(updateData)
        if (errPresence) { echecs++; console.error('Présence non enregistrée :', errPresence) }
      }
      
      // Recalculer le résultat du stagiaire
      const result = await updateTraineeResult(session.id, trainee.id)
      if (result?.result) {
        setTraineeResults(prev => ({ ...prev, [trainee.id]: result.result }))
      }
      
      // Marquer présence complète
      await updatePresenceComplete(session.id, trainee.id, true)
    }
    
    if (echecs) toast.error(`${echecs} demi-journée${echecs > 1 ? 's' : ''} non enregistrée${echecs > 1 ? 's' : ''} : vérifiez vos droits ou rechargez la page.`, { duration: 8000 })
    else toast.success('Tous les stagiaires marqués présents ')
  }
  
  // Gérer la présence partielle (arrivée tardive, départ anticipé)
  const openDepartureModal = (trainee) => {
    setDepartureTrainee(trainee)
    const stData = session.session_trainees?.find(st => st.trainee_id === trainee.id)
    const oneDay = session?.start_date && session.start_date === session?.end_date ? session.start_date : ''
    setDepartureForm({
      ...EMPTY_PARTIAL,
      has_arrival: !!stData?.arrival_time,
      arrival_date: stData?.arrival_date || oneDay,
      arrival_time: (stData?.arrival_time || '').slice(0, 5),
      has_departure: !!stData?.early_departure || !stData?.arrival_time,
      departure_date: stData?.departure_date || oneDay,
      departure_time: (stData?.departure_time || '').slice(0, 5),
      departure_reason: stData?.departure_reason || '',
      presence_hours: stData?.presence_hours != null ? String(stData.presence_hours) : '',
    })
    setShowDepartureModal(true)
  }

  // Heures calculées à partir de la saisie (heure de Paris, sans conversion)
  const partialComputed = () => computePresenceHours(session, session?.courses, {
    arrival_date: departureForm.has_arrival ? departureForm.arrival_date : null,
    arrival_time: departureForm.has_arrival ? departureForm.arrival_time : null,
    early_departure: departureForm.has_departure,
    departure_date: departureForm.has_departure ? departureForm.departure_date : null,
    departure_time: departureForm.has_departure ? departureForm.departure_time : null,
  })

  const handleSaveDeparture = async () => {
    if (!departureTrainee) return
    const f = departureForm
    if (!f.has_arrival && !f.has_departure) { toast.error("Cochez l'arrivée tardive ou le départ anticipé"); return }
    if (f.has_arrival && (!f.arrival_date || !f.arrival_time)) { toast.error("La date et l'heure d'arrivée sont requises"); return }
    if (f.has_departure && (!f.departure_date || !f.departure_time)) { toast.error("La date et l'heure de départ sont requises"); return }
    if (!f.departure_reason.trim()) { toast.error('Le motif est requis'); return }
    const startT = (session?.start_time || '').slice(0, 5)
    const endT = (session?.end_time || '').slice(0, 5)
    const outOfRange = (t) => startT && endT && (t < startT || t > endT)
    if (f.has_arrival && outOfRange(f.arrival_time)) { toast.error(`L'heure d'arrivée doit être comprise entre ${startT} et ${endT}`); return }
    if (f.has_departure && outOfRange(f.departure_time)) { toast.error(`L'heure de départ doit être comprise entre ${startT} et ${endT}`); return }
    const hoursTxt = String(f.presence_hours).replace(',', '.').trim()
    const hours = hoursTxt === '' ? partialComputed().hours : Number(hoursTxt)
    if (!Number.isFinite(hours) || hours < 0) { toast.error('Heures de présence invalides'); return }

    const { error } = await enregistrer(supabase
      .from('session_trainees')
      .update({
        early_departure: f.has_departure,
        departure_date: f.has_departure ? f.departure_date : null,
        departure_time: f.has_departure ? f.departure_time : null,
        arrival_date: f.has_arrival ? f.arrival_date : null,
        arrival_time: f.has_arrival ? f.arrival_time : null,
        departure_reason: f.departure_reason,
        presence_hours: hours,
      })
      .eq('session_id', session.id)
      .eq('trainee_id', departureTrainee.id), { attendu: 1 })

    if (error) {
      console.error('Erreur présence partielle:', error)
      toast.error(estAucuneLigne(error) ? error.message : 'Erreur lors de l\'enregistrement')
      return
    }

    toast.success('Présence partielle enregistrée')
    setShowDepartureModal(false)
    setDepartureTrainee(null)
    fetchSessions()
  }

  const handleCancelDeparture = async (trainee) => {
    if (!await confirmer('Annuler la présence partielle de ce stagiaire (arrivée tardive et départ anticipé) ?')) return

    const { error } = await enregistrer(supabase
      .from('session_trainees')
      .update({
        early_departure: false,
        departure_date: null,
        departure_time: null,
        arrival_date: null,
        arrival_time: null,
        departure_reason: null,
        presence_hours: null,
      })
      .eq('session_id', session.id)
      .eq('trainee_id', trainee.id), { attendu: 1 })

    if (error) {
      toast.error(estAucuneLigne(error) ? error.message : 'Erreur lors de l\'annulation')
      return
    }

    toast.success('Présence partielle annulée')
    fetchSessions()
  }
  
  // Vérifier si un stagiaire a 100% de présence (demi-journées)
  const getTraineeHalfDayStatus = (traineeId) => {
    const halfDays = getHalfDaysList()
    if (halfDays.length === 0) return { present: 0, total: 0, complete: true, percentage: 100 }
    
    let presentCount = 0
    halfDays.forEach(hd => {
      const key = `${traineeId}_${hd.dateStr}_${hd.period}`
      if (halfDayAttendance[key]) presentCount++
    })
    
    const percentage = Math.round((presentCount / halfDays.length) * 100)
    return { present: presentCount, total: halfDays.length, complete: presentCount === halfDays.length, percentage }
  }
  
  // Vérifier si le stagiaire peut avoir son certificat (100% présence + 100% objectifs)
  const canGetCertificate = (traineeId) => {
    const presence = getTraineeHalfDayStatus(traineeId)
    const objectives = getTraineeObjectiveStatus(traineeId)
    return presence.complete && objectives?.complete
  }
  
  // Obtenir le lieu (Intra = adresse client)
  // Lieu complet : adresse saisie sur la session en priorité, sinon adresse du client (intra)
  const getDisplayLocation = () => {
    const cpVille = (cp, ville) => [cp, ville].filter(Boolean).join(' ')
    const fromSession = [session?.location_address, cpVille(session?.location_postal_code, session?.location_city)].filter(Boolean).join(', ')
    if (fromSession) return [session?.location_name, fromSession].filter(Boolean).join(', ')
    if (session?.is_intra && session?.clients?.address) {
      return [session.clients.address, cpVille(session.clients.postal_code, session.clients.city)].filter(Boolean).join(', ')
    }
    return session?.location_name || session?.location || 'À définir'
  }
  
  const handlePresenceChange = async (traineeId, date, present) => {
    const dateStr = format(date, 'yyyy-MM-dd')
    const key = `${traineeId}_${dateStr}`
    setPresenceData(prev => ({ ...prev, [key]: present }))
    await upsertAttendance(session.id, traineeId, dateStr, present)
  }
  
  // Réponses figées dès leur réception (0481) : les clics remplissent un brouillon local, enregistré en une fois
  // (« Enregistrer la réponse reçue ») ; une réponse reçue ne s'ouvre qu'en correction, par le super administrateur.
  const editable = (cle) => saisieOuverte === cle && d.suivi
  const ouvrirSaisie = (cle, avant) => { setSaisieOuverte(cle); setSaisieAvant(avant ? { ...avant } : null) }
  const annulerSaisie = (type, personneId) => {
    if (type === 'chaud') setEvaluationsData(prev => ({ ...prev, [personneId]: saisieAvant || {} }))
    else if (type === 'froid') setColdEvaluationsData(prev => ({ ...prev, [personneId]: saisieAvant || {} }))
    else setTrainerEval(saisieAvant)
    setSaisieOuverte(null); setSaisieAvant(null)
  }
  const enregistrerSaisie = async (type, personneId, row, motif) => {
    setSaisieEnCours(true)
    const { data, error } = await enregistrerEvaluation(type, session.id, personneId, reponsesDe(type, row), motif)
    setSaisieEnCours(false)
    if (error) return toast.error(error.message || 'Enregistrement impossible')
    const ev = data?.evaluation
    if (type === 'chaud') setEvaluationsData(prev => ({ ...prev, [personneId]: ev }))
    else if (type === 'froid') setColdEvaluationsData(prev => ({ ...prev, [personneId]: ev }))
    else setTrainerEval(ev)
    setSaisieOuverte(null); setSaisieAvant(null)
    toast.success(data?.correction ? 'Correction enregistrée et tracée' : 'Réponse enregistrée')
  }
  const supprimerSaisie = async (type, personneId, motif) => {
    setSaisieEnCours(true)
    const { error } = await supprimerEvaluation(type, session.id, personneId, motif)
    setSaisieEnCours(false)
    if (error) return toast.error(error.message || 'Suppression impossible')
    if (type === 'chaud') setEvaluationsData(prev => ({ ...prev, [personneId]: {} }))
    else if (type === 'froid') setColdEvaluationsData(prev => ({ ...prev, [personneId]: {} }))
    else setTrainerEval(null)
    setSaisieOuverte(null); setSaisieAvant(null)
    toast.success('Réponse supprimée, suppression tracée')
  }

  const handleEvalChange = (traineeId, field, value) => {
    if (!editable(`chaud:${traineeId}`)) return
    const current = evaluationsData[traineeId] || {}
    // Si on clique sur la même valeur, remettre à null
    const newValue = current[field] === value ? null : value
    setEvaluationsData(prev => ({ ...prev, [traineeId]: { ...current, [field]: newValue } }))
  }

  const handleColdEvalChange = (traineeId, field, value) => {
    if (!editable(`froid:${traineeId}`)) return
    const current = coldEvaluationsData[traineeId] || {}
    const newValue = current[field] === value ? null : value
    setColdEvaluationsData(prev => ({ ...prev, [traineeId]: { ...current, [field]: newValue } }))
  }

  // Case « Envoyé » de l'évaluation à froid : enregistrée par le serveur, figée une fois la réponse reçue
  const handleColdEnvoi = async (traineeId, envoye) => {
    const { data, error } = await suiviEvaluationFroid(session.id, traineeId, envoye)
    if (error) return toast.error(error.message || 'Enregistrement impossible')
    setColdEvaluationsData(prev => ({ ...prev, [traineeId]: data }))
  }

  const handleTrainerEvalChange = (field, value) => {
    const trainer = session.trainers
    if (!trainer) return toast.error('Aucun formateur assigné')
    if (!editable('formateur')) return
    const newValue = trainerEval?.[field] === value ? null : value
    setTrainerEval(prev => ({ ...(prev || {}), [field]: newValue }))
  }
  
  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    const { error } = await uploadSessionDocument(session.id, file, uploadCategory)
    if (error) toast.error('Erreur upload')
    else {
      toast.success('Document déposé')
      const { data } = await fetchSessionDocuments(session.id)
      setSessionDocs(data || [])
    }
    setUploading(false)
    e.target.value = ''
  }
  
  // Corbeille instantanée (retour de Léandra du 03/12) : le document disparaît tout de suite, « Remettre » quelques
  // secondes ; l'effacement réel n'a lieu qu'après. Page quittée avant : rien n'est effacé (le document reste)
  const handleDeleteDoc = async (doc) => {
    if (!await confirmer('Supprimer ce document ?')) return
    const index = sessionDocs.findIndex(d => d.id === doc.id)
    setSessionDocs(prev => prev.filter(d => d.id !== doc.id))
    retirerAvecAnnulation({
      libelle: doc.file_name || doc.document_type || 'Document',
      remettre: () => setSessionDocs(prev => (prev.some(d => d.id === doc.id) ? prev : [...prev.slice(0, Math.max(0, index)), doc, ...prev.slice(Math.max(0, index))])),
      apres: async () => {
        const res = await deleteSessionDocument(doc.id, doc.file_path)
        if (res?.error) {
          toast.error('Le document n\'a pas pu être supprimé : il est remis dans la liste.')
          const { data } = await fetchSessionDocuments(session.id)
          setSessionDocs(data || [])
        }
      },
    })
  }
  
  const viewDoc = async (doc) => {
    const url = await getSessionDocumentUrl(doc.file_path)
    if (url) window.open(url, '_blank')
  }
  
  // ── Téléchargement questionnaire satisfaction DO ──
  const handleDownloadSatisfactionDO = async () => {
    try {
      toast.loading('Génération du questionnaire...', { id: 'satDO' })
      const result = await generateSatisfactionDOPDF(session)
      const url = URL.createObjectURL(result.blob)
      const a = document.createElement('a')
      a.href = url
      a.download = result.filename
      a.click()
      URL.revokeObjectURL(url)
      toast.success('Questionnaire généré', { id: 'satDO' })
    } catch (err) {
      console.error(err)
      toast.error('Erreur génération questionnaire', { id: 'satDO' })
    }
  }

  // Alerte avant action (angles morts B7) : dire ce qui sera effacé ; factures et devis liés bloquent la suppression
  const handleDelete = async () => {
    const bilan = await bilanSession(supabase, id)
    const blocage = blocageSuppressionSession(bilan)
    if (blocage) return toast.error(blocage, { duration: 8000 })
    if (!await confirmer(alerteSuppressionSession(session, bilan))) return
    const { error } = await deleteSession(id)
    if (error) return toast.error(erreurSuppressionSession(error))
    toast.success('Session supprimée')
    navigate('/sessions')
  }
  
  // Convention signée par le client (0435, décision de H du 22/10) : changer ce qu'elle engage (dates, horaires, lieu,
  // prix, formation, formateur) reste possible mais demande un avenant ou une nouvelle signature. Participants : depuis
  // le 04/11 (demande de H), ajouter ou retirer un stagiaire demande aussi une confirmation (lib/conventionSignee)
  const CHAMPS_CONVENTION = {
    start_date: 'les dates', end_date: 'les dates', start_time: 'les horaires', end_time: 'les horaires',
    location_name: 'le lieu', location_address: 'le lieu', location_postal_code: 'le lieu', location_city: 'le lieu', is_remote: 'le lieu',
    total_price: 'le prix', custom_price_ht: 'le prix', use_custom_price: 'le prix', price_mode: 'le prix',
    course_id: 'la formation', trainer_id: 'le formateur',
  }
  const handleSaveEdit = async () => {
    if (editForm?.status === 'cancelled') {
      const alerte = alerteAnnulationSession(session)
      if (alerte && !await confirmer(alerte)) return
    }
    if (session?.convention_signed) {
      const norm = (v, k) => {
        const t = v === null || v === undefined ? '' : String(v).trim()
        if (k.endsWith('_time')) return t.slice(0, 5)
        return t !== '' && !Number.isNaN(Number(t)) && typeof v !== 'boolean' ? String(Number(t)) : t
      }
      const touches = [...new Set(Object.entries(CHAMPS_CONVENTION)
        .filter(([k]) => k in editForm && norm(editForm[k], k) !== norm(session[k], k))
        .map(([, l]) => l))]
      if (touches.length) {
        const ok = await confirmer({
          title: 'Convention déjà signée',
          message: `La convention de cette session est signée par le client. Changer ${touches.join(', ')} demande un avenant ou une nouvelle signature de la convention. Enregistrer quand même ?`,
          confirmLabel: 'Enregistrer quand même', cancelLabel: 'Annuler',
        })
        if (!ok) return
      }
    }
    try {
      // Mise à jour des infos session
      const { trainer_id, autres_formateurs_ids, ...sessionData } = editForm
      // Formateurs (C6) : envoyés seulement s'ils ont changé (sinon un formateur qui modifie l'horaire de sa session
      // n'a pas à écrire dans session_trainers) ; une session de sous-traitance n'a que son formateur principal
      const envoi = formateursAEnvoyer(
        { principalId: trainer_id, autresIds: autres_formateurs_ids, sousTraitance: session.session_type === 'subcontract' },
        { principalInitial: session.trainer_id, autresInitiaux: session.autres_formateurs ? session.autres_formateurs.map(t => t.id) : null })
      if (envoi.erreur) { toast.error(envoi.erreur); return }
      if (envoi.trainerIds !== undefined) sessionData.trainer_ids = envoi.trainerIds
      
      console.log('Saving session with data:', sessionData)
      
      // Si le statut a changé, verrouiller pour empêcher les changements automatiques
      if (sessionData.status !== session.status) {
        sessionData.status_locked = true
      }
      
      // Horaires modifiés → recalculer le type de journée (≤ 4h30 = demi-journée)
      // Évite une session 10h-14h restée en 'full' avec un après-midi fantôme à l'émargement
      const timeChanged = (sessionData.start_time || '').substring(0, 5) !== (session.start_time || '').substring(0, 5)
        || (sessionData.end_time || '').substring(0, 5) !== (session.end_time || '').substring(0, 5)
      if (timeChanged && sessionData.start_time && sessionData.end_time) {
        const [sh, sm] = sessionData.start_time.split(':').map(Number)
        const [eh, em] = sessionData.end_time.split(':').map(Number)
        let startMins = sh * 60 + (sm || 0)
        let endMins = eh * 60 + (em || 0)
        if (endMins <= startMins) endMins += 24 * 60
        sessionData.day_type = (endMins - startMins) <= 270 ? 'half' : 'full'
      }
      
      const { data, error } = await updateSession(id, sessionData)
      
      if (error) {
        toast.error(`Erreur: ${error.message || 'Modification échouée'}`)
        console.error('Update error:', error)
        return
      }
      
      console.log('Session updated:', data)
      
      toast.success('Session modifiée')
      setShowEdit(false)
      
      // Recharger cette session spécifiquement
      const result = await getSession(id)
      if (result.data) setSession(result.data)
    } catch (err) {
      console.error('handleSaveEdit error:', err)
      toast.error('Erreur inattendue lors de la sauvegarde')
    }
  }
  
  // Inter : un stagiaire inscrit rejoint d'office le seul groupe de son entreprise (groupeDuStagiaire). Renvoie la
  // fin du message de réussite : groupe rejoint (et convention déjà publiée à republier), ou rappel de le rattacher
  const rattacherAuGroupe = async (traineeId, clientId) => {
    if (session?.session_type !== 'inter') return ''
    const { data: gs, error } = await supabase.from('session_groups').select('id, client_id, status, doc_status, group_name, clients:client_id(name)').eq('session_id', session.id)
    if (error || !gs) return ''
    const aRattacher = groupesActifs(gs).length ? ' (à rattacher à un groupe dans l\'onglet Groupes)' : ''
    const g = groupeDuStagiaire(gs, clientId)
    if (!g) return aRattacher
    const { data: maj, error: eMaj } = await supabase.from('session_trainees').update({ group_id: g.id })
      .eq('session_id', session.id).eq('trainee_id', traineeId).is('group_id', null).select('id')
    if (eMaj || !maj?.length) return aRattacher
    const nom = g.clients?.name || g.group_name
    const publie = g.doc_status === 'envoye' ? ' Sa convention, déjà envoyée ou dans l\'espace du client, ne le compte pas : republiez-la (Signature en ligne) ou renvoyez-la.' : ''
    return ` au groupe ${nom ? `« ${nom} »` : 'de son entreprise'}.${publie}`
  }

  const handleAddTrainee = async (traineeId) => {
    const alerteAjout = alerteConventionSignee(session, 'ajout')
    if (alerteAjout && !await confirmer(alerteAjout)) return
    const { error } = await addTraineeToSession(id, traineeId)
    if (error) {
      // Effectif imposé (0479) : le message de la base dit quoi faire
      toast.error(error.code === '23514' ? error.message : 'Erreur lors de l\'ajout')
      console.error(error)
    } else {
      const suite = await rattacherAuGroupe(traineeId, trainees.find((t) => t.id === traineeId)?.client_id)
      toast.success(`Stagiaire ajouté${suite}`, { duration: suite.length > 60 ? 8000 : 4000 })
      // Recharger la session pour afficher le stagiaire
      const { data } = await getSession(id)
      if (data) setSession(data)
    }
  }
  
  const handleRemoveTrainee = async (traineeId) => {
    const alerteRetrait = alerteConventionSignee(session, 'retrait')
    if (alerteRetrait && !await confirmer(alerteRetrait)) return
    const dejaConfirme = !!alerteRetrait
    try {
      // Vérifier si le stagiaire a des données associées
      const [infoResult, attendResult, evalResult] = await Promise.all([
        supabase.from('trainee_info_sheets').select('id').eq('session_id', id).eq('trainee_id', traineeId).maybeSingle(),
        supabase.from('attendance_halfdays').select('id').eq('session_id', id).eq('trainee_id', traineeId).limit(1),
        supabase.from('trainee_evaluations').select('id').eq('session_id', id).eq('trainee_id', traineeId).maybeSingle()
      ])
      
      const hasData = infoResult.data || (attendResult.data && attendResult.data.length > 0) || evalResult.data
      
      if (hasData) {
        // Double confirmation pour stagiaire avec données
        if (!await confirmer(' Ce stagiaire a déjà des données enregistrées (fiche, émargements ou évaluation).\n\nÊtes-vous sûr de vouloir le retirer ?')) return
        if (!await confirmer(' ATTENTION : Cette action supprimera TOUTES ses données pour cette session.\n\nConfirmer la suppression définitive ?')) return
      } else if (!dejaConfirme) {
        // Simple confirmation (inutile si l'alerte de convention signée vient d'être acceptée)
        if (!await confirmer('Retirer ce stagiaire de la session ?')) return
      }
      
      const { error } = await removeTraineeFromSession(id, traineeId)
      if (error) {
        toast.error(estAucuneLigne(error) ? error.message : 'Erreur lors du retrait')
      } else {
        toast.success('Stagiaire retiré')
        const { data } = await getSession(id)
        if (data) setSession(data)
      }
    } catch (err) {
      console.error('Erreur vérification données:', err)
      // Fallback : simple confirmation
      if (!dejaConfirme && !await confirmer('Retirer ce stagiaire de la session ?')) return
      const { error } = await removeTraineeFromSession(id, traineeId)
      if (error) {
        toast.error(estAucuneLigne(error) ? error.message : 'Erreur lors du retrait')
      } else {
        toast.success('Stagiaire retiré')
        const { data } = await getSession(id)
        if (data) setSession(data)
      }
    }
  }
  
  // Upload carte FORPREV pour un stagiaire
  const handleUploadForprevCard = async (traineeId, file) => {
    if (!file) return
    
    try {
      toast.loading('Upload en cours...', { id: 'forprev-upload' })
      
      // Upload vers Supabase Storage
      //  Supabase refuse les clés avec accents / espaces → nom sanitisé
      const fileName = `forprev/${session.id}/${traineeId}_${buildStorageFileName(file.name)}`
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('documents')
        .upload(fileName, file)
      
      if (uploadError) throw uploadError
      
      // Obtenir l'URL publique
      const { data: urlData } = supabase.storage
        .from('documents')
        .getPublicUrl(fileName)
      
      // Mettre à jour session_trainees
      const { error: updateError } = await enregistrer(supabase
        .from('session_trainees')
        .update({ 
          forprev_card_url: urlData.publicUrl,
          forprev_card_sent: false 
        })
        .eq('session_id', session.id)
        .eq('trainee_id', traineeId), { attendu: 1 })
      
      if (updateError) throw updateError
      
      // Recharger la session
      const { data } = await getSession(id)
      if (data) setSession(data)
      
      toast.success('Carte FORPREV déposée', { id: 'forprev-upload' })
    } catch (error) {
      console.error('Erreur upload FORPREV:', error)
      toast.error('Erreur lors de l\'upload', { id: 'forprev-upload' })
    }
  }
  
  // ZIP des documents de session
  const [showZipDropdown, setShowZipDropdown] = useState(false)
  const [generatingZip, setGeneratingZip] = useState(false)

  const handleDownloadZip = async () => {
    setGeneratingZip(true)
    setShowZipDropdown(false)
    const toastId = toast.loading('Génération du ZIP en cours...')
    try {
      const { default: JSZip } = await import('jszip')
      const zip = new JSZip()
      const ref = session?.reference || 'SESSION'
      const trainer = session.trainers
      const traineesWithResult = session.session_trainees?.map(st => ({
        ...st.trainees,
        result: st.result || traineeResults[st.trainee_id] || null,
        access_code: st.access_code
      })) || []

      // 1. Convention (non signée toujours) ; inter suivie par groupes : une par groupe
      const parGroupes = await conventionsSiGroupes(trainer)
      if (parGroupes) {
        for (const f of parGroupes) zip.file(f.name, f.base64, { base64: true })
      } else {
        const convention = await generatePDF('convention', { ...session, signature_client: await signatureEnLigneConvention(session.id) }, { trainees: traineesWithResult, trainer, costs: sessionCosts })
        if (convention) zip.file(`Convention_${ref}.pdf`, convention.base64, { base64: true })
      }

      // 2. Programme - fichier uploadé en priorité, sinon pdfGenerator
      let programmeAdded = false
      const programUrl = fichierDeLInstance(session?.courses?.program_url) // fichier d'un autre outil écarté : programme généré
      if (programUrl) {
        try {
          const res = await fetch(programUrl)
          if (res.ok) {
            const blob = await res.blob()
            zip.file(`Programme_${ref}.pdf`, blob)
            programmeAdded = true
          }
        } catch { /* fallback pdfGenerator */ }
      }
      if (!programmeAdded) {
        const programme = await generatePDF('programme', session, { trainer })
        if (programme) zip.file(`Programme_${ref}.pdf`, programme.base64, { base64: true })
      }

      // 3. Convocations - tous stagiaires dans un seul PDF
      const convocations = await generateAllPDF('convocation', session, traineesWithResult, { trainer })
      if (convocations) {
        zip.file(`Convocations_${ref}.pdf`, convocations.base64, { base64: true })
        // Archive : les convocations n'y sont pas « envoyées » (noté à l'envoi réel ou sur confirmation de remise, 21/10)
      }

      // 4. Fiches de renseignements - titre rempli, juste nom/prénom, reste vierge
      const fichesBase64 = await Promise.all(
        traineesWithResult.map(async trainee => {
          const fiche = await generatePDF('ficheRenseignements', session, {
            trainee: { last_name: trainee.last_name, first_name: trainee.first_name },
            isBlank: false,
            infoSheet: null
          })
          return fiche?.base64 || null
        })
      )
      const mergedFiches = await mergeMultiplePDFs(fichesBase64.filter(Boolean))
      if (mergedFiches) zip.file(`Fiches_Renseignements_${ref}.pdf`, mergedFiches, { base64: true })

      // 5. Émargement - cartouche rempli, cases vierges (pas de attendanceData)
      const emargement = await generatePDF('emargement', session, {
        trainees: traineesWithResult,
        trainer,
        isBlank: false,
        attendanceData: null
      })
      if (emargement) zip.file(`Emargement_${ref}.pdf`, emargement.base64, { base64: true })

      // 6. Éval à chaud - tous stagiaires dans un seul PDF
      const evalChaud = await generateAllPDF('evaluation', session, traineesWithResult, { trainer })
      if (evalChaud) zip.file(`Eval_Chaud_${ref}.pdf`, evalChaud.base64, { base64: true })

      // 7. Éval à froid - vierge
      const evalFroid = await generatePDF('evaluationFroid', session, { isBlank: true })
      if (evalFroid) zip.file(`Eval_Froid_${ref}.pdf`, evalFroid.base64, { base64: true })

      // 8. Analyse de besoins
      const analyseBesoin = await generatePDF('analyseBesoin', session, { isBlank: false })
      if (analyseBesoin) zip.file(`Analyse_Besoin_${ref}.pdf`, analyseBesoin.base64, { base64: true })

      // 9. Tests de positionnement - rempli si fait, sinon vierge, tous mergés en un seul PDF
      const testParts = []
      for (const trainee of traineesWithResult) {
        const stData = session.session_trainees?.find(st => st.trainee_id === trainee.id)
        if (stData?.positioning_test_completed) {
          try {
            const { data: testData } = await supabase.rpc('get_trainee_positioning_test', {
              p_session_id: session.id,
              p_trainee_id: trainee.id
            })
            if (testData) {
              const testPdf = await generatePDF('testPositionnementRempli', session, { trainee, testData })
              if (testPdf) { testParts.push(testPdf.base64); continue }
            }
          } catch { /* fallback vierge */ }
        }
        const testVierge = await generatePDF('positionnement', session, { trainee, isBlank: true, questions })
        if (testVierge) testParts.push(testVierge.base64)
      }
      if (testParts.length > 0) {
        const mergedTests = await mergeMultiplePDFs(testParts)
        if (mergedTests) zip.file(`Test_Positionnement_${ref}.pdf`, mergedTests, { base64: true })
      }

      // Télécharger le ZIP
      const content = await zip.generateAsync({ type: 'blob' })
      const url = window.URL.createObjectURL(content)
      const link = document.createElement('a')
      link.href = url
      link.download = `Documents_${ref}.zip`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      setTimeout(() => window.URL.revokeObjectURL(url), 100)

      toast.success('ZIP téléchargé avec succès !', { id: toastId })
    } catch (err) {
      console.error('Erreur génération ZIP:', err)
      toast.error(String(err?.message || '').startsWith('Groupes de la session') ? err.message : 'Erreur lors de la génération du ZIP', { id: toastId })
    } finally {
      setGeneratingZip(false)
    }
  }

  // ZIP rempli - tous les documents avec les données complètes
  const handleDownloadZipFilled = async () => {
    setGeneratingZip(true)
    setShowZipDropdown(false)
    const toastId = toast.loading('Génération du ZIP en cours...')
    try {
      const { default: JSZip } = await import('jszip')
      const zip = new JSZip()
      const ref = session?.reference || 'SESSION'
      const trainer = session.trainers
      const traineesWithResult = session.session_trainees?.map(st => ({
        ...st.trainees,
        result: st.result || traineeResults[st.trainee_id] || null,
        access_code: st.access_code
      })) || []

      // 1. Convention - signée si uploadée, sinon générée
      if (session.convention_signed_file_url) {
        try {
          const { data: convBlob, error: convErr } = await supabase.storage
            .from('signed-conventions')
            .download(session.convention_signed_file_url)
          if (!convErr && convBlob) { zip.file(`Convention_${ref}.pdf`, convBlob) }
        } catch { /* fallback */ }
      }
      if (!zip.file(`Convention_${ref}.pdf`)) {
        const parGroupes = await conventionsSiGroupes(trainer)
        if (parGroupes) {
          for (const f of parGroupes) zip.file(f.name, f.base64, { base64: true })
        } else {
          const convention = await generatePDF('convention', { ...session, signature_client: await signatureEnLigneConvention(session.id) }, { trainees: traineesWithResult, trainer, costs: sessionCosts })
          if (convention) zip.file(`Convention_${ref}.pdf`, convention.base64, { base64: true })
        }
      }

      // 2. Programme - fichier uploadé en priorité, sinon pdfGenerator
      let programmeAdded = false
      const programUrl = fichierDeLInstance(session?.courses?.program_url) // fichier d'un autre outil écarté : programme généré
      if (programUrl) {
        try {
          const res = await fetch(programUrl)
          if (res.ok) {
            const blob = await res.blob()
            zip.file(`Programme_${ref}.pdf`, blob)
            programmeAdded = true
          }
        } catch { /* fallback pdfGenerator */ }
      }
      if (!programmeAdded) {
        const programme = await generatePDF('programme', session, { trainer })
        if (programme) zip.file(`Programme_${ref}.pdf`, programme.base64, { base64: true })
      }

      // 3. Convocations
      const convocations = await generateAllPDF('convocation', session, traineesWithResult, { trainer })
      if (convocations) {
        zip.file(`Convocations_${ref}.pdf`, convocations.base64, { base64: true })
        // Archive : les convocations n'y sont pas « envoyées » (noté à l'envoi réel ou sur confirmation de remise, 21/10)
      }

      // 4. Fiches de renseignements - remplies avec infoSheet
      const fichesParts = []
      for (const trainee of traineesWithResult) {
        const fiche = await generatePDF('ficheRenseignements', session, {
          trainee,
          isBlank: false,
          infoSheet: infoSheets[trainee.id] || null
        })
        if (fiche) fichesParts.push(fiche.base64)
      }
      if (fichesParts.length > 0) {
        const mergedFiches = await mergeMultiplePDFs(fichesParts)
        if (mergedFiches) zip.file(`Fiches_Renseignements_${ref}.pdf`, mergedFiches, { base64: true })
      }

      // 5. Émargement - rempli avec données de présence + signature formateur
      const [{ data: signatures }, { data: halfDays }, { data: digitalSigs }, trainerSignatureBase64, { data: proxies }] = await Promise.all([
        supabase.from('attendances').select('*').eq('session_id', session.id),
        supabase.from('attendance_halfdays').select('*').eq('session_id', session.id),
        supabase.from('document_signatures').select('*').eq('session_id', session.id).eq('document_type', 'emargement').eq('status', 'valid'),
        fetchTrainerSignatureBase64(trainer?.id),
        supabase.from('attendance_proxy_signatures').select('*').eq('session_id', session.id)
      ])
      const hasAttendance = (signatures && signatures.length > 0) || (halfDays && halfDays.length > 0) || (digitalSigs && digitalSigs.length > 0)
      const emargement = await generatePDF('emargement', session, {
        trainees: traineesWithResult,
        trainer,
        isBlank: !hasAttendance,
        attendanceData: hasAttendance
          ? { signatures: signatures || [], halfdays: halfDays || [], digitalSignatures: digitalSigs || [], proxies: proxies || [], absents: getAbsentTraineeIds(), trainerSignatureBase64, trainerHalfdays: await signaturesFormateur(session.id), trainerId: trainer?.id }
          : (trainerSignatureBase64 ? { signatures: [], halfdays: [], digitalSignatures: [], trainerSignatureBase64 } : null)
      })
      if (emargement) zip.file(`Emargement_${ref}.pdf`, emargement.base64, { base64: true })

      // 6. Éval à chaud - avec réponses des stagiaires
      const evalChaud = await generateAllPDF('evaluation', session, traineesWithResult, { trainer, evaluationsData })
      if (evalChaud) zip.file(`Eval_Chaud_${ref}.pdf`, evalChaud.base64, { base64: true })

      // 7. Éval à froid - vierge (pas de données disponibles)
      const evalFroid = await generatePDF('evaluationFroid', session, { isBlank: true })
      if (evalFroid) zip.file(`Eval_Froid_${ref}.pdf`, evalFroid.base64, { base64: true })

      // 8. Analyse de besoins - remplie si existe dans session_needs_analysis, sinon générée
      try {
        const { data: analysisData } = await supabase
          .from('session_needs_analysis')
          .select('*')
          .eq('session_id', session.id)
          .single()
        if (analysisData) {
          const analyseBytes = await getNeedsAnalysisPDFBytes(session, analysisData, false, organization)
          if (analyseBytes) zip.file(`Analyse_Besoin_${ref}.pdf`, analyseBytes)
        }
      } catch { /* fallback */ }
      if (!zip.file(`Analyse_Besoin_${ref}.pdf`)) {
        const analyseBesoin = await generatePDF('analyseBesoin', session, { isBlank: false })
        if (analyseBesoin) zip.file(`Analyse_Besoin_${ref}.pdf`, analyseBesoin.base64, { base64: true })
      }

      // 9. Certificats de réalisation
      // (seulement les stagiaires présents dont le résultat est saisi : jamais de certificat par défaut)
      const absentsIds = getAbsentTraineeIds()
      // Heures réellement suivies (0398) ; demi-journées non régularisées comptées, signalées ensuite
      const heures = await avecHeuresRealisees(session, traineesWithResult)
      if (heures.aRegulariser) toast(`${heures.aRegulariser} demi-journée(s) sans émargement à régulariser (onglet Présence)`, { icon: '⚠️', duration: 7000 })
      const avecH = (t) => heures.liste.find(x => x.id === t.id) || t
      // Documents figés une fois émis (0399) ; sans motif pour une correction, ils restent hors du ZIP
      const evalues = await figerDocuments(session, 'certificat', traineesWithResult.filter(t => t.result && !absentsIds.includes(t.id)).map(avecH))
      if (!evalues) toast('Certificats non inclus : correction sans motif', { icon: '⚠️' })
      const certificats = evalues?.length ? await generateAllPDF('certificat', session, evalues, { trainer }) : null
      if (certificats) zip.file(`Certificats_${ref}.pdf`, certificats.base64, { base64: true })

      // 9 bis. Attestations de fin de formation (0476) : mêmes stagiaires, objectifs de l'onglet Suivi, figées
      const pourFin = avecObjectifs(traineesWithResult.filter(t => t.result && !absentsIds.includes(t.id)).map(avecH), session?.courses, objectivesData)
        .filter(t => !blocageFinFormation(t))
      // Objectifs pas encore évalués : pas d'attestation figée dans le dossier, elle se génère après l'onglet Suivi
      const incomplets = pourFin.filter(t => nonEvalues(t) > 0).length
      if (incomplets) toast(`${incomplets} attestation${incomplets > 1 ? 's' : ''} de fin de formation hors du dossier : objectifs non évalués (onglet Suivi)`, { icon: '⚠️', duration: 7000 })
      const complets = pourFin.filter(t => nonEvalues(t) === 0)
      const fins = complets.length ? await figerDocuments(session, 'fin_formation', complets) : []
      if (!fins) toast('Attestations de fin de formation non incluses : correction sans motif', { icon: '⚠️' })
      const finsPdf = fins?.length ? await generateAllPDF('fin_formation', session, fins, { trainer }) : null
      if (finsPdf) zip.file(`Attestations_fin_formation_${ref}.pdf`, finsPdf.base64, { base64: true })

      // 10. Attestations de présence (pas pour un stagiaire absent sur toute la session). Jamais avant la fin de la
      // formation : une attestation d'heures suivies pour une session à venir serait fausse (dossier OPCO, A11 07/11)
      const sessionFinie = !formationAVenir(session)
      if (!sessionFinie) toast('Attestations de présence hors du dossier : elles se génèrent après la formation', { icon: 'ℹ️', duration: 6000 })
      const presents = sessionFinie ? await figerDocuments(session, 'attestation', traineesWithResult.filter(t => !absentsIds.includes(t.id)).map(avecH)) : []
      if (!presents) toast('Attestations non incluses : correction sans motif', { icon: '⚠️' })
      const attestations = presents?.length ? await generateAllPDF('attestation', session, presents, { trainer }) : null
      if (attestations) zip.file(`Attestations_${ref}.pdf`, attestations.base64, { base64: true })

      // 11. Tests de positionnement - rempli si fait, sinon vierge
      const testParts = []
      for (const trainee of traineesWithResult) {
        const stData = session.session_trainees?.find(st => st.trainee_id === trainee.id)
        if (stData?.positioning_test_completed) {
          try {
            const { data: testData } = await supabase.rpc('get_trainee_positioning_test', {
              p_session_id: session.id,
              p_trainee_id: trainee.id
            })
            if (testData) {
              const testPdf = await generatePDF('testPositionnementRempli', session, { trainee, testData })
              if (testPdf) { testParts.push(testPdf.base64); continue }
            }
          } catch { /* fallback vierge */ }
        }
        const testVierge = await generatePDF('positionnement', session, { trainee, isBlank: true, questions })
        if (testVierge) testParts.push(testVierge.base64)
      }
      if (testParts.length > 0) {
        const mergedTests = await mergeMultiplePDFs(testParts)
        if (mergedTests) zip.file(`Test_Positionnement_${ref}.pdf`, mergedTests, { base64: true })
      }

      // 12. Scans uploadés
      if (sessionDocs.length > 0) {
        for (const doc of sessionDocs) {
          if (!doc.file_url) continue
          try {
            const res = await fetch(await readableUrl(doc.file_url))
            if (res.ok) {
              const cleanName = doc.file_name?.replace(/^\d+_/, '') || `scan_${doc.id}.pdf`
              zip.file(`Scans/${cleanName}`, await res.blob())
            }
          } catch { /* skip ce doc */ }
        }
      }

      // Sommaire du dossier en tête (pièces, manques, appréciations, facturation) : dossier prêt pour l'OPCO ou l'audit
      try {
        zip.file('00_Sommaire.pdf', await sommaireDossier(session, Object.keys(zip.files)))
      } catch (e) { console.warn('Sommaire du dossier non généré :', e?.message) }

      // Télécharger le ZIP
      const content = await zip.generateAsync({ type: 'blob' })
      const url = window.URL.createObjectURL(content)
      const link = document.createElement('a')
      link.href = url
      link.download = `Dossier_${ref}.zip`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      setTimeout(() => window.URL.revokeObjectURL(url), 100)

      toast.success('Dossier de la session téléchargé', { id: toastId })
    } catch (err) {
      console.error('Erreur génération ZIP rempli:', err)
      toast.error(String(err?.message || '').startsWith('Groupes de la session') ? err.message : 'Erreur lors de la génération du ZIP', { id: toastId })
    } finally {
      setGeneratingZip(false)
    }
  }

  // Conventions (ou contrats) des groupes d'une inter, pour les dossiers ZIP : session vue de chaque groupe
  // Inter suivie par groupes : liste des conventions des groupes ; null pour une autre session (convention de la
  // session) ; groupes illisibles : erreur, le dossier n'est pas fait (jamais la convention du client principal)
  const conventionsSiGroupes = async (trainer) => {
    if (session?.session_type !== 'inter') return null
    const lu = await lireGroupesEtRattachements()
    if (!lu) throw new Error('Groupes de la session illisibles : dossier non créé, réessayez.')
    if (!envoiParGroupe(lu.session, lu.groupes)) return null
    const out = []
    const sautes = []
    for (const [rang, g] of groupesActifs(lu.groupes).entries()) {
      const inscrits = inscritsDuGroupe(lu.session, g)
      if (!inscrits.length || refusPublicationGroupe(g, inscrits.length, signataireDuGroupe(g, [g.contact].filter(Boolean)))) {
        sautes.push(g.clients?.name || g.group_name || 'groupe')
        continue
      }
      const stagiaires = inscrits.map((st) => ({ ...st.trainees, result: st.result || traineeResults[st.trainee_id] || null, access_code: st.access_code }))
      const nom = String(g.clients?.name || g.group_name || 'groupe').replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '').slice(0, 60)
      try {
        const doc = g.kind === 'particulier'
          ? await generatePDF('contratParticulier', sessionDuGroupe(lu.session, g), { trainees: stagiaires, trainer, particulier: { group: g, client: g.clients || {} }, enLigne: false })
          : await generatePDF('convention', sessionDuGroupe(lu.session, g), { trainees: stagiaires, trainer, enLigne: false })
        // Numéro du groupe dans le nom : deux groupes d'un même client ne s'écrasent pas dans le dossier
        if (doc?.base64) out.push({ name: `${g.kind === 'particulier' ? 'Contrat' : 'Convention'}_${session.reference || 'SESSION'}_${rang + 1}_${nom}.pdf`, base64: doc.base64 })
      } catch (e) {
        console.error('Convention du groupe :', e)
        sautes.push(g.clients?.name || g.group_name || 'groupe')
      }
    }
    if (sautes.length) toast(`Convention non jointe (stagiaires, prix ou signataire manquant) : ${sautes.join(', ')}`, { icon: '⚠️', duration: 8000 })
    return out
  }

  // Helper : merger plusieurs PDFs base64 en un seul via pdf-lib
  const mergeMultiplePDFs = async (base64Array) => {
    try {
      const { PDFDocument } = await import('pdf-lib')
      const merged = await PDFDocument.create()
      for (const b64 of base64Array) {
        const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0))
        const pdf = await PDFDocument.load(bytes)
        const indices = pdf.getPageIndices()
        const copiedPages = await merged.copyPages(pdf, indices)
        copiedPages.forEach(page => merged.addPage(page))
      }
      const out = await merged.save()
      // Convertir Uint8Array en base64
      let binary = ''
      out.forEach(byte => { binary += String.fromCharCode(byte) })
      return btoa(binary)
    } catch (err) {
      console.error('Erreur merge PDF:', err)
      return null
    }
  }

  const handleDownload = async (docType, trainee = null) => {
    // Jamais un document avec une identité d'organisme incomplète
    const kind = { convention: 'convention', convocation: 'convocation', attestation: 'attestation', certificat: 'attestation', fin_formation: 'attestation' }[docType] || 'base'
    const missing = missingOrgFields(organization, kind)
    if (missing.length > 0) {
      toast.error(`Paramètres de l'organisme incomplets : ${missing.join(', ')}. Complétez-les dans Paramètres.`, { duration: 7000 })
      return
    }
    // Session inter suivie par groupes : une convention par groupe, au nom de son entreprise (jamais une convention
    // du client principal qui listerait les stagiaires des autres entreprises)
    if (docType === 'convention' && session?.session_type === 'inter') {
      const lu = await lireGroupesEtRattachements()
      if (!lu) return toast.error('Groupes de la session illisibles : réessayez dans un instant.')
      if (envoiParGroupe(lu.session, lu.groupes)) {
        toast('Session inter : chaque groupe a sa convention. Téléchargez-la dans l\'onglet Groupes.', { icon: 'ℹ️', duration: 6000 })
        setActiveTab('groupes')
        return
      }
    }
    const trainer = session.trainers
    const traineesWithResult = session.session_trainees?.map(st => ({ 
      ...st.trainees, 
      result: st.result || traineeResults[st.trainee_id] || null,
      access_code: st.access_code
    })) || []
    
    // Attestation de fin de formation d'un stagiaire (0476)
    if (docType === 'fin_formation' && trainee) {
      const stData = session.session_trainees?.find(st => st.trainee_id === trainee.id)
      const [pret] = (await preparerFinFormation([{ ...trainee, result: stData?.result || traineeResults[trainee.id] || null }])) || []
      if (!pret) return
      downloadDocument(docType, session, { trainee: pret, trainer })
      toast.success('Attestation de fin de formation générée')
      return
    }

    // Si on télécharge un certificat pour un stagiaire spécifique
    if (docType === 'certificat' && trainee) {
      const stData = session.session_trainees?.find(st => st.trainee_id === trainee.id)
      const result = stData?.result || traineeResults[trainee.id] || null
      
      // Pas de certificat sans résultat saisi, ni pour un stagiaire absent sur toute la session
      if (getAbsentTraineeIds().includes(trainee.id)) {
        toast.error('Stagiaire absent sur toute la session : pas de certificat de réalisation')
        return
      }
      if (!result) {
        toast.error('Saisissez d\'abord le résultat du stagiaire (acquis ou non acquis)')
        return
      }
      // Si Non Acquis, ouvrir la modal pour saisir la proposition de remédiation
      if (result === 'not_acquired') {
        openCertificatNonAcquisModal(trainee)
        return
      }
      
      // Pour les Acquis, télécharger directement
      const [enrichedTrainee] = (await preparerHeures([{ ...trainee, result }], 'certificat')) || []
      if (!enrichedTrainee) return
      downloadDocument(docType, session, { trainee: enrichedTrainee, trainer })
      toast.success('Certificat généré')
      return
    }
    
    // Pour le programme : utiliser le fichier uploadé sur la formation si disponible
    if (docType === 'programme') {
      const programUrl = fichierDeLInstance(session?.courses?.program_url) // fichier d'un autre outil écarté : programme généré
      if (programUrl) {
        try {
          const response = await fetch(programUrl)
          if (!response.ok) throw new Error('Erreur réseau')
          const blob = await response.blob()
          const blobUrl = window.URL.createObjectURL(blob)
          const link = document.createElement('a')
          link.href = blobUrl
          link.download = `Programme_${session?.reference || 'formation'}.pdf`
          document.body.appendChild(link)
          link.click()
          document.body.removeChild(link)
          setTimeout(() => window.URL.revokeObjectURL(blobUrl), 100)
          toast.success('Programme téléchargé')
        } catch {
          window.open(programUrl, '_blank')
        }
        return
      }
      // Aucun programme uploadé → on fall back sur la génération pdfGenerator
    }

    // Pour les autres documents
    let enrichedTrainee = trainee
    if (trainee) {
      const stData = session.session_trainees?.find(st => st.trainee_id === trainee.id)
      enrichedTrainee = { ...trainee, result: stData?.result || traineeResults[trainee.id] || null, access_code: stData?.access_code || trainee.access_code || null }
      if (docType === 'attestation') {
        ;[enrichedTrainee] = (await preparerHeures([enrichedTrainee], 'attestation')) || []
        if (!enrichedTrainee) return
      }
    }
    
    // Ajouter les coûts pour la convention
    const costs = docType === 'convention' ? sessionCosts : []
    // Convention signée en ligne : régénérée avec la signature du client dans son cadre (27/10)
    const sessionDoc = docType === 'convention' ? { ...session, signature_client: await signatureEnLigneConvention(session.id) } : session
    
    // Ajouter l'infoSheet pour la fiche de renseignements
    const options = { trainees: traineesWithResult, trainee: enrichedTrainee, trainer, questions, costs }
    if (docType === 'ficheRenseignements' && trainee) {
      options.infoSheet = infoSheets[trainee.id] || null
    }
    
    // Ajouter les données d'émargement pour le PDF émargement (+ signature formateur)
    if (docType === 'emargement') {
      const [{ data: signatures }, { data: halfDays }, { data: digitalSigs }, trainerSignatureBase64, { data: proxies }] = await Promise.all([
        supabase.from('attendances').select('*').eq('session_id', session.id),
        supabase.from('attendance_halfdays').select('*').eq('session_id', session.id),
        supabase.from('document_signatures').select('*').eq('session_id', session.id).eq('document_type', 'emargement').eq('status', 'valid'),
        fetchTrainerSignatureBase64(trainer?.id),
        supabase.from('attendance_proxy_signatures').select('*').eq('session_id', session.id)
      ])
      options.attendanceData = {
        signatures: signatures || [],
        halfdays: halfDays || [],
        digitalSignatures: digitalSigs || [],
        proxies: proxies || [],
        absents: getAbsentTraineeIds(),
        trainerSignatureBase64,
        trainerHalfdays: await signaturesFormateur(session.id),
        trainerId: trainer?.id,
      }
    }

    downloadDocument(docType, sessionDoc, options)
    toast.success('Document généré')

    // Convocation téléchargée : notée remise seulement si on le confirme (sinon à l'envoi par e-mail, 21/10)
    if (docType === 'convocation' && trainee && await confirmer({ title: 'Convocation remise ?', message: `Notez-la comme remise à ${trainee.first_name || ''} ${trainee.last_name || ''} seulement si vous la lui donnez ou l'envoyez vous-même.`, confirmLabel: 'Noter remise' })) {
      // 0 ligne est normal (convocation déjà notée remise) : seule l'erreur compte
      const { error: errRemise } = await supabase.from('session_trainees').update({ convocation_sent_at: new Date().toISOString() })
        .eq('session_id', session.id).eq('trainee_id', trainee.id).is('convocation_sent_at', null)
      if (errRemise) toast.error(`Convocation non notée remise : ${errRemise.message}`)
    }
  }
  
  const handleDownloadAll = async (docType) => {
    const trainer = session.trainers
    const traineesWithResult = session.session_trainees?.map(st => ({ 
      ...st.trainees, 
      result: st.result || traineeResults[st.trainee_id] || null,
      access_code: st.access_code
    })) || []
    // Certificats et attestations : jamais pour un absent ; certificat seulement si le résultat est saisi
    const absentsIds = getAbsentTraineeIds()
    let liste = traineesWithResult
    if (docType === 'certificat' || docType === 'attestation') liste = liste.filter(t => !absentsIds.includes(t.id))
    if (docType === 'certificat') {
      const sansResultat = liste.filter(t => !t.result).length
      liste = liste.filter(t => t.result)
      if (sansResultat) toast(`${sansResultat} stagiaire${sansResultat > 1 ? 's' : ''} sans résultat saisi : pas de certificat pour ${sansResultat > 1 ? 'eux' : 'lui'}`, { icon: '⚠️' })
    }
    if (!liste.length) { toast.error('Aucun document à générer'); return }
    if (docType === 'fin_formation') {
      liste = await preparerFinFormation(liste)
      if (!liste) return
    }
    if (docType === 'certificat' || docType === 'attestation') {
      liste = await preparerHeures(liste, docType)
      if (!liste) return
    }
    await downloadAllDocuments(docType, session, liste, { trainer, questions })
    toast.success('Documents générés')

    // Convocations téléchargées : notées remises seulement si on le confirme (sinon à l'envoi par e-mail, 21/10)
    if (docType === 'convocation' && await confirmer({ title: 'Convocations remises ?', message: 'Notez-les comme remises seulement si vous les donnez ou les envoyez vous-même aux stagiaires.', confirmLabel: 'Noter remises' })) {
      // 0 ligne est normal (toutes déjà notées remises) : seule l'erreur compte
      const { error: errRemise } = await supabase.from('session_trainees').update({ convocation_sent_at: new Date().toISOString() })
        .eq('session_id', session.id).is('convocation_sent_at', null)
      if (errRemise) toast.error(`Convocations non notées remises : ${errRemise.message}`)
    }
  }
  
  // Télécharger le programme uploadé depuis course_documents
  const downloadUploadedProgramme = async (courseId) => {
    try {
      // Récupérer le programme depuis course_documents
      const { data, error } = await supabase
        .from('course_documents')
        .select('*')
        .eq('course_id', courseId)
        .eq('type', 'programme')
        .order('created_at', { ascending: false })
        .limit(1)
      
      if (error) {
        console.error('Erreur Supabase:', error)
        toast.error('Erreur lors de la récupération du programme')
        return
      }
      
      if (!data || data.length === 0) {
        toast.error('Programme non trouvé. Veuillez l\'uploader dans Documents de formations.')
        return
      }
      
      const programme = data[0]
      if (!fichierDeLInstance(programme.file_url)) {
        toast.error('Le programme déposé vient d\'un autre outil : utilisez le programme généré par l\'outil.')
        return
      }
      console.log('Programme trouvé:', programme.file_name, programme.file_url)
      
      // Méthode 1: Fetch + Blob (contourne les blocages popup)
      try {
        const response = await fetch(programme.file_url)
        if (!response.ok) throw new Error('Erreur réseau')
        
        const blob = await response.blob()
        const blobUrl = window.URL.createObjectURL(blob)
        
        const link = document.createElement('a')
        link.href = blobUrl
        link.download = programme.file_name || 'programme.pdf'
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
        
        // Nettoyer l'URL blob
        setTimeout(() => window.URL.revokeObjectURL(blobUrl), 100)
        
        console.log('Programme téléchargé:', programme.file_name)
        
      } catch (fetchError) {
        // Fallback: ouverture directe dans nouvel onglet
        console.warn('Fetch échoué, fallback vers ouverture directe:', fetchError)
        window.open(programme.file_url, '_blank')
      }
      
    } catch (err) {
      console.error('Erreur téléchargement programme:', err)
      toast.error('Erreur lors du téléchargement du programme')
    }
  }
  
  // Ouvrir modal email "Avant formation"
  const handleSendEmailBefore = () => ouvrirEnvoi('before')
  
  // Ouvrir modal email "Après formation"
  const handleSendEmailAfter = () => ouvrirEnvoi('after')
  
  // Envoyer relance évaluations à chaud aux non-répondants
  const handleSendHotEvalReminder = async () => {
    // Identifier les stagiaires qui n'ont pas répondu
    const nonRespondants = sessionTraineesForEvals.filter(t => {
      const eval_ = evaluationsData[t.id] || {}
      return !eval_.questionnaire_submitted && t.email // A un email mais n'a pas répondu
    })
    
    if (nonRespondants.length === 0) {
      toast.error('Tous les stagiaires avec email ont déjà répondu')
      return
    }
    
    // Confirmer l'envoi
    const confirm = await confirmer(
      `Envoyer un email de relance à ${nonRespondants.length} stagiaire(s) qui n'ont pas encore rempli leur évaluation à chaud ?\n\n` +
      nonRespondants.map(t => `• ${t.first_name} ${t.last_name}`).join('\n')
    )
    
    if (!confirm) return
    
    setSendingHotEvalReminder(true)
    
    try {
      // L'envoi part de la boîte de l'utilisateur connecté (choisie par la route serveur)
      const { data: { user } } = await utilisateurConnecte()
      
      let successCount = 0
      let errorCount = 0
      
      // Envoyer un email à chaque non-répondant
      for (const trainee of nonRespondants) {
        try {
          // Récupérer le access_code depuis session_trainees
          const { data: sessionTrainee } = await supabase
            .from('session_trainees')
            .select('access_code')
            .eq('session_id', session.id)
            .eq('trainee_id', trainee.id)
            .single()
          
          const accessCode = sessionTrainee?.access_code
          
          if (!accessCode) {
            console.error(`Pas d'access_code pour ${trainee.first_name} ${trainee.last_name}`)
            errorCount++
            continue
          }
          
          const evalLink = `${window.location.origin}/#/portail/${accessCode}/evaluation`
          
          const subject = `Rappel : Évaluation de la formation ${session.courses?.title || ''}`
          const body = `Bonjour ${trainee.first_name},

Suite à la formation "${session.courses?.title || ''}" du ${format(new Date(session.start_date), 'dd/MM/yyyy', { locale: fr })}, nous n'avons pas encore reçu votre évaluation à chaud.

Votre retour est très important pour nous permettre d'améliorer continuellement la qualité de nos formations.

Merci de bien vouloir prendre quelques minutes pour compléter l'évaluation en cliquant sur le lien ci-dessous :

${evalLink}

Nous vous remercions par avance pour votre contribution.

Cordialement,
${trainer ? `${trainer.first_name} ${trainer.last_name}` : orgName()}`
          
          // Envoi par la même route que les envois de la session (B126 : la fonction Supabase appelée avant
          // n'existait pas). Chaque relance est tracée datée dans session_emails_sent (indicateur 30).
          const response = await apiFetch('/api/send-email-session', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              userId: user.id,
              to: trainee.email,
              subject,
              body,
              attachmentPaths: [],
              sessionId: session.id,
              emailType: 'relance_chaud'
            })
          })
          const resultat = await response.json().catch(() => ({}))
          
          if (!response.ok) {
            console.error(`Erreur envoi à ${trainee.email}:`, resultat.error || response.status)
            errorCount++
          } else {
            successCount++
          }
        } catch (error) {
          console.error(`Erreur pour ${trainee.first_name} ${trainee.last_name}:`, error)
          errorCount++
        }
      }
      
      // Message de résultat
      if (successCount > 0) {
        toast.success(`${successCount} email(s) de relance envoyé(s) !`)
      }
      if (errorCount > 0) {
        toast.error(`${errorCount} erreur(s) lors de l'envoi`)
      }
      
    } catch (error) {
      console.error('Erreur relance évaluations:', error)
      toast.error('Erreur lors de l\'envoi des relances')
    } finally {
      setSendingHotEvalReminder(false)
    }
  }
  
  // Créer un nouveau stagiaire depuis la session
  const handleCreateNewTrainee = async () => {
    if (creationStagiaireRef.current) return
    if (!newTraineeForm.first_name?.trim() || !newTraineeForm.last_name?.trim()) {
      toast.error('Nom et prénom obligatoires')
      return
    }
    creationStagiaireRef.current = true
    setCreationStagiaire(true)
    try {
      const alerteNouveau = alerteConventionSignee(session, 'ajout')
      if (alerteNouveau && !await confirmer(alerteNouveau)) return

      const prenom = newTraineeForm.first_name.trim()
      const nom = newTraineeForm.last_name.trim()
      const clientId = newTraineeForm.client_id || session?.client_id || null

      // Doublon : même prénom et même nom déjà connus chez cette entreprise (vérifié en base, pas dans la liste en mémoire)
      let requete = supabase.from('trainees').select('id, first_name, last_name, email, client_id')
      requete = clientId ? requete.eq('client_id', clientId) : requete.is('client_id', null)
      const { data: fichesClient, error: errFiches } = await requete.limit(5000)
      if (errFiches) {
        toast.error('Vérification des doublons impossible, réessayez')
        return
      }
      const existants = homonymes(fichesClient, prenom, nom)
      if (existants.length) {
        const inscrits = new Set((session?.session_trainees || []).map((st) => st.trainee_id))
        const dejaInscrit = existants.find((f) => inscrits.has(f.id))
        if (dejaInscrit) {
          toast.error(`${dejaInscrit.first_name} ${dejaInscrit.last_name} est déjà inscrit à cette session`)
          return
        }
        const fiche = existants[0]
        const inscrire = await confirmer({
          title: 'Stagiaire déjà enregistré',
          message: `${fiche.first_name} ${fiche.last_name} existe déjà chez cette entreprise${fiche.email ? ` (${fiche.email})` : ''}.\nInscrire cette fiche à la session, sans en créer une nouvelle ?\n\nS'il s'agit d'un vrai homonyme, créez-le depuis la page Stagiaires.`,
          confirmLabel: 'Inscrire la fiche existante',
          cancelLabel: 'Annuler',
        })
        if (!inscrire) return
        const { error: errExistant } = await addTraineeToSession(session.id, fiche.id)
        if (errExistant) {
          toast.error(errExistant.code === '23514' ? errExistant.message : 'Erreur lors de l\'ajout')
          return
        }
        const suiteExistant = await rattacherAuGroupe(fiche.id, fiche.client_id)
        const { data: majSession } = await getSession(id)
        if (majSession) setSession(majSession)
        setNewTraineeForm({ first_name: '', last_name: '', email: '', phone: '', client_id: '', gender: '' })
        setShowNewTraineeModal(false)
        toast.success(`${fiche.first_name} ${fiche.last_name} ajouté${suiteExistant}`, { duration: suiteExistant.length > 60 ? 8000 : 4000 })
        return
      }

      // Créer le stagiaire
      const { data: newTrainee, error } = await supabase
        .from('trainees')
        .insert({
          first_name: prenom,
          last_name: nom,
          email: newTraineeForm.email || null,
          phone: newTraineeForm.phone || null,
          client_id: clientId,
          gender: newTraineeForm.gender || null
        })
        .select()
        .single()

      if (error) {
        console.error('Error creating trainee:', error)
        toast.error('Erreur lors de la création du stagiaire')
        return
      }

      // Ajouter le stagiaire à la session (effectif imposé, 0479 : la fiche stagiaire reste créée, l'ajout est refusé)
      const { error: errAjout } = await addTraineeToSession(session.id, newTrainee.id)
      if (errAjout) toast.error(errAjout.code === '23514' ? errAjout.message : 'Stagiaire créé, mais pas ajouté à la session')
      const suite = errAjout ? '' : await rattacherAuGroupe(newTrainee.id, newTrainee.client_id)

      // Recharger la session
      const { data } = await getSession(id)
      if (data) setSession(data)

      // Réinitialiser le formulaire
      setNewTraineeForm({ first_name: '', last_name: '', email: '', phone: '', client_id: '', gender: '' })
      setShowNewTraineeModal(false)
      if (!errAjout) toast.success(`${newTrainee.first_name} ${newTrainee.last_name} créé et ajouté${suite.startsWith(' au groupe') ? suite : ` à la session${suite}`}`, { duration: suite.length > 60 ? 8000 : 4000 })
    } finally {
      creationStagiaireRef.current = false
      setCreationStagiaire(false)
    }
  }
  
  const copyAttendanceLink = () => {
    navigator.clipboard.writeText(`${window.location.origin}/#/portail/${session.attendance_token}`)
    toast.success('Lien copié !')
  }
  
  if (loading) return <div className="flex items-center justify-center h-64"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div></div>
  if (!session) return <div className="text-center py-12"><p className="text-gray-500">Session non trouvée</p><Link to="/sessions" className="text-primary-600 hover:underline mt-2 inline-block">Retour</Link></div>
  
  const sessionTrainees = session.session_trainees?.map(st => ({ 
    ...st.trainees, 
    status: st.status, 
    result: st.result || traineeResults[st.trainee_id] || null,
    presence_complete: st.presence_complete,
    early_departure: st.early_departure
  })) || []
  
  // Liste filtrée pour les évaluations (seulement les présents)
  const sessionTraineesForEvals = sessionTrainees.filter(t => t.presence_complete === true)
  
  // Détecter si c'est une formation SST
  const isSST = estFormationSST(session?.courses)
  
  const enrolledTraineeIds = sessionTrainees.map(t => t.id)
  let availableTrainees = trainees.filter(t => !enrolledTraineeIds.includes(t.id))
  if (traineeFilterClient) availableTrainees = availableTrainees.filter(t => t.client_id === traineeFilterClient)
  if (traineeSearch) {
    const searchLower = traineeSearch.toLowerCase()
    availableTrainees = availableTrainees.filter(t => 
      `${t.first_name} ${t.last_name}`.toLowerCase().includes(searchLower) ||
      t.email?.toLowerCase().includes(searchLower)
    )
  }
  const trainer = session.trainers
  const sessionDays = getSessionDays()
  
  return (
    <div className="space-y-6">
      {/* ═══ VUE SIMPLIFIÉE SOUS-TRAITANCE ═══ */}
      {session.session_type === 'subcontract' ? (
        <div className="space-y-6">
          <PageHeader crumbs={[{ label: 'Sessions', to: '/sessions' }, { label: session.reference }]} title={session.reference}
            status={<>
              <BadgeTest tbl="sessions" id={session.id} />
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-ui-sm font-medium bg-[rgb(var(--c-warning-bg))] text-[rgb(var(--c-warning))]"><Briefcase className="w-3 h-3" />Sous-traitance</span>
              <span className={`badge ${statusLabels[session.status]?.class}`}>{statusLabels[session.status]?.label}</span>
              {session.subcontract_invoiced && <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-ui-sm font-medium bg-[rgb(var(--c-success-bg))] text-[rgb(var(--c-success))]"><Check className="w-3 h-3" />Facturée</span>}
            </>}
            meta={<span>{session.clients?.name}</span>}
            actions={<>
              <button onClick={handleDownloadSatisfactionDO} className="btn btn-secondary flex items-center gap-2"><FileText className="w-4 h-4" />Éval. DO</button>
              {d.modifier && <button onClick={() => setShowEdit(true)} className="btn btn-ghost"><Edit className="w-4 h-4" />Modifier</button>}
              {d.supprimer && <button onClick={handleDelete} className="btn btn-ghost btn-icon text-[rgb(var(--c-danger))]" aria-label="Supprimer la session"><Trash2 className="w-4 h-4" /></button>}
            </>} />

          {/* Carte info principale */}
          <div className="bg-white border rounded-ui p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Colonne gauche - Infos session */}
              <div className="space-y-4">
                <div>
                  <h3 className="text-lg font-semibold text-gray-900">{session.subcontract_course_title || session.courses?.title || 'Formation'}</h3>
                </div>
                <div className="flex items-center gap-3 text-ui text-gray-600">
                  <Calendar className="w-4 h-4 text-gray-400 shrink-0" />
                  <span className="font-medium">{format(new Date(session.start_date), 'EEEE d MMMM yyyy', { locale: fr })}</span>
                  {session.start_time && <span className="text-gray-400">· {session.start_time?.substring(0,5)} - {session.end_time?.substring(0,5)}</span>}
                </div>
                <div className="flex items-center gap-3 text-ui text-gray-600">
                  <MapPin className="w-4 h-4 text-gray-400 shrink-0" />
                  <span>{session.location_name || session.location || '-'}</span>
                </div>
                {trainer && (
                  <div className="flex items-center gap-3 text-ui text-gray-600">
                    <User className="w-4 h-4 text-gray-400 shrink-0" />
                    <span>{trainer.first_name} {trainer.last_name}</span>
                  </div>
                )}
              </div>

              {/* Colonne droite - Infos sous-traitance */}
              <div className="space-y-4 border-l pl-6">
                {session.subcontract_client_ref && (
                  <div>
                    <p className="text-ui-sm text-gray-400 uppercase font-medium mb-1">Réf. client</p>
                    <div className="flex flex-wrap gap-1">
                      {session.subcontract_client_ref.split(',').map((ref, i) => (
                        <span key={i} className="px-2 py-0.5 bg-[rgb(var(--c-warning-bg))] text-[rgb(var(--c-warning))] text-ui rounded font-mono">{ref.trim()}</span>
                      ))}
                    </div>
                  </div>
                )}
                <div>
                  <p className="text-ui-sm text-gray-400 uppercase font-medium mb-1">Stagiaires</p>
                  <p className="text-lg font-semibold">{session.subcontract_nb_trainees || 0}</p>
                </div>
                <div>
                  <p className="text-ui-sm text-gray-400 uppercase font-medium mb-1">Facturation</p>
                  <p className="text-lg font-semibold text-[rgb(var(--c-success))]">
                    {(() => {
                      const days = session.start_date === session.end_date ? 1 : Math.ceil((new Date(session.end_date) - new Date(session.start_date)) / (1000 * 60 * 60 * 24)) + 1
                      const rate = parseFloat(session.subcontract_daily_rate) || 0
                      return `${days}j × ${rate.toFixed(0)}€ = ${money((days * rate))} HT`
                    })()}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Statut rapide */}
          <div className="bg-white border rounded-ui p-4">
            <div className="flex items-center justify-between">
              <p className="text-ui font-medium text-gray-700">Statut de la session</p>
              <select 
                value={session.status} 
                onChange={async (e) => {
                  const statut = e.target.value
                  // Alerte avant action (angles morts B10) : annuler une session engagée ne prévient personne
                  const alerte = statut === 'cancelled' ? alerteAnnulationSession(session) : null
                  if (alerte && !await confirmer(alerte)) return
                  await updateSession(id, { status: statut, status_locked: true })
                  toast.success('Statut mis à jour')
                  fetchSessions()
                }}
                disabled={!d.modifier}
                className="border rounded-ui-sm px-3 py-1.5 text-ui"
              >
                <option value="confirmed">Confirmée</option>
                <option value="to_close">À clôturer</option>
                <option value="to_invoice">À facturer</option>
                <option value="completed">Terminée</option>
                <option value="cancelled">Annulée</option>
              </select>
            </div>
          </div>

          {/* Notes */}
          {session.notes && (
            <div className="bg-white border rounded-ui p-4">
              <p className="text-ui-sm text-gray-400 uppercase font-medium mb-2">Notes</p>
              <p className="text-ui text-gray-600 whitespace-pre-wrap">{session.notes}</p>
            </div>
          )}

          {/* Modal édition sous-traitance */}
          {showEdit && (
            <div className="fixed inset-0 z-50 overflow-y-auto">
              <div className="fixed inset-0 bg-black/50" onClick={() => setShowEdit(false)} />
              <div className="relative min-h-full flex items-center justify-center p-4">
                <div className="relative bg-white rounded-ui shadow-md w-full max-w-lg max-h-[90vh] overflow-y-auto">
                  <div className="flex items-center justify-between p-4 border-b sticky top-0 bg-white">
                    <h2 className="text-lg font-semibold">Modifier la session</h2>
                    <button onClick={() => setShowEdit(false)}><X className="w-5 h-5" /></button>
                  </div>
                  <div className="p-4 space-y-4">
                    <div>
                      <label className="label">Intitulé</label>
                      <input type="text" className="input" value={editForm.subcontract_course_title} onChange={(e) => setEditForm({...editForm, subcontract_course_title: e.target.value})} />
                    </div>
                    <div>
                      <label className="label">Réf. client</label>
                      <input type="text" className="input" value={editForm.subcontract_client_ref} onChange={(e) => setEditForm({...editForm, subcontract_client_ref: e.target.value})} />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="label">Date début</label>
                        <input type="date" className="input" value={editForm.start_date} onChange={(e) => setEditForm({...editForm, start_date: e.target.value})} />
                      </div>
                      <div>
                        <label className="label">Date fin</label>
                        <input type="date" className="input" value={editForm.end_date} onChange={(e) => setEditForm({...editForm, end_date: e.target.value})} />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="label">Heure début</label>
                        <input type="time" className="input" value={editForm.start_time} onChange={(e) => setEditForm({...editForm, start_time: e.target.value})} />
                      </div>
                      <div>
                        <label className="label">Heure fin</label>
                        <input type="time" className="input" value={editForm.end_time} onChange={(e) => setEditForm({...editForm, end_time: e.target.value})} />
                      </div>
                    </div>
                    <div>
                      <label className="label">Lieu</label>
                      <input type="text" className="input" value={editForm.location_name} onChange={(e) => setEditForm({...editForm, location_name: e.target.value})} />
                    </div>
                    <div>
                      <label className="label">Formateur</label>
                      <select className="input" value={editForm.trainer_id} disabled={!d.formateurs} onChange={(e) => setEditForm({...editForm, trainer_id: e.target.value})}>
                        <option value="">-- Non assigné --</option>
                        {trainers.map(t => (
                          <option key={t.id} value={t.id}>{t.first_name} {t.last_name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="label">Nb stagiaires</label>
                        <input type="number" min="0" className="input" value={editForm.subcontract_nb_trainees} onChange={(e) => setEditForm({...editForm, subcontract_nb_trainees: parseInt(e.target.value) || 0})} />
                      </div>
                      <div>
                        <label className="label">Tarif journalier HT (€)</label>
                        <input type="number" min="0" step="0.01" className="input" value={editForm.subcontract_daily_rate} onChange={(e) => setEditForm({...editForm, subcontract_daily_rate: e.target.value})} />
                      </div>
                    </div>
                    <div>
                      <label className="label">Statut</label>
                      <select className="input" value={editForm.status} onChange={(e) => setEditForm({...editForm, status: e.target.value})}>
                        <option value="confirmed">Confirmée</option>
                        <option value="completed">Terminée</option>
                        <option value="cancelled">Annulée</option>
                      </select>
                    </div>
                    <div>
                      <label className="label">Notes</label>
                      <textarea className="input" rows={3} value={editForm.notes} onChange={(e) => setEditForm({...editForm, notes: e.target.value})} />
                    </div>
                  </div>
                  <div className="flex justify-end gap-3 p-4 border-t sticky bottom-0 bg-white">
                    <button onClick={() => setShowEdit(false)} className="btn btn-secondary">Annuler</button>
                    <button onClick={handleSaveEdit} className="btn btn-primary">Enregistrer</button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
      /* ═══ VUE STANDARD (INTRA / INTER) ═══ */
      <div className="space-y-6">
      <BandeauTest tbl="sessions" id={session.id} />
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="grid gap-1.5 min-w-0">
          <Link to="/sessions" className="text-ui-sm text-gray-500 hover:text-gray-800 flex items-center gap-1 w-fit"><ArrowLeft className="w-4 h-4" />Sessions</Link>
          <span className="eyebrow tabular-nums">{session.reference}{session.is_intra ? ' · Intra' : ''} <BadgeTest tbl="sessions" id={session.id} /></span>
          <h1 className="page-title leading-tight" style={{ textWrap: 'balance' }}>{session.courses?.title || session.reference}</h1>
          <div className="flex items-center gap-x-4 gap-y-1 flex-wrap text-ui-sm text-gray-500">
            {session.clients?.name && <span>{session.clients.name}</span>}
            <StatusBadge kind="session" status={session.status} />
            {(() => {
              const etat = etatConvention(session, groupesConvention || [])
              if (etat === CONVENTION.SANS_OBJET) return null
              const plusieurs = session.session_type === 'inter' && (groupesConvention || []).length > 1 ? 's' : ''
              if (etat === CONVENTION.SIGNEE) return <StatusBadge tone="success">{plusieurs ? 'Conventions signées' : 'Convention signée'}</StatusBadge>
              if (etat === CONVENTION.ENVOYEE) return <StatusBadge tone="info">{plusieurs ? 'Conventions envoyées' : 'Convention envoyée'}</StatusBadge>
              return <StatusBadge tone="warning">{plusieurs ? 'Conventions en attente' : 'Convention en attente'}</StatusBadge>
            })()}
          </div>
        </div>
        <div className="flex gap-2 flex-wrap lg:justify-end items-center">
          {/* Signature sur le téléphone du formateur : bouton principal les jours de formation seulement, sinon il prend
              la place de l'action utile (« Contrôler et confirmer » d'une session préparée, A11 07/11) */}
          {d.envoyer && <button onClick={() => navigate(`/signature/${session.id}`)}
            className={`btn ${jourDeFormation(session) ? 'btn-primary' : 'btn-secondary'}`}>
            <PenLine className="w-4 h-4" />Faire signer l'émargement
          </button>}
          {/* Boutons Email */}
          {d.envoyer && <button onClick={() => handleSendEmailBefore()} className="btn btn-secondary">
            <Send className="w-4 h-4" />E-mail avant la formation
          </button>}
          {d.envoyer && <button onClick={() => handleSendEmailAfter()} className="btn btn-secondary">
            <Send className="w-4 h-4" />E-mail après la formation
          </button>}
          {d.envoyer && <button onClick={() => setShowStageEmailModal(true)} className="btn btn-secondary">
            <Mail className="w-4 h-4" />Écrire aux stagiaires
          </button>}
          {d.modifier && <button onClick={() => setShowEdit(true)} className="btn btn-secondary"><Edit className="w-4 h-4" />Modifier</button>}
          {d.supprimer && <>
          <span className="hidden sm:block w-px h-6 bg-gray-200 mx-1" aria-hidden="true" />
          <button onClick={handleDelete} className="btn btn-ghost btn-icon text-[rgb(var(--c-danger))]" title="Supprimer la session" aria-label="Supprimer la session"><Trash2 className="w-4 h-4" /></button>
          </>}
        </div>
      </div>
      
      {/* Bannière création facture - après envoi "Après formation" */}
      {showInvoicePrompt && (
        <div className="bg-[rgb(var(--c-success-bg))] border border-[rgb(var(--c-success)/0.3)] rounded-ui p-4 flex items-center justify-between animate-in fade-in">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-[rgb(var(--c-success-bg))] rounded-full flex items-center justify-center"><Receipt className="w-5 h-5 text-[rgb(var(--c-success))]" /></div>
            <div>
              <p className="font-semibold text-[rgb(var(--c-success))]">Documents après formation envoyés !</p>
              <p className="text-ui text-[rgb(var(--c-success))]">Créer la facture pour cette session ?</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setShowInvoicePrompt(false)} className="btn btn-ghost">Plus tard</button>
            {d.factures && <button onClick={() => navigate(`/factures?from_session=${session.id}`)}
              className="btn btn-primary">
              <Receipt className="w-4 h-4" /> Créer la facture
            </button>}
          </div>
        </div>
      )}

      {/* B126 : clôture (ce qui manque pour « À facturer », pas de facture avec motif) */}
      <ClotureSession session={session} peutModifier={d.modifier} onChange={async () => {
        const result = await getSession(id)
        if (result.data) setSession(result.data)
        fetchSessions()
      }} />

      {/* Bannière persistante - session à facturer ou terminée sans facture */}
      {!showInvoicePrompt && ['to_invoice', 'completed'].includes(session.status) && !session.sans_facture_motif && sessionHasInvoice === false && (
        <div className="bg-[rgb(var(--c-warning-bg))] border border-[rgb(var(--c-warning)/0.3)] rounded-ui p-3 flex items-center justify-between">
          <p className="text-ui text-[rgb(var(--c-warning))] flex items-center gap-2">
            <AlertCircle className="w-4 h-4" /> Formation réalisée - aucune facture créée pour cette session
          </p>
          {d.factures && <button onClick={() => navigate(`/factures?from_session=${session.id}`)}
            className="btn btn-secondary btn-sm">
            <Receipt className="w-4 h-4" /> Créer la facture
          </button>}
        </div>
      )}

      {/* Circuit devis signé → participants → convocations (0430) : en tête de fiche, avant les infos et le suivi de
          convention, pour que « Contrôler et confirmer » d'une session préparée se voie d'abord (A11, 07/11) */}
      <CircuitSession session={session} peutModifier={d.modifier} onChange={() => fetchSessions()} onEnvoyer={handleSendEmailBefore} />
      {/* Seuil de maintien (inter, J-10) : décision urgente, en tête de fiche avec le circuit (A11, 07/11) */}
      <SeuilMaintien session={session} peutModifier={d.modifier} />
      {/* Infos */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="card">
          <h3 className="font-medium text-gray-900 mb-2 flex items-center gap-2"><Calendar className="w-4 h-4" />Dates</h3>
          <p className="text-ui text-gray-600">{format(new Date(session.start_date), 'd MMM yyyy', { locale: fr })}{session.end_date !== session.start_date && ` - ${format(new Date(session.end_date), 'd MMM yyyy', { locale: fr })}`}</p>
          <p className="text-ui text-gray-500">{session.start_time?.substring(0, 5)} - {session.end_time?.substring(0, 5)}</p>
        </div>
        <div className="card">
          <h3 className="font-medium text-gray-900 mb-2 flex items-center gap-2"><MapPin className="w-4 h-4" />Lieu</h3>
          <p className="text-ui text-gray-600">{getDisplayLocation()}</p>
          {session.is_intra && <p className="text-ui-sm text-gray-500 mt-1">Intra-entreprise</p>}
        </div>
        <div className="card">
          <h3 className="font-medium text-gray-900 mb-2 flex items-center gap-2"><Users className="w-4 h-4" />Effectif</h3>
          <p className="text-ui text-gray-600">{pluriel(sessionTrainees.length, 'stagiaire')}</p>
        </div>
        <div className="card">
          <h3 className="font-medium text-gray-900 mb-2 flex items-center gap-2"><UserCheck className="w-4 h-4" />{session.autres_formateurs?.length ? 'Formateurs' : 'Formateur'}</h3>
          <p className="text-ui text-gray-600">{trainer ? `${trainer.first_name} ${trainer.last_name}` : 'Non assigné'}</p>
          {(session.autres_formateurs || []).map(t => <p key={t.id} className="text-ui text-gray-600">{t.first_name} {t.last_name}</p>)}
        </div>
      </div>
      
      {/* Suivi Convention : session inter suivie par groupes, une convention ou un contrat par groupe (C2, 05/11). Inter
          sans groupe : « Ajoutez d'abord les groupes », plus de suivi de session à cocher (décision de H, 06/11). Une inter
          qui a déjà une trace au niveau de la session (envoi, signature, scan) garde le suivi de la session
          (etatConvention) ; une signature en ligne ou un dépôt du client au niveau de la session restent visibles */}
      {session.session_type === 'inter'
        && !session.convention_sent && !session.convention_signed && !session.convention_signed_file_url ? (
        <div className="card bg-gray-50 border-[rgb(var(--c-info)/0.3)]">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <h3 className="font-medium text-gray-900 flex items-center gap-2">
                <FileSignature className="w-5 h-5 text-[rgb(var(--c-info))]" />
                Conventions des groupes
              </h3>
              <p className="text-ui text-gray-600 mt-1">{(() => {
                if (!groupesConvention) return 'Lecture des groupes de la session. Si ce message reste affiché, rechargez la page.'
                const actifs = groupesConvention.filter((g) => g.status !== 'cancelled')
                const signes = actifs.filter((g) => g.doc_status === 'signe').length
                return actifs.length === 0
                  ? 'Ajoutez d\'abord les groupes : chaque entreprise ou particulier inscrit a sa propre convention ou son contrat, préparé et suivi dans l\'onglet Groupes.'
                  : `${signes} signé${signes > 1 ? 's' : ''} sur ${actifs.length} groupe${actifs.length > 1 ? 's' : ''}. Envoi, signature en ligne et document signé : onglet Groupes.`
              })()}</p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => {
              setActiveTab('groupes')
              setTimeout(() => document.getElementById('onglets-session')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
            }}>{!groupesConvention || groupesConvention.some((g) => g.status !== 'cancelled') ? 'Voir les groupes' : 'Ajouter les groupes'}</button>
          </div>
          <SignatureEnLigne session={session} />
          <DepotsClient objectType="session" objectId={session.id} onChange={() => fetchSessions()} />
        </div>
      ) : (
      <div className="card bg-gray-50 border-[rgb(var(--c-info)/0.3)]">
        <div className="flex items-start justify-between mb-3">
          <h3 className="font-medium text-gray-900 flex items-center gap-2">
            <FileSignature className="w-5 h-5 text-[rgb(var(--c-info))]" />
            Suivi Convention
          </h3>
          {session.convention_signed && (
            <span className="badge bg-[rgb(var(--c-success-bg))] text-[rgb(var(--c-success))] flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" />Signée
            </span>
          )}
        </div>
        {/* A11 (06/11) : dire où va la convention, pour qui n'a jamais vu le circuit */}
        {!session.convention_signed && session.client_id && session.quote_id && (
          <p className="text-ui-sm text-gray-600 mb-3">Le client trouve la convention dans son espace : il saisit ses participants, puis la signe en ligne. Une convention signée sur papier se dépose ci-dessous.</p>
        )}
        
        <div className="space-y-3">
          {/* Convention envoyée */}
          <label className="flex items-center gap-3 p-2 rounded hover:bg-white/50 transition-colors">
            <input
              type="checkbox"
              checked={session.convention_sent || false}
              onChange={(e) => handleConventionSent(e.target.checked)}
              disabled={!d.modifier}
              className="w-4 h-4 rounded border-gray-300 text-[rgb(var(--c-info))] focus:ring-[rgb(var(--c-info)/0.3)] cursor-pointer"
            />
            <div className="flex-1">
              <span className="text-ui font-medium text-gray-700">Convention envoyée</span>
              {session.convention_sent_date && (
                <div className="flex items-center gap-2">
                  <p className="text-ui-sm text-gray-500">
                    Le {format(new Date(session.convention_sent_date), 'dd/MM/yyyy à HH:mm', { locale: fr })}
                  </p>
                  {d.modifier && <button
                    onClick={editConventionSentDate}
                    className="text-[rgb(var(--c-info))] hover:text-[rgb(var(--c-info))] text-ui-sm underline"
                    title="Modifier la date/heure"
                  >
                    Modifier
                  </button>}
                </div>
              )}
            </div>
          </label>
          
          {/* Upload convention signée */}
          <div className="border-t border-[rgb(var(--c-info)/0.3)] pt-3">
            {!session.convention_signed ? (
              d.modifier && <div>
                <label className="btn btn-secondary btn-sm w-full flex items-center justify-center gap-2 cursor-pointer">
                  <input
                    type="file"
                    accept="application/pdf"
                    onChange={handleUploadConvention}
                    className="hidden"
                    disabled={uploadingConvention}
                  />
                  {uploadingConvention ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent" />
                      Envoi du fichier…
                    </>
                  ) : (
                    <>
                      <Upload className="w-4 h-4" />
                      Déposer la convention signée (PDF)
                    </>
                  )}
                </label>
                <p className="text-ui-sm text-gray-500 mt-1 text-center">
                  Le fichier sera automatiquement marqué comme signé
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-ui text-[rgb(var(--c-success))] bg-[rgb(var(--c-success-bg))] p-2 rounded">
                  <CheckCircle2 className="w-4 h-4" />
                  <div className="flex-1">
                    <span className="font-medium">Convention signée reçue</span>
                    {session.convention_signed_date && (
                      <div className="flex items-center gap-2">
                        <p className="text-ui-sm text-[rgb(var(--c-success))]">
                          Le {format(new Date(session.convention_signed_date), 'dd/MM/yyyy à HH:mm', { locale: fr })}
                        </p>
                        {d.modifier && <button
                          onClick={editConventionSignedDate}
                          className="text-[rgb(var(--c-success))] hover:text-[rgb(var(--c-success))] text-ui-sm underline"
                          title="Modifier la date/heure"
                        >
                          Modifier
                        </button>}
                      </div>
                    )}
                  </div>
                </div>
                <SignatureEnLigne session={session} />
                <DepotsClient objectType="session" objectId={session.id} onChange={() => fetchSessions()} />
                {session.convention_signed_file_url ? (
                  <button
                    onClick={handleDownloadConvention}
                    className="btn btn-secondary btn-sm w-full flex items-center justify-center gap-2"
                  >
                    <Download className="w-4 h-4" />
                    Télécharger la convention signée
                  </button>
                ) : (
                  <p className="text-ui-sm text-gray-500 text-center">Réception notée, aucun scan déposé.</p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
      )}
      
      {/* Analyse du besoin */}
      <div className="card">
        <SessionNeedsAnalysis 
          session={session} 
          organization={organization}
        />
      </div>
      
      <DemandesNirSession session={session} peutEnvoyer={d.modifier} />

      <EffectifPrerequis session={session} peutModifier={d.modifier} peutFacturer={!!d.factures} />

      {/* Tabs */}
      <div id="onglets-session" aria-hidden="true" />
      <Tabs value={activeTab} onChange={setActiveTab} visible={5} tabs={[
        { id: 'overview', label: 'Stagiaires', count: sessionTrainees.length },
        ...(session.session_type === 'inter' ? [{ id: 'groupes', label: 'Groupes' }] : []),
        { id: 'presence', label: 'Présence' },
        { id: 'suivi', label: 'Évaluations' },
        { id: 'documents', label: 'Documents' },
        { id: 'funding', label: 'Financement', count: sessionFundings.length > 0 ? sessionFundings.length : null },
        ...(suiviFormatifOn && (session?.courses?.formative_enabled || formativeSummary?.sequences?.length > 0) ? [{ id: 'suivi_formatif', label: 'Suivi formatif' }] : []),
        { id: 'objectifs', label: 'Validation des objectifs' },
        { id: 'materiel', label: 'Matériel' },
        { id: 'costs', label: 'Coûts supplémentaires' },
        ...(isSST ? [{ id: 'sst_certification', label: 'Certification SST' }] : []),
        ...(session?.courses?.avis_kind ? [{ id: 'avis', label: 'Avis après formation' }] : []),
        { id: 'positionnement', label: 'Test de positionnement' },
        { id: 'scans', label: 'Scans téléversés' },
        { id: 'attendance', label: 'QR émargement' },
      ]} />

      {/* TAB: Stagiaires */}
      {/* Pilote des sessions (fonction 13) : étapes préparées pour cette session */}
      {activeTab === 'overview' && session?.id && <PiloteSession sessionId={session.id} />}
      {activeTab === 'overview' && (
        <div className="card">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="font-semibold">Stagiaires ({sessionTrainees.length})</h3>
            <div className="flex flex-wrap gap-2">
              {d.inscrire && <button onClick={() => setShowAddTrainee(true)} className="btn btn-secondary flex items-center gap-2"><UserPlus className="w-4 h-4" />Ajouter existant</button>}
              {d.creerStagiaire && <button onClick={() => { setNewTraineeForm({ ...newTraineeForm, client_id: session?.client_id || '' }); setShowNewTraineeModal(true) }} className="btn btn-secondary flex items-center gap-2"><Plus className="w-4 h-4" />Créer nouveau</button>}
            </div>
          </div>
          {sessionTrainees.length === 0 ? <p className="text-gray-500 text-center py-8">Aucun stagiaire</p> : (
            <div className="divide-y">
              {sessionTrainees.map(t => {
                const stData = session.session_trainees?.find(st => st.trainee_id === t.id)
                const hasForprevCard = stData?.forprev_card_url
                const result = stData?.result
                const hasInfoSheet = infoSheets[t.id]?.filled_at
                
                return (
                  <div key={t.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="min-w-0">
                        <p className="font-medium">{t.first_name} {t.last_name}</p>
                        <p className="text-ui text-gray-500 truncate">{t.email}</p>
                      </div>
                      {result === 'acquis' && <span className="badge badge-green text-ui-sm"> Acquis</span>}
                      {result === 'non_acquis' && <span className="badge badge-red text-ui-sm"> Non acquis</span>}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {/* Bouton fiche de renseignement */}
                      <button 
                        onClick={() => {
                          setSelectedTraineeInfo({ trainee: t, info: infoSheets[t.id] || null })
                          setShowInfoSheet(true)
                        }}
                        className={`btn btn-sm flex items-center gap-1 ${hasInfoSheet ? 'bg-[rgb(var(--c-success-bg))] text-[rgb(var(--c-success))] hover:bg-[rgb(var(--c-success-bg))]' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'}`}
                      >
                        <FileText className="w-3 h-3" />
                        {hasInfoSheet ? 'Fiche ' : 'Fiche'}
                      </button>
                      
                      {/* Bouton test de positionnement */}
                      <button 
                        onClick={async () => {
                          setLoadingPositioningTest(true)
                          try {
                            const { data, error } = await supabase.rpc('get_trainee_positioning_test', {
                              p_session_id: session.id,
                              p_trainee_id: t.id
                            })
                            
                            if (error) throw error
                            
                            setSelectedPositioningTest({ trainee: t, test: data })
                            setShowPositioningTest(true)
                          } catch (err) {
                            console.error('Erreur chargement test:', err)
                            toast.error('Erreur lors du chargement du test')
                          } finally {
                            setLoadingPositioningTest(false)
                          }
                        }}
                        className={`btn btn-sm flex items-center gap-1 ${
                          stData?.positioning_test_completed 
                            ? 'bg-[rgb(var(--c-success-bg))] text-[rgb(var(--c-success))] hover:bg-[rgb(var(--c-success-bg))]' 
                            : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                        }`}
                        disabled={loadingPositioningTest}
                      >
                        <Target className="w-3 h-3" />
                        {stData?.positioning_test_completed ? 'Test ' : 'Test'}
                      </button>
                      
                      {/* Upload carte FORPREV si session SST */}
                      {session.requires_forprev && result === 'acquis' && (
                        <>
                          {hasForprevCard ? (
                            <a 
                              href={stData.forprev_card_url} onClick={(e) => { e.preventDefault(); ouvrirFichier(stData.forprev_card_url).catch((err) => toast.error(err.message)) }} 
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="btn btn-sm bg-[rgb(var(--c-success-bg))] text-[rgb(var(--c-success))] hover:bg-[rgb(var(--c-success-bg))] flex items-center gap-1"
                            >
                              <CheckCircle className="w-3 h-3" />
                              Carte SST
                            </a>
                          ) : (
                            d.suivi && <label className="btn btn-sm bg-[rgb(var(--c-warning-bg))] text-[rgb(var(--c-warning))] hover:bg-[rgb(var(--c-warning-bg))] flex items-center gap-1 cursor-pointer">
                              <Upload className="w-3 h-3" />
                              Carte FORPREV
                              <input 
                                type="file" 
                                className="hidden" 
                                accept="image/*,.pdf"
                                onChange={(e) => handleUploadForprevCard(t.id, e.target.files?.[0])}
                              />
                            </label>
                          )}
                        </>
                      )}
                      {d.inscrire && <button onClick={() => handleRemoveTrainee(t.id)} className="text-[rgb(var(--c-danger))] hover:text-[rgb(var(--c-danger))]"><UserMinus className="w-4 h-4" /></button>}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
          
          {/* Bandeau FORPREV */}
          {session.requires_forprev && (
            <div className="mt-4 p-3 bg-[rgb(var(--c-success-bg))] border border-[rgb(var(--c-success)/0.3)] rounded-ui-sm">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-[rgb(var(--c-success))] font-medium"> Session FORPREV (SST)</span>
                  {session.forprev_done ? (
                    <span className="badge badge-green text-ui-sm"> Cartes générées</span>
                  ) : (
                    <span className="badge badge-amber text-ui-sm"> En attente</span>
                  )}
                </div>
                <a 
                  href="https://www.forprev.fr/connexion" 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="text-ui text-[rgb(var(--c-success))] hover:underline flex items-center gap-1"
                >
                  Accéder à FORPREV <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <p className="text-ui-sm text-[rgb(var(--c-success))] mt-1">
                Uploadez les cartes SST individuelles pour chaque stagiaire ayant validé la formation.
              </p>
            </div>
          )}
        </div>
      )}
      
      {/* TAB: Présence (demi-journées) */}
      {activeTab === 'presence' && (
        <RegularisationEmargements session={session} sessionTrainees={sessionTrainees} peutGerer={d.suivi} refreshKey={halfDayAttendance} />
      )}
      {activeTab === 'presence' && (
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-semibold flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-[rgb(var(--c-success))]" />
                Feuille de présence par demi-journée
              </h3>
              <p className="text-ui text-gray-500">
                Durée formation : {session?.courses?.duration_hours || 7}h = {getHalfDaysCount()} demi-journée(s)
              </p>
            </div>
            {d.suivi && sessionTrainees.length > 0 && getHalfDaysCount() > 0 && (
              <button 
                onClick={handleMarkAllPresent}
                className="btn btn-primary flex items-center gap-2"
              >
                <CheckCircle className="w-4 h-4" />
                Tous présents
              </button>
            )}
          </div>
          
          {sessionTrainees.length === 0 ? (
            <p className="text-gray-500 text-center py-8">Aucun stagiaire inscrit</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-ui">
                <thead>
                  <tr className="border-b">
                    <th className="text-left py-3 px-2 font-medium sticky left-0 bg-white">Stagiaire</th>
                    {getHalfDaysList().map((hd, idx) => (
                      <th key={idx} className="text-center py-3 px-2 font-medium min-w-[80px]">
                        <div className="flex flex-col items-center">
                          <span className="text-ui-sm text-gray-500">{format(hd.date, 'dd/MM', { locale: fr })}</span>
                          <span className="flex items-center gap-1">
                            {hd.period === 'morning' ? <Sun className="w-3 h-3 text-[rgb(var(--c-warning))]" /> : <Moon className="w-3 h-3 text-[rgb(var(--c-info))]" />}
                            {hd.label}
                          </span>
                        </div>
                      </th>
                    ))}
                    <th className="text-center py-3 px-2 font-medium">Total</th>
                    <th className="text-center py-3 px-2 font-medium">Statut</th>
                    <th className="text-center py-3 px-2 font-medium" title="Demi-journées signées par le stagiaire"></th>
                    <th className="text-center py-3 px-2 font-medium" title="Absent sur toute la session">ABS</th>
                    <th className="text-center py-3 px-2 font-medium" title="Départ Anticipé">DA</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {sessionTrainees.map(t => {
                    const status = getTraineeHalfDayStatus(t.id)
                    const stData = session.session_trainees?.find(st => st.trainee_id === t.id)
                    const hasEarlyDeparture = stData?.early_departure
                    const hasLateArrival = !!stData?.arrival_time
                    return (
                      <tr key={t.id} className={`hover:bg-gray-50 ${stData?.absent ? 'bg-gray-100 text-gray-400' : hasEarlyDeparture ? 'bg-[rgb(var(--c-danger-bg))]' : ''}`}>
                        <td className={`py-3 px-2 font-medium sticky left-0 ${hasEarlyDeparture ? 'bg-[rgb(var(--c-danger-bg))]' : 'bg-white'}`}>
                          <div className="flex items-center gap-2">
                            <span className={hasEarlyDeparture ? 'line-through text-gray-500' : ''}>
                              {t.first_name} {t.last_name?.toUpperCase()}
                            </span>
                            {hasEarlyDeparture && (
                              <span className="text-ui-sm bg-[rgb(var(--c-danger-bg))] text-[rgb(var(--c-danger))] px-2 py-0.5 rounded">Départ {(stData.departure_time || '').slice(0, 5).replace(':', 'h')}</span>
                            )}
                            {hasLateArrival && (
                              <span className="text-ui-sm bg-[rgb(var(--c-warning-bg))] text-[rgb(var(--c-warning))] px-2 py-0.5 rounded">Arrivée {stData.arrival_time.slice(0, 5).replace(':', 'h')}</span>
                            )}
                            {stData?.presence_hours != null && (hasEarlyDeparture || hasLateArrival) && (
                              <span className="text-ui-sm text-gray-500">{formatHours(stData.presence_hours)}</span>
                            )}
                          </div>
                        </td>
                        {getHalfDaysList().map((hd, idx) => {
                          const key = `${t.id}_${hd.dateStr}_${hd.period}`
                          const isPresent = halfDayAttendance[key]
                          return (
                            <td key={idx} className="text-center py-3 px-2">
                              <button
                                onClick={() => handleHalfDayChange(t.id, hd.dateStr, hd.period, !isPresent)}
                                disabled={!d.suivi}
                                className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                                  isPresent 
                                    ? 'bg-[rgb(var(--c-success))] text-white' 
                                    : 'bg-gray-200 text-gray-400 hover:bg-gray-300'
                                }`}
                              >
                                {isPresent ? <CheckCircle className="w-5 h-5" /> : <X className="w-4 h-4" />}
                              </button>
                            </td>
                          )
                        })}
                        <td className="text-center py-3 px-2">
                          <span className="font-medium">{status.present}/{status.total}</span>
                        </td>
                        <td className="text-center py-3 px-2">
                          {status.complete ? (
                            <span className="inline-flex items-center gap-1 text-[rgb(var(--c-success))] font-medium">
                              <CheckCircle className="w-4 h-4" /> 100%
                            </span>
                          ) : (
                            <span className="text-[rgb(var(--c-warning))] font-medium">{status.percentage}%</span>
                          )}
                        </td>
                        <td className="text-center py-3 px-2">
                          {(() => {
                            const { signees, total } = getSignedCount(t.id)
                            return (
                              <span className={`text-ui-sm font-medium ${signees === 0 ? 'text-gray-400' : signees >= total ? 'text-[rgb(var(--c-success))]' : 'text-[rgb(var(--c-warning))]'}`}>
                                {signees}/{total} signée{total > 1 ? 's' : ''}
                              </span>
                            )
                          })()}
                        </td>
                        <td className="text-center py-3 px-2">
                          {stData?.absent ? (
                            <button onClick={() => handleToggleAbsent(t, false)} disabled={!d.suivi}
                              className="text-ui-sm text-[rgb(var(--c-danger))] hover:text-[rgb(var(--c-danger))] underline" title={stData.absent_reason || 'Absent'}>
                              Absent
                            </button>
                          ) : (
                            d.suivi && <button onClick={() => handleToggleAbsent(t, true)}
                              className="p-1.5 text-gray-400 hover:text-[rgb(var(--c-danger))] hover:bg-[rgb(var(--c-danger-bg))] rounded transition-colors"
                              title="Noter absent sur toute la session (bloque son QR code)">
                              <UserX className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                        <td className="text-center py-3 px-2">
                          {!d.suivi ? null : (hasEarlyDeparture || hasLateArrival) ? (
                            <div className="flex flex-col items-center gap-0.5">
                              <button onClick={() => openDepartureModal(t)} className="text-ui-sm text-gray-600 hover:text-gray-900 underline">
                                Modifier
                              </button>
                              <button onClick={() => handleCancelDeparture(t)} className="text-ui-sm text-[rgb(var(--c-danger))] hover:text-[rgb(var(--c-danger))] underline">
                                Annuler
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => openDepartureModal(t)}
                              className="p-1.5 text-gray-400 hover:text-[rgb(var(--c-danger))] hover:bg-[rgb(var(--c-danger-bg))] rounded transition-colors"
                              title="Arrivée tardive ou départ anticipé"
                            >
                              <LogOut className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          
          <div className="mt-4 p-3 bg-[rgb(var(--c-info-bg))] rounded-ui-sm">
            <p className="text-ui text-[rgb(var(--c-info))]">
              <strong>Note :</strong> La présence à 100% est requise pour valider les objectifs de formation et délivrer le certificat de réalisation.
            </p>
          </div>
        </div>
      )}
      
      {/* TAB: Validation Objectifs */}
      {activeTab === 'objectifs' && (
        <div className="space-y-6">
          <div className="card">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold flex items-center gap-2">
                <Target className="w-5 h-5 text-[rgb(var(--c-info))]" />
                Validation des objectifs de formation
              </h3>
              <div className="flex gap-2">
                {d.suivi && formativeSummary?.sequences?.length > 0 && objectivesData.length > 0 && sessionTrainees.length > 0 && peutReprendre(session?.courses) && (
                  <ReprendreSuiviFormatif
                    session={session}
                    trainees={sessionTrainees}
                    objectivesData={objectivesData}
                    presenceComplete={(tid) => getTraineeHalfDayStatus(tid).complete}
                    onConfirm={handleValiderDepuisSuivi}
                  />
                )}
                {d.suivi && objectivesData.length > 0 && sessionTrainees.length > 0 && (
                  <button onClick={handleMarkAllAcquired} className="btn btn-primary flex items-center gap-2">
                    <CheckCircle className="w-4 h-4" />
                    Tous acquis
                  </button>
                )}
                {d.suivi && objectivesData.length === 0 && sessionTrainees.length > 0 && getObjectivesList().length > 0 && (
                  <button onClick={handleInitObjectives} className="btn btn-primary">
                    Initialiser les objectifs
                  </button>
                )}
              </div>
            </div>
            
            {/* Liste des objectifs de la formation */}
            <div className="mb-6 p-4 bg-gray-50 rounded-ui-sm">
              <h4 className="font-medium text-gray-700 mb-2">Objectifs de la formation :</h4>
              {getObjectivesList().length === 0 ? (
                <p className="text-gray-500 italic">Aucun objectif défini. Ajoutez-les dans la fiche formation (un par ligne).</p>
              ) : (
                <ul className="list-disc list-inside space-y-1">
                  {getObjectivesList().map((obj, idx) => (
                    <li key={idx} className="text-ui text-gray-600">{obj}</li>
                  ))}
                </ul>
              )}
            </div>
            
            {/* Grille de validation */}
            {sessionTrainees.length === 0 ? (
              <p className="text-gray-500 text-center py-8">Aucun stagiaire inscrit</p>
            ) : objectivesData.length === 0 ? (
              <p className="text-gray-500 text-center py-8">
                {getObjectivesList().length === 0 
                  ? 'Définissez d\'abord les objectifs dans la fiche formation'
                  : 'Cliquez sur "Initialiser les objectifs" pour commencer la validation'}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-ui">
                  <thead>
                    <tr className="border-b bg-gray-50">
                      <th className="text-left py-3 px-2 font-medium">Stagiaire</th>
                      {getObjectivesList().map((obj, idx) => (
                        <th key={idx} className="text-center py-3 px-2 font-medium min-w-[100px]" title={obj}>
                          Obj. {idx + 1}
                        </th>
                      ))}
                      <th className="text-center py-3 px-2 font-medium">Présence</th>
                      <th className="text-center py-3 px-2 font-medium">Résultat</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sessionTrainees.map(trainee => {
                      const objStatus = getTraineeObjectiveStatus(trainee.id)
                      const presStatus = getTraineeHalfDayStatus(trainee.id)
                      const result = traineeResults[trainee.id]
                      const hasFullPresence = presStatus.complete
                      
                      return (
                        <tr key={trainee.id} className="border-b hover:bg-gray-50">
                          <td className="py-3 px-2">
                            <div className="font-medium">{trainee.first_name} {trainee.last_name?.toUpperCase()}</div>
                            <FormativeSummary summary={formativeSummary} traineeId={trainee.id} className="mt-0.5 max-w-[260px]" />
                          </td>
                          {getObjectivesList().map((obj, idx) => {
                            const objData = objectivesData.find(o => o.trainee_id === trainee.id && o.objective_index === idx)
                            const isValidated = objData?.validated || false
                            
                            return (
                              <td key={idx} className="py-3 px-2">
                                <div className="flex flex-col items-center gap-2">
                                  <button
                                    onClick={() => hasFullPresence && handleToggleObjective(trainee.id, idx, isValidated)}
                                    disabled={!hasFullPresence || !d.suivi}
                                    className={`px-3 py-1 rounded text-ui-sm font-medium transition-colors ${
                                      !hasFullPresence
                                        ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                                        : isValidated 
                                          ? 'bg-[rgb(var(--c-success-bg))] text-[rgb(var(--c-success))] hover:bg-[rgb(var(--c-success-bg))]' 
                                          : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                                    }`}
                                    title={!hasFullPresence ? 'Présence 100% requise' : ''}
                                  >{isValidated ? 'Validé' : 'À valider'}</button>
                                  
                                  {/* Commentaire si objectif non acquis */}
                                  {!isValidated && hasFullPresence && (
                                    <textarea
                                      value={objData?.remediation_comment || ''}
                                      onChange={(e) => handleUpdateRemediationComment(trainee.id, idx, e.target.value)}
                                      disabled={!d.suivi}
                                      placeholder="Actions correctives..."
                                      className="w-full min-w-[200px] text-ui-sm px-2 py-1 border border-gray-300 rounded resize-none focus:outline-none focus:ring-1 focus:ring-[rgb(var(--c-warning)/0.3)]"
                                      rows={2}
                                      onBlur={(e) => {
                                        if (e.target.value.trim()) {
                                          toast.success('Commentaire sauvegardé', { duration: 1500 })
                                        }
                                      }}
                                    />
                                  )}
                                </div>
                              </td>
                            )
                          })}
                          <td className="text-center py-3 px-2">
                            <span className={`px-2 py-1 rounded text-ui-sm font-medium ${
                              presStatus.complete 
                                ? 'bg-[rgb(var(--c-success-bg))] text-[rgb(var(--c-success))]' 
                                : 'bg-[rgb(var(--c-warning-bg))] text-[rgb(var(--c-warning))]'
                            }`}>
                              {presStatus.present}/{presStatus.total} ({presStatus.percentage}%)
                            </span>
                          </td>
                          <td className="text-center py-3 px-2">
                            <div className="flex items-center justify-center gap-2">
                              {result === 'acquired' && (
                                <span className="px-3 py-1 rounded bg-[rgb(var(--c-success))] text-white text-ui-sm font-bold">
                                  ACQUIS
                                </span>
                              )}
                              {result === 'not_acquired' && (
                                <span className="px-3 py-1 rounded bg-[rgb(var(--c-danger))] text-white text-ui-sm font-bold">
                                  NON ACQUIS
                                </span>
                              )}
                              {!result && objStatus && (
                                <span className="text-gray-400 text-ui-sm">
                                  {objStatus.validated}/{objStatus.total} obj.
                                </span>
                              )}
                              {/* Bouton forcer le résultat */}
                              {d.suivi && <PickerMenu
                                searchable={false}
                                minWidth={170}
                                buttonClassName="text-ui-sm text-gray-500 hover:text-gray-800 px-1.5 py-0.5 rounded border border-transparent hover:border-gray-200"
                                items={[
                                  { key: 'acquired', label: 'Forcer Acquis' },
                                  { key: 'not_acquired', label: 'Forcer Non Acquis' },
                                ]}
                                onPick={it => openForceModal(trainee.id, it.key)}
                              >Forcer</PickerMenu>}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
            
            {/* Légende */}
            <div className="mt-4 pt-4 border-t text-ui text-gray-500">
              <p><strong>Règle de validation :</strong> Un stagiaire obtient le résultat "Acquis" si tous ses objectifs sont validés ET s'il a été présent à toutes les journées de formation.</p>
              <p className="mt-1 text-ui-sm"><strong> Forcer :</strong> Permet de modifier manuellement le résultat en cas d'exception (rattrapage, absence justifiée validée...).</p>
            </div>
          </div>

          {/* Test de fin de formation (quiz_attempts « final », décision de H du 28/11) */}
          {sessionTrainees.length > 0 && <TestFinSession sessionId={session.id} trainees={sessionTrainees} />}
        </div>
      )}
      
      {/* TAB: Suivi & Évaluations */}
      {activeTab === 'suivi' && (
        <div className="space-y-6">
          {/* Quiz flash en cours de formation (0425) */}
          {session?.id && <QuizFlashSession session={session} peutModifier={d.modifier} />}
          {/* Bilan des attentes en fin de formation (0413) */}
          {session?.id && <BilanAttentes sessionId={session.id} />}
          {/* Ressenti au fil de la formation (0414) */}
          {session?.id && <RessentiSession sessionId={session.id} inscrits={sessionTrainees} />}
          {/* Formation mixte : modules en ligne suivis avant la session (0452) */}
          {session?.id && <SuiviModules session={session} inscrits={sessionTrainees} />}
          {/* Satisfaction de l'entreprise (0415) */}
          {session?.id && <AvisEntrepriseSession sessionId={session.id} />}
          {/* Évaluations à chaud - qualité complet */}
          <div className="card">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="font-semibold flex items-center gap-2"><ClipboardCheck className="w-5 h-5 text-[rgb(var(--c-warning))]" />Évaluations à chaud (stagiaires)</h3>
                <p className="text-ui text-gray-500 mt-1">
                  Formation : <strong>{session.courses?.title || 'Non définie'}</strong> - Formateur : <strong>{trainer ? `${trainer.first_name} ${trainer.last_name}` : 'Non assigné'}</strong>
                </p>
              </div>
              {d.envoyer && <button
                onClick={handleSendHotEvalReminder}
                disabled={sendingHotEvalReminder}
                className="btn btn-secondary flex items-center gap-2 text-[rgb(var(--c-warning))] border-[rgb(var(--c-warning)/0.3)] hover:bg-[rgb(var(--c-warning-bg))]"
              >
                {sendingHotEvalReminder ? (
                  <><Loader2 className="w-4 h-4 animate-spin" />Envoi...</>
                ) : (
                  <><Send className="w-4 h-4" />Relancer les non-répondants</>
                )}
              </button>}
            </div>
            {sessionTraineesForEvals.length === 0 ? <p className="text-gray-500">Aucun stagiaire avec présence validée</p> : (
              <div className="space-y-4">
                {sessionTraineesForEvals.map(t => {
                  const eval_ = evaluationsData[t.id] || {}
                  const cle = `chaud:${t.id}`
                  const recue = evaluationRecue('chaud', eval_)
                  const ouvert = saisieOuverte === cle
                  const isEnabled = recue || ouvert
                  return (
                    <div key={t.id} className="border rounded-ui-sm p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <span className="font-medium">{t.first_name} {t.last_name}</span>
                        <div className="flex items-center gap-2">
                          {recue ? <EtatReponse type="chaud" row={eval_} /> : !ouvert && <span className="text-ui-sm text-gray-500">Pas encore reçue</span>}
                          {!ouvert && <BoutonReponse recue={recue} superAdmin={superAdmin} peutSaisir={d.suivi} onOuvrir={() => ouvrirSaisie(cle, eval_)} />}
                        </div>
                      </div>
                      {isEnabled && (
                        <div className="space-y-4 text-ui">
                          {/* Organisation de la formation */}
                          <div>
                            <p className="font-medium text-gray-700 mb-2 text-ui-sm uppercase">Organisation de la formation</p>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              {[
                                { key: 'q_org_documents', label: 'Communication des documents avant la formation' },
                                { key: 'q_org_accueil', label: 'Accueil sur le lieu de la formation' },
                                { key: 'q_org_locaux', label: 'Qualité des locaux (salles, signalétique)' },
                                { key: 'q_org_materiel', label: 'Adéquation des moyens matériels' },
                              ].map(item => (
                                <div key={item.key} className="flex items-center justify-between bg-gray-50 p-2 rounded">
                                  <span className="text-ui-sm text-gray-600 flex-1 mr-2">{item.label}</span>
                                  <div className="flex gap-1">
                                    {[1,2,3,4,5].map(n => (
                                      <button key={n} onClick={() => handleEvalChange(t.id, item.key, n)} disabled={!ouvert} className={`w-6 h-6 rounded text-ui-sm ${eval_[item.key] === n ? 'bg-[rgb(var(--c-warning))] text-white' : 'bg-white border hover:bg-gray-100'}`} title={['Mauvais','Passable','Moyen','Satisfaisant','Très satisfaisant'][n-1]}>{n}</button>
                                    ))}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                          
                          {/* Contenu de la formation */}
                          <div>
                            <p className="font-medium text-gray-700 mb-2 text-ui-sm uppercase">Le contenu de la formation</p>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              {[
                                { key: 'q_contenu_organisation', label: 'Organisation et déroulement' },
                                { key: 'q_contenu_supports', label: 'Qualité des supports pédagogiques' },
                                { key: 'q_contenu_duree', label: 'Durée de la formation' },
                                { key: 'q_contenu_programme', label: 'Respect du programme de formation' },
                              ].map(item => (
                                <div key={item.key} className="flex items-center justify-between bg-gray-50 p-2 rounded">
                                  <span className="text-ui-sm text-gray-600 flex-1 mr-2">{item.label}</span>
                                  <div className="flex gap-1">
                                    {[1,2,3,4,5].map(n => (
                                      <button key={n} onClick={() => handleEvalChange(t.id, item.key, n)} disabled={!ouvert} className={`w-6 h-6 rounded text-ui-sm ${eval_[item.key] === n ? 'bg-[rgb(var(--c-warning))] text-white' : 'bg-white border hover:bg-gray-100'}`} title={['Mauvais','Passable','Moyen','Satisfaisant','Très satisfaisant'][n-1]}>{n}</button>
                                    ))}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                          
                          {/* Intervention de l'animateur */}
                          <div>
                            <p className="font-medium text-gray-700 mb-2 text-ui-sm uppercase">L'intervention de l'animateur</p>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              {[
                                { key: 'q_formateur_pedagogie', label: 'La pédagogie du formateur' },
                                { key: 'q_formateur_expertise', label: 'L\'expertise du formateur (maîtrise du sujet)' },
                                { key: 'q_formateur_progression', label: 'Progression de la formation (rythme)' },
                                { key: 'q_formateur_moyens', label: 'Adéquation des moyens mis à disposition' },
                              ].map(item => (
                                <div key={item.key} className="flex items-center justify-between bg-gray-50 p-2 rounded">
                                  <span className="text-ui-sm text-gray-600 flex-1 mr-2">{item.label}</span>
                                  <div className="flex gap-1">
                                    {[1,2,3,4,5].map(n => (
                                      <button key={n} onClick={() => handleEvalChange(t.id, item.key, n)} disabled={!ouvert} className={`w-6 h-6 rounded text-ui-sm ${eval_[item.key] === n ? 'bg-[rgb(var(--c-warning))] text-white' : 'bg-white border hover:bg-gray-100'}`} title={['Mauvais','Passable','Moyen','Satisfaisant','Très satisfaisant'][n-1]}>{n}</button>
                                    ))}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                          
                          {/* Perception globale */}
                          <div>
                            <p className="font-medium text-gray-700 mb-2 text-ui-sm uppercase">Perception globale</p>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              {[
                                { key: 'q_global_adequation', label: 'Adéquation formation / métier ou secteur' },
                                { key: 'q_global_competences', label: 'Amélioration de vos connaissances' },
                              ].map(item => (
                                <div key={item.key} className="flex items-center justify-between bg-gray-50 p-2 rounded">
                                  <span className="text-ui-sm text-gray-600 flex-1 mr-2">{item.label}</span>
                                  <div className="flex gap-1">
                                    {[1,2,3,4,5].map(n => (
                                      <button key={n} onClick={() => handleEvalChange(t.id, item.key, n)} disabled={!ouvert} className={`w-6 h-6 rounded text-ui-sm ${eval_[item.key] === n ? 'bg-[rgb(var(--c-warning))] text-white' : 'bg-white border hover:bg-gray-100'}`} title={['Mauvais','Passable','Moyen','Satisfaisant','Très satisfaisant'][n-1]}>{n}</button>
                                    ))}
                                  </div>
                                </div>
                              ))}
                              <div className="flex items-center justify-between bg-gray-50 p-2 rounded">
                                <span className="text-ui-sm text-gray-600 flex-1 mr-2">Recommanderiez-vous cette formation ?</span>
                                <div className="flex gap-1">
                                  <button onClick={() => handleEvalChange(t.id, 'would_recommend', true)} disabled={!ouvert} className={`px-3 py-1 rounded text-ui-sm ${eval_.would_recommend === true ? 'bg-[rgb(var(--c-success))] text-white' : 'bg-white border'}`}>Oui</button>
                                  <button onClick={() => handleEvalChange(t.id, 'would_recommend', false)} disabled={!ouvert} className={`px-3 py-1 rounded text-ui-sm ${eval_.would_recommend === false ? 'bg-[rgb(var(--c-danger))] text-white' : 'bg-white border'}`}>Non</button>
                                </div>
                              </div>
                            </div>
                          </div>
                          
                          {/* Commentaires */}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div>
                              <label className="text-ui-sm text-gray-500">Commentaire général</label>
                              <textarea 
                                className="input text-ui mt-1" 
                                rows={2} 
                                value={eval_.comment_general || ''} 
                                onChange={(e) => handleEvalChange(t.id, 'comment_general', e.target.value)}
                                disabled={!ouvert}
                                placeholder="Remarques, suggestions..."
                              />
                            </div>
                            <div>
                              <label className="text-ui-sm text-gray-500">Projet de formation</label>
                              <textarea 
                                className="input text-ui mt-1" 
                                rows={2} 
                                value={eval_.comment_projet || ''} 
                                onChange={(e) => handleEvalChange(t.id, 'comment_projet', e.target.value)}
                                disabled={!ouvert}
                                placeholder="Besoins futurs en formation..."
                              />
                            </div>
                          </div>
                          {ouvert && <BarreReponse correction={recue} enCours={saisieEnCours} onEnregistrer={(m) => enregistrerSaisie('chaud', t.id, eval_, m)} onAnnuler={() => annulerSaisie('chaud', t.id)} onSupprimer={(m) => supprimerSaisie('chaud', t.id, m)} />}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
          
          {/* Évaluation formateur */}
          <div className="card">
            <h3 className="font-semibold mb-2 flex items-center gap-2"><Star className="w-5 h-5 text-[rgb(var(--c-warning))]" />Évaluation par le formateur</h3>
            <p className="text-ui text-gray-500 mb-4">
              Formation : <strong>{session.courses?.title || 'Non définie'}</strong> - Formateur : <strong>{trainer ? `${trainer.first_name} ${trainer.last_name}` : 'Non assigné'}</strong>
            </p>
            {!trainer ? <p className="text-gray-500">Aucun formateur assigné</p> : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {evaluationRecue('formateur', trainerEval) ? <EtatReponse type="formateur" row={trainerEval} /> : saisieOuverte !== 'formateur' && <span className="text-ui-sm text-gray-500">Pas encore reçu</span>}
                  {saisieOuverte !== 'formateur' && <BoutonReponse recue={evaluationRecue('formateur', trainerEval)} superAdmin={superAdmin} peutSaisir={d.suivi} onOuvrir={() => ouvrirSaisie('formateur', trainerEval)} />}
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  {[
                    { key: 'group_motivation', label: 'Motivation du groupe' },
                    { key: 'group_level', label: 'Niveau des stagiaires' },
                    { key: 'material_conditions', label: 'Conditions matérielles' },
                    { key: 'organization', label: 'Organisation' },
                    { key: 'documentation', label: 'Documentation fournie' },
                    { key: 'overall_score', label: 'Appréciation globale' },
                  ].map(item => (
                    <div key={item.key} className="flex items-center justify-between">
                      <span className="text-ui">{item.label}</span>
                      <div className="flex gap-1">
                        {[1,2,3,4,5].map(n => (
                          <button key={n} onClick={() => handleTrainerEvalChange(item.key, n)} disabled={saisieOuverte !== 'formateur'} className={`w-8 h-8 rounded ${trainerEval?.[item.key] === n ? 'bg-[rgb(var(--c-warning))] text-white' : 'bg-gray-100 hover:bg-gray-200'}`}>{n}</button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
                <div>
                  <label className="text-ui font-medium">Commentaires</label>
                  <textarea value={trainerEval?.comments || ''} onChange={(e) => handleTrainerEvalChange('comments', e.target.value)} disabled={saisieOuverte !== 'formateur'} className="input mt-1" rows={3} placeholder="Observations du formateur..." />
                </div>
                {saisieOuverte === 'formateur' && <BarreReponse correction={evaluationRecue('formateur', trainerEval)} enCours={saisieEnCours} onEnregistrer={(m) => enregistrerSaisie('formateur', trainer.id, trainerEval, m)} onAnnuler={() => annulerSaisie('formateur')} onSupprimer={(m) => supprimerSaisie('formateur', trainer.id, m)} />}
              </div>
            )}
          </div>
          
          {/* Évaluations à froid (0482 : délai réglé par société et par formation) */}
          <div className="card">
            <h3 className="font-semibold mb-2 flex items-center gap-2"><Clock className="w-5 h-5 text-gray-800" />Évaluations à froid</h3>
            <p className="text-ui-sm text-gray-500 mb-1">Envois et relances préparés chaque nuit au délai réglé (Qualité › Évaluations à froid), envoyés après validation ; le stagiaire répond dans son espace.</p>
            <p className="text-ui text-gray-500 mb-4">
              Formation : <strong>{session.courses?.title || 'Non définie'}</strong> - Formateur : <strong>{trainer ? `${trainer.first_name} ${trainer.last_name}` : 'Non assigné'}</strong>
            </p>
            {sessionTraineesForEvals.length === 0 ? <p className="text-gray-500">Aucun stagiaire avec présence validée</p> : (
              <div className="overflow-x-auto">
                <table className="w-full text-ui">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left py-2">Stagiaire</th>
                      <th className="text-center py-2">Envoyé</th>
                      <th className="text-center py-2">Reçu</th>
                      <th className="text-center py-2">Compétences pratiquées</th>
                      <th className="text-center py-2">Objectifs atteints</th>
                      <th className="text-center py-2">Besoins satisfaits</th>
                      <th className="text-center py-2">Amélioration travail</th>
                      <th className="text-center py-2">Recommande ?</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sessionTraineesForEvals.map(t => {
                      const coldEval = coldEvaluationsData[t.id] || {}
                      const cleFroid = `froid:${t.id}`
                      const recueFroid = evaluationRecue('froid', coldEval)
                      const ouvertFroid = saisieOuverte === cleFroid
                      const isEnabled = ouvertFroid
                      return (
                        <Fragment key={t.id}>
                        <tr className={ouvertFroid ? '' : 'border-b'}>
                          <td className="py-3 font-medium">{t.first_name} {t.last_name}</td>
                          <td className="text-center py-3">
                            <input type="checkbox" checked={!!coldEval.sent_at} onChange={(e) => handleColdEnvoi(t.id, e.target.checked)} className="w-5 h-5 text-gray-800 rounded" disabled={recueFroid || !d.suivi} title={recueFroid ? 'Réponse reçue : l\'envoi ne s\'annule plus' : undefined} />
                            {froidEnvois.filter((x) => x.trainee_id === t.id).sort((a, b) => a.rang - b.rang).map((x) => (
                              <div key={`${x.cible}-${x.rang}`} className="text-ui-sm text-gray-500 whitespace-nowrap">{x.rang === 0 ? 'Envoyé' : 'Relancé'} le {format(new Date(x.envoye_le), 'dd/MM/yy')}{x.cible === 'contact' ? ' (contact)' : ''}</div>
                            ))}
                          </td>
                          <td className="text-center py-3">
                            {recueFroid ? <EtatReponse type="froid" row={coldEval} /> : ouvertFroid ? <span className="text-ui-sm text-gray-500">Saisie en cours</span> : null}
                            {!ouvertFroid && (recueFroid || coldEval.sent_at) && <div className="mt-1 flex justify-center"><BoutonReponse recue={recueFroid} superAdmin={superAdmin} peutSaisir={d.suivi} onOuvrir={() => ouvrirSaisie(cleFroid, coldEval)} /></div>}
                          </td>
                          <td className="text-center py-3">
                            <div className="flex items-center justify-center gap-1">
                              <button onClick={() => handleColdEvalChange(t.id, 'skills_applied', 5)} className={`px-2 py-1 rounded text-ui-sm ${coldEval.skills_applied === 5 ? 'bg-[rgb(var(--c-success))] text-white' : 'bg-gray-100'}`} disabled={!isEnabled || !d.suivi}>Oui</button>
                              <button onClick={() => handleColdEvalChange(t.id, 'skills_applied', 1)} className={`px-2 py-1 rounded text-ui-sm ${coldEval.skills_applied === 1 ? 'bg-[rgb(var(--c-danger))] text-white' : 'bg-gray-100'}`} disabled={!isEnabled || !d.suivi}>Non</button>
                            </div>
                          </td>
                          <td className="text-center py-3">
                            <div className="flex items-center justify-center gap-1">
                              <button onClick={() => handleColdEvalChange(t.id, 'objectives_met', 5)} className={`px-2 py-1 rounded text-ui-sm ${coldEval.objectives_met === 5 ? 'bg-[rgb(var(--c-success))] text-white' : 'bg-gray-100'}`} disabled={!isEnabled || !d.suivi}>Oui</button>
                              <button onClick={() => handleColdEvalChange(t.id, 'objectives_met', 1)} className={`px-2 py-1 rounded text-ui-sm ${coldEval.objectives_met === 1 ? 'bg-[rgb(var(--c-danger))] text-white' : 'bg-gray-100'}`} disabled={!isEnabled || !d.suivi}>Non</button>
                            </div>
                          </td>
                          <td className="text-center py-3">
                            <div className="flex items-center justify-center gap-1">
                              <button onClick={() => handleColdEvalChange(t.id, 'knowledge_retained', 5)} className={`px-2 py-1 rounded text-ui-sm ${coldEval.knowledge_retained === 5 ? 'bg-[rgb(var(--c-success))] text-white' : 'bg-gray-100'}`} disabled={!isEnabled || !d.suivi}>Oui</button>
                              <button onClick={() => handleColdEvalChange(t.id, 'knowledge_retained', 1)} className={`px-2 py-1 rounded text-ui-sm ${coldEval.knowledge_retained === 1 ? 'bg-[rgb(var(--c-danger))] text-white' : 'bg-gray-100'}`} disabled={!isEnabled || !d.suivi}>Non</button>
                            </div>
                          </td>
                          <td className="text-center py-3">
                            <div className="flex items-center justify-center gap-1">
                              <button onClick={() => handleColdEvalChange(t.id, 'job_impact', 5)} className={`px-2 py-1 rounded text-ui-sm ${coldEval.job_impact === 5 ? 'bg-[rgb(var(--c-success))] text-white' : 'bg-gray-100'}`} disabled={!isEnabled || !d.suivi}>Oui</button>
                              <button onClick={() => handleColdEvalChange(t.id, 'job_impact', 1)} className={`px-2 py-1 rounded text-ui-sm ${coldEval.job_impact === 1 ? 'bg-[rgb(var(--c-danger))] text-white' : 'bg-gray-100'}`} disabled={!isEnabled || !d.suivi}>Non</button>
                            </div>
                          </td>
                          <td className="text-center py-3">
                            <div className="flex items-center justify-center gap-1">
                              <button onClick={() => handleColdEvalChange(t.id, 'would_recommend', true)} className={`px-2 py-1 rounded text-ui-sm ${coldEval.would_recommend === true ? 'bg-[rgb(var(--c-success))] text-white' : 'bg-gray-100'}`} disabled={!isEnabled || !d.suivi}>Oui</button>
                              <button onClick={() => handleColdEvalChange(t.id, 'would_recommend', false)} className={`px-2 py-1 rounded text-ui-sm ${coldEval.would_recommend === false ? 'bg-[rgb(var(--c-danger))] text-white' : 'bg-gray-100'}`} disabled={!isEnabled || !d.suivi}>Non</button>
                            </div>
                          </td>
                        </tr>
                        {ouvertFroid && (
                          <tr className="border-b"><td colSpan={8} className="pb-3">
                            <BarreReponse correction={recueFroid} enCours={saisieEnCours} onEnregistrer={(m) => enregistrerSaisie('froid', t.id, coldEval, m)} onAnnuler={() => annulerSaisie('froid', t.id)} onSupprimer={(m) => supprimerSaisie('froid', t.id, m)} />
                          </td></tr>
                        )}
                        </Fragment>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
      
      {/* TAB: Matériel */}
      {activeTab === 'materiel' && (
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-semibold flex items-center gap-2">
                 Checklist Matériel
              </h3>
              <p className="text-ui text-gray-500">
                {sessionTrainees.length} stagiaire(s) inscrit(s) - quantités calculées automatiquement
              </p>
            </div>
            <div className="flex gap-2">
              {d.preparer && <button
                onClick={generateEquipmentFromCourse}
                className="btn btn-secondary flex items-center gap-2"
              >
                 Recalculer depuis formation
              </button>}
              {d.preparer && <button
                onClick={() => setShowAddEquipmentModal(true)}
                className="btn btn-primary flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />Ajouter
              </button>}
            </div>
          </div>
          
          {sessionEquipment.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <p className="mb-4">Aucun matériel configuré pour cette session.</p>
              {d.preparer && <button
                onClick={generateEquipmentFromCourse}
                className="btn btn-primary"
              >
                Générer depuis la formation
              </button>}
            </div>
          ) : (
            <div className="space-y-2">
              {/* Statistiques */}
              <div className="flex gap-4 mb-4 p-3 bg-gray-50 rounded-ui-sm">
                <div className="text-center">
                  <p className="text-2xl font-bold text-gray-800">{sessionEquipment.length}</p>
                  <p className="text-ui-sm text-gray-500">Équipements</p>
                </div>
                <div className="text-center">
                  <p className="text-2xl font-bold text-[rgb(var(--c-success))]">
                    {sessionEquipment.filter(e => e.is_prepared).length}
                  </p>
                  <p className="text-ui-sm text-gray-500">Préparés</p>
                </div>
                <div className="text-center">
                  <p className="text-2xl font-bold text-[rgb(var(--c-warning))]">
                    {sessionEquipment.filter(e => !e.is_prepared).length}
                  </p>
                  <p className="text-ui-sm text-gray-500">Restants</p>
                </div>
              </div>
              
              {/* Liste du matériel */}
              <div className="border rounded-ui-sm overflow-hidden">
                <table className="w-full text-ui">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="text-left p-3">Équipement</th>
                      <th className="text-center p-3 w-24">Quantité</th>
                      <th className="text-center p-3 w-32">Préparé</th>
                      <th className="text-center p-3 w-20">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {sessionEquipment.map(eq => (
                      <tr key={eq.id} className={eq.is_prepared ? 'bg-[rgb(var(--c-success-bg))]' : ''}>
                        <td className="p-3">
                          <div className="flex items-center gap-2">
                            <span className="font-medium">{eq.equipment_catalog?.name}</span>
                            {eq.equipment_catalog?.is_consumable && (
                              <span className="text-ui-sm bg-[rgb(var(--c-warning-bg))] text-[rgb(var(--c-warning))] px-1.5 py-0.5 rounded">Conso.</span>
                            )}
                          </div>
                          <p className="text-ui-sm text-gray-500">
                            {eq.equipment_catalog?.ratio_per_persons 
                              ? `1 pour ${eq.equipment_catalog.ratio_per_persons} pers.`
                              : '1 par session'}
                          </p>
                          {eq.is_prepared && eq.prepared_by && (
                            <p className="text-ui-sm text-[rgb(var(--c-success))] mt-0.5">
                               par {eq.prepared_by.split('@')[0]} le {format(new Date(eq.prepared_at), 'dd/MM HH:mm')}
                            </p>
                          )}
                        </td>
                        <td className="p-3 text-center">
                          <span className="font-bold text-lg">{eq.quantity_required}</span>
                        </td>
                        <td className="p-3 text-center">
                          <button
                            onClick={() => toggleEquipmentPrepared(eq.id, !eq.is_prepared)}
                            disabled={!d.preparer}
                            className={`px-4 py-2 rounded-ui-sm font-medium transition-colors ${
                              eq.is_prepared 
                                ? 'bg-[rgb(var(--c-success))] text-white hover:bg-[rgb(var(--c-success))]' 
                                : 'bg-gray-200 text-gray-600 hover:bg-gray-300'
                            }`}
                          >
                            {eq.is_prepared ? ' Préparé' : 'À préparer'}
                          </button>
                        </td>
                        <td className="p-3 text-center">
                          {d.preparer && <button
                            onClick={async () => {
                              if (await confirmer('Retirer cet équipement ?')) {
                                removeEquipmentFromSession(eq.id)
                              }
                            }}
                            className="p-1 text-[rgb(var(--c-danger))] hover:bg-[rgb(var(--c-danger-bg))] rounded"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              
              {/* Bouton tout marquer préparé */}
              {d.preparer && sessionEquipment.some(e => !e.is_prepared) && (
                <button
                  onClick={async () => {
                    const now = new Date().toISOString()
                    const aPreparer = sessionEquipment.filter(e => !e.is_prepared)
                    const { error } = await enregistrer(supabase.from('session_equipment')
                      .update({ is_prepared: true, prepared_by: user?.email, prepared_at: now })
                      .in('id', aPreparer.map(e => e.id)), { attendu: aPreparer.length })
                    await loadSessionEquipment(session.id)
                    if (error) toast.error(error.message)
                    else toast.success('Tout le matériel marqué comme préparé')
                  }}
                  className="btn btn-secondary w-full"
                >
                   Tout marquer comme préparé
                </button>
              )}
            </div>
          )}
          
          {/* Modal ajouter équipement */}
          {showAddEquipmentModal && (
            <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
              <div className="bg-white rounded-ui-sm shadow-md max-w-md w-full mx-4 max-h-[80vh] overflow-hidden">
                <div className="p-4 border-b flex items-center justify-between">
                  <h3 className="font-semibold">Ajouter un équipement</h3>
                  <button onClick={() => setShowAddEquipmentModal(false)}>
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="p-4 max-h-96 overflow-y-auto">
                  {Object.entries(
                    equipmentCatalog.reduce((acc, eq) => {
                      if (!acc[eq.theme]) acc[eq.theme] = []
                      acc[eq.theme].push(eq)
                      return acc
                    }, {})
                  ).map(([theme, items]) => (
                    <div key={theme} className="mb-4">
                      <p className="text-ui-sm font-semibold text-gray-500 uppercase mb-2">{theme}</p>
                      <div className="space-y-1">
                        {items.map(eq => {
                          const alreadyAdded = sessionEquipment.some(se => se.equipment_id === eq.id)
                          return (
                            <button
                              key={eq.id}
                              onClick={() => !alreadyAdded && addEquipmentToSession(eq.id)}
                              disabled={alreadyAdded}
                              className={`w-full text-left p-2 rounded ${
                                alreadyAdded 
                                  ? 'bg-gray-100 text-gray-400 cursor-not-allowed' 
                                  : 'hover:bg-[rgb(var(--c-info-bg))] cursor-pointer'
                              }`}
                            >
                              <span className="text-ui">{eq.name}</span>
                              {alreadyAdded && <span className="text-ui-sm ml-2">(déjà ajouté)</span>}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
      
      {/* TAB: Coûts supplémentaires */}
      {activeTab === 'costs' && (
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-semibold">Coûts supplémentaires</h3>
              <p className="text-ui text-gray-500">Frais additionnels à inclure dans la convention</p>
            </div>
            {d.couts && <button
              onClick={() => setShowAddCost(true)} 
              className="btn btn-primary flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />Ajouter un coût
            </button>}
          </div>
          
          {sessionCosts.length === 0 ? (
            <p className="text-gray-500 text-center py-8">Aucun coût supplémentaire</p>
          ) : (
            <div className="space-y-3">
              <table className="w-full text-ui">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="text-left py-2 px-3 font-medium">Type</th>
                    <th className="text-left py-2 px-3 font-medium">Libellé</th>
                    <th className="text-right py-2 px-3 font-medium">Montant</th>
                    <th className="text-center py-2 px-3 font-medium">Par stagiaire</th>
                    <th className="text-right py-2 px-3 font-medium">Total</th>
                    <th className="w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {sessionCosts.map(cost => {
                    const typeLabel = costTypes.find(t => t.value === cost.cost_type)?.label || cost.cost_type
                    const totalAmount = cost.per_trainee 
                      ? parseFloat(cost.amount) * (sessionTrainees.length || 1)
                      : parseFloat(cost.amount)
                    return (
                      <tr key={cost.id}>
                        <td className="py-2 px-3">
                          <span className="text-ui-sm bg-gray-100 text-gray-700 px-2 py-1 rounded">{typeLabel.split(' ')[0]}</span>
                        </td>
                        <td className="py-2 px-3">
                          <div className="font-medium">{cost.label}</div>
                          {cost.notes && <div className="text-ui-sm text-gray-500">{cost.notes}</div>}
                        </td>
                        <td className="py-2 px-3 text-right">{money(parseFloat(cost.amount))}</td>
                        <td className="py-2 px-3 text-center">
                          {cost.per_trainee ? (
                            <span className="text-ui-sm bg-[rgb(var(--c-info-bg))] text-[rgb(var(--c-info))] px-2 py-1 rounded">
                              × {sessionTrainees.length} stagiaire{sessionTrainees.length > 1 ? 's' : ''}
                            </span>
                          ) : (
                            <span className="text-gray-400">-</span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right font-medium">{money(totalAmount)}</td>
                        <td className="py-2 px-3">
                          {d.couts && <button
                            onClick={() => handleDeleteCost(cost.id)}
                            className="text-[rgb(var(--c-danger))] hover:text-[rgb(var(--c-danger))]"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
                <tfoot className="bg-gray-50">
                  <tr>
                    <td colSpan="4" className="py-2 px-3 text-right font-semibold">Total coûts supplémentaires</td>
                    <td className="py-2 px-3 text-right font-bold text-primary-600">{money(calculateTotalCosts())}</td>
                    <td></td>
                  </tr>
                </tfoot>
              </table>
              
              <div className="bg-[rgb(var(--c-info-bg))] border border-[rgb(var(--c-info)/0.3)] rounded-ui-sm p-3 text-ui">
                <p className="text-[rgb(var(--c-info))]">
                   Ces coûts seront ajoutés au prix de la formation dans la convention.
                  {session?.total_price && (
                    <span className="block mt-1 font-medium">
                      Total convention : {money(parseFloat(session.total_price || 0) + calculateTotalCosts())} HT
                    </span>
                  )}
                </p>
              </div>
            </div>
          )}
          
          {/* Modal ajout coût */}
          {showAddCost && (
            <div className="fixed inset-0 z-50 overflow-y-auto">
              <div className="fixed inset-0 bg-black/50" onClick={() => setShowAddCost(false)} />
              <div className="relative min-h-full flex items-center justify-center p-4">
                <div className="relative bg-white rounded-ui shadow-md w-full max-w-md">
                  <div className="flex items-center justify-between p-4 border-b">
                    <h3 className="text-lg font-semibold">Ajouter un coût</h3>
                    <button onClick={() => setShowAddCost(false)}><X className="w-5 h-5" /></button>
                  </div>
                  <div className="p-4 space-y-4">
                    <div>
                      <label className="label">Type de coût</label>
                      <select 
                        className="input" 
                        value={costForm.cost_type}
                        onChange={(e) => setCostForm({ ...costForm, cost_type: e.target.value })}
                      >
                        {costTypes.map(t => (
                          <option key={t.value} value={t.value}>{t.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="label">Libellé *</label>
                      <input 
                        type="text" 
                        className="input" 
                        placeholder="Ex: Location extincteurs"
                        value={costForm.label}
                        onChange={(e) => setCostForm({ ...costForm, label: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="label">Montant HT (€) *</label>
                      <input 
                        type="number" 
                        className="input" 
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        value={costForm.amount}
                        onChange={(e) => setCostForm({ ...costForm, amount: e.target.value })}
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <input 
                        type="checkbox" 
                        id="per_trainee" 
                        checked={costForm.per_trainee}
                        onChange={(e) => setCostForm({ ...costForm, per_trainee: e.target.checked })}
                        className="w-4 h-4 rounded border-gray-300"
                      />
                      <label htmlFor="per_trainee" className="text-ui">
                        Multiplier par le nombre de stagiaires ({sessionTrainees.length})
                      </label>
                    </div>
                    {costForm.per_trainee && costForm.amount && (
                      <p className="text-ui text-[rgb(var(--c-info))] bg-[rgb(var(--c-info-bg))] p-2 rounded">
                        Total calculé : {money(parseFloat(costForm.amount) * sessionTrainees.length)}
                      </p>
                    )}
                    <div>
                      <label className="label">Notes (optionnel)</label>
                      <textarea 
                        className="input" 
                        rows="2"
                        placeholder="Détails supplémentaires..."
                        value={costForm.notes}
                        onChange={(e) => setCostForm({ ...costForm, notes: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 p-4 border-t">
                    <button onClick={() => setShowAddCost(false)} className="btn btn-secondary">Annuler</button>
                    <button onClick={handleAddCost} className="btn btn-primary">Ajouter</button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
      
      {/* TAB: Financement multi-financeurs */}
      {activeTab === 'groupes' && session.session_type === 'inter' && (
        <SessionGroupes session={session} peutModifier={d.modifier} onGroupes={setGroupesConvention} />
      )}

      {activeTab === 'funding' && (
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-semibold">Financement de la session</h3>
              <p className="text-ui text-gray-500">Répartition entre financeurs (OPCO, entreprise, CPF…)</p>
            </div>
            {d.modifier && <button
              onClick={() => { resetFundingForm(); setShowAddFunding(true) }} 
              className="btn btn-primary flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />Ajouter un financeur
            </button>}
          </div>

          {/* Barre de couverture. Aucun financeur extérieur prévu (financement « aucun », non choisi ou « direct ») et aucun
              financeur saisi : pas de barre orange à 0 % qui inquiète pour rien (A11, 07/11) */}
          {sessionFundings.length === 0 && sansFinanceurPrevu(session.funding_type) ? (
            <p className="mb-5 p-4 rounded-ui-sm border bg-gray-50 text-ui text-gray-700">
              Aucun financeur extérieur prévu (OPCO, CPF...).{d.modifier ? ' Ajoutez-en un seulement si un organisme prend en charge tout ou partie du prix.' : ''}
            </p>
          ) : (() => {
            const totalHT = getSessionTotalHT()
            const fundingTotal = getFundingTotal()
            const coverage = getFundingCoverage()
            const diff = totalHT - fundingTotal
            const isOver = fundingTotal > totalHT
            const isExact = Math.abs(diff) < 0.01
            return (
              <div className="mb-5 p-4 rounded-ui-sm border bg-gray-50">
                <div className="flex items-center justify-between text-ui mb-2">
                  <span className="font-medium">Couverture financière</span>
                  <span className={`font-bold ${isExact ? 'text-[rgb(var(--c-success))]' : isOver ? 'text-[rgb(var(--c-danger))]' : 'text-[rgb(var(--c-warning))]'}`}>
                    {money(fundingTotal)} sur {money(totalHT)} HT ({coverage} %)
                  </span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-3">
                  <div 
                    className={`h-3 rounded-full transition-all ${isExact ? 'bg-[rgb(var(--c-success))]' : isOver ? 'bg-[rgb(var(--c-danger))]' : coverage >= 80 ? 'bg-[rgb(var(--c-warning))]' : 'bg-[rgb(var(--c-warning))]'}`}
                    style={{ width: `${Math.min(coverage, 100)}%` }}
                  />
                </div>
                {!isExact && (
                  <p className={`text-ui-sm mt-1 ${isOver ? 'text-[rgb(var(--c-danger))]' : 'text-[rgb(var(--c-warning))]'}`}>
                    {isOver 
                      ? ` Surfinancement de ${money(fundingTotal - totalHT)}` 
                      : ` Reste à financer : ${money(diff)} HT`}
                  </p>
                )}
                {isExact && sessionFundings.length > 0 && (
                  <p className="text-ui-sm mt-1 text-[rgb(var(--c-success))]"> Financement complet</p>
                )}
              </div>
            )
          })()}

          {/* Liste des financeurs */}
          {sessionFundings.length === 0 ? (
            !sansFinanceurPrevu(session.funding_type) && <p className="text-gray-500 text-center py-8">Aucun financement renseigné.{d.modifier ? ' Cliquez sur « Ajouter un financeur » pour commencer.' : ''}</p>
          ) : (
            <div className="space-y-3">
              <table className="w-full text-ui">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="text-left py-2 px-3 font-medium">Type</th>
                    <th className="text-left py-2 px-3 font-medium">Financeur</th>
                    <th className="text-right py-2 px-3 font-medium">Montant HT</th>
                    <th className="text-center py-2 px-3 font-medium">%</th>
                    <th className="text-left py-2 px-3 font-medium">N° dossier</th>
                    <th className="text-center py-2 px-3 font-medium">Statut</th>
                    <th className="text-center py-2 px-3 font-medium">Facture</th>
                    <th className="w-20"></th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {sessionFundings.map(funding => {
                    const typeInfo = FUNDER_TYPES.find(t => t.value === funding.funder_type) || FUNDER_TYPES[6]
                    const statusColors = {
                      pending: 'bg-[rgb(var(--c-warning-bg))] text-[rgb(var(--c-warning))]',
                      invoiced: 'bg-[rgb(var(--c-info-bg))] text-[rgb(var(--c-info))]',
                      paid: 'bg-[rgb(var(--c-success-bg))] text-[rgb(var(--c-success))]',
                      refused: 'bg-[rgb(var(--c-danger-bg))] text-[rgb(var(--c-danger))]',
                      cancelled: 'bg-gray-100 text-gray-500',
                    }
                    const statusLabelsF = {
                      pending: 'En attente',
                      invoiced: 'Facturé',
                      paid: 'Payé',
                      refused: 'Refusé',
                      cancelled: 'Annulé',
                    }
                    return (
                      <tr key={funding.id} className="hover:bg-gray-50">
                        <td className="py-2 px-3">
                          <span className="badge badge-neutral">
                            {typeInfo.label}
                          </span>
                        </td>
                        <td className="py-2 px-3">
                          <div className="font-medium">{funding.funder_name}</div>
                          {funding.funder_siret && <div className="text-ui-sm text-gray-400">SIRET: {funding.funder_siret}</div>}
                          {funding.funder_contact_email && <div className="text-ui-sm text-gray-400">{funding.funder_contact_email}</div>}
                        </td>
                        <td className="py-2 px-3 text-right font-medium">{money(parseFloat(funding.amount_ht))}</td>
                        <td className="py-2 px-3 text-center text-gray-500">{funding.percentage ? `${funding.percentage} %` : '-'}</td>
                        <td className="py-2 px-3">
                          {funding.dossier_number ? (
                            <span className="text-ui-sm bg-gray-100 px-2 py-1 rounded">{funding.dossier_number}</span>
                          ) : <span className="text-gray-400">-</span>}
                        </td>
                        <td className="py-2 px-3 text-center">
                          <select
                            value={funding.status}
                            onChange={(e) => handleFundingStatus(funding.id, e.target.value)}
                            disabled={!d.modifier}
                            className={`text-ui-sm px-2 py-1 rounded-full border-0 cursor-pointer ${statusColors[funding.status] || ''}`}
                          >
                            <option value="pending">En attente</option>
                            <option value="invoiced">Facturé</option>
                            <option value="paid">Payé</option>
                            <option value="refused">Refusé</option>
                            <option value="cancelled">Annulé</option>
                          </select>
                        </td>
                        <td className="py-2 px-3 text-center">
                          {funding.invoice_id ? (
                            <Link to={`/factures?open=${funding.invoice_id}`} className="text-ui-sm text-[rgb(var(--c-info))] hover:underline flex items-center justify-center gap-1">
                              <Receipt className="w-3 h-3" /> Voir
                            </Link>
                          ) : (
                            d.factures && <button
                              onClick={() => handleGenerateFundingInvoice(funding)}
                              className="text-ui-sm text-primary-600 hover:text-primary-800 flex items-center justify-center gap-1"
                            >
                              <FileText className="w-3 h-3" /> Facturer
                            </button>
                          )}
                        </td>
                        <td className="py-2 px-3">
                          <div className="flex items-center gap-1 justify-end">
                            {d.modifier && <button onClick={() => handleEditFunding(funding)} className="p-1 text-gray-400 hover:text-[rgb(var(--c-info))]" title="Modifier">
                              <Edit className="w-4 h-4" />
                            </button>}
                            {d.modifier && <button onClick={() => handleDeleteFunding(funding.id)} className="p-1 text-gray-400 hover:text-[rgb(var(--c-danger))]" title="Supprimer">
                              <Trash2 className="w-4 h-4" />
                            </button>}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
                <tfoot className="bg-gray-50">
                  <tr>
                    <td colSpan="2" className="py-2 px-3 text-right font-semibold">Total financements</td>
                    <td className="py-2 px-3 text-right font-bold text-primary-600">{money(getFundingTotal())}</td>
                    <td className="py-2 px-3 text-center font-bold text-primary-600">{getFundingCoverage()} %</td>
                    <td colSpan="4"></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}

          {/* Quick action : pré-remplir avec le client de la session */}
          {d.modifier && sessionFundings.length === 0 && session?.client_id && (
            <div className="mt-4 flex gap-2 justify-center">
              <button
                onClick={() => {
                  const client = clients.find(c => c.id === session.client_id)
                  if (client) {
                    setFundingForm(prev => ({
                      ...prev,
                      funder_type: 'entreprise',
                      funder_name: client.name,
                      funder_client_id: client.id,
                      funder_siret: client.siret || '',
                      funder_address: [client.address, client.postal_code, client.city].filter(Boolean).join(', '),
                      funder_contact_email: client.contact_email || '',
                      amount_ht: getSessionTotalHT().toFixed(2)
                    }))
                    setShowAddFunding(true)
                  }
                }}
                className="text-ui text-[rgb(var(--c-info))] hover:text-[rgb(var(--c-info))] underline"
              >
                 Pré-remplir avec le client de la session (100%)
              </button>
            </div>
          )}

          {/* Modal ajout/modification financeur */}
          {showAddFunding && (
            <div className="fixed inset-0 z-50 overflow-y-auto">
              <div className="fixed inset-0 bg-black/50" onClick={() => { setShowAddFunding(false); resetFundingForm() }} />
              <div className="relative min-h-full flex items-center justify-center p-4">
                <div className="relative bg-white rounded-ui shadow-md w-full max-w-lg">
                  <div className="flex items-center justify-between p-4 border-b">
                    <h3 className="text-lg font-semibold">
                      {editingFunding ? 'Modifier le financement' : 'Ajouter un financeur'}
                    </h3>
                    <button onClick={() => { setShowAddFunding(false); resetFundingForm() }}><X className="w-5 h-5" /></button>
                  </div>
                  <div className="p-4 space-y-4 max-h-[70vh] overflow-y-auto">
                    {/* Type */}
                    <div>
                      <label className="label">Type de financeur *</label>
                      <select
                        className="input"
                        value={fundingForm.funder_type}
                        onChange={(e) => setFundingForm({ ...fundingForm, funder_type: e.target.value })}
                      >
                        {FUNDER_TYPES.map(t => (
                          <option key={t.value} value={t.value}>{t.label}</option>
                        ))}
                      </select>
                    </div>

                    {/* Lier à un client existant */}
                    {(fundingForm.funder_type === 'opco' || fundingForm.funder_type === 'entreprise') && (
                      <div>
                        <label className="label">Lier à un client existant (optionnel)</label>
                        <SearchSelect
                          value={fundingForm.funder_client_id}
                          onChange={(v) => handlePrefillClientFunding(v)}
                          options={clientOptions(clients)}
                          emptyLabel="- Saisie manuelle -" searchPlaceholder="Nom, ville, SIRET..." aria-label="Financeur" />
                      </div>
                    )}

                    {/* Nom */}
                    <div>
                      <label className="label">Nom du financeur *</label>
                      <input
                        type="text"
                        className="input"
                        placeholder="Ex: OPCO EP, AKTO, Uniformation..."
                        value={fundingForm.funder_name}
                        onChange={(e) => setFundingForm({ ...fundingForm, funder_name: e.target.value })}
                      />
                    </div>

                    {/* Montant : switch % / HT */}
                    <div className="border rounded-ui-sm p-3 bg-gray-50">
                      <div className="flex items-center gap-3 mb-2">
                        <label className="label mb-0">Mode de saisie :</label>
                        <button
                          type="button"
                          onClick={() => setFundingForm({ ...fundingForm, use_percentage: false })}
                          className={`text-ui-sm px-3 py-1 rounded-full ${!fundingForm.use_percentage ? 'bg-primary-600 text-white' : 'bg-gray-200 text-gray-600'}`}
                        >
                          Montant HT
                        </button>
                        <button
                          type="button"
                          onClick={() => setFundingForm({ ...fundingForm, use_percentage: true })}
                          className={`text-ui-sm px-3 py-1 rounded-full ${fundingForm.use_percentage ? 'bg-primary-600 text-white' : 'bg-gray-200 text-gray-600'}`}
                        >
                          Pourcentage
                        </button>
                      </div>
                      {fundingForm.use_percentage ? (
                        <div>
                          <label className="label">Pourcentage du total session *</label>
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              className="input"
                              step="0.01"
                              min="0"
                              max="100"
                              placeholder="50"
                              value={fundingForm.percentage}
                              onChange={(e) => {
                                const pct = e.target.value
                                const totalHT = getSessionTotalHT()
                                setFundingForm({ ...fundingForm, percentage: pct, amount_ht: totalHT > 0 ? (totalHT * parseFloat(pct || 0) / 100).toFixed(2) : '' })
                              }}
                            />
                            <span className="text-ui text-gray-500">%</span>
                          </div>
                          {fundingForm.percentage && getSessionTotalHT() > 0 && (
                            <p className="text-ui-sm text-[rgb(var(--c-info))] mt-1">
                              = {money(getSessionTotalHT() * parseFloat(fundingForm.percentage) / 100)} HT
                            </p>
                          )}
                        </div>
                      ) : (
                        <div>
                          <label className="label">Montant HT (€) *</label>
                          <input
                            type="number"
                            className="input"
                            step="0.01"
                            min="0"
                            placeholder="0.00"
                            value={fundingForm.amount_ht}
                            onChange={(e) => {
                              const amt = e.target.value
                              const totalHT = getSessionTotalHT()
                              setFundingForm({ ...fundingForm, amount_ht: amt, percentage: totalHT > 0 ? (parseFloat(amt || 0) / totalHT * 100).toFixed(2) : '' })
                            }}
                          />
                          {fundingForm.amount_ht && getSessionTotalHT() > 0 && (
                            <p className="text-ui-sm text-[rgb(var(--c-info))] mt-1">
                              = {(parseFloat(fundingForm.amount_ht) / getSessionTotalHT() * 100).toFixed(1)}% du total session
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    {/* N° dossier */}
                    {(fundingForm.funder_type === 'opco' || fundingForm.funder_type === 'cpf' || fundingForm.funder_type === 'pole_emploi') && (
                      <div>
                        <label className="label">N° de dossier</label>
                        <input
                          type="text"
                          className="input"
                          placeholder="Référence dossier OPCO / CPF..."
                          value={fundingForm.dossier_number}
                          onChange={(e) => setFundingForm({ ...fundingForm, dossier_number: e.target.value })}
                        />
                      </div>
                    )}

                    {/* Accord de financement OPCO (0368) */}
                    {fundingForm.funder_type === 'opco' && (() => {
                      const opco = clients.find(c => c.id === fundingForm.funder_client_id)
                      const fin = opco?.opco_subrogation_end
                      const alerte = fundingForm.subrogation && fin && (fundingForm.agreement_date || '') >= fin
                      return (
                        <div className="grid gap-3">
                          <div>
                            <label className="label">Date de l'accord</label>
                            <input type="date" className="input" value={fundingForm.agreement_date || ''} onChange={(e) => setFundingForm({ ...fundingForm, agreement_date: e.target.value })} />
                          </div>
                          <label className="flex items-start gap-2">
                            <input type="checkbox" className="mt-1" checked={!!fundingForm.subrogation} onChange={(e) => setFundingForm({ ...fundingForm, subrogation: e.target.checked })} />
                            <span>
                              <span className="font-medium">Subrogation de paiement</span>
                              <span className="block text-ui-sm text-gray-500">À cocher seulement si l'accord la prévoit : la plupart des OPCO l'ont supprimée pour les dossiers engagés depuis le 01/10/2026. Sans subrogation, l'entreprise est facturée TTC et l'OPCO la rembourse.</span>
                            </span>
                          </label>
                          {alerte && <p className="text-ui-sm text-[rgb(var(--c-warning))]">{opco.name} n'accepte plus la subrogation pour les accords datés du {new Date(fin).toLocaleDateString('fr-FR')} ou après : vérifiez l'accord.</p>}
                          <div>
                            <label className="label">Pièces exigées par l'OPCO</label>
                            <input type="text" className="input" placeholder="Certificat de réalisation, émargements..." value={fundingForm.required_documents || ''} onChange={(e) => setFundingForm({ ...fundingForm, required_documents: e.target.value })} />
                          </div>
                        </div>
                      )
                    })()}

                    {/* Infos contact facturation */}
                    <details className="border rounded-ui-sm">
                      <summary className="p-3 cursor-pointer text-ui font-medium text-gray-600 hover:text-gray-800">
                         Coordonnées de facturation (optionnel)
                      </summary>
                      <div className="p-3 pt-0 space-y-3">
                        <div>
                          <label className="label">SIRET</label>
                          <input type="text" className="input" value={fundingForm.funder_siret} onChange={(e) => setFundingForm({ ...fundingForm, funder_siret: e.target.value })} placeholder="N° SIRET" />
                        </div>
                        <div>
                          <label className="label">Nom du contact</label>
                          <input type="text" className="input" value={fundingForm.funder_contact_name} onChange={(e) => setFundingForm({ ...fundingForm, funder_contact_name: e.target.value })} placeholder="Nom du contact" />
                        </div>
                        <div>
                          <label className="label">Email de facturation</label>
                          <input type="email" className="input" value={fundingForm.funder_contact_email} onChange={(e) => setFundingForm({ ...fundingForm, funder_contact_email: e.target.value })} placeholder="email@opco.fr" />
                        </div>
                        <div>
                          <label className="label">Adresse</label>
                          <input type="text" className="input" value={fundingForm.funder_address} onChange={(e) => setFundingForm({ ...fundingForm, funder_address: e.target.value })} placeholder="Adresse de facturation" />
                        </div>
                      </div>
                    </details>

                    {/* Notes */}
                    <div>
                      <label className="label">Notes (optionnel)</label>
                      <textarea
                        className="input"
                        rows="2"
                        placeholder="Informations complémentaires..."
                        value={fundingForm.notes}
                        onChange={(e) => setFundingForm({ ...fundingForm, notes: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 p-4 border-t">
                    <button onClick={() => { setShowAddFunding(false); resetFundingForm() }} className="btn btn-secondary">Annuler</button>
                    <button onClick={handleAddFunding} className="btn btn-primary">
                      {editingFunding ? 'Modifier' : 'Ajouter'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
      {activeTab === 'funding' && <BpfCategories session={session} peutModifier={d.modifier} />}

      {/* TAB: Documents */}
      {activeTab === 'documents' && (
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold">Générer des documents</h3>
            {/* Bouton ZIP dropdown */}
            <div className="relative">
              <button
                onClick={() => setShowZipDropdown(!showZipDropdown)}
                disabled={generatingZip}
                className="btn btn-primary flex items-center gap-2"
              >
                {generatingZip ? (
                  <><span className="animate-spin inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full"></span> Génération...</>
                ) : (
                  <><Archive className="w-4 h-4" /> Télécharger ZIP<ChevronDown className={`w-3 h-3 transition-transform ${showZipDropdown ? 'rotate-180' : ''}`} /></>
                )}
              </button>
              {showZipDropdown && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setShowZipDropdown(false)} />
                  <div className="absolute right-0 top-full mt-1 w-64 bg-white border border-gray-200 rounded-ui-sm shadow-md z-20 overflow-hidden">
                    <button
                      onClick={handleDownloadZip}
                      className="w-full text-left px-4 py-3 hover:bg-gray-50 transition-colors"
                    >
                      <p className="text-ui font-medium text-gray-900"> Documents vierges</p>
                      <p className="text-ui-sm text-gray-500 mt-0.5">Tous les docs avec juste les noms - à remplir manuellement</p>
                    </button>
                    <div className="border-t border-gray-100" />
                    <button
                      onClick={handleDownloadZipFilled}
                      className="w-full text-left px-4 py-3 hover:bg-gray-50 transition-colors"
                    >
                      <p className="text-ui font-medium text-gray-900"> Dossier complet (OPCO, audit)</p>
                      <p className="text-ui-sm text-gray-500 mt-0.5">Tous les documents remplis, avec un sommaire : pièces, manques, appréciations, facturation</p>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {docTypes.map(doc => (
              <div key={doc.id} className="border rounded-ui-sm p-3">
                <div className="flex items-center gap-2 mb-1">
                  <doc.icon className="w-4 h-4 text-gray-500" />
                  <span className="font-medium text-ui">{doc.name}</span>
                  {doc.qualiopi && <span className="text-ui-sm bg-[rgb(var(--c-info-bg))] text-[rgb(var(--c-info))] px-1 rounded">Ind.{doc.qualiopi}</span>}
                </div>
                <div className="mb-2">
                  <SignatureAuditBadge sessionId={session.id} documentType={doc.id} />
                </div>
                {doc.forAll && <button onClick={() => handleDownload(doc.id)} className="btn btn-sm btn-secondary w-full"><Download className="w-3 h-3 mr-1" />Télécharger</button>}
                {doc.forEach && (
                  <div className="space-y-1 relative">
                    <button 
                      onClick={() => setDocSelection({...docSelection, expandedDoc: docSelection.expandedDoc === doc.id ? null : doc.id, selectedTrainees: []})}
                      className="btn btn-sm btn-secondary w-full text-ui-sm flex items-center justify-between"
                    >
                      <span>Sélectionner stagiaires</span>
                      <ChevronDown className={`w-3 h-3 transition-transform ${docSelection.expandedDoc === doc.id ? 'rotate-180' : ''}`} />
                    </button>
                    
                    {/* Dropdown stagiaires */}
                    {docSelection.expandedDoc === doc.id && (
                      <div className="absolute z-20 left-0 right-0 mt-1 bg-white border rounded-ui-sm shadow-md max-h-64 overflow-y-auto">
                        {/* Tous les stagiaires */}
                        <button
                          onClick={() => {
                            const allIds = sessionTrainees.map(t => t.id)
                            const allSelected = allIds.every(id => docSelection.selectedTrainees.includes(id))
                            setDocSelection({
                              ...docSelection, 
                              selectedTrainees: allSelected ? [] : allIds
                            })
                          }}
                          className="w-full px-3 py-2 text-left text-ui hover:bg-[rgb(var(--c-info-bg))] flex items-center gap-2 border-b font-medium"
                        >
                          <input 
                            type="checkbox" 
                            checked={sessionTrainees.length > 0 && sessionTrainees.every(t => docSelection.selectedTrainees.includes(t.id))}
                            readOnly
                            className="w-4 h-4 rounded"
                          />
                          Tous les stagiaires ({sessionTrainees.length})
                        </button>
                        
                        {/* Liste des stagiaires */}
                        {sessionTrainees.map(t => (
                          <button
                            key={t.id}
                            onClick={() => {
                              const isSelected = docSelection.selectedTrainees.includes(t.id)
                              setDocSelection({
                                ...docSelection,
                                selectedTrainees: isSelected 
                                  ? docSelection.selectedTrainees.filter(id => id !== t.id)
                                  : [...docSelection.selectedTrainees, t.id]
                              })
                            }}
                            className="w-full px-3 py-2 text-left text-ui hover:bg-gray-50 flex items-center gap-2"
                          >
                            <input 
                              type="checkbox" 
                              checked={docSelection.selectedTrainees.includes(t.id)}
                              readOnly
                              className="w-4 h-4 rounded"
                            />
                            {t.first_name} {t.last_name}
                          </button>
                        ))}
                        
                        {/* Bouton générer */}
                        {docSelection.selectedTrainees.length > 0 && (
                          <div className="sticky bottom-0 bg-white border-t p-2">
                            <button
                              onClick={() => {
                                if (docSelection.selectedTrainees.length === sessionTrainees.length) {
                                  handleDownloadAll(doc.id)
                                } else {
                                  docSelection.selectedTrainees.forEach(traineeId => {
                                    const trainee = sessionTrainees.find(t => t.id === traineeId)
                                    if (trainee) handleDownload(doc.id, trainee)
                                  })
                                }
                                setDocSelection({...docSelection, expandedDoc: null, selectedTrainees: []})
                              }}
                              className="btn btn-sm btn-primary w-full"
                            >
                              <Download className="w-3 h-3 mr-1" />
                              Générer ({docSelection.selectedTrainees.length})
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
          
          {/* Fermer dropdown si clic ailleurs */}
          {docSelection.expandedDoc && (
            <div 
              className="fixed inset-0 z-10" 
              onClick={() => setDocSelection({...docSelection, expandedDoc: null, selectedTrainees: []})}
            />
          )}
        </div>
      )}
      
      {/* TAB: Documents - FICHE DE CONTRÔLE */}
      {activeTab === 'documents' && (
        <div className="card mt-6">
          <div className="flex items-center gap-2 mb-4">
            <FileCheck className="w-5 h-5 text-[rgb(var(--c-info))]" />
            <h3 className="font-semibold">Fiche de contrôle formation</h3>
            <span className="text-ui-sm bg-[rgb(var(--c-info-bg))] text-[rgb(var(--c-info))] px-2 py-0.5 rounded">Archivage papier</span>
          </div>
          <SessionChecklist session={session} />
        </div>
      )}
      
      {/* TAB: Test de positionnement */}
      {activeTab === 'positionnement' && (
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold flex items-center gap-2"><HelpCircle className="w-5 h-5 text-[rgb(var(--c-info))]" />Test de positionnement</h3>
            <div className="flex gap-2">
              {questions.length > 0 && (
                <button 
                  onClick={() => handleDownload('positionnementCorrige')} 
                  className="btn btn-secondary flex items-center gap-2 text-[rgb(var(--c-danger))] border-[rgb(var(--c-danger)/0.3)] hover:bg-[rgb(var(--c-danger-bg))]"
                >
                  <Eye className="w-4 h-4" />Corrigé formateur
                </button>
              )}
            </div>
          </div>
          
          {questions.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <HelpCircle className="w-12 h-12 mx-auto mb-3 text-gray-300" />
              <p>Aucune question configurée pour cette formation.</p>
              <Link to="/tests-positionnement" className="text-primary-600 hover:underline mt-2 inline-block">
                Configurer les questions →
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-ui text-gray-600">{questions.length} question(s) configurée(s) pour <strong>{session.courses?.title}</strong></p>
              
              {/* Boutons de téléchargement */}
              <div className="bg-[rgb(var(--c-info-bg))] border border-[rgb(var(--c-info)/0.3)] rounded-ui-sm p-4">
                <p className="text-ui font-medium text-[rgb(var(--c-info))] mb-3"> Générer les tests de positionnement</p>
                <div className="flex flex-wrap gap-2 relative">
                  <button 
                    onClick={() => handleDownloadAll('positionnement')} 
                    className="btn btn-primary flex items-center gap-2"
                  >
                    <Download className="w-4 h-4" />Tous ({sessionTrainees.length})
                  </button>
                  
                  {/* Dropdown sélection individuelle */}
                  <div className="relative">
                    <button 
                      onClick={() => setDocSelection({...docSelection, expandedDoc: docSelection.expandedDoc === 'positionnement' ? null : 'positionnement', selectedTrainees: []})}
                      className="btn btn-secondary flex items-center gap-2"
                    >
                      <Users className="w-4 h-4" />
                      Sélectionner
                      <ChevronDown className={`w-3 h-3 transition-transform ${docSelection.expandedDoc === 'positionnement' ? 'rotate-180' : ''}`} />
                    </button>
                    
                    {docSelection.expandedDoc === 'positionnement' && (
                      <div className="absolute z-20 left-0 mt-1 w-64 bg-white border rounded-ui-sm shadow-md max-h-64 overflow-y-auto">
                        {sessionTrainees.map(t => (
                          <button
                            key={t.id}
                            onClick={() => {
                              const isSelected = docSelection.selectedTrainees.includes(t.id)
                              setDocSelection({
                                ...docSelection,
                                selectedTrainees: isSelected 
                                  ? docSelection.selectedTrainees.filter(id => id !== t.id)
                                  : [...docSelection.selectedTrainees, t.id]
                              })
                            }}
                            className="w-full px-3 py-2 text-left text-ui hover:bg-gray-50 flex items-center gap-2"
                          >
                            <input 
                              type="checkbox" 
                              checked={docSelection.selectedTrainees.includes(t.id)}
                              readOnly
                              className="w-4 h-4 rounded"
                            />
                            {t.first_name} {t.last_name}
                          </button>
                        ))}
                        
                        {docSelection.selectedTrainees.length > 0 && (
                          <div className="sticky bottom-0 bg-white border-t p-2">
                            <button
                              onClick={() => {
                                docSelection.selectedTrainees.forEach(traineeId => {
                                  const trainee = sessionTrainees.find(t => t.id === traineeId)
                                  if (trainee) handleDownload('positionnement', trainee)
                                })
                                setDocSelection({...docSelection, expandedDoc: null, selectedTrainees: []})
                              }}
                              className="btn btn-sm btn-primary w-full"
                            >
                              <Download className="w-3 h-3 mr-1" />
                              Générer ({docSelection.selectedTrainees.length})
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
              
              {/* Aperçu des questions */}
              <div className="space-y-3">
                <p className="text-ui-sm font-medium text-gray-500 uppercase">Aperçu des questions</p>
                {questions.map((q, idx) => {
                  // Parser les options
                  let options = q.options
                  if (typeof options === 'string') {
                    try { options = JSON.parse(options) } catch { options = [] }
                  }
                  options = options || []
                  const isQCM = q.question_type === 'single_choice' || q.question_type === 'qcm'
                  
                  return (
                    <div key={q.id} className={`border rounded-ui-sm p-3 ${q.critical ? 'bg-[rgb(var(--c-danger-bg))] border-[rgb(var(--c-danger)/0.3)]' : 'bg-gray-50'}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-ui-sm font-medium px-2 py-0.5 rounded bg-[rgb(var(--c-info-bg))] text-[rgb(var(--c-info))]">
                          {isQCM ? 'QCM' : 'Ouverte'}
                        </span>
                        <span className="text-ui-sm text-gray-400">Q{idx + 1}</span>
                        {q.critical && <span className="text-ui-sm px-2 py-0.5 rounded bg-[rgb(var(--c-danger-bg))] text-[rgb(var(--c-danger))]">Critique</span>}
                      </div>
                      <p className="font-medium text-ui">{q.question_text}</p>
                      {isQCM && options.length > 0 && (
                        <div className="mt-2 text-ui text-gray-600 space-y-1">
                          {options.map((opt, optIdx) => (
                            <p key={optIdx} className={q.correct_index === optIdx ? 'text-[rgb(var(--c-success))] font-medium' : ''}>
                              {q.correct_index === optIdx ? '' : '○'} {opt}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}
      
      {/* TAB: Scans uploadés */}
      {activeTab === 'scans' && (
        <div className="card">
          <h3 className="font-semibold mb-4 flex items-center gap-2"><Upload className="w-5 h-5" />Documents scannés</h3>
          {d.preparer && <div className="flex gap-3 mb-4">
            <select value={uploadCategory} onChange={(e) => setUploadCategory(e.target.value)} className="input w-48">
              {uploadCategories.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
            <label className="btn btn-primary flex items-center gap-2 cursor-pointer">
              <Upload className="w-4 h-4" />{uploading ? 'Upload...' : 'Ajouter un fichier'}
              <input type="file" className="hidden" onChange={handleFileUpload} disabled={uploading} />
            </label>
          </div>}
          {sessionDocs.length === 0 ? <p className="text-gray-500 text-center py-8">Aucun document déposé</p> : (
            <div className="divide-y">
              {sessionDocs.map(doc => (
                <div key={doc.id} className="py-3 flex items-center justify-between">
                  <div>
                    <p className="font-medium">{doc.file_name?.replace(/^\d+_/, '') || doc.name || 'Document'}</p>
                    <p className="text-ui text-gray-500">{uploadCategories.find(c => c.id === doc.document_type)?.label || doc.document_type || doc.category} • {format(new Date(doc.created_at), 'dd/MM/yyyy HH:mm')}</p>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => viewDoc(doc)} className="btn btn-sm btn-ghost"><Eye className="w-4 h-4" /></button>
                    {d.preparer && <button onClick={() => handleDeleteDoc(doc)} className="btn btn-sm btn-ghost text-[rgb(var(--c-danger))]"><Trash2 className="w-4 h-4" /></button>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      
      {/* TAB: QR Code Stagiaires */}
      {activeTab === 'attendance' && (
        <div className="space-y-6">
          {/* QR Code Unifié - Portail Stagiaire */}
          <div className="card">
            <h3 className="font-semibold mb-4 flex items-center gap-2">
              <QrCode className="w-5 h-5 text-primary-600" />
               QR Code Stagiaires
              <span className="text-ui-sm bg-primary-100 text-primary-700 px-2 py-1 rounded ml-2">Ind. {[Q.ficheRenseignements, Q.positionnement, Q.grilles, Q.emargement, Q.evaluation].join(', ')}</span>
            </h3>
            
            <div className="grid md:grid-cols-2 gap-6">
              <div className="text-center">
                {qrCodeUrl && <img src={qrCodeUrl} alt="QR Code Portail" className="mx-auto mb-4 border-2 border-primary-200 rounded-ui-sm p-3 bg-white" style={{maxWidth: '200px'}} />}
                <p className="text-ui text-gray-600 mb-3 font-medium">Un seul QR code pour tout gérer</p>
                <button 
                  onClick={() => {
                    navigator.clipboard.writeText(`${window.location.origin}/#/portail/${session.attendance_token}`)
                    toast.success('Lien copié !')
                  }} 
                  className="btn btn-primary"
                >
                  <Copy className="w-4 h-4 mr-2" />Copier le lien
                </button>
              </div>
              
              <div>
                <h4 className="font-medium mb-3">Flux stagiaire</h4>
                <div className="space-y-2 text-ui">
                  <div className="flex items-start gap-2 p-2 bg-[rgb(var(--c-info-bg))] rounded">
                    <span className="bg-[rgb(var(--c-info))] text-white w-5 h-5 rounded-full flex items-center justify-center text-ui-sm font-bold">1</span>
                    <div>
                      <p className="font-medium text-[rgb(var(--c-info))]">Fiche de renseignement</p>
                      <p className="text-ui-sm text-[rgb(var(--c-info))]">1ère connexion uniquement</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2 p-2 bg-[rgb(var(--c-success-bg))] rounded">
                    <span className="bg-[rgb(var(--c-success))] text-white w-5 h-5 rounded-full flex items-center justify-center text-ui-sm font-bold">2</span>
                    <div>
                      <p className="font-medium text-[rgb(var(--c-success))]">Émargement demi-journées</p>
                      <p className="text-ui-sm text-[rgb(var(--c-success))]">Matin + Après-midi du jour en cours</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2 p-2 bg-[rgb(var(--c-warning-bg))] rounded">
                    <span className="bg-[rgb(var(--c-warning))] text-white w-5 h-5 rounded-full flex items-center justify-center text-ui-sm font-bold">3</span>
                    <div>
                      <p className="font-medium text-[rgb(var(--c-warning))]">Évaluation à chaud</p>
                      <p className="text-ui-sm text-[rgb(var(--c-warning))]">Dernier jour uniquement</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2 p-2 bg-[rgb(var(--c-warning-bg))] rounded">
                    <span className="bg-[rgb(var(--c-warning))] text-white w-5 h-5 rounded-full flex items-center justify-center text-ui-sm font-bold">4</span>
                    <div>
                      <p className="font-medium text-[rgb(var(--c-warning))]">Avis Google</p>
                      <p className="text-ui-sm text-[rgb(var(--c-warning))]">Redirection automatique</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* QR Code formateur - signature sur son téléphone */}
          <div className="card">
            <h3 className="font-semibold mb-4 flex items-center gap-2">
              <Smartphone className="w-5 h-5 text-primary-600" />
               QR Code formateur - faire signer sur le téléphone
            </h3>

            <div className="grid md:grid-cols-2 gap-6">
              <div className="text-center">
                {qrSignatureUrl && <img src={qrSignatureUrl} alt="QR Code signature formateur" className="mx-auto mb-4 border-2 border-primary-200 rounded-ui-sm p-3 bg-white" style={{ maxWidth: '200px' }} />}
                <p className="text-ui text-gray-600 mb-3 font-medium">À scanner avec le téléphone du formateur</p>
                <div className="flex gap-2 justify-center flex-wrap">
                  {d.suivi && <button onClick={() => navigate(`/signature/${session.id}`)} className="btn btn-primary flex items-center gap-2">
                    <PenLine className="w-4 h-4" />Ouvrir ici
                  </button>}
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(`${window.location.origin}/#/signature/${session.id}`)
                      toast.success('Lien copié !')
                    }}
                    className="btn btn-secondary flex items-center gap-2"
                  >
                    <Copy className="w-4 h-4" />Copier le lien
                  </button>
                </div>
              </div>

              <div>
                <h4 className="font-medium mb-2">Comment ça marche</h4>
                <ul className="text-ui text-gray-600 space-y-1.5 mb-4 list-disc list-inside">
                  <li>Le formateur scanne et se connecte à l'application (une seule fois sur son téléphone).</li>
                  <li>La demi-journée en cours est choisie automatiquement.</li>
                  <li>Il tend le téléphone au stagiaire, qui signe en plein écran.</li>
                  <li>Sans réseau, tout est gardé sur le téléphone et part au retour du réseau.</li>
                </ul>

                <h4 className="font-medium mb-2">Signatures depuis le portail stagiaire</h4>
                <div className="flex gap-2 flex-wrap">
                  {[
                    { value: 'auto', label: 'Créneaux normaux' },
                    { value: 'ouvert', label: 'Ouvertes' },
                    { value: 'ferme', label: 'Fermées' },
                  ].map(m => (
                    <button
                      key={m.value}
                      onClick={() => handleSignatureMode(m.value)}
                      disabled={!d.modifier}
                      className={`px-3 py-1.5 rounded-ui-sm text-ui-sm border ${
                        (session.signature_mode || 'auto') === m.value
                          ? 'bg-primary-600 text-white border-primary-600 font-medium'
                          : 'border-gray-200 text-gray-600 hover:border-primary-300'}`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <p className="text-ui-sm text-gray-400 mt-2">
                  « Ouvertes » lève la règle des créneaux pour la journée, « Fermées » bloque toute signature depuis le portail.
                  Le téléphone du formateur n'est jamais bloqué.
                </p>
              </div>
            </div>
          </div>

          {/* Document stagiaire pour QR code */}
          <div className="card">
            <h3 className="font-semibold mb-3 flex items-center gap-2">
              <FileText className="w-5 h-5 text-[rgb(var(--c-info))]" />
               Document stagiaire (QR code)
            </h3>
            <p className="text-ui text-gray-600 mb-4">
              Activez l'accès au livret de formation pour les stagiaires via QR code
            </p>
            <SessionDocumentAccess 
              sessionId={session.id} 
              courseId={session.course_id} 
            />
          </div>

{/* Suivi des présences */}
<div className="card">
  <h3 className="font-semibold mb-4 flex items-center gap-2">
    <CheckCircle className="w-5 h-5 text-[rgb(var(--c-success))]" />
    Suivi des présences (via QR code)
  </h3>
  {sessionTrainees.length > 0 && <CodesPortail session={session} stagiaires={sessionTrainees} codes={accessCodes} peutModifier={d.modifier} />}
  
  {sessionTrainees.length === 0 ? (
    <p className="text-gray-500 text-center py-4">Aucun stagiaire inscrit</p>
  ) : (
    <div className="overflow-x-auto">
      <table className="w-full text-ui">
        <thead>
          <tr className="border-b">
            <th className="text-left py-2 px-2">Stagiaire</th>
            <th className="text-center py-2 px-1 w-10" title="Attentes & Observations"></th>
            <th className="text-center py-2 px-2">Code</th>
            <th className="text-center py-2 px-2">Fiche</th>
            <th className="text-center py-2 px-2">Éval.</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {sessionTrainees.map(t => {
            const stData = session.session_trainees?.find(st => st.trainee_id === t.id)
            const infoSheet = infoSheets[t.id]
            const hasExpectations = infoSheet?.training_expectations && infoSheet.training_expectations.trim().length > 0
            const hasObservation = stData?.admin_observation && stData.admin_observation.trim().length > 0
            return (
              <tr key={t.id} className="hover:bg-gray-50">
                <td className="py-2 px-2">
                  <p className="font-medium">{t.first_name} {t.last_name?.toUpperCase()}</p>
                </td>
                <td className="text-center py-2 px-1">
                  <button
                    onClick={() => openExpectationsModal(t)}
                    className={`p-1 rounded transition ${getExpectationsIconColor(t)}`}
                    title={hasExpectations ? (hasObservation ? 'Attentes traitées' : 'Attentes à traiter !') : 'Attentes & Observations'}
                  >
                    <MessageSquare className="w-4 h-4" />
                  </button>
                </td>
                <td className="text-center py-2 px-2">
                  {accessCodes[t.id] ? (
                    <div className="flex items-center justify-center gap-2">
                      <span className={`font-mono font-bold text-base ${
                        accessCodes[t.id].locked ? 'text-[rgb(var(--c-danger))]' : 'text-[rgb(var(--c-info))]'
                      }`}>
                        {accessCodes[t.id].code}
                      </span>
                      {d.suivi && <button
                        onClick={() => handleRegenerateCode(t.id)}
                        className="p-1 hover:bg-gray-100 rounded transition"
                        title="Régénérer le code"
                      >Nouveau code</button>}
                      {accessCodes[t.id].locked && (
                        <span className="text-ui-sm text-[rgb(var(--c-danger))]" title="Compte verrouillé"></span>
                      )}
                    </div>
                  ) : (
                    <span className="text-gray-400">-</span>
                  )}
                </td>
                <td className="text-center py-2 px-2">
                  <span className="text-gray-400">-</span>
                </td>
                <td className="text-center py-2 px-2">
                  <span className="text-gray-400">-</span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )}
  
  <p className="text-ui-sm text-gray-400 mt-4">
     Les données de présence par demi-journée sont visibles dans l'onglet "Présence".
  </p>
</div>
        </div>
      )}
      
      {/* Modal Ajouter Stagiaire */}
      {showAddTrainee && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div className="fixed inset-0 bg-black/50" onClick={() => { setShowAddTrainee(false); setTraineeSearch('') }} />
          <div className="relative min-h-full flex items-center justify-center p-4">
            <div className="relative bg-white rounded-ui shadow-md w-full max-w-lg max-h-[80vh] overflow-hidden flex flex-col">
              <div className="flex items-center justify-between p-4 border-b">
                <h2 className="text-lg font-semibold">Ajouter des stagiaires</h2>
                <button onClick={() => { setShowAddTrainee(false); setTraineeSearch('') }}><X className="w-5 h-5" /></button>
              </div>
              <div className="p-4 border-b space-y-2">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input 
                    type="text" 
                    placeholder="Rechercher un stagiaire..." 
                    className="input w-full pl-10" 
                    value={traineeSearch}
                    onChange={(e) => setTraineeSearch(e.target.value)}
                    autoFocus
                  />
                </div>
                <SearchSelect value={traineeFilterClient} onChange={(v) => setTraineeFilterClient(v)}
                  options={clientOptions(clients, { excludeArchived: false })}
                  emptyLabel="Toutes les entreprises" searchPlaceholder="Rechercher une entreprise..." aria-label="Filtrer par entreprise" />
              </div>
              <div className="flex-1 overflow-y-auto p-4">
                {availableTrainees.length === 0 ? <p className="text-gray-500 text-center py-4">Aucun stagiaire disponible</p> : (
                  <div className="space-y-2">
                    {availableTrainees.map(t => (
                      <div key={t.id} className="flex items-center justify-between p-3 border rounded-ui-sm hover:bg-gray-50">
                        <div>
                          <p className="font-medium">{t.first_name} {t.last_name}</p>
                          <p className="text-ui text-gray-500">{t.clients?.name}</p>
                        </div>
                        <button onClick={() => handleAddTrainee(t.id)} className="btn btn-sm btn-primary"><UserPlus className="w-4 h-4" /></button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
      
      {/* Modal Modifier - COMPLET */}
      {showEdit && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div className="fixed inset-0 bg-black/50" onClick={() => setShowEdit(false)} />
          <div className="relative min-h-full flex items-center justify-center p-4">
            <div className="relative bg-white rounded-ui shadow-md w-full max-w-lg max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between p-4 border-b sticky top-0 bg-white">
                <h2 className="text-lg font-semibold">Modifier la session</h2>
                <button onClick={() => setShowEdit(false)}><X className="w-5 h-5" /></button>
              </div>
              <div className="p-4 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="label">Date début</label>
                    <input type="date" className="input" value={editForm.start_date} onChange={(e) => setEditForm({...editForm, start_date: e.target.value})} />
                  </div>
                  <div>
                    <label className="label">Date fin</label>
                    <input type="date" className="input" value={editForm.end_date} onChange={(e) => setEditForm({...editForm, end_date: e.target.value})} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="label">Heure début</label>
                    <input type="time" className="input" value={editForm.start_time} onChange={(e) => setEditForm({...editForm, start_time: e.target.value})} />
                  </div>
                  <div>
                    <label className="label">Heure fin</label>
                    <input type="time" className="input" value={editForm.end_time} onChange={(e) => setEditForm({...editForm, end_time: e.target.value})} />
                  </div>
                </div>
                
                {/* Case Intra */}
                <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-ui-sm">
                  <input 
                    type="checkbox" 
                    id="is_intra" 
                    checked={editForm.is_intra} 
                    onChange={(e) => setEditForm({...editForm, is_intra: e.target.checked})}
                    className="w-5 h-5 text-gray-800 rounded"
                  />
                  <label htmlFor="is_intra" className="flex-1">
                    <span className="font-medium flex items-center gap-2"><Home className="w-4 h-4" />Formation Intra</span>
                    <p className="text-ui text-gray-500">La formation se déroule chez le client (adresse client utilisée sur les documents)</p>
                  </label>
                </div>
                
                {/* Lieu - désactivé si Intra */}
                <div>
                  <label className="label">Lieu {editForm.is_intra && <span className="text-gray-800 text-ui-sm ml-2">(Adresse client utilisée)</span>}</label>
                  <input 
                    type="text" 
                    className="input" 
                    value={editForm.is_intra ? (session?.clients?.address || 'Adresse client non renseignée') : editForm.location_name} 
                    onChange={(e) => setEditForm({...editForm, location_name: e.target.value})}
                    disabled={editForm.is_intra}
                  />
                </div>
                {editForm.is_intra && (
                  <ChoixSiteSession clientId={session?.client_id} siteId={editForm.site_id}
                    onChoisir={(st) => setEditForm({
                      ...editForm,
                      site_id: st ? st.id : null,
                      location_name: st ? st.name : '',
                      location_address: st ? st.address || '' : '',
                      location_postal_code: st ? st.postal_code || '' : '',
                      location_city: st ? st.city || '' : '',
                    })} />
                )}
                
                {/* Formateurs : principal et autres (C6), modifiables avec le droit de modifier toutes les sessions */}
                {d.formateurs ? (
                  <ChoixFormateurs trainers={trainers} idBase="session-formateurs"
                    principalId={editForm.trainer_id} autresIds={editForm.autres_formateurs_ids || []}
                    autresInconnus={editForm.autres_formateurs_ids == null}
                    onChange={({ principalId, autresIds }) => setEditForm({ ...editForm, trainer_id: principalId, autres_formateurs_ids: autresIds })} />
                ) : (
                  <div>
                    <p className="label">Formateurs</p>
                    <p className="text-ui text-gray-600">{[session.trainers, ...(session.autres_formateurs || [])].filter(Boolean).map(t => `${t.first_name} ${t.last_name}`).join(', ') || 'Non assigné'}</p>
                  </div>
                )}
                
                <div>
                  <label className="label">Prix total HT (€) - surcharge le prix formation</label>
                  <input type="number" className="input" value={editForm.total_price} onChange={(e) => setEditForm({...editForm, total_price: e.target.value})} placeholder="Vide = tarif du client, sinon prix formation" />
                </div>

                {/* Calendrier public des sessions inter (0419) */}
                {session?.session_type === 'inter' && (
                  <div className="p-3 border border-gray-200 rounded-ui-sm space-y-2">
                    <label className="flex items-center gap-2 text-ui text-gray-800">
                      <input type="checkbox" checked={!!editForm.is_public} onChange={(e) => setEditForm({ ...editForm, is_public: e.target.checked })} />
                      Publier au calendrier public
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="label" htmlFor="sess-prix-public">Prix public HT par personne (€)</label>
                        <input id="sess-prix-public" type="number" min="0" step="0.01" className="input" value={editForm.public_price_per_person} onChange={(e) => setEditForm({ ...editForm, public_price_per_person: e.target.value })} placeholder="Vide = « sur demande »" />
                      </div>
                      <div>
                        <label className="label" htmlFor="sess-places">Places (maximum)</label>
                        <input id="sess-places" type="number" min="1" className="input" value={editForm.max_participants} onChange={(e) => setEditForm({ ...editForm, max_participants: e.target.value })} />
                      </div>
                    </div>
                  </div>
                )}
                
                {/* Contact pour convocations */}
                <div className="p-3 bg-[rgb(var(--c-info-bg))] border border-[rgb(var(--c-info)/0.3)] rounded-ui-sm space-y-3">
                  <p className="font-medium text-[rgb(var(--c-info))] text-ui"> Contact & Signataire</p>
                  <div>
                    <label className="label text-ui-sm">Contact convocations</label>
                    <select className="input" value={editForm.contact_id} onChange={(e) => setEditForm({...editForm, contact_id: e.target.value})}>
                      <option value="">Contact générique (entreprise)</option>
                      {(session?.clients?.contacts || []).map(c => (
                        <option key={c.id} value={c.id}> {c.name}{c.role ? ` (${c.role})` : ''}</option>
                      ))}
                    </select>
                    <p className="text-ui-sm text-gray-500 mt-0.5">Personne mentionnée sur les convocations</p>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="label text-ui-sm">Signataire convention</label>
                      <input type="text" className="input" value={editForm.signatory_name} onChange={(e) => setEditForm({...editForm, signatory_name: e.target.value})} placeholder="Ex: Frédéric LE REGENT" />
                    </div>
                    <div>
                      <label className="label text-ui-sm">Fonction signataire</label>
                      <input type="text" className="input" value={editForm.signatory_role} onChange={(e) => setEditForm({...editForm, signatory_role: e.target.value})} placeholder="Ex: Dirigeant" />
                    </div>
                  </div>
                  <p className="text-ui-sm text-gray-500">Si vide, le contact ci-dessus sera utilisé comme signataire sur la convention</p>
                </div>
                <div>
                  <label className="label flex items-center gap-2">
                    Statut
                    {session?.status_locked && <span className="text-ui-sm bg-[rgb(var(--c-warning-bg))] text-[rgb(var(--c-warning))] px-2 py-0.5 rounded"> Forcé</span>}
                  </label>
                  <select className="input" value={editForm.status} onChange={(e) => setEditForm({...editForm, status: e.target.value})}>
                    {Object.entries(statusLabels).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  </select>
                  <p className="text-ui-sm text-gray-500 mt-1">
                    {session?.status_locked 
                      ? ' Statut verrouillé (pas de changement auto)' 
                      : 'Le statut change automatiquement selon les dates'}
                  </p>
                  {session?.status_locked && (
                    <button 
                      type="button"
                      onClick={async () => {
                        await updateSession(id, { status_locked: false })
                        toast.success('Statut déverrouillé - il suivra les dates automatiquement')
                        const result = await getSession(id)
                        if (result.data) setSession(result.data)
                      }}
                      className="text-ui-sm text-[rgb(var(--c-info))] hover:underline mt-1"
                    >
                       Déverrouiller (revenir au mode automatique)
                    </button>
                  )}
                </div>
                <div>
                  <label className="label">Notes</label>
                  <textarea className="input" rows={3} value={editForm.notes} onChange={(e) => setEditForm({...editForm, notes: e.target.value})} />
                </div>
                
                {/* FORPREV - pour formations SST/secourisme */}
                <div className="col-span-2 p-3 bg-[rgb(var(--c-success-bg))] border border-[rgb(var(--c-success)/0.3)] rounded-ui-sm">
                  <p className="font-medium text-[rgb(var(--c-success))] mb-2"> FORPREV (INRS) - Formations SST</p>
                  <div className="flex items-center gap-6">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input 
                        type="checkbox" 
                        className="w-4 h-4 rounded text-[rgb(var(--c-success))]"
                        checked={editForm.requires_forprev} 
                        onChange={(e) => setEditForm({...editForm, requires_forprev: e.target.checked})}
                      />
                      <span className="text-ui text-gray-700">Formation nécessitant FORPREV</span>
                    </label>
                    {editForm.requires_forprev && (
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input 
                          type="checkbox" 
                          className="w-4 h-4 rounded text-[rgb(var(--c-success))]"
                          checked={editForm.forprev_done} 
                          onChange={(e) => setEditForm({...editForm, forprev_done: e.target.checked})}
                        />
                        <span className="text-ui text-gray-700"> Cartes générées sur FORPREV</span>
                      </label>
                    )}
                  </div>
                  {editForm.requires_forprev && !editForm.forprev_done && (
                    <p className="text-ui-sm text-[rgb(var(--c-warning))] mt-2"> Pensez à générer les cartes SST sur le site FORPREV de l'INRS</p>
                  )}
                </div>
              </div>
              <div className="flex justify-end gap-2 p-4 border-t sticky bottom-0 bg-white">
                <button onClick={() => setShowEdit(false)} className="btn btn-secondary">Annuler</button>
                <button onClick={handleSaveEdit} className="btn btn-primary"><Save className="w-4 h-4 mr-2" />Enregistrer</button>
              </div>
            </div>
          </div>
        </div>
      )}
      
      {/* MODAL: Forcer le résultat */}
      {showForceModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-ui-sm shadow-md max-w-md w-full mx-4">
            <div className="p-4 border-b">
              <h3 className="text-lg font-semibold flex items-center gap-2">
                <AlertCircle className="w-5 h-5 text-[rgb(var(--c-warning))]" />
                Forcer le résultat
              </h3>
            </div>
            <div className="p-4 space-y-4">
              <p className="text-ui text-gray-600">
                Vous allez forcer le résultat à <strong className={forceModalData.newResult === 'acquired' ? 'text-[rgb(var(--c-success))]' : 'text-[rgb(var(--c-danger))]'}>
                  {forceModalData.newResult === 'acquired' ? 'ACQUIS' : 'NON ACQUIS'}
                </strong>.
              </p>
              <div>
                <label className="label">Justification (obligatoire)</label>
                <textarea 
                  className="input w-full" 
                  rows={3}
                  placeholder="Ex: Rattrapage effectué le..., Absence justifiée validée par..."
                  value={forceModalData.reason}
                  onChange={(e) => setForceModalData(prev => ({ ...prev, reason: e.target.value }))}
                />
              </div>
              <p className="text-ui-sm text-gray-500">
                Cette justification sera enregistrée pour traçabilité mais n'apparaîtra pas sur les documents.
              </p>
            </div>
            <div className="flex justify-end gap-2 p-4 border-t">
              <button onClick={() => setShowForceModal(false)} className="btn btn-secondary">Annuler</button>
              <button onClick={handleConfirmForce} className="btn btn-primary">Confirmer</button>
            </div>
          </div>
        </div>
      )}
      
      {/* MODAL: Certificat Non Acquis */}
      {showCertificatModal && certificatModalData.trainee && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-ui-sm shadow-md max-w-lg w-full mx-4">
            <div className="p-4 border-b bg-[rgb(var(--c-danger-bg))]">
              <h3 className="text-lg font-semibold flex items-center gap-2 text-[rgb(var(--c-danger))]">
                <AlertCircle className="w-5 h-5" />
                Certificat - Résultat NON ACQUIS
              </h3>
              <p className="text-ui text-[rgb(var(--c-danger))] mt-1">
                {certificatModalData.trainee?.first_name} {certificatModalData.trainee?.last_name?.toUpperCase()}
              </p>
            </div>
            <div className="p-4 space-y-4">
              {/* Objectifs non validés */}
              <div>
                <label className="label text-[rgb(var(--c-danger))]">Objectifs non validés :</label>
                <div className="bg-[rgb(var(--c-danger-bg))] rounded p-3 space-y-1">
                  {(() => {
                    const traineeObjectives = objectivesData.filter(o => o.trainee_id === certificatModalData.trainee?.id)
                    const failedObjectives = traineeObjectives
                      .filter(o => !o.validated)
                      .map(o => getObjectivesList()[o.objective_index])
                      .filter(Boolean)
                    
                    return failedObjectives.length > 0 ? (
                      failedObjectives.map((obj, idx) => (
                        <p key={idx} className="text-ui text-[rgb(var(--c-danger))] flex items-start gap-2">
                          <X className="w-4 h-4 mt-0.5 flex-shrink-0" />
                          {obj}
                        </p>
                      ))
                    ) : (
                      <p className="text-ui text-gray-500 italic">Aucun objectif non validé trouvé</p>
                    )
                  })()}
                </div>
              </div>
              
              {/* Proposition de remédiation */}
              <div>
                <label className="label">Proposition pour valider la formation :</label>
                <textarea 
                  className="input w-full" 
                  rows={3}
                  placeholder={`Repasser le module ${session?.courses?.title || 'formation'}`}
                  value={certificatModalData.proposal}
                  onChange={(e) => setCertificatModalData(prev => ({ ...prev, proposal: e.target.value }))}
                />
                <p className="text-ui-sm text-gray-500 mt-1">
                  Cette proposition apparaîtra sur le certificat de réalisation.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 p-4 border-t">
              <button onClick={() => setShowCertificatModal(false)} className="btn btn-secondary">Annuler</button>
              <button onClick={handleDownloadCertificatNonAcquis} className="btn btn-primary flex items-center gap-2">
                <Download className="w-4 h-4" />
                Télécharger le certificat
              </button>
            </div>
          </div>
        </div>
      )}
      
      {/* MODAL: Email */}
      
      {/* MODAL: Créer nouveau stagiaire */}
      {showNewTraineeModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-ui-sm shadow-md max-w-md w-full mx-4">
            <div className="p-4 border-b">
              <h3 className="text-lg font-semibold flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-primary-600" />
                Créer un nouveau stagiaire
              </h3>
              <p className="text-ui text-gray-500 mt-1">Sera automatiquement ajouté à cette session</p>
            </div>
            <div className="p-4 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label" htmlFor="nouveau-stagiaire-prenom">Prénom *</label>
                  <input id="nouveau-stagiaire-prenom"
                    type="text"
                    className="input w-full"
                    value={newTraineeForm.first_name}
                    onChange={(e) => setNewTraineeForm(prev => ({ ...prev, first_name: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="nouveau-stagiaire-nom">Nom *</label>
                  <input id="nouveau-stagiaire-nom"
                    type="text"
                    className="input w-full"
                    value={newTraineeForm.last_name}
                    onChange={(e) => setNewTraineeForm(prev => ({ ...prev, last_name: e.target.value }))}
                  />
                </div>
              </div>
              <div>
                <label className="label" htmlFor="nouveau-stagiaire-email">Email</label>
                <input id="nouveau-stagiaire-email"
                  type="email"
                  className="input w-full"
                  value={newTraineeForm.email}
                  onChange={(e) => setNewTraineeForm(prev => ({ ...prev, email: e.target.value }))}
                />
              </div>
              <div>
                <label className="label" htmlFor="nouveau-stagiaire-telephone">Téléphone</label>
                <input id="nouveau-stagiaire-telephone"
                  type="tel"
                  className="input w-full"
                  value={newTraineeForm.phone}
                  onChange={(e) => setNewTraineeForm(prev => ({ ...prev, phone: e.target.value }))}
                />
              </div>
              <div>
                <label className="label" htmlFor="nouveau-stagiaire-genre">Genre</label>
                <select id="nouveau-stagiaire-genre"
                  className="input w-full"
                  value={newTraineeForm.gender}
                  onChange={(e) => setNewTraineeForm(prev => ({ ...prev, gender: e.target.value }))}
                >
                  <option value="">Non renseigné</option>
                  <option value="female">Femme</option>
                  <option value="male">Homme</option>
                </select>
              </div>
              <div>
                <label className="label">Entreprise</label>
                <SearchSelect
                  value={newTraineeForm.client_id}
                  onChange={(v) => setNewTraineeForm(prev => ({ ...prev, client_id: v }))}
                  options={clientOptions(clients)}
                  emptyLabel="-- Aucune --" searchPlaceholder="Rechercher une entreprise..." aria-label="Entreprise" />
              </div>
            </div>
            <div className="flex justify-end gap-2 p-4 border-t">
              <button onClick={() => setShowNewTraineeModal(false)} className="btn btn-secondary">Annuler</button>
              <button onClick={handleCreateNewTrainee} disabled={creationStagiaire} aria-busy={creationStagiaire} className="btn btn-primary flex items-center gap-2 disabled:opacity-60 disabled:cursor-wait">
                <Plus className="w-4 h-4" />
                {creationStagiaire ? 'Enregistrement...' : 'Créer et ajouter'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Fiche de Renseignement */}
      {showInfoSheet && selectedTraineeInfo && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div className="fixed inset-0 bg-black/50" onClick={() => setShowInfoSheet(false)} />
          <div className="relative min-h-full flex items-center justify-center p-4">
            <div className="relative bg-white rounded-ui shadow-md w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
              <div className="flex items-center justify-between p-4 border-b bg-[rgb(var(--c-info-bg))]">
                <div>
                  <h2 className="text-lg font-semibold">Fiche de renseignement</h2>
                  <p className="text-ui text-gray-600">{selectedTraineeInfo.trainee?.first_name} {selectedTraineeInfo.trainee?.last_name?.toUpperCase()}</p>
                </div>
                <button onClick={() => setShowInfoSheet(false)}><X className="w-5 h-5" /></button>
              </div>
              
              <div className="flex-1 overflow-y-auto p-4">
                {selectedTraineeInfo.info?.filled_at ? (
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 text-[rgb(var(--c-success))] bg-[rgb(var(--c-success-bg))] p-2 rounded">
                      <CheckCircle className="w-4 h-4" />
                      <span className="text-ui">Remplie le {format(new Date(selectedTraineeInfo.info.filled_at), 'dd/MM/yyyy à HH:mm', { locale: fr })}</span>
                      {selectedTraineeInfo.info.filled_online && <span className="badge badge-blue text-ui-sm">En ligne</span>}
                    </div>
                    
                    {/* Coordonnées - Section importante */}
                    <div className="bg-[rgb(var(--c-warning-bg))] border border-[rgb(var(--c-warning)/0.3)] p-3 rounded-ui-sm">
                      <p className="text-ui-sm text-[rgb(var(--c-warning))] font-medium mb-2"> Coordonnées pour certificat et Passeport Prévention</p>
                      <div className="grid md:grid-cols-2 gap-3">
                        <div>
                          <p className="text-ui-sm text-gray-500 mb-1">Email</p>
                          <p className="font-medium text-ui">{selectedTraineeInfo.info.email || '-'}</p>
                        </div>
                        <div>
                          <p className="text-ui-sm text-gray-500 mb-1">N° Sécurité sociale</p>
                          {selectedTraineeInfo.info.ssn_refused ? (
                            <p className="text-ui text-[rgb(var(--c-danger))] italic">Refusé par le stagiaire</p>
                          ) : (
                            <p className="font-medium text-ui">{selectedTraineeInfo.info.ssn_present ? 'Renseigné (consultable sur la fiche du stagiaire)' : '-'}</p>
                          )}
                        </div>
                      </div>
                    </div>
                    
                    <div className="grid md:grid-cols-2 gap-4">
                      <div className="bg-gray-50 p-3 rounded">
                        <p className="text-ui-sm text-gray-500 mb-1">Dernière formation (domaine)</p>
                        <p className="font-medium">{selectedTraineeInfo.info.last_training_year || '-'}</p>
                      </div>
                      <div className="bg-gray-50 p-3 rounded">
                        <p className="text-ui-sm text-gray-500 mb-1">Plus haut diplôme</p>
                        <p className="font-medium">{selectedTraineeInfo.info.highest_diploma || '-'}</p>
                      </div>
                      <div className="bg-gray-50 p-3 rounded">
                        <p className="text-ui-sm text-gray-500 mb-1">Information RGPD</p>
                        <p className="font-medium">{selectedTraineeInfo.info.rgpd_consent ? 'Mention affichée' : '-'}</p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <FileText className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                    <p className="text-gray-500">Fiche non remplie</p>
                    <p className="text-ui text-gray-400 mt-1">Le stagiaire n'a pas encore rempli sa fiche de renseignement via le QR code</p>
                  </div>
                )}
              </div>
              
              <div className="flex justify-end gap-2 p-4 border-t">
                <button onClick={() => setShowInfoSheet(false)} className="btn btn-secondary">Fermer</button>
                {selectedTraineeInfo.info?.filled_at && (
                  <button 
                    onClick={() => {
                      downloadDocument('ficheRenseignements', session, { 
                        trainee: selectedTraineeInfo.trainee, 
                        infoSheet: selectedTraineeInfo.info 
                      })
                      toast.success('PDF généré')
                    }}
                    className="btn btn-primary flex items-center gap-2"
                  >
                    <FileText className="w-4 h-4" />
                    Télécharger PDF
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
      
      {/* Modal Test de positionnement */}
      {showPositioningTest && selectedPositioningTest && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div className="fixed inset-0 bg-black/50" onClick={() => setShowPositioningTest(false)} />
          <div className="relative min-h-full flex items-center justify-center p-4">
            <div className="relative bg-white rounded-ui shadow-md w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
              <div className="flex items-center justify-between p-4 border-b bg-[rgb(var(--c-info-bg))]">
                <div>
                  <h2 className="text-lg font-semibold"> Test de positionnement</h2>
                  <p className="text-ui text-gray-600">{selectedPositioningTest.trainee?.first_name} {selectedPositioningTest.trainee?.last_name?.toUpperCase()}</p>
                </div>
                <button onClick={() => setShowPositioningTest(false)}><X className="w-5 h-5" /></button>
              </div>
              
              <div className="flex-1 overflow-y-auto p-6">
                {selectedPositioningTest.test?.completed ? (
                  <div className="space-y-6">
                    {/* En-tête complété */}
                    <div className="flex items-center gap-2 text-[rgb(var(--c-success))] bg-[rgb(var(--c-success-bg))] p-3 rounded-ui-sm">
                      <CheckCircle className="w-5 h-5" />
                      <span className="text-ui font-medium">
                        Test complété le {format(new Date(selectedPositioningTest.test.completed_at), 'dd/MM/yyyy à HH:mm', { locale: fr })}
                      </span>
                    </div>
                    
                    {/* Synthèse intelligente */}
                    {(() => {
                      const answers = selectedPositioningTest.test.answers || []
                      const criticalQuestions = answers.filter(a => a.critical && a.question_type === 'single_choice')
                      const correctCritical = criticalQuestions.filter(a => a.is_correct).length
                      const totalCritical = criticalQuestions.length
                      const failedCritical = criticalQuestions.filter(a => a.is_correct === false)
                      const dontKnow = answers.filter(a => a.selected_option_index === -1)
                      
                      const percentage = totalCritical > 0 ? Math.round((correctCritical / totalCritical) * 100) : 0
                      const color = percentage >= 80 ? 'success' : percentage >= 50 ? 'warning' : 'danger'
                      
                      return (
                        <div className="rounded-ui-sm p-4 border" style={{ background: `rgb(var(--c-${color}-bg))`, borderColor: `rgb(var(--c-${color}) / 0.3)` }}>
                          <h3 className="font-semibold text-lg mb-3 flex items-center gap-2">
                            <Target className="w-5 h-5" style={{ color: `rgb(var(--c-${color}))` }} />
                            Synthèse
                          </h3>
                          
                          <div className="space-y-3">
                            {/* Score questions critiques */}
                            <div>
                              <p className="text-ui font-medium text-gray-700 mb-1">Questions critiques</p>
                              <div className="flex items-center gap-3">
                                <div className="text-3xl font-bold" style={{ color: `rgb(var(--c-${color}))` }}>
                                  {correctCritical}/{totalCritical}
                                </div>
                                <div className="px-3 py-1 rounded-full text-ui font-medium bg-white" style={{ color: `rgb(var(--c-${color}))` }}>
                                  {percentage}%
                                </div>
                              </div>
                            </div>
                            
                            {/* Points de vigilance */}
                            {(failedCritical.length > 0 || dontKnow.length > 0) && (
                              <div className="pt-3 border-t border-gray-200">
                                <p className="text-ui font-medium text-[rgb(var(--c-warning))] mb-2"> Points de vigilance :</p>
                                <ul className="space-y-2 text-ui">
                                  {failedCritical.map((q, idx) => {
                                    const options = typeof q.options === 'string' ? JSON.parse(q.options) : q.options
                                    return (
                                      <li key={idx} className="flex items-start gap-2">
                                        <span className="text-[rgb(var(--c-danger))] font-bold"></span>
                                        <div>
                                          <p className="font-medium text-gray-900">{q.question_text}</p>
                                          <p className="text-[rgb(var(--c-danger))]">Réponse donnée : {options[q.selected_option_index]}</p>
                                          <p className="text-[rgb(var(--c-success))] text-ui-sm">Bonne réponse : {options[q.correct_index]}</p>
                                        </div>
                                      </li>
                                    )
                                  })}
                                  {dontKnow.map((q, idx) => (
                                    <li key={`dk-${idx}`} className="flex items-start gap-2">
                                      <HelpCircle className="w-4 h-4 text-gray-500 flex-shrink-0 mt-0.5" />
                                      <div>
                                        <p className="font-medium text-gray-700">{q.question_text}</p>
                                        <p className="text-gray-500 italic text-ui-sm">Réponse : "Je ne sais pas"</p>
                                      </div>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                            
                            {/* Points forts */}
                            {correctCritical > 0 && (
                              <div className="pt-3 border-t border-gray-200">
                                <p className="text-ui font-medium text-[rgb(var(--c-success))] mb-2"> Points forts :</p>
                                <p className="text-ui text-gray-600">
                                  {correctCritical} question{correctCritical > 1 ? 's critiques maîtrisées' : ' critique maîtrisée'}
                                </p>
                              </div>
                            )}
                          </div>
                        </div>
                      )
                    })()}
                    
                    {/* Toutes les questions/réponses */}
                    <div>
                      <h3 className="font-semibold text-lg mb-3">Questions / Réponses</h3>
                      <div className="space-y-4">
                        {selectedPositioningTest.test.answers?.map((answer, idx) => {
                          const options = typeof answer.options === 'string' ? JSON.parse(answer.options) : (answer.options || [])
                          
                          return (
                            <div key={idx} className="border rounded-ui-sm p-4 bg-gray-50">
                              <div className="flex items-start gap-3 mb-3">
                                <span className="flex-shrink-0 w-6 h-6 bg-[rgb(var(--c-info))] text-white rounded-full flex items-center justify-center text-ui font-bold">
                                  {idx + 1}
                                </span>
                                <div className="flex-1">
                                  <p className="font-medium text-gray-900">{answer.question_text}</p>
                                  {answer.critical && (
                                    <span className="inline-block mt-1 px-2 py-0.5 bg-[rgb(var(--c-warning-bg))] text-[rgb(var(--c-warning))] text-ui-sm rounded">
                                      Question critique
                                    </span>
                                  )}
                                </div>
                              </div>
                              
                              {/* QCM */}
                              {answer.question_type === 'single_choice' && (
                                <div className="ml-9 space-y-2">
                                  {options.map((opt, optIdx) => {
                                    const isSelected = answer.selected_option_index === optIdx
                                    const isCorrect = answer.correct_index === optIdx
                                    
                                    return (
                                      <div 
                                        key={optIdx}
                                        className={`p-2 rounded text-ui ${
                                          isSelected && answer.is_correct ? 'bg-[rgb(var(--c-success-bg))] text-[rgb(var(--c-success))] font-medium' :
                                          isSelected && !answer.is_correct ? 'bg-[rgb(var(--c-danger-bg))] text-[rgb(var(--c-danger))] font-medium' :
                                          isCorrect ? 'bg-[rgb(var(--c-success-bg))] text-[rgb(var(--c-success))] border border-[rgb(var(--c-success)/0.3)]' :
                                          'bg-white text-gray-600'
                                        }`}
                                      >
                                        {isSelected && ' '}
                                        {isCorrect && !isSelected && ' '}
                                        {opt}
                                      </div>
                                    )
                                  })}
                                  {answer.selected_option_index === -1 && (
                                    <div className="p-2 rounded text-ui bg-gray-100 text-gray-600 italic">
                                       Je ne sais pas
                                    </div>
                                  )}
                                </div>
                              )}
                              
                              {/* Question ouverte */}
                              {answer.question_type === 'open' && (
                                <div className="ml-9 p-3 bg-white rounded border">
                                  <p className="text-ui text-gray-700 whitespace-pre-wrap">
                                    {answer.text_answer || <span className="italic text-gray-400">Non répondu</span>}
                                  </p>
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <AlertCircle className="w-12 h-12 text-gray-400 mx-auto mb-3" />
                    <p className="text-gray-600">Test de positionnement non complété</p>
                  </div>
                )}
              </div>
              
              <div className="flex justify-end gap-2 p-4 border-t">
                <button onClick={() => setShowPositioningTest(false)} className="btn btn-secondary">Fermer</button>
                {selectedPositioningTest.test?.completed && (
                  <button 
                    onClick={() => {
                      downloadDocument('testPositionnementRempli', session, { 
                        trainee: selectedPositioningTest.trainee, 
                        testData: selectedPositioningTest.test 
                      })
                      toast.success('PDF généré')
                    }}
                    className="btn btn-primary flex items-center gap-2"
                  >
                    <FileText className="w-4 h-4" />
                    Télécharger PDF
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
      
      {/* Modal Présence partielle (arrivée tardive, départ anticipé) */}
      {showDepartureModal && departureTrainee && (() => {
        const f = departureForm
        const set = (patch) => setDepartureForm({ ...f, ...patch })
        const calc = partialComputed()
        const multiDay = session?.start_date !== session?.end_date
        const minT = (session?.start_time || '').slice(0, 5)
        const maxT = (session?.end_time || '').slice(0, 5)
        return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-ui shadow-md max-w-md w-full max-h-[90vh] overflow-y-auto">
            <div className="p-4 border-b flex items-center justify-between">
              <h3 className="font-semibold text-lg flex items-center gap-2">
                <LogOut className="w-5 h-5 text-[rgb(var(--c-danger))]" />
                Présence partielle
              </h3>
              <button onClick={() => setShowDepartureModal(false)} className="p-1 hover:bg-gray-100 rounded">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 space-y-4">
              <p className="text-gray-600 text-ui">
                <strong>{departureTrainee.first_name} {departureTrainee.last_name}</strong>. Sans saisie, le stagiaire est compté de {minT.replace(':', 'h')} à {maxT.replace(':', 'h')}. Heures en heure de Paris.
              </p>

              <div className="rounded-ui-sm border p-3 space-y-3">
                <label className="flex items-center gap-2 font-medium text-ui">
                  <input type="checkbox" checked={f.has_arrival} onChange={(e) => set({ has_arrival: e.target.checked, presence_hours: '' })} />
                  Arrivée tardive
                </label>
                {f.has_arrival && (
                  <div className="grid grid-cols-2 gap-2">
                    {multiDay ? (
                      <div>
                        <label className="label">Date</label>
                        <input type="date" className="input" value={f.arrival_date} min={session?.start_date} max={session?.end_date}
                          onChange={(e) => set({ arrival_date: e.target.value, presence_hours: '' })} />
                      </div>
                    ) : <div className="text-ui text-gray-500 self-end pb-2">Le {f.arrival_date ? f.arrival_date.split('-').reverse().join('/') : ''}</div>}
                    <div>
                      <label className="label">Heure d'arrivée</label>
                      <input type="time" className="input" value={f.arrival_time} min={minT} max={maxT}
                        onChange={(e) => set({ arrival_time: e.target.value, presence_hours: '' })} />
                    </div>
                  </div>
                )}
              </div>

              <div className="rounded-ui-sm border p-3 space-y-3">
                <label className="flex items-center gap-2 font-medium text-ui">
                  <input type="checkbox" checked={f.has_departure} onChange={(e) => set({ has_departure: e.target.checked, presence_hours: '' })} />
                  Départ anticipé (compte comme abandon dans les indicateurs)
                </label>
                {f.has_departure && (
                  <div className="grid grid-cols-2 gap-2">
                    {multiDay ? (
                      <div>
                        <label className="label">Date</label>
                        <input type="date" className="input" value={f.departure_date} min={session?.start_date} max={session?.end_date}
                          onChange={(e) => set({ departure_date: e.target.value, presence_hours: '' })} />
                      </div>
                    ) : <div className="text-ui text-gray-500 self-end pb-2">Le {f.departure_date ? f.departure_date.split('-').reverse().join('/') : ''}</div>}
                    <div>
                      <label className="label">Heure de départ</label>
                      <input type="time" className="input" value={f.departure_time} min={minT} max={maxT}
                        onChange={(e) => set({ departure_time: e.target.value, presence_hours: '' })} />
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="label">Motif *</label>
                <select
                  className="input"
                  value={['', 'Abandon volontaire', 'Maladie / Accident', 'Contrainte professionnelle', 'Contrainte personnelle', 'Retard de transport', 'Exclusion'].includes(f.departure_reason) ? f.departure_reason : 'Autre'}
                  onChange={(e) => set({ departure_reason: e.target.value === 'Autre' ? 'Autre' : e.target.value })}
                >
                  <option value="">Sélectionner...</option>
                  <option value="Abandon volontaire">Abandon volontaire</option>
                  <option value="Maladie / Accident">Maladie / Accident</option>
                  <option value="Contrainte professionnelle">Contrainte professionnelle</option>
                  <option value="Contrainte personnelle">Contrainte personnelle</option>
                  <option value="Retard de transport">Retard de transport</option>
                  <option value="Exclusion">Exclusion</option>
                  <option value="Autre">Autre</option>
                </select>
              </div>
              {!['', 'Abandon volontaire', 'Maladie / Accident', 'Contrainte professionnelle', 'Contrainte personnelle', 'Retard de transport', 'Exclusion'].includes(f.departure_reason) && (
                <div>
                  <label className="label">Préciser le motif</label>
                  <input type="text" className="input" placeholder="Motif..." value={f.departure_reason === 'Autre' ? '' : f.departure_reason}
                    onChange={(e) => set({ departure_reason: e.target.value || 'Autre' })} />
                </div>
              )}

              <div className="rounded-ui-sm bg-gray-50 p-3">
                <label className="label">Heures de présence retenues (attestation)</label>
                <div className="flex items-center gap-2">
                  <input type="text" inputMode="decimal" className="input w-28" placeholder={String(calc.hours).replace('.', ',')}
                    value={f.presence_hours} onChange={(e) => set({ presence_hours: e.target.value })} />
                  <span className="text-ui text-gray-600">heures</span>
                </div>
                <p className="text-ui-sm text-gray-500 mt-1">
                  Calcul : {formatHours(calc.hours)}{calc.breakLabel ? ` (${calc.breakLabel})` : ''}. Laissez vide pour retenir le calcul, ou corrigez si besoin.
                </p>
              </div>
            </div>
            <div className="p-4 border-t flex justify-end gap-2">
              <button onClick={() => setShowDepartureModal(false)} className="btn btn-secondary">
                Annuler
              </button>
              <button onClick={handleSaveDeparture} className="btn bg-[rgb(var(--c-danger))] text-white hover:bg-[rgb(var(--c-danger))]">
                Enregistrer
              </button>
            </div>
          </div>
        </div>
        )
      })()}
      
      {/* Modal Attentes & Observations */}
      {showExpectationsModal && expectationsModalData.trainee && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div className="fixed inset-0 bg-black/50" onClick={() => setShowExpectationsModal(false)} />
          <div className="relative min-h-full flex items-center justify-center p-4">
            <div className="relative bg-white rounded-ui shadow-md w-full max-w-lg">
              <div className="flex items-center justify-between p-4 border-b">
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-5 h-5 text-[rgb(var(--c-info))]" />
                  <h2 className="text-lg font-semibold">Attentes & Observations</h2>
                </div>
                <button onClick={() => setShowExpectationsModal(false)}>
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <div className="p-4 space-y-4">
                <div className="bg-gray-50 rounded-ui-sm p-3">
                  <p className="font-medium text-gray-900">
                    {expectationsModalData.trainee.first_name} {expectationsModalData.trainee.last_name?.toUpperCase()}
                  </p>
                  <p className="text-ui text-gray-500">
                    {expectationsModalData.trainee.email}
                  </p>
                </div>
                
                <div>
                  <label className="block text-ui font-medium text-gray-700 mb-1">
                    Attentes du stagiaire
                  </label>
                  <textarea
                    value={expectationsModalData.expectations}
                    onChange={(e) => setExpectationsModalData(prev => ({
                      ...prev,
                      expectations: e.target.value
                    }))}
                    placeholder="Attentes saisies par le stagiaire ou à saisir manuellement..."
                    className="input w-full h-24"
                  />
                  <p className="text-ui-sm text-gray-400 mt-1">
                    {expectationsModalData.expectations ? 'Modifiable par l\'admin' : 'Aucune attente renseignée'}
                  </p>
                </div>
                
                <div>
                  <label className="block text-ui font-medium text-gray-700 mb-1">
                    Observation / Adaptation
                  </label>
                  <textarea
                    value={expectationsModalData.observation}
                    onChange={(e) => setExpectationsModalData(prev => ({
                      ...prev,
                      observation: e.target.value
                    }))}
                    placeholder="Réponse aux attentes, adaptation prévue, remarques..."
                    className="input w-full h-24"
                  />
                </div>
              </div>
              
              <div className="flex justify-end gap-2 p-4 border-t bg-gray-50">
                <button
                  onClick={() => setShowExpectationsModal(false)}
                  className="btn btn-secondary"
                >
                  Annuler
                </button>
                {d.suivi && <button
                  onClick={handleSaveExpectations}
                  disabled={savingExpectations}
                  className="btn btn-primary flex items-center gap-2"
                >
                  {savingExpectations ? (
                    <span className="animate-spin"></span>
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  Enregistrer
                </button>}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: Suivi formatif (module optionnel) */}
      {activeTab === 'suivi_formatif' && suiviFormatifOn && session?.id && (session?.courses?.formative_enabled || formativeSummary?.sequences?.length > 0) && (
        <SuiviFormatifTab sessionId={session.id} sessionStatus={session.status} />
      )}

      {/* TAB: Certification SST */}
      {activeTab === 'avis' && session?.courses?.avis_kind && (
        <AvisFormationTab session={session} sessionTrainees={sessionTrainees} trainer={trainer} />
      )}

      {activeTab === 'sst_certification' && isSST && (
        <SSTCertificationTab
          session={session}
          sessionTrainees={sessionTrainees}
          trainer={trainer}
        />
      )}
      
      {/* Modal Date/Heure pour tracking documents */}
      <DateTimePickerModal
        isOpen={dateTimeModal.isOpen}
        onClose={() => setDateTimeModal({ isOpen: false, type: null, currentDate: null })}
        onSave={handleDateTimeSave}
        title={
          dateTimeModal.type === 'convention_sent' 
            ? 'Date et heure d\'envoi de la convention'
            : 'Date et heure de réception de la convention signée'
        }
        currentDate={dateTimeModal.currentDate}
      />

      {/* Modal Email Session */}
      {choixGroupeEnvoi && (
        <ChoixGroupeEnvoi session={choixGroupeEnvoi.session} groupes={choixGroupeEnvoi.groupes} emailType={choixGroupeEnvoi.type}
          onClose={() => setChoixGroupeEnvoi(null)}
          onChoisir={(g) => {
            setGroupeEnvoi({ groupe: g, session: sessionDuGroupe(choixGroupeEnvoi.session, g) })
            setSessionEmailType(choixGroupeEnvoi.type)
            setChoixGroupeEnvoi(null)
            setShowSessionEmailModal(true)
          }} />
      )}
      {showSessionEmailModal && (
        <SessionEmailModal 
          session={groupeEnvoi ? groupeEnvoi.session : session}
          groupe={groupeEnvoi?.groupe || null}
          emailType={sessionEmailType}
          sessionCosts={sessionCosts}
          questions={questions}
          traineeResults={traineeResults}
          onClose={async (wasSent) => {
            const wasAfter = sessionEmailType === 'after'
            setShowSessionEmailModal(false)
            setSessionEmailType(null)
            if (groupeEnvoi) { setGroupeEnvoi(null); setRechargeGroupes((n) => n + 1) }
            // Recharger la session pour refléter les mises à jour (convention_sent, etc.)
            const { data } = await getSession(id)
            if (data) setSession(data)
            // Si "Après formation" envoyé et pas de facture → proposer
            if (wasAfter && wasSent && !sessionHasInvoice) {
              setShowInvoicePrompt(true)
            }
          }}
        />
      )}

      {showStageEmailModal && (
        <StageEmailModal
          session={session}
          onClose={() => setShowStageEmailModal(false)}
        />
      )}
    </div>
    )}
    </div>
  )
}
