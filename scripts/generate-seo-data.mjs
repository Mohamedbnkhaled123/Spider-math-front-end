import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = fs.existsSync(path.resolve(process.cwd(), 'public'))
  ? process.cwd()
  : path.resolve(__dirname, '..');

// Generate clean public/sitemap.xml with real platform routes only
const sitemapPath = path.resolve(projectRoot, 'public/sitemap.xml');
const currentDate = new Date().toISOString().split('T')[0];

const coreRoutes = [
  { path: '', priority: '1.0', changefreq: 'daily' },
  { path: 'placement-test', priority: '0.8', changefreq: 'weekly' },
  { path: 'login', priority: '0.6', changefreq: 'monthly' }
];

let xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
`;

// Add core routes
for (const r of coreRoutes) {
  const url = `https://www.spider-math.com${r.path ? '/' + r.path : ''}`;
  xml += `  <url>
    <loc>${url}</loc>
    <lastmod>${currentDate}</lastmod>
    <changefreq>${r.changefreq}</changefreq>
    <priority>${r.priority}</priority>
  </url>\n`;
}

xml += `</urlset>\n`;

fs.writeFileSync(sitemapPath, xml, 'utf8');
console.log(`[SUCCESS] Wrote public/sitemap.xml: ${sitemapPath} (${coreRoutes.length} URLs)`);
