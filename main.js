// ES module entrypoint
// Boot the modular app without game.js

import './app.js?v=443';
import './minimap-zones.js?v=443';
// placed-tooltips.js REMOVED - replaced by canvas-tooltip-system.js

// Optional: small boot log so we can see module entrypoint order in the console
console.log('[Zombs] main.js (module entrypoint) loaded (app.js v443) - Controller getPlayer Fixed');
