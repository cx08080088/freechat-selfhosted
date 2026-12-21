/**
 * Application Initialization Module
 * Handles the application's startup process.
 * NOTE: This module is highly coupled with global objects (e.g., logger, socketConnection).
 * A future refactoring should use dependency injection to manage these dependencies.
 */
class AppInitializer {
    constructor() {
        this.initialized = false;
    }

    /**
     * Initializes the application.
     */
    async initialize() {
        if (this.initialized) {
            logger.warn('Application has already been initialized.');
            return;
        }

        if (typeof performanceMonitor !== 'undefined') {
            performanceMonitor.start('app-initialize');
        }
        logger.group('🚀 Starting application initialization');

        try {
            // Step 0: Preload configuration (critical first step)
            logger.info('0. Preloading configuration...');
            if (typeof configLoader !== 'undefined' && configLoader) {
                try {
                    await configLoader.load();
                    logger.debug('📋 Configuration preloaded successfully.');
                } catch (error) {
                    logger.warn('⚠️ Configuration preload failed, will use default settings:', error.message);
                }
            } else {
                logger.warn('⚠️ configLoader is not defined, skipping configuration preload.');
            }
            
            // Step 1: Check user login status
            logger.info('1. Checking user login status...');
            const currentUser = this.checkUserLogin();
            
            // Step 2: Initialize Socket connection only if the user is logged in
            if (currentUser) {
                logger.info('2. User is logged in, initializing Socket connection...');
                await this.initSocket();
                
                // Step 3: Bind Socket events
                logger.info('3. Binding Socket events...');
                this.bindSocketEvents();
            } else {
                logger.info('2. User not logged in, skipping Socket initialization.');
                logger.info('3. Waiting for user login to initialize Socket connection.');
            }

            // Step 4: Initialize friend manager
            logger.info('4. Initializing friend manager...');
            if (typeof friendManager !== 'undefined' && friendManager) {
                friendManager.loadFromStorage();
            }

            // Step 5: Initialize mobile adapter
            logger.info('5. Initializing mobile adapter...');
            if (typeof mobileAdapter !== 'undefined' && mobileAdapter) {
                mobileAdapter.initialize();
            }



            // Step 7: Bind UI events
            logger.info('7. Binding UI events...');
            if (typeof eventBinder !== 'undefined' && eventBinder) {
                eventBinder.bindAll();
            }

            // Step 8: Initialize UI state
            logger.info('8. Initializing UI state...');
            this.initUIState();

            this.initialized = true;
            
            if (typeof performanceMonitor !== 'undefined') {
                performanceMonitor.end('app-initialize');
            }
            
            this.verifyModules();
            
            logger.info('✅ Application initialized successfully.');
            logger.groupEnd();
            
            eventBus.emit('app:initialized');
        } catch (error) {
            logger.error('❌ Application initialization failed:', error);
            errorHandler.logError(error, { context: 'app-initialize' });
            logger.groupEnd();
        }
    }

    /**
     * Initializes the Socket.IO connection.
     */
    async initSocket() {
        if (typeof socketConnection === 'undefined') {
            logger.error('socketConnection is not defined. Cannot initialize socket.');
            return;
        }

        try {
            const hasExistingConnection = socketConnection.socket && socketConnection.isConnected;
            const hasRecoverableConnection = socketConnection.socket && !socketConnection.isConnected;
            
            if (hasExistingConnection) {
                logger.info('📡 Detected an existing valid Socket connection, skipping re-initialization.');
                this.bindSocketStatusEvents();
                this.startConnectionHealthCheck();
                return;
            }
            
            if (hasRecoverableConnection) {
                logger.info('🔄 Detected a recoverable Socket connection, attempting to reconnect.');
                await socketConnection.reconnect();
                this.bindSocketStatusEvents();
                this.startConnectionHealthCheck();
                return;
            }
            
            const navigationEntry = performance.getEntriesByType('navigation')[0];
            const isPageRefresh = navigationEntry && navigationEntry.type === 'reload';
            const currentUser = storageUtil.getObj('user');

            if (isPageRefresh && currentUser) {
                logger.info('🔄 Page refresh detected and user is logged in, re-initializing Socket connection.');
            } else {
                logger.info('🔌 Initializing a new Socket connection.');
            }
            
            await socketConnection.initialize();
            
            this.bindSocketStatusEvents();
            this.startConnectionHealthCheck();
            
        } catch (error) {
            logger.error('Socket connection initialization failed:', error);
            this.showConnectionError(error);
            await this.tryFallbackConnection();
        }
    }

    /**
     * Binds events related to the socket connection status.
     */
    bindSocketStatusEvents() {
        eventBus.on('connection:disconnect', (reason) => {
            logger.warn('Socket connection disconnected:', reason);
            this.showConnectionStatus('Connection lost', 'warning');
        });

        eventBus.on('connection:error', (error) => {
            logger.error('Socket connection error:', error);
            this.showConnectionStatus('Connection error', 'error');
        });

        eventBus.on('connection:reconnect', (attemptNumber) => {
            logger.info('Socket reconnected successfully. Attempts:', attemptNumber);
            this.showConnectionStatus('Reconnected', 'success');
            
            const currentUser = storageUtil.getObj('user');
            if (currentUser) {
                logger.info('Resending online status for user:', currentUser.name);
                socketConnection.emit('online_user', currentUser);
                
                if (currentUser.role === 'user') {
                    logger.info('User reconnected, sending hello to admins again.');
                    this.sendHelloToAdminAndSelect(currentUser);
                }
            }
        });

        eventBus.on('connection:reconnect_failed', () => {
            logger.error('Socket reconnection failed.');
            this.showConnectionStatus('Reconnection failed', 'error');
            this.showReconnectPrompt();
        });
    }

    /**
     * Starts a health check interval to monitor the socket connection.
     */
    startConnectionHealthCheck() {
        let healthCheckCount = 0;
        const intervalId = setInterval(() => {
            if (typeof socketConnection === 'undefined') {
                return;
            }
            
            healthCheckCount++;
            
            if (!socketConnection.isConnected || !socketConnection.socket || !socketConnection.socket.connected) {
                logger.warn(`[Health Check #${healthCheckCount}] Socket connection health check failed.`);
                
                const stats = socketConnection.getConnectionStats();
                if (stats.currentStatus === 'disconnected' && socketConnection.getReconnectAttempts() === 0 && healthCheckCount > 2) {
                    logger.info('🔄 Connection is unhealthy, attempting to reconnect...');
                    socketConnection.forceReconnect();
                } else if (stats.currentStatus === 'disconnected') {
                    logger.debug(`Connection is disconnected, but skipping reconnect (reconnect attempts: ${socketConnection.getReconnectAttempts()}, health checks: ${healthCheckCount})`);
                }
            }
        }, 90000); // 90 seconds
        
        if (typeof memoryManager !== 'undefined' && memoryManager) {
            memoryManager.registerInterval('connection-health-check', intervalId);
            logger.debug('📋 Connection health check timer registered with memory manager.');
        }
    }

    /**
     * Displays the connection status to the user.
     * @param {string} message - The status message.
     * @param {string} type - The message type ('success', 'warning', 'error').
     */
    showConnectionStatus(message, type) {
        logger.info(`Connection Status: ${message} (${type})`);
        
        const $status = $('#connection-status');
        if ($status.length > 0) {
            const colors = { success: 'green', warning: 'orange', error: 'red' };
            $status.text(message).css('color', colors[type] || 'black');
        }
    }

    /**
     * Shows a user-friendly connection error message.
     * @param {Error} error - The error object.
     */
    showConnectionError(error) {
        let userMessage = 'Network connection failed. Please check your network settings.';
        
        if (error.message.includes('timeout')) {
            userMessage = 'Connection timed out. The server may be unavailable.';
        } else if (error.message.includes('ECONNREFUSED')) {
            userMessage = 'Could not connect to the server. Please ensure the server is running.';
        }
        
        if (typeof errorHandler !== 'undefined' && errorHandler) {
            errorHandler.showUserError(userMessage);
        }
    }

    /**
     * Attempts to connect to fallback server URLs.
     */
    async tryFallbackConnection() {
        logger.info('Attempting fallback connection...');
        
        // These should ideally come from a configuration file.
        const fallbackUrls = ['http://localhost:3000', 'http://127.0.0.1:3000'];
        
        for (const url of fallbackUrls) {
            try {
                logger.info(`Attempting to connect to fallback server: ${url}`);
                await socketConnection.initialize(url);
                logger.info('Fallback connection successful.');
                return;
            } catch (error) {
                logger.warn(`Fallback connection failed for ${url}:`, error);
            }
        }
        
        logger.error('All fallback connection attempts failed.');
    }

    /**
     * Shows a prompt to the user to reconnect.
     */
    showReconnectPrompt() {
        if (confirm('The connection has been lost. Would you like to try reconnecting?')) {
            socketConnection.forceReconnect();
        }
    }

    /**
     * Checks the user's login status and updates the UI accordingly.
     */
    checkUserLogin() {
        const user = storageUtil.getObj('user');

        if (!user && window.IS_ADMIN_PAGE === false) {
            // Auto-login for non-admin pages without showing login interface
            this.loginNormalUser(); 
        } else if (!user && window.IS_ADMIN_PAGE === true) {
            $('#login').show();
            if (typeof uiRenderer !== 'undefined') {
                // Delay animation to prevent flashing
                setTimeout(() => {
                    uiRenderer.animate('#appName', 'rollIn');
                }, 100);
            }
        } else if (!user) {
            $('#login').show();
            if (typeof uiRenderer !== 'undefined') {
                // Delay animation to prevent flashing
                setTimeout(() => {
                    uiRenderer.animate('#appName', 'rollIn');
                }, 100);
            }
        } else {
            this.showMainInterface(user);
        }

        if (typeof userListManager !== 'undefined') {
            userListManager.clearUserList();
        }

        if (typeof messageManager !== 'undefined') {
            messageManager.disableChatButtons();
        }
        
        return storageUtil.getObj('user');
    }

    /**
     * Logs in a user, either automatically or with a given name.
     * @param {string} [uname] - The username. If not provided, a random one is generated.
     * @param {string} [role='user'] - The user's role.
     * @returns {User|null} The created user object or null.
     */
    loginUser(uname, role = 'user') {
        let user;
        const randomImg = 'img/pic' + Math.floor(Math.random() * 6 + 1) + '.jpg';

        if (!uname || uname.trim() === '') {
            const randomName = (typeof userNames !== 'undefined') 
                ? userNames.getRandomName() 
                : 'User' + Math.floor(Math.random() * 1000);
            user = new User(randomName, randomImg, null, role);
        } else {
            user = new User(uname.trim(), randomImg, null, role);
        }

        if (user) {
            user.save();
            logger.info(`Created user: ${user.name}, Role: ${user.role}`);
            this.showMainInterface(user);
            return user;
        }
        return null;
    }
    
    /**
     * Shows the main application interface.
     * @param {object} user - The user object.
     */
    showMainInterface(user) {
        logger.info('Showing main interface for user:', user.name);
        $('#login').hide();
        $('#main').css('display', 'flex');
        $('#myPic').attr('src', user.img || 'img/none.jpg').attr('title', user.name);
        $('#myName').text(user.name); // 设置移动端顶部用户名显示

        if (typeof socketConnection !== 'undefined' && socketConnection.isSocketConnected()) {
            logger.info('Immediately sending user online status.');
            socketConnection.emit('online_user', user);
            
            if (user.role === 'user') {
                this.sendHelloToAdminAndSelect(user);
            }
        } else {
            logger.info('Socket not yet connected, will send online status upon connection.');
        }
    }

    /**
     * Sends a "Hello" message to an admin and selects them in the user list.
     * @param {object} user - The current user.
     */
    sendHelloToAdminAndSelect(user) {
        logger.info('User is online, preparing to send "Hello" to an admin.');
        
        const onOnlineAdmins = (admins) => {
            if (admins && admins.length > 0) {
                const firstAdmin = admins[0];
                const adminName = firstAdmin.user.name;
                
                logger.info(`Found online admin: ${adminName}. Sending "Hello" message.`);
                
                if (typeof messageManager !== 'undefined') {
                    messageManager.switchChat(adminName);
                    
                    setTimeout(() => {
                        messageManager.sendTextMessage('Hello!!!');
                        logger.info(`✅ "Hello" message sent to admin: ${adminName}`);
                    }, 500);
                } else {
                    logger.warn('messageManager is not initialized, cannot send "Hello" message.');
                }
            } else {
                logger.warn('No online admins found.');
            }
        };

        // Set up the listener first to avoid a race condition.
        socketConnection.once('online_admins', onOnlineAdmins);
        
        // Now request the list.
        socketConnection.emit('get_online_admins');

        // Set a timeout to clean up the listener if no response is received.
        const timeoutId = setTimeout(() => {
            logger.warn('Timed out waiting for the online admin list.');
            socketConnection.off('online_admins', onOnlineAdmins);
        }, 5000);

        // Clean up the timeout if the event is received.
        socketConnection.once('online_admins', () => clearTimeout(timeoutId));
    }


    /**
     * Initializes the UI state.
     */
    initUIState() {
        this.fixMainLayout();
        
        if (typeof userListManager !== 'undefined') {
            userListManager.checkEmptySections();
        }

        if (typeof mobileAdapter !== 'undefined') {
            mobileAdapter.handleResponsiveLayout();
        }
    }
    
    /**
     * Fixes the main layout of the application.
     */
    fixMainLayout() {
        $('#main').css({ 'display': 'flex', 'flex-direction': 'row', 'width': '100vw', 'height': '100vh' });
        $('#left').css({ 'width': '60px', 'flex-shrink': '0' });
        $('#middle').css({ 'width': '260px', 'flex-shrink': '0' });
        $('#right').css({ 'flex': '1', 'min-width': '0' });
        logger.debug('✅ Main layout styles applied.');
    }
    
    /**
     * Verifies that all critical modules have been loaded.
     */
    verifyModules() {
        logger.group('🔍 Verifying module load status');
        
        const modules = {
            'storageUtil': typeof storageUtil, 'logger': typeof logger, 'config': typeof config,
            'eventBus': typeof eventBus, 'errorHandler': typeof errorHandler, 'memoryManager': typeof memoryManager,
            'socketConnection': typeof socketConnection, 'uiRenderer': typeof uiRenderer, 'modalManager': typeof modalManager,
            'messageManager': typeof messageManager, 'friendManager': typeof friendManager, 'userListManager': typeof userListManager,
            'mobileAdapter': typeof mobileAdapter, 'eventBinder': typeof eventBinder
        };
        
        let allLoaded = true;
        for (const [name, type] of Object.entries(modules)) {
            if (type !== 'undefined') {
                logger.debug(`  ✅ ${name}`);
            } else {
                logger.error(`  ❌ ${name} is not loaded`);
                allLoaded = false;
            }
        }
        
        if (allLoaded) {
            logger.info('✅ All critical modules are loaded.');
        } else {
            logger.warn('⚠️ Some modules failed to load, which may affect functionality.');
        }
        
        logger.groupEnd();
    }

    /**
     * Binds the core Socket.IO events.
     */
    bindSocketEvents() {
        if (typeof socketConnection === 'undefined') {
            logger.warn('socketConnection is not defined, cannot bind events.');
            return;
        }

        const socket = socketConnection.getSocket();
        if (!socket) {
            logger.warn('Socket instance has not been created, cannot bind events.');
            return;
        }

        logger.info('Binding core socket events...');

        if (socket._eventsBound) {
            logger.warn('Socket events have already been bound, skipping.');
            return;
        }

        socket.on('connect', () => {
            logger.info('✅ Socket connected successfully.');
            const user = storageUtil.getObj('user');
            if (user) {
                logger.info('Sending user online status:', user.name);
                socketConnection.emit('online_user', user);
            }
        });

        socket.on('online_user', (users) => {
            logger.info('Received online user list:', users.length, 'users');
            if (typeof userListManager !== 'undefined') {
                userListManager.updateOnlineUsers(users);
            }
        });

        socket.on('personal', (msgBody) => {
            logger.debug('📨 Received "personal" message via socket.');
            socketConnection.onMessageReceived('personal');
            if (typeof messageManager !== 'undefined') {
                messageManager.receiveMessage(msgBody);
            } else {
                logger.warn('⚠️ messageManager is not initialized, cannot receive message.');
            }
        });
        
        socket._eventsBound = true;
        logger.info('✅ Core socket events bound.');
    }

    /**
     * Handles user login.
     * @param {string} uname - The username.
     * @param {string} [password=''] - The password (for admin login).
     * @returns {Promise<boolean>} Whether the login was successful.
     */
    async login(uname, password = '') {
        if (window.IS_ADMIN_PAGE === false) {
            return this.loginNormalUser(uname);
        }
        return this.loginAdminUser(uname, password);
    }

    /**
     * Handles login for a normal user.
     * @param {string} uname - The username.
     * @returns {Promise<boolean>} True if successful.
     */
    async loginNormalUser(uname) {
        // Ensure login interface is hidden during auto-login
        $('#login').hide();
        
        const user = this.loginUser(uname, 'user');
        if (user) {
            try {
                logger.info('🔌 User logged in, initializing Socket connection...');
                await this.initSocket();
                this.bindSocketEvents();
                logger.info('✅ User login and Socket initialization complete.');
            } catch (error) {
                logger.error('❌ Socket initialization failed after login:', error);
                this.showConnectionError(error);
            }
            return true;
        }
        return false;
    }

    /**
     * Handles login for an admin user.
     * @param {string} uname - The username.
     * @param {string} password - The password.
     * @returns {Promise<boolean>} True if successful.
     */
    async loginAdminUser(uname, password) {
        const validation = User.validateName(uname);
        if (!validation.valid) {
            toast.show(validation.message, 'warning');
            return false;
        }

        if (!password || password.trim() === '') {
            toast.show('Please enter the admin password.', 'warning');
            return false;
        }

        // Wait for admin config to load
        let waitTime = 0;
        while (!window.adminConfig && waitTime < 5000) {
            await new Promise(resolve => setTimeout(resolve, 100));
            waitTime += 100;
        }

        let { adminKeys = ['CHANGE_ME_ADMIN_KEY'], enableAdminAuth = true } = window.adminConfig || {};

        if (enableAdminAuth && !adminKeys.includes(password)) {
            toast.show('Incorrect password. Please try again.', 'error');
            return false;
        }

        logger.info('Admin password validation successful.');
        const user = this.loginUser(uname, 'admin');

        if (user) {
            try {
                logger.info('🔌 Admin logged in, initializing Socket connection...');
                await this.initSocket();
                this.bindSocketEvents();
                logger.info('✅ Admin login and Socket initialization complete.');
            } catch (error) {
                logger.error('❌ Socket initialization failed after admin login:', error);
                this.showConnectionError(error);
            }
            return true;
        }
        return false;
    }

    /**
     * Handles user logout.
     */
    logout() {
        if (socketConnection) {
            logger.info('User logging out, disconnecting socket.');
            socketConnection.disconnect();
        }

        User.remove();

        $('#main').css('display', 'none');
        $('#login').show();

        if (typeof messageManager !== 'undefined') {
            messageManager.clearCurrentChat();
        }
        if (typeof userListManager !== 'undefined') {
            userListManager.clearUserList();
        }
    }
    
    /**
     * Re-initializes the application.
     */
    reinitialize() {
        this.initialized = false;
        this.initialize();
    }
}

// Create a singleton instance
const appInitializer = new AppInitializer();

// Expose to the global scope for backward compatibility
if (typeof window !== 'undefined') {
    window.init = appInitializer;
    // Expose login function globally for HTML onclick handlers
    window.login = async function(uname, password) {
        const usernameInput = document.querySelector('.nickname-input');
        const passwordInput = document.querySelector('.password-input');
        
        uname = uname || (usernameInput ? usernameInput.value.trim() : '');
        password = password || (passwordInput ? passwordInput.value.trim() : '');
        
        return await appInitializer.login(uname, password);
    };
}

$(function() {
    // Hide all modals on page load to prevent any from showing unexpectedly
    if (typeof modalManager !== 'undefined' && modalManager) {
        modalManager.hideAll();
    } else {
        // Fallback: hide modals directly if modalManager is not available yet
        $('.modal, .image-preview-modal').hide();
    }
    
    // Ensure login interface is hidden on page load for non-admin pages
    if (window.IS_ADMIN_PAGE === false) {
        $('#login').hide();
        $('#main').css('display', 'flex');
    }
    
    $('.nickname-input, .password-input').on('keypress', async function(e) {
        if (e.which === 13) { // Enter key
            const uname = $('.nickname-input').val().trim();
            const password = $('.password-input').val().trim();
            await appInitializer.login(uname, password);
        }
    });

    window.userHasInteracted = false;
    const interactionEvents = ['click', 'touchstart', 'keydown'];
    const handleUserInteraction = () => {
        window.userHasInteracted = true;
        interactionEvents.forEach(event => {
            document.removeEventListener(event, handleUserInteraction);
        });
        logger.debug('User has interacted with the page, enabling audio playback.');
    };
    
    interactionEvents.forEach(event => {
        document.addEventListener(event, handleUserInteraction, { once: true });
    });
    
    setTimeout(() => {
        appInitializer.initialize();
    }, 100);
});

// For backward compatibility of the enter-to-send feature in the chat input
function enterDown(event) {
    event.preventDefault();
    $('#sentBtn').click();
}

// Expose enterDown to global scope for HTML onkeydown handlers
if (typeof window !== 'undefined') {
    window.enterDown = enterDown;
}
