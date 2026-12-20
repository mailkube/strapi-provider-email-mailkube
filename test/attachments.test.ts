import { describe, expect, it } from "vitest";

import { toAttachment } from "../src/attachments.js";
import { toSendParams } from "../src/payload.js";
import { wireBody } from "./helpers.js";

const BASE = { to: "b@example.test", subject: "Hi", text: "x" };
const SETTINGS = { defaultFrom: "a@example.test" };

describe("toAttachment", () => {
  it("passes a base64 string through unchanged", () => {
    expect(toAttachment({ filename: "a.txt", content: "aGVsbG8=" })).toEqual({
      filename: "a.txt",
      content: "aGVsbG8=",
    });
  });

  it("passes a Buffer and a Uint8Array to the SDK as bytes", () => {
    const bytes = Uint8Array.from([104, 101, 108, 108, 111]);
    const buffer = Buffer.from(bytes);

    expect(toAttachment({ filename: "a.bin", content: buffer }).content).toBe(buffer);
    expect(toAttachment({ filename: "a.bin", content: bytes }).content).toBe(bytes);
  });

  it("carries contentType when it is set, and leaves it off otherwise", () => {
    expect(
      toAttachment({ filename: "a.pdf", content: "aGk=", contentType: "application/pdf" }),
    ).toEqual({ filename: "a.pdf", content: "aGk=", contentType: "application/pdf" });
    expect(
      toAttachment({ filename: "a.pdf", content: "aGk=", contentType: "" }),
    ).not.toHaveProperty("contentType");
  });
});

describe("toSendParams: attachments", () => {
  it("sends a string, a Buffer and a Uint8Array as base64 with their content types", async () => {
    const params = toSendParams(
      {
        ...BASE,
        attachments: [
          { filename: "a.txt", content: "aGVsbG8=", contentType: "text/plain" },
          { filename: "b.bin", content: Buffer.from("hello") },
          { filename: "c.bin", content: new TextEncoder().encode("hello"), contentType: "x/y" },
        ],
      },
      SETTINGS,
    );

    expect((await wireBody(params)).attachments).toEqual([
      { filename: "a.txt", content: "aGVsbG8=", content_type: "text/plain" },
      { filename: "b.bin", content: "aGVsbG8=" },
      { filename: "c.bin", content: "aGVsbG8=", content_type: "x/y" },
    ]);
  });

  it("leaves attachments off the wire when there are none", async () => {
    const empty = await wireBody(toSendParams({ ...BASE, attachments: [] }, SETTINGS));
    const unset = await wireBody(toSendParams({ ...BASE, attachments: undefined }, SETTINGS));

    expect(empty).not.toHaveProperty("attachments");
    expect(unset).not.toHaveProperty("attachments");
  });
});
