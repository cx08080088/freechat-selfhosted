/**
 * Friend Management Module
 * Handles adding, removing, and blocking friends. This class should only manage
 * friend-related data and should not directly manipulate the DOM.
 */
class FriendManager {
    constructor() {
        this.friends = [];
        this.blockedUsers = [];
        this.loadFromStorage();
    }

    /**
     * Loads friend and blocked user lists from local storage.
     */
    loadFromStorage() {
        this.friends = storageUtil.getObj('friends') || [];
        this.blockedUsers = storageUtil.getObj('blockedUsers') || [];
        logger.info(`Loaded ${this.friends.length} friends and ${this.blockedUsers.length} blocked users from storage.`);
    }

    /**
     * Saves the current friend and blocked user lists to local storage.
     */
    saveToStorage() {
        storageUtil.setObj('friends', this.friends);
        storageUtil.setObj('blockedUsers', this.blockedUsers);
        logger.debug('Friend and blocked lists saved to storage.');
    }

    /**
     * Checks if a user is a friend.
     * @param {string} userName - The username to check.
     * @returns {boolean} True if the user is a friend.
     */
    isFriend(userName) {
        return this.friends.includes(userName);
    }

    /**
     * Adds a user to the friends list.
     * @param {string} userName - The username to add.
     * @returns {boolean} True if the friend was added successfully.
     */
    addFriend(userName) {
        if (!userName) {
            logger.warn('Cannot add friend: username is empty.');
            return false;
        }

        const currentUser = storageUtil.getObj('user');
        if (currentUser && userName === currentUser.name) {
            logger.warn('Cannot add yourself as a friend.');
            return false;
        }

        if (this.isFriend(userName)) {
            logger.warn(`User "${userName}" is already a friend.`);
            return false;
        }

        this.friends.push(userName);
        this.saveToStorage();
        eventBus.emit('friend:added', { userName });
        logger.info(`User "${userName}" has been added as a friend.`);
        return true;
    }

    /**
     * Removes a user from the friends list.
     * @param {string} userName - The username to remove.
     * @returns {boolean} True if the friend was removed successfully.
     */
    removeFriend(userName) {
        const index = this.friends.indexOf(userName);
        if (index > -1) {
            this.friends.splice(index, 1);
            this.saveToStorage();
            eventBus.emit('friend:removed', { userName });
            logger.info(`User "${userName}" has been removed from friends.`);
            return true;
        }
        return false;
    }

    /**
     * Returns a copy of the friends list.
     * @returns {Array<string>} The list of friends.
     */
    getFriends() {
        return [...this.friends];
    }

    /**
     * Checks if a user is blocked.
     * @param {string} userName - The username to check.
     * @returns {boolean} True if the user is blocked.
     */
    isBlocked(userName) {
        return this.blockedUsers.includes(userName);
    }

    /**
     * Adds a user to the blocked list.
     * @param {string} userName - The username to block.
     * @returns {boolean} True if the user was blocked successfully.
     */
    blockUser(userName) {
        if (!userName) {
            logger.warn('Cannot block user: username is empty.');
            return false;
        }

        const currentUser = storageUtil.getObj('user');
        if (currentUser && userName === currentUser.name) {
            logger.warn('You cannot block yourself.');
            return false;
        }

        if (this.isBlocked(userName)) {
            logger.warn(`User "${userName}" is already blocked.`);
            return false;
        }

        this.blockedUsers.push(userName);
        this.saveToStorage();
        
        // Emit an event for the UI to handle, instead of direct DOM manipulation.
        eventBus.emit('friend:blocked', { userName });
        logger.info(`User "${userName}" has been blocked.`);

        return true;
    }

    /**
     * Removes a user from the blocked list.
     * @param {string} userName - The username to unblock.
     * @returns {boolean} True if the user was unblocked successfully.
     */
    unblockUser(userName) {
        const index = this.blockedUsers.indexOf(userName);
        if (index > -1) {
            this.blockedUsers.splice(index, 1);
            this.saveToStorage();
            
            // Emit an event for the UI to handle.
            eventBus.emit('friend:unblocked', { userName });
            logger.info(`User "${userName}" has been unblocked.`);
            
            return true;
        }
        return false;
    }

    /**
     * Returns a copy of the blocked users list.
     * @returns {Array<string>} The list of blocked users.
     */
    getBlockedUsers() {
        return [...this.blockedUsers];
    }

    /**
     * Finds a user by their name or FCID.
     * NOTE: This is inefficient (O(n)). For better performance, the user list
     * should be stored in a Map for O(1) lookups.
     * @param {string} input - The username or FCID.
     * @param {Array} userList - The list of all users to search through.
     * @returns {object|null} The found user object or null.
     */
    findUserByIdOrFcid(input, userList) {
        if (!input || !userList) return null;

        // First, try to find by name.
        const userByName = userList.find(u => u.user.name === input);
        if (userByName) return userByName.user;

        // If not found, try to find by FCID.
        const fcid = parseInt(input, 10);
        if (!isNaN(fcid)) {
            const userByFcid = userList.find(u => u.user.fcid === fcid);
            if (userByFcid) return userByFcid.user;
        }

        return null;
    }

    /**
     * Clears the entire friends list.
     */
    clearFriends() {
        this.friends = [];
        this.saveToStorage();
        eventBus.emit('friend:list-cleared');
        logger.info('All friends have been cleared.');
    }

    /**
     * Clears the entire blocked users list.
     */
    clearBlockedUsers() {
        this.blockedUsers = [];
        this.saveToStorage();
        eventBus.emit('friend:block-list-cleared');
        logger.info('All blocked users have been cleared.');
    }
}

// Create a singleton instance.
const friendManager = new FriendManager();

// Export to global scope
if (typeof window !== 'undefined') {
    window.friendManager = friendManager;
}
