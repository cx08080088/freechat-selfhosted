/**
 * Module Registry
 * Defines all application modules and their dependencies.
 * Works with the dependency container for proper initialization order.
 */
class ModuleRegistry {
    constructor(container) {
        this.container = container;
        this.modules = new Map();
    }

    /**
     * Register all application modules
     */
    registerAll() {
        this._registerCoreModules();
        this._registerFeatureModules();
        this._registerUIComponents();
        this._registerUtilities();
        
        logger.info('All modules registered with dependency container');
    }

    /**
     * Register core system modules
     * @private
     */
    _registerCoreModules() {
        // Configuration system (highest priority)
        this.container.register('config', () => {
            if (typeof config !== 'undefined') {
                return config;
            }
            throw new Error('Config system not available');
        }, [], 1);

        // Logger system
        this.container.register('logger', () => {
            if (typeof logger !== 'undefined') {
                return logger;
            }
            throw new Error('Logger system not available');
        }, ['config'], 2);

        // Storage utilities
        this.container.register('storageUtil', () => {
            if (typeof storageUtil !== 'undefined') {
                return storageUtil;
            }
            throw new Error('Storage utilities not available');
        }, ['config'], 3);

        // Socket connection
        this.container.register('socketConnection', () => {
            if (typeof socketConnection !== 'undefined') {
                return socketConnection;
            }
            throw new Error('Socket connection not available');
        }, ['config', 'logger'], 10);

        // URL Helper
        this.container.register('urlHelper', () => {
            if (typeof urlHelper !== 'undefined') {
                return urlHelper;
            }
            return null; // Optional dependency
        }, ['config'], 5);
    }

    /**
     * Register feature modules
     * @private
     */
    _registerFeatureModules() {
        // Message Persistence
        this.container.register('messagePersistence', (deps) => {
            if (typeof MessagePersistence !== 'undefined') {
                return new MessagePersistence();
            }
            throw new Error('MessagePersistence class not available');
        }, ['config', 'logger'], 20);

        // Message Transport
        this.container.register('messageTransport', (deps) => {
            if (typeof MessageTransport !== 'undefined') {
                return new MessageTransport();
            }
            throw new Error('MessageTransport class not available');
        }, ['config', 'logger', 'socketConnection'], 21);

        // Message UI
        this.container.register('messageUI', (deps) => {
            if (typeof MessageUI !== 'undefined') {
                return new MessageUI();
            }
            throw new Error('MessageUI class not available');
        }, ['logger'], 22);

        // Message Manager (refactored to use injected dependencies)
        this.container.register('messageManager', (deps) => {
            if (typeof MessageManager !== 'undefined') {
                const manager = new MessageManager();
                // Inject dependencies
                if (deps.messagePersistence) {
                    manager.persistence = deps.messagePersistence;
                }
                if (deps.messageTransport) {
                    manager.transport = deps.messageTransport;
                }
                if (deps.messageUI) {
                    manager.ui = deps.messageUI;
                }
                return manager;
            }
            throw new Error('MessageManager class not available');
        }, ['config', 'logger', 'storageUtil', 'messagePersistence', 'messageTransport', 'messageUI'], 30);

        // User Manager
        this.container.register('userManager', () => {
            if (typeof userManager !== 'undefined') {
                return userManager;
            }
            return null; // Optional dependency
        }, ['config', 'logger', 'socketConnection'], 25);

        // UI Renderer
        this.container.register('uiRenderer', () => {
            if (typeof uiRenderer !== 'undefined') {
                return uiRenderer;
            }
            throw new Error('UI renderer not available');
        }, ['config'], 15);

        // Modal Manager
        this.container.register('modalManager', () => {
            if (typeof modalManager !== 'undefined') {
                return modalManager;
            }
            return null; // Optional dependency
        }, ['config', 'logger'], 16);
    }

    /**
     * Register UI components
     * @private
     */
    _registerUIComponents() {
        // Toast notifications
        this.container.register('toast', () => {
            if (typeof toast !== 'undefined') {
                return toast;
            }
            return null; // Optional dependency
        }, [], 4);

        // Event Bus
        this.container.register('eventBus', () => {
            if (typeof eventBus !== 'undefined') {
                return eventBus;
            }
            return null; // Optional dependency
        }, [], 6);
    }

    /**
     * Register utility modules
     * @private
     */
    _registerUtilities() {
        // Error Handler
        this.container.register('errorHandler', () => {
            if (typeof errorHandler !== 'undefined') {
                return errorHandler;
            }
            return null; // Optional dependency
        }, ['config', 'logger', 'socketConnection'], 7);

        // Memory Manager
        this.container.register('memoryManager', () => {
            if (typeof memoryManager !== 'undefined') {
                return memoryManager;
            }
            return null; // Optional dependency
        }, ['config', 'logger'], 8);

        // Page Cleanup Coordinator
        this.container.register('pageCleanupCoordinator', () => {
            if (typeof pageCleanupCoordinator !== 'undefined') {
                return pageCleanupCoordinator;
            }
            return null; // Optional dependency
        }, ['logger'], 9);
    }

    /**
     * Get module information
     * @param {string} name - Module name
     * @returns {object} Module information
     */
    getModuleInfo(name) {
        return this.modules.get(name);
    }

    /**
     * Get all module names
     * @returns {Array} Array of module names
     */
    getAllModules() {
        return Array.from(this.modules.keys());
    }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { ModuleRegistry };
} else {
    // Browser environment - attach to window
    window.ModuleRegistry = ModuleRegistry;
}