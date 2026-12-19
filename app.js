import { parseSnapshot, rankSubnets, alertsFor, simulateIncentive, estimateRegistrationCost, markdownReport, formatTao } from "./lib/core.mjs";
import { chainStatus } from "./lib/rpc.mjs";

const $ = (id) => document.getElementById(id);
let ranked = [], alerts = [], source = "sample data";

function render() {
  const rows = ranked.map((s) => `<tr><td>${s.netuid}</td><td>${s.name}</td><td><strong>${s.score}</strong></td>` +
    `<td>${formatTao(s.emissionTaoPerDay)}</td><td>${formatTao(s.totalStakeTao)}</td><td>${s.miners}</td>` +
    `<td>${s.validators}</td><td>${formatTao(s.registrationCostTao)}</td></tr>`).join("");
  $("tableWrap").innerHTML = `<table><thead><tr><th>NetUID</th><th>Name</th><th>Health</th><th>Emission TAO/day</th>` +
    `<th>Stake TAO</th><th>Miners</th><th>Validators</th><th>Reg cost TAO</th></tr></thead><tbody>${rows}</tbody></table>`;
  $("alerts").innerHTML = alerts.length
    ? "<h3>Alerts</h3><ul>" + alerts.map((a) => `<li>[${a.level}] netuid ${a.netuid}: ${a.message}</li>`).join("") + "</ul>"
    : "<p>No alerts at current thresholds.</p>";
  $("exportReport").disabled = false;
}

function load(raw, label) {
  try {
    ranked = rankSubnets(parseSnapshot(raw));
    alerts = alertsFor(ranked);
    source = label;
    render();
    $("status").textContent = `Loaded ${ranked.length} subnets from ${label}.`;
  } catch (e) {
    $("status").textContent = `Could not load snapshot: ${e.message}`;
  }
}

$("loadSample").onclick = async () => load(await (await fetch("data/sample-subnets.json")).text(), "SAMPLE data, not live chain values");
$("file").onchange = async (e) => { const f = e.target.files[0]; if (f) load(await f.text(), f.name); };
$("checkChain").onclick = async () => {
  $("status").textContent = "Checking Finney RPC, read-only...";
  try {
    const s = await chainStatus();
    $("status").textContent = `Live chain head: block ${s.blockNumber}, peers ${s.peers}, syncing ${s.isSyncing} via ${s.endpoint}`;
  } catch (e) {
    $("status").textContent = `Chain check failed honestly: ${e.message}. Snapshot tools still work offline.`;
  }
};
$("exportReport").onclick = () => {
  const blob = new Blob([markdownReport(ranked, alerts, { source })], { type: "text/markdown" });
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "subnetscope-report.md" });
  a.click(); URL.revokeObjectURL(a.href);
};
const list = (id) => $(id).value.split(",").map((x) => Number(x.trim()) || 0);
$("simulate").onclick = () => {
  try {
    const sim = simulateIncentive({
      emissionTaoPerDay: Number($("emission").value),
      minerShare: Number($("minerShare").value) / 100,
      miners: list("weights").map((weight, i) => ({ name: `miner-${i + 1}`, weight })),
      validators: list("stakes").map((stake, i) => ({ name: `validator-${i + 1}`, stake })),
    });
    $("simOut").textContent =
      `Miner pool ${formatTao(sim.minerPool)} TAO/day, validator pool ${formatTao(sim.validatorPool)} TAO/day\n` +
      sim.miners.map((m) => `${m.name}: ${formatTao(m.taoPerDay)} TAO/day`).join("\n") + "\n" +
      sim.validators.map((v) => `${v.name}: ${formatTao(v.taoPerDay)} TAO/day`).join("\n");
  } catch (e) { $("simOut").textContent = e.message; }
};
$("estimate").onclick = () => {
  const est = estimateRegistrationCost({ currentCostTao: Number($("regCost").value), tempos: Number($("tempos").value) });
  $("regOut").textContent = `Estimated cost after ${$("tempos").value} tempos: ${formatTao(est)} TAO (decay model, not a chain quote).`;
};
