const express = require("express");
const router = express.Router();
const logStore = require("../log/logStore");
const state = require("../raft/nodeState");

router.post("/append-entries", (req, res) => {
  const { term, leaderId, entries, leaderCommit } = req.body;

  console.log(`📩 AppendEntries from Leader ${leaderId}`);

  // ❌ Reject stale leader FIRST
  if (term < state.currentTerm) {
    return res.json({ success: false });
  }

  // ✅ Accept leader & STEP DOWN
  if (term >= state.currentTerm) {
    if (state.state !== "follower") {
      console.log(`[${process.env.NODE_ID}] ⬇️ Step down via AppendEntries`);
    }

    state.currentTerm = term;
    state.state = "follower";
    state.leaderId = leaderId;
    state.votedFor = null;
  }

  const log = logStore.getLog();

  entries.forEach(entry => {
    const existing = log[entry.index];

    if (!existing) {
      logStore.appendEntry(entry);
    } else if (existing.term !== entry.term) {
      log.splice(entry.index);
      logStore.appendEntry(entry);
    }
  });

  if (leaderCommit !== undefined) {
    const safeCommit = Math.min(leaderCommit, logStore.getLastIndex());
    logStore.setCommitIndex(safeCommit);
  }

  res.json({ success: true });
});
module.exports = router;