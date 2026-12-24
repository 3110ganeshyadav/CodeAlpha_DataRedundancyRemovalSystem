import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { Miniflare } from "miniflare";

test("Worker simulator checks authentication, database migration and record persistence", async () => {
  const pass = randomUUID();
  const script = (
    await build({
      entryPoints: ["cloud/worker.ts"],
      bundle: true,
      platform: "browser",
      format: "esm",
      write: false,
    })
  ).outputFiles[0].text;
  const runtime = new Miniflare({
    modules: true,
    script,
    compatibilityDate: "2026-05-15",
    bindings: { APP_PASSWORD: pass },
    d1Databases: ["DB"],
    serviceBindings: {
      ASSETS: () =>
        new Response(readFileSync("web/index.html", "utf8"), {
          headers: { "Content-Type": "text/html" },
        }),
    },
  });
  try {
    const db = await runtime.getD1Database("DB");
    const sql = readFileSync("drizzle/0001_records.sql", "utf8");
    for (const stmt of sql.split("--> statement-breakpoint"))
      await db.prepare(stmt).run();
    const url = "http://localhost/api/workspace";
    const headers = {
      Authorization: "Basic " + btoa("owner:" + pass),
      "X-ClearSift": "1",
      "Content-Type": "application/json",
    };
    assert.equal((await runtime.dispatchFetch(url)).status, 401);
    const page = await runtime.dispatchFetch("http://localhost/", { headers });
    assert.equal(page.status, 200);
    assert.match(await page.text(), /ClearSift/);
    const r = { Email: "a@example.com", Name: "A" };
    const op = {
      rev: 0,
      kind: "save",
      scan: { label: "sample.csv", rows: [r, r] },
      choices: {},
    };
    const response = await runtime.dispatchFetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(op),
    });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).entries.length, 1);
    const result = await runtime.dispatchFetch(url, { headers });
    assert.equal((await result.json()).entries.length, 1);
    const repeated = await runtime.dispatchFetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({ ...op, rev: 1 }),
    });
    assert.equal(repeated.status, 400);
  } finally {
    await runtime.dispose();
  }
});
