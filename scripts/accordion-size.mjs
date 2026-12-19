// The Accordion's gzip budgets: 4.5 KiB JS and 1.5 KiB CSS (sections 3+1 plus table 1.5+0.5).
import { gzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
import * as sass from "sass";

const LIMIT_JS = 4608;
const LIMIT_CSS = 1536;
const js = readFileSync("dist/components/accordion/index.mjs");
const css = Buffer.from(sass.compile("src/styles/components/_accordion.scss", {
  loadPaths: ["node_modules"], style: "compressed", logger: sass.Logger.silent,
}).css);
const jsSize = gzipSync(js, { level: 9 }).length;
const cssSize = gzipSync(css, { level: 9 }).length;
const kb = (bytes) => (bytes / 1024).toFixed(2);
console.log(`Accordion JS: ${js.length} B raw, ${jsSize} B gzip (budget ${LIMIT_JS} B)`);
console.log(`Accordion CSS: ${css.length} B raw, ${cssSize} B gzip (budget ${LIMIT_CSS} B)`);
if (jsSize >= LIMIT_JS) throw new Error(`Accordion JS is ${kb(jsSize)} KiB gzip, over the ${kb(LIMIT_JS)} KiB budget`);
if (cssSize >= LIMIT_CSS) throw new Error(`Accordion CSS is ${kb(cssSize)} KiB gzip, over the ${kb(LIMIT_CSS)} KiB budget`);
