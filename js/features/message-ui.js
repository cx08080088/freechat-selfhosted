/**
 * Message UI Module
 * Handles message rendering, display, and UI-related operations.
 * Extracted from MessageManager to follow Single Responsibility Principle.
 */
class MessageUI {
    constructor() {
        this.processedMessageIds = new Set(); // For message deduplication
        this.maxProcessedIds = 1000; // Maximum number of IDs to keep in memory
    }

    /**
     * Display a message in the chat interface
     * @param {object} msgBody - The message object.
     * @param {object} [options] - Display options.
     */
    displayMessage(msgBody, options = {}) {
        // Enhanced duplication check with content-based fallback
        if (this.processedMessageIds.has(msgBody.id)) {
            logger.warn(`Attempted to display a duplicate message, ignoring: ${msgBody.id}`);
            return;
        }
        
        // Additional content-based deduplication for messages without proper IDs
        if (!msgBody.id || msgBody.id.startsWith('undefined')) {
            const contentHash = this.generateContentHash(msgBody);
            if (this.processedMessageIds.has(contentHash)) {
                logger.warn(`Attempted to display duplicate content, ignoring: ${contentHash}`);
                return;
            }
            this.processedMessageIds.add(contentHash);
        } else {
            this.processedMessageIds.add(msgBody.id);
        }

        // Clean up processed message IDs more intelligently
        this._cleanupProcessedIds();

        $('#msg .center-text-gray').remove();
        const msgElement = uiRenderer.renderMessage(msgBody);
        msgElement.attr('data-message-id', msgBody.id);
        
        if (options.status) {
            msgElement.attr('data-status', options.status);
        }

        if (options.isSender) {
            msgElement.addClass('sent');
        } else {
            msgElement.addClass('received');
            // Play notification sound for received messages
            this.playSound('msg_other');
        }

        $('#msg').append(msgElement);
        this.scrollToBottom();

        return msgElement;
    }

    /**
     * Update the status of a displayed message
     * @param {string} messageId - The ID of the message to update
     * @param {string} status - The new status ('pending', 'sent', 'delivered', 'failed')
     * @param {object} [options] - Additional options
     */
    updateMessageStatus(messageId, status, options = {}) {
        const messageElement = $(`[data-message-id="${messageId}"]`);
        
        if (messageElement.length === 0) {
            logger.warn(`Message element not found for ID: ${messageId}`);
            return;
        }

        // Remove existing status indicators
        messageElement.removeClass('pending sent delivered failed');
        
        // Add new status class
        messageElement.addClass(status);
        messageElement.attr('data-status', status);

        // Add status indicator element
        let statusElement = messageElement.find('.message-status');
        if (statusElement.length === 0) {
            statusElement = $('<span class="message-status"></span>');
            messageElement.append(statusElement);
        }

        // Update status indicator content
        switch (status) {
            case 'pending':
                statusElement.html('<i class="fas fa-clock"></i>');
                break;
            case 'sent':
                statusElement.html('<i class="fas fa-check"></i>');
                break;
            case 'delivered':
                statusElement.html('<i class="fas fa-check-double"></i>');
                break;
            case 'failed':
                statusElement.html('<i class="fas fa-exclamation-triangle"></i>');
                if (options.errorMessage) {
                    statusElement.attr('title', options.errorMessage);
                }
                break;
        }

        logger.debug(`Message status updated: ${messageId} -> ${status}`);
    }

    /**
     * Scroll chat to bottom
     * 优化：使用 requestAnimationFrame 和延迟确保滚动在 DOM 渲染后执行
     * 多次滚动以应对图片异步加载的情况
     */
    scrollToBottom() {
        const $msgContainer = $('#msg');
        if ($msgContainer.length) {
            const scrollToEnd = () => {
                $msgContainer.scrollTop($msgContainer[0].scrollHeight);
            };
            
            // 立即滚动一次
            scrollToEnd();
            
            // 在下一帧再滚动（确保DOM已渲染）
            requestAnimationFrame(() => {
                scrollToEnd();
                
                // 再延迟一次以应对图片加载（50ms后再滚动一次）
                setTimeout(scrollToEnd, 50);
                
                // 最后一次保险滚动（150ms后，图片应该已加载）
                setTimeout(scrollToEnd, 150);
            });
        }
    }

    /**
     * Enable chat input buttons
     */
    enableChatButtons() {
        $('#send-btn, #file-btn, #paste-image-btn').prop('disabled', false);
    }

    /**
     * Disable chat input buttons
     */
    disableChatButtons() {
        $('#send-btn, #file-btn, #paste-image-btn').prop('disabled', true);
    }

    /**
     * Update unread count indicator
     * @param {string} userName - User name
     * @param {number} count - Unread count
     */
    updateUnreadCount(userName, count) {
        const $userItem = $(`.user-item[data-username="${userName}"]`);
        if ($userItem.length > 0) {
            const $badge = $userItem.find('.unread-badge');
            if (count > 0) {
                if ($badge.length === 0) {
                    $userItem.append(`<span class="unread-badge">${count}</span>`);
                } else {
                    $badge.text(count);
                }
            } else {
                $badge.remove();
            }
        }
    }

    /**
     * Clear unread count for a user
     * @param {string} userName - User name
     */
    clearUnreadCount(userName) {
        this.updateUnreadCount(userName, 0);
    }

    /**
     * Play notification sound
     * @param {string} type - Sound type ('msg_other' or 'msg_me')
     */
    playSound(type) {
        try {
            const audio = new Audio(`audio/${type}.wav`);
            audio.volume = 0.3;
            audio.play().catch(error => {
                logger.debug('Could not play sound:', error);
            });
        } catch (error) {
            logger.debug('Sound playback failed:', error);
        }
    }

    /**
     * Generate content hash for deduplication
     * @param {object} msgBody - Message body
     * @returns {string} Content hash
     */
    generateContentHash(msgBody) {
        const content = `${msgBody.from}_${msgBody.to}_${msgBody.msg}_${Math.floor((msgBody.timestamp || Date.now()) / 1000)}`;
        return `hash_${btoa(content).substring(0, 16)}`;
    }

    /**
     * Clean up processed message IDs to prevent memory leaks
     */
    _cleanupProcessedIds() {
        // Clean up processed message IDs more intelligently
        if (this.processedMessageIds.size > this.maxProcessedIds) {
            const idsArray = Array.from(this.processedMessageIds);
            this.processedMessageIds.clear();
            // Keep only the most recent 500 IDs (increased for better deduplication)
            const recentIds = idsArray.slice(-500);
            recentIds.forEach(id => {
                this.processedMessageIds.add(id);
            });
            logger.debug(`Cleaned up processed message IDs: kept ${recentIds.length} most recent`);
        }
    }

    /**
     * Display chat history for a user
     * @param {string} userName - User name
     * @param {Array} history - Message history
     */
    displayChatHistory(userName, history) {
        const $msgContainer = $('#msg');
        $msgContainer.empty();

        if (history && history.length > 0) {
            history.forEach(msg => this.displayMessage(msg, { 
                isSender: msg.from.name !== userName 
            }));
        } else {
            $msgContainer.html('<p class="center-text-gray">No chat history. Start chatting!</p>');
        }

        this.scrollToBottom();
    }

    /**
     * Show typing indicator
     * @param {string} userName - User who is typing
     */
    showTypingIndicator(userName) {
        const $msgContainer = $('#msg');
        let $typingIndicator = $msgContainer.find('.typing-indicator');
        
        if ($typingIndicator.length === 0) {
            $typingIndicator = $(`
                <div class="typing-indicator">
                    <div class="typing-dots">
                        <span></span>
                        <span></span>
                        <span></span>
                    </div>
                    <span class="typing-text">${userName} is typing...</span>
                </div>
            `);
            $msgContainer.append($typingIndicator);
        }
        
        this.scrollToBottom();
    }

    /**
     * Hide typing indicator
     */
    hideTypingIndicator() {
        const $typingIndicator = $('#msg .typing-indicator');
        if ($typingIndicator.length > 0) {
            $typingIndicator.remove();
        }
    }

    /**
     * Cleanup method to be called when destroying the UI manager
     */
    destroy() {
        this.processedMessageIds.clear();
        this.hideTypingIndicator();
        logger.info('Message UI destroyed');
    }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = MessageUI;
}