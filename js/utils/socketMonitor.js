/**
 * Socket Connection Monitor and Diagnostic Tool
 * Provides real-time monitoring and basic diagnostics for the socket connection.
 */
class SocketMonitor {
    constructor(socketConnection) {
        if (!socketConnection) {
            throw new Error("SocketMonitor requires a SocketConnection instance.");
        }
        this.socketConnection = socketConnection;
        this.isMonitoring = false;
        this.monitoringInterval = null;
        this.metrics = this._getInitialMetrics();

        this.initialize();
    }

    /**
     * Initializes the monitor by binding to socket events.
     */
    initialize() {
        this.bindSocketEvents();
        logger.info('🔍 Socket Monitor initialized.');
    }

    /**
     * Binds listeners to the core socket connection events.
     */
    bindSocketEvents() {
        const sc = this.socketConnection;
        sc.on('connect', () => this.recordEvent('connect'));
        sc.on('disconnect', (reason) => this.recordEvent('disconnect', { reason }));
        sc.on('reconnect', (attempt) => this.recordEvent('reconnect', { attempt }));
        sc.on('connect_error', (error) => this.recordEvent('error', { type: 'connect', error }));
        sc.on('reconnect_error', (error) => this.recordEvent('error', { type: 'reconnect', error }));

        // We can listen to the global event bus for message events
        // instead of monkey-patching the socket connection.
        if (typeof eventBus !== 'undefined') {
            eventBus.on('message:sent', (data) => this.recordEvent('message_sent', data));
            eventBus.on('message:received', (data) => this.recordEvent('message_received', data));
            eventBus.on('message:failed', (data) => this.recordEvent('message_failed', data));
        }
    }

    /**
     * Starts the periodic collection of metrics.
     */
    start() {
        if (this.isMonitoring) return;
        this.isMonitoring = true;
        
        // Collect metrics every 30 seconds.
        this.monitoringInterval = setInterval(() => {
            this.collectMetrics();
        }, 30000);

        logger.info('📊 Socket performance monitoring started.');
    }

    /**
     * Stops the periodic collection of metrics.
     */
    stop() {
        if (this.monitoringInterval) {
            clearInterval(this.monitoringInterval);
            this.monitoringInterval = null;
        }
        this.isMonitoring = false;
        logger.info('⏹️ Socket performance monitoring stopped.');
    }

    /**
     * Records a generic event and updates the metrics.
     * @param {string} type - The type of event.
     * @param {object} [data={}] - Additional data about the event.
     */
    recordEvent(type, data = {}) {
        switch (type) {
            case 'connect':
                this.metrics.connections.successful++;
                break;
            case 'reconnect':
                this.metrics.connections.reconnections++;
                break;
            case 'error':
                this.metrics.errors.total++;
                logger.warn(`📊 Recorded socket error: ${data.type}`, data.error);
                break;
            case 'message_sent':
                this.metrics.messages.sent++;
                break;
            case 'message_received':
                this.metrics.messages.received++;
                break;
            case 'message_failed':
                this.metrics.messages.failed++;
                break;
        }
    }

    /**
     * Collects metrics from the associated socketConnection instance.
     */
    collectMetrics() {
        const stats = this.socketConnection.getConnectionStats();
        if (stats) {
            this.metrics.connections.total = stats.totalConnections;
            this.metrics.connections.failed = stats.failedConnections;
            this.metrics.messages.queued = stats.pendingMessages;
        }
        logger.debug('📊 Collected performance metrics.');
    }

    /**
     * Generates and returns a snapshot of the current metrics.
     * @returns {object} The current metrics report.
     */
    getReport() {
        // Ensure latest metrics are collected before reporting.
        this.collectMetrics(); 
        
        const uptime = this.socketConnection.lastConnectionTime 
            ? Date.now() - this.socketConnection.lastConnectionTime.getTime() 
            : 0;
            
        return {
            timestamp: Date.now(),
            uptime: this.formatDuration(uptime),
            connectionStatus: this.socketConnection.isSocketConnected() ? 'connected' : 'disconnected',
            ...this.metrics
        };
    }
    
    /**
     * Prints a formatted report to the console.
     */
    printReport() {
        console.group("Socket Monitor Report");
        console.table(this.getReport());
        console.groupEnd();
    }

    /**
     * Resets all collected metrics to their initial state.
     */
    reset() {
        this.metrics = this._getInitialMetrics();
        logger.info('📊 Socket monitor data has been reset.');
    }

    /**
     * Returns the initial structure for the metrics object.
     * @private
     */
    _getInitialMetrics() {
        return {
            connections: { total: 0, successful: 0, failed: 0, reconnections: 0 },
            messages: { sent: 0, received: 0, failed: 0, queued: 0 },
            errors: { total: 0 }
        };
    }

    /**
     * Formats a duration in milliseconds to a human-readable string.
     * @param {number} ms - The duration in milliseconds.
     * @returns {string} The formatted duration.
     */
    formatDuration(ms) {
        if (ms < 0) ms = 0;
        const seconds = Math.floor(ms / 1000);
        const minutes = Math.floor(seconds / 60);
        const hours = Math.floor(minutes / 60);
        
        if (hours > 0) return `${hours}h ${minutes % 60}m`;
        if (minutes > 0) return `${minutes}m ${seconds % 60}s`;
        return `${seconds}s`;
    }
    
    /**
     * Destroys the monitor and cleans up resources.
     */
    destroy() {
        this.stop();
        // Unbind listeners if the event bus provides a mechanism to do so.
        logger.info('📊 Socket Monitor destroyed.');
    }
}

// Singleton factory pattern
let socketMonitor = null;

function getSocketMonitor(socketConnection) {
    if (!socketMonitor && socketConnection) {
        socketMonitor = new SocketMonitor(socketConnection);
    }
    return socketMonitor;
}

if (typeof window !== 'undefined') {
    window.getSocketMonitor = getSocketMonitor;
}