import { spawnSync } from "node:child_process";

if (process.env.APP_ENV !== "staging" || process.env.NEXT_PUBLIC_APP_ENV !== "staging") {
  console.error("El build de staging requiere APP_ENV y NEXT_PUBLIC_APP_ENV en staging.");
  process.exit(1);
}

const result = spawnSync(process.execPath, ["node_modules/next/dist/bin/next", "build"], {
  stdio: "inherit",
  env: { ...process.env, STAGING_ISOLATED_BUILD: "1" },
});
if (result.error) console.error(result.error.message);
process.exit(result.status ?? 1);
