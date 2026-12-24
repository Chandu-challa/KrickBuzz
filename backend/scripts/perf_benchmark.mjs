/**
 * Controlled REST & WebSocket concurrency benchmark for KRIKBUZZ LIVE (Stage 14).
 * Uses Node.js native fetch + global WebSocket (Node 22+/26).
 * Never fabricates results — prints exact measured timings & delivery counts.
 *
 * Usage:
 *   node backend/scripts/perf_benchmark.mjs
 *   API_URL=http://127.0.0.1:8000 WS_URL=ws://127.0.0.1:8000 node backend/scripts/perf_benchmark.mjs
 */

const API_URL = (process.env.API_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
const WS_URL = (process.env.WS_URL || "ws://127.0.0.1:8000").replace(/\/+$/, "");

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(1));
}

function stats(arr) {
  const sorted = [...arr].sort((a, b) => a - b);
  const sum = sorted.reduce((a, b) => a + b, 0);
  return {
    min: Number((sorted[0] ?? 0).toFixed(1)),
    avg: Number((sorted.length ? sum / sorted.length : 0).toFixed(1)),
    p50: percentile(sorted, 50),
    p95: percentile(sorted, 95),
    max: Number((sorted[sorted.length - 1] ?? 0).toFixed(1)),
  };
}

async function benchEndpoint(label, path, options = {}, runs = 15) {
  const times = [];
  let errors = 0;
  let lastStatus = 0;
  for (let i = 0; i < runs; i++) {
    const t0 = performance.now();
    try {
      const res = await fetch(`${API_URL}${path}`, options);
      await res.text();
      lastStatus = res.status;
      if (!res.ok) errors += 1;
    } catch {
      errors += 1;
    }
    times.push(performance.now() - t0);
  }
  return { label, path, runs, lastStatus, errors, ...stats(times) };
}

async function benchWebSocketClients(clientCount, durationMs = 7000) {
  const detail = await fetch(`${API_URL}/api/matches/demo`).then((r) => r.json());
  const startSince = detail.last_seq;

  const connectTimes = [];
  const receivedByClient = new Array(clientCount).fill(0).map(() => []);
  const dupesByClient = new Array(clientCount).fill(0);
  const seenByClient = new Array(clientCount).fill(0).map(() => new Set());
  const seqTimestamps = new Map(); // seq -> [timestamps]
  let openCount = 0;
  let errorCount = 0;

  const sockets = [];
  const openPromises = [];

  for (let i = 0; i < clientCount; i++) {
    const t0 = performance.now();
    const ws = new WebSocket(`${WS_URL}/ws?matchId=demo&since=${startSince}`);
    sockets.push(ws);

    const p = new Promise((resolve) => {
      const timeout = setTimeout(resolve, 6000);
      ws.onopen = () => {
        connectTimes.push(performance.now() - t0);
        openCount += 1;
        clearTimeout(timeout);
        resolve();
      };
      ws.onerror = () => {
        errorCount += 1;
        clearTimeout(timeout);
        resolve();
      };
    });
    openPromises.push(p);

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === "ball" && typeof msg.seq === "number") {
          const ts = performance.now();
          if (seenByClient[i].has(msg.seq)) {
            dupesByClient[i] += 1;
          } else {
            seenByClient[i].add(msg.seq);
            receivedByClient[i].push(msg.seq);
            if (!seqTimestamps.has(msg.seq)) seqTimestamps.set(msg.seq, []);
            seqTimestamps.get(msg.seq).push(ts);
          }
        }
      } catch {
        // ignore parse errors
      }
    };
  }

  await Promise.all(openPromises);
  await new Promise((r) => setTimeout(r, durationMs));

  for (const ws of sockets) {
    try {
      ws.close();
    } catch {
      // ignore
    }
  }

  // Gather unique seqs seen across ALL clients (ground truth live deliveries during window).
  const allSeqs = Array.from(seqTimestamps.keys()).sort((a, b) => a - b);
  let totalExpected = 0;
  let totalReceived = 0;
  let totalDupes = 0;
  const fanoutSpreads = [];

  for (const seq of allSeqs) {
    const arr = seqTimestamps.get(seq).sort((a, b) => a - b);
    if (arr.length >= 2) {
      fanoutSpreads.push(arr[arr.length - 1] - arr[0]);
    }
  }

  for (let i = 0; i < clientCount; i++) {
    totalExpected += allSeqs.length;
    totalReceived += receivedByClient[i].length;
    totalDupes += dupesByClient[i];
  }

  const lossCount = Math.max(0, totalExpected - totalReceived);
  return {
    clientCount,
    openCount,
    errorCount,
    connectMs: stats(connectTimes),
    liveSeqsObserved: allSeqs.length,
    totalExpected,
    totalReceived,
    lossCount,
    lossPct: totalExpected ? Number(((lossCount / totalExpected) * 100).toFixed(2)) : 0,
    totalDupes,
    fanoutSpreadMs: stats(fanoutSpreads),
  };
}

async function benchReconnectReplay() {
  const initial = await fetch(`${API_URL}/api/matches/demo`).then((r) => r.json());
  const cursor = initial.last_seq;
  // Wait for ~6 seconds while simulator emits 2+ balls.
  await new Promise((r) => setTimeout(r, 6000));

  const replayed = [];
  let dupes = 0;
  const seen = new Set();

  await new Promise((resolve) => {
    const ws = new WebSocket(`${WS_URL}/ws?matchId=demo&since=${cursor}`);
    const timer = setTimeout(() => {
      ws.close();
      resolve();
    }, 5000);
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.type === "ball") {
        if (seen.has(msg.seq)) dupes += 1;
        seen.add(msg.seq);
        replayed.push(msg.seq);
      } else if (msg.type === "ready") {
        clearTimeout(timer);
        ws.close();
        resolve();
      }
    };
    ws.onerror = () => {
      clearTimeout(timer);
      resolve();
    };
  });

  const strictlyAscending = replayed.every((v, i) => i === 0 || v > replayed[i - 1]);
  const contiguous = replayed.every((v, i) => (i === 0 ? v === cursor + 1 : v === replayed[i - 1] + 1));

  return { cursor, replayedCount: replayed.length, replayed, dupes, strictlyAscending, contiguous };
}

async function checkDbMonotonicity() {
  const res = await fetch(`${API_URL}/api/matches/demo/balls?since=0`).then((r) => r.json());
  const seqs = res.balls.map((b) => b.seq);
  let gaps = 0;
  let dupes = 0;
  for (let i = 1; i < seqs.length; i++) {
    if (seqs[i] === seqs[i - 1]) dupes += 1;
    else if (seqs[i] !== seqs[i - 1] + 1) gaps += 1;
  }
  return { totalBalls: seqs.length, minSeq: seqs[0] ?? 0, maxSeq: seqs[seqs.length - 1] ?? 0, gaps, dupes };
}

async function main() {
  console.log("=== KRIKBUZZ LIVE STAGE 14 BENCHMARK ===");
  console.log("API:", API_URL, "| WS:", WS_URL);

  const rest = [
    await benchEndpoint("Health", "/api/health"),
    await benchEndpoint("Match List", "/api/matches"),
    await benchEndpoint("Match Detail (demo)", "/api/matches/demo"),
    await benchEndpoint("Replay Balls (all)", "/api/matches/demo/balls?since=0"),
    await benchEndpoint("Teams Directory", "/api/teams"),
    await benchEndpoint("Players Directory", "/api/players"),
    await benchEndpoint("Ask Match (fallback)", "/api/matches/demo/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: "How many runs has the team scored?" }),
    }),
  ];
  console.log("\n--- REST API RESULTS (15 runs each, ms) ---");
  console.log(JSON.stringify(rest, null, 2));

  console.log("\n--- DB SEQUENCE INTEGRITY ---");
  console.log(JSON.stringify(await checkDbMonotonicity(), null, 2));

  console.log("\n--- WEBSOCKET CONCURRENCY TESTS ---");
  for (const n of [10, 50, 100]) {
    const r = await benchWebSocketClients(n, 7000);
    console.log(`CLIENTS=${n}:`, JSON.stringify(r));
  }

  console.log("\n--- DISCONNECT & RECONNECT REPLAY TEST ---");
  console.log(JSON.stringify(await benchReconnectReplay(), null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
