/**
 * Error Boundary System for graceful error handling
 * Provides user-friendly error messages and recovery options
 */

export class ErrorBoundary {
  constructor(name = 'Unknown') {
    this.name = name;
    this.errorCount = 0;
    this.lastError = null;
    this.maxErrors = 5;
    this.errorTimeout = 5000; // 5 seconds
    this.isRecovering = false;
  }

  /**
   * Wrap a function with error boundary protection
   * @param {Function} fn - Function to protect
   * @param {string} context - Context description for logging
   * @returns {Function} Protected function
   */
  wrap(fn, context = '') {
    return (...args) => {
      try {
        return fn.apply(this, args);
      } catch (error) {
        this.handleError(error, context);
        return undefined;
      }
    };
  }

  /**
   * Handle an error with appropriate user feedback
   * @param {Error} error - The caught error
   * @param {string} context - Context where error occurred
   */
  handleError(error, context = '') {
    this.errorCount++;
    this.lastError = error;

    const fullContext = `${this.name}${context ? ` > ${context}` : ''}`;

    // Log error details in development
    if (typeof window !== 'undefined' && window.__DEV__) {
      console.error(`[ErrorBoundary:${fullContext}]`, error);
    }

    // Check if we're hitting error rate limits
    if (this.errorCount >= this.maxErrors) {
      if (!this.isRecovering) {
        this.enterRecoveryMode();
      }
      return;
    }

    // Show user-friendly error message
    this.showUserError(fullContext, error);
  }

  /**
   * Show user-friendly error message
   * @param {string} context - Error context
   * @param {Error} error - The error object
   */
  showUserError(context, error) {
    // Only show user errors if not in recovery mode
    if (this.isRecovering) return;

    const errorMessage = this.getUserFriendlyMessage(error);
    const shouldShowNotification = this.shouldShowNotification();

    if (shouldShowNotification) {
      this.displayErrorNotification(context, errorMessage);
    }
  }

  /**
   * Get user-friendly error message
   * @param {Error} error - The error object
   * @returns {string} User-friendly message
   */
  getUserFriendlyMessage(error) {
    if (error.name === 'TypeError') {
      return 'Something went wrong with the game objects. This is usually temporary.';
    } else if (error.name === 'ReferenceError') {
      return 'A game component couldn\'t be found. The game will try to continue.';
    } else if (error.message && error.message.includes('performance')) {
      return 'Performance monitoring encountered an issue. Game will continue normally.';
    } else {
      return 'Something unexpected happened. The game will try to recover automatically.';
    }
  }

  /**
   * Check if we should show a notification to the user
   * @returns {boolean} Whether to show notification
   */
  shouldShowNotification() {
    // Only show notifications for significant errors or after multiple errors
    return this.errorCount >= 3 || this.isCriticalError();
  }

  /**
   * Check if this is a critical error that needs immediate attention
   * @returns {boolean} Whether error is critical
   */
  isCriticalError() {
    if (!this.lastError) return false;

    const criticalPatterns = [
      'Cannot read propert',
      'is not a function',
      'undefined is not',
      'null is not'
    ];

    const message = this.lastError.message || '';
    return criticalPatterns.some(pattern => message.includes(pattern));
  }

  /**
   * Display error notification to user
   * @param {string} context - Error context
   * @param {string} message - User-friendly message
   */
  displayErrorNotification(context, message) {
    // Try to use existing notification system, fallback to console
    if (typeof window !== 'undefined' && window.showNotification) {
      window.showNotification(`Game Error: ${message}`, 'warning', 3000);
    } else {
      console.warn(`[Game Error:${context}] ${message}`);
    }
  }

  /**
   * Enter recovery mode when too many errors occur
   */
  enterRecoveryMode() {
    this.isRecovering = true;

    console.warn(`[ErrorBoundary] Entering recovery mode after ${this.errorCount} errors`);

    // Show recovery notification
    if (typeof window !== 'undefined' && window.showNotification) {
      window.showNotification('Game is recovering from errors...', 'info', 5000);
    }

    // Reset error count after timeout
    setTimeout(() => {
      this.exitRecoveryMode();
    }, this.errorTimeout);
  }

  /**
   * Exit recovery mode and reset error count
   */
  exitRecoveryMode() {
    this.errorCount = 0;
    this.isRecovering = false;
    this.lastError = null;

    console.log('[ErrorBoundary] Recovery mode ended');

    if (typeof window !== 'undefined' && window.showNotification) {
      window.showNotification('Game recovered successfully!', 'success', 2000);
    }
  }

  /**
   * Get current error boundary status
   * @returns {Object} Status information
   */
  getStatus() {
    return {
      name: this.name,
      errorCount: this.errorCount,
      isRecovering: this.isRecovering,
      lastError: this.lastError?.message || null,
      maxErrors: this.maxErrors
    };
  }
}

/**
 * Global error boundary instance for the entire game
 */
export const globalErrorBoundary = new ErrorBoundary('Global');

/**
 * Create module-specific error boundary
 * @param {string} moduleName - Name of the module
 * @returns {ErrorBoundary} Module error boundary
 */
export function createModuleErrorBoundary(moduleName) {
  return new ErrorBoundary(moduleName);
}

/**
 * Wrap critical game functions with error boundaries
 * @param {Object} gameAPI - Game API object with functions to protect
 * @param {string} moduleName - Name of the module
 * @returns {Object} Protected API object
 */
export function protectGameAPI(gameAPI, moduleName) {
  const boundary = createModuleErrorBoundary(moduleName);
  const protectedAPI = {};

  for (const [key, value] of Object.entries(gameAPI)) {
    if (typeof value === 'function') {
      protectedAPI[key] = boundary.wrap(value, key);
    } else {
      protectedAPI[key] = value;
    }
  }

  return protectedAPI;
}
