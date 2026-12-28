import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrast } from "@/lib/theme";

const source = (f: string) => readFileSync(f, "utf8").replace(/\r\n/g, "\n");

describe("the button that makes a decision final is red", () => {
  it.each([
    ["app/admin/(panel)/codes/forms.tsx", "t.cancelConfirm"],
    ["app/admin/(panel)/securite/passkeys.tsx", "t.removeConfirm"],
    ["app/admin/(panel)/studios/[slug]/status-form.tsx", "t.suspendConfirm"],
    ["app/admin/(panel)/studios/[slug]/domain-form.tsx", "t.removeConfirm"],
    ["app/d/[slug]/acomptes/page.tsx", "t.releaseConfirm"],
    ["app/d/[slug]/agenda/page.tsx", "t.regenerateConfirm"],
    ["app/d/[slug]/equipe/forms.tsx", "you ? t.leave : t.remove"],
    ["app/d/[slug]/r/[ref]/page.tsx", "t.declineConfirm"],
    ["app/s/[host]/mes-reservations/page.tsx", "t.cancelConfirm"],
    ["app/s/[host]/mes-reservations/page.tsx", "t.forgetConfirm"],
  ])("%s: %s", (file, label) => {
    const buttons = source(file).match(/<(SubmitButton|WaitButton|button)\b[\s\S]*?<\/\1>/g) ?? [];
    expect(buttons.find((b) => b.includes(label))).toMatch(/dangerBtn|dangerPill/);
  });
});

it.each([":root, .light", "html[data-theme=\"dark\"] .app"])("the red button is readable and stands out: %s", (selector) => {
  const css = source("app/globals.css");
  const block = css.slice(css.indexOf(`${selector} {`), css.indexOf("}", css.indexOf(`${selector} {`)));
  const c = Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));
  expect(contrast(c["on-danger"], c.danger)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(c["on-danger"], c["danger-hover"])).toBeGreaterThanOrEqual(4.5);
  for (const ground of ["surface", "raised"]) expect(contrast(c.danger, c[ground])).toBeGreaterThanOrEqual(3);
});

describe("links are 44 px tall on phones", () => {
  it.each([
    ["app/s/[host]/reserver/page.tsx", "href={`tel:${studio.contact_phone}`}"],
    ["app/s/[host]/reserver/page.tsx", "href={`mailto:${studio.contact_email}`}"],
    ["app/admin/verification/form.tsx", "{t.noCamera}"],
    ["app/admin/(panel)/studios/[slug]/page.tsx", "{fr.admin.studios}"],
  ])("%s: %s", (file, marker) => {
    const text = source(file);
    const tag = text.split(/<(?=a |Link |summary )/).find((p) => p.split(/<\/(?:a|Link|summary)>/)[0].includes(marker))!;
    const shared = tag.includes("${contact}") ? /const contact = "([^"]*)"/.exec(text)![1] : "";
    expect(tag.split(/<\/(?:a|Link|summary)>/)[0] + shared).toMatch(/min-h-11/);
  });
});
