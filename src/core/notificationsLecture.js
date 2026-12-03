// Lecture des notifications propre à chaque compte (0535, avant le 11/12).
// Avant 0535, notifications.read_at était commun : « Tout marquer comme lu » par un compte vidait la cloche des autres.
// Depuis 0535, chaque compte note ses lectures dans notification_reads (une ligne par notification et par compte,
// règles d'accès : ses propres lignes seulement). read_at n'est plus écrit par l'interface ; une notification déjà
// marquée lue avant 0535 reste lue pour tout le monde (aucune reprise de données).

import { supabase } from './supabase'

// Colonnes à demander : la notification et la lecture du compte connecté (les règles ne renvoient que la sienne)
export const NOTIF_SELECT = '*, notification_reads(read_at)'

export const estLue = (n) => !!n?.read_at || (Array.isArray(n?.notification_reads) && n.notification_reads.length > 0)

// Marque lues pour le compte connecté ; une notification déjà lue par lui est ignorée sans erreur
export async function marquerLues(ids) {
  const liste = [...new Set((ids || []).filter(Boolean))]
  if (!liste.length) return { error: null }
  return supabase.from('notification_reads')
    .upsert(liste.map((id) => ({ notification_id: id })), { onConflict: 'notification_id,profile_id', ignoreDuplicates: true })
}
