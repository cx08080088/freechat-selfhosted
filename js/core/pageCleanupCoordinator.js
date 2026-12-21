/**
 * Page Cleanup Coordinator
 * Manages the order of resource cleanup during page unload, ensuring that
 * the Socket.IO connection is terminated last.
 */
class PageCleanupCoordinator {
    constructor() {
        this.cleanupTasks = [];
        this.socketCleanupTask = null; // Dedicated property for the socket task
        this.isCleanupInProgress = false;
        logger.info('Page Cleanup Coordinator initialized.');
    }

    /**
     * Registers a cleanup task.
     * @param {string} name - The name of the task for logging.
     * @param {Function} task - The cleanup function to execute.
     * @param {number} [priority=10] - A lower number indicates higher priority (executes earlier).
     */
    registerCleanupTask(name, task, priority = 10) {
        // A special name to identify the socket task, making it less brittle.
        if (name === 'SocketConnection') {
            this.socketCleanupTask = { name, task };
        } else {
            this.cleanupTasks.push({ name, task, priority });
        }
        logger.debug(`Registered cleanup task: ${name} (Priority: ${priority})`);
    }

    /**
     * Executes all registered cleanup tasks in order of priority.
     * This is designed to be called from the 'pagehide' event.
     */
    executeCleanup() {
        if (this.isCleanupInProgress) {
            logger.warn('Cleanup is already in progress, skipping duplicate execution.');
            return;
        }
        this.isCleanupInProgress = true;
        logger.info('Starting page cleanup tasks...');

        // Sort tasks by priority (lower number = higher priority)
        const sortedTasks = this.cleanupTasks.sort((a, b) => a.priority - b.priority);

        // Execute all non-socket tasks first
        for (const taskInfo of sortedTasks) {
            try {
                logger.info(`Executing cleanup task: ${taskInfo.name}`);
                taskInfo.task(); // These tasks should be synchronous
            } catch (error) {
                logger.error(`Cleanup task "${taskInfo.name}" failed:`, error);
            }
        }

        // Execute the socket cleanup task last
        if (this.socketCleanupTask) {
            try {
                logger.info(`Executing final cleanup task: ${this.socketCleanupTask.name}`);
                this.socketCleanupTask.task();
            } catch (error) {
                logger.error(`Socket cleanup task failed:`, error);
            }
        }

        logger.info('All page cleanup tasks have been executed.');
    }

    /**
     * Returns a sorted list of registered tasks.
     * @returns {Array<object>} The list of tasks.
     */
    getTasks() {
        const allTasks = this.cleanupTasks.slice();
        
        // Include socket cleanup task if it exists
        if (this.socketCleanupTask) {
            allTasks.push({
                ...this.socketCleanupTask,
                priority: 999 // Socket connection should always have highest priority (executed last)
            });
        }
        
        return allTasks.sort((a, b) => a.priority - b.priority);
    }
}

// Create a singleton instance
const pageCleanupCoordinator = new PageCleanupCoordinator();

/**
 * Attaches the cleanup handler to the appropriate page lifecycle event.
 * 'pagehide' is the most reliable event for end-of-session cleanup.
 * 'beforeunload' is used as a fallback but is less reliable for cleanup actions.
 */
window.addEventListener('pagehide', (event) => {
    // The 'persisted' property is false if the page is not being cached for bfcache.
    if (!event.persisted) {
        logger.info("'pagehide' event triggered. Initiating coordinated cleanup.");
        pageCleanupCoordinator.executeCleanup();
    }
}, { capture: true });


// Export the instance for global access
if (typeof window !== 'undefined') {
    window.pageCleanupCoordinator = pageCleanupCoordinator;
}