# Zombie System Guide

## Overview
The zombie system supports multiple colors, tiers, and classes with dynamic asset loading and stat scaling.

## Zombie Properties

### Classes
- **base**: Targets the player
- **stash**: Targets the gold stash

### Colors
Currently supports any color name that has matching assets:
- green
- blue
- red
- yellow
- purple
- etc.

### Tiers
Tier 0-3 with progressive stat multipliers:
- **Tier 0**: 1.0x health, 1.0x speed, 1.0x damage (default)
- **Tier 1**: 1.5x health, 1.2x speed, 1.3x damage
- **Tier 2**: 2.0x health, 1.4x speed, 1.6x damage
- **Tier 3**: 3.0x health, 1.6x speed, 2.0x damage

## Spawning Zombies

```javascript
// Spawn a green tier 0 base zombie (default)
ZombieSystem.spawnZombie(x, y);

// Spawn with specific parameters
ZombieSystem.spawnZombie(x, y, 'base', 'green', 0);

// Spawn a blue tier 2 stash zombie
ZombieSystem.spawnZombie(x, y, 'stash', 'blue', 2);
```

## Asset Structure

Assets must follow this naming convention:
```
EXAMPLE CODE/zombies/zombie-{color}-t{tier}-base.svg
EXAMPLE CODE/zombies/zombie-{color}-t{tier}-weapon.svg
```

Examples:
- `zombie-green-t0-base.svg` + `zombie-green-t0-weapon.svg`
- `zombie-blue-t2-base.svg` + `zombie-blue-t2-weapon.svg`
- `zombie-red-t3-base.svg` + `zombie-red-t3-weapon.svg`

## Base Stats

### Base Class (Player-targeting)
- Health: 100
- Speed: 50 pixels/second (currently disabled for testing)
- Damage: 10

### Stash Class (Gold stash-targeting)
- Health: 150
- Speed: 40 pixels/second (currently disabled for testing)
- Damage: 15

*Note: These are multiplied by tier multipliers*

## Visual Properties
- Size: 48x48px (25% smaller than player)
- Collision radius: 14px
- Hands width: 102px
- Hands height: 47px
- Hands orbit: 18px from center

## Example Stat Calculations

**Green T0 Base Zombie:**
- HP: 100 × 1.0 = 100
- Speed: 50 × 1.0 = 50
- Damage: 10 × 1.0 = 10

**Blue T2 Stash Zombie:**
- HP: 150 × 2.0 = 300
- Speed: 40 × 1.4 = 56
- Damage: 15 × 1.6 = 24

## ECS Components

Each zombie has the following components:
- `ZombieClass`: 'base' or 'stash'
- `ZombieColor`: color string (e.g., 'green')
- `ZombieTier`: tier number (0-3)
- `ZombieHealth`: current health
- `ZombieMaxHealth`: maximum health
- `ZombieSpeed`: movement speed in pixels/second
- `ZombieDamage`: damage per attack
- `ZombieTargetX`, `ZombieTargetY`: current target position
- `ZombieWeaponEl`: reference to hands/weapon DOM element

## Adding New Tiers

Edit `ZOMBIE_TIER_STATS` in `modules/zombie-system.js`:

```javascript
const ZOMBIE_TIER_STATS = {
  0: { healthMult: 1.0, speedMult: 1.0, damageMult: 1.0 },
  1: { healthMult: 1.5, speedMult: 1.2, damageMult: 1.3 },
  2: { healthMult: 2.0, speedMult: 1.4, damageMult: 1.6 },
  3: { healthMult: 3.0, speedMult: 1.6, damageMult: 2.0 },
  4: { healthMult: 4.0, speedMult: 1.8, damageMult: 2.5 }, // Add new tier
};
```

## Player Movement Speed

Player moves at **280 pixels/second** (7 tiles/second with 40px tiles).
