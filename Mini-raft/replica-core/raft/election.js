const axios = require("axios"); 
const state = require("./nodeState");

if (!process.env.PEERS) {
  console.error("❌ PEERS not defined in .env");
  process.exit(1);
}

const peers = process.env.PEERS.split(",");
const myId = process.env.NODE_ID;
const myUrl = process.env.MY_URL;

function startElectionTimer() {
  clearTimeout(state.electionTimer);

  const timeout = Math.floor(Math.random() * 300) + 500;

  state.electionTimer = setTimeout(() => {
    startElection();
  }, timeout);
}

function resetElectionTimer() {
  startElectionTimer();
}

async function startElection() {
  // 🚨 Prevent election if already leader
  if (state.state === "leader") return;

  state.state = "candidate";
  state.currentTerm += 1;
  state.votedFor = myId;
  state.votesReceived = 1;

  console.log(`\n[${myId}] 🗳️ Starting election (term ${state.currentTerm})`);

  const votePromises = peers.map(async (peer) => {
    if (peer === myUrl) return;

    console.log(`[${myId}] → Requesting vote from ${peer}`);

    try {
      const res = await axios.post(`${peer}/request-vote`, {
        term: state.currentTerm,
        candidateId: myId,
      });

      // 🔥 CRITICAL FIX: Handle higher term
      if (res.data.term && res.data.term > state.currentTerm) {
        console.log(`[${myId}] ⬇️ Found higher term ${res.data.term}, stepping down`);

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

  // 🚨 If stepped down during voting, stop here
  if (state.state !== "candidate") return;

  console.log(`[${myId}] Total votes: ${state.votesReceived}`);

  if (state.votesReceived >= 2) {
    becomeLeader();
  } else {
    console.log(`[${myId}] ❌ Not enough votes, retrying...`);
    startElectionTimer();
  }
}

function becomeLeader() {
  state.state = "leader";
  state.leaderId = myId;

  console.log(`\n[${myId}] 👑 Became LEADER (term ${state.currentTerm})`);

  startHeartbeat();
}

const { startHeartbeat } = require("./heartbeat");

module.exports = {
  startElectionTimer,
  resetElectionTimer,
  startElection,
};