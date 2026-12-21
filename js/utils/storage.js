/**
 * Local Storage Utility
 * Provides a robust wrapper for localStorage with type-safe methods,
 * quota management, and automatic data cleanup.
 */
class StorageUtil {
    constructor() {
        this.PROTECTED_KEYS = new Set(['user', 'friends', 'blockedUsers', 'persistedMessages']);
    }

    /**
     * Retrieves a JSON-parsed object from localStorage.
     * @param {string} key - The key of the item to retrieve.
     * @returns {object|null} The parsed object, or null if not found or on error.
     */
    getObj(key) {
        try {
            const value = localStorage.getItem(key);
            return value ? JSON.parse(value) : null;
        } catch (error) {
            logger.error(`Failed to get object for key "${key}":`, error);
            return null;
        }
    }

    /**
     * Stores an object in localStorage after JSON stringifying it.
     * @param {string} key - The key under which to store the object.
     * @param {object} obj - The object to store.
     */
    setObj(key, obj) {
        try {
            const strObj = JSON.stringify(obj);
            localStorage.setItem(key, strObj);
        } catch (error) {
            if (this._isQuotaError(error)) {
                logger.warn(`Storage quota exceeded for key "${key}". Attempting to clean up space...`);
                this._cleanup();
                // Retry storing after cleanup
                try {
                    localStorage.setItem(key, JSON.stringify(obj));
                    logger.info(`Successfully stored "${key}" after cleanup.`);
                } catch (retryError) {
                    logger.error(`Failed to store "${key}" even after cleanup:`, retryError);
                }
            } else {
                logger.error(`Failed to set object for key "${key}":`, error);
            }
        }
    }

    /**
     * Retrieves a string from localStorage.
     * @param {string} key - The key of the item to retrieve.
     * @returns {string|null} The string value, or null if not found.
     */
    getStr(key) {
        return localStorage.getItem(key);
    }

    /**
     * Stores a string in localStorage.
     * @param {string} key - The key under which to store the string.
     * @param {string} value - The string to store.
     */
    setStr(key, value) {
        try {
            localStorage.setItem(key, value);
        } catch (error) {
            logger.error(`Failed to set string for key "${key}":`, error);
        }
    }
    
    /**
     * Removes an item from localStorage.
     * @param {string} key - The key of the item to remove.
     */
    remove(key) {
        localStorage.removeItem(key);
    }

    /**
     * Clears all items from localStorage.
     */
    clear() {
        localStorage.clear();
    }

    /**
     * Checks if a key exists in localStorage.
     * @param {string} key - The key to check.
     * @returns {boolean} True if the key exists.
     */
    has(key) {
        return localStorage.getItem(key) !== null;
    }
    
    /**
     * A generic utility to find elements in arr1 that are not in arr2.
     * NOTE: This is a general-purpose function and should ideally be in a separate utility file.
     * @param {Array} arr1 - The first array.
     * @param {Array} arr2 - The second array.
     * @param {Function} compareFn - A function that returns true if two elements are considered equal.
     * @returns {Array} An array of elements present in arr1 but not in arr2.
     */
    diff(arr1, arr2, compareFn) {
        if (!Array.isArray(arr1) || !Array.isArray(arr2) || typeof compareFn !== 'function') {
            logger.warn('Invalid arguments passed to diff function.');
            return [];
        }
        return arr1.filter(a => !arr2.some(b => compareFn(a, b)));
    }

    /**
     * Checks if a given error is a storage quota exceeded error.
     * @private
     * @param {Error} error - The error object.
     * @returns {boolean} True if it's a quota error.
     */
    _isQuotaError(error) {
        return error && (
            error.name === 'QuotaExceededError' ||
            error.code === 22 || // Legacy error code
            (error.message && error.message.toLowerCase().includes('quota'))
        );
    }

    /**
     * A more aggressive cleanup mechanism for when storage is full.
     * It finds the largest non-protected items and removes them.
     * @private
     */
    _cleanup() {
        logger.info('Attempting to clean up localStorage...');
        let items = [];
        try {
            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i);
                if (key && !this.PROTECTED_KEYS.has(key)) {
                    const value = localStorage.getItem(key);
                    items.push({ key, size: value ? value.length : 0 });
                }
            }

            // Sort by size in descending order
            items.sort((a, b) => b.size - a.size);

            // Remove the top 10 largest items or until 50% of items are removed
            const itemsToRemove = Math.min(10, Math.ceil(items.length * 0.5));
            
            for (let i = 0; i < itemsToRemove && i < items.length; i++) {
                const item = items[i];
                logger.info(`Removing large item to free space: ${item.key} (Size: ${item.size})`);
                this.remove(item.key);
            }

            // If still not enough space, clean up chat history more aggressively
            if (!this._testStorageSpace()) {
                this._cleanupChatHistory();
            }

            // As last resort, clear all non-protected data
            if (!this._testStorageSpace()) {
                this._clearAllNonProtected();
            }
        } catch (error) {
            logger.error('Failed during storage cleanup:', error);
        }
    }

    /**
     * Aggressively clean up chat history to save space
     * @private
     */
    _cleanupChatHistory() {
        logger.info('Aggressively cleaning up chat history...');
        try {
            const chatHistory = this.getObj('chatHistory');
            if (chatHistory && typeof chatHistory === 'object') {
                const cleanedHistory = this._deepCleanChatHistory(chatHistory);
                this.setObj('chatHistory', cleanedHistory);
                logger.info('Chat history aggressively cleaned');
            }

            // Also clean unread queue
            const unreadQueue = this.getObj('unreadQueue');
            if (unreadQueue && typeof unreadQueue === 'object') {
                const cleanedQueue = this._deepCleanChatHistory(unreadQueue);
                this.setObj('unreadQueue', cleanedQueue);
                logger.info('Unread queue aggressively cleaned');
            }
        } catch (error) {
            logger.error('Failed during chat history cleanup:', error);
        }
    }

    /**
     * Deep clean chat history by removing most file data and limiting message count
     * @private
     */
    _deepCleanChatHistory(chatObj) {
        const cleaned = {};
        
        for (const [userId, messages] of Object.entries(chatObj)) {
            if (Array.isArray(messages)) {
                // Keep only last 20 messages per user (reduced from 50)
                const recentMessages = messages.slice(-20);
                
                // Clean each message more aggressively
                const cleanedMessages = recentMessages.map(msg => {
                    if (typeof msg === 'object' && msg !== null) {
                        const cleanedMsg = { ...msg };
                        
                        // Remove all file data completely
                        delete cleanedMsg.fileData;
                        delete cleanedMsg.fileInfo;
                        delete cleanedMsg.audioData;
                        delete cleanedMsg.audioInfo;
                        delete cleanedMsg.imageData;
                        delete cleanedMsg.imageInfo;
                        
                        // Remove any temporary UI state
                        delete cleanedMsg.isRendered;
                        delete cleanedMsg.tempId;
                        delete cleanedMsg.sending;
                        delete cleanedMsg.failed;
                        
                        // Mark that file data was removed
                        if (msg.fileData || msg.fileInfo || msg.audioData || msg.audioInfo) {
                            cleanedMsg.fileDataRemoved = true;
                        }
                        
                        return cleanedMsg;
                    }
                    return msg;
                });
                
                cleaned[userId] = cleanedMessages;
            } else {
                cleaned[userId] = messages;
            }
        }
        
        return cleaned;
    }

    /**
     * Get storage usage statistics
     * @returns {object} Storage usage info
     */
    getStorageStats() {
        const stats = {
            totalItems: 0,
            totalSize: 0,
            protectedItems: 0,
            protectedSize: 0,
            items: []
        };

        try {
            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i);
                if (key) {
                    const value = localStorage.getItem(key);
                    const size = value ? value.length : 0;
                    const isProtected = this.PROTECTED_KEYS.has(key);
                    
                    stats.totalItems++;
                    stats.totalSize += size;
                    
                    if (isProtected) {
                        stats.protectedItems++;
                        stats.protectedSize += size;
                    }
                    
                    stats.items.push({ key, size, isProtected });
                }
            }
            
            // Sort by size descending
            stats.items.sort((a, b) => b.size - a.size);
        } catch (error) {
            logger.error('Failed to get storage stats:', error);
        }
        
        return stats;
    }

    /**
     * Emergency cleanup - clear everything except protected keys
     */
    emergencyCleanup() {
        logger.warn('Performing emergency cleanup of localStorage...');
        try {
            const keysToRemove = [];
            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i);
                if (key && !this.PROTECTED_KEYS.has(key)) {
                    keysToRemove.push(key);
                }
            }
            
            keysToRemove.forEach(key => {
                logger.info(`Emergency removal: ${key}`);
                this.remove(key);
            });
            
            logger.info(`Emergency cleanup completed. Removed ${keysToRemove.length} items.`);
        } catch (error) {
            logger.error('Failed during emergency cleanup:', error);
        }
    }

    /**
     * Test if there's enough storage space
     * @private
     */
    _testStorageSpace() {
        try {
            const testKey = '__storage_test__';
            const testValue = 'test';
            localStorage.setItem(testKey, testValue);
            localStorage.removeItem(testKey);
            return true;
        } catch (error) {
            return false;
        }
    }

    /**
     * Clear all non-protected data as last resort
     * @private
     */
    _clearAllNonProtected() {
        logger.warn('Clearing all non-protected data as last resort...');
        try {
            const keysToRemove = [];
            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i);
                if (key && !this.PROTECTED_KEYS.has(key)) {
                    keysToRemove.push(key);
                }
            }
            
            keysToRemove.forEach(key => {
                logger.info(`Removing item: ${key}`);
                this.remove(key);
            });
        } catch (error) {
            logger.error('Failed during all non-protected cleanup:', error);
        }
    }
}

// Create a singleton instance for the application to use.
const storageUtil = new StorageUtil();
