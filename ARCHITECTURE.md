
# ARCHITECTURE

## Data Flow
1. **Input**: Pointer events produce batched points (rAF throttled).
2. **Client Prediction**: The local stroke renders immediately on the "live" layer.
3. **Event Stream**: Client emits `stroke:start`, `stroke:point`, `stroke:end`. Server rebroadcasts to others.
4. **Commit**: When a stroke ends, client sends `op:commit` with full path. Server appends to the **opLog** (per-room), assigns a `seq`, and broadcasts `op:commit:ack` to all. Clients move the stroke from live layer to static layer.
5. **Undo/Redo**: Any client can `undo`/`redo`. Server pops/pushes from opLog (global order) and broadcasts `op:remove`/`op:readd`. Clients re-render the static layer from opLog.

![Data Flow Diagram](./data-flow-diagram.png)

```
[Pointer] -> [Client Live Layer + emit] -> [Server] -> [Broadcast] -> [Other Clients Live Layer]
                                                       \-> [Commit] -> [opLog] -> [All Static Layers]
```

## WebSocket Protocol (Socket.IO)
- `join` {room, nickname?}
- `presence:state` {users[]}
- `cursor` {id, x, y}
- `stroke:start` {id, color, width, mode, start:{x,y}}
- `stroke:point` {id, x, y}
- `stroke:end` {id}
- `op:commit` {id, color, width, mode, path:[{x,y}], createdAt}
- `op:commit:ack` {id, seq}
- `undo` { }
- `redo` { }
- `op:remove` {id}
- `op:readd` {op}
- `state:request` { }
- `state:full` {ops:[], users:[]}

## Undo/Redo Strategy (Global)
- **Global stack** per room: `opLog` (array) + `redoStack` (array).
- `undo`: Pop last op from `opLog` (irrespective of author), push to `redoStack`, broadcast `op:remove`.
- `redo`: Pop from `redoStack`, push to `opLog`, broadcast `op:readd`.
- Clients **always** rebuild the static canvas from `opLog` after these operations (fast; ops are simple paths).

## Conflict Resolution
- **Z-order** is `seq` (monotonic). Later ops render above earlier ones.
- Simultaneous drawing simply interleaves by server receive order (Socket.IO preserves message order per connection).
- Eraser = `globalCompositeOperation="destination-out"` strokes. During full rebuild, each op is replayed in order to achieve identical result across clients.

## Performance Decisions
- Two canvases: **static** (committed ops) and **live** (in-progress strokes + cursors).
- rAF-driven **render loop** + point batching to reduce draw calls.
- Low-cost full rebuild: clear static canvas and replay ~N ops on undo/redo or late-join (tested to thousands of ops at 60fps on modern machines).

