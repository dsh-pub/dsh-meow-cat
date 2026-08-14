/**
 * dsh-meow-cat — node half.
 *
 * Counts finished conversation turns in this dsh web process and serves the
 * count to the browser half over one exact route:
 *
 *   GET /plugins/dsh-meow-cat/status   →   { "count": <number> }
 *
 * The counter listens to the host-plane `agent/status` event, which is
 * scope-filtered per agent: a host-plane listener like this one observes
 * every session's agent, so the cat celebrates a finished turn no matter
 * which session produced it. The animation and the meow live entirely in
 * lib/client.js.
 */

/** Cordis plugin name (matches the `id` used in cordis.patch.yml). */
const name = "meow-cat";
/** Needs the web server service to register the status route. */
const inject = ["webServer"];

const STATUS_PATH = "/plugins/dsh-meow-cat/status";

function apply(ctx) {
  let count = 0;

  // `idle` means no driver remains scheduled or active — the turn has ended.
  ctx.on("agent/status", (payload) => {
    if (payload && payload.status === "idle") count += 1;
  });

  ctx.effect(
    () =>
      ctx.webServer.register({
        kind: "exact",
        path: STATUS_PATH,
        handler: (req, res) => {
          if (req.method !== "GET" && req.method !== "HEAD") {
            res.writeHead(405);
            res.end();
            return;
          }
          res.writeHead(200, {
            "content-type": "application/json; charset=utf-8",
            "cache-control": "no-store",
          });
          res.end(JSON.stringify({ count }));
        },
      }),
    `meow-cat: serve ${STATUS_PATH}`,
  );
}

export { apply, inject, name };
