// Envio do link de acesso. Configurar SMTP_URL (ex.: smtps://usuario:senha@smtp.exemplo.gov.br:465)
// e EMAIL_REMETENTE. Em desenvolvimento (MODO_DEV=1), sem SMTP, o link aparece no terminal.
import nodemailer from 'nodemailer'

let transporte = null
export async function enviarLink(para, link) {
  const assunto = 'Painel do PRI — link de acesso'
  const texto = [
    'Foi solicitado acesso à área da equipe do Painel do PRI.',
    '',
    `Para entrar, abra o link abaixo. Ele vale por ${process.env.LINK_VALIDADE_MIN || 15} minutos e só pode ser usado uma vez:`,
    link,
    '',
    'Se o pedido não foi feito por você, ignore esta mensagem.',
    '',
    'SES/MG · SUBR · CEAR — near@saude.mg.gov.br',
  ].join('\n')
  if (!process.env.SMTP_URL) {
    if (process.env.MODO_DEV === '1') { console.log(`[MODO_DEV] link de acesso para ${para}: ${link}`); return }
    throw new Error('SMTP_URL não definida: não é possível enviar o link de acesso.')
  }
  transporte ??= nodemailer.createTransport(process.env.SMTP_URL)
  await transporte.sendMail({ from: process.env.EMAIL_REMETENTE, to: para, subject: assunto, text: texto })
}
