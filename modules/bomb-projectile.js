// Bomb projectile system for player-thrown bombs
// Similar to arrow-projectile.js but with AOE damage and explosion effects

export function initBombProjectile(ctx = {}) {
  const {
    gameMap,
    playerWorldXRef = () => 0,
    playerWorldYRef = () => 0,
    tileSizeRef = () => 40,
    queryNearby,
    getAllZombies,
    damageZombie,
    TypeKind,
    PositionX,
    PositionY,
    ColliderCoreR
  } = ctx;

  const bombs = []; // Active bombs array
  
  // Configuration
  const BOMB_SIZE_PX = 40; // Visual size (bigger than arrows)
  const BOMB_SPEED_PX_PER_MS = 0.3; // Slower than arrows
  const BOMB_ASSET = './assets/entity/bomb tower/Projectile/bomb-tower-projectile.svg';
  // Base damage * 1.4 (40% buff) for each tier
  const BOMB_DAMAGE_BY_TIER = [14, 42, 112, 210, 1680, 8400, 12600, 16800];
  const BOMB_AOE_RADIUS = 60; // 60px AOE radius (1.5 tiles)
  const BOMB_FUSE_TIME_MS = 1500; // 1.5 second fuse before explosion
  const BOMB_MAX_DISTANCE_TILES = 3.0; // Max throw distance - explodes after 3 tiles
  const MIN_CHARGE_FOR_UNLIMITED_RANGE = 999; // Disabled - all bombs have fixed range

  function createBomb(startX, startY, facingDeg, tier, chargePercent = 1.0) {
    const tileSize = tileSizeRef();
    const baseDamage = BOMB_DAMAGE_BY_TIER[tier - 1] || 10;
    
    // Calculate damage (always full damage, no charge mechanic)
    const damage = baseDamage;
    
    // Fixed range - always 3.5 tiles
    const maxDistancePx = BOMB_MAX_DISTANCE_TILES * tileSize;

    const bomb = {
      id: Date.now() + Math.random(),
      x: startX,
      y: startY,
      facingDeg: facingDeg,
      facingRad: facingDeg * Math.PI / 180,
      tier: tier,
      damage: damage,
      aoeDamage: damage, // Full damage in AOE
      aoeRadius: BOMB_AOE_RADIUS,
      distanceTraveled: 0,
      maxDistance: maxDistancePx,
      startTime: performance.now(),
      fuseStartTime: performance.now(),
      exploded: false,
      el: null,
    };

    // Create DOM element
    const el = document.createElement('div');
    el.className = 'bomb-projectile projectile entity';
    el.style.position = 'absolute';
    el.style.width = `${BOMB_SIZE_PX}px`;
    el.style.height = `${BOMB_SIZE_PX}px`;
    el.style.pointerEvents = 'none';
    el.style.zIndex = '7'; // Same as player/entities, below tod-overlay (z-index 8)
    
    el.style.backgroundImage = `url('${BOMB_ASSET}')`;
    el.style.backgroundSize = 'contain';
    el.style.backgroundRepeat = 'no-repeat';
    el.style.backgroundPosition = 'center';
    el.style.transform = `translate(-50%, -50%)`;
    el.style.transformOrigin = 'center center';
    
    // Set initial position
    const playerX = playerWorldXRef();
    const playerY = playerWorldYRef();
    const viewW = gameMap ? gameMap.clientWidth : 800;
    const viewH = gameMap ? gameMap.clientHeight : 600;
    const centerX = viewW / 2;
    const centerY = viewH / 2;
    const screenX = centerX + (startX - playerX);
    const screenY = centerY + (startY - playerY);
    el.style.left = `${screenX}px`;
    el.style.top = `${screenY}px`;

    bomb.el = el;
    if (gameMap) {
      gameMap.appendChild(el);
    }

    bombs.push(bomb);
    return bomb;
  }

  function update(now) {
    if (!gameMap) return;

    const viewW = gameMap.clientWidth;
    const viewH = gameMap.clientHeight;
    const centerX = viewW / 2;
    const centerY = viewH / 2;
    const playerX = playerWorldXRef();
    const playerY = playerWorldYRef();

    for (let i = bombs.length - 1; i >= 0; i--) {
      const bomb = bombs[i];
      
      // Check fuse timer - explode after fuse time
      const fuseElapsed = now - bomb.fuseStartTime;
      if (fuseElapsed >= BOMB_FUSE_TIME_MS && !bomb.exploded) {
        explodeBomb(bomb, i);
        continue;
      }

      const dt = now - bomb.startTime;
      bomb.startTime = now;

      // Move bomb
      const dx = Math.cos(bomb.facingRad) * BOMB_SPEED_PX_PER_MS * dt;
      const dy = Math.sin(bomb.facingRad) * BOMB_SPEED_PX_PER_MS * dt;
      
      bomb.x += dx;
      bomb.y += dy;
      bomb.distanceTraveled += Math.hypot(dx, dy);

      // Check if bomb exceeded max distance (3.5 tiles)
      if (bomb.distanceTraveled >= bomb.maxDistance) {
        explodeBomb(bomb, i);
        continue;
      }
      
      // Safety check: destroy bombs that are way off screen
      const distFromPlayer = Math.hypot(bomb.x - playerX, bomb.y - playerY);
      if (distFromPlayer > 2000) {
        removeBomb(i);
        continue;
      }

      // Check collision with nature/obstacles
      if (checkNatureCollision(bomb)) {
        explodeBomb(bomb, i);
        continue;
      }

      // Check collision with zombies
      if (checkZombieCollision(bomb)) {
        explodeBomb(bomb, i);
        continue;
      }

      // Update visual position
      if (bomb.el) {
        const screenX = centerX + (bomb.x - playerX);
        const screenY = centerY + (bomb.y - playerY);
        bomb.el.style.left = `${screenX}px`;
        bomb.el.style.top = `${screenY}px`;
        
        // Pulse effect as fuse burns down
        const fusePercent = fuseElapsed / BOMB_FUSE_TIME_MS;
        const scale = 1 + Math.sin(fusePercent * Math.PI * 4) * 0.1;
        bomb.el.style.transform = `translate(-50%, -50%) scale(${scale})`;
      }
    }
  }

  function explodeBomb(bomb, index) {
    if (bomb.exploded) return;
    bomb.exploded = true;

    console.log('[Bomb] 💥 EXPLOSION at', bomb.x.toFixed(0), bomb.y.toFixed(0), 'AOE:', bomb.aoeRadius, 'damage:', bomb.aoeDamage);

    // Create explosion visual effect
    createExplosionEffect(bomb.x, bomb.y, bomb.aoeRadius);

    // Deal AOE damage to all zombies in radius
    const zombies = getAllZombies ? getAllZombies() : [];
    let hitCount = 0;
    
    for (const zombie of zombies) {
      // Extract eid - getZombies returns objects with {eid, class, color, tier, x, y, el}
      const eid = zombie.eid;
      if (!eid) continue;
      
      // Use zombie.x/y from the object (already updated by zombie system)
      const zx = zombie.x;
      const zy = zombie.y;
      
      if (typeof zx === 'number' && typeof zy === 'number') {
        const dist = Math.hypot(bomb.x - zx, bomb.y - zy);
        
        if (dist <= bomb.aoeRadius) {
          // Apply damage
          console.log('[Bomb] 💥 HIT! Zombie', eid, 'at distance', dist.toFixed(1), '- applying', bomb.aoeDamage, 'damage');
          if (damageZombie) {
            damageZombie(eid, bomb.aoeDamage);
            hitCount++;
          }
        }
      }
    }
    
    if (hitCount > 0) {
      console.log('[Bomb] 💥 Explosion hit', hitCount, 'zombies!');
    }

    console.log('[Bomb] Total zombies hit:', hitCount);

    // Remove bomb
    removeBomb(index);
  }

  function createExplosionEffect(worldX, worldY, radius) {
    if (!gameMap) return;

    const explosion = document.createElement('div');
    explosion.className = 'explosion-effect entity';
    explosion.style.position = 'absolute';
    // Match visual size to actual AOE radius (diameter = radius * 2)
    explosion.style.width = `${radius * 2}px`;
    explosion.style.height = `${radius * 2}px`;
    explosion.style.transform = 'translate(-50%, -50%)';
    explosion.style.borderRadius = '50%';
    explosion.style.backgroundColor = 'rgba(255, 100, 0, 0.5)';
    explosion.style.border = '4px solid rgba(255, 150, 0, 0.9)';
    explosion.style.boxShadow = '0 0 20px rgba(255, 100, 0, 0.8), inset 0 0 20px rgba(255, 150, 0, 0.4)';
    explosion.style.pointerEvents = 'none';
    explosion.style.zIndex = '7'; // Same as player/entities, below tod-overlay (z-index 8)
    explosion.style.animation = 'explosion-fade 400ms ease-out forwards';

    // Store world coordinates on the element
    explosion._worldX = worldX;
    explosion._worldY = worldY;

    gameMap.appendChild(explosion);

    // Update position function
    const updatePosition = () => {
      const playerX = playerWorldXRef();
      const playerY = playerWorldYRef();
      const viewW = gameMap.clientWidth;
      const viewH = gameMap.clientHeight;
      const centerX = viewW / 2;
      const centerY = viewH / 2;
      const screenX = centerX + (explosion._worldX - playerX);
      const screenY = centerY + (explosion._worldY - playerY);
      explosion.style.left = `${screenX}px`;
      explosion.style.top = `${screenY}px`;
    };

    // Initial position
    updatePosition();

    // Update position every frame for 400ms
    const startTime = performance.now();
    const animationDuration = 400;
    
    const animate = () => {
      const elapsed = performance.now() - startTime;
      if (elapsed < animationDuration && explosion.parentNode) {
        updatePosition();
        requestAnimationFrame(animate);
      } else if (explosion.parentNode) {
        explosion.parentNode.removeChild(explosion);
      }
    };
    
    requestAnimationFrame(animate);
  }

  function checkZombieCollision(bomb) {
    if (!getAllZombies) return false;
    
    const zombies = getAllZombies();
    const BOMB_COLLISION_RADIUS = 20; // Bomb collision radius
    const ZOMBIE_COLLISION_RADIUS = 28; // Zombie collision radius (from zombie-system.js)
    
    for (const zombie of zombies) {
      const eid = zombie.eid;
      if (!eid) continue;
      
      const zx = zombie.x;
      const zy = zombie.y;
      
      if (typeof zx === 'number' && typeof zy === 'number') {
        const dist = Math.hypot(bomb.x - zx, bomb.y - zy);
        
        // Check if bomb hits zombie
        if (dist <= BOMB_COLLISION_RADIUS + ZOMBIE_COLLISION_RADIUS) {
          console.log('[Bomb] 💥 Hit zombie', eid, 'at distance', dist.toFixed(1), '- exploding!');
          return true;
        }
      }
    }
    
    return false;
  }

  function checkNatureCollision(bomb) {
    if (!queryNearby) return false;
    
    const NATURE_CHECK_RADIUS = 40;
    const nearby = queryNearby(bomb.x, bomb.y, NATURE_CHECK_RADIUS);
    
    if (!nearby || !Array.isArray(nearby)) return false;
    
    for (const entity of nearby) {
      const kind = entity.kind || TypeKind.get(entity.eid || entity);
      
      if (kind !== 'tree' && kind !== 'stone') continue;
      
      const ex = entity.x ?? PositionX.get(entity.eid || entity);
      const ey = entity.y ?? PositionY.get(entity.eid || entity);
      if (typeof ex !== 'number' || typeof ey !== 'number') continue;
      
      const coreR = entity.r || ColliderCoreR.get(entity.eid || entity) || 20;
      
      const dist = Math.hypot(bomb.x - ex, bomb.y - ey);
      const BOMB_RADIUS = 12;
      
      if (dist <= coreR + BOMB_RADIUS) {
        return true;
      }
    }
    
    return false;
  }

  function removeBomb(index) {
    const bomb = bombs[index];
    if (bomb && bomb.el) {
      try {
        if (bomb.el.parentNode) {
          bomb.el.parentNode.removeChild(bomb.el);
        }
      } catch (e) {
        console.warn('[Bomb] Failed to remove bomb element:', e);
      }
    }
    bombs.splice(index, 1);
  }

  function throwBomb(facingDeg, tier, chargePercent = 1.0) {
    const playerX = playerWorldXRef();
    const playerY = playerWorldYRef();
    
    // Spawn bomb offset from player
    const bombSpawnOffset = 50;
    const facingRad = facingDeg * Math.PI / 180;
    const startX = playerX + Math.cos(facingRad) * bombSpawnOffset;
    const startY = playerY + Math.sin(facingRad) * bombSpawnOffset;

    return createBomb(startX, startY, facingDeg, tier, chargePercent);
  }

  function cleanup() {
    for (let i = bombs.length - 1; i >= 0; i--) {
      removeBomb(i);
    }
  }

  // Add explosion animation CSS
  if (!document.getElementById('bomb-explosion-style')) {
    const style = document.createElement('style');
    style.id = 'bomb-explosion-style';
    style.textContent = `
      @keyframes explosion-fade {
        0% {
          transform: translate(-50%, -50%) scale(0.8);
          opacity: 1;
        }
        50% {
          transform: translate(-50%, -50%) scale(1.0);
          opacity: 0.8;
        }
        100% {
          transform: translate(-50%, -50%) scale(1.0);
          opacity: 0;
        }
      }
    `;
    document.head.appendChild(style);
  }

  return {
    throwBomb,
    update,
    cleanup,
    getBombs: () => bombs,
  };
}
