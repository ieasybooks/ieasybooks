// Copies the site into dist/, the directory Wrangler uploads (wrangler.jsonc), so the repository's
// other files (README.md, package.json, scripts/, …) are never served. release.json names the
// commit, so a check can tell when a deploy is live (scripts/check.mjs --wait).
import { execFileSync } from "node:child_process";
import { cpSync, rmSync, writeFileSync } from "node:fs";
import { basename } from "node:path";

const SITE = [
  "ar", "en", "assets",
  "apple-touch-icon.png", "favicon.ico", "robots.txt", "site.webmanifest", "sitemap.xml",
  "_headers", "_redirects",
];
const DIST = "dist";

rmSync(DIST, { recursive: true, force: true });
for (const entry of SITE) {
  cpSync(entry, `${DIST}/${entry}`, { recursive: true, filter: (src) => basename(src) !== ".DS_Store" });
}

const commit = process.env.GITHUB_SHA || execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
writeFileSync(`${DIST}/release.json`, `${JSON.stringify({ commit })}\n`);
console.log(`dist/ is ready for ${commit}`);
