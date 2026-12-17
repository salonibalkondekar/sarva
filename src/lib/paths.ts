// Every link goes through here so the /sarva prefix is added in one place.
const base = import.meta.env.BASE_URL.replace(/\/$/, '');

export function href(path: string): string {
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${base}${p}`;
}
export const toolHref = (slug: string) => href(`/tools/${slug}/`);
export const categoryHref = (id: string) => href(`/${id}/`);
