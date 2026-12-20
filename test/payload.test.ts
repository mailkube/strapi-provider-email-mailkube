import { describe, expect, it } from "vitest";

import { toSendParams, type MailkubeSendOptions } from "../src/payload.js";
import { wireBody, wireRequest } from "./helpers.js";

const SETTINGS = { defaultFrom: "Acme <hello@example.test>", defaultReplyTo: "help@example.test" };

describe("toSendParams: addresses, subject and bodies", () => {
  it("maps every field to the wire", async () => {
    const params = toSendParams(
      {
        from: "Shop <shop@example.test>",
        to: ["a@example.test", { name: "B", address: "b@example.test" }],
        cc: "c@example.test",
        bcc: [{ email: "d@example.test" }],
        replyTo: "r@example.test",
        subject: "Your order shipped",
        text: "It is on its way.",
        html: "<p>It is on its way.</p>",
      },
      {},
    );

    expect(await wireBody(params)).toEqual({
      from: "Shop <shop@example.test>",
      to: ["a@example.test", '"B" <b@example.test>'],
      cc: "c@example.test",
      bcc: ["d@example.test"],
      reply_to: "r@example.test",
      subject: "Your order shipped",
      text: "It is on its way.",
      html: "<p>It is on its way.</p>",
    });
  });

  it("sends a single recipient as a string, as the caller wrote it", async () => {
    const params = toSendParams({ to: "a@example.test", subject: "Hi", text: "x" }, SETTINGS);

    expect((await wireBody(params)).to).toBe("a@example.test");
  });

  it("applies defaultFrom and defaultReplyTo when the message sets none", async () => {
    const params = toSendParams({ to: "a@example.test", subject: "Hi", text: "x" }, SETTINGS);

    expect(await wireBody(params)).toMatchObject({
      from: "Acme <hello@example.test>",
      reply_to: "help@example.test",
    });
  });

  it("lets the message override both defaults", async () => {
    const params = toSendParams(
      {
        from: { name: "Shop", address: "shop@example.test" },
        replyTo: { address: "shop-help@example.test" },
        to: "a@example.test",
        subject: "Hi",
        text: "x",
      },
      SETTINGS,
    );

    expect(await wireBody(params)).toMatchObject({
      from: '"Shop" <shop@example.test>',
      reply_to: "shop-help@example.test",
    });
  });

  it.each([undefined, null, ""])("falls back to the defaults for %j", async (unset) => {
    // Users & Permissions sends `from: undefined` and `replyTo: ""` unless its templates set them.
    const params = toSendParams(
      { from: unset, replyTo: unset, to: "a@example.test", subject: "Hi", text: "x" } as never,
      SETTINGS,
    );

    expect(await wireBody(params)).toMatchObject({
      from: "Acme <hello@example.test>",
      reply_to: "help@example.test",
    });
  });

  it("leaves reply_to absent when neither the message nor the settings carry one", async () => {
    const params = toSendParams(
      { from: "a@example.test", replyTo: "", to: "b@example.test", subject: "Hi", text: "x" },
      {},
    );

    expect(await wireBody(params)).not.toHaveProperty("reply_to");
  });

  it("leaves from absent without a default, so the API names the missing field", async () => {
    const params = toSendParams({ to: "a@example.test", subject: "Hi", text: "x" }, {});

    expect(await wireBody(params)).not.toHaveProperty("from");
  });

  it("omits unset fields from the wire", async () => {
    const params = toSendParams(
      {
        to: "a@example.test",
        cc: [],
        bcc: "",
        subject: "",
        text: undefined,
        html: null,
      } as never,
      { defaultFrom: "", defaultReplyTo: undefined },
    );

    expect(await wireBody(params)).toEqual({ to: "a@example.test" });
  });

  it("never sets a signal", () => {
    expect(
      toSendParams({ to: "a@example.test", subject: "Hi", text: "x" }, SETTINGS),
    ).not.toHaveProperty("signal");
  });
});

describe("toSendParams: Mailkube send options", () => {
  const base = { from: "hello@example.test", to: "a@example.test", subject: "Hi" };

  it("passes every mailkube key to the SDK, under the API's wire names", async () => {
    const message: MailkubeSendOptions = {
      ...base,
      text: "x",
      mailkube: {
        tags: [{ name: "kind", value: "shipping" }],
        topic: "orders",
        scheduledAt: new Date("2027-01-02T03:04:05.000Z"),
        batchId: "batch-7",
        idempotencyKey: "order-1234-shipped",
      },
    };
    const request = await wireRequest(toSendParams(message, {}));

    expect(request.body).toEqual({
      ...base,
      text: "x",
      tags: [{ name: "kind", value: "shipping" }],
      topic: "orders",
      scheduled_at: "2027-01-02T03:04:05.000Z",
      batch_id: "batch-7",
    });
    expect(request.headers["Idempotency-Key"]).toBe("order-1234-shipped");
  });

  it("sends a scheduledAt that arrived as a JSON string", async () => {
    const message = { ...base, text: "x", mailkube: { scheduledAt: "2027-01-02T03:04:05Z" } };

    expect(await wireBody(toSendParams(message, {}))).toMatchObject({
      scheduled_at: "2027-01-02T03:04:05Z",
    });
  });

  it("sends a template with its version and variables", async () => {
    const message: MailkubeSendOptions = {
      ...base,
      mailkube: {
        templateId: "6f1c2d3e-0000-4000-8000-000000000001",
        templateVersion: "latest",
        variables: { name: "Ann" },
      },
    };

    expect(await wireBody(toSendParams(message, {}))).toEqual({
      ...base,
      template_id: "6f1c2d3e-0000-4000-8000-000000000001",
      template_version: "latest",
      variables: { name: "Ann" },
    });
  });

  it("sends no Idempotency-Key when none is set, or when it is null or empty", async () => {
    for (const idempotencyKey of [undefined, null, ""]) {
      const message = { ...base, text: "x", mailkube: { idempotencyKey } } as MailkubeSendOptions;

      expect((await wireRequest(toSendParams(message, {}))).headers).not.toHaveProperty(
        "Idempotency-Key",
      );
    }
  });

  it("passes only the Mailkube send options, never a message field under that key", async () => {
    const message = { ...base, text: "x", mailkube: { from: "other@example.test", topic: "t" } };

    expect(await wireBody(toSendParams(message, {}))).toMatchObject({
      from: "hello@example.test",
      topic: "t",
    });
  });
});
