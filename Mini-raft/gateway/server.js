const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const axios = require('axios');
const path = require('path');
const bodyParser = require("body-parser");

const { getLeader } = require("./leaderDiscovery");
const { broadcastToClients } = require("./clientManager");

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

const PORT = process.env.PORT || 4000;
const REPLICAS = [
	'http://replica1:5001',
	'http://replica2:5002',
	'http://replica3:5003'
];

app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, '../frontend')));

let currentLeader = null;
let pendingQueue = [];
let isProcessing = false;
const LEADER_TIMEOUT = 500;
const MAX_RETRIES = 3;

// WebSockets (Member 1 spec)
wss.on('connection', (ws) => {
	console.log('Client connected to Gateway (WebSocket)');

	ws.on('message', async (message) => {
		try {
			const stroke = JSON.parse(message);
			pendingQueue.push(stroke);
			processQueue();
		}
		catch (e) {
			console.error('Failed to parse stroke from WebSocket', e);
		}
	});

	ws.on('close', () => { console.log('Client disconnected'); });
});

// HTTP Stroke endpoint
app.post("/stroke", async (req, res) => {
	const stroke = req.body;
	if (!stroke.id) stroke.id = "http-" + Date.now();

	pendingQueue.push(stroke);
	processQueue();

	res.json({ status: "queued for forwarding to leader" });
});

// In-Flight Request Lock
async function processQueue() {
	if (isProcessing) return;
	isProcessing = true;

	while (pendingQueue.length > 0) {
		const stroke = pendingQueue[0];
		const success = await sendToLeader(stroke);

		if (success) {
			pendingQueue.shift();
		} else {
			console.log('Failed to send stroke. Leader might be down. Triggering failover...');
			await discoverLeader();
			break;
		}
	}

	isProcessing = false;
	if (pendingQueue.length > 0 && currentLeader) { setTimeout(() => processQueue(), 100); }
}

// Send to RAFT Protocol
async function sendToLeader(stroke) {
	if (!currentLeader) { return false; }

	try {
		console.log(`Sending stroke ${stroke.id} to leader ${currentLeader}...`);
		await axios.post(`${currentLeader}/stroke`, stroke, { timeout: LEADER_TIMEOUT });
		return true;
	} catch (error) {
		console.error(`Leader unreachable at ${currentLeader} -> ${error.message}`);
		return false;
	}
}

// Leader Discovery (Hybrid + Integrating branch config)
async function discoverLeader() {
	console.log('Initiating Leader Discovery protocol...');
	currentLeader = null;
	let retries = 0;

	while (retries < MAX_RETRIES) {
		for (const replicaUrl of REPLICAS) {
			try {
				const response = await axios.get(`${replicaUrl}/state`, { timeout: LEADER_TIMEOUT });

				if (response.data && response.data.state && response.data.state.toLowerCase() === 'leader') {
					currentLeader = replicaUrl;
					console.log(`Discovery successful. New Leader is ${currentLeader}`);
					return;
				}

				if (response.data && response.data.leaderId) {
					const id = response.data.leaderId;
					currentLeader = process.env.TEST_MODE ? `http://localhost:500${id}` : `http://replica${id}:500${id}`;
					console.log(`Discovery successful. New Leader is ${currentLeader}`);
					return;
				}
			} catch (e) { }
		}

		console.log(`Retrying discovery. Attempt ${retries + 1}/${MAX_RETRIES}`);
		retries++;
		await new Promise(r => setTimeout(r, 1000));
	}

	console.log('CRITICAL ERROR: Cluster completely unaccessible!');
}

// Commit Broadcasting (Both HTTP clients and WebSockets)
app.post('/broadcast', (req, res) => {
	const entry = req.body;
	console.log("📡 Received broadcast from leader:", entry);

	try {
		broadcastToClients(entry);
	} catch (e) { }

	if (entry && entry.stroke) {
		entry.type = 'commit';
		const dataString = JSON.stringify(entry);
		wss.clients.forEach(client => {
			if (client.readyState === WebSocket.OPEN) { client.send(dataString); }
		});
		res.sendStatus(200);
	} else { res.status(400).send('Invalid Broadcast Payload'); }
});

server.listen(PORT, () => {
	console.log(`Gateway API & WebSockets running on port ${PORT}`);
	discoverLeader();
},3000);
