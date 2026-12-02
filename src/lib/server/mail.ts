import nodemailer from 'nodemailer';
import { APP_URL, MAIL_FROM, SMTP_URL } from '$app/env/private';

export const appLink = (path: string) => new URL(path, APP_URL).toString();

/** Returns true when an email was handed to the mail server. Links carry tokens and are never logged. */
export async function sendLink(to: string, subject: string, intro: string, link: string): Promise<boolean> {
	if (!SMTP_URL) return false;
	try {
		await nodemailer.createTransport(SMTP_URL).sendMail({ from: MAIL_FROM, to, subject, text: `${intro}\n\n${link}\n\nIf you did not expect this, ignore this email.` });
		return true;
	} catch (e) {
		console.error('Email delivery failed:', e instanceof Error ? e.message : e);
		return false;
	}
}
