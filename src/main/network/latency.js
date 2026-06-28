import net from 'net';

function measureLatency(host, port, timeoutMs = 1200) {
  return new Promise((resolve) => {
    const start = Date.now();
    const socket = net.connect({ host, port });

    const finalize = (value) => {
      socket.removeAllListeners();
      socket.destroy();
      resolve(value);
    };

    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finalize(Date.now() - start));
    socket.once('timeout', () => finalize(Number.POSITIVE_INFINITY));
    socket.once('error', () => finalize(Number.POSITIVE_INFINITY));
  });
}

export async function rankNodesByLatency(nodes, timeoutMs = 1200) {
  const results = await Promise.all(
    nodes.map(async (node) => {
      const latency = await measureLatency(node.host, node.port, timeoutMs);
      return { ...node, latency };
    })
  );

  results.sort((a, b) => a.latency - b.latency);
  const fastest = results.find((node) => Number.isFinite(node.latency)) || null;

  return { fastest, results };
}
