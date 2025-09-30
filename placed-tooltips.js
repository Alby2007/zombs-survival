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
    // Inject runtime CSS to ensure placed entity tooltips do NOT appear on hover.
    // They will only appear when the parent has the .show-tip class (set on LMB press).
    (function ensureRuntimeCss() {
      const STYLE_ID = 'placed-tooltips-runtime-style';
      if (document.getElementById(STYLE_ID)) return;
      const css = `
        /* Default: placed tooltips hidden unless .show-tip present */
        .entity.build .build-tooltip { opacity: 0 !important; visibility: hidden !important; pointer-events: none; }
        /* Shown state */
        .entity.build.show-tip .build-tooltip { opacity: 1 !important; visibility: visible !important; transform: translateX(-50%) translateY(-14px); pointer-events: auto !important; }
        /* Enlarge placed tooltips specifically */
        .entity.build .build-tooltip { min-width: 240px; max-width: 380px; padding: 12px 14px; }
        .entity.build .build-tooltip .tip-title { font-size: 15px; line-height: 1.25; }
        .entity.build .build-tooltip .tip-sub { font-size: 13px; }
        /* Body box under subtitle */
        .entity.build .build-tooltip .tip-body-box { margin-top: 8px; background: rgba(0,0,0,0.55); border: 1px solid rgba(255,255,255,0.15); border-radius: 6px; padding: 10px 12px; }
        .entity.build .build-tooltip .kv-label { color: rgba(255,255,255,0.65); font: 600 12px/1.25 system-ui, sans-serif; margin-right: 6px; }
        .entity.build .build-tooltip .kv-value { color: #fff; font: 700 13px/1.25 system-ui, sans-serif; }
        /* Actions */
        .entity.build .build-tooltip .tip-actions { margin-top: 8px; display: flex; flex-direction: column; gap: 6px; }
        .entity.build .build-tooltip .tip-btn { position: relative; border-radius: 6px; padding: 8px 10px; text-align: left; font: 700 13px/1 system-ui, sans-serif; color: #fff; user-select: none; display: flex; align-items: center; justify-content: flex-start; gap: 6px; }
        .entity.build .build-tooltip .tip-btn.upgrade { background: #2e7d32; opacity: 0.55; }
        .entity.build .build-tooltip .tip-btn.upgrade .tip-cost { margin-left: 6px; font-weight: 700; }
        .entity.build .build-tooltip .tip-btn.upgrade .tip-cost.insufficient { color: #ff5a5a; }
        .entity.build .build-tooltip .tip-btn.upgrade .tip-cost .insufficient { color: #ff5a5a; }
        .entity.build .build-tooltip .tip-btn.sell { background: #c62828; }
        .entity.build .build-tooltip .tip-btn.sell.disabled { opacity: 0.40; pointer-events: none; }
        /* Mini HP bar */
        .entity.build .build-tooltip .tip-hp { position: absolute; top: 8px; right: 8px; }
        .entity.build .build-tooltip .tip-hp .hp-bg { position: relative; width: 120px; height: 16px; background: rgba(0,0,0,0.75); border-radius: 4px; overflow: hidden; box-shadow: inset 0 0 0 1px rgba(255,255,255,0.15); }
        .entity.build .build-tooltip .tip-hp .hp-fill { position: absolute; left: 0; top: 0; bottom: 0; width: 100%; background: #62A204; border-radius: inherit; }
        .entity.build .build-tooltip .tip-hp .hp-label { position: absolute; left: 6px; top: 50%; transform: translateY(-50%); color: #fff; font: 800 11px/1 system-ui, sans-serif; letter-spacing: 0.4px; text-shadow: 0 1px 1px rgba(0,0,0,0.6); pointer-events: none; z-index: 1; }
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
        if (el._placedTooltip) return; // already attached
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
        el.appendChild(tip);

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

          // Actions: Upgrade and Sell
          const actions = document.createElement('div');
          actions.className = 'tip-actions';

          const upgrade = document.createElement('div');
          upgrade.className = 'tip-btn upgrade';
          const upText = document.createElement('span');
          upText.textContent = 'Upgrade';
          const cost = document.createElement('span');
          cost.className = 'tip-cost';
          cost.textContent = '(5,000 gold)';
          upgrade.appendChild(upText);
          upgrade.appendChild(cost);
          actions.appendChild(upgrade);

          const sell = document.createElement('div');
          sell.className = 'tip-btn sell disabled';
          sell.textContent = 'Sell';
          actions.appendChild(sell);

          tip.appendChild(actions);

          // Helpers to refresh upgrade cost color based on current gold value in HUD
          refreshCost = () => {
            try {
              const goldEl = document.getElementById('val-gold');
              const txt = (goldEl && goldEl.textContent) ? goldEl.textContent.replace(/[^0-9]/g, '') : '0';
              const gold = parseInt(txt || '0', 10) || 0;
              const need = 5000;
              if (gold < need) cost.classList.add('insufficient');
              else cost.classList.remove('insufficient');
            } catch {}
          };
          refreshCost();
        }

        // Import BUILD_COSTS for sell refunds
        const BUILD_COSTS = {
          wall: { wood: 2 },
          goldmine: { wood: 5, stone: 5 },
          mage: { wood: 15, stone: 15 },
          arrow: { wood: 10, stone: 10 },
          cannon: { wood: 15, stone: 15 },
          melee: { wood: 10, stone: 10 },
          bomb: { wood: 15, stone: 15 },
          harvester: { wood: 10, stone: 10 },
          door: { wood: 5, stone: 5 },
          slowtrap: { wood: 5, stone: 5 },
          crafting: { wood: 10, stone: 10 },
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
                const wood = parseNum(woodEl && woodEl.textContent) + refundWood;
                setNum(woodEl, wood);
              }
              if (refundStone > 0) {
                const stone = parseNum(stoneEl && stoneEl.textContent) + refundStone;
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

          // Refresh affordability coloring for wood, stone, gold
          const refreshMineCost = () => {
            try {
              const woodEl = document.getElementById('val-wood');
              const stoneEl = document.getElementById('val-stone');
              const goldEl = document.getElementById('val-gold');
              const parseNum = (t) => parseInt((t || '').toString().replace(/[^0-9]/g, ''), 10) || 0;
              const wood = parseNum(woodEl && woodEl.textContent);
              const stone = parseNum(stoneEl && stoneEl.textContent);
              const gold = parseNum(goldEl && goldEl.textContent);
              if (wood < 15) cWood.classList.add('insufficient'); else cWood.classList.remove('insufficient');
              if (stone < 15) cStone.classList.add('insufficient'); else cStone.classList.remove('insufficient');
              if (gold < 200) cGold.classList.add('insufficient'); else cGold.classList.remove('insufficient');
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
                const gold = (parseInt(txt || '0', 10) || 0) + 6;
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
          const l1b = document.createElement('span'); l1b.className = 'kv-value'; l1b.textContent = '150';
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
          upgrade.textContent = 'Upgrade';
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
        const openTip = () => {
          if (currentOpenEl && currentOpenEl !== el) {
            try { currentOpenEl.classList.remove('show-tip'); } catch {}
          }
          el.classList.add('show-tip');
          currentOpenEl = el;
          try { if (refreshCost) refreshCost(); } catch {}
          try {
            // If stash, apply 20x20 highlight
            if (kind === 'stash') highlightStashArea(el); else if (currentStashAreaOwner) clearStashArea();
          } catch {}
          try {
            // If goldmine, refresh cost coloring on open
            const up = tip.querySelector('.tip-btn.upgrade');
            if (up && up._refreshMineCost) up._refreshMineCost();
          } catch {}
        };
        const closeTip = () => {
          el.classList.remove('show-tip');
          if (currentOpenEl === el) currentOpenEl = null;
          try { if (kind === 'stash') clearStashArea(); } catch {}
        };

        // LMB click: open and persist until RMB closes
        el.addEventListener('mousedown', (e) => {
          if (e.button !== 0) return;
          openTip();
          // Optional: stop propagation so map handlers don't consume the click
          // e.stopPropagation();
        });

        // Remove RMB-close behavior; allow normal context menu

        el._placedTooltip = true;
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
              if (kind) ensureTooltip(n, kind);
            } else {
              attachAll(n);
            }
          });
        }
      });
      mo.observe(container, { childList: true, subtree: true });
    }

    // Global LMB anywhere: close current tooltip if clicking outside the open entity/tooltip
    window.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return; // only LMB
      guard(() => {
        if (!currentOpenEl) return;
        const target = e.target;
        if (currentOpenEl.contains && currentOpenEl.contains(target)) return; // clicking inside keeps it open
        if (currentOpenEl.classList && currentOpenEl.classList.contains('stash')) clearStashArea();
        currentOpenEl.classList.remove('show-tip');
        currentOpenEl = null;
      }, 'placed-tooltips:closeOnClick');
    });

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
