export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./sentry.server.config");
  }
}

export const onRequestError = async (
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ...args: any[]
) => {
  const { captureRequestError } = await import("@sentry/nextjs");
  captureRequestError(...(args as Parameters<typeof captureRequestError>));
};
