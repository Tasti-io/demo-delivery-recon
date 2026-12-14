/**
 * The dependency rule and the honesty rules, checked by reading the source. If someone
 * adds a fetch, a clock or a database to the request path, this fails before review does.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "../..");
const read = (rel: string) => readFileSync(path.join(ROOT, rel), "utf8");
const filesIn = (dir: string, ext = /\.tsx?$/) =>
  readdirSync(path.join(ROOT, dir), { recursive: true })
    .map(String)
    .filter((f) => ext.test(f) && !f.endsWith(".test.ts"))
    .map((f) => path.join(dir, f));

const core = filesIn("src/core");
const requestPath = [...core, ...filesIn("api"), ...filesIn("server")];
const code = (files: string[]) =>
  files
    .map((f) =>
      read(f)
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/^\s*\/\/.*$/gm, ""),
    )
    .join("\n");

describe("the dependency rule", () => {
  it("src/core imports only its own files and the vendored harbour data", () => {
    for (const f of core) {
      for (const [, spec] of read(f).matchAll(/from\s+"([^"]+)"/g)) {
        expect(spec, `${f} imports ${spec}`).toMatch(/^\.\/[a-z-]+\.js$|^\.\.\/harbour\/[a-z-]+\.js$/);
      }
    }
  });

  it("src/core has no clock, no randomness, no network, no environment", () => {
    const src = code(core);
    expect(src).not.toMatch(/Date\.now|new Date\(\)|Math\.random|fetch\(|process\.env|XMLHttpRequest/);
  });

  it("files that run in a function import with explicit .js extensions", () => {
    for (const f of requestPath) {
      for (const [, spec] of read(f).matchAll(/from\s+"(\.[^"]+)"/g)) expect(spec, f).toMatch(/\.js$/);
    }
  });
});

describe("no model, no network, no storage in the request path", () => {
  const src = code(requestPath);
  it("no network calls or model clients", () => {
    expect(src).not.toMatch(/fetch\(|https?:\/\/api\.|anthropic|openai/i);
  });
  it("no file writes, databases or key-value stores", () => {
    expect(src).not.toMatch(/writeFile|node:fs|supabase|redis|@vercel\/(kv|blob|postgres)|localStorage/i);
  });
  it("no randomness that is not seeded", () => {
    expect(src).not.toMatch(/Math\.random|crypto\.random/);
  });
});

describe("the words", () => {
  const visible = [...filesIn("src/app"), ...filesIn("src/ui"), ...requestPath, "index.html", "README.md"];
  it("no em dashes anywhere a visitor or reviewer reads", () => {
    for (const f of visible) expect(read(f).includes("—"), f).toBe(false);
  });
  it("the page says the data is invented and is not a claim about any app", () => {
    const page = code(filesIn("src/app"));
    expect(page).toMatch(/fictional/i);
    expect(page).toMatch(/not a claim about any app/i);
  });
});
