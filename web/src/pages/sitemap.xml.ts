// The sitemap, built from the catalogue data so a new module or preset shows up
// without editing this file. Static output: the endpoint is prerendered at build.
import type { APIRoute } from 'astro';
import { catalogue } from '../data';

export const GET: APIRoute = ({ site }) => {
  const url = (path: string) => new URL(path, site!).href;
  const paths = [
    '/',
    ...catalogue.modules.map((m) => `/modules/${m.name}/`),
    ...catalogue.presets.map((p) => `/presets/${p.name}/`),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths
    .map((p) => `  <url><loc>${url(p)}</loc></url>`)
    .join('\n')}\n</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
