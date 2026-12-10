import * as assert from "node:assert/strict";
import { test } from "node:test";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { createRequire } from "node:module";
import * as vm from "node:vm";
import { buildProviderConfig, getApiProvider, listApiProviders, parseCodexConfig, validateProviderId } from "../codexProviderConfig";
import { buildProviderEdit, type ProviderEdit } from "../codexProviderEdit";
import { editCodexProvider, findPython, runProviderHelper, resolveCodexHome, switchCodexProvider, type PythonCommand } from "../codexProviderService";

const script = path.resolve(__dirname, "../../resources/codex_provider_history.py");
const api = '[model_providers.beeapi]\nname = "My API"\nbase_url = "https://example.com/v1"\nexperimental_bearer_token = "secret-never-log"\n';
const official = 'model_provider = "openai"\nforced_login_method = "chatgpt"\n';

test("changing the API key replaces only the value, preserving comments and CRLF", () => {
  const text = (official + api.replace('"secret-never-log"', '"secret-never-log" # key comment') + '\n[features]\nexample = true\n').replace(/\n/g, "\r\n");
  const result = buildProviderEdit(text, "beeapi", { type: "key", apiKey: '  new-"key  ' });
  assert.equal(result.next, text.replace('"secret-never-log"', JSON.stringify('new-"key')));
  assert.equal(result.switchToOfficial, false);
  assert.throws(() => buildProviderEdit(text, "beeapi", { type: "key", apiKey: "bad\nkey" }), /控制字符/);
});

test("key edits support environment-backed bearer keys, inline providers and standard API-key headers", () => {
  const inline = 'model_providers = { "bee.api" = { env_key = "KEY_FROM_ENV", env_key_instructions = "set it", base_url = "https://proxy.example" }, other = { name = "keep" } }\n';
  const result = parseCodexConfig(buildProviderEdit(inline, "bee.api", { type: "key", apiKey: "replacement" }).next);
  const config = getApiProvider(result, "bee.api")!;
  assert.equal(config.experimental_bearer_token, "replacement");
  assert.equal(config.env_key, undefined);
  assert.equal(config.env_key_instructions, undefined);
  assert.equal(getApiProvider(result, "other")?.name, "keep");

  const header = '[model_providers.beeapi.http_headers]\n"X-API-Key" = "before" # preserve\nother = "untouched"\n';
  assert.equal(buildProviderEdit(header, "beeapi", { type: "key", apiKey: "after" }).next, header.replace('"before"', '"after"'));
  const managed = '[model_providers.beeapi.auth]\ncommand = "private-helper"\n';
  assert.throws(() => buildProviderEdit(managed, "beeapi", { type: "key", apiKey: "secret" }), (error: Error) =>
    /外部认证/.test(error.message) && !/secret|private-helper/.test(error.message));
});

test("deleting a provider removes only its tables and dotted or inline fields", () => {
  const advanced = '[model_providers."bee.api"]\nname = "delete"\n[unrelated]\n"hello" = "keep"\n[model_providers."bee.api".http_headers]\ntest = "delete"\n[model_providers.other]\nname = "keep"\n';
  const result = buildProviderEdit(advanced, "bee.api", { type: "delete" });
  assert.equal(result.next, '[unrelated]\n"hello" = "keep"\n[model_providers.other]\nname = "keep"\n');
  assert.equal(result.switchToOfficial, false);
  const inline = 'model_providers = { beeapi.name="remove", beeapi.base_url="https://proxy.example", other = { name="keep" } }\n';
  const parsed = parseCodexConfig(buildProviderEdit(inline, "beeapi", { type: "delete" }).next);
  assert.equal(getApiProvider(parsed, "beeapi"), undefined);
  assert.equal(getApiProvider(parsed, "other")?.name, "keep");
  assert.throws(() => buildProviderEdit(api, "openai", { type: "delete" }), /内置/);
  assert.throws(() => buildProviderEdit(api + '[profiles.example]\nmodel_provider = "beeapi"\n', "beeapi", { type: "delete" }), /profile/);
});

test("official selects ChatGPT authentication and preserves existing providers, comments and model", () => {
  const text = '# personal settings\nmodel_provider = "beeapi" # previous\nmodel = "my-model"\nforced_login_method = "api"\nopenai_base_url = "https://proxy.example/v1"\nchatgpt_base_url = "https://proxy.example/login"\n\n' + api;
  const changed = buildProviderConfig(text, "openai", undefined, {});
  const parsed = parseCodexConfig(changed);
  assert.equal(parsed.model_provider, "openai");
  assert.equal(parsed.forced_login_method, "chatgpt");
  assert.equal(parsed.openai_base_url, undefined);
  assert.equal(parsed.chatgpt_base_url, undefined);
  assert.equal(parsed.model, "my-model");
  assert.ok(changed.includes(api));
  assert.ok(changed.includes("# personal settings"));
});

test("API switching removes the forced ChatGPT login without changing API credentials", () => {
  const changed = buildProviderConfig(official + api, "beeapi");
  assert.equal(parseCodexConfig(changed).forced_login_method, undefined);
  assert.equal(parseCodexConfig(changed).model_provider, "beeapi");
  assert.ok(changed.endsWith(api));
});

test("root edits handle quoted keys, multiline strings, arrays and fake table headers", () => {
  const untouched = 'notes = """\n[not_a_table]\nmodel_provider = "do not edit me"\n"""\nitems = [\n"model_provider = x", # comment\n"y"\n]\n';
  const changed = buildProviderConfig('"model_provider" = "beeapi"\n\'forced_login_method\' = "api"\n' + untouched + api, "openai", undefined, {});
  assert.ok(changed.includes(untouched));
  assert.equal(parseCodexConfig(changed).model_provider, "openai");
});

test("root edits preserve CRLF and do not alter provider-local matching keys", () => {
  const text = ('model_provider = "beeapi"\n# keep\n' + api + '[projects."/tmp"]\nmodel_provider = "project-string"\n').replace(/\n/g, "\r\n");
  const changed = buildProviderConfig(text, "openai", undefined, {});
  assert.ok(changed.includes('[projects."/tmp"]\r\nmodel_provider = "project-string"\r\n'));
  assert.equal(changed.replace(/\r\n/g, "").includes("\n"), false);
});

test("new API IDs and keys are escaped safely and stored only in provider configuration", () => {
  const changed = buildProviderConfig('model = "unchanged"\n', "my.api-2", { baseUrl: "https://example.com/v1", apiKey: 'test"key\\value' });
  const parsed = parseCodexConfig(changed);
  assert.equal(parsed.model, "unchanged");
  assert.equal(parsed.model_provider, "my.api-2");
  assert.equal(getApiProvider(parsed, "my.api-2")?.experimental_bearer_token, 'test"key\\value');
  assert.equal(getApiProvider(parsed, "my.api-2")?.requires_openai_auth, false);
});

test("unsupported, missing and malformed provider definitions fail without exposing secrets", () => {
  assert.throws(() => buildProviderConfig(api, "missing"), /未找到/);
  assert.throws(() => buildProviderConfig(api + 'requires_openai_auth = true\n', "beeapi"), /OpenAI 登录/);
  assert.throws(() => buildProviderConfig('secret = "private-UNFINISHED', "openai"), (error: Error) => !error.message.includes("private-UNFINISHED"));
  assert.throws(() => buildProviderConfig('profile = "gateway"\n' + api, "beeapi"), /profile/);
  for (const id of ["openai", "OpenAI", "ollama", "../escape", "bee api", "x\nmodel = 1", ""]) assert.ok(validateProviderId(id));
  assert.equal(validateProviderId("beeapi"), undefined);
});

test("official switching refuses a custom API environment override", () => {
  assert.throws(() => buildProviderConfig(api, "openai", undefined, { OPENAI_BASE_URL: "https://secret@other.example" }), (error: Error) => /OPENAI_BASE_URL/.test(error.message) && !error.message.includes("secret"));
  assert.equal(parseCodexConfig(buildProviderConfig(api, "openai", undefined, { OPENAI_BASE_URL: "https://api.openai.com/v1" })).model_provider, "openai");
});

test("Codex home uses the extension host environment rather than the quota credential override", () => {
  assert.equal(resolveCodexHome({}, os.homedir()), path.join(os.homedir(), ".codex"));
  assert.equal(resolveCodexHome({ CODEX_HOME: "~/another-codex" }), path.join(os.homedir(), "another-codex"));
});

test("configured API menu exposes only valid IDs and display names, never addresses or credentials", () => {
  const config = parseCodexConfig(api + '[model_providers."another-api"]\nname="Friendly API"\nbase_url="https://private.example/v1"\nenv_key="PRIVATE_KEY"\n');
  const items = listApiProviders(config);
  assert.deepEqual(items, [{ id: "beeapi", name: "My API" }, { id: "another-api", name: "Friendly API" }]);
  assert.doesNotMatch(JSON.stringify(items), /secret-never-log|private.example|PRIVATE_KEY/);
  assert.deepEqual(listApiProviders({ model_providers: { openai: {}, "bad id": {}, malformed: 1, valid: { name: "One\nLine" } } }), [{ id: "valid", name: "One Line" }]);
  assert.deepEqual(listApiProviders({}), []);
});

let python: PythonCommand;
async function getPython(): Promise<PythonCommand> { return python ??= await findPython(); }
async function runPython(source: string, input: unknown): Promise<unknown> {
  const command = await getPython();
  return JSON.parse(execFileSync(command.executable, [...command.args, "-c", source], {
    input: JSON.stringify(input), encoding: "utf8", windowsHide: true,
    env: { ...process.env, PYTHONIOENCODING: "utf-8" },
  }));
}

const createDatabase = `import sqlite3,json,sys,pathlib
r=json.load(sys.stdin)
c=sqlite3.connect(str(pathlib.Path(r['home'])/r.get('name','state_5.sqlite')))
c.execute('PRAGMA journal_mode=WAL')
c.execute('CREATE TABLE threads(id TEXT PRIMARY KEY,model_provider TEXT,title TEXT,archived INTEGER,updated_at INTEGER,rollout_path TEXT)')
c.executemany('INSERT INTO threads VALUES(?,?,?,?,?,?)', [('a','openai','original title',0,100,'session-a'),('b','beeapi','archived title',1,200,'session-b'),('c','Other','third title',0,300,'session-c')])
c.execute('CREATE TABLE projection(thread_id TEXT,byte_offset INTEGER)')
c.execute('INSERT INTO projection VALUES(?,?)',('a',12345))
if r.get('reject'):c.execute("CREATE TRIGGER reject_provider BEFORE UPDATE OF model_provider ON threads BEGIN SELECT RAISE(ABORT,'private-trigger-secret'); END")
c.commit();c.close();print('{}')`;
const readDatabase = `import sqlite3,json,sys,pathlib
r=json.load(sys.stdin);c=sqlite3.connect(str(pathlib.Path(r['home'])/r.get('name','state_5.sqlite')))
print(json.dumps({'threads':c.execute('SELECT * FROM threads ORDER BY id').fetchall(),'offsets':c.execute('SELECT * FROM projection').fetchall(),'integrity':c.execute('PRAGMA integrity_check').fetchone()[0]}))`;

async function fixture(t: { after: (fn: () => Promise<void>) => void }): Promise<string> {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), "agent-center-provider-"));
  t.after(() => fs.rm(home, { recursive: true, force: true }));
  await fs.writeFile(path.join(home, "config.toml"), official + api);
  return home;
}
function request(home: string, current: string, next: string, provider = "beeapi"): Record<string, unknown> {
  return { home, provider, expectedConfig: Buffer.from(current).toString("base64"), nextConfig: Buffer.from(next).toString("base64") };
}

test("config-only provider edits back up the config and leave history untouched even with an incompatible index", async (t) => {
  const home = await fixture(t);
  const config = path.join(home, "config.toml");
  const database = path.join(home, "state_5.sqlite");
  await fs.writeFile(database, "incompatible history stays untouched");
  const original = await fs.readFile(config, "utf8");
  const common = { home, id: "beeapi", scriptPath: script, original };
  const rotated = await editCodexProvider({ ...common, edit: { type: "key", apiKey: "new-key" } });
  assert.equal(rotated.databaseCount, 0);
  assert.equal(rotated.switchToOfficial, false);
  assert.equal(await fs.readFile(path.join(rotated.backupDirectory, "config.toml"), "utf8"), original);
  await assert.rejects(editCodexProvider({ ...common, edit: { type: "delete" } }), /刚刚发生变化/);
  const current = await fs.readFile(config, "utf8");
  assert.equal(getApiProvider(parseCodexConfig(current), "beeapi")?.experimental_bearer_token, "new-key");
  const profile = path.join(home, "bench.config.toml");
  await fs.writeFile(profile, 'model_provider = "beeapi"\n');
  await assert.rejects(editCodexProvider({ ...common, original: current, edit: { type: "delete" } }), /bench\.config\.toml/);
  await fs.writeFile(profile, 'model_provider = "openai"\n');
  const deleted = await editCodexProvider({ ...common, original: current, edit: { type: "delete" } });
  assert.equal(deleted.databaseCount, 0);
  assert.equal(await fs.readFile(config, "utf8"), official);
  assert.equal(await fs.readFile(database, "utf8"), "incompatible history stays untouched");
});

test("deleting the active provider switches to OpenAI and migrates the chat index in the same transaction", async (t) => {
  const home = await fixture(t);
  const original = 'model_provider = "beeapi"\n' + api;
  const config = path.join(home, "config.toml");
  await fs.writeFile(config, original);
  await runPython(createDatabase, { home });
  const deleted = await editCodexProvider({ home, id: "beeapi", original, scriptPath: script, edit: { type: "delete" } });
  assert.equal(deleted.switchToOfficial, true);
  assert.equal(deleted.threadCount, 3);
  assert.equal(await fs.readFile(config, "utf8"), official);
  assert.equal(await fs.readFile(path.join(deleted.backupDirectory, "config.toml"), "utf8"), original);
  const state = await runPython(readDatabase, { home }) as { threads: unknown[][] };
  assert.ok(state.threads.every(row => row[1] === "openai"));
});

test("switches every provider's history both ways, preserving bodies, auth, archives, ordering and offsets", async (t) => {
  const home = await fixture(t);
  await runPython(createDatabase, { home });
  const original = await runPython(readDatabase, { home }) as { threads: unknown[][]; offsets: unknown[]; integrity: string };
  await fs.mkdir(path.join(home, "sessions"));
  await fs.writeFile(path.join(home, "sessions", "session-a.jsonl"), 'immutable conversation bytes\n');
  await fs.writeFile(path.join(home, "auth.json"), '{"tokens":{"access_token":"keep-official-login"}}');
  const progress: string[] = [];
  const switched = await switchCodexProvider({ home, provider: "beeapi", scriptPath: script, onProgress: (value) => progress.push(value) });
  assert.equal(switched.threadCount, 3);
  assert.equal(switched.changedCount, 2);
  assert.equal(progress.length, 2);
  let state = await runPython(readDatabase, { home }) as typeof original;
  assert.ok(state.threads.every((row) => row[1] === "beeapi"));
  assert.deepEqual(state.threads.map((row) => row.slice(2)), original.threads.map((row) => row.slice(2)));
  assert.deepEqual(state.offsets, original.offsets);
  assert.equal(state.integrity, "ok");
  const snapshot = await runPython(readDatabase, { home: switched.backupDirectory }) as typeof original;
  assert.deepEqual(snapshot.threads, original.threads);
  await switchCodexProvider({ home, provider: "openai", scriptPath: script });
  state = await runPython(readDatabase, { home }) as typeof original;
  assert.ok(state.threads.every((row) => row[1] === "openai"));
  assert.equal(await fs.readFile(path.join(home, "sessions", "session-a.jsonl"), "utf8"), 'immutable conversation bytes\n');
  assert.equal(await fs.readFile(path.join(home, "auth.json"), "utf8"), '{"tokens":{"access_token":"keep-official-login"}}');
});

test("a rejected SQLite update rolls back other databases and leaves configuration intact", async (t) => {
  const home = await fixture(t);
  await runPython(createDatabase, { home, name: "state_4.sqlite" });
  await runPython(createDatabase, { home, reject: true });
  const before = await runPython(readDatabase, { home, name: "state_4.sqlite" });
  await assert.rejects(switchCodexProvider({ home, provider: "beeapi", scriptPath: script }), (error: Error) => !error.message.includes("private-trigger-secret"));
  assert.deepEqual(await runPython(readDatabase, { home, name: "state_4.sqlite" }), before);
  assert.equal(await fs.readFile(path.join(home, "config.toml"), "utf8"), official + api);
  await assert.rejects(fs.access(path.join(home, "agent-center/provider-switch.lock")));
});

test("live WAL data is included in backups while another connection remains open", async (t) => {
  const home = await fixture(t);
  await runPython(createDatabase, { home });
  const command = await getPython();
  const writer = spawn(command.executable, [...command.args, "-u", "-c", `import sqlite3,sys,json,pathlib
r=json.loads(sys.stdin.readline());c=sqlite3.connect(str(pathlib.Path(r['home'])/'state_5.sqlite'))
c.execute('PRAGMA wal_autocheckpoint=0');c.execute("UPDATE threads SET title='latest WAL title' WHERE id='a'");c.commit()
print('ready',flush=True);sys.stdin.readline();c.close()`], { windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
  t.after(() => { writer.kill(); });
  writer.stderr.resume();
  const ready = new Promise<void>((resolve, reject) => { writer.stdout.once("data", () => resolve()); writer.once("error", reject); });
  writer.stdin.write(JSON.stringify({ home }) + "\n");
  await ready;
  assert.ok((await fs.stat(path.join(home, "state_5.sqlite-wal"))).size > 0);
  const result = await switchCodexProvider({ home, provider: "beeapi", scriptPath: script });
  const backup = await runPython(readDatabase, { home: result.backupDirectory }) as { threads: unknown[][] };
  assert.equal(backup.threads[0][2], "latest WAL title");
  assert.equal(backup.threads[0][1], "openai");
  const closed = new Promise<void>((resolve) => writer.once("close", () => resolve()));
  writer.stdin.end("close\n");
  await closed;
});

test("partial multi-database commit failure restores only provider columns and original config", async (t) => {
  const home = await fixture(t);
  await runPython(createDatabase, { home, name: "state_4.sqlite" });
  await runPython(createDatabase, { home });
  const wrapper = `import runpy,json,sys,sqlite3
m=runpy.run_path(sys.argv[1]);real=m['connect'];failed=[False]
class Connection:
 def __init__(self,connection,fail):self.c=connection;self.fail=fail
 def __getattr__(self,k):return getattr(self.c,k)
 def __enter__(self):return self.c.__enter__()
 def __exit__(self,*a):return self.c.__exit__(*a)
 def commit(self):
  if self.fail and not failed[0]:failed[0]=True;raise sqlite3.OperationalError('simulated commit failure')
  return self.c.commit()
m['switch'].__globals__['connect']=lambda p:Connection(real(p),p.name=='state_5.sqlite')
r=m['switch'](json.load(sys.stdin))
if r:print(json.dumps(r))
`;
  const command = await getPython();
  const output = execFileSync(command.executable, [...command.args, "-c", wrapper, script], { input: JSON.stringify(request(home, official + api, buildProviderConfig(official + api, "beeapi"))), encoding: "utf8", env: { ...process.env, PYTHONIOENCODING: "utf-8" } });
  assert.ok(output.includes('"ok": false'));
  for (const name of ["state_4.sqlite", "state_5.sqlite"]) {
    const state = await runPython(readDatabase, { home, name }) as { threads: unknown[][] };
    assert.deepEqual(state.threads.map((r) => r[1]), ["openai", "beeapi", "Other"]);
  }
  assert.equal(await fs.readFile(path.join(home, "config.toml"), "utf8"), official + api);
});

test("concurrent config edits and another switch lock fail without overwriting user changes", async (t) => {
  const home = await fixture(t);
  const command = await getPython();
  await fs.writeFile(path.join(home, "config.toml"), "# new user edit\n");
  await assert.rejects(runProviderHelper(command, script, request(home, official + api, official)), /变化/);
  assert.equal(await fs.readFile(path.join(home, "config.toml"), "utf8"), "# new user edit\n");
  await fs.mkdir(path.join(home, "agent-center"), { recursive: true });
  await fs.writeFile(path.join(home, "agent-center/provider-switch.lock"), "other-window");
  await assert.rejects(runProviderHelper(command, script, request(home, "# new user edit\n", official)), /正在进行/);
  assert.equal(await fs.readFile(path.join(home, "agent-center/provider-switch.lock"), "utf8"), "other-window");
});

test("fresh homes can switch, but legacy history without a database is not silently hidden", async (t) => {
  const home = await fixture(t);
  const result = await switchCodexProvider({ home, provider: "beeapi", scriptPath: script });
  assert.equal(result.threadCount, 0);
  await fs.mkdir(path.join(home, "sessions"));
  await fs.writeFile(path.join(home, "sessions", "old.jsonl"), "old history");
  await assert.rejects(switchCodexProvider({ home, provider: "openai", scriptPath: script }), /索引/);
  assert.equal(parseCodexConfig(await fs.readFile(path.join(home, "config.toml"), "utf8")).model_provider, "beeapi");
});

test("successful backup retention is bounded and API secrets never appear in helper results", async (t) => {
  const home = await fixture(t);
  await runPython(createDatabase, { home });
  for (let i = 0; i < 7; i++) {
    const result = await switchCodexProvider({ home, provider: i % 2 ? "openai" : "beeapi", scriptPath: script });
    assert.equal(JSON.stringify(result).includes("secret-never-log"), false);
    await fs.access(path.join(result.backupDirectory, "complete.json"));
  }
  const entries = await fs.readdir(path.join(home, "agent-center/provider-backups"));
  assert.equal(entries.length, 5);
});

async function uiHarness(t: { after: (fn: () => void) => void }) {
  let config = official + api;
  let shown = false;
  const bar = { text: "", tooltip: undefined as unknown, show: () => { shown = true; }, hide: () => { shown = false; }, dispose: () => {} };
  const picks: Array<{ value: string; providerId?: string } | undefined> = [];
  const shownPicks: Array<Array<{ label: string; description?: string; value: string; providerId?: string }>> = [];
  const inputs: Array<string | undefined> = [];
  const inputOptions: Array<{ prompt: string; password?: boolean }> = [];
  const switches: Array<{ provider: string; newProvider?: { apiKey: string } }> = [];
  const edits: Array<{ id: string; edit: ProviderEdit }> = [];
  const commands: string[] = [];
  const settings: Record<string, unknown> = {};
  let noticeAction = "稍后";
  let confirmation: string | undefined;
  const notices: string[] = [];
  const fakeVscode = {
    StatusBarAlignment: { Right: 2 }, ProgressLocation: { Notification: 15 }, env: { remoteName: "ssh-remote" },
    Uri: { file: (value: string) => value },
    MarkdownString: class { value = ""; isTrusted: unknown; appendText(text: string) { this.value += text; } appendMarkdown(text: string) { this.value += text; } },
    workspace: { isTrusted: true, getConfiguration: () => ({ get: (key: string, fallback: unknown) => settings[key] ?? fallback }) },
    window: {
      createStatusBarItem: () => bar,
      showQuickPick: async (items: typeof shownPicks[number]) => { shownPicks.push(items); return picks.shift(); },
      showInputBox: async (options: { prompt: string; password?: boolean }) => { inputOptions.push(options); return inputs.shift(); },
      showWarningMessage: async (text: string) => { notices.push(text); return confirmation; },
      showInformationMessage: async (text: string) => { notices.push(text); return noticeAction; },
      showErrorMessage: async (text: string) => { notices.push(text); },
      withProgress: async (_options: unknown, task: (progress: { report: () => void }) => Promise<unknown>) => task({ report: () => {} }),
    },
    commands: { executeCommand: async (command: string) => { commands.push(command); } },
  };
  const entry = require.resolve("../codexProvider");
  const realRequire = createRequire(entry);
  const module = { exports: {} as typeof import("../codexProvider") };
  vm.runInNewContext(await fs.readFile(entry, "utf8"), {
    module, exports: module.exports,
    require: (name: string) => name === "vscode" ? fakeVscode : name === "node:fs" ? { watchFile: () => {}, unwatchFile: () => {} } : name === "./codexProviderService" ? {
      resolveCodexHome: () => "/remote/.codex", readCodexConfig: async () => config,
      editCodexProvider: async (options: { id: string; edit: ProviderEdit }) => {
        edits.push(options);
        const result = buildProviderEdit(config, options.id, options.edit);
        config = result.next;
        return { ok: true, provider: result.provider, threadCount: 0, changedCount: 0, databaseCount: 0,
          backupDirectory: "/remote/backup", switchToOfficial: result.switchToOfficial };
      },
      switchCodexProvider: async (options: { provider: string; newProvider?: { apiKey: string } }) => {
        switches.push(options);
        config = `model_provider = "${options.provider}"\n` + api;
        return { ok: true, provider: options.provider, threadCount: 340, changedCount: 340, databaseCount: 1, backupDirectory: "/remote/backup" };
      },
    } : realRequire(name),
  }, { filename: entry });
  const switcher = new module.exports.CodexProviderSwitcher({ asAbsolutePath: (value: string) => "/extension/" + value } as import("vscode").ExtensionContext);
  t.after(() => switcher.dispose());
  return { switcher, bar, picks, shownPicks, inputs, inputOptions, switches, edits, commands, settings, notices, fakeVscode,
    shown: () => shown, setNoticeAction: (value: string) => { noticeAction = value; }, setConfig: (value: string) => { config = value; },
    confirm: (value: string) => { confirmation = value; } };
}

test("provider entry remains accessible without quota credentials, with manual refresh and reload", async (t) => {
  const h = await uiHarness(t);
  await h.switcher.refresh();
  assert.equal(h.shown(), true);
  assert.match(h.bar.text, /OpenAI 官方/);
  h.picks.push({ value: "official" });
  h.setNoticeAction("重新加载窗口");
  await h.switcher.choose();
  assert.equal(h.switches[0].provider, "openai");
  assert.deepEqual(h.commands, ["workbench.action.reloadWindow"]);
  assert.ok(h.notices.some((text) => text.includes("340")));
});

test("custom API input explains the provider ID and reuses an existing definition", async (t) => {
  const h = await uiHarness(t);
  h.picks.push({ value: "api" });h.inputs.push("beeapi");
  await h.switcher.choose();
  assert.match(h.inputOptions[0].prompt, /model_provider = "beeapi"/);
  assert.equal(h.switches[0].provider, "beeapi");
  assert.equal(h.switches[0].newProvider, undefined);
  assert.equal(h.inputOptions.length, 1);
  assert.match(h.bar.text, /beeapi/);
  assert.equal(JSON.stringify(h.switcher.getDiagnostics()).includes("secret-never-log"), false);
});

test("configured API selection and switching back require no text input", async (t) => {
  const h = await uiHarness(t);
  h.picks.push({ value: "configured", providerId: "beeapi" });
  await h.switcher.choose();
  const option = h.shownPicks[0].find((item) => item.providerId === "beeapi");
  assert.equal(option?.label, "beeapi");
  assert.equal(option?.description, "My API");
  assert.equal(h.switches[0].provider, "beeapi");
  assert.equal(h.switches[0].newProvider, undefined);
  assert.equal(h.inputOptions.length, 0);
  assert.doesNotMatch(JSON.stringify(h.shownPicks), /secret-never-log|https:\/\/example.com/);
  h.picks.push({ value: "official" });
  await h.switcher.choose();
  assert.match(h.shownPicks[1].find((item) => item.providerId === "beeapi")?.description ?? "", /当前服务商/);
  assert.equal(h.switches[1].provider, "openai");
  assert.equal(h.inputOptions.length, 0);
});

test("the switch menu offers masked key edits and requires confirmation before deleting the active provider", async (t) => {
  const h = await uiHarness(t);
  h.setConfig('model_provider = "beeapi"\n' + api);
  h.setNoticeAction("重新加载窗口");
  h.picks.push({ value: "editKey" }, { value: "configured", providerId: "beeapi" });
  h.inputs.push("new-private-key");
  await h.switcher.choose();
  assert.ok(h.shownPicks[0].some(item => item.value === "editKey"));
  assert.ok(h.shownPicks[0].some(item => item.value === "delete"));
  assert.equal(h.inputOptions[0].password, true);
  assert.equal(h.edits[0].edit.type, "key");
  assert.doesNotMatch(JSON.stringify(h.notices), /new-private-key/);
  assert.deepEqual(h.commands, ["workbench.action.reloadWindow"]);
  h.picks.push({ value: "delete" }, { value: "configured", providerId: "beeapi" });
  await h.switcher.choose();
  assert.equal(h.edits.length, 1);
  h.confirm("删除并切换");
  h.picks.push({ value: "delete" }, { value: "configured", providerId: "beeapi" });
  await h.switcher.choose();
  assert.equal(h.edits[1].edit.type, "delete");
  assert.match(h.bar.text, /OpenAI 官方/);
});

test("provider menu rereads external config changes and still offers manual input with no APIs", async (t) => {
  const h = await uiHarness(t);
  await h.switcher.refresh();
  h.setConfig('model_provider="new-api"\n[model_providers.new-api]\nname="New API"\nbase_url="https://example.com/v1"\nexperimental_bearer_token="new-secret"\n');
  h.picks.push(undefined);
  await h.switcher.choose();
  assert.equal(h.shownPicks[0].some((item) => item.providerId === "beeapi"), false);
  assert.match(h.shownPicks[0].find((item) => item.providerId === "new-api")?.description ?? "", /当前服务商/);
  h.setConfig(official);
  h.picks.push(undefined);
  await h.switcher.choose();
  assert.equal(h.shownPicks[1].length, 2);
  assert.equal(h.shownPicks[1].some((item) => item.value === "api"), true);
  assert.equal(h.switches.length, 0);
});

test("new API setup masks the key and cancelling any input makes no changes", async (t) => {
  const h = await uiHarness(t);
  h.picks.push({ value: "api" });h.inputs.push("new-api", "https://example.com/v1", "new-private-key");
  await h.switcher.choose();
  assert.equal(h.inputOptions[2].password, true);
  assert.equal(h.switches[0].newProvider?.apiKey, "new-private-key");
  assert.equal(JSON.stringify(h.notices).includes("new-private-key"), false);
  h.picks.push({ value: "api" });h.inputs.push("cancelled-api", undefined);
  await h.switcher.choose();
  assert.equal(h.switches.length, 1);
});

test("untrusted workspaces and cancelled selections never change provider or history", async (t) => {
  const h = await uiHarness(t);
  h.fakeVscode.workspace.isTrusted = false;
  await h.switcher.choose();
  assert.equal(h.switches.length, 0);
  h.fakeVscode.workspace.isTrusted = true;
  h.picks.push(undefined);
  await h.switcher.choose();
  assert.equal(h.switches.length, 0);
  h.settings.enabled = false;
  await h.switcher.refresh();
  assert.equal(h.shown(), false);
});
