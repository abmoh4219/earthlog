import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const script = resolve("scripts/skip-deploy.sh");
const repo = mkdtempSync(join(tmpdir(), "skip-deploy-"));
afterAll(() => rmSync(repo, { recursive: true, force: true }));

const git = (...args: string[]) =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], {
    cwd: repo,
    encoding: "utf8",
  }).trim();
function commit(...files: string[]): string {
  for (const file of files) {
    mkdirSync(dirname(join(repo, file)), { recursive: true });
    writeFileSync(join(repo, file), String(Math.random()));
  }
  git("add", "-A");
  git("commit", "-qm", "x");
  return git("rev-parse", "HEAD");
}
/** 0 skips the deploy, 1 builds (Vercel's ignoreCommand). */
const run = (previous: string) =>
  spawnSync("bash", [script], {
    cwd: repo,
    env: { ...process.env, VERCEL_GIT_PREVIOUS_SHA: previous },
  }).status;

describe("which pushes make a deployment", () => {
  git("init", "-q");
  const first = commit("src/page.tsx", "public/a.json", "README.md");

  it("skips docs, team files, tests and root notes", () => {
    commit("docs/a.md", ".claude/agents/pm.md", "test/a.test.ts", ".github/workflows/ci.yml");
    commit("README.md");
    expect(run(first)).toBe(0);
  });

  it("builds for anything else, also when a later push changed only docs", () => {
    commit("public/a.json");
    commit("docs/a.md");
    expect(run(first)).toBe(1);
    const now = commit("src/notes.md");
    expect(run(first)).toBe(1);
    commit("src/docs/a.md");
    expect(run(now)).toBe(1);
  });

  it("builds when the last deployment is unknown or not in the copy", () => {
    expect(run("")).toBe(1);
    expect(run("0123456789012345678901234567890123456789")).toBe(1);
  });
});
