import { describe, expect, it } from "vitest";

import { toSendParams } from "../src/payload.js";
import { wireBody } from "./helpers.js";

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
