
import { canvasHandlers, initCanvas } from './canvas.js';

const params = new URLSearchParams(location.search);
const room = params.get('room') || 'lobby';
const nickname = params.get('name') || null;

document.getElementById('roomLabel').textContent = `Room: ${room}`;

import { io } from '/socket.io/socket.io.esm.min.js';
export const socket = io({ transports:['websocket'], reconnection: true, reconnectionAttempts: 5, reconnectionDelay: 1000 });

let lastPing = 0;
let reconnectTimeout = null;

socket.on('connect', () => {
  try {
    socket.emit('join', { room, nickname });
    lastPing = performance.now();
    socket.emit('ping');
    const latencyEl = document.getElementById('latency');
    if (latencyEl) latencyEl.textContent = 'Connected';
  } catch (err) {
    console.error('Connection setup error:', err);
  }
});

socket.on('disconnect', (reason) => {
  const latencyEl = document.getElementById('latency');
  if (latencyEl) latencyEl.textContent = 'Disconnected';
  console.warn('Disconnected:', reason);
});

socket.on('connect_error', (err) => {
  console.error('Connection error:', err);
  const latencyEl = document.getElementById('latency');
  if (latencyEl) latencyEl.textContent = 'Connection failed';
});

socket.on('error', (err) => {
  console.error('Socket error:', err);
  if (err.message) {
    alert('Error: ' + err.message);
  }
});

socket.on('pong', () => {
  try {
    const rtt = Math.round(performance.now() - lastPing);
    const latencyEl = document.getElementById('latency');
    if (latencyEl) latencyEl.textContent = `~${rtt}ms`;
    if (reconnectTimeout) clearTimeout(reconnectTimeout);
    reconnectTimeout = setTimeout(() => {
      lastPing = performance.now();
      socket.emit('ping');
    }, 2000);
  } catch (err) {
    console.error('Pong handler error:', err);
  }
});

export function setupWSHandlers(api) {
  socket.on('presence:state', (state) => api.onPresence(state));
  socket.on('cursor', (payload) => api.onCursor(payload));
  socket.on('stroke:start', (s) => api.onStrokeStart(s));
  socket.on('stroke:point', (p) => api.onStrokePoint(p));
  socket.on('stroke:end', (e) => api.onStrokeEnd(e));
  socket.on('op:commit:ack', (ack) => api.onCommitAck(ack));
  socket.on('op:commit', (payload) => api.onOpCommit(payload));
  socket.on('op:remove', ({id}) => api.onOpRemove(id));
  socket.on('op:readd', ({op}) => api.onOpReadd(op));
  socket.on('state:full', (roomState) => api.onFullState(roomState));
}

setupWSHandlers(canvasHandlers);
initCanvas(socket);
