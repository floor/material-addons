import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const root = fileURLToPath(new URL("../", import.meta.url));

export function readComponents() {
  const parent = join(root, "src/components");
  return readdirSync(parent, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name)
    .sort()
    .flatMap(slug => {
      const file = join(parent, slug, "component.json");
      if (!existsSync(file)) return [];
      return [{ ...JSON.parse(readFileSync(file, "utf8")), slug }];
    });
}

export function componentModules() {
  return readComponents().flatMap(({ slug, build, public: isPublic }) =>
    (build ?? (isPublic ? ["index"] : [])).map(basename => {
      const entry = `src/components/${slug}/${basename}.ts`;
      if (!existsSync(join(root, entry))) throw new Error(`Missing component entry: ${entry}`);
      return {
        name: basename === "index" ? slug : `${slug} ${basename}`,
        entry,
        outDir: `dist/components/${slug}`,
        basename,
      };
    }),
  );
}
