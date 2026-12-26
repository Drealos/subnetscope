import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseSnapshot, healthScore, rankSubnets, alertsFor, simulateIncentive, estimateRegistrationCost, markdownReport } from "../lib/core.mjs";
import { rpcCall } from "../lib/rpc.mjs";

const sample = parseSnapshot(readFileSync(new URL("../data/sample-subnets.json", import.meta.url), "utf8"));

test("parses sample snapshot and rejects bad rows", () => {
  assert.equal(sample.length, 5);
  assert.equal(sample[0].name, "sample-text-prompting");
  assert.throws(() => parseSnapshot([]), /at least one/);
  assert.throws(() => parseSnapshot([{ netuid: 1, emission: -1 }]), /non-negative/);
});

test("health score rewards emission, participation and validators", () => {
  const ranked = rankSubnets(sample);
  assert.equal(ranked[0].netuid, 1);
  assert.ok(ranked.find((r) => r.netuid === 99).score < ranked[0].score / 2);
  for (const r of ranked) assert.ok(r.score >= 0 && r.score <= 100);
  const h = healthScore(sample[0], sample);
  assert.ok(h.emissionShare > 0.4);
});

test("alerts flag thin validator sets and zero emission", () => {
  const alerts = alertsFor(rankSubnets(sample));
  assert.ok(alerts.some((a) => a.netuid === 99 && /validators/.test(a.message)));
  assert.ok(alerts.some((a) => a.netuid === 99 && /no emission/.test(a.message)));
  assert.ok(alerts.some((a) => a.netuid === 64 && /registration costs/.test(a.message)));
});

test("incentive simulator splits pools by weight and stake exactly", () => {
  const sim = simulateIncentive({
    emissionTaoPerDay: 100, minerShare: 0.41,
    miners: [{ name: "a", weight: 3 }, { name: "b", weight: 1 }],
    validators: [{ name: "v1", stake: 900 }, { name: "v2", stake: 100 }],
  });
  assert.equal(sim.minerPool, 41);
  assert.equal(sim.validatorPool, 59);
  assert.equal(sim.miners[0].taoPerDay, 30.75);
  assert.equal(sim.validators[0].taoPerDay, 53.1);
  const total = [...sim.miners, ...sim.validators].reduce((s, r) => s + r.taoPerDay, 0);
  assert.ok(Math.abs(total - 100) < 1e-9);
  assert.throws(() => simulateIncentive({ emissionTaoPerDay: 1, minerShare: 2, miners: [], validators: [] }), /between 0 and 1/);
});

test("registration cost estimate decays toward floor", () => {
  assert.equal(estimateRegistrationCost({ currentCostTao: 10, tempos: 0, floorTao: 0 }), 10);
  const later = estimateRegistrationCost({ currentCostTao: 10, tempos: 100, floorTao: 0.001, decayPerTempo: 0.99 });
  assert.ok(later < 4 && later > 0.001);
});

test("markdown report lists every subnet and alerts", () => {
  const ranked = rankSubnets(sample);
  const md = markdownReport(ranked, alertsFor(ranked), { source: "sample data" });
  assert.match(md, /sample-text-prompting/);
  assert.match(md, /Source: sample data/);
  assert.match(md, /## Alerts/);
});

test("rpc client resolves result and surfaces errors without a network", async () => {
  class FakeWS {
    constructor() { queueMicrotask(() => this.onopen()); }
    send(raw) {
      const req = JSON.parse(raw);
      queueMicrotask(() => this.onmessage({ data: JSON.stringify({ id: req.id, result: { number: "0x10" } }) }));
    }
    close() {}
  }
  const result = await rpcCall("wss://example.invalid", "chain_getHeader", [], { WebSocketImpl: FakeWS });
  assert.equal(result.number, "0x10");
  class ErrWS {
    constructor() { queueMicrotask(() => this.onerror()); }
    send() {} close() {}
  }
  await assert.rejects(rpcCall("wss://example.invalid", "x", [], { WebSocketImpl: ErrWS }), /could not reach/);
});

test("rejects duplicate netuids, bad rows and non-finite inputs", () => {
  assert.throws(() => parseSnapshot([{ netuid: 1 }, { netuid: 1 }]), /duplicate netuid/);
  assert.throws(() => parseSnapshot([null]), /must be an object/);
  assert.throws(() => simulateIncentive({ emissionTaoPerDay: NaN, miners: [], validators: [] }), /non-negative/);
  assert.throws(() => simulateIncentive({ emissionTaoPerDay: 1, minerShare: NaN, miners: [], validators: [] }), /between 0 and 1/);
  assert.throws(() => estimateRegistrationCost({ currentCostTao: 10, tempos: NaN }), /tempos/);
  assert.throws(() => estimateRegistrationCost({ currentCostTao: 10, tempos: -1 }), /tempos/);
});

test("markdown report escapes pipes in subnet names", () => {
  const ranked = rankSubnets(parseSnapshot([{ netuid: 7, name: "a|b", emission: 1, miners: 20, validators: 9 }]));
  assert.ok(markdownReport(ranked, []).includes("a\\|b"));
});
