// What search engines are told about adurofie.nesisoft.com. These files hold the same
// facts in four places (index.html, public/robots.txt, public/sitemap.xml, vercel.json),
// and a disagreement between them is invisible until Google reports it, weeks later.
import { expect, test } from 'vitest';
import indexHtml from '../index.html?raw';
import robots from '../public/robots.txt?raw';
import sitemap from '../public/sitemap.xml?raw';
import vercelJson from '../vercel.json?raw';

const head = new DOMParser().parseFromString(indexHtml, 'text/html');
const canonical = head.querySelector('link[rel="canonical"]')?.getAttribute('href');
const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

type HeaderRule = { source: string; headers: { key: string; value: string }[] };
const headerRules: HeaderRule[] = JSON.parse(vercelJson).headers;
const headerFor = (source: string, key: string) =>
  headerRules.find((r) => r.source === source)?.headers.find((h) => h.key.toLowerCase() === key.toLowerCase())?.value;

test('the landing page has one address, and every file names it the same way', () => {
  expect(canonical).toBe('https://adurofie.nesisoft.com/');
  expect(head.querySelector('meta[property="og:url"]')?.getAttribute('content')).toBe(canonical);
  expect(sitemapUrls).toEqual([canonical]);
  expect(head.querySelector('meta[name="robots"]')).toBeNull();
});

test('robots.txt lets the page and the admin be fetched, and points at the sitemap', () => {
  const disallowed = [...robots.matchAll(/^Disallow:\s*(\S*)/gm)].map((m) => m[1]);
  expect(robots).toMatch(/^User-agent: \*$/m);
  expect(disallowed).not.toContain('/');
  // The admin's noindex is a response header: blocking the path would hide it from the crawler
  expect(disallowed.some((path) => '/admin/login'.startsWith(path) && path !== '')).toBe(false);
  expect(robots).toMatch(new RegExp(`^Sitemap: ${new URL('sitemap.xml', canonical!).href.replace(/\./g, '\\.')}$`, 'm'));
});

test('the admin is kept out of search results, and the landing page is not', () => {
  expect(headerFor('/admin', 'X-Robots-Tag')).toBe('noindex');
  expect(headerFor('/admin/:path*', 'X-Robots-Tag')).toBe('noindex');
  const noindexed = headerRules
    .filter((r) => r.headers.some((h) => h.key.toLowerCase() === 'x-robots-tag'))
    .map((r) => r.source);
  expect(noindexed).toEqual(['/admin', '/admin/:path*']);
});

test('the built files, whose names change with every build, are cached for good', () => {
  expect(headerFor('/assets/:path*', 'Cache-Control')).toBe('public, max-age=31536000, immutable');
});

test('the structured data parses, names the product and its page, and carries no prices', () => {
  const blocks = [...head.querySelectorAll('script[type="application/ld+json"]')];
  expect(blocks).toHaveLength(1);
  const items: Record<string, unknown>[] = JSON.parse(blocks[0].textContent ?? '');
  const byType = Object.fromEntries(items.map((item) => [item['@type'], item]));
  expect(byType.WebSite).toMatchObject({ name: 'Adurofie PMS', url: canonical });
  expect(byType.SoftwareApplication).toMatchObject({ name: 'Adurofie PMS', url: canonical, operatingSystem: 'Windows 10, Windows 11' });
  // Prices are the Tier Configs page's: a copy here would go stale the day one changes
  expect(JSON.stringify(items)).not.toMatch(/"(offers|price|priceCurrency)"/);
});
