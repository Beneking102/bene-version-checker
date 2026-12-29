const TIMEOUT_MS = 20_000;

interface Options {
  body?: string;
  attempts?: number;
}

/** Null means the server answered that there is no such entry. Every other problem throws. */
export async function requestJson<T>(url: string, signal?: AbortSignal, { body, attempts = 3 }: Options = {}): Promise<T | null> {
  for (let attempt = 1; ; attempt++) {
    let failure: string;
    let canRetry = true;
    try {
      const timeout = AbortSignal.timeout(TIMEOUT_MS);
      // No extra headers: they would double the number of requests, because browsers ask for permission first.
      const response = await fetch(url, {
        ...(body ? { method: "POST", body } : {}),
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        credentials: "omit",
      });
      if (response.ok) return (await response.json()) as T;
      if (response.status === 404) return null;
      failure = `status ${response.status}`;
      canRetry = response.status >= 500 || response.status === 429;
    } catch (error) {
      signal?.throwIfAborted();
      failure = error instanceof Error ? error.name : "network error";
    }
    if (!canRetry || attempt >= attempts) throw new Error(`${new URL(url).host}: ${failure}`);
    await new Promise((resolve) => setTimeout(resolve, 250 * attempt));
  }
}
