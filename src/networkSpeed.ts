import { readFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";

interface NetworkCounters {
  received: bigint;
  transmitted: bigint;
}

export interface NetworkSample extends NetworkCounters {
  device: string;
  timeMs: number;
}

export interface NetworkRates {
  downloadBytesPerSecond: number;
  uploadBytesPerSecond: number;
}

export async function readNetworkSample(device: string): Promise<NetworkSample | undefined> {
  const devices = await readFile("/proc/net/dev", "utf8");
  const timeMs = performance.now();
  if (device) return networkSampleFromProc(devices, timeMs, device);
  const [routes4, routes6] = await Promise.all([
    readFile("/proc/net/route", "utf8").catch(() => ""),
    readFile("/proc/net/ipv6_route", "utf8").catch(() => ""),
  ]);
  return networkSampleFromProc(devices, timeMs, device, routes4, routes6);
}

export function networkSampleFromProc(
  devices: string, timeMs: number, device: string, routes4 = "", routes6 = "",
): NetworkSample | undefined {
  if (!Number.isFinite(timeMs) || timeMs < 0) return undefined;
  const counters = parseDeviceCounters(devices);
  const nonLoopback = [...counters.keys()].filter(name => name !== "lo");
  const selected = device || (defaultRouteInterface(routes4, counters) ?? defaultRouteInterface(routes6, counters, true)
    ?? (nonLoopback.length === 1 ? nonLoopback[0] : ""));
  const values = counters.get(selected);
  return values && { device: selected, timeMs, ...values };
}

export function parseDeviceCounters(contents: string): Map<string, NetworkCounters> {
  const counters = new Map<string, NetworkCounters>();
  for (const line of contents.split("\n")) {
    const separator = line.lastIndexOf(":");
    if (separator < 0) continue;
    const device = line.slice(0, separator).trim();
    const fields = line.slice(separator + 1).trim().split(/\s+/);
    if (device && fields.length >= 16 && /^\d+$/.test(fields[0]) && /^\d+$/.test(fields[8])) {
      counters.set(device, { received: BigInt(fields[0]), transmitted: BigInt(fields[8]) });
    }
  }
  return counters;
}

export function defaultRouteInterface(
  contents: string, counters: ReadonlyMap<string, NetworkCounters>, ipv6 = false,
): string | undefined {
  let best: { device: string; metric: number } | undefined;
  for (const line of contents.split("\n")) {
    const fields = line.trim().split(/\s+/);
    const isDefault = ipv6
      ? fields[0] === "0".repeat(32) && fields[1] === "00" && fields[3] === "00"
      : fields[1] === "00000000" && fields[7] === "00000000";
    if (!isDefault) continue;
    const device = fields[ipv6 ? 9 : 0];
    const flags = Number.parseInt(fields[ipv6 ? 8 : 3], 16);
    const metric = Number.parseInt(fields[ipv6 ? 5 : 6], ipv6 ? 16 : 10);
    // RTF_UP is required. RTF_REJECT marks routes that cannot carry traffic.
    if (device === "lo" || !counters.has(device) || !(flags & 1) || flags & 0x200 || !Number.isFinite(metric)) continue;
    if (!best || metric < best.metric) best = { device, metric };
  }
  return best?.device;
}

export function networkRatesBetween(before: NetworkSample, after: NetworkSample): NetworkRates | undefined {
  const seconds = (after.timeMs - before.timeMs) / 1000;
  if (!(seconds > 0) || before.device !== after.device ||
      after.received < before.received || after.transmitted < before.transmitted) return undefined;
  return {
    downloadBytesPerSecond: Number(after.received - before.received) / seconds,
    uploadBytesPerSecond: Number(after.transmitted - before.transmitted) / seconds,
  };
}

export function formatNetworkRate(bytesPerSecond: number): string {
  const units = ["B/s", "KiB/s", "MiB/s", "GiB/s", "TiB/s"];
  let unit = 0;
  while (bytesPerSecond >= 1024 && unit < units.length - 1) {
    bytesPerSecond /= 1024;
    unit++;
  }
  return `${unit === 0 ? Math.round(bytesPerSecond) : bytesPerSecond.toFixed(1)} ${units[unit]}`;
}
