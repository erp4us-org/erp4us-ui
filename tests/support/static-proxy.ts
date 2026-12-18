import type { Route } from '@playwright/test';

// Serve the UI from the test server under another origin. The dev server
// may close an idle keep-alive socket just as it is reused; one retry on a
// fresh request covers that reset.
export async function fulfillFromServer(route: Route, url: string) {
  const fetch = () => route.fetch({ url, maxRedirects: 0 });
  const response = await fetch().catch((error: unknown) => {
    if (!String(error).includes('ECONNRESET')) throw error;
    return fetch();
  });
  await route.fulfill({ response });
}
