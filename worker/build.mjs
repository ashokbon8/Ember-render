import { readFileSync, writeFileSync, readdirSync, mkdirSync } from "node:fs";
import { extname } from "node:path";
const types = {
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".html": "text/html; charset=utf-8",
  ".zip": "application/zip",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".mp4": "video/mp4",
  ".woff2": "font/woff2",
  ".json": "application/json",
};
const assets = {};
for (const path of readdirSync("dist", {
  recursive: true,
  withFileTypes: true,
})) {
  if (!path.isFile() || path.parentPath.startsWith("dist/server")) continue;
  const file = path.parentPath + "/" + path.name;
  let bytes = readFileSync(file);
  if (file === "dist/index.html") {
    bytes = Buffer.from(
      bytes.toString().replace('content="static"', 'content="sites"'),
    );
  }
  const mime = types[extname(file)];
  if (!mime) throw Error("Unknown asset type: " + file);
  assets[file.slice(4)] = [mime, bytes.toString("base64")];
}
const source = readFileSync("worker/index.mjs", "utf8");
if (!source.includes("const assets = {};"))
  throw Error("Missing worker asset table");
mkdirSync("dist/server", { recursive: true });
writeFileSync(
  "dist/server/index.js",
  source.replace(
    "const assets = {};",
    "const assets = " + JSON.stringify(assets) + ";",
  ),
);
console.log(
  "Bundled",
  Object.keys(assets).length,
  "static files with private Sites identity handling.",
);
