import {
  mutate,
  Problem,
  describe,
  type Mutation,
  type Snapshot,
  type Entry,
  type Log,
} from "./engine";

async function load(db: D1Database, owner: string): Promise<Snapshot> {
  const [records, events] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        "SELECT id,batch,cells FROM records WHERE owner=? ORDER BY batch DESC,rowid ASC",
      )
      .bind(owner),
    db
      .prepare(
        "SELECT detail FROM events WHERE owner=? ORDER BY seq DESC LIMIT 50",
      )
      .bind(owner),
  ]);
  return {
    entries: records.results.map(
      (r) =>
        ({
          id: r.id,
          batch: r.batch,
          cells: JSON.parse(String(r.cells)),
        }) as Entry,
    ),
    events: events.results.map((r) => JSON.parse(String(r.detail)) as Log),
  };
}
async function write(db: D1Database, owner: string, s: Snapshot, op: Mutation) {
  // Event sequence + data use a single all-or-nothing D1 batch.
  const { event, additions, next } = mutate(s, op);
  const statements = [
    db
      .prepare("INSERT INTO events (owner,seq,detail) VALUES (?,?,?)")
      .bind(owner, event.seq, JSON.stringify(event)),
  ];
  // Each statement uses at most 84 bound parameters.
  for (let i = 0; i < additions.length; i += 12) {
    const chunk = additions.slice(i, i + 12);
    const params = chunk.flatMap((e) => {
      const d = describe(e.cells);
      return [
        owner,
        e.id,
        event.seq,
        JSON.stringify(e.cells),
        d.fingerprint,
        d.email,
        d.externalId,
      ];
    });
    statements.push(
      db
        .prepare(
          "INSERT INTO records (owner,id,batch,cells,fingerprint,email,external_id) VALUES " +
            chunk.map(() => "(?,?,?,?,?,?,?)").join(","),
        )
        .bind(...params),
    );
  }
  if (op.kind === "undo")
    statements.push(
      db
        .prepare("DELETE FROM records WHERE owner=? AND batch=?")
        .bind(owner, op.batch),
    );
  if (op.kind === "delete")
    statements.push(
      db
        .prepare("DELETE FROM records WHERE owner=? AND id=?")
        .bind(owner, op.id),
    );
  if (event.seq > 50)
    statements.push(
      db
        .prepare("DELETE FROM events WHERE owner=? AND seq<=?")
        .bind(owner, event.seq - 50),
    );
  try {
    await db.batch(statements);
  } catch (e) {
    if (/UNIQUE constraint|PRIMARY KEY/i.test(String(e)))
      throw new Problem(
        "Your database changed. Refresh to check the latest records.",
        409,
      );
    throw e;
  }
  return next;
}
function json(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
export async function workspaceRequest(
  req: Request,
  db: D1Database | undefined,
  owner: string | null,
) {
  try {
    if (!owner)
      throw new Problem("Sign in to your private workspace, then reload.", 401);
    if (!db)
      throw new Problem("The database is unavailable. Try again later.", 503);
    if (req.method === "GET") return json(await load(db, owner));
    if (req.method !== "POST") throw new Problem("Unsupported method.", 405);
    if (
      !req.headers
        .get("content-type")
        ?.toLowerCase()
        .startsWith("application/json") ||
      req.headers.get("x-clearsift") !== "1" ||
      req.headers.get("sec-fetch-site") === "cross-site"
    )
      throw new Problem("Use the ClearSift app to update this database.", 403);
    if (Number(req.headers.get("content-length")) > 1100000)
      throw new Problem("File too large.", 413);
    const body = await req.text();
    if (body.length > 1100000) throw new Problem("File too large.", 413);
    let op: Mutation;
    try {
      op = JSON.parse(body);
    } catch {
      throw new Problem("Could not read this update.");
    }
    return json(await write(db, owner, await load(db, owner), op));
  } catch (e) {
    if (e instanceof Problem) return json({ error: e.message }, e.status);
    return json(
      {
        error:
          "Database request failed. Refresh to check saved records before retrying.",
      },
      500,
    );
  }
}
