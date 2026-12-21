/**
 * Socket.IO Connection Manager
 * Handles the creation, configuration, and state management of the WebSocket connection.
 * This class wraps the Socket.IO client to provide a stable, auto-reconnecting connection.
 */
class SocketConnection {
    constructor() {
        this.socket = null;
        this.isConnected = false;
        this.isInitializing = false;
        this.pendingMessages = []; // A queue for messages to be sent upon reconnection.
        this.connectionStats = {
            totalConnections: 0,
            successfulConnections: 0,
            failedConnections: 0,
            totalReconnects: 0
        };
        this.reconnectAttempts = 0;
        
        // Simplified config cache
        this.cachedConfig = null;
        this.configLoadTime = 0;
        this.configCacheTTL = 5 * 60 * 1000; // 5 minutes
    }

    /**
     * Initializes the Socket.IO connection.
     * @param {string} [url=null] - The server URL. If not provided, it's loaded from the config.
     * @returns {Promise<Socket>} A promise that resolves with the Socket.IO instance.
     */
    async initialize(url = null) {
        if (this.isInitializing) {
            logger.warn('Socket connection is already being initialized, waiting...');
            return this.waitForInitialization();
        }
        if (this.socket && this.isConnected) {
            logger.debug('A valid socket connection already exists.');
            return this.socket;
        }
        
        this.isInitializing = true;
        
        try {
            const { serverUrl, socketConfig } = await this.loadConfiguration(url);
            
            if (!this.validateUrl(serverUrl)) {
                throw new Error(`Invalid server URL: ${serverUrl}`);
            }

            // If a socket instance exists, disconnect it before creating a new one.
            if (this.socket) {
                this.socket.disconnect();
                this.socket = null;
            }
            
            logger.info(`🔌 Creating new Socket.IO connection to: ${serverUrl}`);
            
            this.socket = io(serverUrl, socketConfig);
            
            // Mark the socket as 'protected' to prevent other modules from unbinding core events.
            this.socket._eventsProtected = true;

            this.bindCoreEvents();
            
            await this.waitForConnection();
            
            this.connectionStats.totalConnections++;
            return this.socket;

        } catch (error) {
            this.connectionStats.failedConnections++;
            logger.error('❌ Socket initialization failed:', error);
            throw error; // Re-throw the error to be handled by the caller.
        } finally {
            this.isInitializing = false;
        }
    }

    /**
     * Waits for initialization to complete.
     * @returns {Promise<Socket>}
     */
    async waitForInitialization() {
        while (this.isInitializing) {
            await new Promise(resolve => setTimeout(resolve, 100));
        }
        return this.socket;
    }
    
    /**
     * Loads the connection configuration from cache, a config loader, or falls back to defaults.
     * @param {string|null} url - An optional URL to override the configuration.
     * @returns {Promise<{serverUrl: string, socketConfig: object}>}
     */
    async loadConfiguration(url) {
        if (url) {
            return { serverUrl: url, socketConfig: this.getOptimizedSocketConfig() };
        }

        if (this.cachedConfig && Date.now() - this.configLoadTime < this.configCacheTTL) {
            logger.debug('Using cached socket configuration.');
            return this.cachedConfig;
        }

        // 优先使用 URL Helper 工具获取动态地址
        if (typeof urlHelper !== 'undefined') {
            const dynamicUrl = urlHelper.getBaseUrl();
            logger.info('Using dynamic URL from URL Helper:', dynamicUrl);
            const config = {
                serverUrl: dynamicUrl,
                socketConfig: this.getOptimizedSocketConfig()
            };
            this.cachedConfig = config;
            this.configLoadTime = Date.now();
            return config;
        }
        
        // 备用：使用 configLoader
        if (typeof configLoader !== 'undefined') {
            try {
                await configLoader.load();
                const config = {
                    serverUrl: configLoader.getServerUrl(),
                    socketConfig: configLoader.getSocketConfig()
                };
                this.cachedConfig = config;
                this.configLoadTime = Date.now();
                logger.info('Loaded server configuration:', config.serverUrl);
                return config;
            } catch (error) {
                logger.error('Failed to load configuration, falling back to default.', error);
            }
        }
        
        // 最终备用配置
        const fallbackUrl = window.location.origin || 'http://localhost:3000';
        logger.warn(`URL Helper and configLoader not available. Using fallback URL: ${fallbackUrl}`);
        return {
            serverUrl: fallbackUrl,
            socketConfig: this.getOptimizedSocketConfig()
        };
    }

    /**
     * Provides an optimized default configuration for Socket.IO.
     * Relies on Socket.IO's robust reconnection logic.
     * @returns {object} A Socket.IO configuration object.
     */
    getOptimizedSocketConfig() {
        return {
            path: '/socket.io',
            reconnection: true,
            reconnectionDelay: 1000,
            reconnectionDelayMax: 10000, // Max delay of 10 seconds
            reconnectionAttempts: 10,
            transports: ['websocket', 'polling'], // Prefer WebSocket
            timeout: 20000,
            upgrade: true,
            forceNew: false, // Allow reusing connections
            pingInterval: 25000,
            pingTimeout: 20000,
            maxHttpBufferSize: 1e8, // 100MB
            compression: true,
            autoConnect: true,
        };
    }

    /**
     * Waits for a successful connection.
     * @returns {Promise<void>}
     */
    waitForConnection() {
        return new Promise((resolve, reject) => {
            if (!this.socket) return reject(new Error('Socket instance does not exist.'));
            if (this.socket.connected) return resolve();

            const timeout = this.socket.io.opts.timeout || 10000; // Default 10 seconds
            const timeoutId = setTimeout(() => {
                reject(new Error(`Socket connection timed out (${timeout}ms)`));
                this.socket.off('connect', onConnect);
                this.socket.off('connect_error', onError);
            }, timeout);

            const onConnect = () => {
                clearTimeout(timeoutId);
                this.socket.off('connect_error', onError);
                resolve();
            };

            const onError = (error) => {
                clearTimeout(timeoutId);
                this.socket.off('connect', onConnect);
                reject(error);
            };

            this.socket.once('connect', onConnect);
            this.socket.once('connect_error', onError);
        });
    }

    /**
     * Binds the core lifecycle events to the socket instance.
     */
    bindCoreEvents() {
        if (!this.socket) return;
        
        logger.info('📡 Binding core socket lifecycle events...');

        this.socket.on('connect', () => {
            this.isConnected = true;
            this.connectionStats.successfulConnections++;
            this.updateConnectionStatus('Connected', 'green');
            logger.info('✅ Socket connected successfully. ID:', this.socket.id);
            this.onConnected();
        });

        this.socket.on('disconnect', (reason) => {
            this.isConnected = false;
            this.updateConnectionStatus('Disconnected', 'orange');
            logger.warn(`Socket disconnected. Reason: ${reason}`);
            this.emitEvent('connection:disconnect', reason);
        });

        this.socket.on('connect_error', (error) => {
            this.isConnected = false;
            this.updateConnectionStatus('Connection Failed', 'red');
            logger.error('Socket connection error:', error);
            this.emitEvent('connection:error', error);
        });

        this.socket.on('reconnect', (attemptNumber) => {
            this.isConnected = true;
            this.connectionStats.totalReconnects++;
            // reset reconnect attempts on successful reconnect
            this.reconnectAttempts = 0;
            this.updateConnectionStatus('Reconnected', 'green');
            logger.info(`Socket reconnected after ${attemptNumber} attempt(s).`);
            this.onConnected();
            this.emitEvent('connection:reconnect', attemptNumber);
        });
        // Track reconnect attempts
        this.socket.on('reconnect_attempt', (attemptNumber) => {
            this.reconnectAttempts = attemptNumber;
            logger.debug(`Socket reconnect attempt #${attemptNumber}`);
            this.emitEvent('connection:reconnect_attempt', attemptNumber);
        });
        
        this.socket.on('reconnect_failed', () => {
            this.isConnected = false;
            this.updateConnectionStatus('Reconnection Failed', 'red');
            logger.error('Socket failed to reconnect after maximum attempts.');
            this.emitEvent('connection:reconnect_failed');
        });
        
        // Generic error handler
        this.socket.on('error', (error) => {
            logger.error('A socket error occurred:', error);
        });
    }

    /**
     * Returns connection statistics useful for monitoring and diagnostics.
     * @returns {object}
     */
    getConnectionStats() {
        return {
            totalConnections: this.connectionStats.totalConnections,
            successfulConnections: this.connectionStats.successfulConnections,
            failedConnections: this.connectionStats.failedConnections,
            totalReconnects: this.connectionStats.totalReconnects,
            pendingMessages: Array.isArray(this.pendingMessages) ? this.pendingMessages.length : 0,
            currentStatus: this.isSocketConnected() ? 'connected' : 'disconnected'
        };
    }

    /**
     * Returns the number of recent reconnect attempts.
     */
    getReconnectAttempts() {
        return this.reconnectAttempts || 0;
    }

    /**
     * Force a reconnect attempt. This will disconnect and then try to reconnect.
     */
    forceReconnect() {
        if (this.socket) {
            try {
                logger.info('Forcing socket reconnect...');
                // Disconnect then reconnect after a short delay to allow socket to clean up
                this.socket.disconnect();
                setTimeout(() => {
                    try {
                        if (this.socket && typeof this.socket.connect === 'function') {
                            this.socket.connect();
                        }
                    } catch (err) {
                        logger.error('Error while forcing reconnect:', err);
                    }
                }, 500);
            } catch (err) {
                logger.error('forceReconnect failed:', err);
            }
        } else {
            // No socket instance — try initializing a new one
            this.initialize().catch(err => logger.error('forceReconnect initialize failed:', err));
        }
    }

    /**
     * Handles tasks that need to run upon a successful connection or reconnection.
     */
    onConnected() {
        this.emitEvent('connection:connected');
        
        // Send user's online status
        if (typeof storageUtil !== 'undefined') {
            const user = storageUtil.getObj('user');
            if (user) this.emit('online_user', user);
        }
        
        // Send any messages that were queued while offline
        this.flushPendingMessages();
    }

    /**
     * Sends all messages that were queued while the socket was disconnected.
     */
    flushPendingMessages() {
        if (this.pendingMessages.length === 0) return;

        logger.info(`Sending ${this.pendingMessages.length} queued message(s)...`);
        
        // Process messages with retry limit
        const messagesToProcess = [...this.pendingMessages];
        this.pendingMessages = [];
        
        messagesToProcess.forEach((message) => {
            // Add retry count if not present
            if (!message.retryCount) {
                message.retryCount = 0;
            }
            
            // Skip messages that have exceeded retry limit
            if (message.retryCount >= 3) {
                logger.warn(`Message ${message.event} exceeded retry limit, discarding`);
                return;
            }
            
            const success = this.emit(message.event, message.data);
            if (!success) {
                // Increment retry count and re-queue
                message.retryCount++;
                message.lastRetryTime = Date.now();
                this.pendingMessages.push(message);
                logger.warn(`Message ${message.event} failed to send, re-queued (attempt ${message.retryCount}/3)`);
            }
        });
        
        logger.info('Message queue flushed.');
    }
    
    /**
     * Sends an event and data to the server.
     * @param {string} event - The name of the event.
     * @param {*} data - The data to send.
     */
    emit(event, data) {
        if (this.socket && this.isConnected) {
            try {
                this.socket.emit(event, data);
                logger.debug(`📤 Sent socket message: ${event}`);
                return true;
            } catch (error) {
                logger.error(`Failed to send socket message: ${event}`, error);
                return false;
            }
        } else {
            logger.warn(`Socket not connected. Queuing message: ${event}`);
            this.pendingMessages.push({ event, data });
            return false;
        }
    }

    /**
     * Binds a callback to a socket event.
     * @param {string} event - The name of the event.
     * @param {Function} callback - The callback function.
     */
    on(event, callback) {
        if (this.socket) {
            this.socket.on(event, callback);
        }
    }

    /**
     * Binds a one-time callback to a socket event.
     * @param {string} event - The name of the event.
     * @param {Function} callback - The callback function.
     */
    once(event, callback) {
        if (this.socket) {
            this.socket.once(event, callback);
        }
    }
    
    /**
     * Removes an event listener.
     * @param {string} event - The name of the event.
     * @param {Function} [callback] - The specific callback to remove. If omitted, all listeners for the event are removed.
     */
    off(event, callback) {
        if (this.socket) {
            this.socket.off(event, callback);
        }
    }

    /**
     * Disconnects the socket.
     */
    disconnect() {
        if (this.socket) {
            this.socket.disconnect();
            logger.info('🔌 Socket connection manually disconnected.');
        }
    }

    /**
     * Attempts to reconnect the socket.
     */
    reconnect() {
        if (this.socket && !this.isConnected) {
            logger.info('🔄 Attempting to manually reconnect socket...');
            this.socket.connect();
        }
    }
    
    /**
     * Validates a URL.
     * @param {string} url - The URL to validate.
     * @returns {boolean} True if the URL is valid.
     */
    validateUrl(url) {
        try {
            const parsedUrl = new URL(url);
            return ['http:', 'https:'].includes(parsedUrl.protocol);
        } catch (e) {
            return false;
        }
    }
    
    /**
     * Updates the connection status display in the UI.
     * @param {string} text - The status text.
     * @param {string} color - The color for the text.
     */
    updateConnectionStatus(text, color) {
        const $status = $('#connection-status');
        if ($status.length) {
            $status.text(text).css('color', color);
        }
    }

    /**
     * Emits an event through the global event bus if available.
     * @param {string} event - The event name.
     * @param {*} [data] - The event data.
     */
    emitEvent(event, data = null) {
        if (typeof eventBus !== 'undefined') {
            eventBus.emit(event, data);
        }
    }
    
    /**
     * Called when a message is received via the socket.
     * This method can be used for message statistics or logging.
     * @param {string} messageType - The type of message received (e.g., 'personal', 'broadcast').
     */
    onMessageReceived(messageType) {
        logger.debug(`Message received via socket: ${messageType}`);
        // This method can be extended to track message statistics,
        // trigger events, or handle message-specific logic.
        this.emitEvent('message:received', { type: messageType, timestamp: Date.now() });
    }

    /**
     * Returns the underlying Socket.IO client instance.
     * @returns {Socket|null}
     */
    getSocket() {
        return this.socket;
    }

    /**
     * Checks if the socket is currently connected.
     * @returns {boolean}
     */
    isSocketConnected() {
        return this.isConnected && this.socket && this.socket.connected;
    }
    
    /**
     * Destroys the connection manager instance and cleans up resources.
     */
    destroy() {
        logger.info('Destroying SocketConnection instance...');
        if (this.socket) {
            this.socket.disconnect();
            this.socket = null;
        }
        this.pendingMessages = [];
        this.isConnected = false;
        this.isInitializing = false;
        this.cachedConfig = null;
        logger.info('SocketConnection destroyed.');
    }
}

// Create a singleton instance
const socketConnection = new SocketConnection();

// Register with the page cleanup coordinator to ensure graceful shutdown.
// A high priority number ensures it runs last.
function registerSocketCleanup() {
    if (typeof pageCleanupCoordinator !== 'undefined') {
        pageCleanupCoordinator.registerCleanupTask('SocketConnection', () => {
            if (socketConnection) {
                socketConnection.destroy();
            }
        }, 999); 
    }
}

// 立即尝试注册，如果失败则等待
registerSocketCleanup();
if (typeof pageCleanupCoordinator === 'undefined') {
    // 如果协调器还未加载，等待一段时间后再试
    setTimeout(registerSocketCleanup, 100);
}

// Export to the global scope for accessibility by other modules.
if (typeof window !== 'undefined') {
    window.connection = socketConnection;
    window.socketConnection = socketConnection;
}
