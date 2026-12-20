import { MailkubeError } from "@mailkube/mailkube-node";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MailkubeProviderError } from "../src/errors.js";
import { init } from "../src/provider.js";
import { version } from "../src/version.js";
import { REFUSAL_CASES, VALID } from "./refusal-cases.js";
import { API_KEY, BASE_URL, KEY_ANSWER, stubFetch, type StubResponse } from "./helpers.js";

const SETTINGS = { defaultFrom: "Acme <hello@example.test>", defaultReplyTo: "help@example.test" };

afterEach(() => {
  vi.unstubAllEnvs();
});

/**
 * Build a provider over a stub fetch.
 * @param response - The canned answers.
 * @returns The provider and the stub.
 */
function setup(response: StubResponse | StubResponse[] = {}) {
  const stub = stubFetch(response);
  const provider = init({ apiKey: API_KEY, fetch: stub.fetch }, SETTINGS);
  return { provider, stub };
}

describe("init", () => {
  it("returns send and verify, and nothing else", () => {
    expect(Object.keys(setup().provider)).toEqual(["send", "verify"]);
  });

  it("works with no arguments when the environment holds the key", () => {
    vi.stubEnv("MAILKUBE_API_KEY", "mk_test_env");

    expect(typeof init().send).toBe("function");
  });

  it("throws the SDK's MailkubeError naming MAILKUBE_API_KEY when there is no key", () => {
    vi.stubEnv("MAILKUBE_API_KEY", undefined);

    expect(() => init({}, SETTINGS)).toThrow(MailkubeError);
    expect(() => init({}, SETTINGS)).toThrow(/MAILKUBE_API_KEY/);
  });

  it("builds one client per call: two providers, two keys", async () => {
    const first = stubFetch();
    const second = stubFetch();
    const a = init({ apiKey: "mk_test_a", fetch: first.fetch }, SETTINGS);
    const b = init({ apiKey: "mk_test_b", fetch: second.fetch }, SETTINGS);

    await a.send(VALID);
    await b.send(VALID);
    await a.send(VALID);

    expect(first.calls.map((call) => call.headers.Authorization)).toEqual([
      "Bearer mk_test_a",
      "Bearer mk_test_a",
    ]);
    expect(second.calls.map((call) => call.headers.Authorization)).toEqual(["Bearer mk_test_b"]);
  });
});

describe("send", () => {
  it("posts one request to the API and resolves with the SDK's Email", async () => {
    const { provider, stub } = setup({ body: { id: "em_9", message_id: "<m9@mailkube>" } });

    const email = await provider.send({ to: "b@example.test", subject: "Hi", html: "<p>x</p>" });

    expect(email).toEqual({
      id: "em_9",
      messageId: "<m9@mailkube>",
      idempotentReplayed: false,
      isScheduled: false,
      status: undefined,
      scheduledAt: undefined,
      batchId: undefined,
    });
    expect(stub.calls).toHaveLength(1);
    expect(stub.calls[0]).toMatchObject({
      url: `${BASE_URL}emails`,
      method: "POST",
      headers: { Authorization: `Bearer ${API_KEY}` },
      body: {
        from: SETTINGS.defaultFrom,
        reply_to: SETTINGS.defaultReplyTo,
        to: "b@example.test",
        subject: "Hi",
        html: "<p>x</p>",
      },
    });
    expect(stub.calls[0]?.headers["User-Agent"]).toMatch(
      new RegExp(` strapi-provider-email-mailkube/${version.replaceAll(".", "\\.")}$`),
    );
  });

  it("resolves with the scheduled and replayed variants of the Email", async () => {
    const { provider } = setup({
      body: {
        id: "em_1",
        scheduled_at: "2027-01-02T03:04:05Z",
        status: "scheduled",
        batch_id: "b1",
      },
      headers: { "idempotent-replayed": "true" },
    });

    expect(
      await provider.send({ ...VALID, mailkube: { scheduledAt: "2027-01-02T03:04:05Z" } }),
    ).toMatchObject({
      id: "em_1",
      isScheduled: true,
      idempotentReplayed: true,
      status: "scheduled",
      scheduledAt: "2027-01-02T03:04:05Z",
      batchId: "b1",
    });
  });

  it("sends what Users & Permissions passes: from undefined, replyTo empty, the same HTML twice", async () => {
    const { provider, stub } = setup();

    await provider.send({
      to: "user@example.test",
      from: undefined,
      replyTo: "",
      subject: "Reset password",
      text: "<p>link</p>",
      html: "<p>link</p>",
    });

    expect(stub.calls[0]?.body).toEqual({
      from: SETTINGS.defaultFrom,
      reply_to: SETTINGS.defaultReplyTo,
      to: "user@example.test",
      subject: "Reset password",
      text: "<p>link</p>",
      html: "<p>link</p>",
    });
  });

  it("sends the Idempotency-Key header for mailkube.idempotencyKey", async () => {
    const { provider, stub } = setup();

    await provider.send({ ...VALID, mailkube: { idempotencyKey: "order-1234-shipped" } });

    expect(stub.calls[0]?.headers["Idempotency-Key"]).toBe("order-1234-shipped");
  });

  it("refuses a caller's signal, since the SDK's own timeout is the only one", async () => {
    const { provider, stub } = setup();
    const options = { ...VALID, signal: new AbortController().signal };

    await expect(provider.send(options)).rejects.toThrow(/signal/);
    expect(stub.calls).toHaveLength(0);
  });

  it.each(REFUSAL_CASES)("refuses $name before any request", async ({ options, key }) => {
    const { provider, stub } = setup();

    const error = await provider.send(options as never).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(MailkubeProviderError);
    expect(error).toMatchObject({ permanent: true, statusCode: 400 });
    expect((error as Error).message).toContain(key);
    expect(stub.calls).toHaveLength(0);
  });

  it("rejects an exception inside the mapping as a permanent provider error", async () => {
    const { provider, stub } = setup();
    const options = { ...VALID };
    Object.defineProperty(options, "text", {
      enumerable: true,
      get() {
        throw new TypeError("Cannot read properties of null");
      },
    });

    const error = await provider.send(options).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(MailkubeProviderError);
    expect(error).toMatchObject({
      permanent: true,
      statusCode: 400,
      message: "Cannot read properties of null",
    });
    expect(stub.calls).toHaveLength(0);
  });

  it("rejects a 403 with a permanent error Strapi shows, naming the API's reason", async () => {
    const { provider } = setup({
      status: 403,
      body: { name: "invalid_api_key", message: "The API key is not valid" },
      headers: { "x-request-id": "req_7" },
    });

    const error = await provider.send(VALID).catch((caught: unknown) => caught);

    expect(error).toMatchObject({
      permanent: true,
      statusCode: 400,
      errorName: "invalid_api_key",
      requestId: "req_7",
      message:
        "Mailkube refused the message: The API key is not valid (invalid_api_key, request req_7)",
    });
  });

  it("rejects a 503 as transient, with no statusCode and no retry", async () => {
    const { provider, stub } = setup({
      status: 503,
      body: { name: "application_error", message: "down" },
    });

    const error = await provider.send(VALID).catch((caught: unknown) => caught);

    expect(error).toMatchObject({ permanent: false, errorName: "application_error" });
    expect((error as MailkubeProviderError).statusCode).toBeUndefined();
    expect(stub.calls).toHaveLength(1);
  });
});

describe("verify", () => {
  it("resolves when the key can send, after one GET api-keys/me with the provider's headers", async () => {
    const { provider, stub } = setup({ body: KEY_ANSWER });

    await expect(provider.verify()).resolves.toBeUndefined();

    expect(stub.calls).toHaveLength(1);
    expect(stub.calls[0]).toMatchObject({
      url: `${BASE_URL}api-keys/me`,
      method: "GET",
      headers: { Authorization: `Bearer ${API_KEY}` },
    });
    expect(stub.calls[0]?.headers["User-Agent"]).toMatch(/ strapi-provider-email-mailkube\/\d/);
  });

  it("rejects a 403 with a permanent error naming the API's reason", async () => {
    const { provider } = setup({
      status: 403,
      body: { name: "invalid_api_key", message: "The API key is not valid" },
      headers: { "x-request-id": "req_8" },
    });

    const error = await provider.verify().catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(MailkubeProviderError);
    expect(error).toMatchObject({
      permanent: true,
      statusCode: 400,
      errorName: "invalid_api_key",
      requestId: "req_8",
    });
  });

  it("rejects a 503 as transient", async () => {
    const { provider } = setup({
      status: 503,
      body: { name: "application_error", message: "down" },
    });

    const error = await provider.verify().catch((caught: unknown) => caught);

    expect(error).toMatchObject({ permanent: false });
    expect((error as MailkubeProviderError).statusCode).toBeUndefined();
  });
});

describe("the README's snippets", () => {
  const README_SETTINGS = {
    defaultFrom: "Acme <hello@yourdomain.com>",
    defaultReplyTo: "support@yourdomain.com",
  };

  /**
   * The README's configuration block, over a stub.
   * @param answer - The canned answer.
   * @returns The provider and the stub.
   */
  function configured(answer: StubResponse = {}) {
    const stub = stubFetch(answer);
    const provider = init({ apiKey: "mk_test_readme", fetch: stub.fetch }, README_SETTINGS);
    return { provider, stub };
  }

  it("Configure: the settings fill from and reply-to of a message that sets none", async () => {
    const { provider, stub } = configured();

    await provider.send({
      to: "customer@example.com",
      subject: "Your order shipped",
      html: "<p>It is on its way.</p>",
    });

    expect(stub.calls[0]?.body).toMatchObject({
      from: "Acme <hello@yourdomain.com>",
      reply_to: "support@yourdomain.com",
      to: "customer@example.com",
      subject: "Your order shipped",
      html: "<p>It is on its way.</p>",
    });
  });

  it("Send: resolves with the SDK's Email, carrying id, messageId and idempotentReplayed", async () => {
    const { provider } = configured({
      body: { id: "em_readme", message_id: "<em_readme@mailkube>" },
    });

    const email = await provider.send({ to: "customer@example.com", subject: "s", text: "t" });

    expect(email).toMatchObject({
      id: "em_readme",
      messageId: "<em_readme@mailkube>",
      idempotentReplayed: false,
    });
  });

  it("Mailkube features: tags and the idempotency key reach the wire; a replay is flagged", async () => {
    const { provider, stub } = configured({
      body: { id: "em_readme", message_id: "<m@x>" },
      headers: { "idempotent-replayed": "true" },
    });

    const email = await provider.send({
      to: "customer@example.com",
      subject: "Your order shipped",
      html: "<p>It is on its way.</p>",
      mailkube: {
        tags: [{ name: "kind", value: "shipping" }],
        idempotencyKey: "order-1234-shipped",
      },
    });

    expect(stub.calls[0]?.body?.tags).toEqual([{ name: "kind", value: "shipping" }]);
    expect(stub.calls[0]?.headers["Idempotency-Key"]).toBe("order-1234-shipped");
    expect(email.idempotentReplayed).toBe(true);
  });

  it("Check your key: verify resolves", async () => {
    const { provider } = configured({ body: KEY_ANSWER });

    await expect(provider.verify()).resolves.toBeUndefined();
  });

  it("Mailkube features: scheduledAt travels as an ISO string over the Content API", async () => {
    const { provider, stub } = configured();

    await provider.send({
      to: "a@example.com",
      subject: "s",
      text: "t",
      mailkube: { scheduledAt: "2027-01-02T03:04:05Z" },
    });

    expect(stub.calls[0]?.body?.scheduled_at).toBe("2027-01-02T03:04:05Z");
  });
});
