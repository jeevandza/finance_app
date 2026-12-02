import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import type { z } from 'zod';
import { asUser, type Sql } from './db';
import type { Context } from '#lib/types.ts';

export function requireUser(event: Pick<RequestEvent, 'locals'>): Context {
	if (!event.locals.ctx) redirect(303, '/login');
	return event.locals.ctx;
}
export const can = (ctx: Context, perm: string) => ctx.perms.includes(perm);

export function requirePerm(event: Pick<RequestEvent, 'locals'>, perm: string): Context {
	const ctx = requireUser(event);
	if (!can(ctx, perm)) error(403, 'You do not have permission to view this.');
	return ctx;
}
/** Pages that only make sense inside a company. */
export function requireVendor(event: Pick<RequestEvent, 'locals'>, perm: string) {
	const ctx = requirePerm(event, perm);
	if (!ctx.vendor) redirect(303, ctx.user.isSuper ? '/vendors' : '/dashboard');
	return ctx as Context & { vendor: NonNullable<Context['vendor']> };
}
export function requireSuper(event: Pick<RequestEvent, 'locals'>) {
	const ctx = requireUser(event);
	if (!ctx.user.isSuper) error(403, 'Super Admin only.');
	return ctx;
}

/** Run queries as the signed-in user. */
export function db<T>(event: Pick<RequestEvent, 'locals'>, fn: (sql: Sql) => Promise<T>) {
	const ctx = requireUser(event);
	return asUser(ctx.user.id, ctx.vendor?.id ?? null, fn);
}

export const isUuid = (v: string | null | undefined): v is string => !!v && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

export function message(e: unknown): string {
	const x = e as { code?: string; message?: string; constraint_name?: string };
	if (x.code === '42501') return /row-level security|permission denied/.test(x.message ?? '') ? "You don't have permission to do that." : x.message!;
	if (x.code === '23505') return x.constraint_name === 'users_email_unique' ? 'That email is already in use.' : x.constraint_name === 'roles_name_per_vendor' ? 'A role with that name already exists.' : x.message?.includes('email') ? x.message : 'That record already exists.';
	if (x.code === '23503') return x.message?.includes('role') ? x.message : 'This record is in use and cannot be removed.';
	if (x.code === '23514') {
		if (x.constraint_name === 'selling_not_below_purchase') return 'Selling price cannot be lower than purchase price.';
		if (x.constraint_name === 'reversal_complete') return 'Enter a reason for the reversal.';
		return x.constraint_name ? 'Some values are not allowed. Check the form.' : x.message!;
	}
	return '';
}

export type { FormState } from '#lib/form.ts';
import type { FormState } from '#lib/form.ts';

export const failed = (status: number, state: FormState) => fail(status, state);

/** Parse a form with a schema; on failure return field errors and the typed values (never passwords). */
export async function parseForm<T extends z.ZodType>(request: Request, schema: T) {
	const form = await request.formData();
	const values: Record<string, string> = {};
	for (const [k, v] of form) if (typeof v === 'string') values[k] = v;
	const parsed = schema.safeParse(values);
	const safe = Object.fromEntries(Object.entries(values).filter(([k]) => !/password|confirm|current/.test(k)));
	if (parsed.success) return { data: parsed.data as z.output<T>, values: safe, raw: values, invalid: null };
	const errors: Record<string, string> = {};
	for (const issue of parsed.error.issues) errors[String(issue.path[0])] ??= issue.message;
	return { data: null, values: safe, raw: values, invalid: fail(400, { errors, values: safe, error: 'Check the highlighted fields.' } as FormState) };
}

/** Run a write; turn expected database errors into a form message. */
export async function attempt(run: () => Promise<FormState | void>, values?: Record<string, string>) {
	try {
		return (await run()) ?? { ok: 'Saved' };
	} catch (e) {
		const text = message(e);
		if (!text) throw e;
		return fail(400, { error: text, values } as FormState);
	}
}

/** UPDATE/DELETE that touched nothing means RLS refused it. */
export function mustAffect(result: { count: number }) {
	if (!result.count) throw Object.assign(new Error('permission denied'), { code: '42501' });
}
