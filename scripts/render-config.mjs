// Builds wrangler.jsonc from wrangler.example.jsonc and environment variables,
// for CI. Errors name the missing or malformed variable, never its value, so
// nothing private reaches public Actions logs.
//
// The rendered config has no `routes`: CI deploys code only and leaves the
// existing Custom Domain alone, so the deploy token needs no zone access and
// a bad hostname value cannot reroute anything.
import { readFileSync, writeFileSync } from "node:fs";

const HOSTNAME = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
const inputs = {
  WORKER_HOSTNAME: HOSTNAME,
  KV_NAMESPACE_ID: /^[0-9a-f]{32}$/,
  ICLOUD_USER: /^[^\s@]+(?:@[^\s@]+\.[^\s@]+)?$/,
  OWNER_EMAIL: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  ACCESS_TEAM_DOMAIN: /^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/,
  ACCESS_AUD: /^[0-9a-f]{64}$/,
};

const values = {};
const problems = [];
for (const [name, pattern] of Object.entries(inputs)) {
  const value = (process.env[name] ?? "").trim();
  if (!value) problems.push(`${name} is not set`);
  else if (!pattern.test(value)) problems.push(`${name} is not in the expected format`);
  else values[name] = value;
}
if (problems.length > 0) {
  console.error(`render-config: ${problems.join("; ")}`);
  process.exit(1);
}

// The example only has whole-line // comments.
const source = readFileSync(new URL("../wrangler.example.jsonc", import.meta.url), "utf8");
const config = JSON.parse(source.split("\n").filter((line) => !line.trim().startsWith("//")).join("\n"));

delete config.routes;
config.workers_dev = false;
config.kv_namespaces = [{ binding: "OAUTH_KV", id: values.KV_NAMESPACE_ID }];
Object.assign(config.vars, {
  PUBLIC_ORIGIN: `https://${values.WORKER_HOSTNAME}`,
  ICLOUD_USER: values.ICLOUD_USER,
  OWNER_EMAIL: values.OWNER_EMAIL,
  ACCESS_TEAM_DOMAIN: values.ACCESS_TEAM_DOMAIN,
  ACCESS_AUD: values.ACCESS_AUD,
});
config.secrets = { required: ["ICLOUD_APP_PASSWORD"] };

writeFileSync(new URL("../wrangler.jsonc", import.meta.url), `${JSON.stringify(config, null, 2)}\n`);
console.log("render-config: wrote wrangler.jsonc");
