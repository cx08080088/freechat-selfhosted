/**
 * Dependency Manager
 * Provides a simplified interface for accessing dependencies
 * and manages backward compatibility with global variables.
 */
class DependencyManager {
    constructor(container) {
        this.container = container;
        this.fallbackGlobals = {};
    }

    /**
     * Get a dependency with fallback to global variable
     * @param {string} name - Dependency name
     * @param {*} fallback - Fallback value if not found
     * @returns {*} Dependency instance or fallback
     */
    get(name, fallback = null) {
        try {
            if (this.container.has(name)) {
                return this.container.get(name);
            }
        } catch (error) {
            logger.debug(`Dependency '${name}' not available in container, trying fallback`);
        }

        // Try fallback to global variable
        const globalName = this._mapToGlobal(name);
        if (typeof window !== 'undefined' && window[globalName] !== undefined) {
            this.fallbackGlobals[name] = window[globalName];
            return window[globalName];
        }

        return fallback;
    }

    /**
     * Check if a dependency is available
     * @param {string} name - Dependency name
     * @returns {boolean} Whether dependency is available
     */
    has(name) {
        if (this.container.has(name)) {
            return true;
        }

        const globalName = this._mapToGlobal(name);
        return typeof window !== 'undefined' && window[globalName] !== undefined;
    }

    /**
     * Get multiple dependencies at once
     * @param {Array} names - Array of dependency names
     * @returns {object} Object with dependencies as properties
     */
    getMultiple(names) {
        const result = {};
        for (const name of names) {
            result[name] = this.get(name);
        }
        return result;
    }

    /**
     * Safe method call with dependency injection
     * @param {string} depName - Dependency name
     * @param {string} methodName - Method name to call
     * @param {...*} args - Arguments to pass to method
     * @returns {*} Method result or null
     */
    safeCall(depName, methodName, ...args) {
        try {
            const dep = this.get(depName);
            if (dep && typeof dep[methodName] === 'function') {
                return dep[methodName](...args);
            }
        } catch (error) {
            logger.warn(`Failed to call ${depName}.${methodName}:`, error);
        }
        return null;
    }

    /**
     * Create a wrapper for legacy global variable access
     * @param {string} globalName - Global variable name
     * @returns {object} Proxy object that mirrors the global
     */
    createLegacyWrapper(globalName) {
        const self = this;
        
        return new Proxy({}, {
            get(target, prop) {
                const global = typeof window !== 'undefined' ? window[globalName] : undefined;
                if (global && typeof global[prop] !== 'undefined') {
                    if (typeof global[prop] === 'function') {
                        return function(...args) {
                            try {
                                return global[prop].apply(global, args);
                            } catch (error) {
                                logger.error(`Error calling ${globalName}.${prop}:`, error);
                                return null;
                            }
                        };
                    }
                    return global[prop];
                }
                
                // Try to map to dependency container
                const depName = self._mapFromGlobal(globalName);
                if (depName && self.has(depName)) {
                    const dep = self.get(depName);
                    if (dep && typeof dep[prop] !== 'undefined') {
                        if (typeof dep[prop] === 'function') {
                            return dep[prop].bind(dep);
                        }
                        return dep[prop];
                    }
                }
                
                logger.warn(`Property '${prop}' not found on ${globalName} or dependency`);
                return undefined;
            },
            
            set(target, prop, value) {
                const global = typeof window !== 'undefined' ? window[globalName] : undefined;
                if (global) {
                    global[prop] = value;
                    return true;
                }
                return false;
            }
        });
    }

    /**
     * Get dependency status information
     * @returns {object} Status information
     */
    getStatus() {
        const containerDeps = this.container.getAll();
        const status = {
            containerInitialized: this.container.isInitialized,
            containerDependencies: containerDeps.length,
            fallbackGlobals: Object.keys(this.fallbackGlobals).length,
            details: {}
        };

        for (const name of containerDeps) {
            status.details[name] = {
                inContainer: this.container.has(name),
                hasFallback: this.fallbackGlobals[name] !== undefined
            };
        }

        return status;
    }

    /**
     * Map dependency name to global variable name
     * @private
     */
    _mapToGlobal(depName) {
        const mapping = {
            'socketConnection': 'socketConnection',
            'messageManager': 'messageManager',
            'uiRenderer': 'uiRenderer',
            'modalManager': 'modalManager',
            'userManager': 'userManager',
            'toast': 'toast',
            'eventBus': 'eventBus',
            'errorHandler': 'errorHandler',
            'memoryManager': 'memoryManager',
            'pageCleanupCoordinator': 'pageCleanupCoordinator',
            'config': 'config',
            'logger': 'logger',
            'storageUtil': 'storageUtil',
            'urlHelper': 'urlHelper'
        };
        
        return mapping[depName] || depName;
    }

    /**
     * Map global variable name to dependency name
     * @private
     */
    _mapFromGlobal(globalName) {
        const reverseMapping = {
            'socketConnection': 'socketConnection',
            'messageManager': 'messageManager',
            'uiRenderer': 'uiRenderer',
            'modalManager': 'modalManager',
            'userManager': 'userManager',
            'toast': 'toast',
            'eventBus': 'eventBus',
            'errorHandler': 'errorHandler',
            'memoryManager': 'memoryManager',
            'pageCleanupCoordinator': 'pageCleanupCoordinator',
            'config': 'config',
            'logger': 'logger',
            'storageUtil': 'storageUtil',
            'urlHelper': 'urlHelper'
        };
        
        return reverseMapping[globalName] || globalName;
    }
}

// Create global dependency manager instance
let dependencyManager;

if (typeof dependencyContainer !== 'undefined') {
    dependencyManager = new DependencyManager(dependencyContainer);
} else {
    console.warn('Dependency container not available, dependency manager not initialized');
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { DependencyManager, dependencyManager };
} else {
    // Browser environment - attach to window
    window.DependencyManager = DependencyManager;
    window.dependencyManager = dependencyManager;
}

// Provide convenient global functions for backward compatibility
if (typeof window !== 'undefined') {
    window.dep = function(name, fallback = null) {
        return dependencyManager ? dependencyManager.get(name, fallback) : fallback;
    };
    
    window.depCall = function(depName, methodName, ...args) {
        return dependencyManager ? dependencyManager.safeCall(depName, methodName, ...args) : null;
    };
    
    window.depHas = function(name) {
        return dependencyManager ? dependencyManager.has(name) : false;
    };
}