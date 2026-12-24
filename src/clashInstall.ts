import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";

export const CLASH_INSTALL_COMMAND = "agentStatus.installClash";
export const DEFAULT_CLASH_INSTALL_REPO_URL = "https://ghfast.top/https://github.com/wnlen/clash-for-linux.git";
export const FALLBACK_CLASH_INSTALL_REPO_URL = "https://github.com/wnlen/clash-for-linux.git";
export const DEFAULT_CLASH_INSTALL_BRANCH = "master";

export type ClashInstallTargetState = "fresh" | "existing-repo" | "non-empty-other";

export interface ClashInstallScriptOptions {
  targetDirectory: string;
  statusFile: string;
  primaryRepoUrl: string;
  fallbackRepoUrl?: string;
  mode: "fresh" | "existing-repo";
  branch?: string;
}

export interface PreparedClashInstall {
  tempDirectory: string;
  scriptPath: string;
  statusFile: string;
  launchCommand: string;
}

export function validateInstallRepoUrl(value: string): string {
  const text = value.trim();
  if (!text) return DEFAULT_CLASH_INSTALL_REPO_URL;
  try {
    const url = new URL(text);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || /[\x00-\x20\x7f]/.test(text) || text.length > 2048) {
      throw new Error();
    }
    return text;
  } catch {
    throw new Error("Clash 安装仓库地址须为有效的 HTTP/HTTPS URL。");
  }
}

export function resolveInstallDirectory(
  raw: string,
  home = os.homedir(),
  options: { isWsl?: boolean } = {},
): string {
  const text = raw.trim();
  if (!text) throw new Error("请输入 Clash for Linux 安装目录。");
  if (/[\x00-\x1f\x7f]/.test(text)) throw new Error("安装目录包含不支持的控制字符。");
  if (/^[A-Za-z]:[\\/]/.test(text) || text.includes("\\")) {
    throw new Error("请使用 Linux 路径（例如 ~/clash-for-linux 或 /opt/clash-for-linux）。");
  }
  const cleanHome = home.replace(/\/+$/, "");
  let expanded: string;
  if (text === "~") expanded = cleanHome || "/";
  else if (text.startsWith("~/")) expanded = path.posix.join(cleanHome || "/", text.slice(2));
  else if (text.startsWith("/")) expanded = text;
  else throw new Error("请输入绝对路径或以 ~/ 开头的路径（例如 ~/clash-for-linux）。");

  const normalized = path.posix.normalize(expanded).replace(/\/+$/, "") || "/";
  if (!normalized.startsWith("/")) throw new Error("安装目录必须为绝对路径。");
  if (normalized === "/") throw new Error("请勿直接安装到根目录 /，请选择子目录（例如 ~/clash-for-linux）。");
  if (options.isWsl && /^\/mnt\/[a-zA-Z](?:\/|$)/.test(normalized)) {
    throw new Error("WSL 环境请勿安装在 Windows 挂载目录（/mnt/...）下，请使用 Linux 原生目录（例如 ~/clash-for-linux）。");
  }
  return normalized;
}

export async function isWslEnvironment(procVersionPath = "/proc/version", env = process.env): Promise<boolean> {
  if (env.WSL_DISTRO_NAME || env.WSL_INTEROP) return true;
  try {
    const content = await fs.readFile(procVersionPath, "utf8");
    return /microsoft|wsl/i.test(content);
  } catch {
    return false;
  }
}

export async function inspectInstallTarget(targetDirectory: string): Promise<ClashInstallTargetState> {
  let stat;
  try {
    stat = await fs.stat(targetDirectory);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return "fresh";
    throw new Error("无法检查安装目录：" + (error instanceof Error ? error.message : String(error)));
  }
  if (!stat.isDirectory()) throw new Error("目标路径已存在且不是目录，请更换安装目录。");
  const entries = await fs.readdir(targetDirectory);
  if (!entries.length) return "fresh";
  try {
    const installer = await fs.stat(path.join(targetDirectory, "install.sh"));
    if (installer.isFile()) return "existing-repo";
  } catch { /* Not a clash-for-linux checkout. */ }
  return "non-empty-other";
}

export function shellSingleQuote(value: string): string {
  if (/[\x00\r\n]/.test(value)) throw new Error("脚本参数包含非法换行或空字符。");
  return "'" + value.replace(/'/g, "'\\''") + "'";
}

export function buildClashInstallScript(options: ClashInstallScriptOptions): string {
  const branch = options.branch ?? DEFAULT_CLASH_INSTALL_BRANCH;
  if (!/^[A-Za-z0-9._/-]+$/.test(branch)) throw new Error("无效的 Git 分支名称。");
  const primaryUrl = validateInstallRepoUrl(options.primaryRepoUrl);
  const fallbackUrl = options.fallbackRepoUrl ? validateInstallRepoUrl(options.fallbackRepoUrl) : "";
  const lines = [
    "#!/usr/bin/env bash",
    "set -u",
    "STATUS_FILE=" + shellSingleQuote(options.statusFile),
    "TARGET_DIR=" + shellSingleQuote(options.targetDirectory),
    "PRIMARY_URL=" + shellSingleQuote(primaryUrl),
    "FALLBACK_URL=" + shellSingleQuote(fallbackUrl),
    "BRANCH=" + shellSingleQuote(branch),
    "MODE=" + shellSingleQuote(options.mode),
    "RC=1",
    'trap \'RC=130; exit 130\' INT TERM',
    'trap \'printf "%s\\n" "$RC" > "$STATUS_FILE" 2>/dev/null || true\' EXIT',
    "",
    'echo "=== Agent Center: 一键安装 Clash for Linux ==="',
    'echo "目标目录: $TARGET_DIR"',
    "",
    'if [ "$MODE" = "fresh" ]; then',
    '  if ! command -v git >/dev/null 2>&1; then',
    '    echo "错误: 未找到 git，请先安装 git 后重试。"',
    "    exit 1",
    "  fi",
    '  if [ -e "$TARGET_DIR" ] && [ -n "$(ls -A "$TARGET_DIR" 2>/dev/null)" ]; then',
    '    echo "错误: 目标目录已存在且非空: $TARGET_DIR"',
    "    exit 1",
    "  fi",
    '  mkdir -p "$(dirname "$TARGET_DIR")" || exit 1',
    "  CREATED_FRESH=0",
    '  [ -e "$TARGET_DIR" ] || CREATED_FRESH=1',
    '  echo ">>> git clone --branch $BRANCH --depth 1 $PRIMARY_URL $TARGET_DIR"',
    '  if ! git clone --branch "$BRANCH" --depth 1 "$PRIMARY_URL" "$TARGET_DIR"; then',
    '    if [ -n "$FALLBACK_URL" ] && [ "$FALLBACK_URL" != "$PRIMARY_URL" ]; then',
    '      if [ "$CREATED_FRESH" -eq 1 ]; then rm -rf "$TARGET_DIR"; fi',
    '      echo "镜像克隆失败，尝试直连 GitHub 仓库..."',
    '      echo ">>> git clone --branch $BRANCH --depth 1 $FALLBACK_URL $TARGET_DIR"',
    '      git clone --branch "$BRANCH" --depth 1 "$FALLBACK_URL" "$TARGET_DIR" || exit 1',
    "    else",
    "      exit 1",
    "    fi",
    "  fi",
    "else",
    '  echo "检测到已有 clash-for-linux 目录，跳过 git clone，保留现有配置与订阅。"',
    "fi",
    "",
    'cd "$TARGET_DIR" || exit 1',
    'if [ ! -f install.sh ]; then',
    '  echo "错误: 未在目标目录找到 install.sh。"',
    "  exit 1",
    "fi",
    'echo ">>> bash install.sh"',
    "bash install.sh",
    "RC=$?",
    'if [ "$RC" -eq 0 ]; then',
    '  echo "=== Clash for Linux 安装完成 ==="',
    "else",
    '  echo "=== Clash for Linux 安装失败（退出码: $RC）==="',
    "fi",
    'exit "$RC"',
    "",
  ];
  return lines.join("\n");
}

export async function prepareClashInstallScript(
  options: Omit<ClashInstallScriptOptions, "statusFile">,
  tempBase = os.tmpdir(),
): Promise<PreparedClashInstall> {
  const tempDirectory = await fs.mkdtemp(path.join(tempBase, "agent-center-clash-install-"));
  const scriptPath = path.join(tempDirectory, "run.sh");
  const statusFile = path.join(tempDirectory, "exit-code");
  const script = buildClashInstallScript({ ...options, statusFile });
  await fs.writeFile(scriptPath, script, { mode: 0o700 });
  const bash = await resolveBashExecutable();
  const launchCommand = (bash ?? "bash") + " " + shellSingleQuote(scriptPath);
  return { tempDirectory, scriptPath, statusFile, launchCommand };
}

export async function resolveBashExecutable(candidates = ["/bin/bash", "/usr/bin/bash"]): Promise<string | undefined> {
  for (const candidate of candidates) {
    try {
      const stat = await fs.stat(candidate);
      if (stat.isFile()) return candidate;
    } catch { /* Try next candidate. */ }
  }
  return undefined;
}

export async function readInstallExitCode(statusFile: string): Promise<number | undefined> {
  try {
    const raw = (await fs.readFile(statusFile, "utf8")).trim();
    if (!/^-?\d+$/.test(raw)) return undefined;
    return Number(raw);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
}
