// Handheld inventory management: items, icons, slot selection -> hands asset
// Features: drag-and-drop with swapping, tier-based pickaxes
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
      tier: 1,
    },
  };

  const slots = new Array(INVENTORY_SIZE).fill(null);
  let selectedIndex = 0;
  let dragSourceIndex = -1;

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

  function wireDragAndDrop() {
    if (!inventory || inventory._hhInvWired) return;
    inventory._hhInvWired = true;
    const els = inventory.querySelectorAll('.inv-slot');
    
    els.forEach((el, i) => {
      // Click to select
      el.addEventListener('click', (e) => {
        if (getMode() !== 'combat') return;
        selectSlot(i);
        e.preventDefault();
        e.stopPropagation();
      });

      // Drag start
      el.setAttribute('draggable', 'true');
      el.addEventListener('dragstart', (e) => {
        if (getMode() !== 'combat') return;
        if (!slots[i]) {
          e.preventDefault();
          return;
        }
        dragSourceIndex = i;
        el.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', i.toString());
      });

      // Drag end
      el.addEventListener('dragend', (e) => {
        el.classList.remove('dragging');
        dragSourceIndex = -1;
        // Remove all drag-over classes
        els.forEach(slot => slot.classList.remove('drag-over'));
      });

      // Drag over (allow drop)
      el.addEventListener('dragover', (e) => {
        if (getMode() !== 'combat') return;
        if (dragSourceIndex < 0 || dragSourceIndex === i) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        el.classList.add('drag-over');
      });

      // Drag leave
      el.addEventListener('dragleave', (e) => {
        el.classList.remove('drag-over');
      });

      // Drop
      el.addEventListener('drop', (e) => {
        e.preventDefault();
        el.classList.remove('drag-over');
        if (getMode() !== 'combat') return;
        if (dragSourceIndex < 0 || dragSourceIndex === i) return;
        
        // Swap items
        const temp = slots[i];
        slots[i] = slots[dragSourceIndex];
        slots[dragSourceIndex] = temp;
        
        // Update selected index if needed
        if (selectedIndex === dragSourceIndex) {
          selectedIndex = i;
        } else if (selectedIndex === i) {
          selectedIndex = dragSourceIndex;
        }
        
        renderSlots();
        applyHandsForSelected();
      });
    });
  }

  function init() {
    wireDragAndDrop();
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

  function getItemTier(index) {
    const i = Math.max(0, Math.min(INVENTORY_SIZE - 1, index | 0));
    const id = slots[i];
    const item = id ? ITEMS[id] : null;
    return item?.tier || 1;
  }

  function getSelectedTier() {
    return getItemTier(selectedIndex);
  }

  return { init, selectSlot, setItem, getItemTier, getSelectedTier };
}
