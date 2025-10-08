/**
 * Tooltip System - Clean, performance-focused building tooltips
 * 
 * Key improvements over old system:
 * - Single update loop instead of N requestAnimationFrame loops
 * - Template-based rendering
 * - Imports BUILD_COSTS (no duplication)
 * - Event-driven updates
 * - ~200 lines instead of 1600
 */

import { BUILD_COSTS } from './build-assets.js';

export class TooltipSystem {
  constructor(ctx = {}) {
    this.ctx = ctx;
    this.visible = null; // Currently visible tooltip { el, tooltipEl, kind, updateFn }
    this.tooltips = new Map(); // el -> tooltip data
    
    // Inject CSS
    this.injectCSS();
    
    // Global click handler to close tooltips
    document.addEventListener('mousedown', (e) => this.handleGlobalClick(e), true);
  }

  injectCSS() {
    if (document.getElementById('tooltip-system-css')) return;
    
    const style = document.createElement('style');
    style.id = 'tooltip-system-css';
    style.textContent = `
      .entity.build .build-tooltip {
        min-width: 240px;
        max-width: 380px;
        padding: 12px 14px;
        position: fixed;
        z-index: 10000;
        background: rgba(0, 0, 0, 0.9);
        border: 1px solid rgba(255, 255, 255, 0.2);
        border-radius: 8px;
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.15s ease;
        /* Keep visible for measurements, just transparent */
        visibility: visible;
        /* Force content to render even when off-screen */
        display: block !important;
        height: auto !important;
        /* Start off-screen until positioned */
        left: -9999px;
        top: -9999px;
      }
      .entity.build.show-tip {
        position: relative;
        z-index: 10000;
      }
      .entity.build.show-tip .build-tooltip {
        opacity: 1;
        pointer-events: auto;
      }
      .build-tooltip .tip-title {
        font-size: 15px;
        color: #fff;
      }
      .build-tooltip .tip-sub {
        font-size: 13px;
        color: rgba(255,255,255,0.75);
      }
      .build-tooltip .tip-body {
        margin-top: 8px;
        font-size: 13px;
        color: rgba(255,255,255,0.85);
      }
      .build-tooltip .tip-hp {
        margin-top: 8px;
        padding: 8px;
        background: rgba(0,0,0,0.3);
        border-radius: 4px;
        display: block;
      }
      .build-tooltip .tip-actions {
        margin-top: 12px;
        display: flex;
        gap: 8px;
      }
      .build-tooltip .tip-btn {
        flex: 1;
        padding: 8px;
        text-align: center;
        border-radius: 4px;
        cursor: pointer;
        font-weight: 600;
        transition: opacity 0.15s;
      }
      .build-tooltip .tip-btn:hover:not(.disabled) {
        opacity: 0.8;
      }
      .build-tooltip .tip-btn.disabled {
        opacity: 0.4;
        cursor: not-allowed;
      }
      .build-tooltip .tip-btn.upgrade {
        background: linear-gradient(to bottom, #4CAF50, #388E3C);
      }
      .build-tooltip .tip-btn.sell {
        background: linear-gradient(to bottom, #E57373, #C62828);
      }
      .build-tooltip .tip-btn.start-wave {
        background: linear-gradient(to bottom, #4a90e2, #2e5f9e);
        margin-bottom: 8px;
      }
      .build-tooltip .cost {
        font-weight: 700;
        color: #4CAF50;
      }
      .build-tooltip .cost.insufficient {
        color: #E57373;
      }
    `;
    document.head.appendChild(style);
  }

  /**
   * Register a building entity for tooltips
   */
  register(el, kind, eid) {
    if (!el || !kind) {
      console.warn('[Tooltip] Register called with invalid params', { el, kind, eid });
      return;
    }
    if (el._tooltipRegistered) {
      console.log('[Tooltip] Element already registered, skipping', kind, eid);
      return;
    }
    
    // Create tooltip element
    const tooltipEl = this.createTooltip(kind, eid);
    el.appendChild(tooltipEl);
    
    // Store reference
    this.tooltips.set(el, {
      kind,
      eid,
      tooltipEl,
      updateFn: null, // Dynamic update function (e.g., for upgrade costs)
    });
    
    // Click to show
    el.addEventListener('mousedown', (e) => {
      console.log('[Tooltip] Mousedown on', kind, 'button:', e.button);
      if (e.button !== 0) return;
      this.show(el);
      e.stopPropagation();
    });
    
    el._tooltipRegistered = true;
    console.log('[Tooltip] Registered', kind, 'eid:', eid, 'on element', el.className);
  }

  /**
   * Create tooltip DOM for a building type
   */
  createTooltip(kind, eid) {
    const div = document.createElement('div');
    div.className = 'build-tooltip';
    div.role = 'tooltip';
    
    const titleMap = {
      wall: 'Wall',
      door: 'Door',
      slowtrap: 'Slow Trap',
      crafting: 'Crafting Table',
      arrow: 'Arrow Tower',
      cannon: 'Cannon Tower',
      melee: 'Melee Tower',
      bomb: 'Bomb Tower',
      mage: 'Mage Tower',
      goldmine: 'Gold Mine',
      harvester: 'Harvester',
      stash: 'Gold Stash',
    };
    
    const title = titleMap[kind] || kind;
    
    // Stash has special layout with wave button
    if (kind === 'stash') {
      div.innerHTML = `
        <div class="tip-title">${title}</div>
        <div class="tip-sub">tier I Building</div>
        <div class="tip-hp"></div>
        <div class="tip-actions">
          <div class="tip-btn start-wave">Ready for Wave 1</div>
        </div>
        <div class="tip-actions">
          <div class="tip-btn upgrade">Upgrade</div>
          <div class="tip-btn sell disabled" style="opacity: 0.4; cursor: not-allowed;">Cannot Sell</div>
        </div>
      `;
    } else {
      div.innerHTML = `
        <div class="tip-title">${title}</div>
        <div class="tip-sub">tier I Building</div>
        <div class="tip-hp"></div>
        <div class="tip-actions">
          <div class="tip-btn upgrade">Upgrade</div>
          <div class="tip-btn sell">Sell</div>
        </div>
      `;
    }
    
    // Wire up buttons
    const upgradeBtn = div.querySelector('.upgrade');
    const sellBtn = div.querySelector('.sell');
    const waveBtn = div.querySelector('.start-wave');
    
    if (upgradeBtn) {
      upgradeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (upgradeBtn.classList.contains('disabled')) return;
        this.handleUpgrade(kind, eid);
      });
    }
    
    if (sellBtn && !sellBtn.classList.contains('disabled')) {
      sellBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.handleSell(kind, eid);
      });
    }
    
    if (waveBtn) {
      waveBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (waveBtn.classList.contains('disabled')) return;
        this.handleWaveStart();
      });
    }
    
    return div;
  }

  /**
   * Show tooltip for an element
   */
  show(el) {
    // Close previous
    if (this.visible && this.visible.el !== el) {
      this.hide();
    }
    
    const data = this.tooltips.get(el);
    if (!data) {
      console.warn('[Tooltip] No tooltip data for element', el);
      return;
    }
    
    el.classList.add('show-tip');
    this.visible = { el, ...data };
    
    // Show range indicator for towers
    if (['arrow', 'cannon', 'melee', 'bomb', 'mage'].includes(data.kind)) {
      this.showRangeIndicator(el, data.kind, data.eid);
    }
    
    // Update content (health, costs, etc.)
    this.update();
    
    // Position tooltip ONCE after content is fully updated
    // Use requestAnimationFrame to ensure DOM has painted and all content is rendered
    requestAnimationFrame(() => {
      if (this.visible && this.visible.el === el) {
        console.log('[Tooltip] Positioning after content update');
        this.positionTooltip(el, data.tooltipEl);
      }
    });
    
    console.log('[Tooltip] Showing tooltip for', data.kind, 'eid:', data.eid);
  }

  /**
   * Hide current tooltip
   */
  hide() {
    if (!this.visible) return;
    this.visible.el.classList.remove('show-tip');
    this.visible = null;
  }

  /**
   * Update current tooltip (called every frame)
   */
  update() {
    if (!this.visible) return;
    
    const { el, tooltipEl, kind, eid } = this.visible;
    if (!el || !tooltipEl) return;
    
    // Update health display
    this.updateHealth(tooltipEl, eid);
    
    // Update upgrade cost
    this.updateUpgradeCost(tooltipEl, kind, eid);
    
    // Update wave button for stash
    if (kind === 'stash') {
      this.updateWaveButton(tooltipEl);
      this.updateGoldZone(el);
    }
    
    // Update range indicator position for towers
    if (['arrow', 'cannon', 'melee', 'bomb', 'mage'].includes(kind)) {
      this.updateRangeIndicator(eid, kind);
    }
  }

  positionTooltip(el, tooltipEl) {
    try {
      const rect = el.getBoundingClientRect();
      const tooltipRect = tooltipEl.getBoundingClientRect();
      
      // Position above element
      const left = rect.left + (rect.width / 2) - (tooltipRect.width / 2);
      const top = rect.top - tooltipRect.height - 10;
      
      const finalLeft = Math.max(10, Math.min(window.innerWidth - tooltipRect.width - 10, left));
      const finalTop = Math.max(10, top);
      
      tooltipEl.style.left = `${finalLeft}px`;
      tooltipEl.style.top = `${finalTop}px`;
      
      // Debug: Only log if height seems wrong
      if (tooltipRect.height < 100) {
        console.warn('[Tooltip] Tooltip height seems too small:', tooltipRect.height, 'Content may not be rendering');
        console.log('[Tooltip] Full tooltip HTML:', tooltipEl.innerHTML);
        console.log('[Tooltip] Tooltip parent:', tooltipEl.parentElement);
        console.log('[Tooltip] Computed display:', window.getComputedStyle(tooltipEl).display);
        console.log('[Tooltip] Computed height:', window.getComputedStyle(tooltipEl).height);
      }
    } catch (e) {
      console.error('[Tooltip] Position error:', e);
    }
  }

  updateHealth(tooltipEl, eid) {
    const hpEl = tooltipEl.querySelector('.tip-hp');
    if (!hpEl) return;
    
    // Get health from ECS or building system
    const health = this.ctx.getBuildingHealth ? this.ctx.getBuildingHealth(eid) : null;
    if (!health) {
      hpEl.style.display = 'none';
      return;
    }
    
    hpEl.style.display = 'block';
    const pct = Math.round((health.current / health.max) * 100);
    hpEl.innerHTML = `<strong>HP:</strong> ${health.current} / ${health.max} (${pct}%)`;
  }

  updateUpgradeCost(tooltipEl, kind, eid) {
    const upgradeBtn = tooltipEl.querySelector('.upgrade');
    if (!upgradeBtn) return;
    
    const tier = this.ctx.getBuildingTier ? this.ctx.getBuildingTier(eid) : 1;
    const maxTier = 9;
    
    if (tier >= maxTier) {
      upgradeBtn.textContent = 'MAX TIER';
      upgradeBtn.classList.add('disabled');
      return;
    }
    
    // Calculate upgrade cost
    const baseCost = this.getUpgradeCost(kind, tier);
    const canAfford = this.ctx.canAfford ? this.ctx.canAfford(baseCost) : true;
    
    upgradeBtn.textContent = `Upgrade (${baseCost.gold || 0}g)`;
    upgradeBtn.classList.toggle('disabled', !canAfford);
  }

  getUpgradeCost(kind, tier) {
    // Simple formula: base cost * tier * 2
    const baseCost = BUILD_COSTS[kind] || { wood: 10, stone: 10 };
    return {
      gold: tier * 100,
      wood: (baseCost.wood || 0) * tier,
      stone: (baseCost.stone || 0) * tier,
    };
  }

  handleUpgrade(kind, eid) {
    if (this.ctx.onUpgrade) {
      this.ctx.onUpgrade(eid, kind);
    }
  }

  handleSell(kind, eid) {
    if (this.ctx.onSell) {
      this.ctx.onSell(eid, kind);
    }
    this.hide();
  }

  handleWaveStart() {
    if (this.ctx.onWaveStart) {
      this.ctx.onWaveStart();
    }
  }

  updateWaveButton(tooltipEl) {
    const waveBtn = tooltipEl.querySelector('.start-wave');
    if (!waveBtn) return;
    
    // Get wave state from context
    const waveState = this.ctx.getWaveState ? this.ctx.getWaveState() : null;
    const dayNumber = this.ctx.getDayNumber ? this.ctx.getDayNumber() : 1;
    
    if (!waveState) {
      waveBtn.textContent = 'Ready for Wave 1';
      waveBtn.classList.add('disabled');
      return;
    }
    
    const { wave, phase } = waveState;
    const isLearningDay = dayNumber === 1;
    const canStart = !isLearningDay && phase === 'idle';
    
    if (canStart) {
      waveBtn.textContent = `Start Wave ${wave}`;
      waveBtn.classList.remove('disabled');
      waveBtn.style.background = 'linear-gradient(to bottom, #4a90e2, #2e5f9e)';
      waveBtn.style.opacity = '1';
    } else if (isLearningDay) {
      waveBtn.textContent = 'Day 1 - No Waves';
      waveBtn.classList.add('disabled');
      waveBtn.style.opacity = '0.5';
    } else {
      waveBtn.textContent = `Wave ${wave} at Night`;
      waveBtn.classList.add('disabled');
      waveBtn.style.opacity = '0.5';
    }
  }

  updateGoldZone(stashEl) {
    // Show 20x20 tile gold zone around stash
    const entities = document.getElementById('entities');
    if (!entities) return;
    
    let overlay = entities.querySelector('#gold-zone-overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'gold-zone-overlay';
      overlay.style.cssText = `
        position: absolute;
        pointer-events: none;
        z-index: 5;
      `;
      entities.appendChild(overlay);
    }
    
    // Get world position and camera offset
    const worldX = this.ctx.getWorldX ? this.ctx.getWorldX() : 0;
    const worldY = this.ctx.getWorldY ? this.ctx.getWorldY() : 0;
    const tileSize = this.ctx.getTileSize ? this.ctx.getTileSize() : 40;
    
    // Get stash world position from buildings array
    const buildings = this.ctx.getBuildings ? this.ctx.getBuildings() : [];
    const stash = buildings.find(b => b.type === 'stash');
    if (!stash) return;
    
    // Draw border rectangle instead of individual tiles (much cleaner)
    overlay.innerHTML = `
      <div style="
        position: absolute;
        left: ${stash.x - worldX - 10 * tileSize}px;
        top: ${stash.y - worldY - 10 * tileSize}px;
        width: ${20 * tileSize}px;
        height: ${20 * tileSize}px;
        background: rgba(255, 215, 0, 0.08);
        border: 3px solid rgba(255, 215, 0, 0.6);
        border-radius: 4px;
        box-shadow: 0 0 20px rgba(255, 215, 0, 0.3);
        box-sizing: border-box;
      "></div>
    `;
  }

  showRangeIndicator(el, kind, eid) {
    const entities = document.getElementById('entities');
    if (!entities) return;
    
    // Remove existing
    this.hideRangeIndicator();
    
    // Get tower range
    const ranges = {
      arrow: 200,
      cannon: 180,
      melee: 80,
      bomb: 220,
      mage: 160,
    };
    const range = ranges[kind] || 150;
    
    // Get world position and camera offset
    const worldX = this.ctx.getWorldX ? this.ctx.getWorldX() : 0;
    const worldY = this.ctx.getWorldY ? this.ctx.getWorldY() : 0;
    
    // Get building position
    const buildings = this.ctx.getBuildings ? this.ctx.getBuildings() : [];
    const building = buildings.find(b => b.eid === eid);
    if (!building) return;
    
    // Create range indicator
    const indicator = document.createElement('div');
    indicator.id = 'tower-range-indicator';
    indicator.style.cssText = `
      position: absolute;
      left: ${building.x - worldX - range}px;
      top: ${building.y - worldY - range}px;
      width: ${range * 2}px;
      height: ${range * 2}px;
      border: 2px solid rgba(100, 200, 255, 0.6);
      border-radius: 50%;
      background: rgba(100, 200, 255, 0.1);
      pointer-events: none;
      z-index: 10;
      box-shadow: 0 0 20px rgba(100, 200, 255, 0.4);
    `;
    entities.appendChild(indicator);
  }

  hideRangeIndicator() {
    const entities = document.getElementById('entities');
    if (!entities) return;
    const indicator = entities.querySelector('#tower-range-indicator');
    if (indicator) indicator.remove();
  }

  updateRangeIndicator(eid, kind) {
    const entities = document.getElementById('entities');
    const indicator = entities && entities.querySelector('#tower-range-indicator');
    if (!indicator) return;
    
    // Get tower range
    const ranges = {
      arrow: 200,
      cannon: 180,
      melee: 80,
      bomb: 220,
      mage: 160,
    };
    const range = ranges[kind] || 150;
    
    // Get world position and camera offset
    const worldX = this.ctx.getWorldX ? this.ctx.getWorldX() : 0;
    const worldY = this.ctx.getWorldY ? this.ctx.getWorldY() : 0;
    
    // Get building position
    const buildings = this.ctx.getBuildings ? this.ctx.getBuildings() : [];
    const building = buildings.find(b => b.eid === eid);
    if (!building) return;
    
    // Update position
    indicator.style.left = `${building.x - worldX - range}px`;
    indicator.style.top = `${building.y - worldY - range}px`;
  }

  /**
   * Hide tooltip and clean up gold zone
   */
  hide() {
    if (!this.visible) return;
    
    // Clear gold zone if hiding stash tooltip
    if (this.visible.kind === 'stash') {
      const entities = document.getElementById('entities');
      const overlay = entities && entities.querySelector('#gold-zone-overlay');
      if (overlay) overlay.remove();
    }
    
    // Clear range indicator
    this.hideRangeIndicator();
    
    this.visible.el.classList.remove('show-tip');
    this.visible = null;
  }

  handleGlobalClick(e) {
    if (e.button !== 0) return;
    if (!this.visible) return;
    
    // Check if click is inside visible tooltip or its element
    const { el, tooltipEl } = this.visible;
    if (el.contains(e.target) || tooltipEl.contains(e.target)) return;
    
    // Click outside - close tooltip
    this.hide();
  }
}

export function createTooltipSystem(ctx) {
  return new TooltipSystem(ctx);
}
