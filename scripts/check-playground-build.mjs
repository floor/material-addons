import assert from "node:assert/strict";

assert.equal(typeof globalThis.document, "undefined");
assert.equal(typeof globalThis.window, "undefined");

const { FIRST_FIT, renderPlayground, renderPlaygrounds } = await import("../dist/components/playground/index.mjs");
const { renderFrame, resolveLayout } = await import("../dist/components/playground/layouts.mjs");
const { validatePlaygroundPage } = await import("../dist/components/playground/schema.mjs");

assert.match(FIRST_FIT, /^<script>.*window\.playgroundFirstFit.*<\/script>$/s);

const figure = renderFrame(resolveLayout("phone"), "<p>Preview</p>");
assert.match(figure, /playground__frame--phone/);
assert.match(figure, /<p>Preview<\/p>/);

const value = { key: "small", name: "small preview", figure };
const options = { id: "size", slug: "dialog", values: [value] };
const block = renderPlayground(options, value);
assert.ok(block.includes(figure));
assert.match(block, /window\.playgroundFirstFit\?\.\(/);
assert.equal(renderPlaygrounds(options), `<div class="playground-group">${block}</div>`);

assert.deepEqual(validatePlaygroundPage({
  component: "dialog",
  groups: [{ key: "size", title: "Size", text: "Choose a size", layout: "phone", values: [{ label: "Small" }] }],
}), []);

console.log("Built playground, layouts, and schema import and render in Bun without window or document.");
