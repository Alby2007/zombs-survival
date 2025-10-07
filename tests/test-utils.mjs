export function assert(condition, message) {
  if (!condition) {
    throw new Error(message || 'Assertion failed');
  }
}

export function testSection(title, fn) {
  const label = `🧪 ${title}`;
  console.log(label);
  try {
    const result = fn();
    if (result instanceof Promise) {
      return result.then(() => {
        console.log(`✅ ${title}`);
      });
    }
    console.log(`✅ ${title}`);
    return result;
  } catch (error) {
    console.error(`❌ ${title} failed:`, error instanceof Error ? error.message : error);
    throw error;
  }
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return '0 B';
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, exp);
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[exp]}`;
}
