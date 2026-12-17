import http from "node:http";
import https from "node:https";

const NULL_BODY_STATUSES = new Set([101, 103, 204, 205, 304]);
const REQUEST_TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 5;

async function bodyInitToBuffer(
  body: BodyInit | null | undefined
): Promise<Buffer | undefined> {
  if (body === null || body === undefined) {
    return undefined;
  }
  if (typeof body === "string") {
    return Buffer.from(body, "utf8");
  }
  if (body instanceof URLSearchParams) {
    return Buffer.from(body.toString(), "utf8");
  }
  if (body instanceof ArrayBuffer) {
    return Buffer.from(body);
  }
  if (ArrayBuffer.isView(body)) {
    return Buffer.from(body.buffer, body.byteOffset, body.byteLength);
  }
  const arrayBuffer = await new Response(body).arrayBuffer();
  return Buffer.from(arrayBuffer);
}

function toNodeHeaders(headers: Headers): Record<string, string> {
  const result: Record<string, string> = {};
  headers.forEach((value, key) => {
    result[key] = value;
  });
  return result;
}

function toWebHeaders(rawHeaders: http.IncomingHttpHeaders): Headers {
  const headers = new Headers();
  for (const [key, value] of Object.entries(rawHeaders)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const item of value) {
        headers.append(key, item);
      }
    } else {
      headers.set(key, value);
    }
  }
  return headers;
}

function executeIPv4HttpRequest(
  url: URL,
  method: string,
  headers: Record<string, string>,
  body: Buffer | undefined,
  signal: AbortSignal | undefined
): Promise<Response> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
      return;
    }

    const isHttps = url.protocol === "https:";
    const transport = isHttps ? https : http;
    const defaultPort = isHttps ? 443 : 80;
    const port = url.port ? Number(url.port) : defaultPort;

    const requestHeaders: Record<string, string> = { ...headers };
    if (body !== undefined && requestHeaders["content-length"] === undefined) {
      requestHeaders["content-length"] = String(body.byteLength);
    }

    const options: https.RequestOptions = {
      protocol: url.protocol,
      hostname: url.hostname,
      port,
      path: `${url.pathname}${url.search}`,
      method,
      headers: requestHeaders,
      family: 4,
      ...(isHttps ? { servername: url.hostname } : {}),
    };

    const req = transport.request(options, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer | string) => {
        chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
      });
      res.on("end", () => {
        cleanup();
        const status = res.statusCode ?? 500;
        const responseHeaders = toWebHeaders(res.headers);
        const payload = NULL_BODY_STATUSES.has(status)
          ? null
          : Buffer.concat(chunks);
        resolve(
          new Response(payload, {
            status,
            statusText: res.statusMessage ?? "",
            headers: responseHeaders,
          })
        );
      });
      res.on("error", (err) => {
        cleanup();
        reject(err);
      });
    });

    const onAbort = () => {
      req.destroy(
        signal?.reason instanceof Error
          ? signal.reason
          : new DOMException("Aborted", "AbortError")
      );
    };

    const cleanup = () => {
      signal?.removeEventListener("abort", onAbort);
    };

    signal?.addEventListener("abort", onAbort, { once: true });

    req.setTimeout(REQUEST_TIMEOUT_MS, () => {
      req.destroy(new Error(`Request to ${url.hostname} timed out`));
    });

    req.on("error", (err) => {
      cleanup();
      reject(err);
    });

    if (body !== undefined && method !== "GET" && method !== "HEAD") {
      req.end(body);
    } else {
      req.end();
    }
  });
}

function isRedirectStatus(status: number): boolean {
  return (
    status === 301 ||
    status === 302 ||
    status === 303 ||
    status === 307 ||
    status === 308
  );
}

/**
 * Custom fetch for server-side Supabase calls.
 *
 * Uses Node's `http`/`https` transport with `family: 4` so networks with stalled
 * IPv6 (`AAAA`) DNS lookups resolve IPv4 immediately instead of hitting undici's
 * 10s `ConnectTimeoutError`. Falls back to `globalThis.fetch` outside Node or
 * if IPv4 transport is unavailable (e.g. IPv6-only environments).
 */
export const serverSupabaseFetch: typeof fetch = async (input, init) => {
  const isNodeRuntime =
    typeof process !== "undefined" && Boolean(process.versions?.node);
  if (!isNodeRuntime) {
    return globalThis.fetch(input, init);
  }

  const request = input instanceof Request ? input : null;
  const initialUrl = new URL(request ? request.url : String(input));

  if (initialUrl.protocol !== "http:" && initialUrl.protocol !== "https:") {
    return globalThis.fetch(input, init);
  }

  let method = (init?.method ?? request?.method ?? "GET").toUpperCase();
  const headers = new Headers(request?.headers);
  if (init?.headers) {
    new Headers(init.headers).forEach((value, key) => {
      headers.set(key, value);
    });
  }

  const signal = init?.signal ?? request?.signal;
  let bodyBuffer =
    init?.body !== undefined
      ? await bodyInitToBuffer(init.body)
      : request && request.body !== null && method !== "GET" && method !== "HEAD"
        ? Buffer.from(await request.arrayBuffer())
        : undefined;

  if (
    init?.body instanceof URLSearchParams &&
    !headers.has("content-type")
  ) {
    headers.set(
      "content-type",
      "application/x-www-form-urlencoded;charset=UTF-8"
    );
  }

  try {
    let currentUrl = initialUrl;
    const redirectMode = init?.redirect ?? request?.redirect ?? "follow";

    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const response = await executeIPv4HttpRequest(
        currentUrl,
        method,
        toNodeHeaders(headers),
        bodyBuffer,
        signal
      );

      if (redirectMode !== "follow" || !isRedirectStatus(response.status)) {
        return response;
      }

      const location = response.headers.get("location");
      if (!location || hop === MAX_REDIRECTS) {
        return response;
      }

      const nextUrl = new URL(location, currentUrl);
      if (nextUrl.origin !== currentUrl.origin) {
        headers.delete("authorization");
        headers.delete("cookie");
      }
      if (
        response.status === 303 ||
        ((response.status === 301 || response.status === 302) &&
          method === "POST")
      ) {
        method = "GET";
        bodyBuffer = undefined;
        headers.delete("content-length");
        headers.delete("content-type");
      }
      currentUrl = nextUrl;
    }

    return globalThis.fetch(input, init);
  } catch (err) {
    const code =
      err && typeof err === "object" && "code" in err
        ? String((err as { code: unknown }).code)
        : "";
    if (
      code === "ENETUNREACH" ||
      code === "EHOSTUNREACH" ||
      code === "EAFNOSUPPORT"
    ) {
      return globalThis.fetch(input, init);
    }
    throw err;
  }
};
