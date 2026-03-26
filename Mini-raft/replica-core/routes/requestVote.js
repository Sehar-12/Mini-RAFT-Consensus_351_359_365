const state = require("../raft/nodeState");
const { resetElectionTimer } = require("../raft/election");

module.exports = (req, res) => {
  const { term, candidateId } = req.body;

  let voteGranted = false;

  if (term > state.currentTerm) {
    state.currentTerm = term;
    state.votedFor = null;
    state.state = "follower";
  }

  if (
    term === state.currentTerm &&
    (state.votedFor === null || state.votedFor === candidateId)
  ) {
    state.votedFor = candidateId;
    voteGranted = true;

    // 🔥 IMPORTANT FIX
    resetElectionTimer();
  }

  console.log(`[${process.env.NODE_ID}] Vote ${voteGranted} for ${candidateId}`);

  res.json({ voteGranted,term: state.currentTerm,  });
};