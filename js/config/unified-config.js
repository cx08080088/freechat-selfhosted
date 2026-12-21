/**
 * Unified Configuration Management - Frontend Version
 * Centralizes all frontend configuration, loading from the server with a fallback to defaults.
 */
class UnifiedConfigFrontend {
    constructor() {
        this.config = {};
        this.isReady = false;
        this.initPromise = this.loadConfig();
    }

    /**
     * Loads configuration with the priority: Server-provided > Defaults.
     */
    async loadConfig() {
        try {
            logger.info('📋 Loading frontend configuration...');
            const serverConfig = await this.loadServerConfig();
            const defaultConfig = this.getDefaultConfig();

            // Deep merge defaults into the final config first
            this.config = this.mergeConfig({}, defaultConfig);
            // Then merge the server config over the defaults
            this.mergeConfig(this.config, serverConfig);
            
            this.validateConfig();
            logger.info('✅ Frontend configuration loaded successfully.');

        } catch (error) {
            logger.error(`❌ Configuration loading failed: ${error.message}. Using default values.`);
            this.config = this.getDefaultConfig();
        } finally {
            this.isReady = true;
        }
    }

    /**
     * Waits for the configuration to be fully loaded.
     * @returns {Promise<UnifiedConfigFrontend>} The initialized instance.
     */
    async waitForReady() {
        await this.initPromise;
        return this;
    }

    /**
     * Loads configuration provided by the server.
     * @private
     * @returns {Promise<object>} The server-provided configuration.
     */
    async loadServerConfig() {
        // Check for a global config object injected by the server script
        if (window.AppConfig) {
            logger.debug('Found server-injected configuration (window.AppConfig).');
            return window.AppConfig;
        }
        
        // Fallback to fetching the config from the JSON endpoint
        try {
            // 使用 urlHelper 动态获取配置文件URL（基于当前请求地址）
            const configUrl = window.urlHelper 
                ? window.urlHelper.getConfigUrl('frontend.json')
                : '/config/frontend.json'; // 降级方案
            
            logger.debug(`Fetching configuration from ${configUrl}...`);
            const response = await fetch(configUrl);
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }
            return await response.json();
        } catch (error) {
            throw new Error(`Failed to fetch server configuration: ${error.message}`);
        }
    }

    /**
     * Gets the default configuration object.
     * @private
     * @returns {object} The default configuration.
     */
    getDefaultConfig() {
        const isProduction = !/localhost|127\.0\.0\.1/.test(window.location.hostname);
        const serverUrl = isProduction ? window.location.origin : 'http://localhost:3000';

        return {
            serverUrl: serverUrl,
            socketConfig: {
                path: '/socket.io',
                reconnection: true,
                reconnectionAttempts: 10
            },
            ui: {
                messageMaxLength: 500,
                toastDuration: 3000
            },
            message: {
                maxHistoryMessages: 100,
                enableSound: true
            },
            debug: {
                logLevel: isProduction ? 2 : 3, // WARN in prod, INFO in dev
                enablePerformanceMonitor: false
            }
        };
    }

    /**
     * Deeply merges a source object into a target object.
     * @private
     */
    mergeConfig(target, source) {
        for (const key in source) {
            if (Object.prototype.hasOwnProperty.call(source, key)) {
                if (source[key] instanceof Object && !Array.isArray(source[key])) {
                    if (!target[key]) {
                        Object.assign(target, { [key]: {} });
                    }
                    this.mergeConfig(target[key], source[key]);
                } else {
                    Object.assign(target, { [key]: source[key] });
                }
            }
        }
        return target;
    }

    /**
     * Validates the final loaded configuration.
     * @private
     */
    validateConfig() {
        if (!this.config.serverUrl) {
            throw new Error('Server URL is missing in the final configuration.');
        }
        try {
            new URL(this.config.serverUrl);
        } catch (error) {
            throw new Error(`Invalid server URL format: ${this.config.serverUrl}`);
        }
        logger.debug('✅ Configuration validated successfully.');
    }

    /**
     * Gets a configuration value using a dot-notation path.
     * @param {string} path - The path to the value (e.g., 'ui.toastDuration').
     * @param {*} [defaultValue] - A default value to return if the path is not found.
     * @returns {*} The configuration value.
     */
    get(path, defaultValue) {
        return path.split('.').reduce((acc, key) => (acc && acc[key] !== undefined) ? acc[key] : defaultValue, this.config);
    }

    /**
     * Sets a configuration value using a dot-notation path and saves it to localStorage.
     * @param {string} path - The path to the value.
     * @param {*} value - The value to set.
     */
    set(path, value) {
        const keys = path.split('.');
        let current = this.config;
        for (let i = 0; i < keys.length - 1; i++) {
            const key = keys[i];
            if (typeof current[key] !== 'object' || current[key] === null) {
                current[key] = {};
            }
            current = current[key];
        }
        current[keys[keys.length - 1]] = value;
        this.saveToLocalStorage();
    }

    /**
     * Saves user-configurable settings to localStorage.
     */
    saveToLocalStorage() {
        try {
            const configToSave = {
                ui: this.config.ui,
                message: this.config.message,
                debug: this.config.debug
            };
            localStorage.setItem('appConfig', JSON.stringify(configToSave));
        } catch (error) {
            logger.error('Failed to save configuration to localStorage:', error);
        }
    }
    
    // --- Specific Getter Methods for Convenience ---

    getServerUrl() { return this.get('serverUrl'); }
    getSocketConfig() { return this.get('socketConfig'); }
    getUiConfig() { return this.get('ui'); }
    getMessageConfig() { return this.get('message'); }
    getDebugConfig() { return this.get('debug'); }
}

// Create and export a singleton instance.
const unifiedConfig = new UnifiedConfigFrontend();
window.UnifiedConfig = unifiedConfig;