import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";

export const CLASH_INSTALL_COMMAND = "agentStatus.installClash";
export const DEFAULT_CLASH_INSTALL_ARCHIVE_URLS: readonly string[] = [
  "https://gh-proxy.org/https://github.com/wnlen/clash-for-linux/archive/refs/heads/master.tar.gz",
  "https://hk.gh-proxy.com/https://github.com/wnlen/clash-for-linux/archive/refs/heads/master.tar.gz",
  "https://gh-proxy.com/https://github.com/wnlen/clash-for-linux/archive/refs/heads/master.tar.gz",
  "https://ghproxy.net/https://github.com/wnlen/clash-for-linux/archive/refs/heads/master.tar.gz",
  "https://ghfast.top/https://github.com/wnlen/clash-for-linux/archive/refs/heads/master.tar.gz",
  "https://github.com/wnlen/clash-for-linux/archive/refs/heads/master.tar.gz",
];
export const DEFAULT_CLASH_INSTALL_REPO_URLS: readonly string[] = [
  "https://gh-proxy.org/https://github.com/wnlen/clash-for-linux.git",
  "https://hk.gh-proxy.com/https://github.com/wnlen/clash-for-linux.git",
  "https://gh-proxy.com/https://github.com/wnlen/clash-for-linux.git",
  "https://ghproxy.net/https://github.com/wnlen/clash-for-linux.git",
  "https://ghfast.top/https://github.com/wnlen/clash-for-linux.git",
  "https://github.com/wnlen/clash-for-linux.git",
];
export const DEFAULT_CLASH_GH_PROXY_POOL: readonly string[] = [
  "gh-proxy-org|https://gh-proxy.org|full",
  "hk-gh-proxy|https://hk.gh-proxy.com|full",
  "gh-proxy-com|https://gh-proxy.com|full",
  "ghfast|https://ghfast.top|hostpath",
  "ghproxy-net|https://ghproxy.net|hostpath",
  "kkgithub|https://kkgithub.com|hostpath",
];
export const DEFAULT_CLASH_INSTALL_REPO_URL = DEFAULT_CLASH_INSTALL_REPO_URLS[0];
export const FALLBACK_CLASH_INSTALL_REPO_URL = "https://github.com/wnlen/clash-for-linux.git";
export const DEFAULT_CLASH_INSTALL_BRANCH = "master";
export const DEFAULT_CLASH_ARCHIVE_TIMEOUT_SECONDS = 90;
export const DEFAULT_CLASH_CLONE_TIMEOUT_SECONDS = 120;
export const DEFAULT_CLASH_LOW_SPEED_LIMIT = 1024;
export const DEFAULT_CLASH_LOW_SPEED_TIME = 20;

export type ClashInstallTargetState = "fresh" | "existing-repo" | "non-empty-other";

export interface ClashInstallScriptOptions {
  targetDirectory: string;
  statusFile: string;
  repoUrls: string[];
  archiveUrls?: string[];
  preferCustomGitFirst?: boolean;
  mode: "fresh" | "existing-repo";
  branch?: string;
  archiveTimeoutSeconds?: number;
  cloneTimeoutSeconds?: number;
  lowSpeedLimit?: number;
  lowSpeedTime?: number;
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

export function isArchiveUrl(url: string): boolean {
  const pathname = new URL(validateInstallRepoUrl(url)).pathname.toLowerCase();
  return pathname.endsWith(".tar.gz") || pathname.endsWith(".tgz");
}

export function resolveInstallSources(configuredUrl = ""): {
  archiveUrls: string[];
  repoUrls: string[];
  preferCustomGitFirst: boolean;
} {
  const trimmed = configuredUrl.trim();
  if (!trimmed) {
    return {
      archiveUrls: [...DEFAULT_CLASH_INSTALL_ARCHIVE_URLS],
      repoUrls: [...DEFAULT_CLASH_INSTALL_REPO_URLS],
      preferCustomGitFirst: false,
    };
  }
  const validated = validateInstallRepoUrl(trimmed);
  if (isArchiveUrl(validated)) {
    return {
      archiveUrls: [...new Set([validated, ...DEFAULT_CLASH_INSTALL_ARCHIVE_URLS])],
      repoUrls: [...DEFAULT_CLASH_INSTALL_REPO_URLS],
      preferCustomGitFirst: false,
    };
  }
  return {
    archiveUrls: [...DEFAULT_CLASH_INSTALL_ARCHIVE_URLS],
    repoUrls: [...new Set([validated, ...DEFAULT_CLASH_INSTALL_REPO_URLS])],
    preferCustomGitFirst: true,
  };
}

export function resolveInstallRepoUrls(configuredUrl = ""): string[] {
  return resolveInstallSources(configuredUrl).repoUrls;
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
  const repoUrls = [...new Set(options.repoUrls.map((url) => validateInstallRepoUrl(url)))];
  const archiveUrls = [...new Set((options.archiveUrls ?? []).map((url) => validateInstallRepoUrl(url)))];
  if (!repoUrls.length && !archiveUrls.length) throw new Error("至少需要一个 Clash 安装下载地址。");
  const archiveTimeoutSeconds = positiveInt(options.archiveTimeoutSeconds, DEFAULT_CLASH_ARCHIVE_TIMEOUT_SECONDS, 1, 600);
  const cloneTimeoutSeconds = positiveInt(options.cloneTimeoutSeconds, DEFAULT_CLASH_CLONE_TIMEOUT_SECONDS, 1, 600);
  const lowSpeedLimit = positiveInt(options.lowSpeedLimit, DEFAULT_CLASH_LOW_SPEED_LIMIT, 1, 1024 * 1024);
  const lowSpeedTime = positiveInt(options.lowSpeedTime, DEFAULT_CLASH_LOW_SPEED_TIME, 1, 300);

  const lines = [
    "#!/usr/bin/env bash",
    "set -u",
    "STATUS_FILE=" + shellSingleQuote(options.statusFile),
    "TARGET_DIR=" + shellSingleQuote(options.targetDirectory),
    "BRANCH=" + shellSingleQuote(branch),
    "MODE=" + shellSingleQuote(options.mode),
    "PREFER_CUSTOM_GIT=" + (options.preferCustomGitFirst ? "1" : "0"),
    "ARCHIVE_TIMEOUT_SEC=" + archiveTimeoutSeconds,
    "CLONE_TIMEOUT_SEC=" + cloneTimeoutSeconds,
    "LOW_SPEED_LIMIT=" + lowSpeedLimit,
    "LOW_SPEED_TIME=" + lowSpeedTime,
    "ARCHIVE_URLS=(",
    ...archiveUrls.map((url) => "  " + shellSingleQuote(url)),
    ")",
    "REPO_URLS=(",
    ...repoUrls.map((url) => "  " + shellSingleQuote(url)),
    ")",
    "PROXY_POOL_LINES=(",
    ...DEFAULT_CLASH_GH_PROXY_POOL.map((entry) => "  " + shellSingleQuote(entry)),
    ")",
    "RC=1",
    'ARCHIVE_TMP="$(dirname "$STATUS_FILE")/clash-for-linux.tar.gz"',
    'trap \'RC=130; rm -f "$ARCHIVE_TMP" 2>/dev/null || true; exit 130\' INT TERM',
    'trap \'rm -f "$ARCHIVE_TMP" 2>/dev/null || true; printf "%s\\n" "$RC" > "$STATUS_FILE" 2>/dev/null || true\' EXIT',
    "",
    "clean_partial_target() {",
    '  if [ "$CREATED_FRESH" -eq 1 ]; then',
    '    rm -rf "$TARGET_DIR"',
    "  else",
    '    find "$TARGET_DIR" -mindepth 1 -maxdepth 1 -exec rm -rf {} + 2>/dev/null || true',
    "  fi",
    "}",
    "",
    "try_git_url() {",
    '  local url="$1" label="$2"',
    "  command -v git >/dev/null 2>&1 || return 1",
    '  echo ">>> $label git clone --branch $BRANCH --depth 1 $url $TARGET_DIR"',
    "  local rc=0",
    "  if command -v timeout >/dev/null 2>&1; then",
    '    GIT_TERMINAL_PROMPT=0 timeout "$CLONE_TIMEOUT_SEC" git -c core.autocrlf=input -c "http.lowSpeedLimit=$LOW_SPEED_LIMIT" -c "http.lowSpeedTime=$LOW_SPEED_TIME" clone --branch "$BRANCH" --depth 1 "$url" "$TARGET_DIR" || rc=$?',
    "  else",
    '    GIT_TERMINAL_PROMPT=0 git -c core.autocrlf=input -c "http.lowSpeedLimit=$LOW_SPEED_LIMIT" -c "http.lowSpeedTime=$LOW_SPEED_TIME" clone --branch "$BRANCH" --depth 1 "$url" "$TARGET_DIR" || rc=$?',
    "  fi",
    '  if [ "$rc" -eq 0 ] && [ -f "$TARGET_DIR/install.sh" ]; then',
    "    return 0",
    "  fi",
    "  clean_partial_target",
    '  if [ "$rc" -eq 130 ]; then RC=130; exit 130; fi',
    '  if [ "$rc" -eq 124 ]; then',
    '    echo "克隆超时（>${CLONE_TIMEOUT_SEC}s），切换下一个地址..."',
    "  else",
    '    echo "克隆失败（退出码: $rc），切换下一个地址..."',
    "  fi",
    "  return 1",
    "}",
    "",
    "try_archive_pool() {",
    '  [ "${#ARCHIVE_URLS[@]}" -gt 0 ] || return 1',
    "  command -v curl >/dev/null 2>&1 && command -v tar >/dev/null 2>&1 || return 1",
    "  local curl_ipv4=()",
    "  if [ -r /proc/net/route ] && awk 'NR>1 && $2==\"00000000\"{found=1} END{exit !found}' /proc/net/route 2>/dev/null; then",
    '    curl_ipv4=(-4)',
    "  fi",
    '  local total=${#ARCHIVE_URLS[@]} idx=0 url rc',
    '  for url in "${ARCHIVE_URLS[@]}"; do',
    "    idx=$((idx + 1))",
    '    rm -f "$ARCHIVE_TMP"',
    '    echo ">>> [源码包 $idx/$total] 下载并解压 $url"',
    "    rc=0",
    '    curl "${curl_ipv4[@]}" -fL --connect-timeout 8 --speed-limit "$LOW_SPEED_LIMIT" --speed-time "$LOW_SPEED_TIME" --max-time "$ARCHIVE_TIMEOUT_SEC" -o "$ARCHIVE_TMP" "$url" || rc=$?',
    '    if [ "$rc" -eq 130 ]; then clean_partial_target; RC=130; exit 130; fi',
    '    if [ "$rc" -eq 0 ] && [ -s "$ARCHIVE_TMP" ] && tar -tzf "$ARCHIVE_TMP" 2>/dev/null | grep -Eq \'^[^/]+/install\\.sh$\'; then',
    '      mkdir -p "$TARGET_DIR" && tar -xzf "$ARCHIVE_TMP" -C "$TARGET_DIR" --strip-components=1',
    '      if [ -f "$TARGET_DIR/install.sh" ]; then',
    '        rm -f "$ARCHIVE_TMP"',
    "        return 0",
    "      fi",
    "    fi",
    '    rm -f "$ARCHIVE_TMP"',
    "    clean_partial_target",
    '    echo "源码包下载失败（退出码: $rc），切换下一个地址..."',
    "  done",
    "  return 1",
    "}",
    "",
    'echo "=== Agent Center: 一键安装 Clash for Linux ==="',
    'echo "目标目录: $TARGET_DIR"',
    "",
    'if [ "$MODE" = "fresh" ]; then',
    '  if ! command -v git >/dev/null 2>&1 && ! { command -v curl >/dev/null 2>&1 && command -v tar >/dev/null 2>&1; }; then',
    '    echo "错误: 未找到 curl/tar 或 git，请先安装后重试。"',
    "    exit 1",
    "  fi",
    '  if [ -e "$TARGET_DIR" ] && [ -n "$(ls -A "$TARGET_DIR" 2>/dev/null)" ]; then',
    '    echo "错误: 目标目录已存在且非空: $TARGET_DIR"',
    "    exit 1",
    "  fi",
    '  mkdir -p "$(dirname "$TARGET_DIR")" || exit 1',
    "  CREATED_FRESH=0",
    '  [ -e "$TARGET_DIR" ] || CREATED_FRESH=1',
    "  ACQUIRED=0",
    '  GIT_START_INDEX=0',
    '  if [ "$PREFER_CUSTOM_GIT" -eq 1 ] && [ "${#REPO_URLS[@]}" -gt 0 ]; then',
    '    if try_git_url "${REPO_URLS[0]}" "[自定义地址]"; then',
    "      ACQUIRED=1",
    "    fi",
    "    GIT_START_INDEX=1",
    "  fi",
    '  if [ "$ACQUIRED" -ne 1 ] && try_archive_pool; then',
    "    ACQUIRED=1",
    "  fi",
    '  if [ "$ACQUIRED" -ne 1 ] && [ "${#REPO_URLS[@]}" -gt "$GIT_START_INDEX" ]; then',
    '    TOTAL_URLS=${#REPO_URLS[@]}',
    '    for ((i = GIT_START_INDEX; i < TOTAL_URLS; i++)); do',
    '      if try_git_url "${REPO_URLS[$i]}" "[Git $((i + 1))/$TOTAL_URLS]"; then',
    "        ACQUIRED=1",
    "        break",
    "      fi",
    "    done",
    "  fi",
    '  if [ "$ACQUIRED" -ne 1 ]; then',
    '    echo "错误: 所有镜像源码包与 Git 仓库地址均获取失败，请检查网络或配置 agentStatus.clash.installRepoUrl。"',
    "    exit 1",
    "  fi",
    "else",
    '  echo "检测到已有 clash-for-linux 目录，跳过下载，保留现有配置与订阅。"',
    "fi",
    "",
    'cd "$TARGET_DIR" || exit 1',
    'if [ ! -f install.sh ]; then',
    '  echo "错误: 未在目标目录找到 install.sh。"',
    "  exit 1",
    "fi",
    'if [ -z "${CLASH_GH_PROXY_POOL:-}" ]; then',
    '  export CLASH_GH_PROXY_POOL="$(printf \'%s\\n\' "${PROXY_POOL_LINES[@]}")"',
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

function positiveInt(value: number | undefined, fallback: number, min: number, max: number): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(min, Math.min(max, Math.round(value))) : fallback;
}
