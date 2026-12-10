import { parseTOML, type AST } from "toml-eslint-parser";
import { buildProviderConfig, getApiProvider, parseCodexConfig, validateProviderId, type CodexConfig } from "./codexProviderConfig";

export type ProviderEdit = { type: "key"; apiKey: string } | { type: "delete" };
export const API_KEY_REQUIRED = "请输入非空 API Key，密钥中不能包含换行或控制字符。";

export function validateApiKey(value: string): string | undefined {
  return !value.trim() || /[\x00-\x1f\x7f]/.test(value) ? API_KEY_REQUIRED : undefined;
}

type KeyPath = readonly (string | number)[];
interface Table {
  path: KeyPath;
  entries: AST.TOMLKeyValue[];
  headerEnd?: number;
  inline?: AST.TOMLInlineTable;
  table?: AST.TOMLTable;
}
interface Edit { start: number; end: number; value: string }

const beginsWith = (value: KeyPath, prefix: KeyPath) => prefix.length <= value.length && prefix.every((key, i) => key === value[i]);
const keysOf = (key: AST.TOMLKey) => key.keys.map(part => part.type === "TOMLBare" ? part.name : part.value);

function tablesIn(text: string): Table[] {
  let ast: AST.TOMLProgram;
  try { ast = parseTOML(text); }
  catch { throw new Error("无法定位 Codex config.toml 中的服务商配置，请检查 TOML 格式。"); }
  const tables: Table[] = [];
  function visit(table: Table): void {
    tables.push(table);
    for (const entry of table.entries) {
      if (entry.value.type === "TOMLInlineTable") {
        visit({ path: [...table.path, ...keysOf(entry.key)], entries: entry.value.body, inline: entry.value });
      }
    }
  }
  const entries = ast.body[0].body;
  visit({ path: [], entries: entries.filter((node): node is AST.TOMLKeyValue => node.type === "TOMLKeyValue") });
  for (const node of entries) {
    if (node.type === "TOMLTable") visit({ path: node.resolvedKey, entries: node.body, headerEnd: node.key.range[1], table: node });
  }
  return tables;
}

function afterLine(text: string, index: number): number {
  const end = text.indexOf("\n", index);
  return end < 0 ? text.length : end + 1;
}

function removePath(text: string, target: KeyPath): string {
  const edits: Edit[] = [];
  const removeLines = (range: [number, number]) => edits.push({
    start: text.lastIndexOf("\n", range[0] - 1) + 1, end: afterLine(text, range[1]), value: "",
  });
  for (const scope of tablesIn(text)) {
    if (beginsWith(scope.path, target)) {
      if (scope.table) removeLines(scope.table.range);
      continue;
    }
    if (!beginsWith(target, scope.path)) continue;
    const matched = scope.entries.filter(entry => beginsWith([...scope.path, ...keysOf(entry.key)], target));
    if (!matched.length) continue;
    if (scope.inline) {
      const entries = scope.entries.filter(entry => !matched.includes(entry));
      edits.push({ start: scope.inline.range[0] + 1, end: scope.inline.range[1] - 1,
        value: entries.length ? " " + entries.map(entry => text.slice(...entry.range)).join(", ") + " " : "" });
    } else for (const entry of matched) removeLines(entry.range);
  }
  for (const { start, end, value } of edits.sort((a, b) => b.start - a.start)) text = text.slice(0, start) + value + text.slice(end);
  return text;
}

function setString(text: string, target: string[], value: string): string {
  const literal = JSON.stringify(value);
  let parent: Table | undefined;
  for (const scope of tablesIn(text)) {
    if (scope.path.length >= target.length || !beginsWith(target, scope.path)) continue;
    for (const entry of scope.entries) {
      const key = [...scope.path, ...keysOf(entry.key)];
      if (key.length === target.length && beginsWith(key, target)) {
        const [start, end] = entry.value.range;
        return text.slice(0, start) + literal + text.slice(end);
      }
    }
    if (!parent || scope.path.length > parent.path.length) parent = scope;
  }
  const key = target.slice(parent?.path.length ?? 0).map(part => /^[\w-]+$/.test(part) ? part : JSON.stringify(part)).join(".");
  if (parent?.inline) {
    const start = parent.inline.range[0] + 1;
    return text.slice(0, start) + ` ${key} = ${literal}${parent.entries.length ? "," : " "}` + text.slice(start);
  }
  const newline = text.includes("\r\n") ? "\r\n" : "\n";
  const start = parent?.headerEnd === undefined ? 0 : afterLine(text, parent.headerEnd);
  const prefix = start && text[start - 1] !== "\n" ? newline : "";
  return text.slice(0, start) + `${prefix}${key} = ${literal}${newline}` + text.slice(start);
}

function authHeaders(value: unknown): string[] {
  if (!value || typeof value !== "object") return [];
  return Object.keys(value).filter(key => /^(?:authorization|(?:x-)?api-key)$/i.test(key));
}

export function buildProviderEdit(text: string, id: string, edit: ProviderEdit): { next: string; provider: string; switchToOfficial: boolean } {
  const invalid = validateProviderId(id);
  if (invalid) throw new Error(invalid);
  const config = parseCodexConfig(text);
  const api = getApiProvider(config, id);
  if (!api) throw new Error("该自定义服务商已不存在。请重新打开服务商列表。");
  const current = typeof config.model_provider === "string" ? config.model_provider : "openai";
  const providerPath = ["model_providers", id];

  if (edit.type === "delete") {
    const profiles = config.profiles as Record<string, CodexConfig> | undefined;
    if (profiles && Object.values(profiles).some(profile => profile?.model_provider === id)) {
      throw new Error("该服务商仍被 Codex profile 引用。请先修改 profile 的服务商，再删除此配置。");
    }
    const switchToOfficial = current === id;
    let next = removePath(text, providerPath);
    if (switchToOfficial) next = buildProviderConfig(next, "openai");
    if (getApiProvider(parseCodexConfig(next), id)) throw new Error("删除服务商配置校验失败，未写入文件。");
    return { next, provider: switchToOfficial ? "openai" : current, switchToOfficial };
  }

  const invalidKey = validateApiKey(edit.apiKey);
  if (invalidKey) throw new Error(invalidKey);
  if (api.requires_openai_auth === true || api.auth || api.gateway_oauth) {
    throw new Error("该服务商由 OAuth 或外部认证命令提供凭据，请在对应的登录或凭据来源中更新。");
  }
  const headers = authHeaders(api.http_headers);
  if (authHeaders(api.env_http_headers).length || headers.length > 1 ||
      (headers.length && (api.env_key || api.experimental_bearer_token))) {
    throw new Error("该服务商的 Key 来自环境请求头或配置了多个认证字段，请在原认证配置中更新。");
  }
  const key = edit.apiKey.trim();
  let next = text;
  if (headers.length) {
    const header = headers[0];
    let value = key;
    if (header.toLowerCase() === "authorization") {
      const previous = (api.http_headers as CodexConfig)[header];
      if (typeof previous !== "string" || !/^Bearer\s/i.test(previous)) {
        throw new Error("该服务商的 Authorization 请求头使用其他认证方式，请在原认证配置中更新。");
      }
      value = `Bearer ${key}`;
    }
    next = setString(next, [...providerPath, "http_headers", header], value);
  } else {
    if (api.env_key !== undefined) next = removePath(next, [...providerPath, "env_key"]);
    if (api.env_key_instructions !== undefined) next = removePath(next, [...providerPath, "env_key_instructions"]);
    next = setString(next, [...providerPath, "experimental_bearer_token"], key);
  }
  parseCodexConfig(next);
  return { next, provider: current, switchToOfficial: false };
}
