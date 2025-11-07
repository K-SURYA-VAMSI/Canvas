
import { createDrawingState } from './drawing-state.js';

const COLORS = [
  '#ef4444','#f97316','#f59e0b','#eab308','#84cc16','#22c55e',
  '#10b981','#14b8a6','#06b6d4','#0ea5e9','#3b82f6','#6366f1',
  '#8b5cf6','#a855f7','#d946ef','#ec4899','#f43f5e'
];

function createRoom(name) {
  const state = createDrawingState(name);
  const users = new Map(); // id -> {id,nickname,color}
  let colorIdx = 0;

  function listUsers() {
    return Array.from(users.values());
  }

  return {
    name,
    addUser(id, nickname = null) {
      const color = COLORS[colorIdx++ % COLORS.length];
      const user = { id, nickname, color };
      users.set(id, user);
      return user;
    },
    removeUser(id) {
      users.delete(id);
    },
    listUsers,
    getUser(id) {
      return users.get(id) || null;
    },
    getPresence(selfId = null) {
      return { self: selfId ? users.get(selfId) || null : null, users: listUsers() };
    },
    getState() {
      return state.getState();
    },
    commitOp(op) {
      return state.commit(op);
    },
    undo() {
      return state.undo();
    },
    redo() {
      return state.redo();
    }
  };
}

export function createRooms() {
  const map = new Map(); // name -> room

  function getOrCreate(name) {
    if (!map.has(name)) {
      map.set(name, createRoom(name));
    }
    return map.get(name);
  }

  return { getOrCreate };
}
