// Checks the built site as Cloudflare serves it: the redirects, the headers, that every file in
// dist/ is served as built, and that the repository's other files are not served.
//
//   node scripts/check.mjs                              serves dist/ with `wrangler dev` and checks it
//   node scripts/check.mjs https://ieasybooks.com --wait   waits for this build, then checks the live site
//
// --wait first waits up to two minutes for /release.json to name this build's commit. On the live
// site, Cloudflare's email obfuscation rewrites the pages' mailto link, so a page counts as served
// when it carries the built page's stylesheet and script tags; every other file must match byte
// for byte.
import { spawn } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

const DIST = "dist";
const args = process.argv.slice(2);
const wait = args.includes("--wait");
let base = args.find((a) => !a.startsWith("--"));
const { commit } = JSON.parse(readFileSync(join(DIST, "release.json"), "utf8"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (path) => fetch(new URL(path, base), { redirect: "manual", headers: { "cache-control": "no-cache" } });

async function until(test, seconds, what) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(1000)) {
    try { if (await test()) return; } catch {}
  }
  throw new Error(`timed out waiting for ${what}`);
}

let dev;
if (!base) {
  const port = 8799;
  base = `http://127.0.0.1:${port}`;
  dev = spawn("node_modules/.bin/wrangler", ["dev", "--ip", "127.0.0.1", "--port", String(port)], {
    stdio: ["ignore", "ignore", "inherit"], env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
  });
  await until(async () => (await get("/release.json")).ok, 60, "wrangler dev");
}

try {
  if (wait) {
    await until(async () => (await (await get("/release.json")).json()).commit === commit, 120, `${base} to serve ${commit}`);
  }

  const failures = [];
  const expect = (ok, what) => { if (!ok) failures.push(what); };

  // _redirects
  for (const [from, to, status] of [["/", "/ar/", 302], ["/ar", "/ar/", 301], ["/en", "/en/", 301]]) {
    const r = await get(from);
    const at = r.headers.get("location");
    expect(r.status === status && at && new URL(at, base).pathname === to, `${from}: ${r.status} → ${at}, want ${status} → ${to}`);
  }

  // _headers
  const page = await get("/ar/");
  for (const [name, value] of [
    ["x-frame-options", "DENY"], ["x-content-type-options", "nosniff"],
    ["referrer-policy", "strict-origin-when-cross-origin"], ["permissions-policy", "interest-cohort=()"],
  ]) expect(page.headers.get(name) === value, `/ar/: ${name} is ${page.headers.get(name)}, want ${value}`);
  const font = readdirSync(join(DIST, "assets/fonts"))[0];
  const cache = (await get(`/assets/fonts/${font}`)).headers.get("cache-control") ?? "";
  expect(cache.includes("max-age=31536000") && cache.includes("immutable"), `/assets/fonts/${font}: cache-control is ${cache}`);

  // every built file, as built
  const files = readdirSync(DIST, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && !["_headers", "_redirects"].includes(f.name))
    .map((f) => relative(DIST, join(f.parentPath, f.name)).split(sep).join("/"));
  const tags = (html) => html.match(/<(?:script|link)\b[^>]*>/g) ?? [];
  for (const file of files) {
    const path = `/${file.replace(/(^|\/)index\.html$/, "$1")}`;
    const r = await get(path);
    const built = readFileSync(join(DIST, file));
    if (r.status !== 200) { expect(false, `${path}: ${r.status}`); continue; }
    const served = Buffer.from(await r.arrayBuffer());
    if (file.endsWith(".html") && !dev) {
      const have = new Set(tags(served.toString()));
      const missing = tags(built.toString()).filter((t) => !have.has(t));
      expect(missing.length === 0, `${path}: missing ${missing.join(" ")}`);
    } else expect(served.equals(built), `${path}: differs from dist/${file}`);
  }

  // nothing else
  for (const path of ["/README.md", "/package.json", "/wrangler.jsonc", "/mise.toml", "/scripts/build.mjs", "/_headers", "/_redirects"]) {
    expect((await get(path)).status === 404, `${path} is served`);
  }

  if (failures.length) {
    console.error(`${base}: ${failures.length} problem(s)\n  ${failures.join("\n  ")}`);
    process.exitCode = 1;
  } else console.log(`${base}: ${files.length} files, redirects and headers as built (${commit})`);
} finally {
  dev?.kill();
}
