/**
 * Dependency Injection Container
 * Manages global dependencies and their initialization order.
 * Reduces reliance on global variables and provides better modularity.
 */
class DependencyContainer {
    constructor() {
        this.dependencies = new Map();
        this.initializationOrder = [];
        this.isInitialized = false;
    }

    /**
     * Register a dependency
     * @param {string} name - Dependency name
     * @param {Function|object} factory - Factory function or object instance
     * @param {Array} dependencies - Array of dependency names this depends on
     * @param {number} priority - Initialization priority (lower = earlier)
     */
    register(name, factory, dependencies = [], priority = 0) {
        this.dependencies.set(name, {
            name,
            factory,
            dependencies,
            priority,
            instance: null,
            initialized: false
        });
        
        logger.debug(`Registered dependency: ${name}`);
    }

    /**
     * Initialize all dependencies in correct order
     */
    async initialize() {
        if (this.isInitialized) {
            logger.warn('Dependency container already initialized');
            return;
        }

        logger.info('Initializing dependency container...');
        
        // Sort dependencies by priority and dependency relationships
        const sortedDeps = this._topologicalSort();
        
        for (const depName of sortedDeps) {
            await this._initializeDependency(depName);
        }

        this.isInitialized = true;
        this.initializationOrder = sortedDeps;
        
        logger.info('Dependency container initialized successfully');
        logger.debug('Initialization order:', this.initializationOrder.join(' -> '));
    }

    /**
     * Get a dependency instance
     * @param {string} name - Dependency name
     * @returns {*} Dependency instance
     */
    get(name) {
        const dep = this.dependencies.get(name);
        if (!dep) {
            throw new Error(`Dependency '${name}' not found`);
        }
        
        if (!dep.initialized) {
            throw new Error(`Dependency '${name}' not initialized`);
        }
        
        return dep.instance;
    }

    /**
     * Check if a dependency exists and is initialized
     * @param {string} name - Dependency name
     * @returns {boolean} Whether dependency is available
     */
    has(name) {
        const dep = this.dependencies.get(name);
        return dep && dep.initialized;
    }

    /**
     * Get all registered dependencies
     * @returns {Array} Array of dependency names
     */
    getAll() {
        return Array.from(this.dependencies.keys());
    }

    /**
     * Get initialization order
     * @returns {Array} Array of dependency names in initialization order
     */
    getInitializationOrder() {
        return [...this.initializationOrder];
    }

    /**
     * Destroy all dependencies
     */
    async destroy() {
        logger.info('Destroying dependency container...');
        
        // Destroy in reverse order
        const reverseOrder = [...this.initializationOrder].reverse();
        
        for (const depName of reverseOrder) {
            await this._destroyDependency(depName);
        }
        
        this.dependencies.clear();
        this.initializationOrder = [];
        this.isInitialized = false;
        
        logger.info('Dependency container destroyed');
    }

    /**
     * Initialize a single dependency
     * @private
     */
    async _initializeDependency(name) {
        const dep = this.dependencies.get(name);
        if (!dep) {
            throw new Error(`Dependency '${name}' not found`);
        }

        if (dep.initialized) {
            return dep.instance;
        }

        // Ensure all dependencies are initialized first
        for (const depName of dep.dependencies) {
            await this._initializeDependency(depName);
        }

        try {
            logger.debug(`Initializing dependency: ${name}`);
            
            if (typeof dep.factory === 'function') {
                // Get dependency instances for factory
                const depInstances = {};
                for (const depName of dep.dependencies) {
                    depInstances[depName] = this.get(depName);
                }
                
                dep.instance = await dep.factory(depInstances);
            } else {
                dep.instance = dep.factory;
            }
            
            dep.initialized = true;
            logger.debug(`Dependency initialized: ${name}`);
            
            return dep.instance;
        } catch (error) {
            logger.error(`Failed to initialize dependency '${name}':`, error);
            throw error;
        }
    }

    /**
     * Destroy a single dependency
     * @private
     */
    async _destroyDependency(name) {
        const dep = this.dependencies.get(name);
        if (!dep || !dep.initialized) {
            return;
        }

        try {
            logger.debug(`Destroying dependency: ${name}`);
            
            if (dep.instance && typeof dep.instance.destroy === 'function') {
                await dep.instance.destroy();
            }
            
            dep.initialized = false;
            dep.instance = null;
            
            logger.debug(`Dependency destroyed: ${name}`);
        } catch (error) {
            logger.error(`Failed to destroy dependency '${name}':`, error);
        }
    }

    /**
     * Sort dependencies topologically based on dependencies and priority
     * @private
     */
    _topologicalSort() {
        const visited = new Set();
        const visiting = new Set();
        const result = [];
        
        const visit = (name) => {
            if (visiting.has(name)) {
                throw new Error(`Circular dependency detected: ${name}`);
            }
            
            if (visited.has(name)) {
                return;
            }
            
            visiting.add(name);
            
            const dep = this.dependencies.get(name);
            if (dep) {
                // Visit dependencies first
                for (const depName of dep.dependencies) {
                    visit(depName);
                }
            }
            
            visiting.delete(name);
            visited.add(name);
            result.push(name);
        };
        
        // Get all dependencies and sort by priority first
        const allDeps = Array.from(this.dependencies.keys()).sort((a, b) => {
            const depA = this.dependencies.get(a);
            const depB = this.dependencies.get(b);
            return (depA.priority || 0) - (depB.priority || 0);
        });
        
        for (const name of allDeps) {
            visit(name);
        }
        
        return result;
    }
}

// Create global container instance
const dependencyContainer = new DependencyContainer();

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { DependencyContainer, dependencyContainer };
} else {
    // Browser environment - attach to window
    window.DependencyContainer = DependencyContainer;
    window.dependencyContainer = dependencyContainer;
}