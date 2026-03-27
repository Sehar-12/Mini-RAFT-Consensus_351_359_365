const state = require("../raft/nodeState");
const { resetElectionTimer } = require("../raft/election");

module.exports = (req, res) => {
  const { term, leaderId } = req.body;

  // Ignore own heartbeat
  if (leaderId === process.env.NODE_ID) {
    return res.json({ success: true });
  }

  // ✅ FIX: Accept heartbeat if term >= currentTerm
  if (term >= state.currentTerm) {
    state.currentTerm = term;

    // ✅ Force follower (important!)
    state.state = "follower";
    state.leaderId = leaderId;
    state.votedFor = null;

    console.log(`[${process.env.NODE_ID}] 💓 Accepting leader ${leaderId}`);

    // ✅ ALWAYS reset timer (critical fix)
    resetElectionTimer();
  }

  res.json({ success: true });
};