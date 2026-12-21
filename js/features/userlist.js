/**
 * User List Management Module
 * Handles the display and updates of the online user list.
 * NOTE: This module's methods directly manipulate the DOM, which is not ideal.
 * A better architecture would be fully data-driven, where a render function
 * updates the view based on state changes, without querying the DOM for state.
 */
class UserListManager {
    constructor() {
        this.userList = [];
        this.currentUser = null;
        this.setupEventListeners();
    }

    /**
     * Sets up event listeners for friend-related events.
     */
    setupEventListeners() {
        if (typeof eventBus !== 'undefined') {
            // 监听好友添加事件，重新渲染列表
            eventBus.on('friend:added', (data) => {
                logger.debug(`Friend added: ${data.userName}, re-rendering user list.`);
                this.render();
                this.checkEmptySections();
            });

            // 监听好友移除事件，重新渲染列表
            eventBus.on('friend:removed', (data) => {
                logger.debug(`Friend removed: ${data.userName}, re-rendering user list.`);
                this.render();
                this.checkEmptySections();
            });

            // 监听用户屏蔽/解除屏蔽事件
            eventBus.on('friend:blocked', (data) => {
                logger.debug(`User blocked: ${data.userName}, re-rendering user list.`);
                this.render();
                this.checkEmptySections();
            });

            eventBus.on('friend:unblocked', (data) => {
                logger.debug(`User unblocked: ${data.userName}, re-rendering user list.`);
                this.render();
                this.checkEmptySections();
            });
        }
    }

    /**
     * Updates the online user list based on data from the server.
     * @param {Array} serverUsers - The list of user objects from the server.
     */
    updateOnlineUsers(serverUsers) {
        logger.debug(`Received user list update with ${serverUsers.length} users.`);
        this.currentUser = storageUtil.getObj('user');
        if (!this.currentUser) {
            logger.warn('Cannot update user list: current user not found.');
            return;
        }

        // Determine which users should be visible based on role.
        const visibleUsers = this.filterVisibleUsers(serverUsers, this.currentUser);

        // Update the internal state and then render the changes.
        this.userList = visibleUsers;
        this.render();

        // After rendering, perform post-render actions.
        this.checkEmptySections();
        if (this.currentUser.role === 'user' && !window.IS_ADMIN_PAGE) {
            this.autoSelectAdminForUser();
        }
    }

    /**
     * Filters the user list to determine who should be visible to the current user.
     * @param {Array} users - The raw user list from the server.
     * @param {object} currentUser - The currently logged-in user.
     * @returns {Array} A filtered list of users to display.
     */
    filterVisibleUsers(users, currentUser) {
        if (currentUser.role === 'admin' && window.IS_ADMIN_PAGE) {
            // Admins on the admin page see everyone except themselves.
            return users.filter(u => u.user.name !== currentUser.name);
        } else {
            // Regular users only see online admins.
            return users.filter(u => u.user.name !== currentUser.name && u.user.role === 'admin');
        }
    }

    /**
     * Renders the user list in the DOM based on the current state of `this.userList`.
     * This is a more data-driven approach than imperatively adding/removing elements.
     * Users are distributed across sections: online users, friends, and groups.
     */
    render() {
        // 获取所有section的content容器
        const $onlineSection = $('.user-section:eq(0) .section-content');  // 在线用户
        const $friendsSection = $('.user-section:eq(1) .section-content');  // 我的好友
        const $groupsSection = $('.user-section:eq(2) .section-content');   // 群聊
        
        if (!$onlineSection.length) return;

        // 收集所有section中的现有用户元素
        const sections = [$onlineSection, $friendsSection, $groupsSection];
        const existingUserElements = {};
        
        sections.forEach($section => {
            $section.find('.u_container').toArray().forEach(el => {
                const userName = el.id.substring(2); // 'u_UserName' -> 'UserName'
                existingUserElements[userName] = $(el);
            });
        });

        const usersInState = new Set(this.userList.map(u => u.user.name));

        // Add or update users from the current state
        this.userList.forEach(u => {
            const userName = u.user.name;
            const isBlocked = friendManager && friendManager.isBlocked(userName);
            const isFriend = friendManager && friendManager.isFriend(userName);
            
            if (isBlocked) {
                // 被屏蔽的用户隐藏
                if (existingUserElements[userName]) {
                    existingUserElements[userName].hide();
                }
                return;
            }

            // 确定用户应该显示在哪个section
            let $targetSection;
            if (isFriend) {
                // 好友显示在"我的好友"分组
                $targetSection = $friendsSection;
            } else {
                // 非好友显示在"在线用户"分组
                $targetSection = $onlineSection;
            }

            if (existingUserElements[userName]) {
                const $userElement = existingUserElements[userName];
                const $currentParent = $userElement.parent();
                
                // 如果用户已存在但在错误的section中，需要移动
                if ($currentParent[0] !== $targetSection[0]) {
                    $userElement.detach().appendTo($targetSection);
                }
                
                // 确保用户是在线状态且可见
                $userElement.addClass('online').show();
            } else {
                // User is new, render and append it to the correct section
                const userHtml = uiRenderer.renderUser(u);
                if (userHtml) {
                    userHtml.addClass('online');
                    $targetSection.append(userHtml);
                }
            }
        });

        // Hide or remove users that are no longer in the list
        for (const userName in existingUserElements) {
            if (!usersInState.has(userName)) {
                if (this.currentUser.role === 'admin' && window.IS_ADMIN_PAGE) {
                    // Admins see offline users, so just update the status.
                    existingUserElements[userName].removeClass('online');
                } else {
                    // Regular users don't see offline users, so remove the element.
                    existingUserElements[userName].remove();
                }
            }
        }
    }

    /**
     * Checks if user list sections are empty and shows a tip if they are.
     */
    checkEmptySections() {
        $('.section-content').each(function() {
            const $container = $(this);
            const $emptyTip = $container.find('.empty-list-tip');
            const hasVisibleUsers = $container.find('.u_container:visible').length > 0;

            if (hasVisibleUsers) {
                $emptyTip.hide();
            } else {
                if ($emptyTip.length === 0) {
                    const sectionTitle = $container.closest('.user-section').find('.section-title').text();
                    $container.append(uiRenderer.renderEmptyListTip(sectionTitle));
                } else {
                    $emptyTip.show();
                }
            }
        });
    }

    /**
     * Filters the displayed user list based on a search term.
     * @param {string} searchTerm - The term to search for.
     */
    searchUsers(searchTerm) {
        const term = searchTerm.toLowerCase().trim();
        logger.debug(`🔍 Searching for users with term: "${term}"`);

        $('.user-section').show().addClass('active');

        $('.u_container').each(function() {
            const userName = $(this).find('.u_name').text().toLowerCase();
            const isMatch = userName.includes(term);
            $(this).toggle(isMatch);
        });

        this.checkEmptySections();
    }

    /**
     * For regular users, automatically selects the first online admin.
     * This improves the initial user experience by providing an immediate chat target.
     */
    autoSelectAdminForUser() {
        const hasSelectedUser = $('.u_container.selected').length > 0;
        if (hasSelectedUser) {
            logger.debug('User has already selected a chat, skipping auto-selection.');
            return;
        }

        const firstAdmin = this.userList.find(u => u.user.role === 'admin');
        if (firstAdmin) {
            const adminName = firstAdmin.user.name;
            const $adminContainer = $('#u_' + adminName);

            if ($adminContainer.length > 0) {
                logger.info(`Automatically selecting admin "${adminName}" for user "${this.currentUser.name}".`);
                
                // Ensure the parent section is expanded.
                $adminContainer.closest('.user-section').addClass('active');

                // Emit an event to decouple the selection logic from other modules.
                if (typeof eventBus !== 'undefined') {
                    eventBus.emit('user:auto-select', { userName: adminName, element: $adminContainer });
                } else {
                    // Fallback for when eventBus is not available (not recommended).
                    logger.warn('eventBus not found. Using direct click simulation.');
                    $adminContainer.trigger('click');
                }
            }
        } else {
            logger.info('No online admins available for auto-selection. User can manually select contacts.');
        }
    }
    
    /**
     * Finds a user in the current list by their name.
     * @param {string} userName - The name of the user to find.
     * @returns {object|null} The user object or null if not found.
     */
    findUserByName(userName) {
        const userEntry = this.userList.find(u => u.user.name === userName);
        return userEntry ? userEntry.user : null;
    }

    /**
     * Returns the entire current user list.
     * @returns {Array} The user list.
     */
    getUserList() {
        return this.userList;
    }
    
    /**
     * Clears all users from the list and the DOM.
     */
    clearUserList() {
        const $container = $('.section-content');
        if ($container.length) {
            $container.empty();
        }
        this.userList = [];
        this.checkEmptySections();
    }

    /**
     * Destroys the manager and cleans up resources.
     */
    destroy() {
        logger.info('Destroying UserListManager...');
        this.clearUserList();
    }
}

// Create a singleton instance.
const userListManager = new UserListManager();

// Export to global scope
if (typeof window !== 'undefined') {
    window.userListManager = userListManager;
}

// Register with the page cleanup coordinator.
if (typeof pageCleanupCoordinator !== 'undefined') {
    pageCleanupCoordinator.registerCleanupTask('UserListManager', () => {
        if (userListManager) {
            userListManager.destroy();
        }
    }, 30);
}
