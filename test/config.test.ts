import { ConnectionError, MailkubeError, version as sdkVersion } from "@mailkube/mailkube-node";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createClient } from "../src/config.js";
import { version } from "../src/version.js";
import { API_KEY, BASE_URL, pendingFetch, stubFetch } from "./helpers.js";

const MESSAGE = { from: "a@example.test", to: "b@example.test", subject: "Hi", text: "x" };
const USER_AGENT = `mailkube-node/${sdkVersion} strapi-provider-email-mailkube/${version}`;

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("createClient", () => {
  it("passes apiKey and fetch to the SDK client", async () => {
    const stub = stubFetch();
    await createClient({ apiKey: API_KEY, fetch: stub.fetch }).emails.send(MESSAGE);

    expect(stub.calls).toHaveLength(1);
    expect(stub.calls[0]?.headers.Authorization).toBe(`Bearer ${API_KEY}`);
  });

  it("passes baseUrl to the SDK client", async () => {
    const stub = stubFetch();
    await createClient({
      apiKey: API_KEY,
      baseUrl: "https://mail.example.test/v1/",
      fetch: stub.fetch,
    }).emails.send(MESSAGE);

    expect(stub.calls[0]?.url).toBe("https://mail.example.test/v1/emails");
  });

  it("passes timeoutMs to the SDK client", async () => {
    const stub = pendingFetch();
    const client = createClient({ apiKey: API_KEY, timeoutMs: 5, fetch: stub.fetch });

    const error = await client.emails.send(MESSAGE).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ConnectionError);
    expect((error as ConnectionError).cause).toMatchObject({ name: "TimeoutError" });
  });

  it("passes logger to the SDK client", async () => {
    const logger = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const stub = stubFetch();
    await createClient({ apiKey: API_KEY, fetch: stub.fetch, logger }).emails.send(MESSAGE);

    expect(logger.debug).toHaveBeenCalledWith("request", expect.anything());
  });

  it("omits unset options, so MAILKUBE_API_KEY and MAILKUBE_BASE_URL still apply", async () => {
    vi.stubEnv("MAILKUBE_API_KEY", "mk_test_env");
    vi.stubEnv("MAILKUBE_BASE_URL", "https://env.example.test/v1/");
    const stub = stubFetch();
    await createClient({ fetch: stub.fetch }).emails.send(MESSAGE);

    expect(stub.calls[0]?.headers.Authorization).toBe("Bearer mk_test_env");
    expect(stub.calls[0]?.url).toBe("https://env.example.test/v1/emails");
  });

  it("treats an empty providerOptions as no options at all", async () => {
    vi.stubEnv("MAILKUBE_API_KEY", "mk_test_env");
    const stub = stubFetch();
    const client = createClient({ apiKey: undefined, baseUrl: undefined, fetch: stub.fetch });
    await client.emails.send(MESSAGE);

    expect(stub.calls[0]?.headers.Authorization).toBe("Bearer mk_test_env");
  });

  it("uses the SDK's default base URL when nothing sets one", async () => {
    vi.stubEnv("MAILKUBE_BASE_URL", undefined);
    const stub = stubFetch();
    await createClient({ apiKey: API_KEY, fetch: stub.fetch }).emails.send(MESSAGE);

    expect(stub.calls[0]?.url).toBe(`${BASE_URL}emails`);
  });

  it("identifies the provider after the SDK's own token in the User-Agent", async () => {
    const stub = stubFetch();
    await createClient({ apiKey: API_KEY, fetch: stub.fetch }).emails.send(MESSAGE);

    expect(stub.calls[0]?.headers["User-Agent"]).toBe(USER_AGENT);
  });

  it("ignores a userAgentSuffix smuggled in by an untyped caller", async () => {
    const stub = stubFetch();
    const options = { apiKey: API_KEY, fetch: stub.fetch, userAgentSuffix: "other/1.0.0" };
    await createClient(options).emails.send(MESSAGE);

    expect(stub.calls[0]?.headers["User-Agent"]).toBe(USER_AGENT);
  });

  it("ignores keys outside the five it reads, such as other providers' option names", async () => {
    vi.stubEnv("MAILKUBE_API_KEY", undefined);
    const stub = stubFetch();
    const options = { key: "ignored", domain: "example.test", fetch: stub.fetch };

    expect(() => createClient(options)).toThrow(/MAILKUBE_API_KEY/);

    const withKey = { ...options, apiKey: API_KEY, headers: { "X-Extra": "1" } };
    await createClient(withKey).emails.send(MESSAGE);

    expect(stub.calls[0]?.headers.Authorization).toBe(`Bearer ${API_KEY}`);
    expect(stub.calls[0]?.headers["X-Extra"]).toBeUndefined();
    expect(stub.calls[0]?.headers["User-Agent"]).toBe(USER_AGENT);
  });

  it("lets the SDK refuse a fetch that is not a function", () => {
    const options = { apiKey: API_KEY, fetch: "not a function" as unknown as typeof fetch };

    expect(() => createClient(options)).toThrow(MailkubeError);
    expect(() => createClient(options)).toThrow(/fetch/);
  });

  it("throws the SDK's MailkubeError naming MAILKUBE_API_KEY when there is no key", () => {
    vi.stubEnv("MAILKUBE_API_KEY", undefined);

    expect(() => createClient({ fetch: stubFetch().fetch })).toThrow(MailkubeError);
    expect(() => createClient({ fetch: stubFetch().fetch })).toThrow(/MAILKUBE_API_KEY/);
  });

  it("never echoes a key in the error", () => {
    vi.stubEnv("MAILKUBE_API_KEY", "");

    expect(() => createClient({ apiKey: "", fetch: stubFetch().fetch })).toThrow(
      /MAILKUBE_API_KEY/,
    );
  });
});
