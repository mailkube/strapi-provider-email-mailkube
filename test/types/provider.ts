// Compiled by `npm run typecheck`, never run: the public types as an application meets them,
// against the SDK in the lockfile and, in the `floor` job, the SDK at its floor.
import {
  init,
  type EmailAddress,
  type MailkubeEmailProvider,
  type MailkubeProviderOptions,
  type MailkubeProviderSettings,
  type MailkubeSendOptions,
} from "../../src/index.js";
import { toSendParams } from "../../src/payload.js";

export const providerWithoutArguments: MailkubeEmailProvider = init();

const options: MailkubeProviderOptions = { apiKey: "mk_test", timeoutMs: 5000 };
const settings: MailkubeProviderSettings = {
  defaultFrom: "Acme <hello@example.test>",
  defaultReplyTo: "help@example.test",
};
export const provider: MailkubeEmailProvider = init(options, settings);

// The three address forms Strapi documents, a list, priority, references as a list, mailkube.
const sender: EmailAddress = { name: "Acme", address: "hello@example.test" };
export const message: MailkubeSendOptions = {
  from: sender,
  to: ["a@example.test", { name: "B", email: "b@example.test" }, { address: "c@example.test" }],
  subject: "Your order shipped",
  html: "<p>It is on its way.</p>",
  priority: "high",
  references: ["<a@example.test>", "<b@example.test>"],
  mailkube: { tags: [{ name: "kind", value: "shipping" }], idempotencyKey: "order-1" },
};

export async function send(): Promise<[id: string, replayed: boolean]> {
  const email = await provider.send(message);
  return [email.id, email.idempotentReplayed];
}

export const unknownKey: MailkubeSendOptions = {
  to: "a@example.test",
  // @ts-expect-error: not a Mailkube send option
  mailkube: { priority: "high" },
};

// The payload is `Partial<SendEmailParams>` because `from`, `to` and `subject` may be unset: the
// API names a missing one. The single cast to the SDK's required fields is at the SDK call.
export const partial: Partial<ReturnType<typeof toSendParams>> = toSendParams(
  { to: "a@example.test" },
  {},
);
