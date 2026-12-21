/**
 * Message Persistence Module
 * Handles message storage, cleanup, and persistence operations.
 * Extracted from MessageManager to follow Single Responsibility Principle.
 */
class MessagePersistence {
    constructor() {
        this.maxHistoryLength = config.get('message.maxHistoryMessages', 100);
        this.storageCleanupInterval = null;
        this.aggressiveCleanupThreshold = 0.8; // 80% of storage quota
    }

    /**
     * Initialize message persistence system
     */
    initialize() {
        this.startPeriodicCleanup();
        this.monitorStorageUsage();
        logger.info('Message persistence initialized');
    }

    /**
     * Save messages to localStorage
     */
    saveMessagesToStorage(chatHistory) {
        try {
            // Create cleaned message history, removing large file data to save storage space
            const cleanedChatHistory = this._cleanMessagesForStorage(chatHistory);
            
            storageUtil.setObj('chatHistory', cleanedChatHistory);
            logger.debug('Messages saved to storage successfully');
        } catch (error) {
            logger.error('Failed to save messages to storage:', error);
            // If storage is full, trigger aggressive cleanup
            if (error.name === 'QuotaExceededError') {
                this.performAggressiveCleanup(chatHistory);
            }
        }
    }

    /**
     * Load persisted messages from localStorage
     */
    loadPersistedMessages() {
        try {
            const chatHistory = storageUtil.getObj('chatHistory') || {};
            logger.info('Loaded persisted messages from storage');
            return chatHistory;
        } catch (error) {
            logger.error('Failed to load persisted messages:', error);
            return {};
        }
    }

    /**
     * Clean messages for storage by removing large binary data
     * @param {object} messageObj - Message object to clean
     * @returns {object} Cleaned message object
     */
    _cleanMessagesForStorage(messageObj) {
        if (!messageObj) return messageObj;
        
        const cleaned = { ...messageObj };
        
        // Remove large file data from storage but keep metadata
        if (cleaned.fileData && cleaned.fileData.length > 100000) { // 100KB threshold
            cleaned.fileData = '[FILE_DATA_TOO_LARGE]';
            cleaned.fileRemovedForStorage = true;
        }
        
        // Clean nested message arrays
        if (cleaned.messages && Array.isArray(cleaned.messages)) {
            cleaned.messages = cleaned.messages.map(msg => this._cleanMessagesForStorage(msg));
        }
        
        return cleaned;
    }

    /**
     * Start periodic cleanup of old messages
     */
    startPeriodicCleanup() {
        this.storageCleanupInterval = setInterval(() => {
            this.performCleanup();
        }, 5 * 60 * 1000); // Every 5 minutes
        
        logger.info('Started periodic message cleanup');
    }

    /**
     * Perform routine cleanup of old messages
     */
    performCleanup(chatHistory) {
        try {
            let totalCleaned = 0;
            
            Object.keys(chatHistory).forEach(userName => {
                const messages = chatHistory[userName];
                if (Array.isArray(messages) && messages.length > this.maxHistoryLength) {
                    const excessCount = messages.length - this.maxHistoryLength;
                    chatHistory[userName] = messages.slice(-this.maxHistoryLength);
                    totalCleaned += excessCount;
                    logger.debug(`Cleaned ${excessCount} old messages for user ${userName}`);
                }
            });

            if (totalCleaned > 0) {
                this.saveMessagesToStorage(chatHistory);
                logger.info(`Routine cleanup completed: removed ${totalCleaned} old messages`);
            }
            
        } catch (error) {
            logger.error('Failed during routine cleanup:', error);
        }
    }

    /**
     * Monitor storage usage and trigger cleanup if needed
     */
    monitorStorageUsage() {
        try {
            if ('storage' in navigator && 'estimate' in navigator.storage) {
                navigator.storage.estimate().then(estimate => {
                    const usageRatio = estimate.usage / estimate.quota;
                    
                    if (usageRatio > this.aggressiveCleanupThreshold) {
                        logger.warn(`Storage usage is ${(usageRatio * 100).toFixed(1)}%, triggering aggressive cleanup`);
                        // This will be handled by the message manager that has access to chatHistory
                    }
                });
            }
        } catch (error) {
            logger.error('Failed to monitor storage usage:', error);
        }
    }

    /**
     * Perform aggressive cleanup when storage is nearly full
     */
    performAggressiveCleanup(chatHistory) {
        try {
            logger.warn('Performing aggressive storage cleanup...');
            
            let totalCleaned = 0;
            const aggressiveHistoryLength = Math.floor(this.maxHistoryLength * 0.5); // Keep only 50%
            
            Object.keys(chatHistory).forEach(userName => {
                const messages = chatHistory[userName];
                if (Array.isArray(messages)) {
                    const originalLength = messages.length;
                    
                    // Keep only recent messages and remove file data
                    chatHistory[userName] = messages
                        .slice(-aggressiveHistoryLength)
                        .map(msg => this._cleanMessagesForStorage(msg));
                    
                    totalCleaned += originalLength - chatHistory[userName].length;
                }
            });

            // Save after aggressive cleanup
            this.saveMessagesToStorage(chatHistory);
            
            logger.info(`Aggressive cleanup completed: removed ${totalCleaned} messages and file data`);
            
        } catch (error) {
            logger.error('Failed during aggressive cleanup:', error);
        }
    }

    /**
     * Add message to chat history
     */
    addToHistory(chatHistory, userName, message) {
        if (!chatHistory[userName]) {
            chatHistory[userName] = [];
        }
        
        chatHistory[userName].push(message);
        
        // Trim history if it exceeds maximum length
        if (chatHistory[userName].length > this.maxHistoryLength) {
            chatHistory[userName] = chatHistory[userName].slice(-this.maxHistoryLength);
        }
    }

    /**
     * Cleanup method to be called when destroying the persistence manager
     */
    destroy() {
        if (this.storageCleanupInterval) {
            clearInterval(this.storageCleanupInterval);
            this.storageCleanupInterval = null;
        }
        logger.info('Message persistence destroyed');
    }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = MessagePersistence;
}