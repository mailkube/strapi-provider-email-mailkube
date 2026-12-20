import { describe, expect, it } from "vitest";

import { toHeaders } from "../src/headers.js";
import { toSendParams, type MailkubeSendOptions } from "../src/payload.js";
import { wireBody } from "./helpers.js";

const BASE = { to: "b@example.test", subject: "Hi", text: "x" };
const SETTINGS = { defaultFrom: "a@example.test" };

/**
 * Map one message's headers as the provider does and return what the SDK sends.
 * @param options - The send options beyond the base message.
 * @returns The wire headers.
 */
async function wire(options: Partial<MailkubeSendOptions>): Promise<unknown> {
  return (await wireBody(toSendParams({ ...BASE, ...options }, SETTINGS))).headers;
}

describe("headers", () => {
  it("sends custom headers with lowercase names", async () => {
    expect(await wire({ headers: { "X-Campaign": "spring", "X-Tenant": "42" } })).toEqual({
      "x-campaign": "spring",
      "x-tenant": "42",
    });
  });

  it("sends inReplyTo as given", async () => {
    expect(await wire({ inReplyTo: "<first@example.test>" })).toEqual({
      "in-reply-to": "<first@example.test>",
    });
  });

  it("sends references as a string, and a list joined with spaces", async () => {
    expect(await wire({ references: "<root@example.test>" })).toEqual({
      references: "<root@example.test>",
    });
    expect(await wire({ references: ["<root@example.test>", "<first@example.test>"] })).toEqual({
      references: "<root@example.test> <first@example.test>",
    });
  });

  it("sends Nodemailer's headers for a high priority", async () => {
    expect(await wire({ priority: "high" })).toEqual({
      "x-priority": "1 (Highest)",
      "x-msmail-priority": "High",
      importance: "High",
    });
  });

  it("sends Nodemailer's headers for a low priority", async () => {
    expect(await wire({ priority: "low" })).toEqual({
      "x-priority": "5 (Lowest)",
      "x-msmail-priority": "Low",
      importance: "Low",
    });
  });

  it("adds nothing for a normal priority", async () => {
    const body = await wireBody(toSendParams({ ...BASE, priority: "normal" }, SETTINGS));

    expect(body).not.toHaveProperty("headers");
  });

  it("lets priority win over a caller's X-Priority", async () => {
    expect(await wire({ priority: "high", headers: { "X-Priority": "3" } })).toMatchObject({
      "x-priority": "1 (Highest)",
    });
  });

  it("lets references win over a caller's References header, the later one", async () => {
    expect(
      await wire({
        headers: { References: "<old@example.test>" },
        references: "<new@example.test>",
      }),
    ).toEqual({ references: "<new@example.test>" });
  });

  it("merges names that differ only in case, the last one winning", async () => {
    expect(await wire({ headers: { "X-Id": "1", "x-id": "2" } })).toEqual({ "x-id": "2" });
  });

  it("leaves headers off the wire when none are set", () => {
    expect(toHeaders({})).toBeUndefined();
    expect(
      toHeaders({ headers: {}, references: [], inReplyTo: "", priority: undefined }),
    ).toBeUndefined();
  });
});
