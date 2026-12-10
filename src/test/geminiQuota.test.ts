import assert from "node:assert/strict";
import test from "node:test";
import { parseGeminiQuota, readGeminiQuota } from "../geminiQuota";

function reply(groups: unknown[], status = "SUCCESS"): string {
  return JSON.stringify({ status, num_turns: 0, command: { name: "usage", data: { groups } } });
}

test("reads Gemini weekly and five-hour quota, excluding Antigravity's shared Claude/GPT group", () => {
  const reset = "2026-12-12T11:22:33Z";
  assert.deepEqual(parseGeminiQuota(reply([
    { name: "Gemini Models", buckets: [
      { id: "gemini-weekly", window: "weekly", remaining_fraction: 0.000076, reset_time: reset },
      { id: "gemini-5h", window: "5h", remaining_fraction: 1, reset_time: "1970-01-01T00:00:00Z" },
    ] },
    { name: "Claude and GPT models", buckets: [{ id: "3p-weekly", window: "weekly", remaining_fraction: 0.5 }] },
  ])), [
    { group: "Gemini Models", window: "weekly", remainingFraction: 0.000076, remainingAmount: undefined, resetAt: Date.parse(reset) },
    { group: "Gemini Models", window: "5h", remainingFraction: 1, remainingAmount: undefined, resetAt: undefined },
  ]);
});

test("preserves exhausted and count-based quotas while ignoring disabled and invalid data", () => {
  assert.deepEqual(parseGeminiQuota(reply([{ name: "Gemini Flash", buckets: [
    null, { id: "gemini-other", remaining_fraction: 2 }, { id: "gemini-5h", disabled: true, remaining_fraction: 1 },
    { id: "gemini-5h", remaining_fraction: 0, reset_time: "invalid" },
    { id: "gemini-weekly", remaining_amount: 12 },
  ] }])), [
    { group: "Gemini Flash", window: "5h", remainingFraction: 0, remainingAmount: undefined, resetAt: undefined },
    { group: "Gemini Flash", window: "weekly", remainingFraction: undefined, remainingAmount: 12, resetAt: undefined },
  ]);
  assert.deepEqual(parseGeminiQuota(reply([], "ERROR")), []);
  assert.deepEqual(parseGeminiQuota("invalid json"), []);
  assert.deepEqual(parseGeminiQuota('{"status":"SUCCESS","command":{"name":"credits","data":{"groups":[]}}}'), []);
});

test("only accepts an absolute configured executable path", async () => {
  const signal = new AbortController().signal;
  assert.deepEqual(await readGeminiQuota("agy usage --json", signal), { ok: false, reason: "invalidPath" });
  const missing = process.platform === "win32" ? "C:\\nonexistent-agent-center-test\\agy.exe" : "/nonexistent-agent-center-test/agy";
  assert.deepEqual(await readGeminiQuota(missing, signal), { ok: false, reason: "missing" });
});
