// Runs when a coding agent finishes its turn: lint, format and type check. It reports problems once and never edits files.
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../..");
const input: { stop_hook_active?: boolean } = JSON.parse(fs.readFileSync(0, "utf8") || "{}");
const changed = execFileSync("git", ["status", "--porcelain"], { cwd: root, encoding: "utf8" });
const bin = (name: string) => path.join(root, "node_modules/.bin", name);

const run = (name: string, args: string[]) =>
  new Promise<string | null>((resolve) => {
    const child = spawn(bin(name), args, { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.on("close", (code) => resolve(code ? `${name}:\n${out.trim().slice(0, 3000)}` : null));
  });

if (!input.stop_hook_active && changed && fs.existsSync(bin("oxlint"))) {
  const problems = (
    await Promise.all([
      run("oxlint", ["--quiet", "--format=unix"]),
      run("oxfmt", ["--check"]),
      run("tsc", ["--noEmit"]),
    ])
  ).filter((p): p is string => !!p);
  if (problems.length)
    process.stdout.write(
      JSON.stringify({
        decision: "block",
        reason: `${problems.join("\n\n")}\n\nFix what your change introduced; \`just fix\` handles formatting and simple lint errors. If it isn't yours, say so and finish.`,
      }),
    );
}
