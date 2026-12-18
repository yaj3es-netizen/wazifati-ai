// Runs the production standalone server exactly as the Docker image does (copies static assets first).
import { cpSync, existsSync } from "node:fs";
import { spawn } from "node:child_process";

const root = new URL("..", import.meta.url).pathname;
const sa = `${root}.next/standalone`;
if (!existsSync(`${sa}/server.js`)) {
  console.error("Run `npm run build` first (.next/standalone/server.js missing).");
  process.exit(1);
}
cpSync(`${root}.next/static`, `${sa}/.next/static`, { recursive: true });
if (existsSync(`${root}public`)) cpSync(`${root}public`, `${sa}/public`, { recursive: true });
const child = spawn(process.execPath, [`${sa}/server.js`], {
  stdio: "inherit",
  env: { ...process.env, PORT: process.env.PORT ?? "3100", HOSTNAME: process.env.HOSTNAME ?? "127.0.0.1", NEXT_TELEMETRY_DISABLED: "1" },
});
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
child.on("exit", (code) => process.exit(code ?? 0));
