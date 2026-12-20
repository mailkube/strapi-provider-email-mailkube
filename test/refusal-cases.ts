/**
 * Every input the provider refuses, with the key it must name. Shared by the refusal tests and the
 * provider tests, which also prove that no request is made for any of them.
 */

/** A well-formed message the cases below start from. */
export const VALID = { from: "a@example.test", to: "b@example.test", subject: "Hi", text: "x" };

/** One refused input. */
export interface RefusalCase {
  name: string;
  options: unknown;
  /** The key the message must name. */
  key: string;
  /** What else the message must say, when the refusal points the caller somewhere. */
  hint?: RegExp;
}

const PROTO = JSON.parse('{"__proto__": {"polluted": true}, "to": "b@example.test"}') as unknown;

/** The refusals, one per row of the plan's shape and refusal table. */
export const REFUSAL_CASES: RefusalCase[] = [
  { name: "options as null", options: null, key: "options" },
  { name: "options as an empty string", options: "", key: "options" },
  { name: "options as a number", options: 5, key: "options" },
  {
    name: "options as an array (Strapi below 5.62.0 lets one through)",
    options: [],
    key: "options",
  },

  { name: "a key outside the mapping", options: { ...VALID, sender: "x" }, key: "sender" },
  { name: "alternatives", options: { ...VALID, alternatives: [] }, key: "alternatives" },
  { name: "amp", options: { ...VALID, amp: "<html>" }, key: "amp" },
  { name: "raw", options: { ...VALID, raw: "x" }, key: "raw" },
  { name: "messageId", options: { ...VALID, messageId: "<x>" }, key: "messageId" },
  { name: "date", options: { ...VALID, date: new Date() }, key: "date" },
  {
    name: "SendGrid's templateId",
    options: { ...VALID, templateId: "d-1" },
    key: "templateId",
    hint: /mailkube\.templateId/,
  },
  {
    name: "SendGrid's dynamicTemplateData",
    options: { ...VALID, dynamicTemplateData: {} },
    key: "dynamicTemplateData",
  },
  { name: "Mailgun's h:*", options: { ...VALID, "h:X-Tag": "a" }, key: "h:X-Tag" },
  {
    name: "topic at the top level",
    options: { ...VALID, topic: "t" },
    key: "topic",
    hint: /mailkube\.topic/,
  },
  {
    name: "tags at the top level",
    options: { ...VALID, tags: [] },
    key: "tags",
    hint: /mailkube\.tags/,
  },
  { name: "the key constructor", options: { ...VALID, constructor: "x" }, key: "constructor" },
  { name: "the key toString", options: { ...VALID, toString: "x" }, key: "toString" },
  { name: "a JSON __proto__ key", options: PROTO, key: "__proto__" },

  { name: "list", options: { ...VALID, list: { unsubscribe: "x" } }, key: "list", hint: /headers/ },
  {
    name: "envelope",
    options: { ...VALID, envelope: { to: "x" } },
    key: "envelope",
    hint: /to, cc and bcc/,
  },
  {
    name: "icalEvent",
    options: { ...VALID, icalEvent: { content: "x" } },
    key: "icalEvent",
    hint: /attachment/,
  },
  { name: "dsn", options: { ...VALID, dsn: { notify: "failure" } }, key: "dsn", hint: /webhook/i },

  { name: "from as a number", options: { ...VALID, from: 5 }, key: "from" },
  { name: "from as a list", options: { ...VALID, from: ["a@example.test"] }, key: "from" },
  {
    name: "from as an object without an address",
    options: { ...VALID, from: { name: "A" } },
    key: "from",
  },
  { name: "to as an object", options: { ...VALID, to: {} }, key: "to" },
  {
    name: "to with a number in the list",
    options: { ...VALID, to: ["a@example.test", 5] },
    key: "to[1]",
  },
  { name: "to with a null in the list", options: { ...VALID, to: [null] }, key: "to[0]" },
  {
    name: "cc with a non-string name",
    options: { ...VALID, cc: { name: 5, address: "c@example.test" } },
    key: "cc",
  },
  { name: "bcc with a non-string address", options: { ...VALID, bcc: { address: 5 } }, key: "bcc" },
  { name: "replyTo as true", options: { ...VALID, replyTo: true }, key: "replyTo" },

  { name: "subject as an object", options: { ...VALID, subject: {} }, key: "subject" },
  { name: "text as a number", options: { ...VALID, text: 5 }, key: "text" },
  { name: "html as an array", options: { ...VALID, html: ["<p>"] }, key: "html" },
  { name: "inReplyTo as a list", options: { ...VALID, inReplyTo: ["<x>"] }, key: "inReplyTo" },
  {
    name: "references with a number",
    options: { ...VALID, references: ["<x>", 5] },
    key: "references",
  },
  { name: "references as an object", options: { ...VALID, references: {} }, key: "references" },
  {
    name: "priority outside the three values",
    options: { ...VALID, priority: "urgent" },
    key: "priority",
  },
  { name: "headers as an array", options: { ...VALID, headers: ["X-A: 1"] }, key: "headers" },
  {
    name: "headers with a non-string value",
    options: { ...VALID, headers: { "X-A": 1 } },
    key: "headers",
  },

  { name: "attachments as an object", options: { ...VALID, attachments: {} }, key: "attachments" },
  {
    name: "an attachment that is a string",
    options: { ...VALID, attachments: ["x"] },
    key: "attachments[0]",
  },
  {
    name: "an attachment by path",
    options: { ...VALID, attachments: [{ filename: "a", path: "/etc/passwd" }] },
    key: "attachments[0].path",
    hint: /no file/,
  },
  {
    name: "an attachment by href",
    options: { ...VALID, attachments: [{ filename: "a", href: "http://169.254.169.254/" }] },
    key: "attachments[0].href",
    hint: /no URL/,
  },
  {
    name: "an inline attachment with a cid",
    options: { ...VALID, attachments: [{ filename: "a", content: "aGk=", cid: "logo" }] },
    key: "attachments[0].cid",
  },
  {
    name: "an attachment with a contentDisposition",
    options: {
      ...VALID,
      attachments: [{ filename: "a", content: "aGk=", contentDisposition: "inline" }],
    },
    key: "attachments[0].contentDisposition",
  },
  {
    name: "an attachment with another key",
    options: { ...VALID, attachments: [{ filename: "a", content: "aGk=", encoding: "base64" }] },
    key: "attachments[0].encoding",
  },
  {
    name: "an attachment without a filename",
    options: { ...VALID, attachments: [{ content: "aGk=" }] },
    key: "attachments[0].filename",
  },
  {
    name: "an attachment without content",
    options: { ...VALID, attachments: [{ filename: "a" }] },
    key: "attachments[0].content",
  },
  {
    name: "an attachment whose content is a number",
    options: { ...VALID, attachments: [{ filename: "a", content: 5 }] },
    key: "attachments[0].content",
  },
  {
    name: "an attachment whose content is the JSON form of a Buffer",
    options: {
      ...VALID,
      attachments: [{ filename: "a", content: { type: "Buffer", data: [104, 105] } }],
    },
    key: "attachments[0].content",
    hint: /Buffer/,
  },
  {
    name: "an attachment with a non-string contentType",
    options: { ...VALID, attachments: [{ filename: "a", content: "aGk=", contentType: 5 }] },
    key: "attachments[0].contentType",
  },

  { name: "mailkube as a string", options: { ...VALID, mailkube: "x" }, key: "mailkube" },
  { name: "mailkube as an array", options: { ...VALID, mailkube: [] }, key: "mailkube" },
  { name: "mailkube as null", options: { ...VALID, mailkube: null }, key: "mailkube" },
  {
    name: "an unknown mailkube key",
    options: { ...VALID, mailkube: { from: "x" } },
    key: "mailkube.from",
  },
  {
    name: "a mailkube __proto__ key",
    options: { ...VALID, mailkube: JSON.parse('{"__proto__": {}}') as unknown },
    key: "mailkube.__proto__",
  },
  {
    name: "an idempotencyKey that is an object",
    options: { ...VALID, mailkube: { idempotencyKey: {} } },
    key: "mailkube.idempotencyKey",
  },
  {
    name: "a topic that is a number",
    options: { ...VALID, mailkube: { topic: 5 } },
    key: "mailkube.topic",
  },
  {
    name: "a templateId that is an array",
    options: { ...VALID, mailkube: { templateId: ["x"] } },
    key: "mailkube.templateId",
  },
  {
    name: "a templateVersion that is a number",
    options: { ...VALID, mailkube: { templateVersion: 1 } },
    key: "mailkube.templateVersion",
  },
  {
    name: "a batchId that is a boolean",
    options: { ...VALID, mailkube: { batchId: true } },
    key: "mailkube.batchId",
  },
  {
    name: "tags as an object",
    options: { ...VALID, mailkube: { tags: {} } },
    key: "mailkube.tags",
  },
  {
    name: "a tag without a value",
    options: { ...VALID, mailkube: { tags: [{ name: "a" }] } },
    key: "mailkube.tags[0]",
  },
  {
    name: "a tag with a non-string name",
    options: { ...VALID, mailkube: { tags: [{ name: 1, value: "a" }] } },
    key: "mailkube.tags[0]",
  },
  {
    name: "variables as an array",
    options: { ...VALID, mailkube: { variables: [] } },
    key: "mailkube.variables",
  },
  {
    name: "variables with a non-string value",
    options: { ...VALID, mailkube: { variables: { n: 1 } } },
    key: "mailkube.variables",
  },
  {
    name: "scheduledAt as a number",
    options: { ...VALID, mailkube: { scheduledAt: 5 } },
    key: "mailkube.scheduledAt",
  },
];
