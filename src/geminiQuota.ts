import { execFile } from "node:child_process";
import { constants } from "node:fs";
import { access, stat } from "node:fs/promises";
import { homedir } from "node:os";
import * as path from "node:path";

export const DEFAULT_GEMINI_REFRESH_SECONDS = 300;

export interface GeminiQuotaWindow {
  group: string;
  window: string;
  remainingFraction?: number;
  remainingAmount?: number;
  resetAt?: number;
}

export type GeminiQuotaResult = { ok: true; windows: GeminiQuotaWindow[] } | {
  ok: false;
  reason: "missing" | "invalidPath" | "account" | "outdated" | "unavailable" | "failed";
};

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null ? value as Record<string, unknown> : undefined;
}

function label(value: unknown): string {
  return typeof value === "string" ? value.replace(/[\x00-\x1f\x7f]/g, " ").trim().slice(0, 80) : "";
}

export function parseGeminiQuota(text: string): GeminiQuotaWindow[] {
  let reply: Record<string, unknown> | undefined;
  try { reply = record(JSON.parse(text.trim())); } catch { return []; }
  const command = record(reply?.command);
  const groups = record(command?.data)?.groups;
  if (reply?.status !== "SUCCESS" || command?.name !== "usage" || !Array.isArray(groups)) return [];

  const windows: GeminiQuotaWindow[] = [];
  for (const group of groups) {
    const name = label(group?.name);
    if (!Array.isArray(group?.buckets)) continue;
    for (const bucket of group.buckets) {
      const id = label(bucket?.id);
      if (bucket?.disabled === true || (!id.startsWith("gemini-") &&
          (id.startsWith("3p-") || !/^gemini\b/i.test(name)))) continue;
      const fraction = bucket?.remaining_fraction;
      const amount = bucket?.remaining_amount;
      const remainingFraction = typeof fraction === "number" && fraction >= 0 && fraction <= 1 ? fraction : undefined;
      const remainingAmount = typeof amount === "number" && Number.isFinite(amount) && amount >= 0 ? amount : undefined;
      if (remainingFraction === undefined && remainingAmount === undefined) continue;
      const resetAt = typeof bucket.reset_time === "string" ? Date.parse(bucket.reset_time) : NaN;
      windows.push({
        group: name || "Gemini",
        window: label(bucket.window) || id.replace(/^gemini-/, "") || label(bucket.name) || "额度",
        remainingFraction,
        remainingAmount,
        resetAt: resetAt > 0 ? resetAt : undefined,
      });
    }
  }
  return windows;
}

export async function readGeminiQuota(configuredPath: string, signal: AbortSignal): Promise<GeminiQuotaResult> {
  const home = homedir();
  const windows = process.platform === "win32";
  const fileName = windows ? "agy.exe" : "agy";
  const configured = configuredPath.replace(/^~(?=[/\\]|$)/, () => home);
  if (configured && (!path.isAbsolute(configured) || (windows && path.extname(configured).toLowerCase() !== ".exe"))) {
    return { ok: false, reason: "invalidPath" };
  }
  const installerDir = windows
    ? path.join(process.env.LOCALAPPDATA || path.join(home, "AppData", "Local"), "agy", "bin")
    : path.join(home, ".local", "bin");
  const pathDirs = (process.env.PATH ?? "").split(path.delimiter).map(entry => entry.replace(/^"(.*)"$/, "$1"));
  const candidates = configured ? [configured] : [installerDir, ...pathDirs].filter(dir => path.isAbsolute(dir)).map(dir => path.join(dir, fileName));
  for (const executable of new Set(candidates)) {
    if (signal.aborted) break;
    try {
      if (!(await stat(executable)).isFile()) continue;
      await access(executable, constants.X_OK);
    } catch { continue; }
    if (!signal.aborted) return runQuotaCommand(executable, home, signal);
  }
  return { ok: false, reason: "missing" };
}

function runQuotaCommand(executable: string, cwd: string, signal: AbortSignal): Promise<GeminiQuotaResult> {
  return new Promise(resolve => {
    // The dedicated quota command uses the CLI's own login and does not start an agent turn.
    const child = execFile(executable, ["usage", "--json"], {
      cwd, signal, timeout: 15_000, maxBuffer: 256 * 1024, windowsHide: true, shell: false,
    }, (error, stdout, stderr) => {
      const windows = error ? [] : parseGeminiQuota(stdout);
      if (windows.length) { resolve({ ok: true, windows }); return; }
      // Inspect only for known conditions. Never include raw CLI output in diagnostics.
      const output = stderr + "\n" + stdout;
      const reason = /(?:unknown|unrecognized|invalid) (?:command|subcommand|flag)/i.test(output) ? "outdated"
        : /(?:not logged in|log in|sign in|login required|authenticate first|api[- ]?key)/i.test(output) ? "account"
        : error ? "failed" : "unavailable";
      resolve({ ok: false, reason });
    });
    child.stdin?.end();
  });
}
