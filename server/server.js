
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

// Static client & socket.io ESM client
app.use('/client', express.static(resolve(__dirname, '../client')));
app.get('/socket.io/socket.io.esm.min.js', (req, res) => {
  // Serve ESM build hosted by server (Socket.IO provides a CDN file, but we avoid internet)
  // Minimal shim: redirect to the UMD path served by socket.io and let modern browsers import it.
  res.redirect('/socket.io/socket.io.js');
});
app.get('/', (req, res) => res.redirect('/client/index.html'));

const rooms = createRooms();

io.on('connection', (socket) => {
  let activeRoom = null;
  let user = null;

  socket.on('ping', ()=> socket.emit('pong'));

  socket.on('join', ({ room='lobby', nickname=null }={}) => {
    activeRoom = rooms.getOrCreate(room);
    socket.join(room);
    user = activeRoom.addUser(socket.id, nickname);
    const presenceUsers = activeRoom.listUsers();
    // notify the joining user with self reference
    socket.emit('presence:state', { self: user, users: presenceUsers });
    // notify everyone else about updated roster (self remains unchanged client-side)
    socket.to(activeRoom.name).emit('presence:state', { self: null, users: presenceUsers });
    // Send full state
    socket.emit('state:full', activeRoom.getState());
  });

  socket.on('cursor', ({x,y}) => {
    if (!activeRoom) return;
    io.to(activeRoom.name).emit('cursor', { id: socket.id, x, y, color: user?.color });
  });

  socket.on('stroke:start', (s) => {
    if (!activeRoom || !user) return;
    io.to(activeRoom.name).emit('stroke:start', s);
  });
  socket.on('stroke:point', (p) => {
    if (!activeRoom || !user) return;
    io.to(activeRoom.name).emit('stroke:point', p);
  });
  socket.on('stroke:end', (e) => {
    if (!activeRoom || !user) return;
    io.to(activeRoom.name).emit('stroke:end', e);
  });

  socket.on('op:commit', (op) => {
    if (!activeRoom || !user) return;
    const committed = activeRoom.commitOp({ ...op, userId: socket.id });
    io.to(activeRoom.name).emit('op:commit', { op: committed });
    socket.emit('op:commit:ack', { id: committed.id, seq: committed.seq });
  });

  socket.on('undo', () => {
    if (!activeRoom) return;
    const removed = activeRoom.undo();
    if (removed) io.to(activeRoom.name).emit('op:remove', { id: removed.id });
  });

  socket.on('redo', () => {
    if (!activeRoom) return;
    const readded = activeRoom.redo();
    if (readded) io.to(activeRoom.name).emit('op:readd', { op: readded });
  });

  socket.on('state:request', ()=> {
    if (!activeRoom) return;
    socket.emit('state:full', activeRoom.getState());
  });

  socket.on('disconnect', () => {
    if (!activeRoom) return;
    activeRoom.removeUser(socket.id);
    const presenceUsers = activeRoom.listUsers();
    io.to(activeRoom.name).emit('presence:state', { self: null, users: presenceUsers });
    activeRoom = null;
    user = null;
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log('✅ Server listening on http://localhost:' + PORT));
