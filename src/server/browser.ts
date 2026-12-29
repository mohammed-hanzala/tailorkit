import { chromium, type Browser } from "playwright";

// Starting Chromium is slow, so one browser is shared. Each export gets its own private context.
const cache = globalThis as { tailorkitBrowser?: Promise<Browser> };

export async function getBrowser(): Promise<Browser> {
  const existing = await cache.tailorkitBrowser?.catch(() => undefined);
  if (existing?.isConnected()) return existing;
  cache.tailorkitBrowser = chromium.launch();
  return cache.tailorkitBrowser;
}
