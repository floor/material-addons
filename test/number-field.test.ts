import { expect, test } from "bun:test";
import { installDom } from "./utils/dom";
import { createForm } from "../src/components/form";
import { createNumberField } from "../src/components/number-field";

installDom();

test("the number field loads numeric values and tracks steps in a form", () => {
  const form = createForm({
    layout: [[createNumberField, "info.weight", { label: "Weight", step: 0.1 }]],
    data: { weight: 0.1 },
    container: document.body,
  });
  expect(form.getData()).toEqual({ weight: 0.1 });
  form.setData({ weight: 0.2 }, true);
  expect(form.isModified()).toBe(false);
  form.element.querySelector<HTMLButtonElement>('[aria-label="Increase Weight"]')!.click();
  expect(form.getData()).toEqual({ weight: 0.3 });
  expect(form.isModified()).toBe(true);
  form.destroy();
});
