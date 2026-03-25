const express = require("express");
const router = express.Router();
const logStore = require("../log/logStore");

router.post("/append-entries", (req, res) => {
  const { term, leaderId, entries, leaderCommit } = req.body;

  console.log(`📩 AppendEntries from Leader ${leaderId}`);

  // Append entries
  entries.forEach(entry => {
    logStore.appendEntry(entry);
  });

  // Update commit index
  if (leaderCommit !== undefined) {
    logStore.setCommitIndex(leaderCommit);
  }

  res.json({ success: true });
});

module.exports = router;