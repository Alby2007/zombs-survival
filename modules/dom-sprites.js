// Sprite helper setters and composition builders
import { WALL_BASE_ASSET_SCALE, BUILD_GOLDMINE_BASE_ASSET, BUILD_GOLDMINE_HEAD_ASSET, BUILD_MAGETOWER_BASE_ASSET, BUILD_MAGETOWER_HEAD_ASSET, BUILD_BOMBTOWER_BASE_ASSET, BUILD_BOMBTOWER_HEAD_ASSET, BUILD_ARROWTOWER_BASE_ASSET, BUILD_ARROWTOWER_HEAD_ASSET, BUILD_CANNONTOWER_BASE_ASSET, BUILD_CANNONTOWER_HEAD_ASSET, BUILD_MELEETOWER_BASE_ASSET, BUILD_MELEETOWER_HEAD_ASSET, BUILD_MELEETOWER_MIDDLE_ASSET } from './build-assets.js';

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

// Composition helpers for multi-layer builds
export function composeGoldmine(el) {
  if (!el) return;
  const base = document.createElement('div');
  base.className = 'sprite-base';
  base.style.position = 'absolute';
  base.style.inset = '0';
  base.style.backgroundImage = `url('${BUILD_GOLDMINE_BASE_ASSET}')`;
  base.style.backgroundRepeat = 'no-repeat';
  base.style.backgroundPosition = 'center';
  base.style.backgroundSize = 'cover';
  const head = document.createElement('div');
  head.className = 'sprite-head spin';
  head.style.position = 'absolute';
  head.style.left = '3%'; head.style.top = '3%'; head.style.right = '3%'; head.style.bottom = '3%';
  head.style.backgroundImage = `url('${BUILD_GOLDMINE_HEAD_ASSET}')`;
  head.style.backgroundRepeat = 'no-repeat';
  head.style.backgroundPosition = 'center';
  head.style.backgroundSize = 'contain';
  el.appendChild(base);
  el.appendChild(head);
}

export function composeMage(el) {
  if (!el) return;
  console.log(`[Mage] Composing mage tower. Base: ${BUILD_MAGETOWER_BASE_ASSET}, Head: ${BUILD_MAGETOWER_HEAD_ASSET}`);
  const base = document.createElement('div');
  base.className = 'sprite-base';
  base.style.position = 'absolute';
  base.style.left = '0';
  base.style.top = '0';
  base.style.right = '0';
  base.style.bottom = '0';
  base.style.backgroundImage = `url('${BUILD_MAGETOWER_BASE_ASSET}')`;
  base.style.backgroundRepeat = 'no-repeat';
  base.style.backgroundPosition = 'center center';
  base.style.backgroundSize = 'cover';
  const headWrap = document.createElement('div');
  headWrap.className = 'head-wrap mage-head-wrap';
  headWrap.style.position = 'absolute';
  headWrap.style.left = '50%';
  headWrap.style.top = '50%';
  headWrap.style.transform = 'translate(-50%, -50%)';
  headWrap.style.width = '42%';
  headWrap.style.height = '42%';
  headWrap.style.pointerEvents = 'none';
  const head = document.createElement('div');
  head.className = 'sprite-head';
  head.style.position = 'absolute';
  head.style.left = '0';
  head.style.top = '0';
  head.style.width = '100%';
  head.style.height = '100%';
  head.style.backgroundImage = `url('${BUILD_MAGETOWER_HEAD_ASSET}')`;
  head.style.backgroundRepeat = 'no-repeat';
  head.style.backgroundPosition = 'center center';
  head.style.backgroundSize = 'contain';
  headWrap.appendChild(head);
  el.appendChild(base);
  el.appendChild(headWrap);
  console.log(`[Mage] Mage tower composed. Children: ${el.children.length}`);
}

export function composeBomb(el) {
  if (!el) return;
  const base = document.createElement('div');
  base.className = 'sprite-base';
  base.style.position = 'absolute';
  base.style.inset = '0';
  base.style.backgroundImage = `url('${BUILD_BOMBTOWER_BASE_ASSET}')`;
  base.style.backgroundRepeat = 'no-repeat';
  base.style.backgroundPosition = 'center';
  base.style.backgroundSize = 'cover';
  const headWrap = document.createElement('div');
  headWrap.className = 'head-wrap bomb-head-wrap';
  headWrap.style.position = 'absolute';
  headWrap.style.left = '50%';
  headWrap.style.top = '50%';
  headWrap.style.transform = 'translate(-50%, -50%)';
  headWrap.style.width = '30%';
  headWrap.style.height = '30%';
  const head = document.createElement('div');
  head.className = 'sprite-head';
  head.style.position = 'absolute';
  head.style.inset = '0';
  head.style.backgroundImage = `url('${BUILD_BOMBTOWER_HEAD_ASSET}')`;
  head.style.backgroundRepeat = 'no-repeat';
  head.style.backgroundPosition = 'center';
  head.style.backgroundSize = 'contain';
  headWrap.appendChild(head);
  el.appendChild(base);
  el.appendChild(headWrap);
}

export function composeArrow(el) {
  if (!el) return;
  const base = document.createElement('div');
  base.className = 'sprite-base';
  base.style.position = 'absolute';
  base.style.inset = '0';
  base.style.backgroundImage = `url('${BUILD_ARROWTOWER_BASE_ASSET}')`;
  base.style.backgroundRepeat = 'no-repeat';
  base.style.backgroundPosition = 'center';
  base.style.backgroundSize = 'cover';
  const headWrap = document.createElement('div');
  headWrap.className = 'head-wrap arrow-head-wrap';
  headWrap.style.position = 'absolute';
  headWrap.style.left = '50%';
  headWrap.style.top = '50%';
  headWrap.style.transform = 'translate(-50%, -50%)';
  headWrap.style.width = '120%';
  headWrap.style.height = '120%';
  const head = document.createElement('div');
  head.className = 'sprite-head';
  head.style.position = 'absolute';
  head.style.inset = '0';
  head.style.backgroundImage = `url('${BUILD_ARROWTOWER_HEAD_ASSET}')`;
  head.style.backgroundRepeat = 'no-repeat';
  head.style.backgroundPosition = 'center';
  head.style.backgroundSize = 'contain';
  headWrap.appendChild(head);
  el.appendChild(base);
  el.appendChild(headWrap);
}

export function composeCannon(el) {
  if (!el) return;
  const base = document.createElement('div');
  base.className = 'sprite-base';
  base.style.position = 'absolute';
  base.style.inset = '0';
  base.style.backgroundImage = `url('${BUILD_CANNONTOWER_BASE_ASSET}')`;
  base.style.backgroundRepeat = 'no-repeat';
  base.style.backgroundPosition = 'center';
  base.style.backgroundSize = 'cover';
  const headWrap = document.createElement('div');
  headWrap.className = 'head-wrap cannon-head-wrap';
  headWrap.style.position = 'absolute';
  headWrap.style.left = '50%';
  headWrap.style.top = '50%';
  headWrap.style.transform = 'translate(-50%, -50%)';
  headWrap.style.width = '120%';
  headWrap.style.height = '120%';
  const head = document.createElement('div');
  head.className = 'sprite-head';
  head.style.position = 'absolute';
  head.style.inset = '0';
  head.style.backgroundImage = `url('${BUILD_CANNONTOWER_HEAD_ASSET}')`;
  head.style.backgroundRepeat = 'no-repeat';
  head.style.backgroundPosition = 'center';
  head.style.backgroundSize = 'contain';
  headWrap.appendChild(head);
  el.appendChild(base);
  el.appendChild(headWrap);
}

export function composeMelee(el) {
  if (!el) return;
  const base = document.createElement('div');
  base.className = 'sprite-base';
  base.style.backgroundImage = `url('${BUILD_MELEETOWER_BASE_ASSET}')`;
  const middleWrap = document.createElement('div');
  middleWrap.className = 'head-wrap melee-middle-wrap';
  middleWrap.style.left = '70%';
  middleWrap.style.top = '50%';
  middleWrap.style.width = '85%';
  middleWrap.style.height = '85%';
  const middle = document.createElement('div');
  middle.className = 'melee-middle';
  middle.style.position = 'absolute';
  middle.style.left = '0'; middle.style.top = '0';
  middle.style.width = '100%'; middle.style.height = '100%';
  middle.style.pointerEvents = 'none';
  middle.style.backgroundImage = `url('${BUILD_MELEETOWER_MIDDLE_ASSET}')`;
  middle.style.backgroundRepeat = 'no-repeat';
  middle.style.backgroundPosition = 'center center';
  middle.style.backgroundSize = 'contain';
  middleWrap.appendChild(middle);
  const headWrap = document.createElement('div');
  headWrap.className = 'head-wrap melee-head-wrap';
  headWrap.style.width = '80%';
  headWrap.style.height = '80%';
  const head = document.createElement('div');
  head.className = 'sprite-head';
  head.style.backgroundImage = `url('${BUILD_MELEETOWER_HEAD_ASSET}')`;
  headWrap.appendChild(head);
  el.appendChild(base);
  el.appendChild(middleWrap);
  el.appendChild(headWrap);
}
