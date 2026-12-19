import { describe, expect, it } from "vitest";

import { init } from "../src/provider.js";
import { API_KEY } from "./helpers.js";

const SENDS = 32;

/**
 * A fetch that answers each send after a varying delay, with the subject it received as the id,
 * so answers return out of order and a mix-up between sends shows in the result.
 * @returns The fetch and the bodies it saw.
 */
function echoFetch() {
  const bodies: Record<string, unknown>[] = [];
  const fetch: typeof globalThis.fetch = async (_input, init) => {
    const body = JSON.parse(init?.body as string) as Record<string, string>;
    bodies.push(body);
    const index = Number(body.subject?.replace("Order ", ""));
    await new Promise((resolve) => setTimeout(resolve, (SENDS - index) % 7));
    return new Response(JSON.stringify({ id: `em_${body.subject}`, message_id: "<m@x>" }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };
  return { fetch, bodies };
}

describe("concurrent sends", () => {
  it("keep their own recipients, subjects and results across one provider", async () => {
    const { fetch, bodies } = echoFetch();
    const provider = init({ apiKey: API_KEY, fetch }, { defaultFrom: "Acme <hello@example.test>" });

    const results = await Promise.all(
      Array.from({ length: SENDS }, (_, index) =>
        provider.send({
          to: `customer${String(index)}@example.test`,
          subject: `Order ${String(index)}`,
          text: `Body ${String(index)}`,
          mailkube: { idempotencyKey: `order-${String(index)}` },
        }),
      ),
    );

    expect(results.map((result) => result.id)).toEqual(
      Array.from({ length: SENDS }, (_, index) => `em_Order ${String(index)}`),
    );
    expect(bodies).toHaveLength(SENDS);
    for (const body of bodies) {
      const index = String(body.subject).replace("Order ", "");
      expect(body).toMatchObject({
        to: `customer${index}@example.test`,
        text: `Body ${index}`,
        from: "Acme <hello@example.test>",
      });
    }
  });

  it("keep two providers' defaults apart", async () => {
    const first = echoFetch();
    const second = echoFetch();
    const one = init(
      { apiKey: API_KEY, fetch: first.fetch },
      { defaultFrom: "One <one@example.test>" },
    );
    const two = init(
      { apiKey: API_KEY, fetch: second.fetch },
      { defaultFrom: "Two <two@example.test>" },
    );

    await Promise.all(
      Array.from({ length: SENDS }, (_, index) => {
        const provider = index % 2 === 0 ? one : two;
        return provider.send({
          to: "a@example.test",
          subject: `Order ${String(index)}`,
          text: "x",
        });
      }),
    );

    expect(first.bodies.every((body) => body.from === "One <one@example.test>")).toBe(true);
    expect(second.bodies.every((body) => body.from === "Two <two@example.test>")).toBe(true);
    expect(first.bodies).toHaveLength(SENDS / 2);
    expect(second.bodies).toHaveLength(SENDS / 2);
  });
});
