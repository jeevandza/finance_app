// Applies supabase/migrations/*.sql once each, in order, each in its own transaction.
// If APP_DB_PASSWORD is set, also enables the app_backend login with that password.
import { readdirSync, readFileSync } from 'node:fs';
import { admin } from './lib.mjs';

const sql = admin();
const dir = new URL('../supabase/migrations/', import.meta.url);
try {
	await sql`create schema if not exists app_meta`;
	await sql`create table if not exists app_meta.migrations (name text primary key, applied_at timestamptz not null default now())`;
	const done = new Set((await sql`select name from app_meta.migrations`).map((r) => r.name));
	for (const name of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
		if (done.has(name)) continue;
		await sql.begin(async (tx) => {
			await tx.unsafe(readFileSync(new URL(name, dir), 'utf8'));
			await tx`insert into app_meta.migrations (name) values (${name})`;
		});
		console.log('applied', name);
	}
	const password = process.env.APP_DB_PASSWORD;
	if (password) {
		if (password.length < 16) throw new Error('APP_DB_PASSWORD must be at least 16 characters');
		const [{ q }] = await sql`select format('alter role app_backend with login password %L', ${password}::text) as q`;
		await sql.unsafe(q);
		console.log('app_backend login enabled');
	}
	console.log('Database is up to date.');
} catch (e) {
	console.error(e.message);
	process.exitCode = 1;
} finally {
	await sql.end();
}
