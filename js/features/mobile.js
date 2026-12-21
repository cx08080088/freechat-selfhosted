/**
 * Mobile Adaptation Module
 * Handles responsive layout and touch interactions for mobile devices.
 * NOTE: This class contains numerous platform-specific workarounds, especially for iOS.
 * Many of these can be replaced with modern CSS and JavaScript APIs (e.g., visualViewport).
 */
class MobileAdapter {
    constructor() {
        this.isMobile = this.detectMobile();
        this.isIOS = this.detectIOS();
        this.isAndroid = this.detectAndroid();
        // ... other properties
    }

    /**
     * Detects if the current device is a mobile device.
     * @returns {boolean} True if it's a mobile device.
     */
    detectMobile() {
        const userAgent = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
        const screenWidth = window.innerWidth <= 768;
        return userAgent || screenWidth;
    }

    /**
     * Detects if the current device is running iOS.
     * @returns {boolean} True if it's iOS.
     */
    detectIOS() {
        return /iPad|iPhone|iPod/.test(navigator.userAgent) || 
               (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    }

    /**
     * Detects if the current device is running Android.
     * @returns {boolean} True if it's Android.
     */
    detectAndroid() {
        return /Android/.test(navigator.userAgent);
    }

    /**
     * Detects if the browser is Safari.
     * @returns {boolean} True if it's Safari.
     */
    detectSafari() {
        const ua = navigator.userAgent.toLowerCase();
        return ua.includes('safari') && !ua.includes('chrome') && !ua.includes('android');
    }
    
    // ... other detection methods for Chrome, iOS, Android ...

    /**
     * Initializes mobile-specific functionality.
     */
    initialize() {
        if (this.isMobile) {
            $('body').addClass('mobile-device');
            if (this.isIOS) $('body').addClass('ios-device');
            if (this.isAndroid) $('body').addClass('android-device');

            this.bindMobileEvents();
            this.optimizeMobileInput();
        }

        if (this.isIOS || this.isSafari) {
            this.optimizeForIOS();
            // ✅ 添加 Safari 浏览器类，确保 CSS 样式生效
            if (this.isSafari) $('body').addClass('safari-browser');
        }

        $(window).on('resize', this.handleResponsiveLayout.bind(this));
        this.handleResponsiveLayout();
        this.setupViewport();
    }

    /**
     * Binds events specific to mobile interaction.
     */
    bindMobileEvents() {
        const bindClickAndTouch = (selector, handler) => {
            // 先解绑之前的事件，避免重复绑定
            $(document).off('click touchend', selector)
                      .off('touchstart', selector)
                      .off('touchcancel', selector);
            
            $(document).on('click touchend', selector, function(e) {
                // 防止重复触发：如果touchend已经触发，click就不再触发
                if (e.type === 'click' && e.handled === true) {
                    return false;
                }
                
                // 防止 firing both on the same interaction
                if (e.type === 'touchend') {
                    e.preventDefault();
                    e.handled = true;
                }
                
                handler.call(this, e);
                $(this).removeClass('touch-active');
            }).on('touchstart', selector, function() {
                $(this).addClass('touch-active');
            }).on('touchcancel', selector, function() {
                $(this).removeClass('touch-active');
            });
        };

        bindClickAndTouch('#menuBtn', this.toggleUserListPanel.bind(this));
        bindClickAndTouch('#closeUserListBtn, #overlay', this.hideUserListPanel.bind(this));

        $('#user-list-panel').on('click', '.u_container', (e) => {
            this.handleUserItemClick(e.currentTarget);
        });

        // Other mobile-specific event bindings can go here.
        this.addSwipeSupport();
    }

    /**
     * Handles responsive layout changes between mobile and desktop views.
     */
    handleResponsiveLayout() {
        const isMobileView = window.innerWidth <= 768;
        if (isMobileView) {
            // 移动端：保留 #left（当前用户信息栏）显示在顶部，只隐藏 #middle（用户列表）
            $('#left').show();  // ✅ 保持显示，作为顶部栏
            $('#middle').hide(); // ✅ 隐藏，通过菜单按钮打开
            $('#right').css({ 
                'left': '0', 
                'width': '100vw', 
                'top': '52px',  // 适配新的顶部栏高度 (60px → 52px)
                'height': 'calc(100vh - 52px)' 
            });
            $('body').addClass('mobile-layout');
        } else {
            $('#left, #middle').show();
            $('#right').css({ 'left': '350px', 'width': 'calc(100vw - 350px)', 'top': '0', 'height': '100vh' });
            $('body').removeClass('mobile-layout');
            this.hideUserListPanel();
        }
    }

    /**
     * Toggles the visibility of the user list panel on mobile.
     */
    toggleUserListPanel() {
        const $panel = $('#user-list-panel');
        const $overlay = $('#overlay');
        
        // 防止快速连续点击导致的闪烁
        if ($panel.hasClass('animating')) {
            return;
        }
        
        $panel.addClass('animating');
        
        if ($panel.hasClass('show')) {
            $panel.removeClass('show');
            $overlay.removeClass('show');
            setTimeout(() => {
                $panel.removeClass('animating');
            }, 300);
        } else {
            this.syncUserListData();
            $panel.addClass('show');
            $overlay.addClass('show');
            setTimeout(() => {
                $panel.removeClass('animating');
            }, 300);
        }
    }
    
    hideUserListPanel() {
        $('#user-list-panel').removeClass('show');
        $('#overlay').removeClass('show');
    }

    showUserListPanel() {
        $('#user-list-panel').addClass('show');
        $('#overlay').addClass('show');
    }

    /**
     * Synchronizes the content of the mobile user list with the desktop one.
     */
    syncUserListData() {
        const desktopContent = $('#middle .user-sections').html();
        $('#user-list-panel .user-sections').html(desktopContent);
        if (typeof userListManager !== 'undefined') {
            userListManager.checkEmptySections();
        }
    }

    /**
     * Handles clicks on a user item in the mobile list.
     * @param {HTMLElement} userItem - The clicked user item element.
     */
    handleUserItemClick(userItem) {
        this.hideUserListPanel();
        const $container = $(userItem).closest('.u_container');
        if ($container.length && typeof eventBinder !== 'undefined') {
            // Let the main event binder handle the chat switching logic.
            eventBinder.handleUserClick($container, true);
        }
    }

    /**
     * Applies optimizations for iOS and Safari.
     * NOTE: Many of these are workarounds for older iOS/Safari bugs. The modern approach
     * to handling the virtual keyboard is to use the `visualViewport` API.
     */
    optimizeForIOS() {
        logger.info('🧡 Applying iOS/Safari specific optimizations...');

        // Fix for 100vh issue in Safari. Sets a CSS variable to the actual inner height.
        const setViewportHeight = () => {
            const vh = window.innerHeight * 0.01;
            document.documentElement.style.setProperty('--vh', `${vh}px`);
        };
        setViewportHeight();
        window.addEventListener('resize', setViewportHeight);
        
        // Ensure input font sizes are at least 16px to prevent auto-zoom on focus.
        $('input, textarea').each(function() {
            if (parseInt($(this).css('font-size')) < 16) {
                $(this).css('font-size', '16px');
            }
        });
    }

    /**
     * Optimizes the mobile input experience, especially for iOS keyboard issues.
     */
    optimizeMobileInput() {
        const $textInput = $('#text');

        // On focus, add a class to the body to allow CSS to adapt the layout.
        $textInput.on('focus', () => {
            $('body').addClass('keyboard-open');
            // A small delay helps ensure the keyboard is fully visible before scrolling.
            setTimeout(() => {
                window.scrollTo(0, document.body.scrollHeight);
            }, 300);
        });

        // On blur, remove the class.
        $textInput.on('blur', () => {
            $('body').removeClass('keyboard-open');
        });
    }

    /**
     * Sets up the viewport meta tag for mobile devices.
     */
    setupViewport() {
        let viewportMeta = document.querySelector('meta[name="viewport"]');
        if (!viewportMeta) {
            viewportMeta = document.createElement('meta');
            viewportMeta.name = 'viewport';
            document.head.appendChild(viewportMeta);
        }
        // This content string is generally good for preventing user scaling and ensuring proper width.
        viewportMeta.content = 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover';
    }

    /**
     * Adds basic swipe gesture support for opening/closing the mobile user list.
     */
    addSwipeSupport() {
        let touchStartX = 0;
        $(document).on('touchstart', (e) => {
            // 防御性编程：检查touches是否存在且至少有一个元素
            if (e.touches && e.touches.length > 0) {
                touchStartX = e.touches[0].clientX;
            }
        }).on('touchend', (e) => {
            // 防御性编程：检查changedTouches是否存在且至少有一个元素
            if (!e.changedTouches || e.changedTouches.length === 0) {
                return;
            }
            
            const touchEndX = e.changedTouches[0].clientX;
            const deltaX = touchEndX - touchStartX;

            if (Math.abs(deltaX) > 50) { // Minimum swipe distance
                if (deltaX > 0 && !$('#user-list-panel').hasClass('show')) {
                    // Swiped right, show panel
                    this.showUserListPanel();
                } else if (deltaX < 0 && $('#user-list-panel').hasClass('show')) {
                    // Swiped left, hide panel
                    this.hideUserListPanel();
                }
            }
        });
    }
}

// Create a singleton instance at the beginning of the file to ensure it's available for other modules
const mobileAdapter = new MobileAdapter();

// Export to global scope
if (typeof window !== 'undefined') {
    window.mobileAdapter = mobileAdapter;
    // For module detection compatibility
    window.mobile = mobileAdapter;
}

// Initialize on DOM ready.
$(function() {
    if (typeof mobileAdapter !== 'undefined') {
        mobileAdapter.initialize();
    }
});
