// Sprite helper setters extracted from game.js
import { WALL_BASE_ASSET_SCALE } from './build-assets.js';

export function setWallElAsset(el, url) {
  if (!el) return;
  el.style.backgroundImage = `url('${url}')`;
  el.style.backgroundRepeat = 'no-repeat';
  el.style.backgroundPosition = 'center center';
  // Fit art inside the square tile without cropping; preserve aspect
  el.style.backgroundSize = 'contain';
}

// Generic entity asset setter (full fill, centered)
export function setEntityElAsset(el, url) {
  if (!el) return;
  el.style.backgroundImage = `url('${url}')`;
  el.style.backgroundRepeat = 'no-repeat';
  el.style.backgroundPosition = 'center center';
  el.style.backgroundSize = '100% 100%';
}

// Specialized setter to preserve proportions for selected kinds and match wall visual scale
export function setEntityElAssetForKind(el, kind, url) {
  if (!el) return;
  el.style.backgroundImage = `url('${url}')`;
  el.style.backgroundRepeat = 'no-repeat';
  el.style.backgroundPosition = 'center center';
  // For these 1x1 kinds, fit art without cropping to avoid distortion
  if (kind === 'door' || kind === 'slowtrap' || kind === 'crafting') {
    el.style.backgroundSize = 'contain';
  } else if (kind === 'goldmine') {
    // Goldmine defaults to cover when set as a single background (though app composes layers separately)
    el.style.backgroundSize = 'cover';
  } else if (
    kind === 'arrow' || kind === 'cannon' || kind === 'melee' ||
    kind === 'bomb' || kind === 'mage' || kind === 'harvester' || kind === 'stash'
  ) {
    // Other 2x2 builds: cover to match example proportions
    el.style.backgroundSize = 'cover';
  } else {
    // Default behavior (may stretch non-square art)
    el.style.backgroundSize = '100% 100%';
  }
}
