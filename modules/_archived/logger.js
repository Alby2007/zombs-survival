// Lightweight logger + guard utilities. Only logs when DEV is enabled.
// DEV is true if window.__DEV__ is truthy or localStorage 'dev' === '1'.

function detectDev() {
  try { if (typeof window !== 'undefined' && window.__DEV__) return true; } catch {}
  try { if (typeof localStorage !== 'undefined' && localStorage.getItem('dev') === '1') return true; } catch {}
  return false;
}

export const DEV = detectDev();

export function debug(...args) { if (DEV) { try { console.log('[DEV]', ...args); } catch {} } }
export function info(...args)  { if (DEV) { try { console.info('[DEV]', ...args); } catch {} } }
export function warn(...args)  { if (DEV) { try { console.warn('[DEV]', ...args); } catch {} } }
export function error(...args) { if (DEV) { try { console.error('[DEV]', ...args); } catch {} } }

// Run a function safely; log in DEV on error and return undefined
export function safeCall(fn, label = 'safeCall') {
  try { return fn(); }
  catch (e) { warn(label, e); return undefined; }
}

// Guarded method call on an object, by method name
export function guardCall(obj, method, ...args) {
  if (!obj) return undefined;
  const fn = obj[method];
  if (typeof fn !== 'function') return undefined;
  return safeCall(() => fn.apply(obj, args), `guardCall:${method}`);
}

// Conditional safe call
// Overloads:
// - guard(condition:boolean, fn:Function, label?:string)
// - guard(fn:Function, label?:string)
export function guard(conditionOrFn, fnOrLabel, maybeLabel) {
  if (typeof conditionOrFn === 'function') {
    const fn = conditionOrFn;
    const label = typeof fnOrLabel === 'string' ? fnOrLabel : 'guard';
    return safeCall(fn, label);
  }
  const condition = !!conditionOrFn;
  if (!condition) return undefined;
  const fn = typeof fnOrLabel === 'function' ? fnOrLabel : () => {};
  const label = typeof maybeLabel === 'string' ? maybeLabel : 'guard';
  return safeCall(fn, label);
}
