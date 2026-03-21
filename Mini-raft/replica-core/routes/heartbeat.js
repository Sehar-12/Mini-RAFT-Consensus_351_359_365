const state = require("../raft/nodeState");
const { resetElectionTimer } = require("../raft/election");

module.exports = (req, res) => {
  const { term, leaderId } = req.body;

  // Ignore own heartbeat
  if (leaderId === process.env.NODE_ID) {
    return res.json({ success: true });
  }

  if (term > state.currentTerm) {
    state.currentTerm = term;

    console.log(`[${process.env.NODE_ID}] Switching to FOLLOWER (leader: ${leaderId})`);

    state.state = "follower";
    state.leaderId = leaderId;

    resetElectionTimer();
  } else if (term === state.currentTerm) {
    if (state.state === "follower") {
      state.leaderId = leaderId;
      resetElectionTimer();

      console.log(`[${process.env.NODE_ID}] 💓 Heartbeat from ${leaderId}`);
    }
  }

  res.json({ success: true });
};