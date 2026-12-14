import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const root = fileURLToPath(new URL("../", import.meta.url));

export function readComponents(rootDir = root) {
  const parent = join(rootDir, "src/components");
  return readdirSync(parent, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name)
    .sort()
    .flatMap(slug => {
      const file = join(parent, slug, "component.json");
      if (!existsSync(file)) return [];
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error(`Invalid component name: ${slug}`);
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

export function componentElements(rootDir = root) {
  return readComponents(rootDir).filter(component => component.element).map(({ slug, element, public: isPublic }) => {
    const entry = `src/elements/${slug}.ts`;
    const shadow = `src/styles/elements/_${slug}.scss`;
    if (!isPublic || !existsSync(join(rootDir, entry))) {
      throw new Error(`Component element ${slug} requires a public component and ${entry}`);
    }
    return { slug, entry, barrel: element.barrel, shadow: existsSync(join(rootDir, shadow)) ? shadow : undefined };
  });
}
