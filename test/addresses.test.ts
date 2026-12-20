import { describe, expect, it } from "vitest";

import { formatAddress, formatRecipients } from "../src/addresses.js";

describe("formatAddress", () => {
  it("passes a string as written", () => {
    expect(formatAddress("Acme <hello@example.test>")).toBe("Acme <hello@example.test>");
    expect(formatAddress("a@example.test, b@example.test")).toBe("a@example.test, b@example.test");
  });

  it("writes { name, address } as a quoted name and an address", () => {
    expect(formatAddress({ name: "Acme Support", address: "help@example.test" })).toBe(
      '"Acme Support" <help@example.test>',
    );
  });

  it("writes { name, email } the same way", () => {
    expect(formatAddress({ name: "Acme Support", email: "help@example.test" })).toBe(
      '"Acme Support" <help@example.test>',
    );
  });

  it("writes the bare address when there is no name", () => {
    expect(formatAddress({ address: "help@example.test" })).toBe("help@example.test");
    expect(formatAddress({ email: "help@example.test" })).toBe("help@example.test");
    expect(formatAddress({ name: "", address: "help@example.test" })).toBe("help@example.test");
  });

  it("escapes a quote and a backslash in the name, so a comma cannot split the address", () => {
    expect(formatAddress({ name: 'Doe, "J" \\ Co', address: "j@example.test" })).toBe(
      '"Doe, \\"J\\" \\\\ Co" <j@example.test>',
    );
  });

  it("keeps a non-ASCII name as it is", () => {
    expect(formatAddress({ name: "Zoë Müller", address: "zoe@example.test" })).toBe(
      '"Zoë Müller" <zoe@example.test>',
    );
  });
});

describe("formatRecipients", () => {
  it("returns one address as one string", () => {
    expect(formatRecipients("a@example.test")).toBe("a@example.test");
    expect(formatRecipients({ name: "A", address: "a@example.test" })).toBe('"A" <a@example.test>');
  });

  it("returns a list mixing the three forms as a list of strings", () => {
    expect(
      formatRecipients([
        "a@example.test",
        { name: "B", address: "b@example.test" },
        { name: "C", email: "c@example.test" },
      ]),
    ).toEqual(["a@example.test", '"B" <b@example.test>', '"C" <c@example.test>']);
  });

  it("counts an empty string, an empty list, null and undefined as unset", () => {
    expect(formatRecipients("")).toBeUndefined();
    expect(formatRecipients([])).toBeUndefined();
    expect(formatRecipients(null)).toBeUndefined();
    expect(formatRecipients(undefined)).toBeUndefined();
  });

  it("drops an empty string from a list, and a list of only empty strings is unset", () => {
    expect(formatRecipients(["a@example.test", ""])).toEqual(["a@example.test"]);
    expect(formatRecipients(["", ""])).toBeUndefined();
  });
});
