import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { relative, resolve, sep } from "node:path";

/**
 * A fingerprint of a git checkout: its commit plus every tracked or untracked
 * change. An audit must leave the audited code as it found it, so the CLI takes
 * one before the agents run and one after.
 */
export interface Fingerprint {
  head: string;
  /** path -> short state, for every changed or untracked file. */
  files: Map<string, string>;
}

function git(dir: string, args: string[]): string {
  return execFileSync("git", ["-C", dir, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
    maxBuffer: 64 * 1024 * 1024,
  });
}

/** Returns null when the folder is not a git checkout. `ignore` is a folder to leave out (the results). */
export function fingerprint(codePath: string, ignore?: string): Fingerprint | null {
  try {
    const top = git(codePath, ["rev-parse", "--show-toplevel"]).trim();
    const head = git(codePath, ["rev-parse", "HEAD"]).trim();
    const skip = ignore ? relative(top, resolve(ignore)) : "";
    const files = new Map<string, string>();
    const status = git(codePath, ["status", "--porcelain=v1", "-z", "--untracked-files=all"]);
    for (const entry of status.split("\0")) {
      if (entry.length < 4) continue;
      const path = entry.slice(3);
      if (skip && !skip.startsWith("..") && (path === skip || path.startsWith(skip + sep))) continue;
      let content = "";
      try {
        content = git(codePath, ["hash-object", "--", resolve(top, path)]).trim();
      } catch {
        content = "gone";
      }
      files.set(path, `${entry.slice(0, 2)}:${createHash("sha1").update(content).digest("hex").slice(0, 10)}`);
    }
    return { head, files };
  } catch {
    return null;
  }
}

/** Paths that differ between two fingerprints. Empty means the code was left alone. */
export function changedPaths(before: Fingerprint, after: Fingerprint): string[] {
  const out = new Set<string>();
  if (before.head !== after.head) out.add("(the checked-out commit changed)");
  for (const [path, state] of after.files) if (before.files.get(path) !== state) out.add(path);
  for (const path of before.files.keys()) if (!after.files.has(path)) out.add(path);
  return [...out].sort();
}
