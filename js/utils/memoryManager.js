/**
 * Memory Management Utility
 * Helps manage timers and caches to prevent memory leaks.
 * 
 * NOTE: Manual tracking of resources like timers is a brittle pattern. A better
 * architecture would involve components managing their own lifecycles and resources,
 * for example, by returning a cleanup function when a timer is set.
 */
class MemoryManager {
    constructor() {
        this.timers = new Map(); // For setTimeout
        this.intervals = new Map(); // For setInterval
        this.caches = new Map(); // For general-purpose caching
        this.maxCacheSize = 100;

        this.initConfig();
    }
    
    /**
     * Loads configuration settings.
     * @private
     */
    initConfig() {
        // This is a placeholder for any future configuration.
        // The dependency on the global 'config' has been removed for now.
    }

    /**
     * Registers a timeout.
     * @param {string} id - A unique ID for the timer.
     * @param {number} timerId - The ID returned by setTimeout.
     */
    registerTimeout(id, timerId) {
        this.timers.set(id, timerId);
        logger.debug(`Registered timeout: ${id}`);
    }

    /**
     * Clears a registered timeout.
     * @param {string} id - The ID of the timer to clear.
     */
    clearTimeout(id) {
        if (this.timers.has(id)) {
            clearTimeout(this.timers.get(id));
            this.timers.delete(id);
            logger.debug(`Cleared timeout: ${id}`);
        }
    }

    /**
     * Registers an interval.
     * @param {string} id - A unique ID for the interval.
     * @param {number} intervalId - The ID returned by setInterval.
     */
    registerInterval(id, intervalId) {
        this.intervals.set(id, intervalId);
        logger.debug(`Registered interval: ${id}`);
    }

    /**
     * Clears a registered interval.
     * @param {string} id - The ID of the interval to clear.
     */
    clearInterval(id) {
        if (this.intervals.has(id)) {
            clearInterval(this.intervals.get(id));
            this.intervals.delete(id);
            logger.debug(`Cleared interval: ${id}`);
        }
    }

    /**
     * Sets a value in the cache with an optional TTL.
     * @param {string} key - The cache key.
     * @param {*} value - The value to store.
     * @param {number} [ttl=0] - The time-to-live in milliseconds. 0 means no expiration.
     */
    setCache(key, value, ttl = 0) {
        if (this.caches.size >= this.maxCacheSize) {
            const firstKey = this.caches.keys().next().value;
            this.caches.delete(firstKey);
            logger.debug(`Cache full. Evicted oldest item: ${firstKey}`);
        }

        this.caches.set(key, { value, timestamp: Date.now(), ttl });

        if (ttl > 0) {
            const timerId = setTimeout(() => {
                this.caches.delete(key);
                logger.debug(`Cache expired and removed: ${key}`);
            }, ttl);
            this.registerTimeout(`cache-${key}`, timerId);
        }
    }

    /**
     * Retrieves a value from the cache.
     * @param {string} key - The cache key.
     * @returns {*} The cached value, or null if not found or expired.
     */
    getCache(key) {
        const cacheItem = this.caches.get(key);
        if (!cacheItem) return null;

        if (cacheItem.ttl > 0 && (Date.now() - cacheItem.timestamp > cacheItem.ttl)) {
            this.caches.delete(key);
            logger.debug(`Cache expired on access: ${key}`);
            return null;
        }
        return cacheItem.value;
    }

    /**
     * Clears all managed caches.
     */
    clearAllCaches() {
        this.caches.forEach((_value, key) => {
            this.clearTimeout(`cache-${key}`);
        });
        this.caches.clear();
        logger.info('All managed caches have been cleared.');
    }

    /**
     * Cleans up DOM element references and event listeners.
     * @param {jQuery|Element} element - The element to clean up.
     */
    cleanupDOMReferences(element) {
        const $element = $(element);
        $element.find('*').addBack().off(); // Remove all jQuery event listeners
        $element.empty(); // Remove child nodes
        logger.debug('Cleaned DOM references and listeners for element.');
    }

    /**
     * Cleans up all managed resources, respecting protected IDs.
     * NOTE: The protection mechanism based on string matching is brittle.
     */
    cleanup() {
        logger.info('Cleaning up managed memory resources...');
        
        // A simple protection mechanism to avoid clearing critical timers.
        const isProtected = (id) => id.includes('socket') || id.includes('heartbeat') || id.includes('ping') || id.includes('quality');

        this.timers.forEach((timerId, id) => {
            if (!isProtected(id)) {
                this.clearTimeout(id);
            }
        });
        
        this.intervals.forEach((intervalId, id) => {
            if (!isProtected(id)) {
                this.clearInterval(id);
            }
        });
        
        this.clearAllCaches();
        
        logger.info('Memory resource cleanup complete.');
    }

    /**
     * Returns a report of current memory usage.
     * @returns {object} A memory report.
     */
    getMemoryReport() {
        const report = {
            timers: this.timers.size,
            intervals: this.intervals.size,
            caches: this.caches.size
        };

        // performance.memory is a non-standard, Chrome-only feature.
        if (performance.memory) {
            report.memory = {
                used: `${(performance.memory.usedJSHeapSize / 1048576).toFixed(2)} MB`,
                total: `${(performance.memory.totalJSHeapSize / 1048576).toFixed(2)} MB`,
                limit: `${(performance.memory.jsHeapSizeLimit / 1048576).toFixed(2)} MB`
            };
        }
        return report;
    }
}

// Create a singleton instance.
const memoryManager = new MemoryManager();

if (typeof window !== 'undefined') {
    window.memoryManager = memoryManager;

    // Register with the page cleanup coordinator if it exists.
    // The coordinator should run this cleanup task early.
    if (typeof pageCleanupCoordinator !== 'undefined') {
        pageCleanupCoordinator.registerCleanupTask('MemoryManager', () => memoryManager.cleanup(), 5);
    } else {
        // If coordinator is not yet loaded, wait for it
        const tryRegister = () => {
            if (typeof pageCleanupCoordinator !== 'undefined') {
                pageCleanupCoordinator.registerCleanupTask('MemoryManager', () => memoryManager.cleanup(), 5);
            } else {
                // Try again after a short delay
                setTimeout(tryRegister, 100);
            }
        };
        
        // Start trying to register
        setTimeout(tryRegister, 100);
        
        // Fallback for when the coordinator is never loaded.
        window.addEventListener('beforeunload', () => memoryManager.cleanup());
    }
}
