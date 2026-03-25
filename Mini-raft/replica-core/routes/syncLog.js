const express = require("express");
const router = express.Router();

const logStore = require("../log/logStore");

// Leader sends missing logs
router.post("/", (req, res) => {
  const { fromIndex } = req.body;

  const missingEntries = logStore.getEntriesFrom(fromIndex);

  res.json({
    entries: missingEntries,
    commitIndex: logStore.getCommitIndex()
  });
});

module.exports = router;