/**
 * Unified Configuration Loader (Client-Side)
 * 
 * NOTE: This class is a backward-compatibility layer. It fetches configuration
 * from the `window.UnifiedConfig` object (provided by the server) and transforms
 * it into an older format that other client-side modules expect.
 * The dead code for parsing XML has been removed.
 */
class ConfigLoader {
    constructor() {
        this.config = null;
        this.readyPromise = this.load();
        logger.info('📋 Unified Config Loader initialized.');
    }

    /**
     * Loads the configuration from the global `window.UnifiedConfig` object.
     * @returns {Promise<object>} A promise that resolves with the loaded configuration.
     */
    async load() {
        if (this.config) {
            logger.debug('Configuration already loaded, using cache.');
            return this.config;
        }

        try {
            logger.info('📋 Loading unified configuration...');
            
            if (!window.UnifiedConfig) {
                // Wait a short period for the config script to load.
                await new Promise(resolve => setTimeout(resolve, 200));
                if (!window.UnifiedConfig) throw new Error('UnifiedConfig system not found on window.');
            }
            
            // The UnifiedConfig object might have its own async initialization.
            const unifiedConfig = await window.UnifiedConfig.waitForReady();
            
            // Transform the new config format to the old format for backward compatibility.
            const serverUrl = unifiedConfig.getServerUrl();
            const urlObj = new URL(serverUrl);
            
            this.config = {
                host: urlObj.hostname,
                port: parseInt(urlObj.port) || (urlObj.protocol === 'https:' ? 443 : 80),
                protocol: urlObj.protocol.replace(':', ''),
                socket: {
                    ...unifiedConfig.getSocketConfig(),
                    secure: urlObj.protocol === 'https:'
                }
            };
            
            logger.info('✅ Unified configuration loaded and transformed successfully.');
            return this.config;

        } catch (error) {
            logger.error(`❌ Failed to load unified configuration: ${error.message}`);
            logger.warn('⚠️ Falling back to default local development configuration.');
            this.config = this.getDefaultConfig();
            return this.config;
        }
    }

    /**
     * Gets the full server URL.
     * @returns {string} The server URL.
     */
    getServerUrl() {
        if (!this.config) {
            logger.warn('Config not loaded, returning default server URL.');
            const defaultConfig = this.getDefaultConfig();
            return `${defaultConfig.protocol}://${defaultConfig.host}:${defaultConfig.port}`;
        }
        return `${this.config.protocol}://${this.config.host}:${this.config.port}`;
    }

    /**
     * Gets the Socket.IO configuration.
     * @returns {object} The Socket.IO config object.
     */
    getSocketConfig() {
        if (!this.config) {
            logger.warn('Config not loaded, returning default socket config.');
            return this.getDefaultSocketConfig();
        }
        return this.config.socket;
    }

    /**
     * Provides a default configuration for local development as a fallback.
     * @returns {object} A default configuration object.
     */
    getDefaultConfig() {
        return {
            host: 'localhost',
            port: 3000,
            protocol: 'http',
            socket: this.getDefaultSocketConfig()
        };
    }

    /**
     * Provides a default Socket.IO configuration.
     * @returns {object} A default Socket.IO configuration object.
     */
    getDefaultSocketConfig() {
        return {
            path: '/socket.io',
            reconnection: true,
            reconnectionDelay: 1000,
            reconnectionDelayMax: 10000,
            reconnectionAttempts: 10,
            timeout: 20000,
            transports: ['websocket', 'polling'],
            secure: window.location.protocol === 'https:'
        };
    }

    /**
     * Returns the loaded configuration object.
     * @returns {object} The configuration object.
     */
    getConfig() {
        return this.config || this.getDefaultConfig();
    }
}

// Create a singleton instance.
const configLoader = new ConfigLoader();
