/**
 * The headers a send carries: the caller's, then the ones Strapi's options stand for.
 *
 * Header names are case-insensitive on the wire, so every name is lowercased and the records merge
 * by that name, the last one winning. The order is the Nodemailer twin's: the caller's `headers`,
 * then `references`, `inReplyTo` and `priority`, so a threading or priority option beats a header
 * of the same name.
 */
import { isUnset } from "./unset.js";

/** The threading and priority options that become headers. */
export interface HeaderOptions {
  headers?: Record<string, string>;
  references?: string | string[];
  inReplyTo?: string;
  priority?: "high" | "normal" | "low";
}

/** The three headers a priority sets, with Nodemailer's own values (`setPriorityHeaders`). */
const PRIORITY_HEADERS: Record<"high" | "low", Record<string, string>> = {
  high: { "x-priority": "1 (Highest)", "x-msmail-priority": "High", importance: "High" },
  low: { "x-priority": "5 (Lowest)", "x-msmail-priority": "Low", importance: "Low" },
};

/**
 * The headers the threading and priority options stand for.
 * @param options - The options.
 * @returns The headers, by lowercase name.
 */
function optionHeaders(options: HeaderOptions): Record<string, string> {
  const references = Array.isArray(options.references)
    ? options.references.join(" ")
    : options.references;
  const priority =
    options.priority === "high" || options.priority === "low" ? options.priority : "";
  return {
    ...(isUnset(references) ? {} : { references }),
    ...(isUnset(options.inReplyTo) ? {} : { "in-reply-to": options.inReplyTo }),
    ...(priority ? PRIORITY_HEADERS[priority] : {}),
  };
}

/**
 * Merge the caller's headers and the option headers, by lowercase name, the last one winning.
 * @param options - The headers and the options that become headers.
 * @returns The headers, or `undefined` when there are none, so the field stays off the wire.
 */
export function toHeaders(options: HeaderOptions): Record<string, string> | undefined {
  const headers: Record<string, string> = {};
  for (const [name, value] of [
    ...Object.entries(options.headers ?? {}),
    ...Object.entries(optionHeaders(options)),
  ]) {
    headers[name.toLowerCase()] = value;
  }
  return Object.keys(headers).length > 0 ? headers : undefined;
}
