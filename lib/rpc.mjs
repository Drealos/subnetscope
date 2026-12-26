// Read-only Bittensor Finney RPC check over websocket JSON-RPC.
// No wallet, no signing, no keys. Fails honestly with a timeout message
// when the endpoint cannot be reached from the current network.
export const DEFAULT_RPC = "wss://entrypoint-finney.opentensor.ai:443";

export function rpcCall(url, method, params = [], { timeoutMs = 8000, WebSocketImpl = globalThis.WebSocket } = {}) {
  return new Promise((resolve, reject) => {
    if (!WebSocketImpl) return reject(new Error("WebSocket is not available in this runtime"));
    let settled = false;
    const ws = new WebSocketImpl(url);
    const timer = setTimeout(() => finish(new Error(`RPC timeout after ${timeoutMs}ms reaching ${url}`)), timeoutMs);
    function finish(err, value) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { ws.close(); } catch { /* already closed */ }
      err ? reject(err) : resolve(value);
    }
    ws.onopen = () => ws.send(JSON.stringify({ id: 1, jsonrpc: "2.0", method, params }));
    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data));
        if (msg.id !== 1) return;
        if (msg.error) return finish(new Error(`RPC error: ${msg.error.message || JSON.stringify(msg.error)}`));
        finish(null, msg.result);
      } catch (e) { finish(e); }
    };
    ws.onerror = () => finish(new Error(`could not reach RPC endpoint ${url}`));
  });
}

export async function chainStatus(url = DEFAULT_RPC, opts = {}) {
  const header = await rpcCall(url, "chain_getHeader", [], opts);
  const health = await rpcCall(url, "system_health", [], opts).catch(() => null);
  return {
    blockNumber: header?.number ? parseInt(header.number, 16) : null,
    parentHash: header?.parentHash ?? null,
    peers: health?.peers ?? null,
    isSyncing: health?.isSyncing ?? null,
    endpoint: url,
  };
}
