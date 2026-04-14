const express = require("express");
const router = express.Router();
const logStore = require("../log/logStore");
const state = require("../raft/nodeState");

router.post("/append-entries", (req, res) => {
  const { term, leaderId, entries, leaderCommit } = req.body;

  console.log(`📩 AppendEntries from Leader ${leaderId}`);

  // ❌ Reject stale leader
  if (term < state.currentTerm) {
    return res.json({ success: false });
  }

  // ✅ Accept leader
  state.currentTerm = term;
  state.state = "follower";
  state.leaderId = leaderId;

  const log = logStore.getLog();

  // ✅ Simple consistency check
  entries.forEach(entry => {
    const existing = log[entry.index];

    if (!existing) {
      logStore.appendEntry(entry);
    } else if (existing.term !== entry.term) {
      // 🔥 overwrite conflicting entries
      log.splice(entry.index);
      logStore.appendEntry(entry);
    }
  });

  // ✅ Safe commit update
  if (leaderCommit !== undefined) {
    const safeCommit = Math.min(leaderCommit, logStore.getLastIndex());
    logStore.setCommitIndex(safeCommit);
  }

  res.json({ success: true });
});

module.exports = router;