
const $ = (id) => document.getElementById(id);
const toolEl = $('tool');
const colorEl = $('color');
const widthEl = $('width');
const widthValueEl = $('widthValue');
const undoBtn = $('undo');
const redoBtn = $('redo');

const staticCanvas = $('staticCanvas');
const liveCanvas = $('liveCanvas');
const staticCtx = staticCanvas.getContext('2d');
const liveCtx = liveCanvas.getContext('2d');

const DPR = Math.max(1, window.devicePixelRatio || 1);
const cursors = new Map();
const ops = [];
const liveStrokes = new Map();

let socket = null;

let myId = null;
let myColor = colorEl.value;
let isDrawing = false;
let currentId = null;

function resize() {
  const rect = $('stage').getBoundingClientRect();
  [staticCanvas, liveCanvas].forEach(cv => {
    cv.width = Math.floor(rect.width * DPR);
    cv.height = Math.floor(rect.height * DPR);
    cv.style.width = rect.width + 'px';
    cv.style.height = rect.height + 'px';
  });
  rebuildStatic();
}
window.addEventListener('resize', resize);

function toCanvasXY(e) {
  const rect = liveCanvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) * DPR;
  const y = (e.clientY - rect.top) * DPR;
  return { x, y };
}
function renderUsers(list) {
  try {
    if (!Array.isArray(list)) return;
    const ul = $('userList');
    const countEl = $('userCount');
    if (!ul || !countEl) return;
    ul.innerHTML = '';
    countEl.textContent = `(${list.length})`;
    list.forEach(u => {
      if (!u || !u.id) return;
      const li = document.createElement('li');
      const dot = document.createElement('span');
      dot.className = 'badge';
      dot.style.background = '#22c55e';
      li.appendChild(dot);
      li.appendChild(document.createTextNode(' ' + (u.nickname || u.id)));
      ul.appendChild(li);
      if (u.id === myId) myColor = u.color;
    });
  } catch (err) {
    console.error('Render users error:', err);
  }
}
function drawCursors() {
  liveCtx.save();
  liveCtx.setTransform(1,0,0,1,0,0);
  liveCtx.clearRect(0,0,liveCanvas.width, liveCanvas.height);
  liveCtx.lineJoin = 'round';
  liveCtx.lineCap = 'round';
  for (const [id, s] of liveStrokes) {
    liveCtx.save();
    if (s.mode === 'eraser') {
      liveCtx.globalCompositeOperation = 'destination-out';
      liveCtx.strokeStyle = 'rgba(0,0,0,1)';
    } else {
      liveCtx.globalCompositeOperation = 'source-over';
      liveCtx.strokeStyle = s.color;
    }
    liveCtx.lineWidth = s.width * DPR;
    liveCtx.beginPath();
    for (let i=0;i<s.path.length;i++) {
      const p = s.path[i];
      if (i===0) liveCtx.moveTo(p.x, p.y);
      else liveCtx.lineTo(p.x, p.y);
    }
    liveCtx.stroke();
    liveCtx.restore();
  }
  cursors.forEach((c) => {
    liveCtx.save();
    liveCtx.globalCompositeOperation = 'source-over';
    liveCtx.fillStyle = c.color;
    liveCtx.beginPath();
    liveCtx.arc(c.x, c.y, 4*DPR, 0, Math.PI*2);
    liveCtx.fill();
    liveCtx.restore();
  });
  liveCtx.restore();
}

let rafPending = false;
function requestDraw() {
  if (!rafPending) {
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      drawCursors();
    });
  }
}
function rebuildStatic() {
  try {
    if (!staticCtx || !staticCanvas) return;
    staticCtx.setTransform(1,0,0,1,0,0);
    staticCtx.clearRect(0,0,staticCanvas.width, staticCanvas.height);
    staticCtx.lineJoin = 'round';
    staticCtx.lineCap = 'round';
    for (const op of ops) {
      if (!op || !Array.isArray(op.path) || op.path.length === 0) continue;
      staticCtx.save();
      if (op.mode === 'eraser') {
        staticCtx.globalCompositeOperation = 'destination-out';
        staticCtx.strokeStyle = 'rgba(0,0,0,1)';
      } else {
        staticCtx.globalCompositeOperation = 'source-over';
        staticCtx.strokeStyle = op.color || '#000000';
      }
      staticCtx.lineWidth = (op.width || 1) * DPR;
      staticCtx.beginPath();
      for (let i=0;i<op.path.length;i++) {
        const p = op.path[i];
        if (typeof p.x !== 'number' || typeof p.y !== 'number') continue;
        if (i===0) staticCtx.moveTo(p.x, p.y);
        else staticCtx.lineTo(p.x, p.y);
      }
      staticCtx.stroke();
      staticCtx.restore();
    }
    requestDraw();
  } catch (err) {
    console.error('Rebuild static error:', err);
  }
}
function onPointerDown(e) {
  e.preventDefault();
  isDrawing = true;
  const {x,y} = toCanvasXY(e);
  currentId = crypto.randomUUID();
  const stroke = {
    id: currentId,
    color: toolEl.value === 'eraser' ? '#000000' : colorEl.value,
    width: parseInt(widthEl.value,10),
    mode: toolEl.value,
    path: [{x,y}]
  };
  liveStrokes.set(currentId, stroke);
  socket?.emit('stroke:start', { id: stroke.id, color: stroke.color, width: stroke.width, mode: stroke.mode, start:{x,y} });
  requestDraw();
}
function onPointerMove(e) {
  const {x,y} = toCanvasXY(e);
  socket?.emit('cursor', { x, y });
  if (!isDrawing || !currentId) { requestDraw(); return; }
  const s = liveStrokes.get(currentId);
  s.path.push({x,y});
  socket?.emit('stroke:point', { id: currentId, x, y });
  requestDraw();
}
function onPointerUp(e) {
  if (!isDrawing) return;
  isDrawing = false;
  const s = liveStrokes.get(currentId);
  socket?.emit('stroke:end', { id: currentId });
  socket?.emit('op:commit', {
    id: s.id, color: s.color, width: s.width, mode: s.mode, path: s.path, createdAt: Date.now()
  });
  ops.push(structuredClone(s));
  liveStrokes.delete(currentId);
  rebuildStatic();
  currentId = null;
}

liveCanvas.addEventListener('pointerdown', onPointerDown);
window.addEventListener('pointermove', onPointerMove);
window.addEventListener('pointerup', onPointerUp);
window.addEventListener('pointercancel', onPointerUp);
window.addEventListener('keydown', (e)=>{
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase()==='z') { socket?.emit('undo'); }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase()==='y') { socket?.emit('redo'); }
});

widthEl.addEventListener('input', (e) => {
  widthValueEl.textContent = e.target.value;
});
undoBtn.onclick = ()=> socket?.emit('undo');
redoBtn.onclick = ()=> socket?.emit('redo');

const api = {
  onPresence(state) {
    if (state?.self?.id) {
      myId = state.self.id;
    }
    renderUsers(state.users);
  },
  onCursor({ id, x, y, color }) {
    try {
      if (!id || typeof x !== 'number' || typeof y !== 'number') return;
      cursors.set(id, {x,y,color});
      requestDraw();
    } catch (err) {
      console.error('Cursor handler error:', err);
    }
  },
  onStrokeStart(s) {
    try {
      if (!s || !s.id || s.id === currentId) return;
      if (!s.start || typeof s.start.x !== 'number' || typeof s.start.y !== 'number') return;
      liveStrokes.set(s.id, { id:s.id, color:s.color, width:s.width, mode:s.mode, path:[s.start] });
      requestDraw();
    } catch (err) {
      console.error('Stroke start handler error:', err);
    }
  },
  onStrokePoint(p) {
    try {
      if (!p || !p.id || typeof p.x !== 'number' || typeof p.y !== 'number') return;
      const s = liveStrokes.get(p.id);
      if (!s) return;
      s.path.push({x:p.x, y:p.y});
      requestDraw();
    } catch (err) {
      console.error('Stroke point handler error:', err);
    }
  },
  onStrokeEnd(e) {
  },
  onCommitAck({ id, seq }) {
  },
  onOpCommit({ op }) {
    try {
      if (!op || !op.id || !Array.isArray(op.path)) return;
      liveStrokes.delete(op.id);
      const idx = ops.findIndex(existing => existing.id === op.id);
      if (idx >= 0) {
        ops[idx] = op;
      } else {
        ops.push(op);
      }
      rebuildStatic();
    } catch (err) {
      console.error('Op commit handler error:', err);
    }
  },
  onOpRemove(id) {
    try {
      if (!id) return;
      const idx = ops.findIndex(o=>o.id===id);
      if (idx>=0) { ops.splice(idx,1); rebuildStatic(); }
    } catch (err) {
      console.error('Op remove handler error:', err);
    }
  },
  onOpReadd(op) {
    try {
      if (!op || !op.id || !Array.isArray(op.path)) return;
      ops.push(op);
      rebuildStatic();
    } catch (err) {
      console.error('Op readd handler error:', err);
    }
  },
  onFullState(roomState) {
    try {
      if (!roomState || !Array.isArray(roomState.ops)) return;
      ops.splice(0, ops.length, ...roomState.ops);
      rebuildStatic();
    } catch (err) {
      console.error('Full state handler error:', err);
    }
  }
};

export const canvasHandlers = api;

export function initCanvas(ioSocket) {
  try {
    socket = ioSocket;
    resize();
    if (socket && socket.connected) {
      socket.emit('state:request');
    }
  } catch (err) {
    console.error('Canvas init error:', err);
  }
}
