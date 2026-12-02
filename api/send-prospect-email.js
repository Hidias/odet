// api/send-prospect-email.js
// Envoi d'un email de suivi commercial à un prospect ou un client, avec signature de l'expéditeur.
// Expéditeur : la configuration email de l'utilisateur connecté uniquement (pas de repli vers la boîte d'un tiers).

import { getSupabaseAdmin, getMailer, sendWithRetry, getOrg, getSender, wrapEmailHTML, decrypt, expediteur } from './_lib/mailer.js'
import { saveToSentFolder } from './_lib/save-to-sent.js'
import { requireRight, SALES } from './_lib/auth.js'
import { withErrorLog } from './_lib/errors.js'
import { htmlEnTexte } from '../src/core/html.js'

const supabase = getSupabaseAdmin()

export const config = {
  api: { bodyParser: { sizeLimit: '8mb' } },
  maxDuration: 30,
}

// Boîte de l'utilisateur appelant uniquement : aucun appel automatique n'utilise cette route
async function pickMailer(userId) {
  const m = await getMailer(supabase, userId)
  if (m.error) return { error: 'Configurez votre compte email dans Paramètres > Comptes email' }
  return m
}

async function handler(req, res) {
  const ctx = await requireRight(req, res, 'commercial.prospection.gerer', SALES, SALES)
  if (!ctx) return
  req.user = ctx.user
  req.profile = ctx.profile
  if (req.method !== 'POST') return res.status(405).json({ error: 'Méthode non autorisée' })

  let transporter = null
  const sentBy = req.profile?.display_name || [req.profile?.first_name, req.profile?.last_name].filter(Boolean).join(' ') || ''

  try {
    const { to, subject, body, prospectSiren, clientId, prospectName, templateType, attachments, signatureVariant } = req.body || {}
    if (!to || !subject || !body) {
      return res.status(400).json({ error: 'Paramètres manquants : to, subject, body requis' })
    }

    const org = await getOrg(supabase)
    const mailer = await pickMailer(req.user.id)
    if (mailer.error) return res.status(400).json({ error: mailer.error })
    const { emailConfig } = mailer
    transporter = mailer.transporter
    const sender = await getSender(supabase, emailConfig.email)
    const senderEmail = emailConfig.email

    const htmlBase = wrapEmailHTML(body, sender, org, signatureVariant || 'standard')
    // Prospection (RGPD art. 14 et 21) : origine des coordonnées et opposition simple, dans chaque email à un prospect
    // (pas pour un client déjà suivi). Texte neutre, nom de l'organisme réglé dans l'identité.
    const mention = !clientId
      ? `<p style="margin-top:24px;font-size:11px;line-height:1.4;color:#6b7280">Vos coordonnées professionnelles proviennent de sources publiques (répertoire des entreprises, annuaires professionnels) ou d'un échange précédent. ${String(org.name || '').replace(/[<>&"]/g, '')} les utilise pour vous présenter ses services. Pour ne plus recevoir de messages, répondez simplement « Ne plus me contacter ».</p>`
      : ''
    const html = mention ? (htmlBase.includes('</body>') ? htmlBase.replace('</body>', `${mention}</body>`) : htmlBase + mention) : htmlBase
    const bccSet = new Set([senderEmail, org.email_bcc].filter(Boolean))
    bccSet.delete(to)

    const mailOptions = {
      from: expediteur(sender, org, senderEmail),
      replyTo: `"${sender.name}" <${senderEmail}>`,
      to,
      bcc: [...bccSet].join(', ') || undefined,
      subject,
      html,
      attachments: [],
    }
    if (Array.isArray(attachments)) {
      for (const att of attachments) {
        if (att.base64 && att.filename) {
          mailOptions.attachments.push({ filename: att.filename, content: Buffer.from(att.base64, 'base64'), contentType: att.contentType || 'application/pdf' })
        }
      }
    }

    await sendWithRetry(transporter, mailOptions, 3)
    try { transporter.close() } catch {}

    if (!org.demo_mode) {
      saveToSentFolder(emailConfig, decrypt(emailConfig.smtp_password_encrypted), mailOptions).catch((err) => {
        console.warn('Copie dans Envoyés impossible (non bloquant) :', err.message)
      })
    }

    try {
      await supabase.from('prospect_email_logs').insert({
        prospect_siren: prospectSiren || null,
        client_id: clientId || null,
        prospect_name: prospectName || null,
        to_email: to,
        from_email: senderEmail,
        subject,
        template_type: templateType || 'custom',
        body_preview: htmlEnTexte(body).substring(0, 500),
        sent_by: sentBy || sender.name,
        status: 'sent',
      })
    } catch (logErr) {
      console.error('Journal email (non bloquant) :', logErr.message)
    }

    return res.status(200).json({ success: true })
  } catch (error) {
    console.error('Envoi email prospect :', error)
    if (transporter) try { transporter.close() } catch {}
    try {
      await supabase.from('prospect_email_logs').insert({
        prospect_siren: req.body?.prospectSiren || null,
        prospect_name: req.body?.prospectName || null,
        to_email: req.body?.to || '',
        from_email: '',
        subject: req.body?.subject || '',
        template_type: req.body?.templateType || 'custom',
        sent_by: sentBy,
        status: 'error',
        error_message: error.message,
      })
    } catch {}
    return res.status(500).json({ error: error.message || 'Erreur lors de l\'envoi' })
  }
}

export default withErrorLog(handler, 'send-prospect-email')
