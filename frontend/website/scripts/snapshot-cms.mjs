/**
 * Saves the CMS's current published content and its images as the website's offline fallback
 * (see lib/cms/fallback.ts). Run with the backend up, then commit the result:
 *
 *   pnpm --filter landing-page snapshot:cms
 *
 * CMS_URL overrides the gateway (default http://localhost:8080). The gateway's host also picks
 * the site whose content is saved.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const CMS_URL = process.env.CMS_URL ?? "http://localhost:8080";
const root = path.join(import.meta.dirname, "..");
const snapshot = {};

/** fetch() that waits out the gateway's rate limit. */
async function get(url) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url);
    if (res.status !== 429 || attempt === 10) return res;
    await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
  }
}

/** Fetches one public endpoint and stores its body under the key lib/cms/fallback.ts looks up. */
async function save(endpoint, params = {}, { optional = false } = {}) {
  const query = new URLSearchParams(params);
  query.sort();
  const key = query.size ? `${endpoint}?${query}` : endpoint;
  const res = await get(`${CMS_URL}/content-service${key}`);
  if (optional && [400, 404].includes(res.status)) return null; // not published
  // A partial snapshot would silently replace a good one, so any failure stops the run.
  if (!res.ok) throw new Error(`${key}: ${res.status} ${res.statusText}`);
  snapshot[key] = await res.json();
  return snapshot[key].data;
}

await save("/v1/home");
await save("/v1/about");

const nav = await save("/v1/services");
for (const category of nav.categories) {
  for (const service of category.services) await save(`/v1/services/${category.slug}/${service.slug}`);
}

for (const post of await save("/v1/posts")) await save(`/v1/posts/${post.slug}`);

for (const kind of ["post-categories", "post-tags"]) {
  for (const term of await save(`/v1/${kind}`)) {
    await save(`/v1/${kind}/${term.slug}`);
    if (kind === "post-tags") await save("/v1/posts", { tag: term.name });
  }
}

/** Every page of the case study listing, unfiltered and per category. */
async function saveCaseStudies(category) {
  const filter = category ? { category } : {};
  const first = await save("/v1/case-studies", { ...filter, page: 1, size: 6 });
  for (let page = 2; page <= first.totalPages; page++) {
    await save("/v1/case-studies", { ...filter, page, size: 6 });
  }
  return first;
}
const { categories } = await saveCaseStudies();
for (const category of categories) await saveCaseStudies(category.name ?? category);
for (const key of Object.keys(snapshot).filter((k) => k.startsWith("/v1/case-studies?"))) {
  for (const { slug } of snapshot[key].data.items) {
    if (!snapshot[`/v1/case-studies/${slug}`]) await save(`/v1/case-studies/${slug}`);
  }
}

// Industry pages have no list endpoint: take the ones the saved content links to.
const links = JSON.stringify(snapshot).matchAll(/\/industries\/([a-z0-9-]+)/g);
for (const slug of new Set(Array.from(links, (m) => m[1]))) await save(`/v1/industries/${slug}`, {}, { optional: true });

// Copy every referenced image under public/fallback and point the snapshot at the copies.
let json = JSON.stringify(snapshot, null, 1);
const media = new Set(json.match(/\/media-service\/[\w./-]+/g));
for (const src of media) {
  const res = await get(`${CMS_URL}${src}`);
  if (!res.ok) throw new Error(`${src}: ${res.status} ${res.statusText}`);
  const file = path.join(root, "public", "fallback", src);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, Buffer.from(await res.arrayBuffer()));
}
json = json.replaceAll("/media-service/", "/fallback/media-service/");
await writeFile(path.join(root, "lib", "cms", "fallback-snapshot.json"), `${json}\n`);

console.log(`Saved ${Object.keys(snapshot).length} responses and ${media.size} images.`);
