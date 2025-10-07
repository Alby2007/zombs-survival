/**
 * Day/Night System - State Machine
 * 
 * Manages day/night cycle with clear state transitions and event emissions.
 * Designed to work seamlessly with wave-system.js
 * 
 * Phase Timeline (CYCLE_MS = 120s):
 * - sunrise: 0-10s
 * - day: 10-60s  
 * - sunset: 60-70s
 * - night: 70-120s
 */

export function initDayNightSystem(ctx = {}) {
  const {
    onPhaseChange = null,      // (oldPhase, newPhase, cycleCount) => {}
    onNightStart = null,        // (cycleCount) => {}
    onDayStart = null,          // (cycleCount) => {}
    CYCLE_MS = 120000,          // 2 minutes
    FADE_MS = 10000,            // 10 seconds
  } = ctx;

  // State
  let currentPhase = null;
  let cycleCount = 0;
  let lastCycleElapsed = -1;

  /**
   * Calculate current phase from time
   * @private
   */
  function calculatePhase(elapsed) {
    const sunriseEnd = FADE_MS;
    const dayEnd = 60000;
    const sunsetEnd = dayEnd + FADE_MS;

    if (elapsed < sunriseEnd) return 'sunrise';
    if (elapsed < dayEnd) return 'day';
    if (elapsed < sunsetEnd) return 'sunset';
    return 'night';
  }

  /**
   * Update cycle - call every frame
   * @param {number} nowMs - Current timestamp
   * @param {number} t0 - Cycle start timestamp
   * @returns {object} Cycle state
   */
  function update(nowMs, t0) {
    const anchor = (t0 === null || typeof t0 !== 'number') ? nowMs : t0;
    const elapsed = ((nowMs - anchor) % CYCLE_MS + CYCLE_MS) % CYCLE_MS;
    const newPhase = calculatePhase(elapsed);

    // Detect cycle restart (elapsed wrapped around)
    if (elapsed < lastCycleElapsed) {
      cycleCount++;
    }
    lastCycleElapsed = elapsed;

    // Detect phase transitions
    if (currentPhase !== newPhase) {
      const oldPhase = currentPhase;
      currentPhase = newPhase;

      // Emit phase change event
      if (oldPhase !== null && onPhaseChange) {
        onPhaseChange(oldPhase, newPhase, cycleCount);
      }

      // Emit specific transition events
      if (newPhase === 'night' && onNightStart) {
        console.log(`[DayNight] 🌙 Night ${cycleCount + 1} started`);
        onNightStart(cycleCount);
      }
      
      if (newPhase === 'day' && onDayStart) {
        console.log(`[DayNight] ☀️ Day ${cycleCount + 1} started`);
        onDayStart(cycleCount);
      }
    }

    // Calculate visual alpha for darkness
    const nightAlpha = calculateNightAlpha(elapsed);

    return {
      phase: newPhase,
      elapsed,
      seconds: elapsed / 1000,
      nightAlpha,
      cycleCount,
      progress: elapsed / CYCLE_MS, // 0-1
    };
  }

  /**
   * Calculate night darkness alpha (0-1)
   * @private
   */
  function calculateNightAlpha(elapsed) {
    const sunriseEnd = FADE_MS;
    const dayEnd = 60000;
    const sunsetEnd = dayEnd + FADE_MS;

    if (elapsed < sunriseEnd) {
      // Sunrise: fade from dark to light
      const t = elapsed / FADE_MS;
      const eased = t * t * (3 - 2 * t); // smoothstep
      return 1 - eased;
    }
    
    if (elapsed < dayEnd) {
      return 0; // Full day
    }
    
    if (elapsed < sunsetEnd) {
      // Sunset: fade from light to dark
      const t = (elapsed - dayEnd) / FADE_MS;
      const eased = t * t * (3 - 2 * t); // smoothstep
      return eased;
    }
    
    return 1; // Full night
  }

  /**
   * Get current cycle state
   */
  function getState() {
    return {
      phase: currentPhase,
      cycleCount,
    };
  }

  /**
   * Check if it's currently night
   */
  function isNight() {
    return currentPhase === 'night';
  }

  /**
   * Check if it's currently day (not including twilight)
   */
  function isDay() {
    return currentPhase === 'day';
  }

  /**
   * Get current cycle/day number (1-indexed)
   */
  function getDayNumber() {
    return cycleCount + 1;
  }

  /**
   * Get current phase
   */
  function getCurrentPhase() {
    return currentPhase;
  }

  return {
    update,
    getState,
    isNight,
    isDay,
    getDayNumber,
    getCurrentPhase,
  };
}
