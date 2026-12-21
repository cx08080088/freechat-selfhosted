/**
 * Event Bus
 * Used for decoupled communication between modules.
 */
class EventBus {
    constructor() {
        this.events = new Map();
    }

    /**
     * Subscribes to an event.
     * @param {string} event - The name of the event.
     * @param {Function} handler - The event handler function.
     * @returns {Function} A function to unsubscribe.
     */
    on(event, handler) {
        if (!this.events.has(event)) {
            this.events.set(event, new Set());
        }
        this.events.get(event).add(handler);

        // Return an unsubscribe function
        return () => this.off(event, handler);
    }

    /**
     * Subscribes to an event for a single time.
     * @param {string} event - The name of the event.
     * @param {Function} handler - The event handler function.
     */
    once(event, handler) {
        const wrapper = (...args) => {
            handler(...args);
            this.off(event, wrapper);
        };
        this.on(event, wrapper);
    }

    /**
     * Unsubscribes from an event.
     * @param {string} event - The name of the event.
     * @param {Function} handler - The event handler function to remove.
     */
    off(event, handler) {
        if (this.events.has(event)) {
            const handlers = this.events.get(event);
            handlers.delete(handler);
            if (handlers.size === 0) {
                this.events.delete(event);
            }
        }
    }

    /**
     * Publishes (emits) an event.
     * @param {string} event - The name of the event.
     * @param {*} data - The data to pass to the event handlers.
     */
    emit(event, data) {
        if (this.events.has(event)) {
            this.events.get(event).forEach(handler => {
                try {
                    handler(data);
                } catch (error) {
                    // Assuming a global 'logger' object exists.
                    logger.error(`Event handler error for "${event}":`, error);
                }
            });
        }
    }

    /**
     * Clears all event listeners.
     */
    clear() {
        this.events.clear();
    }

    /**
     * Gets the number of listeners for a specific event.
     * @param {string} event - The name of the event.
     * @returns {number} The number of listeners.
     */
    getListenerCount(event) {
        return this.events.has(event) ? this.events.get(event).size : 0;
    }
}

// Create a singleton instance.
const eventBus = new EventBus();

// Export to the global scope for easy access.
if (typeof window !== 'undefined') {
    window.eventBus = eventBus;
}
