const axios = require("axios");
const state = require("./nodeState");
const logStore = require("../log/logStore");

if (!process.env.PEERS) {
  console.error("❌ PEERS not defined in .env");
  process.exit(1);
}

const peers = process.env.PEERS.split(",");
const myId = process.env.NODE_ID;
const PORT = process.env.PORT;

/* ------------------- ELECTION TIMER ------------------- */

function startElectionTimer() {
  clearTimeout(state.electionTimer);

  const timeout = Math.floor(Math.random() * 300) + 500 + Math.random() * 100;

  state.electionTimer = setTimeout(() => {
    startElection();
  }, timeout);
}

function resetElectionTimer() {
  startElectionTimer();
}

/* ------------------- START ELECTION ------------------- */

async function startElection() {
  // 🚨 Prevent election if already leader
  if (state.state === "leader") return;

  state.state = "candidate";
  state.currentTerm += 1;
  state.votedFor = myId;
  state.votesReceived = 1; // self vote

  console.log(`\n[${myId}] 🗳️ Starting election (term ${state.currentTerm})`);

  const votePromises = peers.map(async (peer) => {
    // ✅ FIX: Properly skip self using PORT
    if (peer.includes(`:${PORT}`)) return;

    console.log(`[${myId}] → Requesting vote from ${peer}`);

    try {
      const res = await axios.post(`${peer}/request-vote`, {
        term: state.currentTerm,
        candidateId: myId,
        lastLogIndex: logStore.getLastIndex(),
      });
      if (state.state !== "candidate") {
         return;
  }
      // 🔥 Handle higher term → step down
      if (res.data.term && res.data.term > state.currentTerm) {
        console.log(
          `[${myId}] ⬇️ Found higher term ${res.data.term}, stepping down`
        );

        state.currentTerm = res.data.term;
        state.state = "follower";
        state.votedFor = null;

        resetElectionTimer();
        return;
      }

      if (res.data.voteGranted) {
        state.votesReceived++;
        console.log(`[${myId}] ✅ Vote received from ${peer}`);
      } else {
        console.log(`[${myId}] ❌ Vote denied by ${peer}`);
      }
    } catch (err) {
      console.log(`[${myId}] ⚠️ Failed to reach ${peer}`);
    }
  });

  await Promise.all(votePromises);

  // 🚨 If stepped down during voting, stop election
  if (state.state !== "candidate") return;

  console.log(`[${myId}] Total votes: ${state.votesReceived}`);

  // ✅ Majority logic (for 3 nodes → 2 votes needed)
  const majority = Math.floor(peers.length / 2) + 1;

  if (state.votesReceived >= majority) {
    becomeLeader();
  } else {
    console.log(`[${myId}] ❌ Not enough votes, retrying...`);
    startElectionTimer();
  }
}

/* ------------------- BECOME LEADER ------------------- */

function becomeLeader() {
  // ✅ CRITICAL FIX
  clearTimeout(state.electionTimer);

  state.state = "leader";
  state.leaderId = myId;

  console.log(`\n[${myId}] 👑 Became LEADER (term ${state.currentTerm})`);

  startHeartbeat();
}

const { startHeartbeat } = require("./heartbeat");

/* ------------------- EXPORTS ------------------- */

module.exports = {
  startElectionTimer,
  resetElectionTimer,
  startElection,
};