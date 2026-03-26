const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const axios = require('axios');
const path = require('path');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

const PORT = process.env.PORT || 3000;
const REPLICAS = process.env.TEST_MODE ? [
	'http://localhost:3001',
	'http://localhost:3002',
	'http://localhost:3003'
] : [
	'http://replica1:3001',
	'http://replica2:3002',
	'http://replica3:3003'
];

app.use(express.json());
app.use(express.static(path.join(__dirname, '../frontend')));

let currentLeader = null;

let pendingQueue = [];
let isProcessing = false;
const LEADER_TIMEOUT = 500;
const MAX_RETRIES = 3;

// WebSockets
wss.on('connection', (ws) => {
	console.log('Client connected to Gateway');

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

// Leader Discovery (Hybrid)
async function discoverLeader() {
	console.log('Initiating Leader Discovery protocol...');
	currentLeader = null;
	let retries = 0;

	while (retries < MAX_RETRIES) {
		for (const replicaUrl of REPLICAS) {
			try {
				const response = await axios.get(`${replicaUrl}/who-is-leader`, { timeout: LEADER_TIMEOUT });
				if (response.data && response.data.leaderId) {
					const id = response.data.leaderId;
					currentLeader = process.env.TEST_MODE ? `http://localhost:300${id}` : `http://replica${id}:300${id}`;
					console.log(`Discovery successful. New Leader is ${currentLeader}`);
					return;
				}

				if (response.data && response.data.isLeader) {
					currentLeader = replicaUrl;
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

// Commit Broadcasting
app.post('/broadcast', (req, res) => {
	const payload = req.body;

	if (payload && payload.stroke) {
		const dataString = JSON.stringify(payload);
		wss.clients.forEach(client => {
			if (client.readyState === WebSocket.OPEN) { client.send(dataString); }
		});
		res.sendStatus(200);
	} else { res.status(400).send('Invalid Broadcast Payload'); }
});

server.listen(PORT, () => {
	console.log(`Gateway API & WebSockets running on port ${PORT}`);
	discoverLeader();
});
