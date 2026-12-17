import type { APIRoute } from 'astro';
import { categories } from '../data/registry.ts';

// The list the search box loads the first time it is opened.
export const GET: APIRoute = () => {
  const items = categories.flatMap((c) =>
    c.tools.map((t) => ({ s: t.slug, n: t.name, c: c.name, g: t.group, r: t.ready ? 1 : 0 })),
  );
  return new Response(JSON.stringify(items), { headers: { 'Content-Type': 'application/json' } });
};
