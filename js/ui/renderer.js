/**
 * UI Renderer Class
 * Responsible for generating HTML for various UI components.
 */
class UIRenderer {
    /**
     * Renders the HTML for a user item in the user list.
     * @param {object} userObj - The user object, e.g., { user: { name, img } }.
     * @returns {jQuery} A jQuery object representing the user element.
     */
    renderUser(userObj) {
        const u = userObj.user;
        const defaultAvatar = 'img/none.jpg';

        const userHtml = `
            <div class="u_container" id="u_${u.name}">
                <img class="user-avatar clickable-avatar" src="${u.img || defaultAvatar}" alt="${u.name}'s avatar">
                <div class="status-indicator"></div>
                <div class="u_info">
                    <div class="u_name">${u.name}</div>
                </div>
                <div class="unread-count" style="display: none;">0</div>
            </div>
        `;
        return $(userHtml);
    }

    /**
     * Renders the HTML for a single message item.
     * @param {object} msg - The message object.
     * @returns {jQuery} A jQuery object representing the message.
     */
    renderMessage(msg) {
        logger.debug('🎨 Rendering message:', msg);
        if (!msg || !msg.from) {
            logger.error('❌ Invalid message object provided to renderer:', msg);
            return $(); // Return an empty jQuery object
        }

        // Use the message's timestamp, not the current time.
        const messageTime = new Date(msg.timestamp);
        const timeStr = isNaN(messageTime) ? '' : 
            messageTime.getHours().toString().padStart(2, '0') + ':' + 
            messageTime.getMinutes().toString().padStart(2, '0');

        const currentUser = storageUtil ? storageUtil.getObj('user') : null;
        const isMe = currentUser && msg.from.name === currentUser.name;
        
        const avatarSrc = msg.from.img || 'img/none.jpg';
        const avatarAlt = isMe ? "My Avatar" : `${msg.from.name}'s Avatar`;

        let messageBubbleHtml;
        
        // 处理文件消息（包括图片）
        if (msg.type === 'file' && msg.fileInfo) {
            logger.debug('🎨 渲染文件消息:', msg.msg, 'MIME类型:', msg.fileInfo.mimetype);
            messageBubbleHtml = this.renderFileMessage(msg);
        }
        // 处理直接的图片消息（带有 fileData）
        else if (msg.type === 'image' && msg.fileData) {
            logger.debug('🎨 渲染直接图片消息:', msg.msg);
            messageBubbleHtml = this.renderDirectImageMessage(msg);
        }
        // 处理普通文本消息
        else {
            logger.debug('🎨 渲染文本消息:', msg.msg);
            // Sanitize message HTML to prevent XSS if it contains user-generated HTML content.
            // For now, assuming msg.msg is safe or already sanitized.
            messageBubbleHtml = `<div class="message-bubble">${msg.msg || ''}</div>`;
        }

        const messageHtml = `
            <div class="message-item ${isMe ? 'me' : 'other'}">
                ${!isMe ? `<img class="avatar" src="${avatarSrc}" alt="${avatarAlt}">` : ''}
                <div class="message-content">
                    ${messageBubbleHtml}
                    <div class="message-time">${timeStr}</div>
                </div>
                ${isMe ? `<img class="avatar" src="${avatarSrc}" alt="${avatarAlt}">` : ''}
            </div>
        `;
        
        const $messageItem = $(messageHtml);
        
        // Programmatically attach event handlers instead of using inline onclick strings
        $messageItem.find('.preview-btn').on('click', function() {
            const downloadUrl = $(this).data('url');
            const fileName = $(this).data('name');
            if (modalManager && downloadUrl) {
                modalManager.showImagePreview(downloadUrl, fileName);
            }
        });

        logger.debug('✅ Message rendered successfully.');
        return $messageItem;
    }

    /**
     * Renders the HTML for a direct image message (with fileData).
     * @param {object} msg - The message object containing fileData.
     * @returns {string} The HTML string for the direct image message.
     */
    renderDirectImageMessage(msg) {
        const fileName = msg.msg || 'Image';
        const imageSrc = msg.fileData;
        
        return `
            <div class="message-bubble image-file">
                <div class="file-container">
                    <div class="image-preview-container">
                        <img class="image-thumbnail" src="${imageSrc}" alt="${fileName}" loading="lazy">
                    </div>
                    <div class="file-info-container">
                        <div class="file-header">
                            <span class="file-icon">🖼️</span>
                            <span class="file-name" title="${fileName}">${fileName}</span>
                        </div>
                        <div class="file-action-container">
                            <button class="file-action-btn preview-btn" type="button" data-url="${imageSrc}" data-name="${fileName}">👁️ Preview</button>
                            <a class="file-action-btn download-btn" href="${imageSrc}" download="${fileName}" target="_blank">📥 Download</a>
                        </div>
                    </div>
                </div>
            </div>`;
    }

    /**
     * Renders the HTML for a file message bubble.
     * @param {object} msg - The message object containing fileInfo.
     * @returns {string} The HTML string for the file message.
     */
    renderFileMessage(msg) {
        const { fileInfo } = msg;
        const fileIcon = this.getFileIcon(fileInfo.mimetype || fileInfo.type);
        const fileSize = this.formatFileSize(fileInfo.size || 0);
        const fileName = fileInfo.originalName || fileInfo.name || 'Unknown File';
        const downloadUrl = fileInfo.url || (fileInfo.filename ? `/uploads/${fileInfo.filename}` : '#');
        const isImage = (fileInfo.mimetype || fileInfo.type || '').startsWith('image/');

        let contentHtml;
        let previewHtml = '';

        if (fileInfo.uploading) {
            // UI for a file that is currently uploading
            contentHtml = `
                <div class="upload-progress-container">
                    <div class="upload-progress-bar">
                        <div class="upload-progress" style="width: 0%;"></div>
                    </div>
                    <span class="upload-progress-text">0%</span>
                </div>
                <div class="upload-status"><i class="fas fa-spinner fa-spin"></i> Uploading...</div>`;
                
            // For images, show temporary preview during upload
            if (isImage && fileInfo.tempPreviewUrl) {
                previewHtml = `<div class="image-preview-container uploading">
                    <img class="image-thumbnail" src="${fileInfo.tempPreviewUrl}" alt="${fileName}" loading="lazy">
                    <div class="upload-overlay">
                        <i class="fas fa-cloud-upload-alt"></i>
                        <span>Uploading...</span>
                    </div>
                </div>`;
            }
        } else {
            // UI for a successfully uploaded file
            contentHtml = `
                <div class="file-size">${fileSize}</div>
                <div class="file-action-container">
                    <a class="file-action-btn download-btn" href="${downloadUrl}" download="${fileName}" target="_blank">📥 Download</a>
                    ${isImage ? `<button class="file-action-btn preview-btn" type="button" data-url="${downloadUrl}" data-name="${fileName}">👁️ Preview</button>` : ''}
                </div>`;
                
            // For images, show the final preview
            if (isImage) {
                previewHtml = `<div class="image-preview-container">
                    <img class="image-thumbnail" src="${downloadUrl}" alt="${fileName}" loading="lazy">
                </div>`;
            }
        }

        return `
            <div class="message-bubble file-message ${isImage ? 'image-file' : ''}">
                <div class="file-container">
                    ${previewHtml}
                    <div class="file-info-container">
                        <div class="file-header">
                            <span class="file-icon">${fileIcon}</span>
                            <span class="file-name" title="${fileName}">${fileName}</span>
                        </div>
                        ${contentHtml}
                    </div>
                </div>
            </div>`;
    }

    /**
     * Gets a suitable emoji icon for a given file MIME type.
     * @param {string} mimetype - The file's MIME type.
     * @returns {string} An emoji character.
     */
    getFileIcon(mimetype = '') {
        if (mimetype.startsWith('image/')) return '🖼️';
        if (mimetype.startsWith('video/')) return '🎥';
        if (mimetype.startsWith('audio/')) return '🎵';
        if (mimetype.includes('pdf')) return '📄';
        if (mimetype.includes('word')) return '📝';
        if (mimetype.includes('excel')) return '📊';
        if (mimetype.includes('zip') || mimetype.includes('rar') || mimetype.includes('7z')) return '📦';
        if (mimetype.includes('text')) return '📃';
        return '📎'; // Default file icon
    }

    /**
     * Formats a file size in bytes into a human-readable string.
     * NOTE: This method is duplicated in message.js and should be moved to a shared utility file.
     * @param {number} bytes - The file size in bytes.
     * @returns {string} The formatted file size.
     */
    formatFileSize(bytes) {
        if (bytes === 0) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    /**
     * Renders the HTML for an empty list placeholder.
     * @param {string} sectionTitle - The title of the list section.
     * @returns {string} The HTML string for the tip.
     */
    renderEmptyListTip(sectionTitle) {
        const title = sectionTitle.toLowerCase();
        let icon = '👤';
        let text = 'No users online';
        
        if (title.includes('group')) {
            icon = '👥'; text = 'No groups available';
        } else if (title.includes('friend')) {
            icon = '👤'; text = 'No friends online';
        }
        
        return `<div class="empty-list-tip"><i>${icon}</i><div>${text}</div></div>`;
    }

    /**
     * Applies a CSS animation to an element and runs a callback on completion.
     * @param {string|jQuery} element - The element selector or jQuery object.
     * @param {string} animationClass - The CSS animation class to apply.
     * @param {Function} [callback] - An optional callback to run after the animation.
     */
    animate(element, animationClass, callback) {
        $(element)
            .removeClass()
            .addClass(animationClass + ' animated')
            .one('webkitAnimationEnd mozAnimationEnd MSAnimationEnd oanimationend animationend', function() {
                $(this).removeClass();
                if (typeof callback === 'function') {
                    callback();
                }
            });
    }
}

// Create a singleton instance
const uiRenderer = new UIRenderer();

// Export to global scope
if (typeof window !== 'undefined') {
    window.renderer = uiRenderer;
}
