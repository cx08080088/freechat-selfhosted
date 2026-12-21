/**
 * Message Transport Module
 * Handles message sending, receiving, and transport-related operations.
 * Extracted from MessageManager to follow Single Responsibility Principle.
 */
class MessageTransport {
    constructor() {
        this.pendingAcks = new Map(); // Tracks messages waiting for server acknowledgement
        this.ackTimeoutDuration = 10000; // 10 seconds
        this.stats = { sent: 0, received: 0, failed: 0, delivered: 0 };
        this.maxRetries = 3;
        this.retryDelay = 2000; // 2 seconds
    }

    /**
     * Send a message reliably with acknowledgement
     * @param {object} message - Message object to send
     * @param {Function} onSuccess - Success callback
     * @param {Function} onFailure - Failure callback
     */
    sendReliableMessage(message, onSuccess, onFailure) {
        if (!socketConnection || !socketConnection.isSocketConnected()) {
            logger.warn('Socket not connected, cannot send message');
            if (onFailure) onFailure('Socket not connected');
            return false;
        }

        // Add to pending acknowledgements if required
        if (message.requiresAck) {
            this._addToPendingAcks(message, onSuccess, onFailure);
        }

        try {
            const success = socketConnection.emit('personal', message);
            if (success) {
                this.stats.sent++;
                logger.debug(`Message sent: ${message.id}`);
            } else {
                this._handleSendFailure(message, 'Socket emit failed');
                if (onFailure) onFailure('Socket emit failed');
            }
            return success;
        } catch (error) {
            logger.error('Failed to send message:', error);
            this._handleSendFailure(message, error.message);
            if (onFailure) onFailure(error.message);
            return false;
        }
    }

    /**
     * Send a text message
     * @param {string} text - Message text
     * @param {string} to - Recipient
     * @param {object} from - Sender
     * @returns {object} Created message object
     */
    sendTextMessage(text, to, from) {
        if (!text || !text.trim()) return null;

        const message = {
            id: this.generateMessageId(),
            from: from,
            to: to,
            msg: text.trim(),
            timestamp: Date.now(),
            type: 'text',
            requiresAck: true
        };

        return message;
    }

    /**
     * Send file message
     * @param {string} fileName - File name
     * @param {string} fileData - File data
     * @param {string} fileType - File type ('image' or 'file')
     * @param {string} to - Recipient
     * @param {object} from - Sender
     * @returns {object} Created message object
     */
    sendFileMessage(fileName, fileData, fileType, to, from) {
        // Check file size
        const maxSize = config.get('ui.maxImageSize', 5242880); // 5MB default
        let fileSize = 0;
        
        if (fileData && fileData.startsWith('data:')) {
            const base64Data = fileData.split(',')[1];
            if (base64Data) {
                fileSize = Math.floor(base64Data.length * 0.75);
            }
        }
        
        if (fileSize > maxSize) {
            const maxSizeMB = Math.round(maxSize / 1024 / 1024);
            const fileSizeMB = Math.round(fileSize / 1024 / 1024 * 100) / 100;
            
            if (fileType === 'image') {
                toast.show(`Sorry!发送的图片大小超出限制的${maxSizeMB}M (当前文件: ${fileSizeMB}M)`, 'error');
            } else {
                toast.show(`Sorry!发送的文件大小超出限制的${maxSizeMB}M (当前文件: ${fileSizeMB}M)`, 'error');
            }
            
            logger.warn(`File ${fileName} is too large (${fileSize} bytes > ${maxSize} bytes)`);
            return null;
        }

        const message = {
            id: this.generateMessageId(),
            from: from,
            to: to,
            msg: fileName,
            fileData: fileData,
            fileType: fileType,
            timestamp: Date.now(),
            type: fileType,
            requiresAck: true
        };

        return message;
    }

    /**
     * Handle received message
     * @param {object} msgBody - Received message body
     * @returns {boolean} Whether message should be processed
     */
    receiveMessage(msgBody) {
        // Handle system messages
        if (msgBody.type === 'system') {
            this._handleSystemMessage(msgBody);
            return false;
        }

        // Handle message delivery failures
        if (msgBody.type === 'message_delivery_failure') {
            this._handleDeliveryFailure(msgBody);
            return false;
        }

        this.stats.received++;
        return true; // Message should be processed further
    }

    /**
     * Handle message acknowledgement
     * @param {string} messageId - Message ID that was acknowledged
     */
    handleMessageAck(messageId) {
        const ackInfo = this.pendingAcks.get(messageId);
        if (ackInfo) {
            clearTimeout(ackInfo.timeoutId);
            this.pendingAcks.delete(messageId);
            
            if (ackInfo.onSuccess) {
                ackInfo.onSuccess();
            }
            
            this.stats.delivered++;
            logger.info(`✅ Message delivered and acknowledged: ${messageId}`);
        }
    }

    /**
     * Handle message failure
     * @param {string} messageId - Message ID that failed
     */
    handleMessageFailed(messageId) {
        const ackInfo = this.pendingAcks.get(messageId);
        if (ackInfo) {
            clearTimeout(ackInfo.timeoutId);
            this.pendingAcks.delete(messageId);
            
            if (ackInfo.onFailure) {
                ackInfo.onFailure('Message delivery failed');
            }
        }

        this.stats.failed++;
        logger.error(`❌ Message delivery failed: ${messageId}`);
    }

    /**
     * Generate unique message ID
     * @returns {string} Unique message ID
     */
    generateMessageId() {
        return `msg_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
    }

    /**
     * Get transport statistics
     * @returns {object} Transport statistics
     */
    getStats() {
        return { ...this.stats };
    }

    /**
     * Clear all pending acknowledgements
     */
    clearPendingAcks() {
        this.pendingAcks.forEach((ackInfo, messageId) => {
            clearTimeout(ackInfo.timeoutId);
        });
        this.pendingAcks.clear();
        logger.info('Cleared all pending message acknowledgements');
    }

    /**
     * Add message to pending acknowledgements
     * @private
     */
    _addToPendingAcks(message, onSuccess, onFailure) {
        const timeoutId = setTimeout(() => {
            this._handleAckTimeout(message.id);
        }, this.ackTimeoutDuration);

        this.pendingAcks.set(message.id, {
            message: message,
            timeoutId: timeoutId,
            onSuccess: onSuccess,
            onFailure: onFailure,
            timestamp: Date.now()
        });
    }

    /**
     * Handle acknowledgement timeout
     * @private
     */
    _handleAckTimeout(messageId) {
        const ackInfo = this.pendingAcks.get(messageId);
        if (ackInfo) {
            this.pendingAcks.delete(messageId);
            
            if (ackInfo.onFailure) {
                ackInfo.onFailure('Acknowledgement timeout');
            }
            
            this.stats.failed++;
            logger.warn(`⏰ Message acknowledgement timeout: ${messageId}`);
        }
    }

    /**
     * Handle send failure
     * @private
     */
    _handleSendFailure(message, error) {
        this.stats.failed++;
        logger.error(`Message send failed: ${message.id}`, error);
        
        // Remove from pending acks if it was added
        if (this.pendingAcks.has(message.id)) {
            const ackInfo = this.pendingAcks.get(message.id);
            clearTimeout(ackInfo.timeoutId);
            this.pendingAcks.delete(message.id);
        }
    }

    /**
     * Handle system messages
     * @private
     */
    _handleSystemMessage(msgBody) {
        logger.info('Received system message:', msgBody.msg);
        // System messages are handled elsewhere
    }

    /**
     * Handle delivery failure messages
     * @private
     */
    _handleDeliveryFailure(msgBody) {
        logger.warn('Message delivery failure:', msgBody);
        this.handleMessageFailed(msgBody.originalMessageId);
        
        // Create failure message for display
        const failureMessage = {
            id: this.generateMessageId(),
            from: { name: 'System' },
            to: msgBody.to,
            msg: `Failed to deliver message: ${msgBody.reason || 'Unknown error'}`,
            timestamp: Date.now(),
            type: 'system',
            originalMessageId: msgBody.originalMessageId
        };
        
        // This will be handled by the message manager
        if (window.messageManager && window.messageManager.displayMessage) {
            window.messageManager.displayMessage(failureMessage);
        }
    }

    /**
     * Cleanup method to be called when destroying transport manager
     */
    destroy() {
        this.clearPendingAcks();
        logger.info('Message transport destroyed');
    }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = MessageTransport;
}