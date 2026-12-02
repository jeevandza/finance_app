import { error } from '@sveltejs/kit';
import { db, isUuid, requireVendor } from '#lib/server/http.ts';
import type { Project } from '#lib/types.ts';

export const load = async (event) => {
	requireVendor(event, 'projects.view');
	if (!isUuid(event.params.id)) error(404, 'Project not found');
	const [project] = await db(event, (sql) => sql<Project[]>`
		select p.*, u.full_name as created_by_name from app.projects p left join app.users u on u.id = p.created_by where p.id = ${event.params.id}`);
	// Same answer for "missing" and "not yours".
	if (!project) error(404, 'Project not found');
	return { project: { ...project } };
};
