/**
 * Performance Monitoring Utility
 * Monitors various application performance metrics.
 */
class PerformanceMonitor {
    constructor() {
        this.metrics = {
            pageLoad: 0,
            socketConnect: 0,
            messageRender: [],
            userListUpdate: []
        };
        this.enabled = false;
        
        // Delay configuration loading until the global config is available.
        this.initConfig();
    }
    
    /**
     * Loads configuration to enable or disable the monitor.
     * NOTE: Using a timeout to wait for a global object is a workaround for
     * an issue with script load order and dependency management.
     */
    initConfig() {
        if (typeof config !== 'undefined' && config.get) {
            this.enabled = config.get('debug.enablePerformanceMonitor', false);
        } else {
            setTimeout(() => this.initConfig(), 100);
        }
    }

    /**
     * Records the total page load time using the Navigation Timing API.
     */
    recordPageLoad() {
        if (!this.enabled) return;

        // Use the modern Navigation Timing API Level 2.
        const navEntry = performance.getEntriesByType('navigation')[0];
        if (navEntry) {
            this.metrics.pageLoad = navEntry.loadEventEnd;
            logger.debug(`Page load time: ${this.metrics.pageLoad.toFixed(2)} ms`);
        }
    }

    /**
     * Starts a performance measurement.
     * @param {string} label - A unique label for the measurement.
     */
    start(label) {
        if (!this.enabled) return;
        performance.mark(`${label}-start`);
    }

    /**
     * Ends a performance measurement and records the duration.
     * @param {string} label - The label used in the start() call.
     * @param {string} [category='other'] - The category to store the metric under.
     */
    end(label, category = 'other') {
        if (!this.enabled) return;

        try {
            performance.mark(`${label}-end`);
            performance.measure(label, `${label}-start`, `${label}-end`);
            
            const measure = performance.getEntriesByName(label)[0];
            const duration = measure.duration;

            if (Array.isArray(this.metrics[category])) {
                this.metrics[category].push({ label, duration, timestamp: Date.now() });

                // Keep only the last 100 records to prevent memory bloat.
                if (this.metrics[category].length > 100) {
                    this.metrics[category].shift();
                }
            }

            logger.debug(`Performance: ${label} took ${duration.toFixed(2)} ms`);

            // Clean up marks and measures to avoid polluting the performance buffer.
            performance.clearMarks(`${label}-start`);
            performance.clearMarks(`${label}-end`);
            performance.clearMeasures(label);
        } catch (error) {
            logger.warn('Performance monitoring failed to record measurement:', error);
        }
    }

    /**
     * Generates a summary report of all captured performance metrics.
     * @returns {object} The performance report.
     */
    getReport() {
        const report = {
            pageLoad: this.metrics.pageLoad.toFixed(2),
            socketConnect: this.metrics.socketConnect
        };

        for (const key in this.metrics) {
            if (Array.isArray(this.metrics[key]) && this.metrics[key].length > 0) {
                const durations = this.metrics[key].map(m => m.duration);
                const sum = durations.reduce((a, b) => a + b, 0);
                report[key] = {
                    count: durations.length,
                    avg: (sum / durations.length).toFixed(2),
                    min: Math.min(...durations).toFixed(2),
                    max: Math.max(...durations).toFixed(2)
                };
            }
        }
        return report;
    }

    /**
     * Prints the performance report to the console.
     */
    printReport() {
        if (!this.enabled) {
            logger.info('Performance monitor is disabled.');
            return;
        }
        logger.group('📊 Performance Report');
        console.table(this.getReport());
        logger.groupEnd();
    }

    /**
     * Logs current memory usage (Chrome-only).
     */
    checkMemory() {
        if (!this.enabled || !performance.memory) return;
        
        const memory = performance.memory;
        logger.debug('Memory Usage (Chrome-only):', {
            used: `${(memory.usedJSHeapSize / 1048576).toFixed(2)} MB`,
            total: `${(memory.totalJSHeapSize / 1048576).toFixed(2)} MB`,
            limit: `${(memory.jsHeapSizeLimit / 1048576).toFixed(2)} MB`
        });
    }

    /**
     * Enables performance monitoring.
     */
    enable() {
        this.enabled = true;
        config.set('debug.enablePerformanceMonitor', true);
        logger.info('Performance monitoring enabled.');
    }

    /**
     * Disables performance monitoring.
     */
    disable() {
        this.enabled = false;
        config.set('debug.enablePerformanceMonitor', false);
        logger.info('Performance monitoring disabled.');
    }
}

// Create a singleton instance.
const performanceMonitor = new PerformanceMonitor();

// Record page load time once the window has loaded.
$(window).on('load', () => {
    performanceMonitor.recordPageLoad();
});
