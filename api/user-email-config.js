// api/user-email-config.js
// Comptes email d'envoi de l'utilisateur connecté : lecture, test de connexion, enregistrement, suppression.
// Le serveur SMTP est fourni par l'utilisateur (hôte, port, sécurité) ; le mot de passe est chiffré en base.

import nodemailer from 'nodemailer'
import { promises as dns } from 'node:dns'
import { getSupabaseAdmin, encrypt } from './_lib/mailer.js'
import { requireRight, OFFICE_WRITE } from './_lib/auth.js'
import { withErrorLog } from './_lib/errors.js'

const supabase = getSupabaseAdmin()

// Préréglages courants ; l'utilisateur peut saisir n'importe quel serveur
export const SMTP_PRESETS = {
  'ionos-basic': { smtp_host: 'smtp.ionos.fr', smtp_port: 587, smtp_secure: false, imap_host: 'imap.ionos.fr' },
  'ionos-exchange': { smtp_host: 'smtp.exchange.ionos.eu', smtp_port: 587, smtp_secure: false, imap_host: 'exchange.ionos.eu' },
  ovh: { smtp_host: 'ssl0.ovh.net', smtp_port: 587, smtp_secure: false, imap_host: 'ssl0.ovh.net' },
  gmail: { smtp_host: 'smtp.gmail.com', smtp_port: 587, smtp_secure: false, imap_host: 'imap.gmail.com' },
  outlook: { smtp_host: 'smtp.office365.com', smtp_port: 587, smtp_secure: false, imap_host: 'outlook.office365.com' },
  orange: { smtp_host: 'smtp.orange.fr', smtp_port: 465, smtp_secure: true, imap_host: 'imap.orange.fr' },
  // o2switch : un serveur par hébergement (nom.o2switch.net), le même pour l'envoi et la réception ; port 465 SSL, IMAP 993
  // SSL, identifiant = adresse complète (faq.o2switch.fr, « Créer et gérer des adresses emails »). Pas de serveur en dur.
  o2switch: { smtp_host: '', smtp_port: 465, smtp_secure: true, imap_host: '' },
}

// Fournisseur d'une adresse d'après ses serveurs de messagerie (MX) : Gmail et Google Workspace, Microsoft 365, IONOS,
// OVH, Orange. Sert à préremplir le formulaire : la personne n'a qu'à saisir son adresse et son mot de passe.
async function detecterFournisseur(email) {
  const domaine = String(email || '').split('@')[1]?.trim().toLowerCase()
  if (!domaine) return null
  if (/^(gmail|googlemail)\.com$/.test(domaine)) return 'gmail'
  if (/^(outlook|hotmail|live)\.(com|fr)$/.test(domaine)) return 'outlook'
  if (/^(orange|wanadoo)\.fr$/.test(domaine)) return 'orange'
  try {
    const mx = await Promise.race([dns.resolveMx(domaine), new Promise((_, rej) => setTimeout(() => rej(new Error('délai')), 4000))])
    const hotes = (mx || []).map((m) => String(m.exchange || '').toLowerCase()).join(' ')
    if (/google(mail)?\.com|googlemail/.test(hotes)) return 'gmail'
    if (/outlook\.com|protection\.outlook/.test(hotes)) return 'outlook'
    if (/ionos|1and1|kundenserver/.test(hotes)) return /exchange/.test(hotes) ? 'ionos-exchange' : 'ionos-basic'
    if (/ovh\.net/.test(hotes)) return 'ovh'
    if (/orange\.fr/.test(hotes)) return 'orange'
    if (/o2switch\.net/.test(hotes)) return 'o2switch'
  } catch { /* domaine inconnu ou réseau : pas de proposition */ }
  return null
}

export function smtpSettings(body, existing) {
  const preset = body.preset ? SMTP_PRESETS[body.preset] : null
  const smtp_host = String(body.smtpHost || preset?.smtp_host || existing?.smtp_host || '').trim().toLowerCase()
  return {
    smtp_host,
    smtp_port: Number(body.smtpPort || preset?.smtp_port || existing?.smtp_port || 587),
    smtp_secure: typeof body.smtpSecure === 'boolean' ? body.smtpSecure : (preset?.smtp_secure ?? existing?.smtp_secure ?? false),
    // o2switch (et tout serveur *.o2switch.net) : la réception est sur le même serveur que l'envoi
    imap_host: body.imapHost || preset?.imap_host || (/\.o2switch\.net$/.test(smtp_host) ? smtp_host : null) || existing?.imap_host || null,
  }
}

// Réglages déjà employés dans l'organisme pour le même domaine (ex. le serveur o2switch saisi par le premier collègue) :
// proposés tels quels, pour que personne n'ait à les ressaisir. Jamais de mot de passe ni d'adresse d'un collègue.
async function reglagesDuDomaine(email) {
  const domaine = String(email || '').split('@')[1]?.trim().toLowerCase()
  if (!domaine || !/^[a-z0-9.-]+$/.test(domaine)) return null
  const { data } = await supabase.from('user_email_configs').select('email, smtp_host, smtp_port, smtp_secure, imap_host')
    .ilike('email', `%@${domaine}`).eq('is_active', true).not('last_tested_at', 'is', null).limit(20)
  const ok = (data || []).find((c) => String(c.email).toLowerCase().endsWith(`@${domaine}`) && String(c.smtp_host || '').length > 0)
  return ok ? { smtpHost: ok.smtp_host, smtpPort: ok.smtp_port, smtpSecure: !!ok.smtp_secure, imapHost: ok.imap_host || null } : null
}

async function handler(req, res) {
  // Personnel qui envoie des emails : les rôles externes et « lecture » (dont les techniciens de terrain) n'ont pas de boîte
  const ctx = await requireRight(req, res, 'organisation.preferences.gerer', OFFICE_WRITE, OFFICE_WRITE)
  if (!ctx) return
  const userId = ctx.user.id
  const { method } = req

  try {
    if (method === 'GET' && req.query?.detect) {
      const [preset, reglages] = await Promise.all([detecterFournisseur(req.query.detect), reglagesDuDomaine(req.query.detect)])
      return res.status(200).json({ preset, reglages })
    }

    if (method === 'GET') {
      const { data, error } = await supabase
        .from('user_email_configs')
        .select('id, user_id, email, smtp_host, smtp_port, smtp_secure, imap_host, is_active, last_tested_at')
        .eq('user_id', userId)
        .order('email')
      if (error) return res.status(500).json({ error: error.message })
      return res.status(200).json({ data: data?.[0] || null, configs: data || [], presets: SMTP_PRESETS })
    }

    if (method === 'POST') {
      const { email, password: motDePasse, signatureImage, testConnection, sendTest } = req.body || {}
      if (!email) return res.status(400).json({ error: 'Adresse email requise' })
      const cleanEmail = String(email).trim().toLowerCase()

      const { data: existing } = await supabase
        .from('user_email_configs').select('*').eq('user_id', userId).eq('email', cleanEmail).maybeSingle()
      const smtp = smtpSettings(req.body || {}, existing)
      if (!smtp.smtp_host) return res.status(400).json({ error: 'Serveur SMTP requis' })
      // Gmail : le mot de passe d'application s'affiche en 4 blocs séparés par des espaces ; collé tel quel, il est
      // refusé (535 BadCredentials). Il ne contient jamais d'espace : on les retire.
      const password = /(^|\.)gmail\.com$|(^|\.)googlemail\.com$/i.test(smtp.smtp_host) && motDePasse
        ? String(motDePasse).replace(/\s+/g, '') : motDePasse

      if (testConnection) {
        if (!password) return res.status(400).json({ error: 'Mot de passe requis pour tester' })
        const transporter = nodemailer.createTransport({
          host: smtp.smtp_host, port: smtp.smtp_port, secure: smtp.smtp_secure,
          auth: { user: cleanEmail, pass: password },
          tls: { rejectUnauthorized: false }, connectionTimeout: 10000, greetingTimeout: 10000,
        })
        try {
          await transporter.verify()
          // « Tester l'envoi » : un vrai email de la boîte vers elle-même (jamais vers quelqu'un d'autre)
          if (sendTest) {
            await transporter.sendMail({
              from: cleanEmail, to: cleanEmail,
              subject: "Test d'envoi : votre boîte est prête",
              text: "Ce message confirme que l'outil peut envoyer des emails depuis votre boîte. Vous pouvez enregistrer le compte, puis supprimer ce message.",
            })
            return res.status(200).json({ success: true, message: `Email de test envoyé à ${cleanEmail}` })
          }
          return res.status(200).json({ success: true, message: 'Connexion SMTP réussie' })
        } catch (error) {
          const gmail = /gmail\.com$/i.test(smtp.smtp_host) && /535|BadCredentials|Username and Password not accepted/i.test(error.message || '')
          return res.status(400).json({ success: false, error: gmail
            ? 'Gmail refuse la connexion : utilisez un mot de passe d\'application (validation en deux étapes activée, puis compte Google › Sécurité › Mots de passe des applications), pas le mot de passe habituel du compte.'
            : `SMTP : ${error.message}` })
        } finally {
          try { transporter.close() } catch {}
        }
      }

      const payload = {
        email: cleanEmail,
        ...smtp,
        signature_image: signatureImage || null,
        is_active: true,
        last_tested_at: new Date().toISOString(),
      }
      if (password) payload.smtp_password_encrypted = encrypt(password)

      if (existing) {
        const { error } = await supabase.from('user_email_configs').update(payload).eq('id', existing.id)
        if (error) throw error
      } else {
        if (!password) return res.status(400).json({ error: 'Mot de passe requis pour un nouveau compte' })
        const { error } = await supabase.from('user_email_configs').insert([{ user_id: userId, ...payload }])
        if (error) throw error
      }
      return res.status(200).json({ success: true, message: 'Configuration enregistrée' })
    }

    if (method === 'DELETE') {
      const email = String(req.query?.email || '').trim().toLowerCase()
      let q = supabase.from('user_email_configs').delete().eq('user_id', userId)
      if (email) q = q.eq('email', email)
      const { error } = await q
      if (error) throw error
      return res.status(200).json({ success: true, message: 'Configuration supprimée' })
    }

    return res.status(405).json({ error: 'Méthode non autorisée' })
  } catch (error) {
    console.error('user-email-config :', error.message)
    return res.status(500).json({ error: error.message })
  }
}

export default withErrorLog(handler, 'user-email-config')
