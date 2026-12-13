// Writes public/sitemap.xml: the home page, /recipes and every /recipes/<id>
// from the seed data in Backend/recipes_110_with_tags.json.
// Run by hand (`npm run sitemap`) and commit the output, so the Netlify build
// never depends on the Render API being awake.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE_URL = 'https://com661-fullstack-assignment.netlify.app';

const here = dirname(fileURLToPath(import.meta.url));
const dataFile = resolve(here, '../../Backend/recipes_110_with_tags.json');
const outFile = resolve(here, '../public/sitemap.xml');

const recipes = JSON.parse(readFileSync(dataFile, 'utf8'));
const ids = [...new Set(recipes.map(r => r.recipe_id))]
  .filter(id => Number.isInteger(id) && id > 0)
  .sort((a, b) => a - b);

const urls = ['/', '/recipes', ...ids.map(id => `/recipes/${id}`)];

const xml =
  '<?xml version="1.0" encoding="UTF-8"?>\n' +
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  urls.map(path => `  <url><loc>${SITE_URL}${path}</loc></url>`).join('\n') +
  '\n</urlset>\n';

writeFileSync(outFile, xml);
console.log(`sitemap.xml: ${urls.length} URLs (${ids.length} recipes)`);
