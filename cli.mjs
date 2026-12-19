#!/usr/bin/env node
// Usage: node cli.mjs [snapshot.json] [--rpc]
// No snapshot argument uses the labelled sample data.
import { readFileSync } from "node:fs";
import { parseSnapshot, rankSubnets, alertsFor, markdownReport } from "./lib/core.mjs";
import { chainStatus } from "./lib/rpc.mjs";

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
const raw = file ? readFileSync(file, "utf8")
  : readFileSync(new URL("./data/sample-subnets.json", import.meta.url), "utf8");
const ranked = rankSubnets(parseSnapshot(raw));
console.log(markdownReport(ranked, alertsFor(ranked), {
  source: file ? file : "SAMPLE data bundled with SubnetScope, not live chain values",
}));
if (args.includes("--rpc")) {
  try {
    const status = await chainStatus();
    console.log(`Chain status via ${status.endpoint}: block ${status.blockNumber}, peers ${status.peers}, syncing ${status.isSyncing}`);
  } catch (e) {
    console.log(`Chain status unavailable: ${e.message}`);
  }
}
