import type { Config } from "../config"
import { log } from "../logger"

export type Email = { to: string; subject: string; text: string }

export interface Mailer {
  send(email: Email): Promise<void>
}

/**
 * Development and tests: emails are kept in memory (the last 50) and logged without their
 * links. Config refuses this driver outside development and test.
 */
export class LogMailer implements Mailer {
  readonly outbox: (Email & { at: Date })[] = []
  async send(email: Email) {
    this.outbox.push({ ...email, at: new Date() })
    if (this.outbox.length > 50) this.outbox.shift()
    log.info("email.logged", { subject: email.subject })
  }
}

/** Any SMTP provider. nodemailer loads only when used, so workers don't need it. */
export class SmtpMailer implements Mailer {
  private transport: Promise<{ sendMail(message: object): Promise<unknown> }>
  constructor(
    url: string,
    private readonly from: string,
  ) {
    this.transport = import("nodemailer").then((m) => m.default.createTransport(url))
  }
  async send(email: Email) {
    const transport = await this.transport
    await transport.sendMail({
      from: this.from,
      to: email.to,
      subject: email.subject,
      text: email.text,
    })
    log.info("email.sent", { subject: email.subject })
  }
}

export function createMailer(config: Config): Mailer {
  return config.EMAIL_DRIVER === "smtp"
    ? new SmtpMailer(config.SMTP_URL!, config.EMAIL_FROM)
    : new LogMailer()
}

/** Plain-text emails: no tracking pixels, no remote images, one link each. */
export const emails = {
  verify: (link: string): Omit<Email, "to"> => ({
    subject: "Confirm your Filemora email address",
    text: [
      "Confirm your email address to finish setting up your Filemora account:",
      "",
      link,
      "",
      "The link works once and expires in 24 hours.",
      "If you didn't create an account, ignore this email.",
    ].join("\n"),
  }),
  reset: (link: string): Omit<Email, "to"> => ({
    subject: "Reset your Filemora password",
    text: [
      "Someone asked to reset the password for your Filemora account. To choose a new one:",
      "",
      link,
      "",
      "The link works once and expires in 1 hour. Resetting signs you out everywhere.",
      "If you didn't ask for this, ignore this email: your password stays the same.",
    ].join("\n"),
  }),
  passwordChanged: (): Omit<Email, "to"> => ({
    subject: "Your Filemora password was changed",
    text: [
      "The password for your Filemora account was just changed, and other devices were signed out.",
      "",
      "If this wasn't you, reset your password straight away from the sign-in page.",
    ].join("\n"),
  }),
  deleted: (): Omit<Email, "to"> => ({
    subject: "Your Filemora account was deleted",
    text: [
      "Your Filemora account has been deleted, along with its files, processing history and settings.",
      "",
      "Billing records required for accounting are kept as described in our privacy policy.",
    ].join("\n"),
  }),
}
