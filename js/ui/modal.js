/**
 * Modal Management Class
 * Handles the display and interaction logic for all modals in the application.
 */
class ModalManager {
    constructor() {
        this.currentViewingUser = null;
        this._initConfirmDialog();
    }

    /**
     * Shows the user information modal with the specified user's data.
     * @param {object} user - The user object to display.
     */
    showUserInfo(user) {
        if (!user) {
            logger.warn('⚠️ Cannot show user info: user object is null.');
            return;
        }
        logger.info('💬 Displaying user info modal for:', user.name);

        this.currentViewingUser = user;

        $('#userInfoFcid').text(user.fcid || 'N/A');
        $('#userInfoName').text(user.name || 'Unknown');
        $('#userInfoRole').text(user.role || 'user');
        $('#userInfoAvatar').attr('src', user.img || 'img/none.jpg');

        this.updateFriendButtonState(user.name);
        this.updateBlockButtonState(user.name);
        
        this._showModal('#userInfoModal');
    }

    /**
     * Hides the user information modal.
     */
    hideUserInfo() {
        this._hideModal('#userInfoModal');
        this.currentViewingUser = null;
    }

    /**
     * Updates the state of the 'Add Friend' button based on the user's relationship.
     * @param {string} userName - The username of the user being viewed.
     */
    updateFriendButtonState(userName) {
        const currentUser = storageUtil.getObj('user');
        const $button = $('#addFriendBtn');

        if (userName === currentUser.name) {
            $button.prop('disabled', true).text('This is you');
            return;
        }

        if (friendManager && friendManager.isFriend(userName)) {
            $button.prop('disabled', true).text('Already Friends');
        } else {
            $button.prop('disabled', false).text('Add Friend');
        }
    }

    /**
     * Updates the state of the 'Block User' button.
     * @param {string} userName - The username of the user being viewed.
     */
    updateBlockButtonState(userName) {
        const currentUser = storageUtil.getObj('user');
        const $button = $('#blockUserBtn');

        if (userName === currentUser.name) {
            $button.prop('disabled', true).text('Cannot block yourself');
            return;
        }

        if (currentUser.role !== 'admin') {
            $button.prop('disabled', true).text('Permission Denied');
            return;
        }

        if (friendManager && friendManager.isBlocked(userName)) {
            $button.prop('disabled', true).text('User Blocked');
        } else {
            $button.prop('disabled', false).text('Block User');
        }
    }

    /**
     * Shows the 'Add Friend' modal.
     */
    showAddFriend() {
        this._showModal('#addFriendModal', () => {
            $('#friendIdInput').focus();
        });
    }

    /**
     * Hides the 'Add Friend' modal.
     */
    hideAddFriend() {
        this._hideModal('#addFriendModal', () => {
            $('#friendIdInput').val('');
        });
    }

    /**
     * Handles the logic for confirming the addition of a friend from the modal.
     */
    confirmAddFriend() {
        const friendInput = $('#friendIdInput').val().trim();
        if (!friendInput) {
            toast.show('Please enter a friend\'s nickname or FCID.', 'warning');
            return;
        }
        
        // This method's responsibility is to get the data from the UI and
        // delegate the business logic to the appropriate manager.
        const userList = userListManager.getUserList();
        const friendUser = friendManager.findUserByIdOrFcid(friendInput, userList);

        if (!friendUser) {
            toast.show('User not found. Please check the nickname or FCID.', 'error');
            return;
        }

        if (friendManager.addFriend(friendUser.name)) {
            toast.show(`Successfully added ${friendUser.name} as a friend.`, 'success');
            this.hideAddFriend();
            // 重新渲染用户列表以更新好友显示
            if (userListManager && typeof userListManager.render === 'function') {
                userListManager.render();
            }
        } else {
            // The friendManager itself should handle logging/toasting for existing friends etc.
            // But we can add a generic failure message here if needed.
        }
    }

    /**
     * Shows the image preview modal.
     * @param {string} imageSrc - The source URL of the image to preview.
     * @param {string} [fileName=''] - The optional name of the file.
     */
    showImagePreview(imageSrc, fileName = '') {
        if (!imageSrc) return;
        
        $('#previewImage').attr('src', imageSrc);
        const $info = $('#imagePreviewModal .image-preview-info').text(fileName || '').toggle(!!fileName);

        // 设置下载按钮的链接和文件名
        const $downloadBtn = $('#imagePreviewDownload');
        if ($downloadBtn.length) {
            $downloadBtn.attr('href', imageSrc);
            $downloadBtn.attr('download', fileName || 'image.jpg');
        }

        this._showModal('#imagePreviewModal');

        // Add a namespaced event listener to avoid conflicts.
        $(document).on('keydown.imagePreview', (e) => {
            if (e.key === 'Escape') {
                this.hideImagePreview();
            }
        });
    }

    /**
     * Hides the image preview modal.
     */
    hideImagePreview() {
        this._hideModal('#imagePreviewModal');
        $(document).off('keydown.imagePreview');
    }

    /**
     * Shows a reusable confirmation dialog.
     * @param {string} title - The dialog title.
     * @param {string} message - The confirmation message.
     * @param {Function} onConfirm - The callback to execute on confirmation.
     * @param {Function} [onCancel] - The optional callback for cancellation.
     */
    showConfirmDialog(title, message, onConfirm, onCancel) {
        const $dialog = $('#confirmDialog');
        $dialog.find('.modal-title').text(title);
        $dialog.find('.modal-body p').text(message);

        // Remove previous listeners and attach new ones.
        $('#confirmBtn').off('click').on('click', () => {
            if (typeof onConfirm === 'function') onConfirm();
            this._hideModal($dialog);
        });

        $('#cancelBtn, #confirmDialog .close-modal').off('click').on('click', () => {
            if (typeof onCancel === 'function') onCancel();
            this._hideModal($dialog);
        });

        this._showModal($dialog);
    }
    
    /**
     * Hides all currently active modals.
     */
    hideAll() {
        this.hideUserInfo();
        this.hideAddFriend();
        this.hideImagePreview();
        this._hideModal('#confirmDialog');
    }

    /**
     * Returns the user object currently being viewed in the info modal.
     * @returns {object|null}
     */
    getCurrentViewingUser() {
        return this.currentViewingUser;
    }

    // --- Private Helper Methods ---

    /**
     * A generic helper to show a modal with a fade-in animation.
     * @private
     * @param {string|jQuery} selector - The modal selector.
     * @param {Function} [callback] - A callback to run after the animation.
     */
    _showModal(selector, callback) {
        const $modal = $(selector);
        if ($modal.is(':visible')) return;
          // 所有模态框统一使用 flex 居中，确保在 iOS Safari 中正确显示
          $modal.css({ display: 'flex', opacity: 0 })
              .animate({ opacity: 1 }, 300, 'swing', callback);
    }

    /**
     * A generic helper to hide a modal with a fade-out animation.
     * @private
     * @param {string|jQuery} selector - The modal selector.
     * @param {Function} [callback] - A callback to run after the animation.
     */
    _hideModal(selector, callback) {
        $(selector).animate({ opacity: 0 }, 200, 'swing', function() {
            $(this).hide();
            if (typeof callback === 'function') callback();
        });
    }

    /**
     * Initializes a reusable confirmation dialog and appends it to the body.
     * This prevents creating and destroying the element on every call.
     * @private
     */
    _initConfirmDialog() {
        if ($('#confirmDialog').length) return;
        const dialogHtml = `
            <div id="confirmDialog" class="modal" style="display: none;">
                <div class="modal-content">
                    <div class="modal-header">
                        <h3 class="modal-title">Confirmation</h3>
                        <span class="close-modal">&times;</span>
                    </div>
                    <div class="modal-body">
                        <p></p>
                    </div>
                    <div class="modal-footer">
                        <button id="confirmBtn" class="btn btn-danger">Confirm</button>
                        <button id="cancelBtn" class="btn btn-secondary">Cancel</button>
                    </div>
                </div>
            </div>`;
        $('body').append(dialogHtml);
    }
}

// Create a singleton instance.
const modalManager = new ModalManager();
