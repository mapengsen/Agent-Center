import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import * as fs from "node:fs/promises";
import * as http from "node:http";
import * as os from "node:os";
import * as path from "node:path";
import * as vm from "node:vm";
import { execFile, spawn } from "node:child_process";
import { createRequire } from "node:module";
import { promisify } from "node:util";
import {
  CLASH_INSTALL_COMMAND,
  DEFAULT_CLASH_CLONE_TIMEOUT_SECONDS,
  DEFAULT_CLASH_GH_PROXY_POOL,
  DEFAULT_CLASH_INSTALL_ARCHIVE_URLS,
  DEFAULT_CLASH_INSTALL_REPO_URL,
  DEFAULT_CLASH_INSTALL_REPO_URLS,
  FALLBACK_CLASH_INSTALL_REPO_URL,
  buildClashInstallScript,
  inspectInstallTarget,
  isArchiveUrl,
  prepareClashInstallScript,
  readInstallExitCode,
  resolveInstallDirectory,
  resolveInstallRepoUrls,
  resolveInstallSources,
  shellSingleQuote,
  validateInstallRepoUrl,
} from "../clashInstall";

const execFileAsync = promisify(execFile);

test("validates repository URLs and resolves archive + git multi-mirror lists", () => {
  assert.equal(validateInstallRepoUrl(""), DEFAULT_CLASH_INSTALL_REPO_URL);
  assert.equal(validateInstallRepoUrl("  "), DEFAULT_CLASH_INSTALL_REPO_URL);
  assert.equal(
    validateInstallRepoUrl("  https://github.com/wnlen/clash-for-linux.git  "),
    "https://github.com/wnlen/clash-for-linux.git",
  );
  for (const invalid of [
    "file:///tmp/repo",
    "ssh://git@github.com/wnlen/clash-for-linux.git",
    "https://user:pass@github.com/wnlen/clash-for-linux.git",
    "https://github.com/wnlen/clash for linux.git",
    "https://example.com/" + "a".repeat(2100),
  ]) {
    assert.throws(() => validateInstallRepoUrl(invalid));
  }

  assert.equal(isArchiveUrl("https://hk.gh-proxy.com/https://github.com/wnlen/clash-for-linux/archive/refs/heads/master.tar.gz"), true);
  assert.equal(isArchiveUrl("https://github.com/wnlen/clash-for-linux.git"), false);

  const defaults = resolveInstallSources("");
  assert.deepEqual(defaults.archiveUrls, [...DEFAULT_CLASH_INSTALL_ARCHIVE_URLS]);
  assert.deepEqual(defaults.repoUrls, [...DEFAULT_CLASH_INSTALL_REPO_URLS]);
  assert.equal(defaults.preferCustomGitFirst, false);
  assert.equal(resolveInstallRepoUrls("").at(-1), FALLBACK_CLASH_INSTALL_REPO_URL);

  const customGit = resolveInstallSources("https://mirror.example/https://github.com/wnlen/clash-for-linux.git");
  assert.equal(customGit.preferCustomGitFirst, true);
  assert.equal(customGit.repoUrls[0], "https://mirror.example/https://github.com/wnlen/clash-for-linux.git");

  const customArchive = resolveInstallSources("https://mirror.example/clash-for-linux-master.tar.gz");
  assert.equal(customArchive.preferCustomGitFirst, false);
  assert.equal(customArchive.archiveUrls[0], "https://mirror.example/clash-for-linux-master.tar.gz");

  const reordered = resolveInstallRepoUrls("https://ghfast.top/https://github.com/wnlen/clash-for-linux.git");
  assert.equal(reordered[0], "https://ghfast.top/https://github.com/wnlen/clash-for-linux.git");
  assert.equal(reordered.length, DEFAULT_CLASH_INSTALL_REPO_URLS.length);
});

test("resolves Linux install directories, rejects unsafe paths and guards WSL Windows mounts", () => {
  assert.equal(resolveInstallDirectory("~/clash-for-linux", "/root"), "/root/clash-for-linux");
  assert.equal(resolveInstallDirectory("/opt/clash-for-linux/", "/home/alice"), "/opt/clash-for-linux");
  assert.equal(resolveInstallDirectory("~/sub/../clash-for-linux", "/home/alice"), "/home/alice/clash-for-linux");
  assert.equal(resolveInstallDirectory("/mnt/data/clash", "/root", { isWsl: true }), "/mnt/data/clash");
  assert.equal(resolveInstallDirectory("/mnt/c/clash", "/root", { isWsl: false }), "/mnt/c/clash");
  for (const invalid of ["", "  ", "clash-for-linux", "/", "C:\\clash", "/tmp/a\nb", "/tmp/a\0b"]) {
    assert.throws(() => resolveInstallDirectory(invalid, "/root"));
  }
  assert.throws(() => resolveInstallDirectory("/mnt/c/clash-for-linux", "/home/alice", { isWsl: true }), /WSL/);
  assert.throws(() => resolveInstallDirectory("/mnt/D", "/home/alice", { isWsl: true }), /WSL/);
});

test("inspects target directories without risking unrelated files", async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "agent-center-clash-install-target-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));

  assert.equal(await inspectInstallTarget(path.join(root, "does-not-exist")), "fresh");

  const emptyDir = path.join(root, "empty");
  await fs.mkdir(emptyDir);
  assert.equal(await inspectInstallTarget(emptyDir), "fresh");

  const repoDir = path.join(root, "repo");
  await fs.mkdir(repoDir);
  await fs.writeFile(path.join(repoDir, "install.sh"), "#!/usr/bin/env bash\n");
  assert.equal(await inspectInstallTarget(repoDir), "existing-repo");

  const otherDir = path.join(root, "other");
  await fs.mkdir(otherDir);
  await fs.writeFile(path.join(otherDir, "notes.txt"), "keep me");
  assert.equal(await inspectInstallTarget(otherDir), "non-empty-other");

  const plainFile = path.join(root, "file");
  await fs.writeFile(plainFile, "hello");
  await assert.rejects(inspectInstallTarget(plainFile), /不是目录/);
});

test("builds POSIX-safe install scripts with fast tarball pool, git fallback and CLASH_GH_PROXY_POOL", async (t) => {
  assert.equal(shellSingleQuote("/tmp/it's $(id); `rm`"), "'/tmp/it'\\''s $(id); `rm`'");
  assert.throws(() => shellSingleQuote("bad\nline"));

  const fresh = buildClashInstallScript({
    targetDirectory: "/home/alice/my 'clash' $(id)",
    statusFile: "/tmp/agent-center/exit-code",
    repoUrls: [...DEFAULT_CLASH_INSTALL_REPO_URLS],
    archiveUrls: [...DEFAULT_CLASH_INSTALL_ARCHIVE_URLS],
    mode: "fresh",
  });
  assert.match(fresh, /TARGET_DIR='\/home\/alice\/my '\\''clash'\\'' \$\(id\)'/);
  assert.match(fresh, new RegExp("CLONE_TIMEOUT_SEC=" + DEFAULT_CLASH_CLONE_TIMEOUT_SECONDS));
  assert.match(fresh, /GIT_TERMINAL_PROMPT=0 timeout "\$CLONE_TIMEOUT_SEC" git -c core\.autocrlf=input -c "http\.lowSpeedLimit=\$LOW_SPEED_LIMIT" -c "http\.lowSpeedTime=\$LOW_SPEED_TIME" clone --branch "\$BRANCH" --depth 1 "\$url" "\$TARGET_DIR"/);
  assert.match(fresh, /export CLASH_GH_PROXY_POOL=/);
  for (const url of DEFAULT_CLASH_INSTALL_ARCHIVE_URLS) {
    assert.ok(fresh.includes(shellSingleQuote(url)), "Missing archive URL: " + url);
  }
  for (const url of DEFAULT_CLASH_INSTALL_REPO_URLS) {
    assert.ok(fresh.includes(shellSingleQuote(url)), "Missing mirror URL: " + url);
  }
  for (const entry of DEFAULT_CLASH_GH_PROXY_POOL) {
    assert.ok(fresh.includes(shellSingleQuote(entry)), "Missing proxy pool entry: " + entry);
  }
  assert.match(fresh, /bash install\.sh/);
  assert.match(fresh, /MODE='fresh'/);

  const existing = buildClashInstallScript({
    targetDirectory: "/root/clash-for-linux",
    statusFile: "/tmp/agent-center/exit-code",
    repoUrls: [...DEFAULT_CLASH_INSTALL_REPO_URLS],
    mode: "existing-repo",
  });
  assert.match(existing, /MODE='existing-repo'/);

  const tempBase = await fs.mkdtemp(path.join(os.tmpdir(), "agent-center-clash-prep-"));
  t.after(() => fs.rm(tempBase, { recursive: true, force: true }));
  const prepared = await prepareClashInstallScript({
    targetDirectory: "/root/clash-for-linux",
    repoUrls: [...DEFAULT_CLASH_INSTALL_REPO_URLS],
    archiveUrls: [...DEFAULT_CLASH_INSTALL_ARCHIVE_URLS],
    mode: "fresh",
  }, tempBase);
  assert.equal(await readInstallExitCode(prepared.statusFile), undefined);
  await fs.writeFile(prepared.statusFile, "0\n");
  assert.equal(await readInstallExitCode(prepared.statusFile), 0);
  await fs.writeFile(prepared.statusFile, "130\n");
  assert.equal(await readInstallExitCode(prepared.statusFile), 130);
});

test("generated install script succeeds via fast tarball rotation, falls back to git clone rotation and exports CLASH_GH_PROXY_POOL on Linux", { skip: process.platform === "win32" }, async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "agent-center-clash-sh-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));

  // Build both a valid tar.gz archive and a bare Smart-HTTP git repository.
  const pkgRoot = path.join(root, "clash-for-linux-master");
  const archiveFile = path.join(root, "master.tar.gz");
  await fs.mkdir(pkgRoot);
  await fs.writeFile(path.join(pkgRoot, "install.sh"), '#!/usr/bin/env bash\nprintf "%s" "$CLASH_GH_PROXY_POOL" > "$PWD/pool.marker"\necho ok > "$PWD/installed.marker"\nexit 0\n');
  await execFileAsync("tar", ["-czf", archiveFile, "-C", root, "clash-for-linux-master"]);

  const srcRepo = path.join(root, "src-repo");
  const bareRepo = path.join(root, "bare-repo.git");
  await fs.mkdir(srcRepo);
  await fs.copyFile(path.join(pkgRoot, "install.sh"), path.join(srcRepo, "install.sh"));
  await execFileAsync("git", ["init", "-b", "master"], { cwd: srcRepo });
  await execFileAsync("git", ["config", "core.autocrlf", "false"], { cwd: srcRepo });
  await execFileAsync("git", ["config", "user.email", "test@example.com"], { cwd: srcRepo });
  await execFileAsync("git", ["config", "user.name", "Test"], { cwd: srcRepo });
  await execFileAsync("git", ["add", "install.sh"], { cwd: srcRepo });
  await execFileAsync("git", ["commit", "-m", "init"], { cwd: srcRepo });
  await execFileAsync("git", ["clone", "--bare", srcRepo, bareRepo]);
  const gitExecPath = (await execFileAsync("git", ["--exec-path"])).stdout.trim();
  const httpBackend = path.join(gitExecPath, "git-http-backend");

  const hits: string[] = [];
  const server = http.createServer(async (req, res) => {
    const parsed = new URL(req.url ?? "/", "http://127.0.0.1");
    const pathname = parsed.pathname;
    hits.push(pathname);
    if (pathname.startsWith("/hang/")) return;
    if (pathname.startsWith("/fail/")) {
      res.writeHead(500).end("mirror error");
      return;
    }
    if (pathname === "/archive-ok/master.tar.gz") {
      res.writeHead(200, { "Content-Type": "application/gzip" }).end(await fs.readFile(archiveFile));
      return;
    }
    if (pathname.startsWith("/ok/")) {
      const child = spawn(httpBackend, [], {
        env: {
          ...process.env,
          GIT_PROJECT_ROOT: root,
          GIT_HTTP_EXPORT_ALL: "1",
          PATH_INFO: pathname.slice("/ok".length),
          REQUEST_METHOD: req.method ?? "GET",
          QUERY_STRING: parsed.search.replace(/^\?/, ""),
          CONTENT_TYPE: req.headers["content-type"] ?? "",
        },
      });
      req.pipe(child.stdin);
      const chunks: Buffer[] = [];
      child.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
      child.on("close", () => {
        const output = Buffer.concat(chunks);
        const crlf = output.indexOf("\r\n\r\n");
        const lf = output.indexOf("\n\n");
        const sep = crlf >= 0 ? crlf : lf;
        const headerBlock = output.subarray(0, sep).toString("utf8");
        const body = output.subarray(sep + (crlf >= 0 ? 4 : 2));
        let status = 200;
        const headers: Record<string, string> = {};
        for (const line of headerBlock.split(/\r?\n/)) {
          const colon = line.indexOf(":");
          if (colon < 0) continue;
          const key = line.slice(0, colon).trim();
          const val = line.slice(colon + 1).trim();
          if (key.toLowerCase() === "status") status = Number(val.split(" ")[0]) || 200;
          else headers[key] = val;
        }
        res.writeHead(status, headers).end(body);
      });
      return;
    }
    res.writeHead(404).end();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>((resolve) => { server.closeAllConnections(); server.close(() => resolve()); }));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const base = "http://127.0.0.1:" + address.port;

  // Case 1: Primary fast tarball path rotates past a 500 mirror to a working tar.gz and skips git clone!
  const archiveTarget = path.join(root, "archive-target");
  const archivePrepared = await prepareClashInstallScript({
    targetDirectory: archiveTarget,
    archiveUrls: [base + "/fail/master.tar.gz", base + "/archive-ok/master.tar.gz"],
    repoUrls: [base + "/fail/never-hit.git"],
    mode: "fresh",
    archiveTimeoutSeconds: 4,
    lowSpeedTime: 2,
  }, root);
  await execFileAsync("/bin/bash", [archivePrepared.scriptPath]);
  assert.equal(await readInstallExitCode(archivePrepared.statusFile), 0);
  assert.equal((await fs.readFile(path.join(archiveTarget, "installed.marker"), "utf8")).trim(), "ok");
  assert.match(await fs.readFile(path.join(archiveTarget, "pool.marker"), "utf8"), /hk\.gh-proxy\.com/);
  assert.equal(hits.some((p) => p.includes("never-hit")), false);

  // Case 2: All archive URLs fail, falling back cleanly to git clone rotation with timeout!
  const gitTarget = path.join(root, "cloned-target");
  const gitPrepared = await prepareClashInstallScript({
    targetDirectory: gitTarget,
    archiveUrls: [base + "/fail/master.tar.gz"],
    repoUrls: [base + "/hang/repo.git", base + "/fail/repo.git", base + "/ok/bare-repo.git"],
    mode: "fresh",
    archiveTimeoutSeconds: 2,
    cloneTimeoutSeconds: 2,
    lowSpeedTime: 2,
  }, root);
  const { stdout } = await execFileAsync("/bin/bash", [gitPrepared.scriptPath]);
  assert.equal(await readInstallExitCode(gitPrepared.statusFile), 0);
  assert.match(stdout, /克隆超时.*切换下一个地址/);
  assert.match(stdout, /克隆失败.*切换下一个地址/);
  assert.equal((await fs.readFile(path.join(gitTarget, "installed.marker"), "utf8")).trim(), "ok");

  // Case 3: Non-zero install.sh exit code propagation in existing-repo mode.
  await fs.writeFile(path.join(gitTarget, "install.sh"), "#!/usr/bin/env bash\nexit 7\n");
  const failing = await prepareClashInstallScript({
    targetDirectory: gitTarget,
    repoUrls: [...DEFAULT_CLASH_INSTALL_REPO_URLS],
    mode: "existing-repo",
  }, root);
  await assert.rejects(execFileAsync("/bin/bash", [failing.scriptPath]));
  assert.equal(await readInstallExitCode(failing.statusFile), 7);
});

async function installMonitorHarness(t: TestContext, platform: NodeJS.Platform) {
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "agent-center-install-monitor-"));
  t.after(() => fs.rm(tempRoot, { recursive: true, force: true }));
  let shown = false;
  const bar = {
    text: "", command: "", tooltip: undefined as unknown, color: undefined,
    show: () => { shown = true; }, hide: () => { shown = false; }, dispose: () => {},
  };
  const config: Record<string, unknown> = {};
  const inputs: Array<string | undefined> = [];
  const picks: Array<{ label: string; value: string } | undefined> = [];
  const notices: string[] = [];
  const warnings: string[] = [];
  const errors: string[] = [];
  const terminals: Array<{ name: string; shellPath?: string; shownCount: number; sent: string[]; show: () => void; sendText: (text: string) => void }> = [];
  const closeListeners = new Set<(terminal: unknown) => void>();
  let hostRefreshes = 0;
  let clashInstalled = false;
  let inspectedState: "fresh" | "existing-repo" | "non-empty-other" = "fresh";
  let lastPrepared: {
    tempDirectory: string; scriptPath: string; statusFile: string; launchCommand: string;
    mode: string; repoUrls: string[]; archiveUrls?: string[]; preferCustomGitFirst?: boolean;
  } | undefined;

  const fakeVscode = {
    StatusBarAlignment: { Right: 2 },
    env: { remoteName: platform === "linux" ? "ssh-remote" : undefined },
    ThemeColor: class { constructor(public id: string) {} },
    ProgressLocation: { Notification: 15 },
    MarkdownString: class { isTrusted: unknown; constructor(public value: string) {} },
    workspace: {
      isTrusted: true,
      getConfiguration: () => ({ get: (key: string, fallback: unknown) => config[key] ?? fallback }),
    },
    window: {
      createStatusBarItem: () => bar,
      showInputBox: async (options: { validateInput?: (value: string) => string | undefined }) => {
        const value = inputs.shift();
        if (value !== undefined && options.validateInput) {
          const invalid = options.validateInput(value);
          if (invalid) throw new Error("unexpected validation failure: " + invalid);
        }
        return value;
      },
      showQuickPick: async () => picks.shift(),
      showInformationMessage: async (text: string) => { notices.push(text); },
      showWarningMessage: async (text: string) => { warnings.push(text); },
      showErrorMessage: async (text: string) => { errors.push(text); },
      createTerminal: (options: { name: string; shellPath?: string }) => {
        const term = {
          name: options.name,
          shellPath: options.shellPath,
          shownCount: 0,
          sent: [] as string[],
          show: () => { term.shownCount++; },
          sendText: (text: string) => { term.sent.push(text); },
        };
        terminals.push(term);
        return term;
      },
      onDidCloseTerminal: (listener: (terminal: unknown) => void) => {
        closeListeners.add(listener);
        return { dispose: () => { closeListeners.delete(listener); } };
      },
    },
  };

  const entry = require.resolve("../clashStatus");
  const realRequire = createRequire(entry);
  const realInstall = realRequire("./clashInstall") as typeof import("../clashInstall");
  const module = { exports: {} as typeof import("../clashStatus") };
  const fakeApi = {
    ...realRequire("./clashApi"),
    ClashApiClient: class {
      async getState() {
        if (!clashInstalled) throw new Error("ECONNREFUSED");
        return { mode: "rule", proxies: { PROXY: { type: "Selector", now: "node-a", all: ["node-a"] }, "node-a": { type: "VLESS" } } };
      }
      async testDelay() { return { ok: true, ms: 88 }; }
    },
  };
  vm.runInNewContext(await fs.readFile(entry, "utf8"), {
    module,
    exports: module.exports,
    require: (name: string) => {
      if (name === "vscode") return fakeVscode;
      if (name === "node:os") return { ...os, platform: () => platform, homedir: () => "/root" };
      if (name === "./clashApi") return fakeApi;
      if (name === "./clashConfig") {
        return {
          ...realRequire("./clashConfig"),
          loadClashConnection: async () => ({
            controller: "http://127.0.0.1:9090",
            configPath: clashInstalled ? "/root/clash-for-linux/runtime/config.yaml" : "",
            preferredGroups: [],
          }),
        };
      }
      if (name === "./clashSubscriptions") {
        return {
          ...realRequire("./clashSubscriptions"),
          discoverClashSubscriptions: async () => {
            if (!clashInstalled) throw new Error("missing");
            return { list: async () => ({ active: "default", sources: [{ name: "default", displayName: "default", enabled: true, type: "clash" }] }) };
          },
        };
      }
      if (name === "./clashInstall") {
        return {
          ...realInstall,
          isWslEnvironment: async () => false,
          inspectInstallTarget: async () => inspectedState,
          resolveBashExecutable: async () => "/bin/bash",
          prepareClashInstallScript: async (options: Parameters<typeof prepareClashInstallScript>[0]) => {
            const prepared = await prepareClashInstallScript(options, tempRoot);
            lastPrepared = {
              ...prepared,
              mode: options.mode,
              repoUrls: options.repoUrls,
              archiveUrls: options.archiveUrls,
              preferCustomGitFirst: options.preferCustomGitFirst,
            };
            return prepared;
          },
        };
      }
      return realRequire(name);
    },
    setTimeout: (fn: () => void, ms?: number) => setTimeout(fn, Math.min(ms ?? 0, 20)),
    clearTimeout,
    AbortController,
  }, { filename: entry });

  const monitor = new module.exports.ClashStatusMonitor(async () => { hostRefreshes++; });
  t.after(() => monitor.dispose());
  return {
    monitor, bar, config, inputs, picks, notices, warnings, errors, terminals, fakeVscode,
    shown: () => shown,
    hostRefreshes: () => hostRefreshes,
    setInstalled: (value: boolean) => { clashInstalled = value; },
    setInspectedState: (value: "fresh" | "existing-repo" | "non-empty-other") => { inspectedState = value; },
    lastPrepared: () => lastPrepared,
    closeTerminal: (term: unknown) => { closeListeners.forEach((listener) => listener(term)); },
  };
}

test("missing Clash hides quietly on Windows and blocks installation with a Linux/WSL notice", async (t) => {
  const h = await installMonitorHarness(t, "win32");
  await h.monitor.refresh("automatic");
  assert.equal(h.shown(), false);
  await h.monitor.installClash();
  assert.equal(h.terminals.length, 0);
  assert.ok(h.errors.some((text) => text.includes("Linux / WSL")));
});

test("missing Clash on Linux renders a clickable install entry, completes and refreshes status", async (t) => {
  const h = await installMonitorHarness(t, "linux");
  await h.monitor.refresh("automatic");
  assert.equal(h.shown(), true);
  assert.equal(h.bar.text, "$(globe) Clash 未安装");
  const hover = h.bar.tooltip as { value: string; isTrusted: { enabledCommands: string[] } };
  assert.ok(hover.value.includes("command:" + CLASH_INSTALL_COMMAND));
  assert.ok(hover.isTrusted.enabledCommands.includes(CLASH_INSTALL_COMMAND));

  h.inputs.push("~/clash-for-linux");
  await h.monitor.installClash();
  assert.equal(h.terminals.length, 1);
  assert.equal(h.terminals[0].name, "安装 Clash for Linux");
  assert.equal(h.terminals[0].sent.length, 1);
  const prepared = h.lastPrepared()!;
  assert.equal(prepared.mode, "fresh");
  assert.deepEqual(prepared.archiveUrls, [...DEFAULT_CLASH_INSTALL_ARCHIVE_URLS]);
  assert.deepEqual(prepared.repoUrls, [...DEFAULT_CLASH_INSTALL_REPO_URLS]);
  assert.equal(prepared.preferCustomGitFirst, false);
  assert.equal(h.monitor.getDiagnostics().installing, true);

  // Clicking again focuses the active terminal instead of starting a duplicate install.
  await h.monitor.installClash();
  assert.equal(h.terminals.length, 1);
  assert.equal(h.terminals[0].shownCount, 2);

  // Simulate successful bash install.sh completion.
  h.setInstalled(true);
  await fs.writeFile(prepared.statusFile, "0\n");
  await new Promise((resolve) => setTimeout(resolve, 120));
  assert.equal(h.monitor.getDiagnostics().installing, false);
  assert.equal(h.bar.text, "$(globe) √ Google（88 ms）");
  assert.equal(h.hostRefreshes(), 1);
  assert.ok(h.notices.some((text) => text.includes("安装完成")));
  await assert.rejects(fs.stat(prepared.tempDirectory), { code: "ENOENT" });
});

test("handles custom preferred mirror, non-empty unrelated directories, existing repos, failed exit codes, terminal close and untrusted workspaces", async (t) => {
  const h = await installMonitorHarness(t, "linux");

  h.fakeVscode.workspace.isTrusted = false;
  await h.monitor.installClash();
  assert.equal(h.terminals.length, 0);
  h.fakeVscode.workspace.isTrusted = true;

  h.setInspectedState("non-empty-other");
  h.inputs.push("/opt/existing-data");
  await h.monitor.installClash();
  assert.equal(h.terminals.length, 0);
  assert.ok(h.errors.some((text) => text.includes("已存在且非空")));

  h.config.installRepoUrl = "https://custom.mirror.example/https://github.com/wnlen/clash-for-linux.git";
  h.setInspectedState("existing-repo");
  h.inputs.push("/opt/clash-for-linux");
  h.picks.push({ label: "run", value: "run" });
  await h.monitor.installClash();
  assert.equal(h.terminals.length, 1);
  assert.equal(h.lastPrepared()!.mode, "existing-repo");
  assert.equal(h.lastPrepared()!.repoUrls[0], "https://custom.mirror.example/https://github.com/wnlen/clash-for-linux.git");
  assert.equal(h.lastPrepared()!.preferCustomGitFirst, true);
  const failedPrepared = h.lastPrepared()!;
  await fs.writeFile(failedPrepared.statusFile, "1\n");
  await new Promise((resolve) => setTimeout(resolve, 120));
  assert.ok(h.warnings.some((text) => text.includes("退出码 1")));
  assert.equal(h.monitor.getDiagnostics().installing, false);
  await assert.rejects(fs.stat(failedPrepared.tempDirectory), { code: "ENOENT" });

  h.setInspectedState("fresh");
  h.inputs.push("~/clash-for-linux");
  await h.monitor.installClash();
  assert.equal(h.terminals.length, 2);
  const closedPrepared = h.lastPrepared()!;
  h.closeTerminal(h.terminals[1]);
  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal(h.monitor.getDiagnostics().installing, false);
  await assert.rejects(fs.stat(closedPrepared.tempDirectory), { code: "ENOENT" });
});
