// api/validations-mail.js
// Mail aux personnes qui doivent valider une demande (0535, absences en deux étapes) : la base crée une notification
// « validation » par étape (audience profils) ; cette route envoie le même avis par mail à chacune de ces personnes.
// Appelée par la base (public.validation_mails_tick, toutes les 2 minutes, seulement s'il y a un mail en attente de
// moins de 2 jours), ou à la main par le super administrateur.
// Boîte d'envoi : celle par défaut de l'organisme (contact@ chez GLD), sinon le repli des mails internes.
// Chaque notification est réservée par la base avant l'envoi (mailed_at) : un mail ne part jamais deux fois ; un échec
// est journalisé et n'est pas repris seul (la notification reste dans la cloche et sur le téléphone).
// Mode démonstration ou préversion : le transporteur redirige vers l'adresse de test (createTransporter).

import { requireCronOrRole, getAdminClient, SA } from './_lib/auth.js'
import { withErrorLog } from './_lib/errors.js'
import { withJobLog } from './_lib/taches.js'
import { internalMailer, appUrl } from './_lib/internal.js'
import { boutonHTML } from './_lib/mailer.js'

export const config = { maxDuration: 60 }

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

export function mailValidation({ title, message, link }, prenom, base) {
  const url = `${base}${link || '/'}`
  const bonjour = prenom ? `Bonjour ${prenom},` : 'Bonjour,'
  const lignes = [bonjour, '', `Une demande attend votre validation dans l'application : ${title}.`]
  if (message) lignes.push(message)
  lignes.push('', `Pour la traiter : ${url}`, '', 'Ce message est envoyé automatiquement, inutile d\'y répondre.')
  const html = `<div style="font-family: Arial, sans-serif; font-size: 15px; color: #222222; line-height: 1.5;">
<p style="margin: 0 0 12px 0;">${esc(bonjour)}</p>
<p style="margin: 0 0 4px 0;">Une demande attend votre validation dans l'application : <strong>${esc(title)}</strong>.</p>
${message ? `<p style="margin: 0 0 4px 0;">${esc(message)}</p>` : ''}
${boutonHTML(url, 'Ouvrir la demande')}
<p style="margin: 0; font-size: 12px; color: #666666;">Ce message est envoyé automatiquement, inutile d'y répondre.</p>
</div>`
  return { sujet: title, texte: lignes.join('\n'), html }
}

async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ error: 'Méthode non autorisée' })
  const ctx = await requireCronOrRole(req, res, SA)
  if (!ctx) return
  const admin = getAdminClient()
  const base = appUrl(req)
  if (!base) return res.status(200).json({ ok: true, envoyes: 0, raison: 'adresse de l\'application inconnue (APP_URL)' })
  // Boîte d'envoi d'abord : sans elle, rien n'est réservé (la tâche réessaie au passage suivant)
  const mailer = await internalMailer(admin)
  if (mailer.error) return res.status(200).json({ ok: true, envoyes: 0, raison: mailer.error })
  const resultats = []
  try {
    const { data, error } = await admin.rpc('validation_mails_reserver', { p_limite: 20 })
    if (error) return res.status(500).json({ error: error.code || 'erreur' })
    for (const n of data || []) {
      for (const d of n.destinataires || []) {
        if (!d?.email) continue
        const mail = mailValidation(n, d.prenom, base)
        try {
          await mailer.transporter.sendMail({ from: mailer.from, to: d.email, subject: mail.sujet, text: mail.texte, html: mail.html })
          resultats.push({ notification: n.id, ok: true })
        } catch (e) {
          resultats.push({ notification: n.id, ok: false, erreur: String(e?.code || e?.message || 'échec').slice(0, 120) })
        }
      }
    }
  } finally { try { mailer.transporter.close() } catch { /* rien */ } }
  return res.status(200).json({ ok: true, envoyes: resultats.filter((r) => r.ok).length, echecs: resultats.filter((r) => !r.ok) })
}

export default withErrorLog(withJobLog(handler, 'validations-mail'), 'validations-mail')
