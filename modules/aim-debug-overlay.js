// Aim debug overlay: draws tower targeting visuals when aimDebug is enabled
// Provides a lightweight canvas overlay attached to the game map container

export function createAimDebugOverlay(options = {}) {
  const {
    parent,
    getWorldOffset = () => ({ worldX: 0, worldY: 0 }),
    getPixelRatio = () => (typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1),
  } = options;

  if (!parent || typeof parent.appendChild !== 'function') {
    return null;
  }

  const canvas = document.createElement('canvas');
  canvas.className = 'aim-debug-overlay';
  canvas.style.position = 'absolute';
  canvas.style.left = '0';
  canvas.style.top = '0';
  canvas.style.pointerEvents = 'none';
  canvas.style.zIndex = '90';
  canvas.width = 0;
  canvas.height = 0;
  parent.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    parent.removeChild(canvas);
    return null;
  }

  const entries = new Map();
  let lastDraw = 0;

  function resizeIfNeeded() {
    const width = parent.clientWidth;
    const height = parent.clientHeight;
    const pr = getPixelRatio();
    const targetWidth = Math.max(1, Math.floor(width * pr));
    const targetHeight = Math.max(1, Math.floor(height * pr));
    if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    }
    return pr;
  }

  function record(eid, data) {
    entries.set(eid, data);
  }

  function flush(nowTs) {
    if (!canvas.isConnected) return;
    if ((nowTs - lastDraw) < 100) {
      entries.clear();
      return;
    }
    lastDraw = nowTs;
    const pr = resizeIfNeeded();
    ctx.save();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.scale(pr, pr);
    ctx.lineWidth = 1.5;
    ctx.font = '12px monospace';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.strokeStyle = 'rgba(255, 80, 80, 0.9)';

    const { worldX = 0, worldY = 0 } = getWorldOffset() || {};

    for (const data of entries.values()) {
      const towerX = data.towerX - worldX;
      const towerY = data.towerY - worldY;
      const targetX = data.targetX - worldX;
      const targetY = data.targetY - worldY;
      const angleDeg = typeof data.angleDeg === 'number' ? data.angleDeg : 0;

      // Draw line from tower to target
      ctx.beginPath();
      ctx.moveTo(towerX, towerY);
      ctx.lineTo(targetX, targetY);
      ctx.stroke();

      // Draw heading arrow (20px)
      const angleRad = angleDeg * Math.PI / 180;
      const arrowLen = 24;
      const hx = towerX + Math.cos(angleRad) * arrowLen;
      const hy = towerY + Math.sin(angleRad) * arrowLen;
      ctx.beginPath();
      ctx.moveTo(towerX, towerY);
      ctx.lineTo(hx, hy);
      ctx.strokeStyle = 'rgba(80, 160, 255, 0.9)';
      ctx.stroke();

      // Arrowhead
      const headSize = 6;
      const left = angleRad + Math.PI * 0.75;
      const right = angleRad - Math.PI * 0.75;
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(hx + Math.cos(left) * headSize, hy + Math.sin(left) * headSize);
      ctx.lineTo(hx + Math.cos(right) * headSize, hy + Math.sin(right) * headSize);
      ctx.closePath();
      ctx.fillStyle = 'rgba(80, 160, 255, 0.9)';
      ctx.fill();

      // Label angle
      ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.fillText(`${angleDeg.toFixed(1)}°`, towerX + 8, towerY - 6);
      ctx.strokeStyle = 'rgba(255, 80, 80, 0.9)';
    }

    ctx.restore();
    entries.clear();
  }

  function clear() {
    entries.clear();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  function destroy() {
    clear();
    if (canvas.parentElement) {
      canvas.parentElement.removeChild(canvas);
    }
  }

  return {
    record,
    flush,
    clear,
    destroy,
    canvas,
  };
}
