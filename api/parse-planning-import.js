import { requireRight, MANAGERS } from './_lib/auth.js'
import { withErrorLog } from './_lib/errors.js'
// api/parse-planning-import.js
// Lit un planning copié-collé depuis la plateforme d'un donneur d'ordre et retourne des sessions structurées

async function handler(req, res) {
  const ctx = await requireRight(req, res, 'formation.sessions.creer', MANAGERS, MANAGERS)
  if (!ctx) return
  req.user = ctx.user
  req.profile = ctx.profile
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  try {
    const { rawText, baseTitle } = req.body

    if (!rawText || rawText.trim().length < 20) {
      return res.status(400).json({ error: 'Texte trop court pour être analysé' })
    }

    const systemPrompt = `Tu es un assistant qui analyse des plannings de formation copiés-collés depuis des plateformes de donneurs d'ordre (organismes qui sous-traitent des formations).

Tu dois extraire les données structurées et retourner UNIQUEMENT du JSON valide, sans aucun texte avant ou après.

RÈGLES D'EXTRACTION :
1. Identifie chaque JOUR de formation distinct (par date)
2. Pour chaque jour, liste les numéros de session actifs ce jour-là (format type "2026-02-046")  
3. Compte les stagiaires UNIQUES par jour (un stagiaire qui apparaît dans plusieurs sessions le même jour = 1 seul)
4. Détecte le lieu si mentionné
5. Détecte les horaires si mentionnés
6. Un stagiaire peut revenir sur plusieurs jours (sa session dure plusieurs jours) — il compte 1 par jour mais c'est toujours le même numéro de session

FORMAT DE SORTIE (JSON strict) :
{
  "days": [
    {
      "date": "2026-02-02",
      "session_refs": ["2026-02-046", "2026-02-048"],
      "nb_trainees": 4,
      "trainee_names": ["Prénom NOM", "Prénom NOM"],
      "location": "Centre de formation, 12 rue de l'Exemple, 00000 Ville",
      "start_time": "08:00",
      "end_time": "17:00"
    }
  ],
  "total_unique_trainees": 8,
  "all_trainee_names": ["Prénom NOM", "..."],
  "detected_training_type": "CACES R.489",
  "detected_client": "Nom du donneur d'ordre",
  "notes": "Remarques éventuelles sur le parsing"
}`

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 8000,
        system: systemPrompt,
        messages: [{
          role: 'user',
          content: `Analyse ce planning copié-collé et retourne le JSON structuré :\n\n${rawText.substring(0, 50000)}`
        }]
      })
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(error.error?.message || 'Erreur du service d\'IA')
    }

    const data = await response.json()
    const rawResponse = data.content[0].text

    // Parser le JSON depuis la réponse
    let parsed
    try {
      // Nettoyer si l'IA a mis des backticks
      const cleaned = rawResponse.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim()
      parsed = JSON.parse(cleaned)
    } catch (parseErr) {
      console.error('JSON parse error:', rawResponse.substring(0, 500))
      return res.status(500).json({ error: 'Erreur de parsing JSON', raw: rawResponse.substring(0, 1000) })
    }

    return res.status(200).json(parsed)

  } catch (err) {
    console.error('Parse planning error:', err)
    return res.status(500).json({ error: err.message || 'Erreur interne' })
  }
}

export default withErrorLog(handler, 'parse-planning-import')
