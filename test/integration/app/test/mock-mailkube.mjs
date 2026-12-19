// A mock Mailkube API for the harness: the network seam the real SDK sends through.
//
// A node:http server on 127.0.0.1 and an ephemeral port. It records every request (method, path,
// headers, parsed JSON body) and answers from a per-test queue of canned responses; with an empty
// queue it answers a send with an id and the credential check with a key.
import { createServer } from "node:http";

/** The API's send answer, in the shape the SDK decodes. */
export const SEND_ANSWER = { id: "em_integration", message_id: "<em_integration@mailkube>" };

/** The `api-keys/me` answer, in the shape the SDK decodes. */
export const KEY_ANSWER = {
  object: "api_key",
  key_id: "k3v9x2m8q1w7r4t6y0p5s2a8",
  name: "integration",
  description: null,
  created_at: "2026-09-02T08:14:03Z",
  last_auth_at: "2026-10-19T16:41:22Z",
  allowed_source_ips: [],
  domain: { name: "acme.test" },
  organization: { name: "Acme", alias: "acme" },
  plan: { code: "plan", name: "Momentum", status: "active", quotas: [] },
};

/**
 * Start the mock.
 * @returns {Promise<{ baseUrl: string, requests: object[], enqueue: Function, reset: Function, close: Function }>}
 *   `baseUrl` is what `MAILKUBE_BASE_URL` takes; `requests` is every request seen so far;
 *   `enqueue({ status, headers, body })` queues the answer to the next request; `reset()` clears
 *   the log and the queue.
 */
export async function startMock() {
  const requests = [];
  const queue = [];

  const server = createServer((request, response) => {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      requests.push({
        method: request.method,
        path: request.url,
        headers: request.headers,
        body: raw ? JSON.parse(raw) : undefined,
      });
      const canned = queue.shift() ?? {
        status: 200,
        body: request.url?.endsWith("/api-keys/me") ? KEY_ANSWER : SEND_ANSWER,
      };
      response.writeHead(canned.status ?? 200, {
        "content-type": "application/json",
        ...canned.headers,
      });
      response.end(JSON.stringify(canned.body));
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

  return {
    baseUrl: `http://127.0.0.1:${server.address().port}/mta/v1/`,
    requests,
    enqueue: (canned) => queue.push(canned),
    reset() {
      requests.length = 0;
      queue.length = 0;
    },
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
