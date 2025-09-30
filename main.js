// ES module entrypoint
// Boot the modular app without game.js

import './app.js?v=1';
import './minimap-zones.js?v=1';
import './placed-tooltips.js?v=1';

// Optional: small boot log so we can see module loading order in the console
console.log('[Zombs] main.js (module entrypoint) loaded (app.js)');
