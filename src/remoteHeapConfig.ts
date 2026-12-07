import { randomBytes } from "node:crypto";
import { constants, type Stats } from "node:fs";
import * as fs from "node:fs/promises";
import * as path from "node:path";

export const SYSTEM_ENVIRONMENT_FILE = "/etc/environment";
const BEGIN = "# Agent Center VS Code heap begin";
const END = "# Agent Center VS Code heap end";
const PREVIOUS = "# Previous INSPECT assignment ";
const ASSIGNMENT = /^[ \t]*(?:export[ \t]+)?INSPECT[ \t]*=/;
const HEAP_OPTION = /^--max[-_]old[-_]space[-_]size(?:=(\d+))?$/;
const SAFE_OPTION = /^--[a-zA-Z0-9_-]+(?:=[a-zA-Z0-9_.:/,+@%=-]+)?$/;
const SAFE_VALUE = /^[a-zA-Z0-9_.:/,+@%=-]+$/;

export function parseHeapLimitMiB(value: string): number | undefined {
  const size = Number(value);
  return /^[0-9]+$/.test(value) && Number.isSafeInteger(size) && size > 0 && size <= 2_147_483_647 ? size : undefined;
}

export function heapOptionMiB(args: readonly string[]): number | undefined {
  let limit: number | undefined;
  for (const [index, arg] of args.entries()) {
    const match = HEAP_OPTION.exec(arg);
    if (match) limit = parseHeapLimitMiB(match[1] ?? args[index + 1] ?? "");
  }
  return limit;
}

function inspectArguments(line: string): string[] {
  const raw = line.replace(ASSIGNMENT, "").trim();
  const match = /^(?:"([^"\r\n]*)"|'([^'\r\n]*)'|([^"'#]*?))\s*(?:#.*)?$/.exec(raw);
  if (!match) throw new Error("无法安全解析现有 INSPECT，请先检查 /etc/environment 中该项的写法。");
  const value = (match[1] ?? match[2] ?? match[3]).trim();
  return value ? value.split(/[ \t]+/) : [];
}

function updatedAssignment(args: readonly string[], limitMiB: number): string {
  const retained = [];
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    const heap = HEAP_OPTION.exec(arg);
    if (heap) {
      if (heap[1] === undefined) index++;
      if (!parseHeapLimitMiB(heap[1] ?? args[index] ?? "")) {
        throw new Error("现有 INSPECT 的堆内存参数格式无效，请先检查该项。");
      }
      continue;
    }
    if (!SAFE_OPTION.test(arg) && (!retained.at(-1)?.startsWith("--") || !SAFE_VALUE.test(arg))) {
      throw new Error("现有 INSPECT 包含无法自动保留的参数，请先检查该项。");
    }
    retained.push(arg);
  }
  retained.push(`--max-old-space-size=${limitMiB}`);
  return retained.length === 1 ? `INSPECT=${retained[0]}` : `INSPECT="${retained.join(" ")}"`;
}

function parseEnvironment(content: string) {
  const lines = content.match(/[^\n]*\n|[^\n]+$/g) ?? [];
  const text = lines.map(line => line.replace(/\r?\n$/, ""));
  const start = text.indexOf(BEGIN);
  const end = text.indexOf(END);
  const assignments = text.flatMap((line, index) => ASSIGNMENT.test(line) ? [index] : []);
  if (assignments.length > 1) throw new Error("/etc/environment 中有多个 INSPECT 定义，请先合并。");
  const assignment = assignments[0];
  const limitMiB = assignment === undefined ? undefined : heapOptionMiB(inspectArguments(text[assignment]));
  if (start < 0 && end < 0) {
    return { lines, assignment, limitMiB, start: undefined, previous: undefined };
  }
  try {
    if (start < 0 || end !== start + 3 || assignment !== start + 2 || !limitMiB ||
        text.lastIndexOf(BEGIN) !== start || text.lastIndexOf(END) !== end || !text[start + 1].startsWith(PREVIOUS)) throw new Error();
    const previous: unknown = JSON.parse(text[start + 1].slice(PREVIOUS.length));
    if (previous !== null && (typeof previous !== "string" || !ASSIGNMENT.test(previous) || /[\r\n]/.test(previous.replace(/\r?\n$/, "")))) throw new Error();
    if (updatedAssignment(previous === null ? [] : inspectArguments(previous), limitMiB) !== text[assignment]) throw new Error();
    return { lines, assignment, limitMiB, start, previous };
  } catch {
    throw new Error("Agent Center 的 INSPECT 配置块已被修改，请从备份核对后再操作。");
  }
}

export function describeHeapEnvironment(content: string): { limitMiB?: number; managed: boolean } {
  const { limitMiB, start } = parseEnvironment(content.replace(/^\uFEFF/, ""));
  return { limitMiB, managed: start !== undefined };
}

export function editHeapEnvironment(content: string, limitMiB: number | null): string {
  if (content.startsWith("\uFEFF")) return "\uFEFF" + editHeapEnvironment(content.slice(1), limitMiB);
  const { lines, assignment, start, previous } = parseEnvironment(content);
  if (limitMiB === null) {
    if (start === undefined) return content;
    const restored = previous && !previous.endsWith("\n") && lines.length > start + 4 ? previous + "\n" : previous;
    lines.splice(start, 4, ...(restored ? [restored] : []));
    return lines.join("");
  }
  if (!parseHeapLimitMiB(String(limitMiB))) throw new Error("请输入有效的堆内存 MiB 数值。");
  const original = start === undefined ? (assignment === undefined ? null : lines[assignment]) : previous ?? null;
  const lineBreak = /\r\n/.test(lines[assignment ?? 0] ?? "") ? "\r\n" : "\n";
  const block = [BEGIN, PREVIOUS + JSON.stringify(original), updatedAssignment(original ? inspectArguments(original) : [], limitMiB), END]
    .join(lineBreak) + lineBreak;
  lines.splice(start ?? assignment ?? 0, start !== undefined ? 4 : assignment !== undefined ? 1 : 0, block);
  return lines.join("");
}

async function readEnvironmentFile(file: string): Promise<{ content: string; stat: Stats }> {
  const handle = await fs.open(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > 1024 * 1024) throw new Error("/etc/environment 必须是普通文本文件，且大小不能超过 1 MiB。");
    const data = await handle.readFile();
    if (data.includes(0)) throw new Error("/etc/environment 含有二进制数据。");
    return { content: new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(data), stat };
  } finally {
    await handle.close();
  }
}

export async function readHeapEnvironment(file = SYSTEM_ENVIRONMENT_FILE): Promise<ReturnType<typeof describeHeapEnvironment>> {
  return describeHeapEnvironment((await readEnvironmentFile(file)).content);
}

export async function saveHeapEnvironment(file: string, limitMiB: number | null): Promise<string | undefined> {
  const directory = path.dirname(file);
  const lock = path.join(directory, ".agent-center-vscode-heap.lock");
  const guard = await fs.open(lock, "wx", 0o600).catch(error => {
    if (error.code === "EEXIST") throw new Error("另一操作正在修改 VS Code 堆设置，请稍后重试。");
    throw error;
  });
  const suffix = randomBytes(8).toString("hex");
  const temporary = path.join(directory, `.agent-center-vscode-heap-${suffix}.tmp`);
  try {
    const before = await readEnvironmentFile(file);
    const after = editHeapEnvironment(before.content, limitMiB);
    if (after === before.content) return;
    const backup = `${file}.agent-center-${suffix}.bak`;
    await fs.writeFile(backup, before.content, { mode: 0o600, flag: "wx" });
    const pending = await fs.open(temporary, "wx", 0o600);
    try {
      await pending.writeFile(after);
      const currentOwner = await pending.stat();
      if (currentOwner.uid !== before.stat.uid || currentOwner.gid !== before.stat.gid) {
        await pending.chown(before.stat.uid, before.stat.gid);
      }
      await pending.chmod(before.stat.mode & 0o777);
      await pending.sync();
    } finally {
      await pending.close();
    }
    const current = await readEnvironmentFile(file);
    if (current.content !== before.content || current.stat.ino !== before.stat.ino || current.stat.mode !== before.stat.mode ||
        current.stat.uid !== before.stat.uid || current.stat.gid !== before.stat.gid) {
      throw new Error("/etc/environment 在写入前有变化，请重新打开设置后重试。");
    }
    await fs.rename(temporary, file);
    return backup;
  } finally {
    try {
      await fs.rm(temporary, { force: true });
    } finally {
      await guard.close();
      await fs.unlink(lock);
    }
  }
}
