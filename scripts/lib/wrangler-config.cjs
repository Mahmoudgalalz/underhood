// Usage: node scripts/lib/wrangler-config.cjs <env> <field>
//   field: vars-export | d1-name | d1-id | app-url | name
// Reads apps/web/wrangler.jsonc through wrangler itself, so env inheritance rules are exact.
const path = require("node:path");
const webDir = path.resolve(__dirname, "../../apps/web");
const wrangler = require(require.resolve("wrangler", { paths: [webDir] }));
const [env, field] = process.argv.slice(2);
const cfg = wrangler.unstable_readConfig({ config: path.join(webDir, "wrangler.jsonc"), env }, { hideWarnings: true });
const out = {
  name: () => cfg.name,
  "app-url": () => cfg.vars.APP_URL,
  "d1-name": () => cfg.d1_databases[0].database_name,
  "d1-id": () => cfg.d1_databases[0].database_id,
  // NEXT_PUBLIC_* vars must exist at build time so they get baked into the client bundle.
  "vars-export": () =>
    Object.entries({ ...cfg.vars, NEXT_PUBLIC_APP_ENV: cfg.vars.APP_ENV, NEXT_PUBLIC_APP_URL: cfg.vars.APP_URL })
      .filter(([k]) => k.startsWith("NEXT_PUBLIC_"))
      .map(([k, v]) => `export ${k}=${JSON.stringify(String(v))}`)
      .join("\n"),
}[field];
if (!out) { console.error(`unknown field ${field}`); process.exit(2); }
process.stdout.write(String(out()));
