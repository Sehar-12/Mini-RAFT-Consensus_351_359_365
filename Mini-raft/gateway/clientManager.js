function broadcastToClients(entry) {
  // Later this will send to frontend via WebSocket
  console.log("📢 Sending to frontend:", entry);
}

module.exports = { broadcastToClients };