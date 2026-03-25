const express = require("express");
const bodyParser = require("body-parser");

const { getLeader } = require("./leaderDiscovery");
const { broadcastToClients } = require("./clientManager");

const app = express();
app.use(bodyParser.json());

/* ---------------- CLIENT SENDS STROKE ---------------- */

app.post("/stroke", async (req, res) => {
  const stroke = req.body;

  try {
    const leader = await getLeader();

    if (!leader) {
      return res.status(500).json({ error: "No leader found" });
    }

    // Forward to leader
    const axios = require("axios");
    await axios.post(`${leader}/stroke`, stroke);

    res.json({ status: "forwarded to leader" });
  } catch (err) {
    res.status(500).json({ error: "Failed to forward" });
  }
});

/* ---------------- LEADER SENDS COMMITTED ENTRY ---------------- */

app.post("/broadcast", (req, res) => {
  const entry = req.body;

  console.log("📡 Broadcasting to clients:", entry);

  broadcastToClients(entry);

  res.json({ status: "broadcasted" });
});

/* ---------------- START SERVER ---------------- */

app.listen(4000, () => {
  console.log("🌐 Gateway running on port 4000");
});