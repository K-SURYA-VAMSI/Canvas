
export function createDrawingState(name) {
  const opLog = [];     // committed ops in order
  const redoStack = []; // undone ops for redo
  let seq = 0;

  function commit(op) {
    // op: {id,color,width,mode,path[],userId,createdAt}
    const committed = {
      ...op,
      path: Array.isArray(op.path) ? op.path.map(p => ({ x: p.x, y: p.y })) : [],
      createdAt: op.createdAt ?? Date.now(),
      seq: ++seq
    };
    opLog.push(committed);
    redoStack.length = 0;
    return committed;
  }
  function undo() {
    if (opLog.length === 0) return null;
    const removed = opLog.pop();
    redoStack.push(removed);
    return removed;
  }
  function redo() {
    if (redoStack.length === 0) return null;
    const op = redoStack.pop();
    opLog.push(op);
    return op;
  }
  function getState() {
    return { room:name, ops: opLog.slice() };
  }
  return { commit, undo, redo, getState };
}
