// Footprint (in tiles) per type; exported for reuse across modules
// Falls back to 1x1 for unknown types.

export function getGridSizeForType(type) {
  switch (type) {
    case 'tree': return { width: 6, height: 6 }; // OOB trees are 6x tile size
    case 'stone': return { width: 3, height: 3 };
    case 'wall': return { width: 1, height: 1 };
    case 'stash': return { width: 2, height: 2 };
    case 'door': return { width: 1, height: 1 };
    case 'slowtrap': return { width: 1, height: 1 };
    case 'arrow': return { width: 2, height: 2 };
    case 'cannon': return { width: 2, height: 2 };
    case 'melee': return { width: 2, height: 2 };
    case 'bomb': return { width: 2, height: 2 };
    case 'mage': return { width: 2, height: 2 };
    case 'goldmine': return { width: 2, height: 2 };
    case 'harvester': return { width: 2, height: 2 };
    case 'crafting': return { width: 1, height: 1 };
    default: return { width: 1, height: 1 };
  }
}
