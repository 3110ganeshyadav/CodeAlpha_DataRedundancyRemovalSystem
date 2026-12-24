import fs from "node:fs";
import { build } from "esbuild";

const read = (path) => fs.readFileSync(path, "utf8");
const font = fs.readFileSync("public/geist.woff2").toString("base64");
const favicon = fs.readFileSync("public/favicon.svg").toString("base64");
const styles = read("app/globals.css").replace(
  "/geist.woff2",
  "data:font/woff2;base64," + font,
);
fs.mkdirSync("web", { recursive: true });
for (const local of [true, false]) {
  const { outputFiles } = await build({
    entryPoints: ["app/start.tsx"],
    write: false,
    bundle: true,
    minify: true,
    legalComments: "inline",
    target: "es2022",
    format: "iife",
    jsx: "automatic",
    define: {
      "process.env.NODE_ENV": '"production"',
      __LOCAL__: String(local),
    },
  });
  const js = outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
  const page = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src data:; img-src data:; connect-src ${local ? "'none'" : "'self'"}; base-uri 'none'; form-action 'none'">
<title>ClearSift — ${local ? "Offline" : "Cloud"} | Data Redundancy Removal System</title>
<link rel="icon" href="data:image/svg+xml;base64,${favicon}"><style>${styles}</style>
</head><body><div id="root"></div><noscript>Enable JavaScript to open ClearSift.</noscript>
<script>${js}</script></body></html>`;
  const output = local ? "START_HERE.html" : "web/index.html";
  fs.writeFileSync(output, page);
  console.log("Created", output, Buffer.byteLength(page), "bytes");
}
