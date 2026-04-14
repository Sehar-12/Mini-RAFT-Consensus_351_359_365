const state = require("../raft/nodeState");
const { resetElectionTimer } = require("../raft/election");
const logStore = require("../log/logStore");

module.exports = (req, res) => {
  const { term, candidateId, lastLogIndex } = req.body;

  let voteGranted = false;

  if (term > state.currentTerm) {
    state.currentTerm = term;
    state.votedFor = null;
    state.state = "follower";
  }

  const myLastIndex = logStore.getLastIndex();

  if (
    term === state.currentTerm &&
    (state.votedFor === null || state.votedFor === candidateId) &&
    lastLogIndex >= myLastIndex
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