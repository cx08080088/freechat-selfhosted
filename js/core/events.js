/**
 * Event Binding Module
 * Handles the binding of all UI element events.
 * NOTE: This module is highly coupled with global objects. Future refactoring
 * should inject these dependencies instead of relying on globals.
 */
class EventBinder {
    constructor() {
        this.boundEvents = new Set();
        this.delegatedEvents = new Map();
        this._protectedResources = new Set();
        this._listeners = new Map();
        this._isDestroyed = false;
    }

    /**
     * Binds all application events.
     */
    bindAll() {
        logger.group('🔗 Binding all application events');
        
        try {
            this.bindWindowControls();
            this.bindUserInteractions();
            this.bindMessageEvents();
            this.bindModalEvents();
            this.bindSearchEvents();
            this.bindMobileEvents();
            this.bindEventBusListeners();
            this.preventPageRefresh();
            
            logger.info('✅ All events bound successfully.');
            logger.groupEnd();
        } catch (error) {
            logger.error('❌ Event binding failed:', error);
            errorHandler.logError(error, { context: 'event-binding' });
            logger.groupEnd();
        }
    }

    /**
     * Binds window control button events (e.g., minimize, close).
     * These are typically for desktop environments like Electron.
     */
    bindWindowControls() {
        // Minimize button
        $('.minimize-btn').off('click').on('click', () => {
            if (typeof win !== 'undefined' && win) {
                win.minimize();
            }
        });

        // Close button
        $('.close-btn').off('click').on('click', () => {
            if (typeof win !== 'undefined' && win) {
                win.close();
            } else {
                $('#main').css('display', 'none');
                $('#login').show();
            }
        });

        // Refresh button
        $('.refresh-btn').off('click').on('click', () => {
            logger.warn('User clicked the refresh button. Reloading the page...');
            if (typeof socketConnection !== 'undefined' && socketConnection) {
                logger.info('Safely disconnecting socket before page reload.');
                socketConnection.disconnect();
            }
            setTimeout(() => {
                location.reload();
            }, 100);
        });
        logger.info('  ✅ Window control events bound.');
    }

    /**
     * Binds user interaction events (e.g., clicks on users and avatars).
     */
    bindUserInteractions() {
        // Clicking on own avatar
        $('#myPic').off('click').on('click', () => {
            logger.debug('👆 Clicked on own avatar.');
            const user = storageUtil.getObj('user');
            if (user && typeof modalManager !== 'undefined') {
                modalManager.showUserInfo(user);
            } else {
                logger.warn('⚠️ Cannot show user info: user or modalManager is missing.');
            }
        });

        // Clicking on other users' avatars (delegated)
        this.bindAvatarClickEvents();

        // Clicking on a user container (desktop)
        $('#middle').off('click', '.u_container').on('click', '.u_container', (e) => {
            if ($(e.target).is('.user-avatar, .clickable-avatar')) {
                return; // Let avatar click handler manage this
            }
            this.handleUserClick($(e.currentTarget), false);
        });

        // Clicking on a user container (mobile)
        $('#user-list-panel').off('click', '.u_container').on('click', '.u_container', (e) => {
            if ($(e.target).is('.user-avatar, .clickable-avatar')) {
                return;
            }
            this.handleUserClick($(e.currentTarget), true);
        });

        // Toggling user list sections
        $(document).off('click', '.section-header').on('click', '.section-header', function() {
            $(this).closest('.user-section').toggleClass('active');
        });
        
        logger.info('  ✅ User interaction events bound.');
    }

    /**
     * Handles clicks on user avatars.
     * @param {jQuery} $avatar - The jQuery object for the clicked avatar.
     */
    handleAvatarClick($avatar) {
        // NOTE: This function has a dangerous dependency on parsing the DOM for data
        // when a user is not found in the userListManager. The DOM should not be the
        // source of truth for application state.
        const container = $avatar.closest('.u_container');
        if (!container.length) {
            logger.warn('❗ Could not find user container for avatar.');
            return;
        }
        
        const containerId = container.attr('id');
        if (!containerId) {
            logger.warn('❗ User container is missing an ID.');
            return;
        }

        const userName = this.extractUserNameFromContainerId(containerId);
        if (!userName) {
            logger.error('❌ Could not parse username from container ID:', containerId);
            return;
        }
        
        let user = userListManager.findUserByName(userName);
        if (user) {
            modalManager.showUserInfo(user);
        } else {
            logger.warn(`⚠️ User "${userName}" not found in userListManager. Falling back to DOM extraction.`);
            user = this.extractUserInfoFromDOM(container, userName);
            if (user) {
                modalManager.showUserInfo(user);
            } else {
                this.showToast('Could not retrieve user information.', 'error');
            }
        }
    }
    
    /**
     * Extracts a username from a container ID.
     * @param {string} containerId - The ID of the container element.
     * @returns {string|null} The extracted username.
     */
    extractUserNameFromContainerId(containerId) {
        if (containerId.startsWith('user_')) {
            return containerId.substring(5);
        }
        if (containerId.startsWith('u_')) {
            return containerId.substring(2);
        }
        return containerId;
    }
    
    /**
     * Extracts user information from DOM elements as a fallback.
     * @param {jQuery} $container - The user's container element.
     * @param {string} userName - The username.
     * @returns {object|null} A temporary user object.
     */
    extractUserInfoFromDOM($container, userName) {
        try {
            const name = $container.find('.u_name').text() || userName;
            const img = $container.find('.user-avatar, .clickable-avatar').attr('src') || 'img/none.jpg';
            return { name, img, fcid: 'Unknown', role: 'user' };
        } catch (error) {
            logger.error('❌ Failed to extract user info from DOM:', error);
            return null;
        }
    }
    
    /**
     * Binds avatar click events using a simplified and reliable delegation model.
     */
    bindAvatarClickEvents() {
        // Use event delegation on a stable parent element.
        $(document).off('click.avatar').on('click.avatar', '.clickable-avatar, .user-avatar', (e) => {
            e.stopPropagation();
            this.handleAvatarClick($(e.target));
        });
        logger.debug('  ✅ Avatar click events bound via delegation.');
    }

    /**
     * Handles a click on a user in the user list.
     * @param {jQuery} $container - The user's container element.
     * @param {boolean} isMobile - Whether the click is from a mobile interface.
     */
    handleUserClick($container, isMobile) {
        $('.u_container.selected').removeClass('selected');
        $container.addClass('selected');

        const containerId = $container.attr('id');
        if (!containerId) {
            logger.error('User container is missing an ID.');
            return;
        }
        
        const selectedUser = this.extractUserNameFromContainerId(containerId);
        logger.info('Selected user:', selectedUser);
        
        if (typeof messageManager !== 'undefined') {
            messageManager.switchChat(selectedUser);
        } else {
            logger.error('❌ messageManager is not defined.');
        }

        if (isMobile && typeof mobileAdapter !== 'undefined') {
            mobileAdapter.hideUserListPanel();
        }
    }

    /**
     * Binds events related to sending and receiving messages.
     */
    bindMessageEvents() {
        $('#sentBtn').off('click').on('click', () => {
            const text = $('#text').val();
            if (messageManager) {
                messageManager.sendTextMessage(text);
                $('#text').val('');
            }
        });

        $('#text').off('keydown').on('keydown', (e) => {
            if (e.keyCode === 13 && !e.shiftKey) {
                e.preventDefault();
                $('#sentBtn').click();
            }
        });

        $('#imageBtn').off('click').on('click', () => $('#imageInput').click());
        $('#imageInput').off('change').on('change', (e) => {
            const file = e.target.files[0];
            if (file && messageManager) {
                messageManager.handleFiles([file]);
            }
            $('#imageInput').val('');
        });

        $('#fileBtn').off('click').on('click', () => $('#fileInput').click());
        $('#fileInput').off('change').on('change', (e) => {
            const files = e.target.files;
            if (files.length > 0 && messageManager) {
                messageManager.handleFiles(Array.from(files));
            }
            $('#fileInput').val('');
        });

        this.bindDragAndDropEvents();
        this.bindPasteEvents();

        $('#msg').off('click', 'img').on('click', 'img', function() {
            const src = $(this).attr('src');
            if (modalManager && src) {
                modalManager.showImagePreview(src);
            }
        });
        logger.info('  ✅ Message-related events bound.');
    }

    /**
     * Binds events for modals (e.g., user info, add friend).
     */
    bindModalEvents() {
        const bindModal = (modalId, closeSelector, hideFn) => {
            $(closeSelector).off('click').on('click', (e) => {
                e.stopPropagation();
                if (modalManager) hideFn.call(modalManager);
            });
            $(modalId).off('click').on('click', function(e) {
                if (e.target === this && modalManager) {
                    hideFn.call(modalManager);
                }
            });
        };

        bindModal('#userInfoModal', '#userInfoModal .close-modal', modalManager.hideUserInfo);
        bindModal('#addFriendModal', '#addFriendModal .close-modal', modalManager.hideAddFriend);
        bindModal('#imagePreviewModal', '.close-preview', modalManager.hideImagePreview);

        $('#addFriendBtn').off('click').on('click', (e) => {
            e.stopPropagation();
            const user = modalManager.getCurrentViewingUser();
            if (user && friendManager && !friendManager.isFriend(user.name)) {
                if (friendManager.addFriend(user.name)) {
                    // 重新渲染用户列表以更新好友显示
                    if (userListManager && typeof userListManager.render === 'function') {
                        userListManager.render();
                    }
                    modalManager.updateFriendButtonState(user.name);
                    this.showToast(`Successfully added ${user.name} as a friend.`, 'success');
                }
            }
        });

        $('#blockUserBtn').off('click').on('click', (e) => {
            e.stopPropagation();
            const user = modalManager.getCurrentViewingUser();
            if (user && friendManager && !friendManager.isBlocked(user.name)) {
                modalManager.showConfirmDialog(
                    'Confirm Block',
                    `Are you sure you want to block "${user.name}"? You will no longer receive messages from them.`,
                    () => {
                        if (friendManager.blockUser(user.name)) {
                            modalManager.updateBlockButtonState(user.name);
                            this.showToast(`Blocked user: ${user.name}`, 'warning');
                            // 重新渲染用户列表以隐藏被屏蔽的用户
                            if (userListManager && typeof userListManager.render === 'function') {
                                userListManager.render();
                            }
                        }
                    }
                );
            }
        });

        $('.add-friend-btn').off('click').on('click', (e) => {
            e.stopPropagation();
            if (modalManager) modalManager.showAddFriend();
        });

        $('#confirmAddFriendBtn').off('click').on('click', (e) => {
            e.stopPropagation();
            if (modalManager) modalManager.confirmAddFriend();
        });
        
        $('#cancelAddFriendBtn').off('click').on('click', (e) => {
             e.stopPropagation();
             if(modalManager) modalManager.hideAddFriend();
        });

        $('#friendIdInput').off('keydown').on('keydown', (e) => {
            if (e.keyCode === 13) {
                e.preventDefault();
                if (modalManager) modalManager.confirmAddFriend();
            }
        });

        logger.info('  ✅ Modal events bound.');
    }

    /**
     * Binds search input events.
     */
    bindSearchEvents() {
        $('#userSearchInput').off('input').on('input', (e) => {
            if (userListManager) userListManager.searchUsers($(e.target).val());
        });
        $('#mobileUserSearchInput').off('input').on('input', (e) => {
            if (mobileAdapter) mobileAdapter.handleMobileSearch($(e.target).val());
        });
        logger.info('  ✅ Search events bound.');
    }

    /**
     * Binds events specific to the mobile interface.
     */
    bindMobileEvents() {
        // 移除重复绑定，让 mobileAdapter 统一处理移动端事件
        // 避免与 mobile.js 中的事件绑定冲突
        logger.info('  ✅ Mobile-specific events delegated to MobileAdapter.');
    }

    /**
     * Binds EventBus listeners for internal events.
     * Handles events emitted by other modules via the event bus.
     */
    bindEventBusListeners() {
        if (typeof eventBus === 'undefined') {
            logger.warn('⚠️ EventBus not available, skipping event bus listeners.');
            return;
        }

        // Listen for auto-select events from userListManager
        eventBus.on('user:auto-select', (data) => {
            logger.debug('📡 Received user:auto-select event:', data);
            
            if (data && data.userName && data.element) {
                const $container = data.element;
                
                // Use the existing handleUserClick method to select the user
                this.handleUserClick($container, false);
                
                logger.info(`✅ Auto-selected admin "${data.userName}" for user.`);
            } else {
                logger.warn('⚠️ Invalid user:auto-select event data:', data);
            }
        });

        logger.info('  ✅ EventBus listeners bound.');
    }

    /**
     * Prevents default browser refresh behavior.
     * WARNING: Overriding default browser behavior like this can be frustrating for users.
     * This should be used with caution and ideally be a configurable option.
     */
    preventPageRefresh() {
        $(document).off('keydown.refresh').on('keydown.refresh', (e) => {
            if (e.key === 'F5' || (e.ctrlKey && e.key === 'r')) {
                e.preventDefault();
                logger.warn('Page refresh blocked by user action.');
                this.showToast('Refresh is disabled. Use the refresh button in the app.', 'info');
                return false;
            }
            if (e.key === 'Escape' && modalManager) {
                modalManager.hideAll();
            }
        });
        
        // Blocking the context menu is generally poor UX. Consider if it's truly necessary.
        $(document).off('contextmenu').on('contextmenu', (e) => e.preventDefault());
        logger.info('  ✅ Page refresh prevention is set.');
    }

    /**
     * Binds drag-and-drop events for file uploads.
     */
    bindDragAndDropEvents() {
        const preventDefaults = (e) => {
            e.preventDefault();
            e.stopPropagation();
        };

        const handleDrop = (e) => {
            preventDefaults(e);
            $('.drag-over').removeClass('drag-over');
            const files = e.originalEvent.dataTransfer.files;
            if (files.length > 0 && messageManager) {
                 if (messageManager.currentChat) {
                    messageManager.handleFiles(Array.from(files));
                } else {
                    this.showToast('Please select a chat first.', 'warning');
                }
            }
        };

        $('#right').off('.drop').on('dragenter.drop', (e) => {
            preventDefaults(e);
            $('#right').addClass('drag-over');
        }).on('dragover.drop', preventDefaults)
          .on('dragleave.drop', (e) => {
            // Check if the mouse left the window entirely
            if (!e.relatedTarget && e.originalEvent.screenX === 0) {
                 $('#right').removeClass('drag-over');
            }
        }).on('drop.drop', handleDrop);

        $(document).off('dragover.global drop.global').on('dragover.global drop.global', preventDefaults);
        logger.debug('  ✅ Drag-and-drop events bound.');
    }

    /**
     * Binds paste events to handle pasting images.
     */
    bindPasteEvents() {
        $(document).off('paste.image').on('paste.image', (e) => {
            if (!messageManager || !messageManager.currentChat) {
                return;
            }
            const items = e.originalEvent.clipboardData.items;
            for (let i = 0; i < items.length; i++) {
                if (items[i].type.indexOf('image') !== -1) {
                    e.preventDefault();
                    const file = items[i].getAsFile();
                    if (file) {
                        messageManager.handleFiles([file]);
                    }
                    return;
                }
            }
        });
        logger.debug('  ✅ Paste event for images bound.');
    }

    /**
     * Shows a toast notification.
     * @param {string} message - The message to display.
     * @param {string} [type='info'] - The type of toast (info, success, warning, error).
     * @param {number} [duration=3000] - How long to display the toast in ms.
     */
    showToast(message, type = 'info', duration = 3000) {
        if (typeof toast !== 'undefined' && typeof toast.show === 'function') {
            toast.show(message, type, duration);
        } else {
            // Fallback implementation if global toast is not available
            console.warn('Global toast object not found. Using console for toast:', `[${type}] ${message}`);
        }
    }
    
    /**
     * Destroys the instance and cleans up event listeners.
     */
    destroy() {
        if (this._isDestroyed) return;
        
        logger.info('Destroying EventBinder instance and cleaning up non-protected events...');
        this.unbindNonProtectedEvents(true);
        this._isDestroyed = true;
        logger.info('EventBinder destroyed.');
    }

    /**
     * Unbinds non-protected events, typically on page unload.
     * @param {boolean} isPageUnload - Flag to ensure this is only called during page unload.
     */
    unbindNonProtectedEvents(isPageUnload = false) {
        if (!isPageUnload) {
            logger.warn('unbindNonProtectedEvents should only be called during page unload. Aborting.');
            return;
        }
        
        logger.info('Unbinding all non-protected UI events...');
        
        // Unbind all events from major containers and document
        $('.minimize-btn, .close-btn, .refresh-btn, #myPic, #sentBtn, #imageBtn, #fileBtn, .add-friend-btn, #confirmAddFriendBtn, #cancelAddFriendBtn, #addFriendBtn, #blockUserBtn').off('click');
        $('#middle, #user-list-panel, #msg').off('click');
        $('#text, #friendIdInput, #userSearchInput, #mobileUserSearchInput').off('keydown input');
        $('#imageInput, #fileInput').off('change');
        $(document).off('click keydown contextmenu paste dragenter dragover drop');
        $('#right, #msg, #input').off('dragenter dragover dragleave drop');

        this.boundEvents.clear();
        this.delegatedEvents.clear();
        
        logger.info('✅ Non-protected events have been unbound.');
    }
}

// Create a singleton instance
const eventBinder = new EventBinder();

// Expose to the global scope
if (typeof window !== 'undefined') {
    window.events = eventBinder;
    window.eventBinder = eventBinder;

    // Register with page cleanup coordinator if it exists
    if (typeof pageCleanupCoordinator !== 'undefined') {
        pageCleanupCoordinator.registerCleanupTask('EventBinder', async () => {
            logger.info('Page unload: Cleaning up UI event resources via PageCleanupCoordinator.');
            eventBinder.unbindNonProtectedEvents(true);
        }, 10);
    } else {
        // Fallback for when the coordinator is not present
        window.addEventListener('beforeunload', () => {
            logger.info('Page unload: Cleaning up UI event resources (fallback).');
            eventBinder.unbindNonProtectedEvents(true);
        });
    }
}
