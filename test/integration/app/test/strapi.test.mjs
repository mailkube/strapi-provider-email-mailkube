// The packed provider inside a real Strapi 5, with the real SDK; only the Mailkube API is mocked,
// at its network seam (test/mock-mailkube.mjs). Each case asserts on the requests the mock recorded.
import assert from "node:assert/strict";
import { after, afterEach, before, test } from "node:test";

import { SEND_ANSWER, startMock } from "./mock-mailkube.mjs";
import { boot, installedVersion } from "./strapi-harness.mjs";

const SENDERS = { from: "Acme <hello@acme.test>", replyTo: "support@acme.test" };
const MESSAGE = { to: "customer@acme.test", subject: "Your order shipped", text: "On its way." };

let mock;
let app;
let emailService;
let adminToken;

before(async () => {
  mock = await startMock();
  app = await boot(mock);
  emailService = app.strapi.plugin("email").service("email");
});

after(async () => {
  await app?.close();
  await mock?.close();
});

afterEach(() => {
  mock.reset();
});

/**
 * Call Strapi's HTTP API.
 * @param {string} method - The HTTP method.
 * @param {string} path - The path.
 * @param {unknown} [body] - The JSON body.
 * @param {Record<string, string>} [headers] - Extra headers.
 * @returns {Promise<{ status: number, json: any }>} The status and the parsed body.
 */
async function http(method, path, body, headers = {}) {
  const response = await fetch(`${app.url}${path}`, {
    method,
    headers: { "content-type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, json: text ? JSON.parse(text) : undefined };
}

/**
 * A Content API token with access to every route.
 * @returns {Promise<Record<string, string>>} The Authorization header.
 */
async function contentApiAuth() {
  const token = await app.strapi.service("admin::api-token").create({
    name: `harness-${Date.now()}`,
    description: "",
    type: "full-access",
    lifespan: null,
  });
  return { authorization: `Bearer ${token.accessKey}` };
}

/**
 * An admin's Authorization header: the first admin registered, as a new project's owner does.
 * @returns {Promise<Record<string, string>>} The Authorization header.
 */
async function adminAuth() {
  adminToken ??= (
    await http("POST", "/admin/register-admin", {
      firstname: "Ada",
      lastname: "Admin",
      email: "admin@example.test",
      password: "Password123!",
    })
  ).json.data.token;
  return { authorization: `Bearer ${adminToken}` };
}

test("1. boot: Strapi starts with the provider, which has send, and nothing is requested", () => {
  const provider = app.strapi.plugin("email").provider;

  assert.equal(typeof provider.send, "function");
  assert.equal(mock.requests.length, 0);
});

test("3. service send: one request, the key, the User-Agent, the defaults, and the id back", async () => {
  const email = await emailService.send({ ...MESSAGE, html: "<p>On its way.</p>" });

  assert.equal(email.id, SEND_ANSWER.id);
  assert.equal(mock.requests.length, 1);
  const [request] = mock.requests;
  assert.equal(request.method, "POST");
  assert.equal(request.path, "/mta/v1/emails");
  assert.equal(request.headers.authorization, "Bearer mk_test_integration");
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(
    request.headers["user-agent"],
    `mailkube-node/${installedVersion("@mailkube/mailkube-node")} ` +
      `strapi-provider-email-mailkube/${installedVersion("strapi-provider-email-mailkube")}`,
  );
  assert.deepEqual(request.body, {
    from: SENDERS.from,
    reply_to: SENDERS.replyTo,
    to: MESSAGE.to,
    subject: MESSAGE.subject,
    text: MESSAGE.text,
    html: "<p>On its way.</p>",
  });
});

test("4. addresses, overrides and threading reach the wire as Strapi's caller wrote them", async () => {
  await emailService.send({
    from: { name: "Shop", address: "shop@acme.test" },
    to: ["a@acme.test", { name: "B", email: "b@acme.test" }],
    cc: "c@acme.test",
    bcc: [{ address: "d@acme.test" }],
    replyTo: "reply@acme.test",
    subject: "Re: order",
    text: "x",
    inReplyTo: "<first@acme.test>",
    references: ["<root@acme.test>", "<first@acme.test>"],
    priority: "high",
  });

  assert.deepEqual(mock.requests[0].body, {
    from: '"Shop" <shop@acme.test>',
    to: ["a@acme.test", '"B" <b@acme.test>'],
    cc: "c@acme.test",
    bcc: ["d@acme.test"],
    reply_to: "reply@acme.test",
    subject: "Re: order",
    text: "x",
    headers: {
      "in-reply-to": "<first@acme.test>",
      references: "<root@acme.test> <first@acme.test>",
      "x-priority": "1 (Highest)",
      "x-msmail-priority": "High",
      importance: "High",
    },
  });
});

test("5. sendTemplatedEmail: the compiled subject, text and html reach the wire", async () => {
  await emailService.sendTemplatedEmail(
    { to: "ann@acme.test" },
    {
      subject: "Hi <%= user.firstname %>",
      text: "Hello <%= user.firstname %>",
      html: "<p>Hello <%= user.firstname %></p>",
    },
    { user: { firstname: "Ann" } },
  );

  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].body.subject, "Hi Ann");
  assert.equal(mock.requests[0].body.text, "Hello Ann");
  assert.equal(mock.requests[0].body.html, "<p>Hello Ann</p>");
});

test("6. Users & Permissions password reset sends through the provider", async () => {
  const { strapi } = app;
  const role = await strapi.db
    .query("plugin::users-permissions.role")
    .findOne({ where: { type: "authenticated" } });
  await strapi.plugin("users-permissions").service("user").add({
    username: "ann",
    email: "ann@example.test",
    password: "Password123!",
    provider: "local",
    confirmed: true,
    role: role.id,
  });

  const reply = await http("POST", "/api/auth/forgot-password", { email: "ann@example.test" });

  assert.equal(reply.status, 200);
  assert.equal(mock.requests.length, 1);
  const { body } = mock.requests[0];
  const user = await strapi.db
    .query("plugin::users-permissions.user")
    .findOne({ where: { email: "ann@example.test" } });
  assert.equal(body.to, "ann@example.test");
  assert.equal(body.from, "Administration Panel <no-reply@strapi.io>");
  assert.equal(body.reply_to, SENDERS.replyTo);
  assert.equal(body.subject, "Reset password");
  assert.equal(body.text, body.html);
  assert.ok(user.resetPasswordToken);
  assert.ok(body.html.includes(user.resetPasswordToken), "the reset token is in the email");
});

test("7. Content API with Mailkube options: idempotency key, tags, topic and schedule", async () => {
  const reply = await http(
    "POST",
    "/api/email",
    {
      ...MESSAGE,
      mailkube: {
        tags: [{ name: "kind", value: "shipping" }],
        topic: "orders",
        idempotencyKey: "order-1234-shipped",
        scheduledAt: "2027-01-02T03:04:05Z",
      },
    },
    await contentApiAuth(),
  );

  assert.equal(reply.status, 200);
  assert.equal(mock.requests.length, 1);
  const [request] = mock.requests;
  assert.equal(request.headers["idempotency-key"], "order-1234-shipped");
  assert.deepEqual(request.body.tags, [{ name: "kind", value: "shipping" }]);
  assert.equal(request.body.topic, "orders");
  assert.equal(request.body.scheduled_at, "2027-01-02T03:04:05Z");
});

test("8. Content API refusal: an attachment by path is refused, naming the key, and nothing is sent", async () => {
  const reply = await http(
    "POST",
    "/api/email",
    { ...MESSAGE, attachments: [{ filename: "passwd", path: "/etc/passwd" }] },
    await contentApiAuth(),
  );

  assert.equal(reply.status, 400);
  assert.match(reply.json.error.message, /attachments\[0\]\.path/);
  assert.equal(mock.requests.length, 0);
});

test("9. Content API hostile bodies: an array and a malformed option are refused, nothing is sent", async () => {
  const auth = await contentApiAuth();

  const array = await http("POST", "/api/email", [{ ...MESSAGE }], auth);
  const option = await http(
    "POST",
    "/api/email",
    { ...MESSAGE, mailkube: { idempotencyKey: {} } },
    auth,
  );

  assert.equal(array.status, 400);
  assert.equal(option.status, 400);
  assert.match(option.json.error.message, /mailkube\.idempotencyKey/);
  assert.equal(mock.requests.length, 0);
});

test("10. admin test email: one request with Strapi's own subject", async () => {
  const auth = await adminAuth();

  const reply = await http("POST", "/email/test", { to: "owner@acme.test" }, auth);

  assert.equal(reply.status, 200);
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].body.subject, "Strapi test mail to: owner@acme.test");
  assert.equal(mock.requests[0].body.to, "owner@acme.test");
});

test("11. admin test email refused: the admin panel gets HTTP 400 with the API's reason and request id", async () => {
  const auth = await adminAuth();
  mock.enqueue({
    status: 422,
    headers: { "x-request-id": "req_11" },
    body: { name: "from_domain_not_allowed", message: "The sender domain is not verified" },
  });

  const reply = await http("POST", "/email/test", { to: "owner@acme.test" }, auth);

  assert.equal(reply.status, 400);
  assert.match(reply.json.error.message, /from_domain_not_allowed, request req_11/);
  assert.equal(mock.requests.length, 1);
});

test("12. admin settings and verify: supportsVerify is true and verify checks the key once", async () => {
  const auth = await adminAuth();

  const settings = await http("GET", "/email/settings", undefined, auth);
  const verify = await http("POST", "/email/verify", {}, auth);

  assert.equal(settings.status, 200);
  assert.equal(settings.json.supportsVerify, true);
  assert.equal(verify.status, 200);
  assert.equal(mock.requests.length, 1);
  const [request] = mock.requests;
  assert.equal(request.method, "GET");
  assert.equal(request.path, "/mta/v1/api-keys/me");
  assert.equal(request.headers.authorization, "Bearer mk_test_integration");
  assert.match(request.headers["user-agent"], / strapi-provider-email-mailkube\/\d/);
});

test("13. verify refused: a 403 answers HTTP 400 with the API's reason", async () => {
  const auth = await adminAuth();
  mock.enqueue({
    status: 403,
    headers: { "x-request-id": "req_13" },
    body: { name: "invalid_api_key", message: "The API key is not valid" },
  });

  const verify = await http("POST", "/email/verify", {}, auth);

  assert.equal(verify.status, 400);
  assert.match(verify.json.error.message, /^Connection verification failed: .*invalid_api_key/);
  assert.equal(mock.requests.length, 1);
});

test("14. transient error: a 503 rejects as not permanent, with no statusCode, after one request", async () => {
  mock.enqueue({ status: 503, body: { name: "application_error", message: "down" } });

  await assert.rejects(emailService.send(MESSAGE), (error) => {
    assert.equal(error.permanent, false);
    assert.equal(error.statusCode, undefined);
    assert.equal(error.errorName, "application_error");
    return true;
  });
  assert.equal(mock.requests.length, 1);
});
