/**
 * Configuration Management (Compatibility Layer)
 * 
 * NOTE: This class is a backward-compatibility layer for older code that expects a global `config` object.
 * All operations are delegated to the modern `window.UnifiedConfig` system.
 * This file should be removed after all dependent code has been updated to use `UnifiedConfig` directly.
 */
class Config {
    constructor() {
        logger.info('📋 Initializing configuration compatibility layer. Using Unified Config system.');
    }

    /**
     * Gets a configuration value.
     * @param {string} path - The configuration path (e.g., 'socket.url').
     * @param {*} [defaultValue] - The value to return if the path is not found.
     * @returns {*} The configuration value.
     */
    get(path, defaultValue) {
        if (window.UnifiedConfig) {
            return window.UnifiedConfig.get(path, defaultValue);
        }
        logger.warn('Unified Config system not initialized. Returning default value.');
        return defaultValue;
    }

    /**
     * Sets a configuration value.
     * @param {string} path - The configuration path.
     * @param {*} value - The value to set.
     */
    set(path, value) {
        if (window.UnifiedConfig) {
            window.UnifiedConfig.set(path, value);
        } else {
            logger.warn('Unified Config system not initialized. Set operation ignored.');
        }
    }

    /**
     * (Compatibility Method) Loads configuration from localStorage.
     * This is now handled automatically by the Unified Config system.
     */
    loadFromStorage() {
        logger.debug('loadFromStorage is a no-op; Unified Config handles this automatically.');
    }

    /**
     * (Compatibility Method) Saves configuration to localStorage.
     * Delegates to the Unified Config system.
     */
    saveToStorage() {
        if (window.UnifiedConfig) {
            window.UnifiedConfig.saveToLocalStorage();
        } else {
            logger.warn('Unified Config system not initialized. Save operation ignored.');
        }
    }

    /**
     * Resets the configuration.
     * Delegates to the Unified Config system.
     */
    reset() {
        if (window.UnifiedConfig) {
            window.UnifiedConfig.reset();
        } else {
            logger.warn('Unified Config system not initialized. Reset operation ignored.');
        }
    }
}

// Create a singleton instance for backward compatibility.
const config = new Config();

// Export to the global scope.
if (typeof window !== 'undefined') {
    window.config = config;
}
