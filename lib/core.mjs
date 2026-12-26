// SubnetScope core: zero dependencies, no keys, no wallet, read-only.
// Works on a subnet snapshot the user exports or pastes, so it never
// needs an API key. Sample data is labelled sample wherever it ships.

export function parseSnapshot(input) {
  const data = typeof input === "string" ? JSON.parse(input) : input;
  const rows = Array.isArray(data) ? data : data?.subnets;
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error("snapshot must be an array or { subnets: [...] } with at least one subnet");
  }
  const seen = new Set();
  return rows.map((r, i) => {
    if (!r || typeof r !== "object") throw new Error(`subnet row ${i}: must be an object`);
    const netuid = Number(r.netuid ?? r.id ?? i);
    const emission = Number(r.emission_tao_per_day ?? r.emission ?? 0);
    const stake = Number(r.total_stake_tao ?? r.stake ?? 0);
    const miners = Number(r.miners ?? r.active_miners ?? 0);
    const validators = Number(r.validators ?? r.active_validators ?? 0);
    const regCost = Number(r.registration_cost_tao ?? r.reg_cost ?? 0);
    const tempo = Number(r.tempo ?? 0);
    for (const [k, v] of Object.entries({ netuid, emission, stake, miners, validators, regCost, tempo })) {
      if (!Number.isFinite(v) || v < 0) throw new Error(`subnet row ${i}: ${k} must be a non-negative number`);
    }
    if (seen.has(netuid)) throw new Error(`subnet row ${i}: duplicate netuid ${netuid}`);
    seen.add(netuid);
    return {
      netuid,
      name: String(r.name ?? `subnet-${netuid}`),
      emissionTaoPerDay: emission,
      totalStakeTao: stake,
      miners,
      validators,
      registrationCostTao: regCost,
      tempo,
    };
  });
}

// Health 0-100 from things a builder can act on: emission share,
// participation depth, validator coverage and entry cost pressure.
export function healthScore(subnet, all) {
  const totalEmission = all.reduce((s, x) => s + x.emissionTaoPerDay, 0) || 1;
  const emissionShare = subnet.emissionTaoPerDay / totalEmission;
  const emissionPts = Math.min(40, emissionShare * 400); // 10% share = full marks
  const participationPts = Math.min(25, (subnet.miners / 256) * 25);
  const validatorPts = Math.min(20, (subnet.validators / 64) * 20);
  const costPts = subnet.registrationCostTao <= 0 ? 15
    : Math.max(0, 15 - Math.log10(1 + subnet.registrationCostTao) * 10);
  const score = Math.round((emissionPts + participationPts + validatorPts + costPts) * 10) / 10;
  return { score, emissionShare, parts: { emissionPts, participationPts, validatorPts, costPts } };
}

export function rankSubnets(subnets) {
  return subnets
    .map((s) => ({ ...s, ...healthScore(s, subnets) }))
    .sort((a, b) => b.score - a.score || a.netuid - b.netuid);
}

export function alertsFor(ranked, { minValidators = 8, maxRegCostTao = 10, minMiners = 16 } = {}) {
  const alerts = [];
  for (const s of ranked) {
    if (s.validators < minValidators) alerts.push({ netuid: s.netuid, level: "warn", message: `${s.name} has only ${s.validators} validators` });
    if (s.miners < minMiners) alerts.push({ netuid: s.netuid, level: "warn", message: `${s.name} has only ${s.miners} miners` });
    if (s.registrationCostTao > maxRegCostTao) alerts.push({ netuid: s.netuid, level: "info", message: `${s.name} registration costs ${s.registrationCostTao} TAO` });
    if (s.emissionTaoPerDay === 0) alerts.push({ netuid: s.netuid, level: "warn", message: `${s.name} earns no emission in this snapshot` });
  }
  return alerts;
}

// Incentive simulator: emission split between miners (by validator-set
// weights) and validators (by stake), the shape Bittensor uses, simplified
// and stated as a model, not a chain query.
export function simulateIncentive({ emissionTaoPerDay, minerShare = 0.41, miners, validators }) {
  if (!Number.isFinite(emissionTaoPerDay) || emissionTaoPerDay < 0) throw new Error("emission must be a non-negative number");
  if (!Number.isFinite(minerShare) || minerShare < 0 || minerShare > 1) throw new Error("minerShare must be between 0 and 1");
  if (!Array.isArray(miners) || !Array.isArray(validators)) throw new Error("miners and validators must be lists");
  const norm = (rows, key) => {
    const total = rows.reduce((s, r) => s + Math.max(0, Number(r[key]) || 0), 0);
    return rows.map((r) => ({ name: String(r.name), share: total ? Math.max(0, Number(r[key]) || 0) / total : 0 }));
  };
  const minerPool = emissionTaoPerDay * minerShare;
  const validatorPool = emissionTaoPerDay - minerPool;
  return {
    minerPool,
    validatorPool,
    miners: norm(miners, "weight").map((m) => ({ ...m, taoPerDay: m.share * minerPool })),
    validators: norm(validators, "stake").map((v) => ({ ...v, taoPerDay: v.share * validatorPool })),
  };
}

// Registration burn decays toward a floor between registrations; this
// estimates cost after N tempos of decay, for planning only.
export function estimateRegistrationCost({ currentCostTao, floorTao = 0.001, decayPerTempo = 0.99, tempos = 0 }) {
  if (!Number.isFinite(currentCostTao) || currentCostTao < 0 || !Number.isFinite(floorTao) || floorTao < 0) throw new Error("costs must be non-negative numbers");
  if (!Number.isFinite(decayPerTempo) || decayPerTempo <= 0 || decayPerTempo > 1) throw new Error("decayPerTempo must be in (0, 1]");
  if (!Number.isFinite(tempos) || tempos < 0) throw new Error("tempos must be a non-negative number");
  return floorTao + (currentCostTao - floorTao) * Math.pow(decayPerTempo, tempos);
}

export function markdownReport(ranked, alerts, { title = "SubnetScope report", source = "snapshot" } = {}) {
  const lines = [`# ${title}`, "", `Source: ${source}. Read-only analysis, no wallet, no keys.`, "",
    "| NetUID | Name | Health | Emission TAO/day | Stake TAO | Miners | Validators | Reg cost TAO |",
    "|---|---|---|---|---|---|---|---|"];
  for (const s of ranked) {
    lines.push(`| ${s.netuid} | ${String(s.name).replaceAll("|", "\\|")} | ${s.score} | ${s.emissionTaoPerDay} | ${s.totalStakeTao} | ${s.miners} | ${s.validators} | ${s.registrationCostTao} |`);
  }
  lines.push("", "## Alerts", "");
  if (!alerts.length) lines.push("- none");
  for (const a of alerts) lines.push(`- [${a.level}] netuid ${a.netuid}: ${a.message}`);
  return lines.join("\n") + "\n";
}

export function formatTao(n) {
  if (!Number.isFinite(n)) return "-";
  return n >= 1000 ? n.toLocaleString("en-US", { maximumFractionDigits: 0 })
    : n.toLocaleString("en-US", { maximumFractionDigits: 4 });
}
