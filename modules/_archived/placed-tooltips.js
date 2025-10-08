(function () {
  function onReady(fn) {
    if (document.readyState === 'complete' || document.readyState === 'interactive') {
      setTimeout(fn, 0);
    } else {
      document.addEventListener('DOMContentLoaded', fn, { once: true });
    }
  }

  onReady(() => {
    const DEV = (() => { try { return !!(window.__DEV__ || (localStorage && localStorage.getItem('dev') === '1')); } catch { return false; } })();
    const guard = (fn, label = 'guard') => { try { return fn(); } catch (e) { if (DEV) { try { console.warn('[DEV]', label, e); } catch {} } } };
    const GOLD_STASH_TEX = 'assets/map/map-grass-gold-stash.png?v=1';
    
    // Track last placement time to prevent tooltips from opening immediately after placing
    let lastPlacementTime = 0;
    const PLACEMENT_COOLDOWN = 300; // ms
    
    // Inject runtime CSS to ensure placed entity tooltips do NOT appear on hover.
    // They will only appear when the parent has the .show-tip class (set on LMB press).
    (function ensureRuntimeCss() {
      const STYLE_ID = 'placed-tooltips-runtime-style';
      if (document.getElementById(STYLE_ID)) return;
      const css = `
        /* Base tooltip styles - visibility controlled by inline styles in JS */
        .entity.build .build-tooltip { 
          min-width: 240px; max-width: 380px; padding: 12px 14px; 
          position: fixed; z-index: 10000;
          background: rgba(0, 0, 0, 0.9);
          border: 1px solid rgba(255, 255, 255, 0.2);
          border-radius: 8px;
          opacity: 0;
          visibility: hidden;
          pointer-events: none;
        }
        /* Shown state - raise entire building element above tod-overlay */
        .entity.build.show-tip { position: relative; z-index: 10000; }
        .entity.build .build-tooltip .tip-title,
        .build-tooltip .tip-title { font-size: 15px; line-height: 1.25; color: #fff; }
        .entity.build .build-tooltip .tip-sub,
        .build-tooltip .tip-sub { font-size: 13px; color: rgba(255,255,255,0.75); }
        /* Body box under subtitle */
        .entity.build .build-tooltip .tip-body-box,
        .build-tooltip .tip-body-box { margin-top: 8px; background: rgba(0,0,0,0.55); border: 1px solid rgba(255,255,255,0.15); border-radius: 6px; padding: 10px 12px; }
        .entity.build .build-tooltip .kv-label,
        .build-tooltip .kv-label { color: rgba(255,255,255,0.65); font: 600 12px/1.25 system-ui, sans-serif; margin-right: 6px; }
        .entity.build .build-tooltip .kv-value,
        .build-tooltip .kv-value { color: #fff; font: 700 13px/1.25 system-ui, sans-serif; }
        /* Actions */
        .entity.build .build-tooltip .tip-actions,
        .build-tooltip .tip-actions { margin-top: 8px; display: flex; flex-direction: column; gap: 6px; }
        .entity.build .build-tooltip .tip-btn,
        .build-tooltip .tip-btn { position: relative; border-radius: 6px; padding: 8px 10px; text-align: left; font: 700 13px/1 system-ui, sans-serif; color: #fff; user-select: none; display: flex; align-items: center; justify-content: flex-start; gap: 6px; }
        .entity.build .build-tooltip .tip-btn.upgrade,
        .build-tooltip .tip-btn.upgrade { background: #2e7d32; cursor: pointer; }
        .entity.build .build-tooltip .tip-btn.upgrade.disabled,
        .build-tooltip .tip-btn.upgrade.disabled { opacity: 0.55; cursor: not-allowed; pointer-events: none; }
        .entity.build .build-tooltip .tip-btn.upgrade .tip-cost,
        .build-tooltip .tip-btn.upgrade .tip-cost { margin-left: 6px; font-weight: 700; }
        .entity.build .build-tooltip .tip-btn.upgrade .tip-cost.insufficient,
        .build-tooltip .tip-btn.upgrade .tip-cost.insufficient { color: #ff5a5a; }
        .entity.build .build-tooltip .tip-btn.upgrade .tip-cost .insufficient,
        .build-tooltip .tip-btn.upgrade .tip-cost .insufficient { color: #ff5a5a; }
        .entity.build .build-tooltip .tip-btn.sell,
        .build-tooltip .tip-btn.sell { background: #c62828; }
        .entity.build .build-tooltip .tip-btn.sell.disabled,
        .build-tooltip .tip-btn.sell.disabled { opacity: 0.40; pointer-events: none; }
        /* Mini HP bar */
        .entity.build .build-tooltip .tip-hp,
        .build-tooltip .tip-hp { position: absolute; top: 8px; right: 8px; }
        .entity.build .build-tooltip .tip-hp .hp-bg,
        .build-tooltip .tip-hp .hp-bg { position: relative; width: 120px; height: 16px; background: rgba(0,0,0,0.75); border-radius: 4px; overflow: hidden; box-shadow: inset 0 0 0 1px rgba(255,255,255,0.15); }
        .entity.build .build-tooltip .tip-hp .hp-fill,
        .build-tooltip .tip-hp .hp-fill { position: absolute; left: 0; top: 0; bottom: 0; width: 100%; background: #62A204; border-radius: inherit; }
        .entity.build .build-tooltip .tip-hp .hp-label,
        .build-tooltip .tip-hp .hp-label { position: absolute; left: 6px; top: 50%; transform: translateY(-50%); color: #fff; font: 800 11px/1 system-ui, sans-serif; letter-spacing: 0.4px; text-shadow: 0 1px 1px rgba(0,0,0,0.6); pointer-events: none; z-index: 1; }
        /* Gold Stash ground overlay via pseudo-element to ensure it renders above base grass */
        .tile.gold-zone { position: relative; }
        .tile.gold-zone::after { content: ''; position: absolute; left: 0; top: 0; right: 0; bottom: 0; pointer-events: none; background-image: url('${GOLD_STASH_TEX}'); background-size: 100% 100%; background-repeat: no-repeat; z-index: 2; box-shadow: inset 0 0 0 1px rgba(0,0,0,0.25); }
        /* Dedicated overlay layer: keep under entity sprites within #entities stacking context */
        #gold-zone-overlay { position: absolute; inset: 0; pointer-events: none; z-index: 0; }
        #gold-zone-overlay .gold-zone-ovr {
          position: absolute;
          width: var(--tile-size, 64px);
          height: var(--tile-size, 64px);
          background-image: url('${GOLD_STASH_TEX}');
          background-size: 100% 100%;
          background-repeat: no-repeat;
          z-index: 0;
          /* Make the overlay fully replace the base grass visually */
          background-color: transparent;
          box-shadow: none;
        }
      `;
      const style = document.createElement('style');
      style.id = STYLE_ID;
      style.type = 'text/css';
      style.appendChild(document.createTextNode(css));
      document.head.appendChild(style);
    })();
    const TYPE_SET = new Set([
      'wall','door','slowtrap','arrow','cannon','melee','bomb','mage','goldmine','harvester','crafting','stash'
    ]);

    // Track the single currently open placed tooltip element
    let currentOpenEl = null;

    // Track current Gold Stash 20x20 highlight overlay to restore later
    let currentStashAreaOwner = null;
    let currentStashTiles = []; // overlay cell divs
    const DEBUG_STASH_HL = true;

    function readTileSize() {
      const tiles = document.getElementById('tiles');
      if (!tiles || !window.getComputedStyle) return 40;
      const v = getComputedStyle(tiles).getPropertyValue('--tile-size') || '';
      const n = parseFloat(v);
      return isFinite(n) && n > 0 ? n : 40;
    }

    // Preload the gold-stash texture once so it is immediately available when applied
    const _pre = new Image();
    _pre.onload = () => console.log('[StashHighlight] Preloaded', GOLD_STASH_TEX);
    _pre.onerror = (e) => console.warn('[StashHighlight] Failed to preload', GOLD_STASH_TEX, e);
    _pre.src = GOLD_STASH_TEX;

    function clearStashArea() {
      // Clear overlay layer if present
      const entities = document.getElementById('entities');
      const ov = entities && entities.querySelector('#gold-zone-overlay');
      if (ov) ov.innerHTML = '';
      currentStashTiles = [];
      currentStashAreaOwner = null;
    }

    function ensureGoldOverlay() {
      const entities = document.getElementById('entities');
      if (!entities) return null;
      let ov = entities.querySelector('#gold-zone-overlay');
      if (!ov) {
        ov = document.createElement('div');
        ov.id = 'gold-zone-overlay';
        // Place as the first child so it stays beneath placed entities
        if (entities.firstChild) entities.insertBefore(ov, entities.firstChild);
        else entities.appendChild(ov);
      }
      return ov;
    }

    function highlightStashArea(ownerEl) {
      guard(() => {
        if (!ownerEl) return;
        // Clear previous first
        if (currentStashAreaOwner && currentStashAreaOwner !== ownerEl) clearStashArea();
        const entities = document.getElementById('entities');
        if (!entities) return;
        const overlay = ensureGoldOverlay();
        if (!overlay) return;
        overlay.innerHTML = '';
        // Compute world-space tile size using the known 2x2 stash footprint
        const footW = ownerEl.offsetWidth;
        const footH = ownerEl.offsetHeight;
        const tileSize = Math.max(1, Math.round(footW / 2));
        // Stash center in world space (entities children use world-space left/top)
        const stashCx = ownerEl.offsetLeft + footW / 2;
        const stashCy = ownerEl.offsetTop + footH / 2;
        // Base grid coordinate in world tiles
        const baseC = Math.floor(stashCx / tileSize);
        const baseR = Math.floor(stashCy / tileSize);
        const half = 20; // 40x40 window (doubled from 20x20)
        const minC = baseC - half, maxC = baseC + half - 1;
        const minR = baseR - half, maxR = baseR + half - 1;
        // Create a single repeated background block for full coverage and perf
        const widthTiles = (maxC - minC + 1);
        const heightTiles = (maxR - minR + 1);
        const o = document.createElement('div');
        o.className = 'gold-zone-ovr-block';
        o.style.position = 'absolute';
        o.style.left = `${minC * tileSize}px`;
        o.style.top = `${minR * tileSize}px`;
        o.style.width = `${widthTiles * tileSize}px`;
        o.style.height = `${heightTiles * tileSize}px`;
        o.style.backgroundImage = `url('${GOLD_STASH_TEX}')`;
        o.style.backgroundRepeat = 'repeat';
        o.style.backgroundSize = `${tileSize}px ${tileSize}px`;
        o.style.pointerEvents = 'none';
        o.style.zIndex = '0';
        overlay.appendChild(o);
        currentStashTiles.push(o);
        console.log('[StashHighlight] World anchor block', { baseC, baseR, tileSize, widthTiles, heightTiles });
        currentStashAreaOwner = ownerEl;
      }, 'stash:highlight');
    }

    const TITLES = {
      wall: 'Wall',
      door: 'Door',
      slowtrap: 'Slow Trap',
      arrow: 'Arrow Tower',
      cannon: 'Cannon Tower',
      melee: 'Melee Tower',
      bomb: 'Bomb Tower',
      mage: 'Mage Tower',
      goldmine: 'Gold Mine',
      harvester: 'Harvester',
      crafting: 'Crafting Table',
      stash: 'Gold Stash',
    };

    const TIERS = {
      wall: 'tier I Building',
      door: 'tier I Building',
      slowtrap: 'tier I Building',
      arrow: 'tier I Building',
      cannon: 'tier I Building',
      melee: 'tier I Building',
      bomb: 'tier I Building',
      mage: 'tier I Building',
      goldmine: 'tier I Building',
      harvester: 'tier I Building',
      crafting: 'tier I Building',
      stash: 'tier I Building',
    };

    function detectKind(el) {
      // Prefer dataset if ever provided
      if (el && el.dataset && el.dataset.kind) return el.dataset.kind;
      if (!el || !el.classList) return '';
      for (const t of TYPE_SET) { if (el.classList.contains(t)) return t; }
      return '';
    }

    function ensureTooltip(el, kind) {
      guard(() => {
        if (!el) return;
        // Don't create tooltips for invisible barriers (spam prevention)
        if (el.classList && el.classList.contains('invisible-barrier')) return;
        
        if (el._placedTooltip) {
          // Already attached, just make sure it's in body
          if (!document.body.contains(el._placedTooltip)) {
            document.body.appendChild(el._placedTooltip);
          }
          return;
        }
        // Allow hover over entity to trigger tooltip
        try { el.style.pointerEvents = 'auto'; } catch {}
        const tip = document.createElement('div');
        tip.className = 'build-tooltip';
        tip.setAttribute('role', 'tooltip');
        const title = document.createElement('div');
        title.className = 'tip-title';
        title.textContent = TITLES[kind] || (kind ? (kind.charAt(0).toUpperCase() + kind.slice(1)) : '');
        const sub = document.createElement('div');
        sub.className = 'tip-sub';
        sub.textContent = TIERS[kind] || '';
        tip.appendChild(title);
        tip.appendChild(sub);
        
        // CRITICAL: Start tooltip completely hidden
        tip.style.setProperty('opacity', '0', 'important');
        tip.style.setProperty('visibility', 'hidden', 'important');
        tip.style.setProperty('pointer-events', 'none', 'important');
        
        // Append to body instead of building element to escape transformed parent
        document.body.appendChild(tip);
        
        // Store reference so we can find it later
        el._placedTooltip = tip;
        console.log('[Tooltip] Created and stored tooltip for', kind, 'element:', el);

        // Stash-specific body, actions, and mini HP bar
        let refreshCost = null; // will be set for stash to refresh cost color
        if (kind === 'stash') {
          // Mini HP bar (top-right)
          const hp = document.createElement('div');
          hp.className = 'tip-hp';
          const hpLabel = document.createElement('div');
          hpLabel.className = 'hp-label';
          hpLabel.textContent = 'HP';
          const hpBg = document.createElement('div');
          hpBg.className = 'hp-bg';
          const hpFill = document.createElement('div');
          hpFill.className = 'hp-fill';
          // For now, show full health fill
          hpFill.style.width = '100%';
          hpBg.appendChild(hpFill);
          hpBg.appendChild(hpLabel);
          hp.appendChild(hpBg);
          tip.appendChild(hp);

          // Body box: Health: 1500
          const bodyBox = document.createElement('div');
          bodyBox.className = 'tip-body-box';
          const kvLabel = document.createElement('span');
          kvLabel.className = 'kv-label';
          kvLabel.textContent = 'Health:';
          const kvValue = document.createElement('span');
          kvValue.className = 'kv-value';
          kvValue.textContent = '1500';
          bodyBox.appendChild(kvLabel);
          bodyBox.appendChild(kvValue);
          tip.appendChild(bodyBox);

          // Actions: Start Wave, Upgrade and Sell
          const actions = document.createElement('div');
          actions.className = 'tip-actions';

          // Start Wave / Ready for Next Wave button (triggers wave system)
          const startWave = document.createElement('div');
          startWave.className = 'tip-btn start-wave';
          startWave.textContent = 'Ready for Wave 1';
          startWave.style.background = 'linear-gradient(to bottom, #4a90e2, #2e5f9e)';
          startWave.style.marginBottom = '6px';
          
          // Store reference for dynamic updates
          el._waveButton = startWave;
          el._waveButtonClicked = false; // Track if button was clicked this cycle
          
          // Helper to update wave button state (can click once per cycle, but not on day 1)
          const updateWaveButtonState = () => {
            // Check if it's the first cycle (learning day)
            const dayNumber = window.DayNightSystem?.getDayNumber?.() || 1;
            const isLearningDay = dayNumber === 1;
            
            // Can only click if: not learning day AND not already clicked this cycle
            const canClick = !isLearningDay && !el._waveButtonClicked;
            
            if (canClick) {
              startWave.classList.remove('disabled');
              startWave.style.opacity = '1';
            } else {
              startWave.classList.add('disabled');
              startWave.style.opacity = '0.5';
            }
            
            console.log(`[Tooltip] Wave button state: day=${dayNumber}, isLearningDay=${isLearningDay}, canClick=${canClick}, clicked=${el._waveButtonClicked}`);
          };
          
          // Initial state
          updateWaveButtonState();
          
          // Store updater on element for external updates
          el._updateWaveButtonState = updateWaveButtonState;
          
          // Click handler for Start Wave / Ready for Next Wave
          startWave.addEventListener('click', (ev) => {
            ev.stopPropagation();
            
            // Check if button is disabled
            if (startWave.classList.contains('disabled')) {
              console.log('[Tooltip] Wave button is disabled, ignoring click');
              return;
            }
            
            // Dispatch custom event for app.js to handle
            try {
              const waveEvent = new CustomEvent('ready-for-wave', {
                detail: { element: el, kind: kind },
                bubbles: true
              });
              el.dispatchEvent(waveEvent);
              
              // Mark as clicked for this cycle
              el._waveButtonClicked = true;
              updateWaveButtonState();
            } catch (err) {
              console.error('[Tooltip] Error dispatching ready-for-wave event:', err);
            }
          });
          
          actions.appendChild(startWave);

          const upgrade = document.createElement('div');
          upgrade.className = 'tip-btn upgrade';
          upgrade.style.flexDirection = 'column';
          upgrade.style.alignItems = 'flex-start';
          upgrade.style.gap = '2px';
          const upText = document.createElement('span');
          upText.textContent = 'Upgrade';
          upText.style.fontWeight = '700';
          const cost = document.createElement('span');
          cost.className = 'tip-cost';
          cost.style.fontWeight = 'normal';
          cost.style.fontSize = '11px';
          cost.style.opacity = '0.8';
          cost.textContent = '10,000 gold';
          upgrade.appendChild(upText);
          upgrade.appendChild(cost);
          actions.appendChild(upgrade);

          // Sell button removed for gold stash (cannot be sold)
          // const sell = document.createElement('div');
          // sell.className = 'tip-btn sell disabled';
          // sell.textContent = 'Sell';
          // actions.appendChild(sell);

          tip.appendChild(actions);

          // Helpers to refresh upgrade cost color and button state based on current gold value in HUD
          refreshCost = () => {
            try {
              // Check if at max tier (stash can always upgrade to its max)
              const isStash = kind === 'stash';
              const currentTier = window.__getBuildingTier ? window.__getBuildingTier(el) : 1;
              // console.log(`[Tooltip] refreshCost for ${kind}: tier=${currentTier}, __getBuildingTier exists=${!!window.__getBuildingTier}`);
              const maxTierForBuilding = 9; // Stash max tier
              const isAtMaxTier = currentTier >= maxTierForBuilding;
              
              if (isAtMaxTier) {
                // At max tier - permanently disable and fade
                upgrade.classList.add('disabled');
                upgrade.style.opacity = '0.4';
                cost.textContent = 'MAX TIER';
                return;
              }
              
              // Get actual upgrade costs based on tier from GOLD_STASH_TIERS
              const stashUpgradeCosts = [
                0,       // T1 (no upgrade from T0)
                10000,   // T1->T2
                20000,   // T2->T3
                32000,   // T3->T4
                40000,   // T4->T5
                64000,   // T5->T6
                200000,  // T6->T7
                800000,  // T7->T8
                2000000  // T8->T9
              ];
              const need = stashUpgradeCosts[currentTier] || 10000;
              
              // Check affordability
              const goldEl = document.getElementById('val-gold');
              const txt = (goldEl && goldEl.textContent) ? goldEl.textContent.replace(/[^0-9]/g, '') : '0';
              const gold = parseInt(txt || '0', 10) || 0;
              
              // Update cost display
              cost.textContent = `${need.toLocaleString()} gold`;
              
              if (gold < need) {
                cost.classList.add('insufficient');
                upgrade.classList.add('disabled');
                upgrade.style.opacity = '1';
              } else {
                cost.classList.remove('insufficient');
                upgrade.classList.remove('disabled');
                upgrade.style.opacity = '1';
              }
              // console.log(`[Tooltip] Stash T${currentTier} needs ${need} gold, have ${gold}, canAfford=${gold >= need}`);
            } catch (e) {
              console.error('[Tooltip] refreshCost error:', e);
            }
          };
          refreshCost();
        }

        // Import BUILD_COSTS for sell refunds (doubled base costs except wall)
        const BUILD_COSTS = {
          wall: { wood: 2 },
          goldmine: { wood: 10, stone: 10 },
          mage: { wood: 30, stone: 30 },
          arrow: { wood: 20, stone: 20 },
          cannon: { wood: 30, stone: 30 },
          melee: { wood: 20, stone: 20 },
          bomb: { wood: 20, stone: 20 },
          harvester: { wood: 20, stone: 20 },
          door: { wood: 10, stone: 10 },
          slowtrap: { wood: 10, stone: 10 },
          crafting: { wood: 20, stone: 10 },
        };

        // Helper to create sell button with proper refunds
        const createSellButton = (kind) => {
          const sell = document.createElement('div');
          sell.className = 'tip-btn sell';
          const sLabel = document.createElement('span'); sLabel.textContent = 'Sell';
          
          // Calculate refund (50% of build cost)
          const costs = BUILD_COSTS[kind] || {};
          const refundWood = Math.floor((costs.wood || 0) / 2);
          const refundStone = Math.floor((costs.stone || 0) / 2);
          
          const refundParts = [];
          if (refundWood > 0) refundParts.push(`${refundWood} wood`);
          if (refundStone > 0) refundParts.push(`${refundStone} stone`);
          const refundText = refundParts.length > 0 ? refundParts.join(', ') : '0 resources';
          
          const sExtra = document.createElement('span'); sExtra.textContent = refundText;
          sell.appendChild(sLabel); sell.appendChild(sExtra);
          
          // Working sell: refund resources and remove the building
          sell.addEventListener('click', (ev) => {
            ev.stopPropagation();
            
            // Refund resources
            try {
              const woodEl = document.getElementById('val-wood');
              const stoneEl = document.getElementById('val-stone');
              const parseNum = (t) => parseInt((t || '').toString().replace(/[^0-9]/g, ''), 10) || 0;
              const setNum = (el, n) => { if (el) el.textContent = n.toLocaleString('en-US'); };
              
              if (refundWood > 0) {
                const wood = Math.min(250000, parseNum(woodEl && woodEl.textContent) + refundWood);
                setNum(woodEl, wood);
              }
              if (refundStone > 0) {
                const stone = Math.min(250000, parseNum(stoneEl && stoneEl.textContent) + refundStone);
                setNum(stoneEl, stone);
              }
            } catch {}
            
            // Trigger custom event for app.js to handle proper cleanup
            try {
              const sellEvent = new CustomEvent('building-sell', { 
                detail: { element: el, kind: kind },
                bubbles: true 
              });
              el.dispatchEvent(sellEvent);
            } catch {}
            
            // Clean up gold generation interval
            try { if (el._goldGenInterval) { clearInterval(el._goldGenInterval); el._goldGenInterval = null; } } catch {}
            
            // Close tooltip reference
            try { if (currentOpenEl === el) currentOpenEl = null; } catch {}
          });
          
          return sell;
        };

        // Gold Mine tooltip
        if (kind === 'goldmine') {
          // Mini HP bar (top-right)
          const hp = document.createElement('div');
          hp.className = 'tip-hp';
          const hpBg = document.createElement('div');
          hpBg.className = 'hp-bg';
          const hpFill = document.createElement('div');
          hpFill.className = 'hp-fill';
          hpFill.style.width = '100%';
          const hpLabel = document.createElement('div');
          hpLabel.className = 'hp-label';
          hpLabel.textContent = 'HP';
          hpBg.appendChild(hpFill);
          hpBg.appendChild(hpLabel);
          hp.appendChild(hpBg);
          tip.appendChild(hp);

          // Body box: Health and optional secondary stat
          const bodyBox = document.createElement('div');
          bodyBox.className = 'tip-body-box';
          const line1 = document.createElement('div');
          const l1a = document.createElement('span'); l1a.className = 'kv-label'; l1a.textContent = 'Health:';
          const l1b = document.createElement('span'); l1b.className = 'kv-value'; l1b.textContent = '150';
          line1.appendChild(l1a); line1.appendChild(l1b);
          bodyBox.appendChild(line1);
          
          // Add secondary stat for gold mine
          if (kind === 'goldmine') {
            const line2 = document.createElement('div');
            const l2a = document.createElement('span'); l2a.className = 'kv-label'; l2a.textContent = 'Gold/Sec:';
            const l2b = document.createElement('span'); l2b.className = 'kv-value'; l2b.textContent = '6';
            line2.appendChild(l2a); line2.appendChild(l2b);
            bodyBox.appendChild(line2);
          }
          tip.appendChild(bodyBox);

          // Actions
          const actions = document.createElement('div');
          actions.className = 'tip-actions';

          const upgrade = document.createElement('div');
          upgrade.className = 'tip-btn upgrade';
          const upText = document.createElement('span');
          upText.textContent = 'Upgrade';
          const cost = document.createElement('span');
          cost.className = 'tip-cost';
          // Format: (15 wood, 15 stone, 200 gold)
          const cWrap = document.createElement('span');
          cWrap.textContent = '(';
          const cWood = document.createElement('span'); cWood.className = 'res-wood'; cWood.textContent = '15 wood';
          const cSep1 = document.createElement('span'); cSep1.textContent = ', ';
          const cStone = document.createElement('span'); cStone.className = 'res-stone'; cStone.textContent = '15 stone';
          const cSep2 = document.createElement('span'); cSep2.textContent = ', ';
          const cGold = document.createElement('span'); cGold.className = 'res-gold'; cGold.textContent = '200 gold';
          const cWrap2 = document.createElement('span'); cWrap2.textContent = ')';
          cost.appendChild(cWrap);
          cost.appendChild(cWood);
          cost.appendChild(cSep1);
          cost.appendChild(cStone);
          cost.appendChild(cSep2);
          cost.appendChild(cGold);
          cost.appendChild(cWrap2);
          upgrade.appendChild(upText);
          upgrade.appendChild(cost);
          actions.appendChild(upgrade);

          // Refresh affordability coloring for wood, stone, gold and button state
          const refreshMineCost = () => {
            try {
              // Check tier limits
              const currentTier = window.__getBuildingTier ? window.__getBuildingTier(el) : 1;
              const stashTier = window.__getStashTier ? window.__getStashTier() : 1;
              console.log(`[Tooltip] refreshMineCost for ${kind}: tier=${currentTier}, stashTier=${stashTier}`);
              const maxTierForBuilding = Math.min(stashTier, 9); // Can't exceed stash tier or absolute max
              const isAtMaxTier = currentTier >= maxTierForBuilding;
              
              if (isAtMaxTier) {
                // At max allowed tier - permanently disable and fade
                upgrade.classList.add('disabled');
                upgrade.style.opacity = '0.4';
                if (currentTier >= stashTier && currentTier < 9) {
                  cWood.textContent = 'Upgrade Stash First';
                  cSep1.style.display = 'none';
                  cStone.style.display = 'none';
                  cSep2.style.display = 'none';
                  cGold.style.display = 'none';
                } else {
                  cWood.textContent = 'MAX TIER';
                  cSep1.style.display = 'none';
                  cStone.style.display = 'none';
                  cSep2.style.display = 'none';
                  cGold.style.display = 'none';
                }
                return;
              }
              
              // Reset display
              cSep1.style.display = '';
              cStone.style.display = '';
              cSep2.style.display = '';
              cGold.style.display = '';
              upgrade.style.opacity = '1';
              
              const woodEl = document.getElementById('val-wood');
              const stoneEl = document.getElementById('val-stone');
              const goldEl = document.getElementById('val-gold');
              const parseNum = (t) => parseInt((t || '').toString().replace(/[^0-9]/g, ''), 10) || 0;
              const wood = parseNum(woodEl && woodEl.textContent);
              const stone = parseNum(stoneEl && stoneEl.textContent);
              const gold = parseNum(goldEl && goldEl.textContent);
              
              const hasWood = wood >= 15;
              const hasStone = stone >= 15;
              const hasGold = gold >= 200;
              const canAfford = hasWood && hasStone && hasGold;
              
              // Reset text
              cWood.textContent = '15 wood';
              cStone.textContent = '15 stone';
              cGold.textContent = '200 gold';
              
              if (!hasWood) cWood.classList.add('insufficient'); else cWood.classList.remove('insufficient');
              if (!hasStone) cStone.classList.add('insufficient'); else cStone.classList.remove('insufficient');
              if (!hasGold) cGold.classList.add('insufficient'); else cGold.classList.remove('insufficient');
              
              // Enable/disable upgrade button based on affordability
              if (canAfford) upgrade.classList.remove('disabled');
              else upgrade.classList.add('disabled');
            } catch {}
          };
          // Run on create and whenever we open
          refreshMineCost();
          // Attach to element for openTip refresh
          upgrade._refreshMineCost = refreshMineCost;

          const sell = createSellButton(kind);
          actions.appendChild(sell);

          tip.appendChild(actions);

          // Gold generation: +6 gold/sec per gold mine (only for goldmine)
          if (kind === 'goldmine' && !el._goldGenInterval) {
            el._goldGenInterval = setInterval(() => {
              try {
                if (!document.body.contains(el)) { clearInterval(el._goldGenInterval); el._goldGenInterval = null; return; }
                const goldEl = document.getElementById('val-gold');
                const txt = (goldEl && goldEl.textContent) ? goldEl.textContent.replace(/[^0-9]/g, '') : '0';
                const gold = Math.min(250000, (parseInt(txt || '0', 10) || 0) + 6); // Cap at 250,000
                if (goldEl) goldEl.textContent = gold.toLocaleString('en-US');
              } catch {}
            }, 1000);
          }
        }

        // Arrow Tower tooltip
        if (kind === 'arrow') {
          const hp = document.createElement('div');
          hp.className = 'tip-hp';
          const hpBg = document.createElement('div');
          hpBg.className = 'hp-bg';
          const hpFill = document.createElement('div');
          hpFill.className = 'hp-fill';
          hpFill.style.width = '100%';
          const hpLabel = document.createElement('div');
          hpLabel.className = 'hp-label';
          hpLabel.textContent = 'HP';
          hpBg.appendChild(hpFill);
          hpBg.appendChild(hpLabel);
          hp.appendChild(hpBg);
          tip.appendChild(hp);

          const bodyBox = document.createElement('div');
          bodyBox.className = 'tip-body-box';
          const line1 = document.createElement('div');
          const l1a = document.createElement('span'); l1a.className = 'kv-label'; l1a.textContent = 'Health:';
          const l1b = document.createElement('span'); l1b.className = 'kv-value'; l1b.textContent = '150';
          line1.appendChild(l1a); line1.appendChild(l1b);
          const line2 = document.createElement('div');
          const l2a = document.createElement('span'); l2a.className = 'kv-label'; l2a.textContent = 'Damage:';
          const l2b = document.createElement('span'); l2b.className = 'kv-value'; l2b.textContent = '20';
          line2.appendChild(l2a); line2.appendChild(l2b);
          const line3 = document.createElement('div');
          const l3a = document.createElement('span'); l3a.className = 'kv-label'; l3a.textContent = 'Fire Rate:';
          const l3b = document.createElement('span'); l3b.className = 'kv-value'; l3b.textContent = '2.0/s';
          line3.appendChild(l3a); line3.appendChild(l3b);
          const line4 = document.createElement('div');
          const l4a = document.createElement('span'); l4a.className = 'kv-label'; l4a.textContent = 'Range:';
          const l4b = document.createElement('span'); l4b.className = 'kv-value'; l4b.textContent = '300px';
          line4.appendChild(l4a); line4.appendChild(l4b);
          bodyBox.appendChild(line1);
          bodyBox.appendChild(line2);
          bodyBox.appendChild(line3);
          bodyBox.appendChild(line4);
          tip.appendChild(bodyBox);

          const actions = document.createElement('div');
          actions.className = 'tip-actions';
          const upgrade = document.createElement('div');
          upgrade.className = 'tip-btn upgrade';
          upgrade.style.flexDirection = 'column';
          upgrade.style.alignItems = 'flex-start';
          upgrade.style.gap = '2px';
          const upText = document.createElement('span');
          upText.textContent = 'Upgrade';
          upText.style.fontWeight = '700';
          const cost = document.createElement('span');
          cost.className = 'tip-cost';
          cost.style.fontWeight = 'normal';
          cost.style.fontSize = '11px';
          cost.style.opacity = '0.8';
          cost.textContent = '200 gold, 50 wood, 40 stone';
          upgrade.appendChild(upText);
          upgrade.appendChild(cost);
          actions.appendChild(upgrade);
          const sell = createSellButton(kind);
          actions.appendChild(sell);
          tip.appendChild(actions);
        }

        // Cannon Tower tooltip
        if (kind === 'cannon') {
          const hp = document.createElement('div');
          hp.className = 'tip-hp';
          const hpBg = document.createElement('div');
          hpBg.className = 'hp-bg';
          const hpFill = document.createElement('div');
          hpFill.className = 'hp-fill';
          hpFill.style.width = '100%';
          const hpLabel = document.createElement('div');
          hpLabel.className = 'hp-label';
          hpLabel.textContent = 'HP';
          hpBg.appendChild(hpFill);
          hpBg.appendChild(hpLabel);
          hp.appendChild(hpBg);
          tip.appendChild(hp);

          const bodyBox = document.createElement('div');
          bodyBox.className = 'tip-body-box';
          const line1 = document.createElement('div');
          const l1a = document.createElement('span'); l1a.className = 'kv-label'; l1a.textContent = 'Health:';
          const l1b = document.createElement('span'); l1b.className = 'kv-value'; l1b.textContent = '150';
          line1.appendChild(l1a); line1.appendChild(l1b);
          const line2 = document.createElement('div');
          const l2a = document.createElement('span'); l2a.className = 'kv-label'; l2a.textContent = 'Damage:';
          const l2b = document.createElement('span'); l2b.className = 'kv-value'; l2b.textContent = '20';
          line2.appendChild(l2a); line2.appendChild(l2b);
          const line3 = document.createElement('div');
          const l3a = document.createElement('span'); l3a.className = 'kv-label'; l3a.textContent = 'Fire Rate:';
          const l3b = document.createElement('span'); l3b.className = 'kv-value'; l3b.textContent = '0.5/s';
          line3.appendChild(l3a); line3.appendChild(l3b);
          const line4 = document.createElement('div');
          const l4a = document.createElement('span'); l4a.className = 'kv-label'; l4a.textContent = 'Pierce:';
          const l4b = document.createElement('span'); l4b.className = 'kv-value'; l4b.textContent = '2 enemies';
          line4.appendChild(l4a); line4.appendChild(l4b);
          const line5 = document.createElement('div');
          const l5a = document.createElement('span'); l5a.className = 'kv-label'; l5a.textContent = 'Range:';
          const l5b = document.createElement('span'); l5b.className = 'kv-value'; l5b.textContent = '300px';
          line5.appendChild(l5a); line5.appendChild(l5b);
          bodyBox.appendChild(line1);
          bodyBox.appendChild(line2);
          bodyBox.appendChild(line3);
          bodyBox.appendChild(line4);
          bodyBox.appendChild(line5);
          tip.appendChild(bodyBox);

          const actions = document.createElement('div');
          actions.className = 'tip-actions';
          const upgrade = document.createElement('div');
          upgrade.className = 'tip-btn upgrade';
          upgrade.style.flexDirection = 'column';
          upgrade.style.alignItems = 'flex-start';
          upgrade.style.gap = '2px';
          const upText = document.createElement('span');
          upText.textContent = 'Upgrade';
          upText.style.fontWeight = '700';
          const cost = document.createElement('span');
          cost.className = 'tip-cost';
          cost.style.fontWeight = 'normal';
          cost.style.fontSize = '11px';
          cost.style.opacity = '0.8';
          cost.textContent = '200 gold, 50 wood, 50 stone';
          upgrade.appendChild(upText);
          upgrade.appendChild(cost);
          actions.appendChild(upgrade);
          const sell = createSellButton(kind);
          actions.appendChild(sell);
          tip.appendChild(actions);
        }

        // Melee Tower tooltip
        if (kind === 'melee') {
          const hp = document.createElement('div');
          hp.className = 'tip-hp';
          const hpBg = document.createElement('div');
          hpBg.className = 'hp-bg';
          const hpFill = document.createElement('div');
          hpFill.className = 'hp-fill';
          hpFill.style.width = '100%';
          const hpLabel = document.createElement('div');
          hpLabel.className = 'hp-label';
          hpLabel.textContent = 'HP';
          hpBg.appendChild(hpFill);
          hpBg.appendChild(hpLabel);
          hp.appendChild(hpBg);
          tip.appendChild(hp);

          const bodyBox = document.createElement('div');
          bodyBox.className = 'tip-body-box';
          const line1 = document.createElement('div');
          const l1a = document.createElement('span'); l1a.className = 'kv-label'; l1a.textContent = 'Health:';
          const l1b = document.createElement('span'); l1b.className = 'kv-value'; l1b.textContent = '200';
          line1.appendChild(l1a); line1.appendChild(l1b);
          const line2 = document.createElement('div');
          const l2a = document.createElement('span'); l2a.className = 'kv-label'; l2a.textContent = 'Damage:';
          const l2b = document.createElement('span'); l2b.className = 'kv-value'; l2b.textContent = '80';
          line2.appendChild(l2a); line2.appendChild(l2b);
          const line3 = document.createElement('div');
          const l3a = document.createElement('span'); l3a.className = 'kv-label'; l3a.textContent = 'Attack Rate:';
          const l3b = document.createElement('span'); l3b.className = 'kv-value'; l3b.textContent = '1.5/s';
          line3.appendChild(l3a); line3.appendChild(l3b);
          const line4 = document.createElement('div');
          const l4a = document.createElement('span'); l4a.className = 'kv-label'; l4a.textContent = 'Range:';
          const l4b = document.createElement('span'); l4b.className = 'kv-value'; l4b.textContent = '1 tile';
          line4.appendChild(l4a); line4.appendChild(l4b);
          const line5 = document.createElement('div');
          const l5a = document.createElement('span'); l5a.className = 'kv-label'; l5a.textContent = 'Type:';
          const l5b = document.createElement('span'); l5b.className = 'kv-value'; l5b.textContent = 'Melee';
          line5.appendChild(l5a); line5.appendChild(l5b);
          bodyBox.appendChild(line1);
          bodyBox.appendChild(line2);
          bodyBox.appendChild(line3);
          bodyBox.appendChild(line4);
          bodyBox.appendChild(line5);
          tip.appendChild(bodyBox);

          const actions = document.createElement('div');
          actions.className = 'tip-actions';
          const upgrade = document.createElement('div');
          upgrade.className = 'tip-btn upgrade';
          upgrade.style.flexDirection = 'column';
          upgrade.style.alignItems = 'flex-start';
          upgrade.style.gap = '2px';
          const upText = document.createElement('span');
          upText.textContent = 'Upgrade';
          upText.style.fontWeight = '700';
          const cost = document.createElement('span');
          cost.className = 'tip-cost';
          cost.style.fontWeight = 'normal';
          cost.style.fontSize = '11px';
          cost.style.opacity = '0.8';
          cost.textContent = '200 gold, 50 wood, 50 stone';
          upgrade.appendChild(upText);
          upgrade.appendChild(cost);
          actions.appendChild(upgrade);
          const sell = createSellButton(kind);
          actions.appendChild(sell);
          tip.appendChild(actions);
        }

        // Bomb Tower tooltip
        if (kind === 'bomb') {
          const hp = document.createElement('div');
          hp.className = 'tip-hp';
          const hpBg = document.createElement('div');
          hpBg.className = 'hp-bg';
          const hpFill = document.createElement('div');
          hpFill.className = 'hp-fill';
          hpFill.style.width = '100%';
          const hpLabel = document.createElement('div');
          hpLabel.className = 'hp-label';
          hpLabel.textContent = 'HP';
          hpBg.appendChild(hpFill);
          hpBg.appendChild(hpLabel);
          hp.appendChild(hpBg);
          tip.appendChild(hp);

          const bodyBox = document.createElement('div');
          bodyBox.className = 'tip-body-box';
          const line1 = document.createElement('div');
          const l1a = document.createElement('span'); l1a.className = 'kv-label'; l1a.textContent = 'Health:';
          const l1b = document.createElement('span'); l1b.className = 'kv-value'; l1b.textContent = '150';
          line1.appendChild(l1a); line1.appendChild(l1b);
          const line2 = document.createElement('div');
          const l2a = document.createElement('span'); l2a.className = 'kv-label'; l2a.textContent = 'Direct Dmg:';
          const l2b = document.createElement('span'); l2b.className = 'kv-value'; l2b.textContent = '30';
          line2.appendChild(l2a); line2.appendChild(l2b);
          const line3 = document.createElement('div');
          const l3a = document.createElement('span'); l3a.className = 'kv-label'; l3a.textContent = 'AOE Dmg:';
          const l3b = document.createElement('span'); l3b.className = 'kv-value'; l3b.textContent = '15';
          line3.appendChild(l3a); line3.appendChild(l3b);
          const line4 = document.createElement('div');
          const l4a = document.createElement('span'); l4a.className = 'kv-label'; l4a.textContent = 'Fire Rate:';
          const l4b = document.createElement('span'); l4b.className = 'kv-value'; l4b.textContent = '1.0/s';
          line4.appendChild(l4a); line4.appendChild(l4b);
          const line5 = document.createElement('div');
          const l5a = document.createElement('span'); l5a.className = 'kv-label'; l5a.textContent = 'AOE Radius:';
          const l5b = document.createElement('span'); l5b.className = 'kv-value'; l5b.textContent = '80px';
          line5.appendChild(l5a); line5.appendChild(l5b);
          const line6 = document.createElement('div');
          const l6a = document.createElement('span'); l6a.className = 'kv-label'; l6a.textContent = 'Range:';
          const l6b = document.createElement('span'); l6b.className = 'kv-value'; l6b.textContent = '1000px';
          line6.appendChild(l6a); line6.appendChild(l6b);
          bodyBox.appendChild(line1);
          bodyBox.appendChild(line2);
          bodyBox.appendChild(line3);
          bodyBox.appendChild(line4);
          bodyBox.appendChild(line5);
          bodyBox.appendChild(line6);
          tip.appendChild(bodyBox);

          const actions = document.createElement('div');
          actions.className = 'tip-actions';
          const upgrade = document.createElement('div');
          upgrade.className = 'tip-btn upgrade';
          upgrade.style.flexDirection = 'column';
          upgrade.style.alignItems = 'flex-start';
          upgrade.style.gap = '2px';
          const upText = document.createElement('span');
          upText.textContent = 'Upgrade';
          upText.style.fontWeight = '700';
          const cost = document.createElement('span');
          cost.className = 'tip-cost';
          cost.style.fontWeight = 'normal';
          cost.style.fontSize = '11px';
          cost.style.opacity = '0.8';
          cost.textContent = '200 gold, 50 wood, 50 stone';
          upgrade.appendChild(upText);
          upgrade.appendChild(cost);
          actions.appendChild(upgrade);
          const sell = createSellButton(kind);
          actions.appendChild(sell);
          tip.appendChild(actions);
        }

        // Mage Tower tooltip
        if (kind === 'mage') {
          const hp = document.createElement('div');
          hp.className = 'tip-hp';
          const hpBg = document.createElement('div');
          hpBg.className = 'hp-bg';
          const hpFill = document.createElement('div');
          hpFill.className = 'hp-fill';
          hpFill.style.width = '100%';
          const hpLabel = document.createElement('div');
          hpLabel.className = 'hp-label';
          hpLabel.textContent = 'HP';
          hpBg.appendChild(hpFill);
          hpBg.appendChild(hpLabel);
          hp.appendChild(hpBg);
          tip.appendChild(hp);

          const bodyBox = document.createElement('div');
          bodyBox.className = 'tip-body-box';
          const line1 = document.createElement('div');
          const l1a = document.createElement('span'); l1a.className = 'kv-label'; l1a.textContent = 'Health:';
          const l1b = document.createElement('span'); l1b.className = 'kv-value'; l1b.textContent = '150';
          line1.appendChild(l1a); line1.appendChild(l1b);
          const line2 = document.createElement('div');
          const l2a = document.createElement('span'); l2a.className = 'kv-label'; l2a.textContent = 'Damage:';
          const l2b = document.createElement('span'); l2b.className = 'kv-value'; l2b.textContent = '3×10 (30)';
          line2.appendChild(l2a); line2.appendChild(l2b);
          const line3 = document.createElement('div');
          const l3a = document.createElement('span'); l3a.className = 'kv-label'; l3a.textContent = 'Fire Rate:';
          const l3b = document.createElement('span'); l3b.className = 'kv-value'; l3b.textContent = '1.0/s';
          line3.appendChild(l3a); line3.appendChild(l3b);
          const line4 = document.createElement('div');
          const l4a = document.createElement('span'); l4a.className = 'kv-label'; l4a.textContent = 'Pattern:';
          const l4b = document.createElement('span'); l4b.className = 'kv-value'; l4b.textContent = 'Spread';
          line4.appendChild(l4a); line4.appendChild(l4b);
          const line5 = document.createElement('div');
          const l5a = document.createElement('span'); l5a.className = 'kv-label'; l5a.textContent = 'Range:';
          const l5b = document.createElement('span'); l5b.className = 'kv-value'; l5b.textContent = '400px';
          line5.appendChild(l5a); line5.appendChild(l5b);
          bodyBox.appendChild(line1);
          bodyBox.appendChild(line2);
          bodyBox.appendChild(line3);
          bodyBox.appendChild(line4);
          bodyBox.appendChild(line5);
          tip.appendChild(bodyBox);

          const actions = document.createElement('div');
          actions.className = 'tip-actions';
          const upgrade = document.createElement('div');
          upgrade.className = 'tip-btn upgrade';
          upgrade.style.flexDirection = 'column';
          upgrade.style.alignItems = 'flex-start';
          upgrade.style.gap = '2px';
          const upText = document.createElement('span');
          upText.textContent = 'Upgrade';
          upText.style.fontWeight = '700';
          const cost = document.createElement('span');
          cost.className = 'tip-cost';
          cost.style.fontWeight = 'normal';
          cost.style.fontSize = '11px';
          cost.style.opacity = '0.8';
          cost.textContent = '200 gold, 50 wood, 50 stone';
          upgrade.appendChild(upText);
          upgrade.appendChild(cost);
          actions.appendChild(upgrade);
          const sell = createSellButton(kind);
          actions.appendChild(sell);
          tip.appendChild(actions);
        }

        // Harvester tooltip
        if (kind === 'harvester') {
          const hp = document.createElement('div');
          hp.className = 'tip-hp';
          const hpBg = document.createElement('div');
          hpBg.className = 'hp-bg';
          const hpFill = document.createElement('div');
          hpFill.className = 'hp-fill';
          hpFill.style.width = '100%';
          const hpLabel = document.createElement('div');
          hpLabel.className = 'hp-label';
          hpLabel.textContent = 'HP';
          hpBg.appendChild(hpFill);
          hpBg.appendChild(hpLabel);
          hp.appendChild(hpBg);
          tip.appendChild(hp);

          const bodyBox = document.createElement('div');
          bodyBox.className = 'tip-body-box';
          const line1 = document.createElement('div');
          const l1a = document.createElement('span'); l1a.className = 'kv-label'; l1a.textContent = 'Health:';
          const l1b = document.createElement('span'); l1b.className = 'kv-value'; l1b.textContent = '150';
          line1.appendChild(l1a); line1.appendChild(l1b);
          bodyBox.appendChild(line1);
          tip.appendChild(bodyBox);

          const actions = document.createElement('div');
          actions.className = 'tip-actions';
          const upgrade = document.createElement('div');
          upgrade.className = 'tip-btn upgrade';
          upgrade.style.flexDirection = 'column';
          upgrade.style.alignItems = 'flex-start';
          upgrade.style.gap = '2px';
          const upText = document.createElement('span');
          upText.textContent = 'Upgrade';
          upText.style.fontWeight = '700';
          const cost = document.createElement('span');
          cost.className = 'tip-cost';
          cost.style.fontWeight = 'normal';
          cost.style.fontSize = '11px';
          cost.style.opacity = '0.8';
          cost.textContent = '200 gold, 50 wood, 50 stone';
          upgrade.appendChild(upText);
          upgrade.appendChild(cost);
          actions.appendChild(upgrade);
          const sell = createSellButton(kind);
          actions.appendChild(sell);
          tip.appendChild(actions);
        }

        // Wall tooltip
        if (kind === 'wall') {
          const hp = document.createElement('div');
          hp.className = 'tip-hp';
          const hpBg = document.createElement('div');
          hpBg.className = 'hp-bg';
          const hpFill = document.createElement('div');
          hpFill.className = 'hp-fill';
          hpFill.style.width = '100%';
          const hpLabel = document.createElement('div');
          hpLabel.className = 'hp-label';
          hpLabel.textContent = 'HP';
          hpBg.appendChild(hpFill);
          hpBg.appendChild(hpLabel);
          hp.appendChild(hpBg);
          tip.appendChild(hp);

          const bodyBox = document.createElement('div');
          bodyBox.className = 'tip-body-box';
          const line1 = document.createElement('div');
          const l1a = document.createElement('span'); l1a.className = 'kv-label'; l1a.textContent = 'Health:';
          const l1b = document.createElement('span'); l1b.className = 'kv-value'; l1b.textContent = '50';
          line1.appendChild(l1a); line1.appendChild(l1b);
          bodyBox.appendChild(line1);
          tip.appendChild(bodyBox);

          const actions = document.createElement('div');
          actions.className = 'tip-actions';
          const upgrade = document.createElement('div');
          upgrade.className = 'tip-btn upgrade';
          upgrade.textContent = 'Upgrade';
          actions.appendChild(upgrade);
          const sell = createSellButton(kind);
          actions.appendChild(sell);
          tip.appendChild(actions);
        }

        // Door tooltip
        if (kind === 'door') {
          const hp = document.createElement('div');
          hp.className = 'tip-hp';
          const hpBg = document.createElement('div');
          hpBg.className = 'hp-bg';
          const hpFill = document.createElement('div');
          hpFill.className = 'hp-fill';
          hpFill.style.width = '100%';
          const hpLabel = document.createElement('div');
          hpLabel.className = 'hp-label';
          hpLabel.textContent = 'HP';
          hpBg.appendChild(hpFill);
          hpBg.appendChild(hpLabel);
          hp.appendChild(hpBg);
          tip.appendChild(hp);

          const bodyBox = document.createElement('div');
          bodyBox.className = 'tip-body-box';
          const line1 = document.createElement('div');
          const l1a = document.createElement('span'); l1a.className = 'kv-label'; l1a.textContent = 'Health:';
          const l1b = document.createElement('span'); l1b.className = 'kv-value'; l1b.textContent = '100';
          line1.appendChild(l1a); line1.appendChild(l1b);
          bodyBox.appendChild(line1);
          tip.appendChild(bodyBox);

          const actions = document.createElement('div');
          actions.className = 'tip-actions';
          const upgrade = document.createElement('div');
          upgrade.className = 'tip-btn upgrade';
          upgrade.textContent = 'Upgrade';
          actions.appendChild(upgrade);
          const sell = createSellButton(kind);
          actions.appendChild(sell);
          tip.appendChild(actions);
        }

        // Slow Trap tooltip
        if (kind === 'slowtrap') {
          const hp = document.createElement('div');
          hp.className = 'tip-hp';
          const hpBg = document.createElement('div');
          hpBg.className = 'hp-bg';
          const hpFill = document.createElement('div');
          hpFill.className = 'hp-fill';
          hpFill.style.width = '100%';
          const hpLabel = document.createElement('div');
          hpLabel.className = 'hp-label';
          hpLabel.textContent = 'HP';
          hpBg.appendChild(hpFill);
          hpBg.appendChild(hpLabel);
          hp.appendChild(hpBg);
          tip.appendChild(hp);

          const bodyBox = document.createElement('div');
          bodyBox.className = 'tip-body-box';
          const line1 = document.createElement('div');
          const l1a = document.createElement('span'); l1a.className = 'kv-label'; l1a.textContent = 'Health:';
          const l1b = document.createElement('span'); l1b.className = 'kv-value'; l1b.textContent = '75';
          line1.appendChild(l1a); line1.appendChild(l1b);
          bodyBox.appendChild(line1);
          tip.appendChild(bodyBox);

          const actions = document.createElement('div');
          actions.className = 'tip-actions';
          const upgrade = document.createElement('div');
          upgrade.className = 'tip-btn upgrade';
          upgrade.textContent = 'Upgrade';
          actions.appendChild(upgrade);
          const sell = createSellButton(kind);
          actions.appendChild(sell);
          tip.appendChild(actions);
        }

        // Crafting Table tooltip
        if (kind === 'crafting') {
          const hp = document.createElement('div');
          hp.className = 'tip-hp';
          const hpBg = document.createElement('div');
          hpBg.className = 'hp-bg';
          const hpFill = document.createElement('div');
          hpFill.className = 'hp-fill';
          hpFill.style.width = '100%';
          const hpLabel = document.createElement('div');
          hpLabel.className = 'hp-label';
          hpLabel.textContent = 'HP';
          hpBg.appendChild(hpFill);
          hpBg.appendChild(hpLabel);
          hp.appendChild(hpBg);
          tip.appendChild(hp);

          const bodyBox = document.createElement('div');
          bodyBox.className = 'tip-body-box';
          const line1 = document.createElement('div');
          const l1a = document.createElement('span'); l1a.className = 'kv-label'; l1a.textContent = 'Health:';
          const l1b = document.createElement('span'); l1b.className = 'kv-value'; l1b.textContent = '100';
          line1.appendChild(l1a); line1.appendChild(l1b);
          bodyBox.appendChild(line1);
          tip.appendChild(bodyBox);

          const actions = document.createElement('div');
          actions.className = 'tip-actions';
          const upgrade = document.createElement('div');
          upgrade.className = 'tip-btn upgrade';
          upgrade.textContent = 'Upgrade';
          actions.appendChild(upgrade);
          const sell = createSellButton(kind);
          actions.appendChild(sell);
          tip.appendChild(actions);
        }

        // Helpers to open/close a single tooltip at a time
        const updateTipPosition = () => {
          if (!el.classList.contains('show-tip')) {
            if (el._updateFrame) {
              cancelAnimationFrame(el._updateFrame);
              el._updateFrame = null;
            }
            return;
          }
          try {
            const rect = el.getBoundingClientRect();
            const centerX = rect.left + rect.width / 2;
            const topY = rect.top;
            const tipRect = tip.getBoundingClientRect();
            const tipWidth = tipRect.width || 280;
            const tipHeight = tipRect.height || 200;
            
            tip.style.setProperty('left', `${centerX - tipWidth / 2}px`, 'important');
            tip.style.setProperty('top', `${topY - tipHeight - 20}px`, 'important');
            
            // Continue updating
            el._updateFrame = requestAnimationFrame(updateTipPosition);
          } catch {}
        };
        
        const closeTip = () => {
          el.classList.remove('show-tip');
          if (currentOpenEl === el) currentOpenEl = null;
          
          // Force hide with inline styles using setProperty
          tip.style.setProperty('opacity', '0', 'important');
          tip.style.setProperty('visibility', 'hidden', 'important');
          tip.style.setProperty('pointer-events', 'none', 'important');
          
          // Cancel animation frame
          if (el._updateFrame) {
            cancelAnimationFrame(el._updateFrame);
            el._updateFrame = null;
          }
          
          try { if (kind === 'stash') clearStashArea(); } catch {}
        };
        
        const openTip = () => {
          console.log('[Tooltip] openTip called for', el, 'justPlaced:', el._justPlaced);
          
          // CRITICAL: Double-check placement state
          if (el._justPlaced) {
            console.warn('[Tooltip] blocked openTip - element was just placed!');
            return;
          }
          
          if (currentOpenEl && currentOpenEl !== el) {
            try { 
              currentOpenEl.classList.remove('show-tip');
              const prevTip = currentOpenEl._placedTooltip;
              if (prevTip) {
                prevTip.style.setProperty('opacity', '0', 'important');
                prevTip.style.setProperty('visibility', 'hidden', 'important');
                prevTip.style.setProperty('pointer-events', 'none', 'important');
              }
              if (currentOpenEl._updateFrame) {
                cancelAnimationFrame(currentOpenEl._updateFrame);
                currentOpenEl._updateFrame = null;
              }
            } catch {}
          }
          
          el.classList.add('show-tip');
          currentOpenEl = el;
          
          // FIRST: Force visibility and positioning properties
          tip.style.setProperty('opacity', '1', 'important');
          tip.style.setProperty('visibility', 'visible', 'important');
          tip.style.setProperty('pointer-events', 'auto', 'important');
          tip.style.setProperty('position', 'fixed', 'important');
          
          // Position tooltip in screen space above the building
          try {
            const rect = el.getBoundingClientRect();
            const centerX = rect.left + rect.width / 2;
            const topY = rect.top;
            
            // Get tooltip dimensions AFTER making it visible
            const tipRect = tip.getBoundingClientRect();
            const tipWidth = tipRect.width || 280; // fallback
            const tipHeight = tipRect.height || 200; // fallback
            
            // Position tooltip centered horizontally, above building
            tip.style.setProperty('left', `${centerX - tipWidth / 2}px`, 'important');
            tip.style.setProperty('top', `${topY - tipHeight - 20}px`, 'important');
            tip.style.setProperty('right', 'auto', 'important');
            tip.style.setProperty('bottom', 'auto', 'important');
            tip.style.setProperty('transform', 'none', 'important');
            tip.style.setProperty('max-width', '380px', 'important');
            
          } catch (err) {
            console.error('[Tooltip] Positioning error:', err);
          }
          
          // Apply proper styling with !important to override any CSS
          tip.style.setProperty('background', 'rgba(0, 0, 0, 0.75)', 'important');
          tip.style.setProperty('border', '1px solid rgba(255, 255, 255, 0.2)', 'important');
          tip.style.setProperty('border-radius', '8px', 'important');
          tip.style.setProperty('z-index', '10000', 'important');
          tip.style.setProperty('padding', '12px 14px', 'important');
          tip.style.setProperty('min-width', '240px', 'important');
          tip.style.setProperty('color', '#fff', 'important');
          tip.style.setProperty('font-family', 'system-ui, sans-serif', 'important');
          tip.style.setProperty('box-sizing', 'border-box', 'important');
          
          // Start continuous position updates
          el._updateFrame = requestAnimationFrame(updateTipPosition);
          
          try { if (refreshCost) refreshCost(); } catch {}
          try {
            // If stash, apply 20x20 highlight and update wave button state
            if (kind === 'stash') {
              highlightStashArea(el);
              // Refresh wave button state based on current day/cycle
              if (el._updateWaveButtonState) el._updateWaveButtonState();
            } else if (currentStashAreaOwner) {
              clearStashArea();
            }
          } catch {}
          try {
            // If goldmine, refresh cost coloring on open
            const up = tip.querySelector('.tip-btn.upgrade');
            if (up && up._refreshMineCost) up._refreshMineCost();
          } catch {}
          try {
            // For all other buildings (towers, etc), check tier limits
            // SKIP goldmine and harvester too - they have their own refresh logic
            const buildingsWithOwnLogic = ['stash', 'goldmine', 'harvester'];
            if (!buildingsWithOwnLogic.includes(kind)) {
              const currentTier = window.__getBuildingTier ? window.__getBuildingTier(el) : 1;
              const stashTier = window.__getStashTier ? window.__getStashTier() : 1;
              const upgrade = tip.querySelector('.tip-btn.upgrade');
              console.log(`[Tooltip] Checking tier for ${kind}: current=${currentTier}, stash=${stashTier}`);
              
              if (upgrade) {
                // Upgrade costs per tier for towers (T1->T2, T2->T3, etc)
                const towerCosts = {
                  arrow: [
                    {gold:0,wood:10,stone:10}, {gold:200,wood:50,stone:40}, {gold:400,wood:60,stone:60},
                    {gold:1200,wood:80,stone:80}, {gold:2400,wood:100,stone:120}, {gold:4000,wood:140,stone:160},
                    {gold:16000,wood:600,stone:600}, {gold:70000,wood:1600,stone:1600}, {gold:200000,wood:4000,stone:4000}
                  ],
                  cannon: [
                    {gold:0,wood:30,stone:30}, {gold:200,wood:50,stone:50}, {gold:400,wood:60,stone:80},
                    {gold:1200,wood:80,stone:100}, {gold:2400,wood:120,stone:160}, {gold:4000,wood:160,stone:240},
                    {gold:16000,wood:600,stone:600}, {gold:70000,wood:1600,stone:1600}, {gold:200000,wood:4000,stone:4000}
                  ],
                  bomb: [
                    {gold:0,wood:20,stone:20}, {gold:200,wood:50,stone:50}, {gold:400,wood:80,stone:80},
                    {gold:1200,wood:100,stone:100}, {gold:2400,wood:160,stone:160}, {gold:4000,wood:240,stone:240},
                    {gold:16000,wood:600,stone:600}, {gold:70000,wood:1600,stone:1600}, {gold:200000,wood:4000,stone:4000}
                  ],
                  melee: [
                    {gold:0,wood:30,stone:30}, {gold:200,wood:50,stone:50}, {gold:400,wood:80,stone:80},
                    {gold:1200,wood:100,stone:100}, {gold:2400,wood:160,stone:160}, {gold:4000,wood:240,stone:240},
                    {gold:16000,wood:600,stone:600}, {gold:70000,wood:1600,stone:1600}, {gold:200000,wood:4000,stone:4000}
                  ],
                  mage: [
                    {gold:0,wood:30,stone:30}, {gold:200,wood:50,stone:50}, {gold:400,wood:80,stone:80},
                    {gold:1200,wood:100,stone:100}, {gold:2400,wood:160,stone:160}, {gold:4000,wood:240,stone:240},
                    {gold:16000,wood:600,stone:600}, {gold:70000,wood:1600,stone:1600}, {gold:200000,wood:4000,stone:4000}
                  ]
                };
                
                const costs = towerCosts[kind] ? towerCosts[kind][currentTier] : null;
                const costSpan = upgrade.querySelector('.tip-cost');
                
                if (currentTier >= stashTier && currentTier < 9) {
                  // At stash tier limit
                  upgrade.classList.add('disabled');
                  upgrade.style.opacity = '0.4';
                  if (costSpan) costSpan.textContent = 'Upgrade Stash First';
                } else if (currentTier >= 9) {
                  // At max tier
                  upgrade.classList.add('disabled');
                  upgrade.style.opacity = '0.4';
                  if (costSpan) costSpan.textContent = 'MAX TIER';
                } else {
                  // Can upgrade - show costs
                  upgrade.classList.remove('disabled');
                  upgrade.style.opacity = '1';
                  if (costSpan && costs) {
                    costSpan.textContent = `${costs.gold} gold, ${costs.wood} wood, ${costs.stone} stone`;
                  }
                }
              }
            }
          } catch (e) {
            console.error('[Tooltip] Error checking tier limits:', e);
          }
        };

        // Enable upgrade button functionality
        const upgradeBtn = tip.querySelector('.tip-btn.upgrade');
        if (upgradeBtn) {
          upgradeBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            console.log(`[Tooltip] Upgrade button clicked for ${kind}, button classes:`, upgradeBtn.className, 'disabled:', upgradeBtn.classList.contains('disabled'));
            try {
              // Check if disabled
              if (upgradeBtn.classList.contains('disabled')) {
                console.log('[Tooltip] Upgrade button is disabled, ignoring click');
                return;
              }
              
              if (window.__upgradeBuilding) {
                console.log('[Tooltip] Calling __upgradeBuilding for', kind);
                const success = window.__upgradeBuilding(el);
                console.log('[Tooltip] Upgrade result:', success);
                if (success) {
                  // Refresh tooltip to show new tier limits
                  closeTip();
                  setTimeout(() => {
                    // Reopen to show updated tier
                    openTip();
                  }, 100);
                } else {
                  // Flash the button or show feedback
                  console.log('[Tooltip] Upgrade failed');
                  upgradeBtn.style.opacity = '0.3';
                  setTimeout(() => { upgradeBtn.style.opacity = ''; }, 200);
                }
              }
            } catch (e) {
              console.error('[Tooltip] Upgrade error:', e);
            }
          });
        }

        // LMB click: open and persist until RMB closes
        el.addEventListener('mousedown', (e) => {
          if (e.button !== 0) return;
          
          // Don't open tooltip if we're actively placing OR just placed (cooldown)
          try {
            // Check if this element was just placed
            if (el._justPlaced) {
              console.log('[Tooltip] Skipping open - element just placed');
              return;
            }
            
            const now = performance.now();
            if (window.BuildCtrl && window.BuildCtrl.state && window.BuildCtrl.state.active) {
              return; // Skip opening tooltip during placement
            }
            if (now - lastPlacementTime < PLACEMENT_COOLDOWN) {
              console.log('[Tooltip] Skipping open - placement cooldown active');
              return; // Skip opening tooltip immediately after placement
            }
          } catch {}
          
          openTip();
          // Optional: stop propagation so map handlers don't consume the click
          // e.stopPropagation();
        });

        // Remove RMB-close behavior; allow normal context menu
        // Note: el._placedTooltip is already set to the tooltip element above
      }, 'ensureTooltip');
    }

    function attachAll(root) {
      const scope = root || document;
      const nodes = scope.querySelectorAll ? scope.querySelectorAll('.entity.build') : [];
      nodes.forEach((el) => {
        const kind = detectKind(el);
        if (!kind) return;
        ensureTooltip(el, kind);
      });
    }

    // Initial pass
    attachAll(document);

    // Observe future placements under #entities (if present), otherwise document
    const container = document.getElementById('entities') || document.body;
    if (container && 'MutationObserver' in window) {
      const mo = new MutationObserver((mutations) => {
        for (const m of mutations) {
          m.addedNodes && m.addedNodes.forEach((n) => {
            if (!n || n.nodeType !== 1) return;
            if (n.matches && n.matches('.entity.build')) {
              const kind = detectKind(n);
              if (kind) {
                // Mark element as newly placed
                n._justPlaced = true;
                n._placementTime = performance.now();
                
                // Update global placement time
                lastPlacementTime = n._placementTime;
                
                // Clear the flag after cooldown
                setTimeout(() => {
                  if (n._justPlaced) {
                    n._justPlaced = false;
                  }
                }, PLACEMENT_COOLDOWN);
                
                ensureTooltip(n, kind);
              }
            } else {
              attachAll(n);
            }
          });
        }
      });
      mo.observe(container, { childList: true, subtree: true });
    }

    // Global LMB anywhere: close current tooltip if clicking outside the open entity/tooltip
    document.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return; // only LMB
      
      if (!currentOpenEl) return;
      const target = e.target;
      
      console.log('[Tooltip] Click detected, target:', target, 'currentOpenEl:', currentOpenEl);
      
      // Check if clicking inside the building element
      if (currentOpenEl.contains && currentOpenEl.contains(target)) {
        console.log('[Tooltip] Click inside building, keeping open');
        return;
      }
      
      // Check if clicking inside the tooltip (now in body)
      const tooltip = currentOpenEl._placedTooltip;
      console.log('[Tooltip] tooltip reference:', tooltip);
      
      if (tooltip && tooltip.contains && tooltip.contains(target)) {
        console.log('[Tooltip] Click inside tooltip, keeping open');
        return;
      }
      
      console.log('[Tooltip] Click outside, closing tooltip');
      
      // Clicking outside - close tooltip
      if (currentOpenEl.classList && currentOpenEl.classList.contains('stash')) {
        try { clearStashArea(); } catch {}
      }
      
      // Hide tooltip - use setProperty to override !important
      if (tooltip) {
        try {
          tooltip.style.setProperty('opacity', '0', 'important');
          tooltip.style.setProperty('visibility', 'hidden', 'important');
          tooltip.style.setProperty('pointer-events', 'none', 'important');
        } catch (err) {
          console.error('[Tooltip] Error hiding tooltip:', err);
        }
      } else {
        console.warn('[Tooltip] No tooltip found on currentOpenEl');
      }
      
      // Cancel animation frame
      if (currentOpenEl._updateFrame) {
        try {
          cancelAnimationFrame(currentOpenEl._updateFrame);
          currentOpenEl._updateFrame = null;
        } catch {}
      }
      
      currentOpenEl.classList.remove('show-tip');
      currentOpenEl = null;
    }, true); // Use capture phase to catch it early

    // Rebuild highlight on resize so world-space tiles match new tile size
    window.addEventListener('resize', () => {
      guard(() => {
        if (currentStashAreaOwner && document.body.contains(currentStashAreaOwner)) {
          highlightStashArea(currentStashAreaOwner);
        }
      }, 'placed-tooltips:resizeRebuild');
    });
  });
})();
