// The block the README shows, with the mock API's base URL and the senders on acme.test.
module.exports = ({ env }) => ({
  email: {
    config: {
      provider: "strapi-provider-email-mailkube",
      providerOptions: {
        apiKey: env("MAILKUBE_API_KEY"),
        baseUrl: env("MAILKUBE_BASE_URL"),
      },
      settings: {
        defaultFrom: "Acme <hello@acme.test>",
        defaultReplyTo: "support@acme.test",
      },
    },
  },
});
