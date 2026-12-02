import { randomUUID } from 'node:crypto';
import type { RequestEvent } from '@sveltejs/kit';
import { appLink, sendLink } from './mail';
import { hashToken, newToken } from './auth';
import { attempt, db, failed, isUuid, mustAffect, parseForm, type FormState } from './http';
import type { Sql } from './db';
import { materialSchema, paymentSchema, projectSchema } from '#lib/validation.ts';

const orNull = (v: string) => (v === '' ? null : v);

/** Create an invite link for a user; email it, or hand it to the inviter when email is not configured. */
export async function invite(event: Pick<RequestEvent, 'locals'>, userId: string): Promise<FormState> {
	const token = newToken();
	const user = await db(event, async (sql) => {
		await sql`select app.token_invite(${userId}, ${hashToken(token)})`;
		const [u] = await sql`select email from app.users where id = ${userId}`;
		return u;
	});
	const link = appLink(`/set-password/${token}`);
	const sent = await sendLink(user.email, 'Your invitation', 'An account was created for you. Set your password here (valid 72 hours):', link);
	return sent ? { ok: `Invitation emailed to ${user.email}` } : { ok: `Email is not set up. Share this link with ${user.email} privately (valid 72 hours).`, link };
}

/** Add, edit and reverse actions shared by every page that shows transactions. */
export const txnActions = {
	addMaterial: async (event: RequestEvent) => saveTxn(event, 'material'),
	addPayment: async (event: RequestEvent) => saveTxn(event, 'payment'),
	reverse: async (event: RequestEvent) => {
		const form = await event.request.formData();
		const id = String(form.get('id'));
		const kind = String(form.get('kind'));
		const reason = String(form.get('reason') ?? '').trim().slice(0, 500);
		if (!isUuid(id) || (kind !== 'material' && kind !== 'payment')) return failed(400, { error: 'Invalid request' });
		if (!reason) return failed(400, { error: 'Enter a reason for the reversal.' });
		return attempt(async () => {
			await db(event, async (sql) => {
				const table = sql(kind === 'material' ? 'app.materials' : 'app.payments');
				mustAffect(await sql`update ${table} set status = 'reversed', reversal_reason = ${reason} where id = ${id} and status = 'posted'`);
			});
			return { ok: 'Entry reversed' };
		});
	}
};

/** `id` present = edit. `client_request_id` makes a resubmitted form harmless. */
async function saveTxn(event: RequestEvent, kind: 'material' | 'payment') {
	const parsed = await parseForm(event.request, kind === 'material' ? materialSchema : paymentSchema);
	if (parsed.invalid) return parsed.invalid;
	const id = parsed.raw.id;
	const requestId = isUuid(parsed.raw.client_request_id) ? parsed.raw.client_request_id : randomUUID();
	const values = Object.fromEntries(Object.entries(parsed.data as Record<string, string>).map(([k, v]) => [k, orNull(v)]));
	const table = (sql: Sql) => sql(kind === 'material' ? 'app.materials' : 'app.payments');
	return attempt(async () => {
		await db(event, async (sql) => {
			if (id) {
				if (!isUuid(id)) return;
				const { project_id: _fixed, ...changes } = values;
				void _fixed;
				mustAffect(await sql`update ${table(sql)} set ${sql(changes)} where id = ${id} and status = 'posted'`);
			} else {
				await sql`insert into ${table(sql)} ${sql({ ...values, client_request_id: requestId })} on conflict (client_request_id) do nothing`;
			}
		});
		return { ok: id ? 'Changes saved' : kind === 'material' ? 'Material added' : 'Payment recorded' };
	}, parsed.values);
}

export async function saveProject(event: RequestEvent, id?: string) {
	const parsed = await parseForm(event.request, projectSchema);
	if (parsed.invalid) return parsed.invalid;
	const values = Object.fromEntries(Object.entries(parsed.data!).map(([k, v]) => [k, orNull(v as string)]));
	return attempt(async () => {
		await db(event, async (sql) => {
			if (id) mustAffect(await sql`update app.projects set ${sql(values)} where id = ${id}`);
			else await sql`insert into app.projects ${sql({ ...values, id: randomUUID() })}`;
		});
		return { ok: id ? 'Project updated' : 'Project created' };
	}, parsed.values);
}
