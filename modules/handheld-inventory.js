// Handheld inventory management: items, icons, slot selection -> hands asset
// Usage:
//   const inv = initHandheldInventory({ inventory, getMode, setHandsAsset, tileSizeRef });
//   inv.init(); // builds icons, selects slot 0 (pickaxe), sets hands
//   inv.selectSlot(index); // programmatic selection (0..6)
//
export function initHandheldInventory(ctx = {}) {
  const {
    inventory,               // HTMLElement (#inventory)
    getMode = () => 'combat',
    setHandsAsset = () => {}, // fn(url)
    tileSizeRef = () => 40,
  } = ctx;

  const INVENTORY_SIZE = 7;
  const ITEMS = {
    pickaxe: {
      icon: "assets/ui/handheld inventory/icons/inventory-pickaxe-t1.svg",
      hands: "assets/ui/handheld inventory/hands/player-pickaxe-t1-2.svg",
    },
  };

  const slots = new Array(INVENTORY_SIZE).fill(null);
  let selectedIndex = 0;

  // Start with pickaxe in slot 0
  slots[0] = 'pickaxe';

  function renderSlots() {
    if (!inventory) return;
    const els = inventory.querySelectorAll('.inv-slot');
    els.forEach((el, i) => {
      const id = slots[i];
      const item = id ? ITEMS[id] : null;
      if (item && item.icon) {
        el.style.backgroundImage = `url('${item.icon}')`;
        el.style.backgroundRepeat = 'no-repeat';
        el.style.backgroundPosition = 'center center';
        el.style.backgroundSize = '80% 80%';
      } else {
        el.style.backgroundImage = '';
      }
      if (i === selectedIndex) el.classList.add('selected');
      else el.classList.remove('selected');
    });
  }

  function applyHandsForSelected() {
    const id = slots[selectedIndex];
    const item = id ? ITEMS[id] : null;
    setHandsAsset(item && item.hands ? item.hands : '');
  }

  function selectSlot(index) {
    const i = Math.max(0, Math.min(INVENTORY_SIZE - 1, index | 0));
    selectedIndex = i;
    renderSlots();
    if (getMode() === 'combat') applyHandsForSelected();
  }

  function wireClicks() {
    if (!inventory || inventory._hhInvWired) return;
    inventory._hhInvWired = true;
    const els = inventory.querySelectorAll('.inv-slot');
    els.forEach((el, i) => {
      el.addEventListener('click', (e) => {
        if (getMode() !== 'combat') return;
        selectSlot(i);
        e.preventDefault();
        e.stopPropagation();
      });
    });
  }

  function init() {
    wireClicks();
    // Ensure slots render and hands follow slot 0 (pickaxe)
    selectedIndex = 0;
    renderSlots();
    applyHandsForSelected();
  }

  function setItem(index, id) {
    if (!(id in ITEMS)) return;
    const i = Math.max(0, Math.min(INVENTORY_SIZE - 1, index | 0));
    slots[i] = id;
    renderSlots();
  }

  return { init, selectSlot, setItem };
}
