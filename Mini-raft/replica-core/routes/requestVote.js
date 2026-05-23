const state = require("../raft/nodeState");
const { resetElectionTimer } = require("../raft/election");
const logStore = require("../log/logStore");

module.exports = (req, res) => {
  const { term, candidateId, lastLogIndex } = req.body;

  let voteGranted = false;

  // ✅ Step down if higher term
  if (term > state.currentTerm) {
    state.currentTerm = term;
    state.votedFor = null;
    state.state = "follower";
    state.leaderId = null;
  }

  // 🚨 Prevent voting if leader already known in same term
  if (term === state.currentTerm && state.leaderId) {
    console.log(`[${process.env.NODE_ID}] ❌ Reject vote (leader exists: ${state.leaderId})`);

    return res.json({
      voteGranted: false,
      term: state.currentTerm,
    });
  }

  const myLastIndex = logStore.getLastIndex();

  if (
    term === state.currentTerm &&
    (state.votedFor === null || state.votedFor === candidateId) &&
    lastLogIndex >= myLastIndex &&
    state.state !== "leader"
  ) {
    state.votedFor = candidateId;
    voteGranted = true;

    resetElectionTimer();
  }

  console.log(`[${process.env.NODE_ID}] Vote ${voteGranted} for ${candidateId}`);

  res.json({
    voteGranted,
    term: state.currentTerm,
  });
};