import postgres from 'postgres';
import { DATABASE_SSL, DATABASE_URL } from '$app/env/private';

export type Sql = postgres.TransactionSql;

let client: postgres.Sql | undefined;
function pool() {
	return (client ??= postgres(DATABASE_URL, {
		ssl: DATABASE_SSL === 'disable' ? false : 'require',
		prepare: false, // required by Supabase's transaction pooler
		max: 3, // small per Lambda instance
		idle_timeout: 20,
		connect_timeout: 10,
		// DATE stays a YYYY-MM-DD string (no timezone shifts)
		types: { date: { to: 1082, from: [1082], serialize: (v: string) => v, parse: (v: string) => v } }
	}));
}

/** Calls that happen before there is a user (login, token links). */
export const anonymous = <T>(fn: (sql: Sql) => Promise<T>) => pool().begin(fn) as Promise<T>;

/** Every authenticated query runs here, so RLS sees the verified identity. */
export function asUser<T>(userId: string, scope: string | null, fn: (sql: Sql) => Promise<T>): Promise<T> {
	return pool().begin(async (sql) => {
		await sql`select set_config('app.user_id', ${userId}, true), set_config('app.scope_vendor', ${scope ?? ''}, true)`;
		return fn(sql);
	}) as Promise<T>;
}
