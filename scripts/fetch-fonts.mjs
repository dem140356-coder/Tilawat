// Downloads the Google Fonts used by the app and bundles them inside the APK so
// Arabic text looks right even with no internet. If anything fails, the app still
// works (it falls back to system fonts).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const HTML = "www/index.html";
const OUT = "www/fonts";
let html = fs.readFileSync(HTML, "utf8");
const m = html.match(/<link[^>]+href="(https:\/\/fonts\.googleapis\.com\/css2[^"]+)"[^>]*>/);
if (!m) { console.log("No Google Fonts link found - skipping."); process.exit(0); }

try {
  const UA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";
  const res = await fetch(m[1].replace(/&amp;/g, "&"), { headers: { "User-Agent": UA } });
  if (!res.ok) throw new Error("css http " + res.status);
  let css = await res.text();
  fs.mkdirSync(OUT, { recursive: true });
  const urls = [...new Set([...css.matchAll(/url\((https:\/\/[^)]+)\)/g)].map((x) => x[1]))];
  let ok = 0;
  for (const u of urls) {
    const r = await fetch(u);
    if (!r.ok) throw new Error("font http " + r.status);
    const buf = Buffer.from(await r.arrayBuffer());
    const name = crypto.createHash("sha1").update(u).digest("hex").slice(0, 16) + ".woff2";
    fs.writeFileSync(path.join(OUT, name), buf);
    css = css.split(u).join(name);
    ok++;
  }
  fs.writeFileSync(path.join(OUT, "fonts.css"), css);
  html = html.replace(m[0], '<link rel="stylesheet" href="fonts/fonts.css">');
  fs.writeFileSync(HTML, html);
  console.log(`Bundled ${ok} font files.`);
} catch (e) {
  console.warn("Font bundling skipped:", e.message);
}
