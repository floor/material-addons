import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { root } from "./component-inventory.mjs";
import { componentChecks } from "./generate-components.mjs";

const requested = process.argv.slice(2);
const separator = requested.indexOf("--");
const names = separator === -1 ? requested : requested.slice(0, separator);
const extra = separator === -1 ? [] : requested.slice(separator + 1);
const inventory = componentChecks();
const byName = new Map(inventory.map(check => [check.script.replace(/^check:/, ""), check]));
const checks = names.length ? names.map(name => {
  const check = byName.get(name);
  assert.ok(check, `Unknown component check: ${name}`);
  return check;
}) : inventory;

for (const { title, command } of checks) {
  const [runner, ...args] = command.split(/\s+/);
  console.log(process.env.GITHUB_ACTIONS ? `::group::${title}` : title);
  const result = spawnSync(runner, [...args, ...extra], { cwd: root, stdio: "inherit" });
  if (process.env.GITHUB_ACTIONS) console.log("::endgroup::");
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
