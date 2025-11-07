
import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
import { createRooms } from './rooms.js';

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

const __dirname = dirname(fileURLToPath(import.meta.url));

app.use('/client', express.static(resolve(__dirname, '../client')));
app.get('/socket.io/socket.io.esm.min.js', (req, res) => {
  res.redirect('/socket.io/socket.io.js');
});
app.get('/', (req, res) => res.redirect('/client/index.html'));

const rooms = createRooms();

io.on('connection', (socket) => {
  let activeRoom = null;
  let user = null;

  socket.on('error', (err) => {
    console.error('Socket error:', err);
  });

  socket.on('ping', () => {
    try {
      socket.emit('pong');
    } catch (err) {
      console.error('Ping error:', err);
    }
  });

  socket.on('join', ({ room='lobby', nickname=null }={}) => {
    try {
      if (typeof room !== 'string' || room.length > 50) {
        socket.emit('error', { message: 'Invalid room name' });
        return;
      }
      activeRoom = rooms.getOrCreate(room);
      socket.join(room);
      user = activeRoom.addUser(socket.id, nickname);
      const presenceUsers = activeRoom.listUsers();
      socket.emit('presence:state', { self: user, users: presenceUsers });
      socket.to(activeRoom.name).emit('presence:state', { self: null, users: presenceUsers });
      socket.emit('state:full', activeRoom.getState());
    } catch (err) {
      console.error('Join error:', err);
      socket.emit('error', { message: 'Failed to join room' });
    }
  });

  socket.on('cursor', (data) => {
    try {
      if (!activeRoom) return;
      const {x, y} = data || {};
      if (typeof x !== 'number' || typeof y !== 'number' || !isFinite(x) || !isFinite(y)) return;
      io.to(activeRoom.name).emit('cursor', { id: socket.id, x, y, color: user?.color });
    } catch (err) {
      console.error('Cursor error:', err);
    }
  });

  socket.on('stroke:start', (s) => {
    try {
      if (!activeRoom || !user) return;
      if (!s || !s.id || !s.start || typeof s.start.x !== 'number' || typeof s.start.y !== 'number') return;
      io.to(activeRoom.name).emit('stroke:start', s);
    } catch (err) {
      console.error('Stroke start error:', err);
    }
  });

  socket.on('stroke:point', (p) => {
    try {
      if (!activeRoom || !user) return;
      if (!p || !p.id || typeof p.x !== 'number' || typeof p.y !== 'number') return;
      io.to(activeRoom.name).emit('stroke:point', p);
    } catch (err) {
      console.error('Stroke point error:', err);
    }
  });

  socket.on('stroke:end', (e) => {
    try {
      if (!activeRoom || !user) return;
      if (!e || !e.id) return;
      io.to(activeRoom.name).emit('stroke:end', e);
    } catch (err) {
      console.error('Stroke end error:', err);
    }
  });

  socket.on('op:commit', (op) => {
    try {
      if (!activeRoom || !user) return;
      if (!op || !op.id || !Array.isArray(op.path)) {
        socket.emit('error', { message: 'Invalid operation data' });
        return;
      }
      const committed = activeRoom.commitOp({ ...op, userId: socket.id });
      io.to(activeRoom.name).emit('op:commit', { op: committed });
      socket.emit('op:commit:ack', { id: committed.id, seq: committed.seq });
    } catch (err) {
      console.error('Commit error:', err);
      socket.emit('error', { message: 'Failed to commit operation' });
    }
  });

  socket.on('undo', () => {
    try {
      if (!activeRoom) return;
      const removed = activeRoom.undo();
      if (removed) io.to(activeRoom.name).emit('op:remove', { id: removed.id });
    } catch (err) {
      console.error('Undo error:', err);
    }
  });

  socket.on('redo', () => {
    try {
      if (!activeRoom) return;
      const readded = activeRoom.redo();
      if (readded) io.to(activeRoom.name).emit('op:readd', { op: readded });
    } catch (err) {
      console.error('Redo error:', err);
    }
  });

  socket.on('state:request', () => {
    try {
      if (!activeRoom) return;
      socket.emit('state:full', activeRoom.getState());
    } catch (err) {
      console.error('State request error:', err);
    }
  });

  socket.on('disconnect', () => {
    try {
      if (!activeRoom) return;
      activeRoom.removeUser(socket.id);
      const presenceUsers = activeRoom.listUsers();
      io.to(activeRoom.name).emit('presence:state', { self: null, users: presenceUsers });
      activeRoom = null;
      user = null;
    } catch (err) {
      console.error('Disconnect error:', err);
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log('✅ Server listening on http://localhost:' + PORT));

server.on('error', (err) => {
  console.error('Server error:', err);
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use. Try a different port.`);
    process.exit(1);
  }
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught exception:', err);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled rejection at:', promise, 'reason:', reason);
});
