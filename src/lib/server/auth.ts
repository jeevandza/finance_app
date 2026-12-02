import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import type { Cookies } from '@sveltejs/kit';
import { dev } from '$app/env';
import { JWT_SECRET } from '$app/env/private';
import { anonymous, asUser } from './db';
import type { Context } from '#lib/types.ts';

const ACCESS_MINUTES = 15;
const REFRESH_DAYS = 30;
const COST = 12;
const ISSUER = 'vendor-ledger';
const AUDIENCE = 'vendor-ledger-web';
const key = () => new TextEncoder().encode(JWT_SECRET);

export const newToken = () => randomBytes(32).toString('base64url');
export const hashToken = (t: string) => createHash('sha256').update(t).digest('hex');
export const hashPassword = (p: string) => bcrypt.hash(p, COST);

// Compared against when the account does not exist, so timing reveals nothing.
const DUMMY = bcrypt.hashSync('no-such-account', COST);
export const verifyPassword = async (password: string, hash: string | null | undefined) =>
	(await bcrypt.compare(password, hash || DUMMY)) && !!hash;

// secure cookies everywhere except the local dev server and plain-http localhost builds
const cookieOptions = (cookies: Cookies, secure: boolean) => ({ path: '/', httpOnly: true, sameSite: 'lax' as const, secure: secure && !dev });

async function setAccess(cookies: Cookies, userId: string, sid: string, secure: boolean) {
	const jwt = await new SignJWT({ sid }).setProtectedHeader({ alg: 'HS256' }).setSubject(userId)
		.setIssuer(ISSUER).setAudience(AUDIENCE).setIssuedAt().setExpirationTime(`${ACCESS_MINUTES}m`).sign(key());
	cookies.set('at', jwt, { ...cookieOptions(cookies, secure), maxAge: ACCESS_MINUTES * 60 });
}
const setRefresh = (cookies: Cookies, token: string, secure: boolean) =>
	cookies.set('rt', token, { ...cookieOptions(cookies, secure), maxAge: REFRESH_DAYS * 86400 });

export async function startSession(cookies: Cookies, userId: string, secure: boolean) {
	const refresh = newToken();
	const sid = hashToken(refresh);
	await anonymous((sql) => sql`select app.session_create(${userId}, ${sid}, ${REFRESH_DAYS})`);
	setRefresh(cookies, refresh, secure);
	await setAccess(cookies, userId, sid, secure);
}

export function clearSession(cookies: Cookies) {
	for (const name of ['at', 'rt', 'scope']) cookies.delete(name, { path: '/' });
}
export async function endSession(cookies: Cookies, sid: string | null) {
	if (sid) await anonymous((sql) => sql`select app.session_revoke(${sid})`);
	clearSession(cookies);
}

/** Verify the access token, or rotate the refresh token. Returns null when signed out. */
export async function readSession(cookies: Cookies, secure: boolean): Promise<{ userId: string; sid: string } | null> {
	const access = cookies.get('at');
	if (access) {
		try {
			const { payload } = await jwtVerify(access, key(), { issuer: ISSUER, audience: AUDIENCE, algorithms: ['HS256'] });
			const userId = payload.sub!;
			const sid = String(payload.sid);
			const [row] = await anonymous((sql) => sql`select app.session_alive(${userId}, ${sid}) as alive`);
			if (row.alive) return { userId, sid };
		} catch (e) {
			if (!(e instanceof Error && 'code' in e && String(e.code).startsWith('ERR_J'))) throw e;
		}
	}
	const refresh = cookies.get('rt');
	if (!refresh) return null;
	const old = hashToken(refresh);
	const next = newToken();
	const [row] = await anonymous((sql) => sql`select * from app.session_refresh(${old}, ${hashToken(next)})`);
	if (!row) {
		clearSession(cookies);
		return null;
	}
	const sid = row.rotated ? hashToken(next) : old;
	if (row.rotated) setRefresh(cookies, next, secure);
	await setAccess(cookies, row.user_id, sid, secure);
	return { userId: row.user_id, sid };
}

/** Fresh from the database on every request, so deactivation applies immediately. */
export function loadContext(userId: string, scope: string | null): Promise<Context | null> {
	return asUser(userId, scope, async (sql) => {
		const [u] = await sql`
			select u.id, u.full_name, u.email, u.is_super_admin, u.is_vendor_admin, r.role_name, v.id as vendor_id, v.business_name
			from app.users u
			left join app.roles r on r.id = u.role_id
			left join app.vendors v on v.id = app.vendor_id()
			where u.id = app.uid()`;
		if (!u) return null;
		const perms = await sql`select permission_key as k from app.permissions where app.has_perm(permission_key)`;
		const restrictions = await sql`select restriction_key as k from app.data_restrictions where app.can_see(restriction_key)`;
		return {
			user: { id: u.id, fullName: u.full_name, email: u.email, isSuper: u.is_super_admin, isVendorAdmin: u.is_vendor_admin, roleName: u.role_name },
			vendor: u.vendor_id ? { id: u.vendor_id, name: u.business_name } : null,
			perms: perms.map((p) => p.k),
			restrictions: restrictions.map((p) => p.k)
		};
	});
}
