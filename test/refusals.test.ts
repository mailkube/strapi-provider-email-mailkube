import { describe, expect, it } from "vitest";

import { MailkubeProviderError } from "../src/errors.js";
import { assertSendable } from "../src/refusals.js";
import { REFUSAL_CASES, VALID } from "./refusal-cases.js";

describe("assertSendable: refusals", () => {
  it.each(REFUSAL_CASES)("refuses $name, naming $key", ({ options, key, hint }) => {
    let caught: unknown;
    try {
      assertSendable(options);
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(MailkubeProviderError);
    const refusal = caught as MailkubeProviderError;
    expect(refusal.permanent).toBe(true);
    expect(refusal.statusCode).toBe(400);
    expect(refusal.message).toContain(key);
    if (hint) {
      expect(refusal.message).toMatch(hint);
    }
  });

  it("never lets the prototype supply a key: JSON __proto__ is refused, nothing is polluted", () => {
    const polluted = JSON.parse(
      '{"__proto__": {"polluted": true}, "to": "b@example.test"}',
    ) as object;

    expect(() => assertSendable(polluted)).toThrow(/__proto__/);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe("assertSendable: what it accepts", () => {
  it("accepts a plain message", () => {
    expect(() => assertSendable(VALID)).not.toThrow();
  });

  it("accepts an empty object, since the API names the missing fields", () => {
    expect(() => assertSendable({})).not.toThrow();
  });

  it("accepts a message whose mailkube key is present but undefined", () => {
    expect(() => assertSendable({ ...VALID, mailkube: undefined })).not.toThrow();
  });

  it("accepts every mapped field in every documented form", () => {
    expect(() =>
      assertSendable({
        from: { name: "A", address: "a@example.test" },
        to: ["b@example.test", { name: "B", email: "b2@example.test" }, ""],
        cc: "c@example.test",
        bcc: [{ email: "d@example.test" }],
        replyTo: { address: "r@example.test" },
        subject: "Hi",
        text: "x",
        html: "<p>x</p>",
        inReplyTo: "<x@example.test>",
        references: ["<a@example.test>", "<b@example.test>"],
        priority: "high",
        headers: { "X-A": "1" },
        attachments: [
          { filename: "a.txt", content: "aGk=", contentType: "text/plain" },
          { filename: "b.bin", content: Buffer.from("hi") },
          { filename: "c.bin", content: new Uint8Array([1, 2]) },
        ],
        mailkube: {
          tags: [{ name: "kind", value: "x" }],
          topic: "t",
          templateId: "id",
          templateVersion: "latest",
          variables: { n: "1" },
          scheduledAt: new Date(),
          batchId: "b",
          idempotencyKey: "order-1234-shipped",
        },
      }),
    ).not.toThrow();
  });

  it("counts undefined, null and an empty string as unset for every optional field", () => {
    const unset = {
      from: undefined,
      to: "",
      cc: null,
      bcc: "",
      replyTo: null,
      subject: "",
      text: null,
      html: undefined,
      inReplyTo: "",
      references: null,
      priority: "",
      headers: null,
      attachments: null,
      mailkube: { idempotencyKey: null, topic: "", templateId: undefined, tags: null },
    };

    expect(() => assertSendable(unset)).not.toThrow();
  });
});
