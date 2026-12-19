/**
 * Strapi's three address forms to the strings the API parses.
 *
 * A string passes as written: the API parses a bare address, `Name <address>` or a comma-separated
 * list itself. An object is written out as `"Name" <address>`.
 */
import { isUnset } from "./unset.js";

/** An address in the three forms Strapi documents: a string, `{ name, address }` or `{ name, email }`. */
export type EmailAddress =
  string | { name?: string; address: string } | { name?: string; email: string };

/**
 * Write one address.
 *
 * The display name is always quoted, with `\` and `"` escaped, so a comma or a quote in it cannot
 * turn one address into two when the API parses it back.
 * @param entry - One address.
 * @returns The address string.
 */
export function formatAddress(entry: EmailAddress): string {
  if (typeof entry === "string") {
    return entry;
  }
  const address = "address" in entry ? entry.address : entry.email;
  if (!entry.name) {
    return address;
  }
  return `"${entry.name.replace(/[\\"]/g, "\\$&")}" <${address}>`;
}

/**
 * Write a recipient field: one address as one string, a list as a list.
 * @param value - One address, a list, or nothing.
 * @returns The string or strings, or `undefined` when nothing is set, so the field stays off the wire.
 */
export function formatRecipients(
  value: EmailAddress | EmailAddress[] | null | undefined,
): string | string[] | undefined {
  if (Array.isArray(value)) {
    const entries = value.filter((entry) => !isUnset(entry)).map(formatAddress);
    return entries.length > 0 ? entries : undefined;
  }
  return isUnset(value) ? undefined : formatAddress(value);
}
