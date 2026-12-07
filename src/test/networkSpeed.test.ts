import assert from "node:assert/strict";
import test from "node:test";
import { defaultRouteInterface, formatNetworkRate, networkRatesBetween, parseDeviceCounters } from "../networkSpeed";

const deviceStats = `
Inter-| Receive | Transmit
 face |bytes packets errs drop fifo frame compressed multicast|bytes packets errs drop fifo colls carrier compressed
   lo: 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0
 eth0: 9007199254740993 22 0 0 0 0 0 0 1234 56 0 0 0 0 0 0
 ens5: 2345 12 0 0 0 0 0 0 9876 4 0 0 0 0 0 0
broken: 100 200
`;

test("Linux device stats distinguish RX and TX byte counters without losing precision", () => {
  const counters = parseDeviceCounters(deviceStats);
  assert.deepEqual(counters.get("eth0"), { received: 9007199254740993n, transmitted: 1234n });
  assert.deepEqual(counters.get("ens5"), { received: 2345n, transmitted: 9876n });
  assert.equal(counters.has("broken"), false);
});

test("choose the lowest-metric usable IPv4 default route on a visible interface", () => {
  const routes = `Iface Destination Gateway Flags RefCnt Use Metric Mask MTU Window IRTT
lo     00000000 0100007F 0003 0 0 1   00000000 0 0 0
gone   00000000 01010101 0003 0 0 2   00000000 0 0 0
eth0   00000000 01010101 0201 0 0 3   00000000 0 0 0
eth0   00000000 01010101 0000 0 0 4   00000000 0 0 0
eth0   00000000 01010101 0003 0 0 20  000000FF 0 0 0
eth0   00000000 01010101 0003 0 0 100 00000000 0 0 0
ens5   00000000 01010101 0003 0 0 30  00000000 0 0 0`;
  assert.equal(defaultRouteInterface(routes, parseDeviceCounters(deviceStats)), "ens5");
});

test("recognize a usable IPv6 default route and read its hexadecimal metric", () => {
  const any = "0".repeat(32);
  const route = (metric: string, flags: string, device: string) =>
    `${any} 00 ${any} 00 ${any} ${metric} 00000000 00000000 ${flags} ${device}`;
  const counters = parseDeviceCounters(deviceStats);
  const reject = route("00000000", "00000201", "lo");
  assert.equal(defaultRouteInterface(reject, counters, true), undefined);
  assert.equal(defaultRouteInterface([
    reject, route("00000100", "00000001", "eth0"), route("000000ff", "00000001", "ens5"),
  ].join("\n"), counters, true), "ens5");
});

test("convert counter deltas to separate rates over the elapsed time", () => {
  const before = { device: "eth0", received: 9007199254740993n, transmitted: 20n, timeMs: 1000 };
  const next = { ...before, received: before.received + 4096n, transmitted: 276n, timeMs: 3000 };
  assert.deepEqual(networkRatesBetween(before, next), { downloadBytesPerSecond: 2048, uploadBytesPerSecond: 128 });
  assert.deepEqual(networkRatesBetween(before, { ...before, timeMs: 3100 }), { downloadBytesPerSecond: 0, uploadBytesPerSecond: 0 });
  assert.equal(networkRatesBetween(before, { ...next, device: "ens5" }), undefined);
  assert.equal(networkRatesBetween(before, { ...next, received: 5n }), undefined);
  assert.equal(networkRatesBetween(before, { ...next, transmitted: 5n }), undefined);
  assert.equal(networkRatesBetween(before, { ...next, timeMs: 1000 }), undefined);
});

test("display byte rates with binary units and preserve a measured zero", () => {
  assert.equal(formatNetworkRate(0), "0 B/s");
  assert.equal(formatNetworkRate(512), "512 B/s");
  assert.equal(formatNetworkRate(1536), "1.5 KiB/s");
  assert.equal(formatNetworkRate(2 * 1024 ** 2), "2.0 MiB/s");
});
