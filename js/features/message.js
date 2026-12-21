/**
 * Message Feature Module
 * Handles sending, receiving, and displaying messages.
 * NOTE: This class has grown too large and violates the Single Responsibility Principle.
 * It should be broken down into smaller modules (e.g., for UI, state, file handling).
 */
class MessageManager {
    constructor() {
        this.currentChat = null; // The user currently being chatted with.
        this.chatHistory = {}; // Stores message objects for each chat.
        this.unreadQueue = {}; // Stores unread messages for non-active chats.
        this.audioSources = {
            msg_other: 'audio/msg_other.wav',
            msg_me: 'audio/msg_me.wav'
        };
        this.pendingAcks = new Map(); // Tracks messages waiting for server acknowledgement.
        this.processedMessageIds = new Set(); // For message deduplication.
        
        this.maxHistoryLength = config.get('message.maxHistoryMessages', 100);
        this.ackTimeoutDuration = 30000; // 30 秒（增加以容纳网络延迟）
        this.maxAckRetries = 3; // 最多重试 3 次
        this.ackRetries = new Map(); // 跟踪重试次数

        this.stats = { sent: 0, received: 0, failed: 0, delivered: 0 };

        // Initialize message persistence and cleanup
        this.initializeMessagePersistence();
        this.startPeriodicCleanup();
    }

    /**
     * Sends a text message.
     * @param {string} text - The message content.
     */
    sendTextMessage(text) {
        if (!text || !text.trim()) return;

        const currentUser = storageUtil.getObj('user');
        if (!currentUser || !this.currentChat) {
            logger.warn('Cannot send message: no user or chat selected.');
            return;
        }

        const message = {
            id: this.generateMessageId(),
            from: currentUser,
            to: this.currentChat,
            msg: text.trim(),
            timestamp: Date.now(),
            type: 'text',
            requiresAck: true 
        };

        // Optimistically display the message and then send it.
        this.displayMessage(message, { isSender: true, status: 'pending' });
        this.sendReliableMessage(message);
    }
    
    /**
     * Sends a message with acknowledgement handling.
     * @param {object} message - The message object to send.
     */
    sendReliableMessage(message) {
        if (socketConnection && socketConnection.isSocketConnected()) {
            socketConnection.emit('personal', message);
            this.stats.sent++;
            
            const ackTimeoutId = setTimeout(() => {
                this.handleAckTimeout(message.id);
            }, this.ackTimeoutDuration);
            
            this.pendingAcks.set(message.id, { message, timeoutId: ackTimeoutId });
        } else {
            logger.error('Socket not connected. Message sending failed.', message);
            this.updateMessageStatus(message.id, 'failed');
            this.stats.failed++;
            toast.show('Message could not be sent. Check your connection.', 'error');
        }
    }

    /**
     * Handles receiving a message from the socket.
     * @param {object} msgBody - The received message object.
     */
    receiveMessage(msgBody) {
        if (msgBody.type === 'message_confirmation') {
            this.handleMessageAck(msgBody.originalMessageId);
            return;
        }
        if (msgBody.type === 'message_delivery_failure') {
            this.handleMessageFailed(msgBody.originalMessageId);
            this.displayMessage(msgBody); // Show the system failure message.
            return;
        }

        // The displayMessage function will handle deduplication.
        this.stats.received++;
        const currentUser = storageUtil.getObj('user');
        
        if (friendManager && friendManager.isBlocked(msgBody.from.name)) {
            logger.info(`Message from blocked user "${msgBody.from.name}" ignored.`);
            return;
        }

        const isForCurrentChat = this.currentChat === msgBody.from.name;

        this.addToHistory(msgBody.from.name, msgBody);

        if (isForCurrentChat) {
            this.displayMessage(msgBody, { isSender: false });
            this.scrollToBottom();
        } else {
            this.unreadQueue[msgBody.from.name] = this.unreadQueue[msgBody.from.name] || [];
            this.unreadQueue[msgBody.from.name].push(msgBody);
            this.updateUnreadCount(msgBody.from.name, 1);
        }

        if (currentUser && msgBody.from.name !== currentUser.name) {
            this.playSound('msg_other');
        }
    }

    /**
     * Switches the active chat window to the specified user.
     * @param {string} userName - The username of the person to chat with.
     */
    switchChat(userName) {
        if (!userName || this.currentChat === userName) return;

        logger.info(`Switching chat to: ${userName}`);
        const $msgContainer = $('#msg');
        if (!$msgContainer.length) return;

        this.currentChat = userName;
        $('.chat-title').text(userName);
        $msgContainer.empty();

        const history = this.chatHistory[userName] || [];
        const unread = this.unreadQueue[userName] || [];
        
        if (unread.length > 0) {
            history.push(...unread);
            delete this.unreadQueue[userName];
        }

        const currentUser = storageUtil.getObj('user');
        if (history.length > 0) {
            history.forEach(msg => {
                // 正确判断：消息是否来自当前用户（发送者）
                const isSender = msg.from.name === currentUser?.name;
                // 不使用 displayMessage（它会检查并记录 ID），辅以不会触发重覆检查
                this._displayMessageDirect(msg, { isSender: isSender });
            });
        } else {
            $msgContainer.html('<p class="center-text-gray">No chat history. Start chatting!</p>');
        }
        
        this.clearUnreadCount(userName);
        $('#u_' + userName).removeClass('new_msg');
        this.scrollToBottom();
        this.enableChatButtons();
    }

    /**
     * Display message directly without deduplication check
     * Used for displaying chat history to avoid false positives
     * @param {object} msgBody - Message body
     * @param {object} options - Display options
     * @private
     */
    _displayMessageDirect(msgBody, options = {}) {
        $('#msg .center-text-gray').remove();
        const msgElement = uiRenderer.renderMessage(msgBody);
        msgElement.attr('data-message-id', msgBody.id);
        
        if (options.status) {
            this.updateMessageStatus(msgBody.id, options.status, { element: msgElement });
        }
        
        $('#msg').append(msgElement);
        // ❌ 不播放音频 - 历史消息不应该播放声音
        // 音频只应该在接收新消息时播放
    }

    /**
     * Displays a single message, acting as a gatekeeper to prevent duplicates.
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

        $('#msg .center-text-gray').remove();
        const msgElement = uiRenderer.renderMessage(msgBody);
        msgElement.attr('data-message-id', msgBody.id);
        
        if (options.status) {
            this.updateMessageStatus(msgBody.id, options.status, { element: msgElement });
        }
        
        $('#msg').append(msgElement);

        if (options.isSender) {
            this.playSound('msg_me');
        }
        
        // Add to history if it's not already there.
        this.addToHistory(options.isSender ? msgBody.to : msgBody.from.name, msgBody);
        this.scrollToBottom();
    }
    
    /**
     * Handles acknowledgement timeout for a message.
     * @param {string} messageId - The ID of the message that timed out.
     */
    handleAckTimeout(messageId) {
        const ackInfo = this.pendingAcks.get(messageId);
        if (!ackInfo) return;

        const retryCount = this.ackRetries.get(messageId) || 0;
        
        if (retryCount < this.maxAckRetries) {
            // 重试发送消息
            logger.info(`Message ACK timed out. Retrying (${retryCount + 1}/${this.maxAckRetries}): ${messageId}`);
            this.ackRetries.set(messageId, retryCount + 1);
            
            // 重新设置超时模程
            const newTimeoutId = setTimeout(() => {
                this.handleAckTimeout(messageId);
            }, this.ackTimeoutDuration);
            
            // 更新 pendingAcks 中的 timeoutId
            this.pendingAcks.set(messageId, { message: ackInfo.message, timeoutId: newTimeoutId });
            
            // 重新发送消息
            if (socketConnection && socketConnection.isSocketConnected()) {
                socketConnection.emit('personal', ackInfo.message);
            }
        } else {
            // 重试次数已沾，标记为失败
            logger.warn(`Message acknowledgement failed after ${this.maxAckRetries} retries: ${messageId}`);
            this.pendingAcks.delete(messageId);
            this.ackRetries.delete(messageId);
            this.updateMessageStatus(messageId, 'failed');
            this.stats.failed++;
        }
    }

    /**
     * Handles a received message acknowledgement.
     * @param {string} messageId - The ID of the acknowledged message.
     */
    handleMessageAck(messageId) {
        const ackInfo = this.pendingAcks.get(messageId);
        if (ackInfo) {
            clearTimeout(ackInfo.timeoutId);
            this.pendingAcks.delete(messageId);
            this.ackRetries.delete(messageId); // 清理重试计数
            this.updateMessageStatus(messageId, 'delivered');
            this.stats.delivered++;
            logger.info(`✅ Message delivered and acknowledged: ${messageId}`);
        }
    }

    handleMessageFailed(messageId) {
        const ackInfo = this.pendingAcks.get(messageId);
        if (ackInfo) {
            clearTimeout(ackInfo.timeoutId);
            this.pendingAcks.delete(messageId);
            this.ackRetries.delete(messageId); // 清理重试计数
        }
        this.updateMessageStatus(messageId, 'failed');
        this.stats.failed++;
        logger.error(`❌ Message delivery failed: ${messageId}`);
    }
    
    /**
     * Updates the UI status of a message (e.g., pending, delivered, failed).
     * @param {string} messageId - The ID of the message.
     * @param {string} status - The new status.
     * @param {object} [options] - Additional options.
     */
    updateMessageStatus(messageId, status, options = {}) {
        const $message = options.element || $(`.message-item[data-message-id="${messageId}"]`);
        if (!$message.length) return;

        $message.find('.message-status').remove();
        let statusIndicator;

        switch (status) {
            case 'pending':
                statusIndicator = $('<span class="message-status"><i class="fas fa-clock"></i></span>').attr('title', 'Sending...');
                break;
            case 'delivered':
                statusIndicator = $('<span class="message-status"><i class="fas fa-check"></i></span>').attr('title', 'Sent');
                break;
            case 'failed':
                statusIndicator = $('<span class="message-status"><i class="fas fa-exclamation-triangle"></i></span>').attr('title', 'Failed to send');
                break;
            default: return;
        }
        $message.append(statusIndicator);
    }

    /**
     * Initialize message persistence from localStorage
     */
    loadPersistedMessages() {
        try {
            const savedHistory = storageUtil.getObj('chatHistory') || {};
            const savedUnread = storageUtil.getObj('unreadQueue') || {};
            
            this.chatHistory = savedHistory;
            this.unreadQueue = savedUnread;
            
            logger.info(`Loaded ${Object.keys(savedHistory).length} chat histories from storage`);
        } catch (error) {
            logger.error('Failed to load persisted messages:', error);
            this.chatHistory = {};
            this.unreadQueue = {};
        }
    }

    /**
     * Initialize message persistence system
     */
    initializeMessagePersistence() {
        this.loadPersistedMessages();
        
        // Save messages periodically
        setInterval(() => {
            this.saveMessagesToStorage();
        }, 30000); // Save every 30 seconds
    }

    /**
     * Save messages to localStorage
     */
    saveMessagesToStorage() {
        try {
            // 创建清理后的消息历史，移除大型文件数据以节省存储空间
            const cleanedChatHistory = this._cleanMessagesForStorage(this.chatHistory);
            const cleanedUnreadQueue = this._cleanMessagesForStorage(this.unreadQueue);
            
            storageUtil.setObj('chatHistory', cleanedChatHistory);
            storageUtil.setObj('unreadQueue', cleanedUnreadQueue);
        } catch (error) {
            logger.error('Failed to save messages to storage:', error);
        }
    }

    /**
     * Cleans message objects for storage by removing large, non-essential data.
     * This version is more efficient and direct, avoiding deep recursion.
     * @param {object} messageObj - The object containing messages (e.g., chatHistory, unreadQueue).
     * @returns {object} A deep copy of the object with messages cleaned.
     * @private
     */
    _cleanMessagesForStorage(messageObj) {
        if (!messageObj || typeof messageObj !== 'object') {
            return messageObj;
        }

        // Deep copy to avoid mutating the live application state.
        const cleanedObj = JSON.parse(JSON.stringify(messageObj)); 

        for (const userId in cleanedObj) {
            if (Object.prototype.hasOwnProperty.call(cleanedObj, userId) && Array.isArray(cleanedObj[userId])) {
                cleanedObj[userId].forEach(msg => {
                    // Ensure it's a message object before modifying
                    if (msg && typeof msg === 'object') {
                        let wasCleaned = false;
                        if (msg.fileData) {
                            delete msg.fileData;
                            wasCleaned = true;
                        }
                        if (msg.fileInfo) {
                            delete msg.fileInfo;
                            wasCleaned = true;
                        }

                        // Add a flag for traceability
                        if (wasCleaned) {
                            msg.fileDataRemoved = true;
                        }

                        // Also remove any temporary UI-related state
                        delete msg.isRendered;
                        delete msg.tempId;
                    }
                });
            }
        }

        return cleanedObj;
    }

    /**
     * Start periodic cleanup of old messages and expired data
     */
    startPeriodicCleanup() {
        // Run cleanup every 30 seconds (much more frequent)
        setInterval(() => {
            this.performCleanup();
        }, 30000);
        
        // Also run initial cleanup after 2 seconds
        setTimeout(() => {
            this.performCleanup();
        }, 2000);
        
        // Run storage monitoring every 10 seconds
        setInterval(() => {
            this.monitorStorageUsage();
        }, 10000);
    }

    /**
     * Perform cleanup of old messages and expired data
     */
    performCleanup() {
        try {
            const now = Date.now();
            const maxAge = 1 * 60 * 60 * 1000; // 1 hour (reduced from 3 hours)
            
            // Clean up old message history more aggressively
            Object.keys(this.chatHistory).forEach(userName => {
                const originalLength = this.chatHistory[userName].length;
                
                // Keep only last 30 messages per user, and filter by age
                this.chatHistory[userName] = this.chatHistory[userName]
                    .filter(msg => (now - msg.timestamp) < maxAge)
                    .slice(-30); // Keep only last 30 messages (reduced from 80)
                
                const cleanedCount = originalLength - this.chatHistory[userName].length;
                if (cleanedCount > 0) {
                    logger.info(`Cleaned ${cleanedCount} old messages for user: ${userName}`);
                }
                
                // Remove empty chat histories
                if (this.chatHistory[userName].length === 0) {
                    delete this.chatHistory[userName];
                }
            });

            // Clean up unread queue more aggressively
            Object.keys(this.unreadQueue).forEach(userName => {
                const originalLength = this.unreadQueue[userName].length;
                
                // Keep only last 10 unread messages per user, and filter by age
                this.unreadQueue[userName] = this.unreadQueue[userName]
                    .filter(msg => (now - msg.timestamp) < maxAge)
                    .slice(-10); // Keep only last 10 messages
                
                const cleanedCount = originalLength - this.unreadQueue[userName].length;
                if (cleanedCount > 0) {
                    logger.info(`Cleaned ${cleanedCount} unread messages for user: ${userName}`);
                    // 更新 UI 中的未读计数
                    this.setUnreadCount(userName, this.unreadQueue[userName].length);
                }
                
                // Remove empty unread queues
                if (this.unreadQueue[userName].length === 0) {
                    delete this.unreadQueue[userName];
                    // 清理 UI 中的未读改
                    this.clearUnreadCount(userName);
                }
            });

            // Clean up processed message IDs more intelligently
            if (this.processedMessageIds.size > 1000) {
                const idsArray = Array.from(this.processedMessageIds);
                this.processedMessageIds.clear();
                // Keep only the most recent 500 IDs (increased for better deduplication)
                const recentIds = idsArray.slice(-500);
                recentIds.forEach(id => {
                    this.processedMessageIds.add(id);
                });
                logger.debug(`Cleaned up processed message IDs: kept ${recentIds.length} most recent`);
            }

            // Clean up expired pending acknowledgements
            this.pendingAcks.forEach((ackInfo, messageId) => {
                if (now - ackInfo.message.timestamp > this.ackTimeoutDuration) {
                    this.handleAckTimeout(messageId);
                }
            });

            this.saveMessagesToStorage();
            logger.info('Message cleanup completed successfully');
            
        } catch (error) {
            logger.error('Error during message cleanup:', error);
        }
    }

    /**
     * Monitor storage usage and trigger cleanup if needed
     */
    monitorStorageUsage() {
        try {
            const stats = storageUtil.getStorageStats();
            const totalSizeMB = stats.totalSize / (1024 * 1024);
            
            // If storage usage exceeds 2MB, trigger aggressive cleanup
            if (totalSizeMB > 2) {
                logger.warn(`Storage usage high: ${totalSizeMB.toFixed(2)}MB. Triggering aggressive cleanup...`);
                
                // Perform immediate aggressive cleanup
                this.performAggressiveCleanup();
                
                // If still too high, trigger emergency cleanup
                const newStats = storageUtil.getStorageStats();
                const newSizeMB = newStats.totalSize / (1024 * 1024);
                if (newSizeMB > 2) {
                    logger.error(`Storage still high after cleanup: ${newSizeMB.toFixed(2)}MB. Triggering emergency cleanup...`);
                    storageUtil.emergencyCleanup();
                }
            }
        } catch (error) {
            logger.error('Failed during storage monitoring:', error);
        }
    }

    /**
     * Perform aggressive cleanup of message data
     */
    performAggressiveCleanup() {
        try {
            logger.info('Performing aggressive message cleanup...');
            
            const now = Date.now();
            const maxAge = 30 * 60 * 1000; // 30 minutes
            
            // Clean up chat history extremely aggressively
            Object.keys(this.chatHistory).forEach(userName => {
                const originalLength = this.chatHistory[userName].length;
                
                // Keep only last 15 messages per user, and filter by age
                this.chatHistory[userName] = this.chatHistory[userName]
                    .filter(msg => (now - msg.timestamp) < maxAge)
                    .slice(-15);
                
                const cleanedCount = originalLength - this.chatHistory[userName].length;
                if (cleanedCount > 0) {
                    logger.info(`Aggressively cleaned ${cleanedCount} messages for user: ${userName}`);
                }
                
                // Remove empty chat histories
                if (this.chatHistory[userName].length === 0) {
                    delete this.chatHistory[userName];
                }
            });
            
            // Clean up unread queue extremely aggressively
            Object.keys(this.unreadQueue).forEach(userName => {
                const originalLength = this.unreadQueue[userName].length;
                
                // Keep only last 5 unread messages per user
                this.unreadQueue[userName] = this.unreadQueue[userName]
                    .filter(msg => (now - msg.timestamp) < maxAge)
                    .slice(-5);
                
                const cleanedCount = originalLength - this.unreadQueue[userName].length;
                if (cleanedCount > 0) {
                    logger.info(`Aggressively cleaned ${cleanedCount} unread messages for user: ${userName}`);
                    // 更新 UI 中的未读计数
                    this.setUnreadCount(userName, this.unreadQueue[userName].length);
                }
                
                // Remove empty unread queues
                if (this.unreadQueue[userName].length === 0) {
                    delete this.unreadQueue[userName];
                    // 清理 UI 中的未读改
                    this.clearUnreadCount(userName);
                }
            });
            
            // Save after aggressive cleanup
            this.saveMessagesToStorage();
            
        } catch (error) {
            logger.error('Failed during aggressive cleanup:', error);
        }
    }

    /**
     * Play notification sound for messages
     * @param {string} type - Sound type ('msg_me' or 'msg_other')
     */
    playSound(type) {
        try {
            const audio = new Audio(this.audioSources[type]);
            audio.volume = 0.3;
            audio.play().catch(error => {
                logger.warn(`Failed to play sound ${type}:`, error);
            });
        } catch (error) {
            logger.warn(`Audio not available for ${type}:`, error);
        }
    }

    /**
     * Add message to chat history
     * @param {string} userName - Username
     * @param {object} message - Message object
     */
    addToHistory(userName, message) {
        if (!this.chatHistory[userName]) {
            this.chatHistory[userName] = [];
        }
        
        this.chatHistory[userName].push(message);
        
        // Limit history length per chat
        if (this.chatHistory[userName].length > this.maxHistoryLength) {
            this.chatHistory[userName] = this.chatHistory[userName].slice(-this.maxHistoryLength);
        }
    }

    /**
     * Generate unique message ID
     * @returns {string} Unique message ID
     */
    generateMessageId() {
        return `msg_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
    }

    /**
     * Generate content hash for deduplication
     * @param {object} msgBody - Message body
     * @returns {string} Content hash
     */
    generateContentHash(msgBody) {
        try {
            // 安全地提取发送者名称（from 可能是字符串或对象）
            const fromName = typeof msgBody.from === 'string' ? msgBody.from : (msgBody.from?.name || 'unknown');
            // 消息接收者
            const toName = msgBody.to || 'unknown';
            // 消息内容
            const msgContent = msgBody.msg || '';
            // 时间戳
            const timestamp = Math.floor((msgBody.timestamp || Date.now()) / 1000);
            
            // 创建内容签名
            const content = `${fromName}_${toName}_${msgContent}_${timestamp}`;
            
            // 使用简单的哈希算法替代 btoa
            let hash = 0;
            for (let i = 0; i < content.length; i++) {
                const char = content.charCodeAt(i);
                hash = ((hash << 5) - hash) + char;
                hash = hash & hash; // Convert to 32bit integer
            }
            
            // 返回格式化的哈希值
            return `hash_${Math.abs(hash).toString(36).substring(0, 16)}`;
        } catch (error) {
            logger.warn('Error generating content hash:', error);
            // 返回一个基于时间戳的备用哈希
            return `hash_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
        }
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
        $('#msg-send, #file-btn, #paste-image-btn').prop('disabled', false);
    }

    /**
     * Disable chat input buttons
     */
    disableChatButtons() {
        $('#msg-send, #file-btn, #paste-image-btn').prop('disabled', true);
    }

    /**
     * Update unread count for a user
     * @param {string} userName - Username
     * @param {number} count - Number of unread messages (可以是正数或负数)
     */
    updateUnreadCount(userName, count) {
        const $userElement = $(`#u_${userName}`);
        if ($userElement.length) {
            const currentCount = parseInt($userElement.find('.unread-count').text() || '0');
            const newCount = Math.max(0, currentCount + count); // 不能低于 0
            
            if (newCount > 0) {
                $userElement.addClass('new_msg');
                $userElement.find('.unread-count').text(newCount).show();
            } else {
                $userElement.removeClass('new_msg');
                $userElement.find('.unread-count').hide();
            }
        }
    }

    /**
     * Set unread count for a user (替代累加，直接设置)
     * @param {string} userName - Username
     * @param {number} count - Exact unread count
     */
    setUnreadCount(userName, count) {
        const $userElement = $(`#u_${userName}`);
        if ($userElement.length) {
            if (count > 0) {
                $userElement.addClass('new_msg');
                $userElement.find('.unread-count').text(count).show();
            } else {
                $userElement.removeClass('new_msg');
                $userElement.find('.unread-count').hide();
            }
        }
    }

    /**
     * Clear unread count for a user
     * @param {string} userName - Username
     */
    clearUnreadCount(userName) {
        this.setUnreadCount(userName, 0); // 使用 setUnreadCount 直接设置为 0
    }

    /**
     * Handles file uploads (images and other files).
     * @param {FileList|Array} files - The files to handle.
     */
    handleFiles(files) {
        if (!files || files.length === 0) return;
        
        const currentUser = storageUtil.getObj('user');
        if (!currentUser || !this.currentChat) {
            logger.warn('Cannot send files: no user or chat selected.');
            return;
        }

        Array.from(files).forEach(file => {
            // Check file size
            const maxSize = config.get('ui.maxImageSize', 5242880); // 5MB default
            if (file.size > maxSize) {
                const maxSizeMB = Math.round(maxSize / 1024 / 1024);
                const fileSizeMB = Math.round(file.size / 1024 / 1024 * 100) / 100;
                
                if (file.type.startsWith('image/')) {
                    toast.show(`Sorry!发送的图片大小超出限制的${maxSizeMB}M (当前文件: ${fileSizeMB}M)`, 'error');
                } else {
                    toast.show(`Sorry!发送的文件大小超出限制的${maxSizeMB}M (当前文件: ${fileSizeMB}M)`, 'error');
                }
                
                logger.warn(`File ${file.name} is too large (${file.size} bytes > ${maxSize} bytes)`);
                return;
            }

            // Check if it's an image
            if (file.type.startsWith('image/')) {
                this.sendImageFile(file);
            } else {
                this.sendFile(file);
            }
        });
    }

    /**
     * Sends an image file.
     * @param {File} file - The image file to send.
     */
    sendImageFile(file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            const imageData = e.target.result;
            this.sendFileMessage(file.name, imageData, 'image');
        };
        reader.onerror = () => {
            logger.error('Failed to read image file:', file.name);
        };
        reader.readAsDataURL(file);
    }

    /**
     * Sends a generic file.
     * @param {File} file - The file to send.
     */
    sendFile(file) {
        // For now, we'll handle files as data URLs for small files
        // In a production environment, this should upload to a server
        const reader = new FileReader();
        reader.onload = (e) => {
            const fileData = e.target.result;
            this.sendFileMessage(file.name, fileData, 'file');
        };
        reader.onerror = () => {
            logger.error('Failed to read file:', file.name);
        };
        reader.readAsDataURL(file);
    }

    /**
     * Sends a file message.
     * @param {string} fileName - The name of the file.
     * @param {string} fileData - The file data (base64 or URL).
     * @param {string} fileType - The type of file ('image' or 'file').
     */
    sendFileMessage(fileName, fileData, fileType) {
        const currentUser = storageUtil.getObj('user');
        if (!currentUser || !this.currentChat) return;

        const isImage = fileType === 'image';
        
        // 计算文件大小
        let fileSize = 0;
        if (fileData && fileData.startsWith('data:')) {
            // 对于 base64 数据，计算实际大小
            const base64Data = fileData.split(',')[1]; // 移除 data:image/...;base64, 前缀
            if (base64Data) {
                // Base64 编码会使数据大小增加约 33%
                fileSize = Math.floor(base64Data.length * 0.75);
            }
        }
        
        // 检查文件大小
        const maxSize = config.get('ui.maxImageSize', 5242880); // 5MB default
        if (fileSize > maxSize) {
            const maxSizeMB = Math.round(maxSize / 1024 / 1024);
            const fileSizeMB = Math.round(fileSize / 1024 / 1024 * 100) / 100;
            
            if (isImage) {
                toast.show(`Sorry!发送的图片大小超出限制的${maxSizeMB}M (当前文件: ${fileSizeMB}M)`, 'error');
            } else {
                toast.show(`Sorry!发送的文件大小超出限制的${maxSizeMB}M (当前文件: ${fileSizeMB}M)`, 'error');
            }
            
            logger.warn(`File ${fileName} is too large (${fileSize} bytes > ${maxSize} bytes)`);
            return;
        }
        
        const message = {
            id: this.generateMessageId(),
            from: currentUser,
            to: this.currentChat,
            msg: fileName,
            fileData: fileData, // 保留原始文件数据用于传输
            fileType: fileType,
            timestamp: Date.now(),
            type: fileType,
            requiresAck: true,
            // 添加 fileInfo 以匹配渲染器期望的格式
            fileInfo: {
                originalName: fileName,
                name: fileName,
                mimetype: isImage ? `image/${fileName.split('.').pop() || 'png'}` : 'application/octet-stream',
                size: fileSize, // 计算实际文件大小
                url: fileData, // 对于 base64 数据，直接使用作为 URL
                uploading: false
            }
        };

        this.sendMessage(message);
    }

    /**
     * Sends a message object (for file messages and complex message types)
     * @param {object} message - The message object to send
     * @returns {boolean} - Whether the message was sent successfully
     */
    sendMessage(message) {
        if (!message) {
            logger.error('Cannot send message: message object is null or undefined');
            return false;
        }

        // Optimistically display the message first
        this.displayMessage(message, { isSender: true, status: 'pending' });
        
        // Then send it via socket
        this.sendReliableMessage(message);
        
        return true;
    }
}

// Create singleton instance
const messageManager = new MessageManager();

// Export to global scope
window.messageManager = messageManager;
// For module detection compatibility
window.message = messageManager;

// Register cleanup task
if (typeof pageCleanupCoordinator !== 'undefined') {
    pageCleanupCoordinator.registerCleanupTask('MessageManager', () => {
        if (messageManager) {
            // Save any pending messages
            messageManager.saveMessagesToStorage();
            // Clear pending acknowledgments
            messageManager.pendingAcks.clear();
            // Clear processed message IDs
            messageManager.processedMessageIds.clear();
        }
    }, 20);
}

// (The rest of the file remains the same)
