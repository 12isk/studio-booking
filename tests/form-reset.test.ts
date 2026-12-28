import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

// React resets a form once its action is done. Text fields keep their value, but a select or a checkbox held in state
// goes back to what it was when the page opened: the screen then lies, and the next save sends the old choice.
const heldInState = [/<select\b(?:(?!<option|<select)[^])*?\svalue=\{/, /<input\b(?:(?!<input)[^])*?\schecked=\{/];

const forms = ["app", "components"].flatMap((dir) =>
  readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx")).flatMap((f) => {
    const file = `${dir}/${f.replaceAll("\\", "/")}`;
    return readFileSync(file, "utf8").split(/(?=<form\b)/).slice(1)
      .map((part) => part.split("</form>")[0])
      .filter((form) => heldInState.some((r) => r.test(form)))
      .map((form) => ({ file, opening: form.split(/\r?\n/)[0] }));
  }));

it("finds the forms this is about", () => expect(forms.length).toBeGreaterThanOrEqual(5));

it.each(forms)("keeps the choice on screen after a save: $file", ({ opening }) => {
  expect(opening).toContain("onReset={(e) => e.preventDefault()}");
});
