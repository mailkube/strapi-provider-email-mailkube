import {
  ApiError,
  ConnectionError,
  MailkubeError,
  RateLimitError,
  ServerError,
} from "@mailkube/mailkube-node";
import { describe, expect, it } from "vitest";

import { createClient } from "../src/config.js";
import { MailkubeProviderError, refusal, toProviderError } from "../src/errors.js";
import { API_KEY, pendingFetch, stubFetch, type StubResponse } from "./helpers.js";

const MESSAGE = { from: "a@example.test", to: "b@example.test", subject: "Hi", text: "x" };

/**
 * Send through the real SDK against one canned answer and return the error it raised.
 * @param fetchImpl - The stub fetch.
 * @param timeoutMs - The client timeout.
 * @returns The SDK's error.
 */
async function sdkError(fetchImpl: typeof globalThis.fetch, timeoutMs?: number): Promise<unknown> {
  const client = createClient({ apiKey: API_KEY, fetch: fetchImpl, timeoutMs });
  return client.emails.send(MESSAGE).then(
    () => undefined,
    (error: unknown) => error,
  );
}

/**
 * The SDK error for an API answer.
 * @param status - The HTTP status.
 * @param name - The API error name.
 * @param headers - Extra response headers.
 * @returns The SDK's error.
 */
function answered(status: number, name: string, headers: Record<string, string> = {}) {
  const response: StubResponse = {
    status,
    body: { name, message: `${name} happened` },
    headers: { "x-request-id": "req_1", ...headers },
  };
  return sdkError(stubFetch(response).fetch);
}

describe("toProviderError: API answers", () => {
  it.each([
    [403, "invalid_api_key"],
    [400, "missing_user_agent"],
    [404, "template_not_found"],
    [409, "invalid_idempotent_request"],
    [422, "from_domain_not_allowed"],
    [418, "teapot"],
  ])("translates %i %s to a permanent error Strapi shows", async (status, name) => {
    const cause = await answered(status, name);
    const error = toProviderError(cause);

    expect(error).toBeInstanceOf(MailkubeProviderError);
    expect(error).toMatchObject({
      name: "MailkubeProviderError",
      permanent: true,
      statusCode: 400,
      errorName: name,
      requestId: "req_1",
      message: `Mailkube refused the message: ${name} happened (${name}, request req_1)`,
    });
    expect(error.cause).toBe(cause);
    expect((cause as ApiError).statusCode).toBe(status);
  });

  it.each([
    [409, "concurrent_idempotent_requests"],
    [500, "application_error"],
    [503, "application_error"],
  ])("translates %i %s to a transient error, no statusCode", async (status, name) => {
    const cause = await answered(status, name);
    const error = toProviderError(cause);

    expect(error).toMatchObject({ permanent: false, errorName: name, requestId: "req_1" });
    expect(error.statusCode).toBeUndefined();
    expect(error.message).toBe(
      `Mailkube could not send the message: ${name} happened (${name}, request req_1)`,
    );
    expect(error.cause).toBe(cause);
  });

  it("keeps the 5xx class as a ServerError cause", async () => {
    expect(await answered(503, "application_error")).toBeInstanceOf(ServerError);
  });

  it("keeps the 429's Retry-After, transient", async () => {
    const cause = await answered(429, "rate_limit_exceeded", { "retry-after": "7" });
    expect(cause).toBeInstanceOf(RateLimitError);

    const error = toProviderError(cause);
    expect(error).toMatchObject({
      permanent: false,
      retryAfter: 7,
      errorName: "rate_limit_exceeded",
    });
    expect(error.statusCode).toBeUndefined();
  });

  it("leaves the request id out of the message when the API sent none", async () => {
    const response: StubResponse = {
      status: 422,
      body: { name: "validation_error", message: "bad" },
    };
    const error = toProviderError(await sdkError(stubFetch(response).fetch));

    expect(error.message).toBe("Mailkube refused the message: bad (validation_error)");
    expect(error.requestId).toBeUndefined();
  });
});

describe("toProviderError: no answer", () => {
  it("translates a network failure to a transient error", async () => {
    const cause = await sdkError(() => Promise.reject(new TypeError("fetch failed")));
    expect(cause).toBeInstanceOf(ConnectionError);

    const error = toProviderError(cause);
    expect(error).toMatchObject({ permanent: false });
    expect(error.message).toBe(`Mailkube could not be reached: ${(cause as Error).message}`);
    expect(error.statusCode).toBeUndefined();
    expect(error.cause).toBe(cause);
  });

  it("translates the SDK's own timeout to a transient error", async () => {
    const cause = await sdkError(pendingFetch().fetch, 5);

    const error = toProviderError(cause);
    expect(error).toMatchObject({ permanent: false });
    expect(error.statusCode).toBeUndefined();
    expect(error.cause).toBe(cause);
  });
});

describe("toProviderError: other failures", () => {
  it("translates an SDK refusal made before any request to a permanent error", () => {
    const cause = new MailkubeError("idempotencyKey contains a non-ASCII character");

    expect(toProviderError(cause)).toMatchObject({
      permanent: true,
      statusCode: 400,
      message: cause.message,
    });
  });

  it("translates a mapping exception to a permanent error", () => {
    const cause = new TypeError("Cannot read properties of null");
    const error = toProviderError(cause);

    expect(error).toMatchObject({ permanent: true, statusCode: 400, message: cause.message });
    expect(error.cause).toBe(cause);
  });

  it("translates a thrown non-error value", () => {
    expect(toProviderError("boom")).toMatchObject({
      permanent: true,
      statusCode: 400,
      message: "boom",
    });
  });

  it("passes a refusal through unchanged", () => {
    const cause = refusal("attachments[0].path", "the provider reads no file");

    expect(toProviderError(cause)).toBe(cause);
  });

  it("is permanent with statusCode 400 and names the key, for a refusal", () => {
    expect(refusal("to", "must be an address")).toMatchObject({
      permanent: true,
      statusCode: 400,
      message: "to: must be an address",
    });
  });
});
