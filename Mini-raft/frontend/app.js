const canvas = document.getElementById('drawingBoard');
const ctx = canvas.getContext('2d');
const colorPicker = document.getElementById('colorPicker');
const widthPicker = document.getElementById('widthPicker');
const widthValue = document.getElementById('widthValue');
const syncStatus = document.getElementById('syncStatus');

// Connect WebSocket to Gateway
const socketUrl = window.location.hostname === 'localhost'
	? `ws://${window.location.host}`
	: `wss://${window.location.host}`;
const socket = new WebSocket(socketUrl);

socket.onopen = () => {
	syncStatus.textContent = 'Connected';
	syncStatus.style.color = '#10b981'; // Green
};

socket.onclose = () => {
	syncStatus.textContent = 'Disconnected';
	syncStatus.style.color = '#ef4444'; // Red
};

socket.onmessage = (event) => {
	const data = JSON.parse(event.data);
	// Member 1 standard: Type 'commit' broadcasts
	if (data.type === 'commit' && data.stroke) {
		drawStroke(data.stroke);
	} else if (data.x1 !== undefined) {
		// In case the broadcast is just raw stroke
		drawStroke(data);
	}
};

// Canvas Setup
function resizeCanvas() {
	canvas.width = window.innerWidth;
	canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// Drawing State
let isDrawing = false;
let lastX = 0;
let lastY = 0;
let lastSent = 0; // For throttling
const THROTTLE_MS = 10;

// Update UI
widthPicker.addEventListener('input', (e) => {
	widthValue.textContent = e.target.value;
});

// Helper: Draw to screen
function drawStroke(stroke) {
	ctx.beginPath();
	ctx.moveTo(stroke.x1, stroke.y1);
	ctx.lineTo(stroke.x2, stroke.y2);
	ctx.strokeStyle = stroke.color;
	ctx.lineWidth = stroke.width;
	ctx.lineCap = 'round';
	ctx.lineJoin = 'round';
	ctx.stroke();
}

// Mouse / Touch Events
function startDrawing(e) {
	isDrawing = true;
	const pos = getPos(e);
	lastX = pos.x;
	lastY = pos.y;
}

function stopDrawing() {
	isDrawing = false;
}

function draw(e) {
	if (!isDrawing) return;
	const pos = getPos(e);

	const stroke = {
		id: Date.now() + "-" + Math.random().toString(36).substr(2, 9),
		x1: lastX,
		y1: lastY,
		x2: pos.x,
		y2: pos.y,
		color: colorPicker.value,
		width: parseInt(widthPicker.value, 10)
	};

	// Draw locally immediately
	drawStroke(stroke);

	// Send to Gateway (Throttled)
	if (Date.now() - lastSent > THROTTLE_MS) {
		if (socket.readyState === WebSocket.OPEN) {
			socket.send(JSON.stringify(stroke));
		}
		lastSent = Date.now();
	}

	lastX = pos.x;
	lastY = pos.y;
}

function getPos(e) {
	if (e.touches) {
		return { x: e.touches[0].clientX, y: e.touches[0].clientY };
	}
	return { x: e.clientX, y: e.clientY };
}

// Attach Listeners
canvas.addEventListener('mousedown', startDrawing);
canvas.addEventListener('mousemove', draw);
canvas.addEventListener('mouseup', stopDrawing);
canvas.addEventListener('mouseout', stopDrawing);

canvas.addEventListener('touchstart', startDrawing, { passive: true });
canvas.addEventListener('touchmove', draw, { passive: true });
canvas.addEventListener('touchend', stopDrawing);
