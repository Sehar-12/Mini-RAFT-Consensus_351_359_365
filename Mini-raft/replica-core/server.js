require("dotenv").config();

const express = require("express");
const bodyParser = require("body-parser");

const state = require("./raft/nodeState");
const { startElectionTimer } = require("./raft/election");

const requestVoteRoute = require("./routes/requestVote");
const heartbeatRoute = require("./routes/heartbeat");

const app = express();
app.use(bodyParser.json());

// Routes
app.post("/request-vote", requestVoteRoute);
app.post("/heartbeat", heartbeatRoute);

// Debug route
app.get("/state", (req, res) => {
  res.json({
    state: state.state,
    currentTerm: state.currentTerm,
    votedFor: state.votedFor,
    leaderId: state.leaderId,
    votesReceived: state.votesReceived,
  });
});

const PORT = process.env.PORT;

app.listen(PORT, () => {
  console.log(`Replica ${process.env.NODE_ID} running on ${PORT}`);

  // ⏳ Delay election start
  setTimeout(() => {
    console.log(`[${process.env.NODE_ID}] Starting election timer...`);
    startElectionTimer();
  }, 5000); // 3 seconds
});