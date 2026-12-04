// Refus d'un mot de passe par Supabase Auth, en français (choix du mot de passe, espace client,
// création d'un compte entreprise). Supabase renvoie le code 'weak_password' avec ses raisons :
// 'pwned' (mot de passe présent dans des fuites connues), 'length', 'characters'.
// Sans erreur reconnue, le message d'origine est gardé.

export function messageMotDePasse(err, defaut = 'Mot de passe refusé') {
  if (!err) return ''
  const code = err.code || ''
  const raisons = Array.isArray(err.reasons) ? err.reasons : []
  const texte = String(err.message || '')
  if (code === 'weak_password' || /password.*(weak|pwned|leak)/i.test(texte)) {
    if (raisons.includes('pwned') || /pwned|leak|known/i.test(texte)) {
      return 'Ce mot de passe figure dans des fuites de données connues : choisissez-en un autre.'
    }
    if (raisons.includes('length')) return 'Mot de passe trop court : choisissez-en un plus long.'
    if (raisons.includes('characters')) return 'Mot de passe trop simple : mélangez lettres, chiffres et signes.'
    return 'Mot de passe trop faible : choisissez-en un autre.'
  }
  if (code === 'same_password') return 'Le nouveau mot de passe doit être différent de l\'ancien.'
  return texte || defaut
}
