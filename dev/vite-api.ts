/**
 * Serve api/*.ts in-process under `vite` and `vite preview`, the way Vercel serves them:
 * /api/<name> loads api/<name>.ts and calls its exported GET / POST / ... with a Web
 * Request, then streams the Web Response back. No `vercel dev`, no second port.
 *
 * Handlers are loaded through Vite's SSR module loader, so they are TypeScript on the
 * fly and pick up edits without a restart. In preview mode (the built app, used by the
 * end-to-end test) a small Vite server in middleware mode does the same loading.
 *
 * Local only. Nothing here is deployed: Vercel builds api/*.ts itself.
 */
import { existsSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import { Readable } from "node:stream";
import { createServer, type Plugin, type ViteDevServer } from "vite";

type Handler = (request: Request) => Response | Promise<Response>;
type Next = (err?: unknown) => void;

const METHODS = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"] as const;

function toRequest(req: IncomingMessage, origin: string): Request {
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (v === undefined) continue;
    for (const value of Array.isArray(v) ? v : [v]) headers.append(k, value);
  }
  // What Vercel's edge adds, so budget code sees the same header shape locally.
  if (!headers.has("x-forwarded-for")) headers.set("x-forwarded-for", req.socket.remoteAddress ?? "127.0.0.1");
  const method = req.method ?? "GET";
  const hasBody = method !== "GET" && method !== "HEAD";
  return new Request(new URL(req.url ?? "/", origin), {
    method,
    headers,
    body: hasBody ? (Readable.toWeb(req) as ReadableStream<Uint8Array>) : null,
    // Required by Node's fetch for a streamed request body.
    ...(hasBody ? { duplex: "half" } : {}),
  } as RequestInit);
}

async function send(res: ServerResponse, response: Response): Promise<void> {
  res.statusCode = response.status;
  response.headers.forEach((value, key) => {
    res.setHeader(key, value);
  });
  if (!response.body) return void res.end();
  for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) res.write(chunk);
  res.end();
}

export function vercelApi({ dir = "api" }: { dir?: string } = {}): Plugin {
  let root = process.cwd();
  let loader: ViteDevServer | undefined;

  const middleware =
    (getLoader: () => Promise<ViteDevServer>) => async (req: IncomingMessage, res: ServerResponse, next: Next) => {
      const url = new URL(req.url ?? "/", "http://localhost");
      const name = url.pathname.match(/^\/api\/([a-z0-9-]+)\/?$/)?.[1];
      if (!name) return next();
      const file = path.join(root, dir, `${name}.ts`);
      if (!existsSync(file)) return next();
      try {
        const mod = (await (await getLoader()).ssrLoadModule(file)) as Partial<Record<string, Handler>>;
        const method = (req.method ?? "GET").toUpperCase() as (typeof METHODS)[number];
        const fn = mod[method] ?? (method === "HEAD" ? mod.GET : undefined);
        if (!fn) {
          res.statusCode = 405;
          res.setHeader("allow", METHODS.filter((m) => mod[m]).join(", "));
          return void res.end();
        }
        await send(res, await fn(toRequest(req, `http://${req.headers.host ?? "localhost"}`)));
      } catch (err) {
        next(err);
      }
    };

  return {
    name: "tasti:vercel-api",
    configResolved(config) {
      root = config.root;
    },
    configureServer(server) {
      server.middlewares.use(middleware(async () => server));
    },
    configurePreviewServer(server) {
      const getLoader = async () => {
        loader ??= await createServer({
          root,
          configFile: false,
          logLevel: "error",
          appType: "custom",
          server: { middlewareMode: true, hmr: false, ws: false },
        });
        return loader;
      };
      server.middlewares.use(middleware(getLoader));
      server.httpServer?.once("close", () => void loader?.close());
    },
  };
}
