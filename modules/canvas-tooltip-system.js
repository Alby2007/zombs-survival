/**
 * Canvas Tooltip System - Comprehensive canvas-based UI for building tooltips
 * 
 * Replaces DOM-based tooltips with direct canvas rendering for:
 * - Better performance (no DOM queries/reflows)
 * - Predictable positioning (world coords)
 * - Camera-aware rendering
 * - No CSS conflicts
 */

import { BUILD_COSTS } from './build-assets.js';
import { getUpgradeCost as getActualUpgradeCost } from './building-tiers.js';
import { debug } from './logger-enhanced.js';

export class CanvasTooltipSystem {
  constructor(ctx = {}) {
    this.ctx = ctx;
    this.visible = null; // { worldX, worldY, kind, eid, screenBounds: {...} }
    this.hoveredButton = null; // 'upgrade', 'sell', 'wave'
    this.mouseX = 0;
    this.mouseY = 0;
    
    debug('[CanvasTooltip] Initialized');
  }

  /**
   * Show tooltip for a building at world coordinates
   */
  show(worldX, worldY, kind, eid) {
    // If switching to a different building, ensure clean transition
    const switchingBuildings = this.visible && this.visible.eid !== eid;
    if (switchingBuildings) {
      // Clear previous state before showing new tooltip
      this.hoveredButton = null;
      
      // Hide old DOM range indicator if present
      if (this.ctx.hideTowerRangeIndicator) {
        this.ctx.hideTowerRangeIndicator();
      }
    }
    
    this.visible = {
      worldX,
      worldY,
      kind,
      eid,
      buttons: [],
      screenBounds: null
    };
    
    // Enable pointer events on the tooltip canvas immediately
    const tooltipCanvas = document.getElementById('tooltip-canvas');
    if (tooltipCanvas) {
      tooltipCanvas.style.pointerEvents = 'auto';
    }
  }

  /**
   * Hide current tooltip
   */
  hide() {
    this.visible = null;
    this.hoveredButton = null;
    
    // Hide old DOM-based tower range indicator if present
    if (this.ctx.hideTowerRangeIndicator) {
      this.ctx.hideTowerRangeIndicator();
    }
    
    // Disable pointer events when tooltip is hidden
    const tooltipCanvas = document.getElementById('tooltip-canvas');
    if (tooltipCanvas) {
      tooltipCanvas.style.pointerEvents = 'none';
    }
  }

  /**
   * Update mouse position for hover detection
   */
  updateMouse(screenX, screenY) {
    this.mouseX = screenX;
    this.mouseY = screenY;

    // Update hovered button
    if (this.visible && this.visible.buttons) {
      this.hoveredButton = null;
      for (const btn of this.visible.buttons) {
        if (this.pointInRect(screenX, screenY, btn)) {
          if (!btn.disabled) {
            this.hoveredButton = btn.action;
          }
          break;
        }
      }
    }
  }

  /**
   * Handle click - returns action if button clicked
   */
  handleClick(screenX, screenY) {
    if (!this.visible || !this.visible.buttons) {
      return null;
    }

    // Check if clicked on any button
    for (const btn of this.visible.buttons) {
      if (this.pointInRect(screenX, screenY, btn)) {
        if (!btn.disabled) {
          return { action: btn.action, kind: this.visible.kind, eid: this.visible.eid };
        }
        // Clicked disabled button - still counts as "inside tooltip"
        return { action: 'inside-tooltip' };
      }
    }

    // Check if click is inside tooltip bounds
    if (this.visible.screenBounds) {
      const bounds = this.visible.screenBounds;
      if (this.pointInRect(screenX, screenY, bounds)) {
        return { action: 'inside-tooltip' }; // Don't close
      }
    }

    // Click was outside tooltip
    return null;
  }

  /**
   * Main render function - called every frame
   */
  render(canvasCtx, camera) {
    if (!this.visible) return;

    const { worldX, worldY, kind, eid } = this.visible;
    
    // Auto-hide if player is too far from building
    if (this.ctx.getPlayerPosition) {
      const playerPos = this.ctx.getPlayerPosition();
      if (playerPos) {
        const dx = worldX - playerPos.x;
        const dy = worldY - playerPos.y;
        const distance = Math.hypot(dx, dy);
        const MAX_TOOLTIP_DISTANCE = 400; // Hide tooltip if player is 400px away
        
        if (distance > MAX_TOOLTIP_DISTANCE) {
          this.hide();
          return;
        }
      }
    }

    // Convert world to screen coords
    const screenX = worldX - camera.x;
    const screenY = worldY - camera.y;

    // Tooltip dimensions (increased width for full resource names)
    const tooltipWidth = 460;
    const isStash = kind === 'stash';
    const isTower = ['arrow', 'cannon', 'melee', 'bomb', 'mage'].includes(kind);
    const isGoldMine = kind === 'goldmine';
    const baseHeight = isStash ? 220 : (isTower ? 260 : (isGoldMine ? 200 : 180)); // Gold mine has taller health box

    // Position above building (increased offset for better spacing)
    let tooltipX = screenX - tooltipWidth / 2;
    let tooltipY = screenY - baseHeight - 60; // Increased from 30 to 60

    // Keep on screen
    tooltipX = Math.max(10, Math.min(canvasCtx.canvas.width - tooltipWidth - 10, tooltipX));
    tooltipY = Math.max(10, tooltipY);

    // Store bounds for click detection
    this.visible.screenBounds = {
      x: tooltipX,
      y: tooltipY,
      width: tooltipWidth,
      height: baseHeight
    };

    // Clear button list
    this.visible.buttons = [];

    // Draw range indicator FIRST (below tooltip) for towers
    if (['arrow', 'cannon', 'melee', 'bomb', 'mage'].includes(kind)) {
      this.drawRangeIndicator(canvasCtx, screenX, screenY, kind);
    }

    // Draw gold zone FIRST (below tooltip) for stash
    if (kind === 'stash') {
      this.drawGoldZone(canvasCtx, screenX, screenY);
    }

    // Draw tooltip background (above range/zone indicators)
    this.drawTooltipBackground(canvasCtx, tooltipX, tooltipY, tooltipWidth, baseHeight);

    // Draw content
    let contentY = tooltipY + 20;
    contentY = this.drawTitle(canvasCtx, tooltipX, contentY, tooltipWidth, kind);
    contentY = this.drawHealth(canvasCtx, tooltipX, contentY, tooltipWidth, eid, kind);
    contentY = this.drawTowerStats(canvasCtx, tooltipX, contentY, tooltipWidth, kind, eid);
    contentY = this.drawButtons(canvasCtx, tooltipX, contentY, tooltipWidth, kind, eid);
  }

  drawTooltipBackground(ctx, x, y, width, height) {
    // Shadow
    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 4;

    // Background
    ctx.fillStyle = 'rgba(20, 20, 20, 0.85)';
    this.roundRect(ctx, x, y, width, height, 8, true, false);

    // Reset shadow
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;

    // Border
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1;
    this.roundRect(ctx, x, y, width, height, 8, false, true);
  }

  drawTitle(ctx, x, y, width, kind) {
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

    // Title
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(title, x + 14, y);

    // Subtitle
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.font = '13px sans-serif';
    ctx.fillText('tier I Building', x + 14, y + 22);

    // Auto-advance toggle for stash
    if (kind === 'stash') {
      this.drawAutoAdvanceToggle(ctx, x, y, width);
    }

    return y + 48;
  }

  drawAutoAdvanceToggle(ctx, x, y, width) {
    const autoAdvance = this.ctx.getWaveAutoAdvance ? this.ctx.getWaveAutoAdvance() : false;
    
    // Toggle switch position (top right)
    const toggleWidth = 40;
    const toggleHeight = 20;
    const toggleX = x + width - toggleWidth - 14;
    const toggleY = y + 2;
    
    // Label
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText('Auto', toggleX - 6, toggleY + 3);
    
    // Toggle track
    ctx.fillStyle = autoAdvance ? '#4CAF50' : 'rgba(100, 100, 100, 0.6)';
    this.roundRect(ctx, toggleX, toggleY, toggleWidth, toggleHeight, toggleHeight / 2, true, false);
    
    // Toggle knob
    const knobRadius = 16;
    const knobX = autoAdvance ? toggleX + toggleWidth - knobRadius - 2 : toggleX + knobRadius - 4;
    const knobY = toggleY + toggleHeight / 2;
    
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(knobX, knobY, knobRadius / 2, 0, Math.PI * 2);
    ctx.fill();
    
    // Register toggle as clickable button
    const toggleBtn = {
      x: toggleX - 40, // Include "Auto" label in clickable area
      y: toggleY,
      width: toggleWidth + 46,
      height: toggleHeight,
      action: 'toggleAutoAdvance',
      disabled: false
    };
    
    this.visible.buttons.push(toggleBtn);
  }

  drawHealth(ctx, x, y, width, eid, kind) {
    const health = this.ctx.getBuildingHealth ? this.ctx.getBuildingHealth(eid) : null;
    if (!health) return y;

    // Round HP values to avoid floating point display issues
    const current = Math.round(health.current);
    const max = Math.round(health.max);
    const pct = Math.round((health.current / health.max) * 100);

    // Check if this is a gold mine to add generation stat
    const isGoldMine = kind === 'goldmine';
    const boxHeight = isGoldMine ? 52 : 32; // Taller box for gold mine

    // HP Background
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    this.roundRect(ctx, x + 14, y, width - 28, boxHeight, 4, true, false);

    // HP Text
    ctx.fillStyle = '#ffffff';
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`HP: ${current} / ${max} (${pct}%)`, x + 22, y + 10);

    // Add generation stat for gold mine
    if (isGoldMine) {
      const tier = this.ctx.getBuildingTier ? this.ctx.getBuildingTier(eid) : 1;
      const goldPerSecond = this.ctx.getGoldMineRate ? this.ctx.getGoldMineRate(tier) : 4;
      ctx.fillText(`Generation: ${goldPerSecond} gold/second`, x + 22, y + 30);
    }

    return y + boxHeight + 12;
  }

  drawTowerStats(ctx, x, y, width, kind, eid) {
    // Only show stats for towers (gold mine stats are now in health box)
    const towerTypes = ['arrow', 'cannon', 'melee', 'bomb', 'mage'];
    if (!towerTypes.includes(kind)) return y;

    // Get tower stats from context
    const stats = this.ctx.getTowerStats ? this.ctx.getTowerStats(eid, kind) : null;
    if (!stats) return y;

    // Tower stats
    const tileSize = this.ctx.getTileSize ? this.ctx.getTileSize() : 64;
    const rangeInTiles = (stats.range / tileSize).toFixed(1);

    // Convert attack speed to projectiles per second
    const projectilesPerSec = (1000 / stats.attackSpeed).toFixed(1);

    // Calculate height based on content
    const hasAOE = stats.aoeRadius && stats.aoeDamage;
    const statsHeight = hasAOE ? 90 : 70;

    // Stats Background
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    this.roundRect(ctx, x + 14, y, width - 28, statsHeight, 4, true, false);

    // Stats Text
    ctx.fillStyle = '#ffffff';
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    const leftX = x + 22;
    let lineY = y + 10;

    // Range (in tiles)
    ctx.fillText(`Range: ${rangeInTiles} tiles`, leftX, lineY);
    lineY += 20;

    // Attack Speed (projectiles per second)
    ctx.fillText(`Attack Speed: ${projectilesPerSec} proj/s`, leftX, lineY);
    lineY += 20;
    
    // Damage
    ctx.fillText(`Damage: ${stats.damage}`, leftX, lineY);
    lineY += 20;

    // Special properties for bomb tower
    if (hasAOE) {
      const aoeRadiusInTiles = (stats.aoeRadius / tileSize).toFixed(1);
      ctx.fillText(`AOE Radius: ${aoeRadiusInTiles} tiles`, leftX, lineY);
      lineY += 20;
      ctx.fillText(`AOE Damage: ${stats.aoeDamage}`, leftX, lineY);
    }

    return y + statsHeight + 12;
  }

  drawButtons(ctx, x, y, width, kind, eid) {
    const isStash = kind === 'stash';
    const btnHeight = 48; // Increased from 36 to 48 for two-line text
    const btnGap = 8;
    const btnWidth = (width - 28 - btnGap) / 2;

    // Wave button for stash
    if (isStash) {
      const waveState = this.ctx.getWaveState ? this.ctx.getWaveState() : null;
      const autoAdvance = this.ctx.getWaveAutoAdvance ? this.ctx.getWaveAutoAdvance() : false;
      
      let waveText = 'Ready for Wave 1';
      let waveDisabled = true;

      if (waveState) {
        const { wave, phase, canQueue, isQueued, lastCompleted } = waveState;
        
        if (autoAdvance) {
          // Auto-advance mode: button is always disabled and shows info
          if (phase === 'spawning' || phase === 'active' || phase === 'overwhelm') {
            waveText = `Wave ${wave} Active`;
          } else if (phase === 'complete') {
            waveText = `Wave ${wave + 1} Auto-Queued`;
          } else {
            waveText = `Auto: Wave ${wave} at Night`;
          }
          waveDisabled = true; // Always disabled in auto mode
        } else {
          // Manual mode: original logic
          if (canQueue) {
            // Button is enabled - player can queue next wave
            waveText = `Ready for Wave ${wave}`;
            waveDisabled = false;
          } else if (isQueued) {
            // Wave is queued, waiting for night
            waveText = `Wave ${wave} Queued`;
            waveDisabled = true;
          } else if (phase === 'spawning' || phase === 'active' || phase === 'overwhelm') {
            // Wave is currently happening
            waveText = `Wave ${wave} Active`;
            waveDisabled = true;
          } else if (phase === 'complete') {
            // Wave completed, waiting for day to enable button
            waveText = `Ready for Wave ${wave}`;
            waveDisabled = true;
          } else {
            // Default idle state
            waveText = `Ready for Wave ${wave}`;
            waveDisabled = true;
          }
        }
      }

      const waveBtn = {
        x: x + 14,
        y: y,
        width: width - 28,
        height: btnHeight,
        action: autoAdvance ? 'waveInfo' : 'wave', // Info only when auto-advance
        disabled: waveDisabled
      };

      // Grey color when disabled, blue when active
      const btnColor = waveDisabled ? '#6b6b6b' : '#4a90e2';
      this.drawButton(ctx, waveBtn, waveText, btnColor, this.hoveredButton === 'wave' || this.hoveredButton === 'waveInfo');
      this.visible.buttons.push(waveBtn);

      y += btnHeight + btnGap;
    }

    // Special button for crafting table - "Open Crafting Menu" instead of upgrade
    const isCrafting = kind === 'crafting';
    
    if (isCrafting) {
      // Crafting menu button (half width, yellow, same position as upgrade button)
      const craftingBtn = {
        x: x + 14,
        y: y,
        width: btnWidth,
        height: btnHeight,
        action: 'crafting',
        disabled: false
      };
      
      this.drawButton(ctx, craftingBtn, 'Open Crafting Menu', '#FFD700', this.hoveredButton === 'crafting');
      this.visible.buttons.push(craftingBtn);
    } else {
      // Upgrade button for other buildings
      const tier = this.ctx.getBuildingTier ? this.ctx.getBuildingTier(eid) : 1;
      const stashTier = this.ctx.getStashTier ? this.ctx.getStashTier() : 1;
      const maxTier = 9;
      const canUpgrade = tier < maxTier;
      const upgradeCost = canUpgrade ? getActualUpgradeCost(kind, tier) : null;
      const canAfford = upgradeCost && this.ctx.canAfford ? this.ctx.canAfford(upgradeCost) : false;
      
      // Check stash tier gating for non-stash buildings
      const isStashGated = !isStash && tier >= stashTier;

      let upgradeText = 'MAX TIER';
      let upgradeDisabled = !canUpgrade;

      let upgradeCostText = '';
      if (isStashGated) {
        // Building can't upgrade due to stash tier limit
        upgradeText = 'Upgrade Stash First';
        upgradeCostText = `Need Tier ${tier + 1} Stash`;
        upgradeDisabled = true;
      } else if (canUpgrade) {
        // Format costs with full names: "200 Gold, 50 Wood, 40 Stone"
        const costParts = [];
        if (upgradeCost.gold) costParts.push(`${upgradeCost.gold} Gold`);
        if (upgradeCost.wood) costParts.push(`${upgradeCost.wood} Wood`);
        if (upgradeCost.stone) costParts.push(`${upgradeCost.stone} Stone`);
        upgradeCostText = costParts.length > 0 ? costParts.join(', ') : '0 Gold';
        
        upgradeText = 'Upgrade';
        upgradeDisabled = !canAfford;
      }

      // Upgrade button - full width for stash, half width for others
      const upgradeBtnWidth = isStash ? (width - 28) : btnWidth;
      const upgradeBtn = {
        x: x + 14,
        y: y,
        width: upgradeBtnWidth,
        height: btnHeight,
        action: 'upgrade',
        disabled: upgradeDisabled
      };

      this.drawButton(ctx, upgradeBtn, upgradeText, '#4CAF50', this.hoveredButton === 'upgrade', upgradeCostText);
      this.visible.buttons.push(upgradeBtn);
    }

    // Sell button (only for non-stash buildings)
    if (!isStash) {
      // Calculate sell refund (50% of base cost)
      const baseCost = BUILD_COSTS[kind] || {};
      const refundParts = [];
      if (baseCost.gold) refundParts.push(`${Math.floor(baseCost.gold / 2)} Gold`);
      if (baseCost.wood) refundParts.push(`${Math.floor(baseCost.wood / 2)} Wood`);
      if (baseCost.stone) refundParts.push(`${Math.floor(baseCost.stone / 2)} Stone`);
      const refundText = refundParts.length > 0 ? refundParts.join(', ') : '0 Gold';
      
      const sellBtn = {
        x: x + 14 + btnWidth + btnGap,
        y: y,
        width: btnWidth,
        height: btnHeight,
        action: 'sell',
        disabled: false
      };

      this.drawButton(ctx, sellBtn, 'Sell', '#E57373', this.hoveredButton === 'sell', refundText);
      this.visible.buttons.push(sellBtn);
    }

    return y + btnHeight + 14;
  }

  drawButton(ctx, btn, text, baseColor, isHovered, secondLine = '') {
    // Parse RGB from hex color
    let r, g, b;
    if (baseColor === '#4CAF50') {
      r = 76; g = 175; b = 80;
    } else if (baseColor === '#E57373') {
      r = 229; g = 115; b = 115;
    } else if (baseColor === '#4a90e2') {
      r = 74; g = 144; b = 226;
    } else if (baseColor === '#FFD700') {
      r = 255; g = 215; b = 0; // Gold/Yellow
    } else {
      r = 100; g = 100; b = 100;
    }
    
    // Button background - use base color even when disabled (just more transparent)
    if (btn.disabled) {
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.4)`;
    } else {
      const alpha = isHovered ? 0.95 : 0.85;
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }

    this.roundRect(ctx, btn.x, btn.y, btn.width, btn.height, 6, true, false);
    
    // Button border
    ctx.strokeStyle = btn.disabled ? 'rgba(255, 255, 255, 0.2)' : 'rgba(255, 255, 255, 0.3)';
    ctx.lineWidth = 1;
    this.roundRect(ctx, btn.x, btn.y, btn.width, btn.height, 6, false, true);

    // Button text
    ctx.fillStyle = btn.disabled ? 'rgba(255, 255, 255, 0.5)' : '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    
    if (secondLine) {
      // Two-line text: main text + cost
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(text, btn.x + btn.width / 2, btn.y + btn.height / 2 - 9);
      ctx.font = '11px sans-serif';
      ctx.fillText(secondLine, btn.x + btn.width / 2, btn.y + btn.height / 2 + 9);
    } else {
      // Single line text
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(text, btn.x + btn.width / 2, btn.y + btn.height / 2);
    }

    // Hover effect - brighter border
    if (isHovered && !btn.disabled) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.lineWidth = 2;
      this.roundRect(ctx, btn.x, btn.y, btn.width, btn.height, 6, false, true);
    }
  }
  drawRangeIndicator(ctx, centerX, centerY, kind) {
    // Get actual range from tower stats (tier-aware)
    const stats = this.visible && this.ctx.getTowerStats 
      ? this.ctx.getTowerStats(this.visible.eid, kind) 
      : null;
    
    const range = stats?.range || 150;

    // Draw glowing yellow circle (matching old design)
    ctx.save();
    
    // Outer glow
    ctx.strokeStyle = 'rgba(255, 220, 0, 0.5)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(centerX, centerY, range, 0, Math.PI * 2);
    ctx.stroke();
    
    // Main border
    ctx.strokeStyle = 'rgba(255, 220, 0, 0.8)';
  }

  drawGoldZone(ctx, centerX, centerY) {
    const tileSize = this.ctx.getTileSize ? this.ctx.getTileSize() : 40;
    const zoneSize = 20 * tileSize; // 20x20 tiles

    const x = centerX - zoneSize / 2;
    const y = centerY - zoneSize / 2;

    // Fill
    ctx.fillStyle = 'rgba(255, 215, 0, 0.08)';
    this.roundRect(ctx, x, y, zoneSize, zoneSize, 8, true, false);

    // Border with glow effect
    ctx.shadowColor = 'rgba(255, 215, 0, 0.5)';
    ctx.shadowBlur = 15;
    ctx.strokeStyle = 'rgba(255, 215, 0, 0.6)';
    ctx.lineWidth = 3;
    this.roundRect(ctx, x, y, zoneSize, zoneSize, 8, false, true);

    // Reset shadow
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
  }

  // Utility: rounded rectangle
  roundRect(ctx, x, y, width, height, radius, fill, stroke) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + width, y, x + width, y + height, radius);
    ctx.arcTo(x + width, y + height, x, y + height, radius);
    ctx.arcTo(x, y + height, x, y, radius);
    ctx.arcTo(x, y, x + width, y, radius);
    ctx.closePath();
    if (fill) ctx.fill();
    if (stroke) ctx.stroke();
  }

  // Utility: point in rectangle
  pointInRect(px, py, rect) {
    return px >= rect.x && px <= rect.x + rect.width &&
           py >= rect.y && py <= rect.y + rect.height;
  }

  // Note: getUpgradeCost is now imported from building-tiers.js

  // Check if tooltip is visible
  isVisible() {
    return this.visible !== null;
  }
}

export function createCanvasTooltipSystem(ctx) {
  return new CanvasTooltipSystem(ctx);
}
