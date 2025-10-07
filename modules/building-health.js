/**
 * Building Health System
 * Handles building health, damage, regeneration, and health bars
 */
import { debug } from './logger-enhanced.js';
import { BuildingHealth, BuildingMaxHealth, BuildingHealthBarEl, BuildingLastRegenTime, SpriteEl, TypeKind, BuildingYaw } from './ecs.js';

// Health configuration per building type
const BUILDING_MAX_HEALTH = {
  wall: 150,
  door: 75,
  slowtrap: 50,
  arrow: 150,
  cannon: 150,
  melee: 200, // Higher health for melee tower
  bomb: 150,
  mage: 150,
  goldmine: 100,
  harvester: 100,
  crafting: 100,
  stash: 500, // Gold stash has more health
};

// Regeneration configuration
const BASE_REGEN_RATE = 5; // Base HP per second for 100 HP buildings
const REGEN_DELAY = 7000; // 7 seconds after taking damage before regen starts

// Calculate regen rate based on max health (scales proportionally)
// Buildings with more health regenerate faster to maintain similar % recovery
function getRegenRate(maxHealth) {
  // Scale regen rate proportionally: 5 HP/s for 100 HP = 5% per second
  // So a 500 HP building gets 25 HP/s to maintain 5% per second
  return BASE_REGEN_RATE * (maxHealth / 100);
}

export function initBuildingHealth() {
  /**
   * Initialize health for a building
   */
  function initializeBuildingHealth(eid, kind) {
    const maxHealth = BUILDING_MAX_HEALTH[kind] || 100;
    BuildingHealth.set(eid, maxHealth);
    BuildingMaxHealth.set(eid, maxHealth);
    BuildingLastRegenTime.set(eid, 0);
    
    // Create health bar
    createHealthBar(eid);
    console.log(`[BuildingHealth] Initialized ${kind} ${eid} with ${maxHealth} HP`);
  }

  /**
   * Create health bar DOM element for a building
   */
  function createHealthBar(eid) {
    const el = SpriteEl.get(eid);
    if (!el) {
      debug(`[BuildingHealth] No sprite element found for eid ${eid}`);
      return;
    }

    // Counter-rotate health bar to keep it upright
    const buildingYaw = BuildingYaw.get(eid) || 0;
    
    const healthBar = document.createElement('div');
    healthBar.className = 'building-healthbar';
    healthBar.style.position = 'absolute';
    healthBar.style.bottom = '-12px'; // Below building
    healthBar.style.left = '50%';
    healthBar.style.transform = `translateX(-50%) rotate(${-buildingYaw}deg)`;
    healthBar.style.transformOrigin = 'center center';
    healthBar.style.width = '80px';
    healthBar.style.height = '6px';
    healthBar.style.background = 'rgba(0, 0, 0, 0.5)';
    healthBar.style.borderRadius = '3px';
    healthBar.style.pointerEvents = 'none';
    healthBar.style.display = 'none'; // Hidden until damaged
    healthBar.style.zIndex = '20';
    healthBar.style.border = '1px solid rgba(255, 255, 255, 0.2)';

    const healthBarFill = document.createElement('div');
    healthBarFill.className = 'building-healthbar-fill';
    healthBarFill.style.position = 'absolute';
    healthBarFill.style.left = '0';
    healthBarFill.style.top = '0';
    healthBarFill.style.height = '100%';
    healthBarFill.style.width = '100%';
    healthBarFill.style.background = 'linear-gradient(90deg, #4CAF50 0%, #8BC34A 100%)'; // Green gradient
    healthBarFill.style.borderRadius = '3px';
    healthBarFill.style.transition = 'width 0.3s ease';

    healthBar.appendChild(healthBarFill);
    
    // Defer health bar creation to ensure element is fully laid out
    // This prevents health bars from appearing in wrong locations during initialization
    setTimeout(() => {
      if (el.parentElement && document.body.contains(el)) {
        // Double check element has valid position
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          el.appendChild(healthBar);
        }
      }
    }, 100); // Wait 100ms for layout to settle

    BuildingHealthBarEl.set(eid, healthBar);
  }
  /**
   * Damage a building
   */
  function damageBuilding(eid, damage) {
    const currentHealth = BuildingHealth.get(eid);
    const maxHealth = BuildingMaxHealth.get(eid);
    
    // Skip non-buildings silently (trees/stones don't have health)
    if (currentHealth === undefined || maxHealth === undefined) {
      return false;
    }

    const newHealth = Math.max(0, currentHealth - damage);
    BuildingHealth.set(eid, newHealth);
    BuildingLastRegenTime.set(eid, performance.now()); // Reset regen timer (use performance.now() to match game loop)

    // Update health bar visually
    const healthBarEl = BuildingHealthBarEl.get(eid);
    if (healthBarEl) {
      const healthBarFill = healthBarEl.querySelector('.building-healthbar-fill');
      if (healthBarFill) {
        const healthPercent = (newHealth / maxHealth) * 100;
        healthBarFill.style.width = `${healthPercent}%`;
      }
      // Show health bar when damaged
      healthBarEl.style.display = newHealth < maxHealth ? 'block' : 'none';
    }

    // Get building type for logging (declare once, use in multiple places)
    const kind = TypeKind.get(eid);

    // Reduced logging (only log every 5th damage or destruction)
    if (newHealth <= 0 || damage % 50 === 0) {
      debug(`[BuildingHealth] ${kind} ${eid} took ${damage} damage (${newHealth}/${maxHealth} HP)`);
    }

    // Check if destroyed
    if (newHealth <= 0) {
      debug(`[BuildingHealth] ${kind} ${eid} destroyed!`);
      return true; // Building destroyed
    }

    return false; // Building damaged but not destroyed
  }

  /**
   * Update health bar visual for a building
   */
  function updateHealthBar(eid) {
    const health = BuildingHealth.get(eid);
    const maxHealth = BuildingMaxHealth.get(eid);
    if (health === undefined || maxHealth === undefined) return;

    const healthBarEl = BuildingHealthBarEl.get(eid);
    if (!healthBarEl) return;

    const healthBarFill = healthBarEl.querySelector('.building-healthbar-fill');
    if (healthBarFill) {
      const healthPercent = (health / maxHealth) * 100;
      healthBarFill.style.width = `${healthPercent}%`;
    }

    // Hide health bar when at full health
    if (health >= maxHealth) {
      healthBarEl.style.display = 'none';
    } else {
      healthBarEl.style.display = 'block';
    }
  }

  /**
   * Regenerate health for all buildings
   */
  function regenerateBuildings(dt, now) {
    // Count damaged buildings
    let damagedCount = 0;
    for (const [eid, health] of BuildingHealth.entries()) {
      const maxHealth = BuildingMaxHealth.get(eid);
      if (health < maxHealth) damagedCount++;
    }
    if (damagedCount > 0) {
      console.log(`[BuildingHealth] regenerateBuildings called: ${damagedCount} damaged buildings, dt=${dt.toFixed(3)}, now=${now}`);
    }
    
    for (const [eid, health] of BuildingHealth.entries()) {
      const maxHealth = BuildingMaxHealth.get(eid);
      if (health >= maxHealth) continue; // Already at full health

      const lastRegenTime = BuildingLastRegenTime.get(eid) || 0;
      const timeSinceDamage = now - lastRegenTime;

      // Debug: Log buildings waiting to regen
      const kind = TypeKind.get(eid);
      if (health < maxHealth && timeSinceDamage < REGEN_DELAY) {
        const timeRemaining = ((REGEN_DELAY - timeSinceDamage) / 1000).toFixed(1);
        debug(`[BuildingHealth] ${kind} ${eid} waiting ${timeRemaining}s to regen (${health}/${maxHealth} HP)`);
      }

      // Only regen if enough time has passed since last damage
      if (timeSinceDamage < REGEN_DELAY) continue;

      // Regenerate health (scaled by max health)
      const regenRate = getRegenRate(maxHealth);
      const regenAmount = regenRate * dt;
      const newHealth = Math.min(maxHealth, health + regenAmount);
      BuildingHealth.set(eid, newHealth);

      // Debug: Log regeneration
      console.log(`[BuildingHealth] ${kind} ${eid} regenerating: ${health.toFixed(1)} -> ${newHealth.toFixed(1)} HP (+${regenAmount.toFixed(2)}, rate: ${regenRate.toFixed(1)}/s)`);

      // Update health bar
      updateHealthBar(eid);
    }
  }

  /**
   * Get building health
   */
  function getBuildingHealth(eid) {
    return BuildingHealth.get(eid) || 0;
  }

  /**
   */
  function getBuildingMaxHealth(eid) {
    return BuildingMaxHealth.get(eid) || 0;
  }

  /**
   * Clean up building health components when building is destroyed
   */
  function cleanupBuilding(eid) {
    BuildingHealth.delete(eid);
    BuildingMaxHealth.delete(eid);
    BuildingHealthBarEl.delete(eid);
    BuildingLastRegenTime.delete(eid);
  }

  return {
    initializeBuildingHealth,
    damageBuilding,
    regenerateBuildings,
    cleanupBuilding,
  };
}
