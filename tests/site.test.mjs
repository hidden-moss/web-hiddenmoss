import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const read = path => readFileSync(new URL(path, root), "utf8");
const html = read("index.html");
const ORIGIN = "https://hiddenmoss.com/";

test("homepage names the studio in its title, heading and description", () => {
  assert.match(html, /<title>Hidden Moss — [^<]+<\/title>/);
  assert.match(html, /<h1 class="visually-hidden">Hidden Moss<\/h1>/);
  assert.equal(html.match(/<h1\b/g).length, 1);
  const description = html.match(/<meta name="description" content="([^"]+)"/)[1];
  assert(description.length >= 40 && description.length <= 160, description);
});

test("search and sharing metadata points at files that exist on the canonical origin", () => {
  assert(html.includes(`<link rel="canonical" href="${ORIGIN}" />`));
  assert(html.includes(`<meta property="og:url" content="${ORIGIN}" />`));
  assert(html.includes('<meta name="twitter:card" content="summary_large_image" />'));
  const absolute = [...html.matchAll(/"(https:\/\/hiddenmoss\.com\/[^"#]+)"/g)].map(match => match[1]);
  assert(absolute.some(url => url.endsWith("og-image.png")));
  for (const url of absolute) assert(existsSync(new URL(url.slice(ORIGIN.length), root)), url);
  for (const file of ["favicon.ico", "apple-touch-icon.png"]) {
    assert(html.includes(`href="/${file}"`), file);
    assert(existsSync(new URL(file, root)), file);
  }
  // PNG header: width and height are big-endian at bytes 16 and 20.
  const card = readFileSync(new URL("og-image.png", root));
  assert.deepEqual([card.readUInt32BE(16), card.readUInt32BE(20)], [1200, 630]);
});

test("structured data is valid JSON and lists the same profiles as the footer", () => {
  const data = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const organization = data["@graph"].find(node => node["@type"] === "Organization");
  assert.equal(organization.name, "Hidden Moss");
  assert.equal(organization.url, ORIGIN);
  const footer = [...html.match(/<footer>[\s\S]*<\/footer>/)[0].matchAll(/href="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(organization.sameAs, footer);
});

test("robots and sitemap expose the homepage to crawlers", () => {
  const robots = read("robots.txt");
  assert.match(robots, /^User-agent: \*\nAllow: \/$/m);
  assert(robots.includes(`Sitemap: ${ORIGIN}sitemap.xml`));
  assert(read("sitemap.xml").includes(`<loc>${ORIGIN}</loc>`));
});

test("preloaded modules and the dot source exist so the first paint is not delayed by 404s", () => {
  const hrefs = [...html.matchAll(/<link rel="(?:modulepreload|preload)" href="([^"]+)"/g)].map(match => match[1]);
  assert.equal(hrefs.length, 8);
  for (const href of hrefs) assert(existsSync(new URL(href, root)), href);
});
