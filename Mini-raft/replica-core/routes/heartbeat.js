const state = require("../raft/nodeState");
const { resetElectionTimer } = require("../raft/election");

module.exports = (req, res) => {
  const { term, leaderId } = req.body;

  // Ignore self
  if (leaderId === process.env.NODE_ID) {
    return res.json({ success: true });
  }

  // 🔥 STRICT RULE: higher OR equal term from another leader → step down
  if (term >= state.currentTerm) {
    state.currentTerm = term;

    // 🚨 FORCE step down (even if candidate)
    if (state.state !== "follower") {
      console.log(`[${process.env.NODE_ID}] ⬇️ Stepping down to follower (leader ${leaderId})`);
    }

    state.state = "follower";
    state.leaderId = leaderId;
    state.votedFor = null;

    resetElectionTimer(); // ✅ critical
  }

  res.json({ success: true });
};