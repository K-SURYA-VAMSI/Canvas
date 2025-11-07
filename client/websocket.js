
import { canvasHandlers, initCanvas } from './canvas.js';

const params = new URLSearchParams(location.search);
const room = params.get('room') || 'lobby';
const nickname = params.get('name') || null;

document.getElementById('roomLabel').textContent = `Room: ${room}`;

// Socket.IO
import { io } from '/socket.io/socket.io.esm.min.js';
export const socket = io({ transports:['websocket'] });

let lastPing = 0;
socket.on('connect', () => {
  socket.emit('join', { room, nickname });
  lastPing = performance.now();
  socket.emit('ping');
});

socket.on('pong', () => {
  const rtt = Math.round(performance.now() - lastPing);
  document.getElementById('latency').textContent = `~${rtt}ms`;
  setTimeout(() => { lastPing = performance.now(); socket.emit('ping'); }, 2000);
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
