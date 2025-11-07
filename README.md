
# Real-Time Collaborative Drawing Canvas

Vanilla JS + HTML5 Canvas on the client, Node.js + Socket.IO on the server.  
No frameworks, no drawing libraries.

## 🧪 Quick Start

```bash
npm install
npm start
```

Now open two browser windows at: http://localhost:3000

Deployed using Render: https://collaborative-canvas-fruk.onrender.com/

## ✨ Features
- Brush + Eraser, colors, stroke width
- Real-time sync (streamed points, not just after stroke ends)
- Live cursors with user colors
- Global Undo/Redo (affects everyone in the room)
- Conflict resolution (timestamp order — last writer wins on z-order)
- Online user list with persistent colors per session
- Room support via `?room=ROOM_ID` (defaults to `lobby`)

## 🧰 Testing Multi-User
Open two or more tabs/windows to the same `?room=` URL. Draw simultaneously, use Undo/Redo. You’ll see everyone’s cursors and strokes live.

## ⚠️ Known Limitations
- State is in-memory only; restart loses history.
- Eraser uses compositing; removing a past stroke requires a cheap full re-render of the static layer from the op log.
- No authentication; users are anonymous session IDs.



