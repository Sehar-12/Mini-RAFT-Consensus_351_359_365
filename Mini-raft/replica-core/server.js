require("dotenv").config();

const express = require("express");
const bodyParser = require("body-parser");
const axios = require("axios");

const state = require("./raft/nodeState");
const { startElectionTimer } = require("./raft/election");

// Member 2 routes
const requestVoteRoute = require("./routes/requestVote");
const heartbeatRoute = require("./routes/heartbeat");

// Your routes
const appendEntriesRoute = require("./routes/appendEntries");
const syncLogRoute = require("./routes/syncLog");

// Your log system
const logStore = require("./log/logStore");

const app = express();
app.use(bodyParser.json());

/* ------------------- ROUTES ------------------- */

// RAFT core (Member 2)
app.post("/request-vote", requestVoteRoute);
app.post("/heartbeat", heartbeatRoute);

// Your part
app.post("/append-entries", appendEntriesRoute);
app.use("/sync-log", syncLogRoute);

/* ------------------- DEBUG ------------------- */

app.get("/state", (req, res) => {
  res.json({
    state: state.state,
    currentTerm: state.currentTerm,
    votedFor: state.votedFor,
    leaderId: state.leaderId,
    votesReceived: state.votesReceived,
    log: logStore.getLog(),
    commitIndex: logStore.getCommitIndex()
  });
});

/* ------------------- REPLICA CONFIG ------------------- */

const NODE_ID = process.env.NODE_ID;
const PORT = process.env.PORT;
const peers = process.env.PEERS.split(",");

// Get other replicas (exclude self)
function getOtherReplicas() {
  return peers.filter(p => !p.includes(`:${PORT}`));
}

function isLeader() {
  return state.state && state.state.toLowerCase() === "leader";
}

/* ------------------- LOG REPLICATION ------------------- */

async function replicateToFollowers(entry) {
  let successCount = 1; // leader already has it

  const replicas = getOtherReplicas();

  await Promise.all(
    replicas.map(async (replica) => {
      try {
        await axios.post(`${replica}/append-entries`, {
          term: state.currentTerm,
          leaderId: NODE_ID,
          entries: [entry],
          leaderCommit: logStore.getCommitIndex()
        });

        successCount++;
      } catch (err) {
        console.log(`❌ Replication failed to ${replica}`);
      }
    })
  );

  return successCount;
}

/* ------------------- HANDLE CLIENT STROKE ------------------- */

app.post("/stroke", async (req, res) => {
  const stroke = req.body;

  if (!isLeader() || state.leaderId !== NODE_ID) {
    return res.status(403).json({ error: "Not leader" });
  }
  const replicas = getOtherReplicas();
let alive = 1;

await Promise.all(
  replicas.map(async (replica) => {
    try {
      await axios.get(`${replica}/state`, { timeout: 100 });
      alive++;
    } catch {}
  })
);

const majority = Math.floor((replicas.length + 1) / 2) + 1;

if (alive < majority) {
  return res.status(503).json({ error: "No majority available" });
}
  const entry = {
    index: logStore.getLastIndex() + 1,
    term: state.currentTerm,
    stroke
  };

  // 1. Append locally
  logStore.appendEntry(entry);
  console.log("📝 New entry:", entry);

  // 2. Replicate
  const successCount = await replicateToFollowers(entry);

  // 3. Commit on majority
  if (successCount >= 2) {
    logStore.setCommitIndex(entry.index);
    console.log("✅ COMMITTED:", entry);

    // Send to gateway
    try {
      await axios.post("http://gateway:4000/broadcast", entry);
    } catch (err) {
      console.log("⚠️ Gateway not reachable");
    }
  }

  res.json({ status: "processed" });
});

/* ------------------- SYNC LOG (RESTART RECOVERY) ------------------- */

async function syncWithLeader() {
  if (!state.leaderId) return;

  // ✅ Correct leader URL detection
  const leaderUrl = peers.find(p =>
    p.includes(`replica${state.leaderId}`)
  );

  if (!leaderUrl) {
    console.log("❌ Leader URL not found");
    return;
  }

  try {
    const res = await axios.post(`${leaderUrl}/sync-log`, {
      fromIndex: logStore.getLastIndex() + 1
    });

    res.data.entries.forEach(entry => {
      logStore.appendEntry(entry);
    });

    logStore.setCommitIndex(res.data.commitIndex);

    console.log("🔄 Synced with leader");
  } catch (err) {
    console.log("❌ Sync failed:", err.message);
  }
}

/* ------------------- START SERVER ------------------- */

app.listen(PORT, () => {
  console.log(`🚀 Replica ${NODE_ID} running on ${PORT}`);

  // Start election timer (Member 2)
  setTimeout(() => {
  console.log(`[${NODE_ID}] Starting election timer...`);
  startElectionTimer();
}, 3000 + Math.random() * 2000);

  // Sync after startup
  setInterval(() => {
    if (state.state === "follower" && state.leaderId) {
    syncWithLeader();
  }
  }, 5000);
});