import type { Context } from '#lib/types.ts';

declare global {
	namespace App {
		interface Locals {
			ctx: Context | null;
			/** Refresh-token hash identifying the session. */
			sid: string | null;
		}
	}
}
export {};
