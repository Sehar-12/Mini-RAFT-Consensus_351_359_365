const axios = require("axios");

const replicas = [
  "http://replica1:5001",
  "http://replica2:5002",
  "http://replica3:5003"
];

async function getLeader() {
  for (let replica of replicas) {
    try {
      const res = await axios.get(`${replica}/state`);

      if (res.data.state === "Leader") {
        console.log("👑 Leader found:", replica);
        return replica;
      }
    } catch (err) {
      // ignore down nodes
    }
  }

  return null;
}

module.exports = { getLeader };