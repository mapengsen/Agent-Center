import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import * as fs from "node:fs/promises";
import { tmpdir } from "node:os";
import * as path from "node:path";
import test from "node:test";
import { describeHeapEnvironment, editHeapEnvironment, heapOptionMiB, readHeapEnvironment, saveHeapEnvironment } from "../remoteHeapConfig";

test("reads the last heap flag and distinguishes the V8 heap from its old-space setting", () => {
  assert.equal(heapOptionMiB(["--max-old-space-size=8192", "--max_old_space_size", "16384"]), 16384);
  assert.equal(heapOptionMiB(["--max-old-space-size-percentage=70"]), undefined);
  const child = JSON.parse(execFileSync(process.execPath, ["--max-old-space-size=512", "-e",
    "console.log(JSON.stringify({ args:process.execArgv.slice(0,1), heap:require('node:v8').getHeapStatistics().heap_size_limit/1024**2 }))"],
  { encoding: "utf8" }));
  assert.equal(heapOptionMiB(child.args), 512);
  assert.ok(child.heap >= 512);
});

test("updates an existing INSPECT assignment and restores it without overwriting other edits", () => {
  const original = 'http_proxy="http://127.0.0.1:7890"\r\nINSPECT="--inspect=127.0.0.1:9229 --max-old-space-size=8192" # old limit\r\nPATH="/usr/bin"';
  const configured = editHeapEnvironment(original, 16384);
  assert.match(configured, /\r\nINSPECT="--inspect=127.0.0.1:9229 --max-old-space-size=16384"\r\n/);
  assert.deepEqual(describeHeapEnvironment(configured), { limitMiB: 16384, managed: true });
  const editedAgain = editHeapEnvironment(configured.replace("/usr/bin", "/usr/local/bin"), 32768);
  assert.deepEqual(describeHeapEnvironment(editedAgain), { limitMiB: 32768, managed: true });
  assert.equal(editHeapEnvironment(editedAgain, null), original.replace("/usr/bin", "/usr/local/bin"));
  const editedFlags = configured.replace('\r\nINSPECT="--inspect=127.0.0.1:9229 ', '\r\nINSPECT="');
  assert.throws(() => editHeapEnvironment(editedFlags, null), /已被修改/);
  assert.throws(() => editHeapEnvironment("INSPECT=''\nINSPECT=--max-old-space-size=4096\n", 16384), /多个/);
});

test("saves a private backup before changing the environment and supports undo after reopening", async t => {
  const root = await fs.mkdtemp(path.join(tmpdir(), "agent-center-heap-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const file = path.join(root, "environment");
  const original = 'PATH="/usr/bin"';
  await fs.writeFile(file, original);

  const backup = await saveHeapEnvironment(file, 16384);
  assert.ok(backup);
  assert.equal(await fs.readFile(backup, "utf8"), original);
  if (process.platform !== "win32") assert.equal((await fs.stat(backup)).mode & 0o777, 0o600);
  assert.match(await fs.readFile(file, "utf8"), /^# Agent Center VS Code heap begin\n[^]*\nINSPECT=--max-old-space-size=16384\n/);
  assert.deepEqual(await readHeapEnvironment(file), { limitMiB: 16384, managed: true });
  assert.equal(await saveHeapEnvironment(file, 16384), undefined);

  await fs.appendFile(file, '\nNO_PROXY="localhost"\n');
  await saveHeapEnvironment(file, null);
  assert.deepEqual(await readHeapEnvironment(file), { limitMiB: undefined, managed: false });
  assert.equal(await fs.readFile(file, "utf8"), original + '\nNO_PROXY="localhost"\n');
});
