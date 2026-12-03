// Compte connecté lu dans la session gardée par la bibliothèque (aucun appel réseau), au lieu de getUser, qui
// interroge le serveur d'authentification à chaque fois (/auth/v1/user : environ 835 appels par jour relevés le 03/12).
// Même forme de réponse que getUser. Sert seulement à connaître l'identifiant ou l'adresse du compte côté écran : la
// base contrôle toujours le jeton elle-même (règles d'accès).
import { supabase } from '../supabase'

export async function utilisateurConnecte() {
  const { data, error } = await supabase.auth.getSession()
  return { data: { user: data?.session?.user ?? null }, error }
}
