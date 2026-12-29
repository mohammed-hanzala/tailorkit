import { expect, test } from "vitest";
import { resumeSchema } from "../src/resume/schema.ts";

test("only a name is required", () => {
  expect(resumeSchema.parse({ name: "Ada" })).toMatchObject({ name: "Ada", projects: [] });
});

test.each(["https://example.com", "mailto:a@example.com", "tel:+441234567890"])(
  "accepts the link %s",
  (url) => {
    expect(resumeSchema.safeParse({ name: "Ada", contacts: [{ text: "x", url }] }).success).toBe(true);
  },
);

test.each(["javascript:alert(1)", "file:///etc/passwd", "not a link"])(
  "rejects the link %s",
  (url) => {
    expect(resumeSchema.safeParse({ name: "Ada", contacts: [{ text: "x", url }] }).success).toBe(false);
  },
);

test("rejects unknown fields and blank text", () => {
  expect(resumeSchema.safeParse({ name: "Ada", colour: "red" }).success).toBe(false);
  expect(resumeSchema.safeParse({ name: "  " }).success).toBe(false);
});
