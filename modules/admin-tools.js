// Admin tools: delete mode for removing placed builds and nature
// Usage: const AT = initAdminTools(ctx); AT.wire();
// ctx: { gameMap, btnDelete, buildings, Has, PositionX, PositionY, SpriteEl, ColliderCoreR, TypeKind, getGameStarted }
import { guardCall, warn } from './logger-enhanced.js';

export function initAdminTools(ctx = {}) {
  const {
    gameMap,
    btnDelete,
    buildings,
    Has, PositionX, PositionY, SpriteEl, ColliderCoreR, TypeKind,
    getGameStarted,
    removeFromGrid,
    removeFromNatureNodes,
    towerTargeting,
  } = ctx;

  let deleteActive = false;
  let towerTargetingRef = towerTargeting || null;
  const adminFlags = new Map();

  function setFlag(key, value) {
    const normalized = !!value;
    adminFlags.set(key, normalized);
    return normalized;
  }

  function getFlag(key, defaultValue = false) {
    return adminFlags.has(key) ? adminFlags.get(key) : defaultValue;
  }

  function toggleFlag(key) {
    const next = !getFlag(key, false);
    adminFlags.set(key, next);
    return next;
  }

  function setTowerTargeting(ref) {
    towerTargetingRef = ref || null;
  }

  function forceTowerHeadRotation(eid, deg) {
    if (!towerTargetingRef || typeof towerTargetingRef.getHeadEl !== 'function') {
      warn('[force-rotate] tower targeting unavailable');
      return;
    }
    const headEl = towerTargetingRef.getHeadEl(eid);
    if (!headEl) {
      warn('[force-rotate] no head', eid);
      return;
    }
    const targetEl = headEl.querySelector ? (headEl.querySelector('.sprite-head') || headEl) : headEl;
    if (!targetEl || !targetEl.style) {
      warn('[force-rotate] head lacks style', eid);
      return;
    }
    targetEl.style.transformOrigin = 'center';
    targetEl.style.transformBox = 'fill-box';
    targetEl.style.setProperty('--tower-rotation', `${deg}deg`);
    targetEl.style.willChange = targetEl.style.willChange || 'transform';
    try {
      const computed = (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function')
        ? window.getComputedStyle(targetEl).transform
        : targetEl.style.transform;
      console.debug('[force-rotate:applied]', computed);
    } catch (err) {
      console.debug('[force-rotate:applied]', err?.message || 'n/a');
    }
  }

  function setDeleteMode(active) {
    deleteActive = !!active;
    if (btnDelete) btnDelete.classList.toggle('active', deleteActive);
  }

  function toggleDeleteMode() {
    setDeleteMode(!deleteActive);
  }

  function deleteNearestAt(wx, wy) {
    let bestBuild = null, bestBuildDist = Infinity;
    for (const b of buildings) {
      if (!b || typeof b.x !== 'number' || typeof b.y !== 'number') continue;
      const d = Math.hypot(wx - b.x, wy - b.y);
      const core = (b.eid && ColliderCoreR[b.eid]) || 24;
      if (d < core * 1.1 && d < bestBuildDist) { bestBuild = b; bestBuildDist = d; }
    }

    let bestNature = null, bestNatureDist = Infinity, bestNatureEid = null;
    const typeIter = (Has && Has.Type) ? Has.Type : [];
    for (const eid of typeIter) {
      const t = TypeKind[eid];
      if (t !== 'tree' && t !== 'stone') continue;
      const x = PositionX[eid] || 0;
      const y = PositionY[eid] || 0;
      const d = Math.hypot(wx - x, wy - y);
      const core = ColliderCoreR[eid] || 24;
      if (d < core * 1.1 && d < bestNatureDist) { bestNature = eid; bestNatureDist = d; bestNatureEid = eid; }
    }

    if (bestBuild && bestBuildDist <= bestNatureDist) {
      if (bestBuild.el && bestBuild.el.parentElement) bestBuild.el.parentElement.removeChild(bestBuild.el);
      if (bestBuild.eid) {
        const eid = bestBuild.eid;
        if (typeof removeFromGrid === 'function') guardCall({ fn: removeFromGrid }, 'fn', eid);
        Has.Position && Has.Position.delete(eid);
        Has.Sprite && Has.Sprite.delete(eid);
        Has.Collider && Has.Collider.delete(eid);
        Has.Type && Has.Type.delete(eid);
        delete PositionX[eid]; delete PositionY[eid];
        delete SpriteEl[eid]; delete ColliderCoreR[eid];
        delete TypeKind[eid];
      }
      const idx = buildings.indexOf(bestBuild); if (idx >= 0) buildings.splice(idx, 1);
      return true;
    }

    if (bestNatureEid != null) {
      const eid = bestNatureEid;
      const el = SpriteEl[eid]; if (el && el.parentElement) el.parentElement.removeChild(el);
      if (typeof removeFromGrid === 'function') guardCall({ fn: removeFromGrid }, 'fn', eid);
      if (typeof removeFromNatureNodes === 'function') guardCall({ fn: removeFromNatureNodes }, 'fn', eid);
      Has.Position && Has.Position.delete(eid);
      Has.Sprite && Has.Sprite.delete(eid);
      Has.Collider && Has.Collider.delete(eid);
      Has.Type && Has.Type.delete(eid);
      Has.Harvestable && Has.Harvestable.delete(eid);
      delete PositionX[eid]; delete PositionY[eid];
      delete SpriteEl[eid]; delete ColliderCoreR[eid];
      delete TypeKind[eid];
      return true;
    }
    return false;
  }

  function wire() {
    if (btnDelete && !btnDelete._wired) {
      btnDelete._wired = true;
      btnDelete.addEventListener('click', (e) => { e.preventDefault(); toggleDeleteMode(); });
    }
    if (gameMap && !gameMap._adminWired) {
      gameMap._adminWired = true;
      gameMap.addEventListener('mousedown', (e) => {
        if (!deleteActive) return;
        if (!(getGameStarted ? getGameStarted() : true)) return;
        const rect = gameMap.getBoundingClientRect();
        const localX = e.clientX - rect.left;
        const localY = e.clientY - rect.top;
        const wx = (ctx.getWorldX ? ctx.getWorldX() : 0) + Math.max(0, Math.min(rect.width, localX));
        const wy = (ctx.getWorldY ? ctx.getWorldY() : 0) + Math.max(0, Math.min(rect.height, localY));
        const did = deleteNearestAt(wx, wy);
        if (did) { e.preventDefault(); e.stopPropagation(); }
      }, true);
    }
  }

  return {
    wire,
    setDeleteMode,
    toggleDeleteMode,
    isDeleteModeActive: () => deleteActive,
    adminFlags: adminFlags,
    set: setFlag,
    get: getFlag,
    toggle: toggleFlag,
    setTowerTargeting,
    forceTowerHeadRotation,
  };
}
