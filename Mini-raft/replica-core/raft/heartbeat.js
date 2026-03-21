const axios = require("axios"); 
const state = require("./nodeState");

const peers = process.env.PEERS.split(",");
const myId = process.env.NODE_ID;
const myUrl = process.env.MY_URL;

function startHeartbeat() {
  clearInterval(state.heartbeatTimer);

  console.log(`[${process.env.NODE_ID}] 💓 Starting heartbeat...`);

  state.heartbeatTimer = setInterval(() => {
    sendHeartbeat();
  }, 150);
}

async function sendHeartbeat() {
  console.log(`[${process.env.NODE_ID}] 💓 Sending heartbeat`);

  for (let peer of peers) {
    if (peer.includes(`:${process.env.PORT}`)) continue;

    try {
      await axios.post(`${peer}/heartbeat`, {
        term: state.currentTerm,
        leaderId: process.env.NODE_ID,
      });
    } catch (err) {
      console.log(`[${process.env.NODE_ID}] ❌ Heartbeat failed to ${peer}`);
    }
  }
}
module.exports = {
  startHeartbeat,
};