import { redirect } from '@sveltejs/kit';
import type { Handle, HandleServerError } from '@sveltejs/kit/hooks';
import { clearSession, loadContext, readSession } from '#lib/server/auth.ts';
import { isUuid } from '#lib/server/http.ts';

const PUBLIC = /^\/(login|forgot-password|set-password\/|verify-email\/)/;

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.ctx = null;
	event.locals.sid = null;
	const secure = event.url.protocol === 'https:';
	const session = await readSession(event.cookies, secure);
	if (session) {
		const scope = event.cookies.get('scope');
		const ctx = await loadContext(session.userId, isUuid(scope) ? scope : null);
		if (ctx) {
			event.locals.ctx = ctx;
			event.locals.sid = session.sid;
		} else clearSession(event.cookies);
	}
	if (!event.locals.ctx && !PUBLIC.test(event.url.pathname)) redirect(303, '/login');

	const response = await resolve(event);
	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('X-Frame-Options', 'DENY');
	response.headers.set('Referrer-Policy', 'same-origin');
	response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
	if (secure) response.headers.set('Strict-Transport-Security', 'max-age=31536000');
	// Pages carry tenant data: never cache them.
	response.headers.set('Cache-Control', 'no-store');
	return response;
};

export const handleError: HandleServerError = ({ kind, error }) => {
	// Messages from our own error() calls and framework errors are safe to show.
	if (kind !== 'unknown') return;
	console.error(error);
	return { message: 'Something went wrong. Please try again.' };
};
