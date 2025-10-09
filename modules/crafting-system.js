// Crafting System Module
// Manages weapon crafting, upgrades, and the crafting menu UI

import { guardCall } from './logger-enhanced.js';

/**
 * Weapon costs per tier (from WEAPON_STATS.txt)
 */
const weaponCosts = {
  pickaxe: [
    { gold: 0 },                              // Tier 1 (free/starter)
    { gold: 2000, wood: 60, stone: 60 },      // Tier 2
    { gold: 6000, wood: 180, stone: 180 },    // Tier 3 (3x T2)
    { gold: 12000, wood: 360, stone: 360 },   // Tier 4 (2x T3)
    { gold: 16000, wood: 480, stone: 480 },   // Tier 5 (1.33x T4)
    { gold: 48000, wood: 1440, stone: 1440 }, // Tier 6 (3x T5)
    { gold: 180000, wood: 5400, stone: 5400 },// Tier 7 (3.75x T6)
    { gold: 400000, wood: 12000, stone: 12000 }// Tier 8 (2.22x T7)
  ],
  spear: [
    { gold: 1000, wood: 30, stone: 30 },      // Tier 1 (half of T2)
    { gold: 2000, wood: 60, stone: 60 },      // Tier 2
    { gold: 6000, wood: 180, stone: 180 },    // Tier 3 (3x T2)
    { gold: 12000, wood: 360, stone: 360 },   // Tier 4 (2x T3)
    { gold: 16000, wood: 480, stone: 480 },   // Tier 5 (1.33x T4)
    { gold: 48000, wood: 1440, stone: 1440 }, // Tier 6 (3x T5)
    { gold: 180000, wood: 5400, stone: 5400 },// Tier 7 (3.75x T6)
    { gold: 400000, wood: 12000, stone: 12000 }// Tier 8 (2.22x T7)
  ],
  bow: [
    { gold: 1000, wood: 30, stone: 30 },      // Tier 1 (half of T2)
    { gold: 2000, wood: 60, stone: 60 },      // Tier 2
    { gold: 6000, wood: 180, stone: 180 },    // Tier 3 (3x T2)
    { gold: 12000, wood: 360, stone: 360 },   // Tier 4 (2x T3)
    { gold: 16000, wood: 480, stone: 480 },   // Tier 5 (1.33x T4)
    { gold: 48000, wood: 1440, stone: 1440 }, // Tier 6 (3x T5)
    { gold: 180000, wood: 5400, stone: 5400 },// Tier 7 (3.75x T6)
    { gold: 400000, wood: 12000, stone: 12000 }// Tier 8 (2.22x T7)
  ],
  bomb: [
    { gold: 1000, wood: 30, stone: 30 },      // Tier 1 (half of T2)
    { gold: 2000, wood: 60, stone: 60 },      // Tier 2
    { gold: 6000, wood: 180, stone: 180 },    // Tier 3 (3x T2)
    { gold: 12000, wood: 360, stone: 360 },   // Tier 4 (2x T3)
    { gold: 16000, wood: 480, stone: 480 },   // Tier 5 (1.33x T4)
    { gold: 48000, wood: 1440, stone: 1440 }, // Tier 6 (3x T5)
    { gold: 180000, wood: 5400, stone: 5400 },// Tier 7 (3.75x T6)
    { gold: 400000, wood: 12000, stone: 12000 }// Tier 8 (2.22x T7)
  ]
};

/**
 * Weapon stats data (from WEAPON_STATS.txt)
 */
const weaponStats = {
  pickaxe: {
    attackSpeed: [300, 300, 285, 250, 200, 200, 200, 165],
    damage: [20, 20, 20, 20, 20, 20, 20, 20],
    harvestCount: [1, 2, 4, 6, 9, 10, 16, 24]
  },
  spear: {
    attackSpeed: [250, 250, 250, 250, 250, 250, 250, 250],
    damage: [30, 80, 120, 300, 2000, 8000, 10000, 20000]
  },
  bow: {
    attackSpeed: [500, 500, 500, 500, 500, 500, 500, 500],
    damage: [20, 40, 100, 300, 2400, 10000, 14000, 20000],
    chargeTime: 150
  },
  bomb: {
    attackSpeed: [500, 500, 500, 500, 500, 500, 500, 500],
    damage: [10, 30, 80, 150, 1200, 6000, 9000, 12000],
    aoeRadius: 50
  }
};

/**
 * Create the crafting system
 * @param {Object} deps - Dependencies
 * @returns {Object} Crafting system API
 */
export function createCraftingSystem(deps) {
  const {
    resources,
    playerWeapons,
    HandInv,
    BuildingUpgradeSys,
    eventBus,
    GameEvents
  } = deps;

  // Crafting Menu Element
  let craftingMenuEl = document.getElementById('crafting-menu');
  if (!craftingMenuEl) {
    craftingMenuEl = document.createElement('div');
    craftingMenuEl.id = 'crafting-menu';
    craftingMenuEl.style.display = 'none';
    craftingMenuEl.style.position = 'fixed';
    craftingMenuEl.style.left = '50%';
    craftingMenuEl.style.top = '50%';
    craftingMenuEl.style.transform = 'translate(-50%, -50%)';
    craftingMenuEl.style.width = '500px';
    craftingMenuEl.style.height = '700px';
    craftingMenuEl.style.backgroundColor = 'rgba(0, 0, 0, 0.85)';
    craftingMenuEl.style.borderRadius = '8px';
    craftingMenuEl.style.border = '2px solid rgba(255, 255, 255, 0.2)';
    craftingMenuEl.style.boxShadow = '0 8px 32px rgba(0, 0, 0, 0.5)';
    craftingMenuEl.style.zIndex = '1000';
    craftingMenuEl.style.padding = '20px';
    craftingMenuEl.style.color = '#fff';
    craftingMenuEl.style.fontFamily = 'sans-serif';
    craftingMenuEl.style.overflow = 'auto';
    document.body.appendChild(craftingMenuEl);
  }

  /**
   * Render the crafting menu UI
   */
  function renderCraftingMenu() {
    const weapons = [
      { id: 'pickaxe', name: 'Pickaxe', desc: 'Harvests stone and wood' },
      { id: 'spear', name: 'Spear', desc: 'Fast melee weapon' },
      { id: 'bow', name: 'Bow', desc: 'Ranged weapon' },
      { id: 'bomb', name: 'Bomb', desc: 'AOE ranged weapon' }
    ];
    
    let html = '<h2 style="margin: 0 0 20px 0; text-align: center; font-size: 24px;">Crafting Menu</h2>';
    html += '<div style="display: flex; flex-direction: column; gap: 12px; margin-bottom: 60px;">';
    
    weapons.forEach(weapon => {
      const currentTier = playerWeapons[weapon.id];
      const nextTier = currentTier + 1;
      const maxTier = 8;
      const stashTier = BuildingUpgradeSys && BuildingUpgradeSys.getStashTier ? BuildingUpgradeSys.getStashTier() : 1;
      
      const isMaxed = currentTier >= maxTier;
      const isStashGated = nextTier > stashTier;
      const canBuy = (currentTier === 0 || currentTier < maxTier) && !isStashGated;
      
      const tierToBuy = currentTier === 0 ? 1 : nextTier;
      const cost = canBuy ? weaponCosts[weapon.id][tierToBuy - 1] : null;
      const canAfford = cost && 
        resources.gold >= cost.gold &&
        resources.wood >= (cost.wood || 0) &&
        resources.stone >= (cost.stone || 0);
      
      // Show the icon for the tier that will be purchased/upgraded to
      const iconTier = isMaxed ? currentTier : tierToBuy;
      const iconPath = `assets/ui/inventory/inventory-${weapon.id}-t${iconTier}.svg`;
      
      // Get stats for the displayed tier
      const stats = weaponStats[weapon.id];
      const tierIndex = iconTier - 1;
      const attackSpeed = stats.attackSpeed[tierIndex];
      const damage = stats.damage[tierIndex];
      const attacksPerSec = (1000 / attackSpeed).toFixed(1);
      
      // Build stats text
      let statsText = `<div style="font-size: 11px; color: #bbb; margin-top: 4px; line-height: 1.4;">`;
      statsText += `Damage: ${damage} | Speed: ${attacksPerSec}/s`;
      if (weapon.id === 'pickaxe') {
        statsText += ` | Harvest: ${stats.harvestCount[tierIndex]}`;
      } else if (weapon.id === 'bow') {
        statsText += ` | Charge: ${stats.chargeTime}ms`;
      } else if (weapon.id === 'bomb') {
        statsText += ` | AOE: ${stats.aoeRadius}px`;
      }
      statsText += `</div>`;
      
      html += `
        <div style="
          display: flex;
          align-items: center;
          background: rgba(255, 255, 255, 0.05);
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 6px;
          padding: 12px;
          gap: 12px;
        ">
          <img src="${iconPath}" style="width: 48px; height: 48px; flex-shrink: 0;" />
          <div style="flex: 1;">
            <div style="font-weight: bold; font-size: 16px;">${weapon.name} <span style="color: #FFD700; font-size: 14px;">Tier ${iconTier}</span></div>
            <div style="font-size: 12px; color: #aaa;">${weapon.desc}</div>
            <div style="font-size: 13px; margin-top: 2px;">
              ${currentTier > 0 ? `Current: Tier ${currentTier}` : 'Not owned'}
            </div>
            ${statsText}
          </div>
          <button 
            class="craft-btn" 
            data-weapon="${weapon.id}"
            style="
              padding: 10px 20px;
              background: ${isMaxed ? '#666' : (isStashGated ? '#666' : (canAfford ? '#4CAF50' : '#888'))};
              border: none;
              border-radius: 4px;
              color: white;
              font-size: 14px;
              font-weight: bold;
              cursor: ${isMaxed || isStashGated || !canAfford ? 'not-allowed' : 'pointer'};
              min-width: 100px;
            "
            ${isMaxed || isStashGated || !canAfford ? 'disabled' : ''}
          >
            ${isMaxed ? 'MAX TIER' : (isStashGated ? `Need Stash<br>Tier ${nextTier}` : (currentTier === 0 ? `Buy T1<br>${cost.gold} Gold${cost.wood ? `<br>${cost.wood} Wood, ${cost.stone} Stone` : ''}` : `Upgrade T${nextTier}<br>${cost.gold} Gold${cost.wood ? `<br>${cost.wood} Wood, ${cost.stone} Stone` : ''}`))}
          </button>
        </div>
      `;
    });
    
    html += '</div>';
    html += `
      <button id="close-crafting-menu" style="
        position: absolute;
        bottom: 20px;
        left: 50%;
        transform: translateX(-50%);
        padding: 12px 32px;
        background: #E57373;
        border: none;
        border-radius: 6px;
        color: white;
        font-size: 16px;
        font-weight: bold;
        cursor: pointer;
      ">Close</button>
    `;
    
    craftingMenuEl.innerHTML = html;
    
    // Attach event listeners
    const closeBtn = document.getElementById('close-crafting-menu');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        craftingMenuEl.style.display = 'none';
      });
    }
    
    // Craft button handlers
    const craftBtns = craftingMenuEl.querySelectorAll('.craft-btn');
    craftBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const weaponId = btn.getAttribute('data-weapon');
        craftWeapon(weaponId);
      });
    });
  }

  /**
   * Craft or upgrade a weapon
   * @param {string} weaponId - Weapon type (pickaxe, spear, bow, bomb)
   */
  function craftWeapon(weaponId) {
    const currentTier = playerWeapons[weaponId];
    const tierToBuy = currentTier === 0 ? 1 : currentTier + 1;
    
    if (tierToBuy > 8) {
      console.log('[Crafting] Already at max tier');
      return;
    }
    
    const cost = weaponCosts[weaponId][tierToBuy - 1];
    
    // Check if player can afford all costs
    if (resources.gold < cost.gold) {
      console.log('[Crafting] Not enough gold');
      return;
    }
    if (cost.wood && resources.wood < cost.wood) {
      console.log('[Crafting] Not enough wood');
      return;
    }
    if (cost.stone && resources.stone < cost.stone) {
      console.log('[Crafting] Not enough stone');
      return;
    }
    
    // Deduct costs
    resources.gold -= cost.gold;
    eventBus.emit(GameEvents.RESOURCE_SPEND, {
      resource: 'gold',
      amount: cost.gold,
      total: resources.gold,
      reason: `craft_${weaponId}_t${tierToBuy}`
    });
    
    if (cost.wood) {
      resources.wood -= cost.wood;
      eventBus.emit(GameEvents.RESOURCE_SPEND, {
        resource: 'wood',
        amount: cost.wood,
        total: resources.wood,
        reason: `craft_${weaponId}_t${tierToBuy}`
      });
    }
    
    if (cost.stone) {
      resources.stone -= cost.stone;
      eventBus.emit(GameEvents.RESOURCE_SPEND, {
        resource: 'stone',
        amount: cost.stone,
        total: resources.stone,
        reason: `craft_${weaponId}_t${tierToBuy}`
      });
    }
    
    // Upgrade weapon
    playerWeapons[weaponId] = tierToBuy;
    console.log(`[Crafting] Crafted ${weaponId} tier ${tierToBuy}`);
    
    // Replace old tier in inventory or add new weapon
    const newItemId = `${weaponId}_t${tierToBuy}`;
    if (HandInv && HandInv.getSlots) {
      const slots = HandInv.getSlots();
      
      // Find if we already have a lower tier of this weapon
      let foundOldTier = false;
      let replacedSlotIndex = -1;
      for (let i = 0; i < slots.length; i++) {
        const slotItem = slots[i];
        if (slotItem && slotItem.startsWith(`${weaponId}_t`)) {
          // Found an old tier of this weapon, replace it
          HandInv.setItem(i, newItemId);
          foundOldTier = true;
          replacedSlotIndex = i;
          console.log(`[Crafting] Replaced ${slotItem} with ${newItemId} in slot ${i}`);
          break;
        }
      }
      
      // If no old tier found, add as new item
      if (!foundOldTier && HandInv.addItem) {
        const added = HandInv.addItem(newItemId);
        if (added) {
          console.log(`[Crafting] Added ${newItemId} to inventory`);
        } else {
          console.warn(`[Crafting] Failed to add ${newItemId} to inventory (full or invalid)`);
        }
      }
      
      // If we replaced a weapon in the currently selected slot, update hands immediately
      if (foundOldTier && replacedSlotIndex !== -1 && HandInv.getSelectedIndex) {
        const currentSelectedIndex = HandInv.getSelectedIndex();
        if (replacedSlotIndex === currentSelectedIndex) {
          console.log(`[Crafting] Upgraded currently held weapon (slot ${currentSelectedIndex}), refreshing hands`);
          // Re-select the same slot to trigger hands update
          guardCall(HandInv, 'selectSlot', currentSelectedIndex);
        }
      }
    }
    
    // Refresh menu
    renderCraftingMenu();
  }

  /**
   * Open the crafting menu
   * @param {number} craftingTableEid - Entity ID of crafting table
   */
  function openCraftingMenu(craftingTableEid) {
    if (craftingMenuEl) {
      renderCraftingMenu();
      craftingMenuEl.style.display = 'block';
      console.log('[Crafting] Opened crafting menu for table', craftingTableEid);
    }
  }

  /**
   * Close the crafting menu
   */
  function closeCraftingMenu() {
    if (craftingMenuEl) {
      craftingMenuEl.style.display = 'none';
    }
  }

  /**
   * Get weapon stats for a specific weapon and tier
   * @param {string} weaponId - Weapon type
   * @param {number} tier - Weapon tier (1-8)
   * @returns {Object} Weapon stats
   */
  function getWeaponStats(weaponId, tier) {
    if (!weaponStats[weaponId]) return null;
    const tierIndex = Math.max(0, Math.min(7, tier - 1));
    const stats = weaponStats[weaponId];
    return {
      attackSpeed: stats.attackSpeed[tierIndex],
      damage: stats.damage[tierIndex],
      harvestCount: stats.harvestCount?.[tierIndex],
      chargeTime: stats.chargeTime,
      aoeRadius: stats.aoeRadius
    };
  }

  return {
    openCraftingMenu,
    closeCraftingMenu,
    getWeaponStats,
    getCosts: () => weaponCosts,
    getStats: () => weaponStats
  };
}
