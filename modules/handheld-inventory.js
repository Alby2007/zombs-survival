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
  
  // Generate items for all weapon types and tiers
  const ITEMS = {};
  
  // Pickaxe (8 tiers)
  for (let tier = 1; tier <= 8; tier++) {
    ITEMS[`pickaxe_t${tier}`] = {
      icon: `assets/ui/inventory/inventory-pickaxe-t${tier}.svg`,
      hands: `assets/player/player-pickaxe-t${tier}.svg`,
      tier: tier,
      name: `Pickaxe T${tier}`,
      type: 'pickaxe'
    };
  }
  
  // Spear (8 tiers)
  for (let tier = 1; tier <= 8; tier++) {
    ITEMS[`spear_t${tier}`] = {
      icon: `assets/ui/inventory/inventory-spear-t${tier}.svg`,
      hands: `assets/player/player-spear-t${tier}.svg`,
      tier: tier,
      name: `Spear T${tier}`,
      type: 'spear'
    };
  }
  
  // Bow (8 tiers)
  for (let tier = 1; tier <= 8; tier++) {
    ITEMS[`bow_t${tier}`] = {
      icon: `assets/ui/inventory/inventory-bow-t${tier}.svg`,
      hands: `assets/player/player-bow-t${tier}.svg`,
      tier: tier,
      name: `Bow T${tier}`,
      type: 'bow'
    };
  }
  
  // Bomb (8 tiers)
  for (let tier = 1; tier <= 8; tier++) {
    ITEMS[`bomb_t${tier}`] = {
      icon: `assets/ui/inventory/inventory-bomb-t${tier}.svg`,
      hands: `assets/player/player-bomb-t${tier}.svg`,
      tier: tier,
      name: `Bomb T${tier}`,
      type: 'bomb'
    };
  }

  const slots = new Array(INVENTORY_SIZE).fill(null);
  let selectedIndex = 0;
  let dragSourceIndex = -1;
  let isDragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  const DRAG_THRESHOLD = 5; // pixels to move before drag starts

  // Start with just tier 1 pickaxe in slot 0
  slots[0] = 'pickaxe_t1';

  function renderSlots() {
    if (!inventory) return;
    const els = inventory.querySelectorAll('.inv-slot');
    els.forEach((el, i) => {
      const id = slots[i];
      const item = id ? ITEMS[id] : null;
      
      // Clear existing content
      el.innerHTML = '';
      
      if (item && item.icon) {
        // Create image element
        const img = document.createElement('img');
        img.src = item.icon;
        img.draggable = false; // Prevent image from being dragged separately
        img.style.width = '80%';
        img.style.height = '80%';
        img.style.objectFit = 'contain';
        img.style.pointerEvents = 'none'; // Let parent handle all events
        img.style.userSelect = 'none';
        img.style.webkitUserDrag = 'none';
        el.appendChild(img);
        el.setAttribute('data-has-item', 'true');
        el.setAttribute('draggable', 'true'); // Make the slot draggable
      } else {
        el.removeAttribute('data-has-item');
        el.removeAttribute('draggable'); // Remove draggable from empty slots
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
    console.log('[HandInv] wireDragAndDrop called, inventory:', inventory);
    if (!inventory) {
      console.error('[HandInv] No inventory element found!');
      return;
    }
    if (inventory._hhInvWired) {
      console.log('[HandInv] Already wired, skipping');
      return;
    }
    inventory._hhInvWired = true;
    const els = inventory.querySelectorAll('.inv-slot');
    console.log('[HandInv] Found', els.length, 'inventory slots');
    
    // Global mousemove handler for drag tracking
    document.addEventListener('mousemove', (e) => {
      if (dragSourceIndex < 0) return;
      
      const dx = e.clientX - dragStartX;
      const dy = e.clientY - dragStartY;
      const distance = Math.sqrt(dx * dx + dy * dy);
      
      if (!isDragging && distance > DRAG_THRESHOLD) {
        isDragging = true;
        console.log('[HandInv] ✅ DRAG STARTED from slot', dragSourceIndex);
        els[dragSourceIndex].classList.add('dragging');
      }
      
      if (isDragging) {
        // Highlight drop target
        els.forEach((slot, idx) => {
          const rect = slot.getBoundingClientRect();
          if (e.clientX >= rect.left && e.clientX <= rect.right &&
              e.clientY >= rect.top && e.clientY <= rect.bottom) {
            slot.classList.add('drag-over');
          } else {
            slot.classList.remove('drag-over');
          }
        });
      }
    });
    
    // Global mouseup handler for drop
    document.addEventListener('mouseup', (e) => {
      if (dragSourceIndex < 0) return;
      
      if (isDragging) {
        console.log('[HandInv] 🎯 Mouse released, checking for drop target');
        // Find which slot we're over
        let dropIndex = -1;
        els.forEach((slot, idx) => {
          const rect = slot.getBoundingClientRect();
          if (e.clientX >= rect.left && e.clientX <= rect.right &&
              e.clientY >= rect.top && e.clientY <= rect.bottom) {
            dropIndex = idx;
          }
        });
        
        if (dropIndex >= 0 && dropIndex !== dragSourceIndex) {
          console.log('[HandInv] ✅ DROP on slot', dropIndex, 'from slot', dragSourceIndex);
          // Swap items
          const temp = slots[dropIndex];
          slots[dropIndex] = slots[dragSourceIndex];
          slots[dragSourceIndex] = temp;
          
          // Update selected index if needed
          if (selectedIndex === dragSourceIndex) {
            selectedIndex = dropIndex;
          } else if (selectedIndex === dropIndex) {
            selectedIndex = dragSourceIndex;
          }
          
          renderSlots();
          applyHandsForSelected();
        }
      }
      
      // Clean up
      els.forEach(slot => {
        slot.classList.remove('dragging');
        slot.classList.remove('drag-over');
      });
      dragSourceIndex = -1;
      isDragging = false;
    });
    
    els.forEach((el, i) => {
      console.log('[HandInv] Setting up slot', i);
      
      // Click to select
      el.addEventListener('click', (e) => {
        console.log('[HandInv] Click on slot', i);
        if (getMode() !== 'combat') return;
        selectSlot(i);
        e.preventDefault(); // Prevent click-through to game map
        e.stopPropagation(); // Stop event from bubbling
      });

      // Custom drag with mousedown/mousemove/mouseup
      el.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return; // Only left click
        if (getMode() !== 'combat') return;
        if (!slots[i]) return; // No item to drag
        
        console.log('[HandInv] 🖱️ Mousedown on slot', i, 'starting drag tracking');
        dragSourceIndex = i;
        isDragging = false;
        dragStartX = e.clientX;
        dragStartY = e.clientY;
        e.preventDefault(); // Prevent text selection
      });

      // Drag start (draggable attribute is set dynamically in renderSlots)
      el.addEventListener('dragstart', (e) => {
        console.log('[HandInv] ✅ DRAGSTART FIRED on slot', i, 'mode:', getMode(), 'has item:', !!slots[i]);
        if (getMode() !== 'combat') {
          console.log('[HandInv] Not in combat mode, preventing drag');
          e.preventDefault();
          return;
        }
        if (!slots[i]) {
          console.log('[HandInv] Empty slot, preventing drag');
          e.preventDefault();
          return;
        }
        console.log('[HandInv] ✅ Starting drag from slot', i, 'item:', slots[i]);
        dragSourceIndex = i;
        el.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', i.toString());
        
        // Set custom drag image (the slot's image)
        const img = el.querySelector('img');
        if (img) {
          e.dataTransfer.setDragImage(img, img.width / 2, img.height / 2);
        }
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
        console.log('[HandInv] Drop on slot', i, 'from slot', dragSourceIndex);
        e.preventDefault();
        el.classList.remove('drag-over');
        if (getMode() !== 'combat') return;
        if (dragSourceIndex < 0 || dragSourceIndex === i) return;
        
        console.log('[HandInv] Swapping slots', dragSourceIndex, 'and', i);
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
        
        console.log('[HandInv] After swap, slots:', slots);
        renderSlots();
        applyHandsForSelected();
      });
    });
  }

  function init() {
    console.log('[HandInv] init() called');
    wireDragAndDrop();
    // Ensure slots render and hands follow slot 0 (pickaxe)
    selectedIndex = 0;
    renderSlots();
    applyHandsForSelected();
    console.log('[HandInv] Initialization complete, slots:', slots);
    
    // Test if drag is supported
    const testEl = inventory.querySelector('.inv-slot');
    if (testEl) {
      console.log('[HandInv] Test element draggable:', testEl.draggable, 'attribute:', testEl.getAttribute('draggable'));
      console.log('[HandInv] Test element ondragstart:', typeof testEl.ondragstart);
    }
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
  
  function getSelectedIndex() {
    return selectedIndex;
  }

  function getSlots() {
    return [...slots]; // Return copy to prevent external modification
  }

  function addItem(itemId) {
    // Find first empty slot
    const emptyIndex = slots.findIndex(slot => slot === null);
    if (emptyIndex !== -1 && itemId in ITEMS) {
      slots[emptyIndex] = itemId;
      renderSlots();
      return true;
    }
    return false;
  }

  function removeItem(index) {
    const i = Math.max(0, Math.min(INVENTORY_SIZE - 1, index | 0));
    slots[i] = null;
    renderSlots();
    if (selectedIndex === i) {
      applyHandsForSelected();
    }
  }

  return { 
    init, 
    selectSlot, 
    setItem, 
    getItemTier, 
    getSelectedTier,
    getSelectedIndex,
    getSlots,
    addItem,
    removeItem,
  };
}
