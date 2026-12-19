# SubnetScope: check if a Bittensor subnet is healthy before you join

Built by Segzy.

A read-only developer tool for Bittensor builders: rank subnets by health,
spot thin validator sets and dead emission, simulate how incentive splits
between miners and validators, and plan registration cost timing.

Built for the **Bittensor Global Hackathon, Track 2: Developer Tools and
Infrastructure**. Zero dependencies, no API key, no wallet, no account.

## Why

Subnet builders usually need an explorer account, an API key, or a wallet
just to answer basic questions: which subnets are healthy, where is
emission going, what would my miner earn at a given weight, and when is
registration cheap enough to enter? SubnetScope answers those from a
snapshot you control, in your browser or terminal. The maths is covered
by tests.

## What it does

- **Health ranking (0 to 100):** emission share, miner participation,
  validator coverage and registration-cost pressure, with the parts shown.
- **Alerts:** thin validator sets, thin miner sets, zero emission and
  expensive registration, at thresholds you can change in code.
- **Incentive simulator:** emission split between miners by weight and
  validators by stake, exact pool maths, stated as a model.
- **Registration cost planner:** burn decay estimate over tempos, stated
  as a planning model, not a chain quote.
- **Live chain check:** read-only Finney RPC websocket call
  (`chain_getHeader`, `system_health`) with an honest timeout message
  when the endpoint cannot be reached from your network.
- **Markdown report export** for sharing a subnet review anywhere.
- **CLI:** `node cli.mjs your-snapshot.json` prints the same report.

## Run it

```bash
npm test          # 7 tests, node:test, nothing to install
node cli.mjs      # report from labelled sample data
python3 -m http.server 8080   # then open http://localhost:8080
```

Node 18 or newer. Any static host works for the web UI, including
GitHub Pages from the repository root.

## Snapshot format

Import JSON you exported, as an array or `{ "subnets": [...] }`. Each row:
`netuid`, `name`, `emission_tao_per_day`, `total_stake_tao`, `miners`,
`validators`, `registration_cost_tao`, `tempo`. Short aliases
(`emission`, `stake`, `reg_cost`) are accepted. Bad rows are rejected
with a plain error, never silently guessed.

## Honest status

- Bundled data under `data/` is **sample data for demo and tests**, named
  `sample-*` everywhere. It is not live chain values.
- Real numbers come from a snapshot you import. SubnetScope does not
  scrape explorers and does not need their API keys.
- The incentive and registration models are simplified planning models,
  labelled as models in the UI. They are not chain queries.
- The RPC check is real read-only chain access; if your network cannot
  reach the endpoint, the tool says so and everything else still works.
- No wallet, no signing, no keys, no tracking. Nothing leaves the tab
  except the RPC check you explicitly click.

## License

MIT.
