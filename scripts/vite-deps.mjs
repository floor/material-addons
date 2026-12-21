// The entries Vite's optimizer has to know before a browser check starts. A
// dependency it finds only once the page is open makes it re-optimize and reload
// the page under the check. One list, every browser check's `optimizeDeps.include`.
//
// What the package itself imports is read from the source, so a component that
// starts to use another part of material cannot leave the list behind.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SRC = fileURLToPath(new URL("../src", import.meta.url));
const VALUE_IMPORT = /^(?:import|export)\s+(?!type\b)(?:[^"';]*?\sfrom\s+)?["'](material(?:\/[^"']+)?)["']/gm;

const imported = readdirSync(SRC, { recursive: true })
  .filter((file) => file.endsWith(".ts") && !file.endsWith(".d.ts"))
  .flatMap((file) => [...readFileSync(join(SRC, file), "utf8").matchAll(VALUE_IMPORT)].map((match) => match[1]));

// What only the fixtures under test/browser import.
const FIXTURES = [
  "material/components/checkbox",
  "material/components/divider",
  "material/elements/css/checkbox",
  "material/elements/css/menu",
  "material/elements/css/ripple",
  "material/core/utils",
  "vlist",
];

export const MATERIAL_DEPS = [...new Set([...imported, ...FIXTURES])].sort();
