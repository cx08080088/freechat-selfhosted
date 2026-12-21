/**
 * Toast Notification System
 * For displaying user-friendly, non-blocking messages.
 */
class Toast {
    constructor() {
        this.container = null;
        this.toasts = [];
        this.maxToasts = 5;
        this.defaultDuration = 3000;
        this.initialized = false;

        // Defer initialization until the DOM is ready.
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => this.init());
        } else {
            this.init();
        }
    }

    /**
     * Initializes the toast container and injects styles.
     */
    init() {
        if (this.initialized) return;
        if (!document.body) {
            setTimeout(() => this.init(), 100);
            return;
        }

        this._addStyles();
        
        this.container = document.createElement('div');
        this.container.className = 'toast-container';
        document.body.appendChild(this.container);
        
        this.initialized = true;
    }

    /**
     * Injects the CSS for the toast component.
     * @private
     * NOTE: It is a better practice to move these styles to a dedicated .css file
     * and link it in the HTML to separate concerns and allow for caching.
     */
    _addStyles() {
        const styleId = 'toast-component-styles';
        if (document.getElementById(styleId)) return;

        const style = document.createElement('style');
        style.id = styleId;
        style.textContent = `
            .toast-container {
                position: fixed;
                top: 20px;
                right: 20px;
                z-index: 9999;
                display: flex;
                flex-direction: column;
                gap: 10px;
            }
            .toast {
                min-width: 250px;
                max-width: 400px;
                padding: 12px 16px;
                border-radius: 4px;
                box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
                display: flex;
                align-items: center;
                gap: 10px;
                font-size: 14px;
                line-height: 1.4;
                opacity: 0;
                transform: translateX(100%);
                transition: opacity 0.3s ease, transform 0.3s ease;
            }
            .toast.show {
                opacity: 1;
                transform: translateX(0);
            }
            .toast.info { background-color: #e6f7ff; color: #1890ff; border-left: 4px solid #1890ff; }
            .toast.success { background-color: #f6ffed; color: #52c41a; border-left: 4px solid #52c41a; }
            .toast.warning { background-color: #fffbe6; color: #faad14; border-left: 4px solid #faad14; }
            .toast.error { background-color: #fff2f0; color: #f5222d; border-left: 4px solid #f5222d; }
            .toast-icon { font-size: 18px; }
            .toast-message { flex-grow: 1; }
            .toast-close { margin-left: auto; cursor: pointer; border: none; background: none; font-size: 18px; opacity: 0.6; }
            .toast-close:hover { opacity: 1; }
        `;
        document.head.appendChild(style);
    }

    /**
     * Shows a toast message.
     * @param {string} message - The message content.
     * @param {string} [type='info'] - The type of toast: 'info', 'success', 'warning', or 'error'.
     * @param {number} [duration=3000] - The duration in ms. 0 means it won't auto-dismiss.
     * @returns {HTMLElement|null} The created toast element or null if not initialized.
     */
    show(message, type = 'info', duration = this.defaultDuration) {
        if (!this.initialized) {
            setTimeout(() => this.show(message, type, duration), 100);
            return null;
        }

        if (this.toasts.length >= this.maxToasts) {
            this.remove(this.toasts[0]);
        }

        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        
        toast.innerHTML = `
            <span class="toast-icon">${this._getIcon(type)}</span>
            <div class="toast-message"></div>
            <button class="toast-close">&times;</button>
        `;
        toast.querySelector('.toast-message').textContent = message;
        
        toast.querySelector('.toast-close').addEventListener('click', () => this.remove(toast));
        
        this.container.appendChild(toast);
        this.toasts.push(toast);
        
        // Trigger the show animation
        setTimeout(() => toast.classList.add('show'), 10);
        
        if (duration > 0) {
            setTimeout(() => this.remove(toast), duration);
        }
        
        return toast;
    }

    /**
     * Removes a toast message from the view.
     * @param {HTMLElement} toast - The toast element to remove.
     */
    remove(toast) {
        if (!toast || !toast.parentNode) return;
        
        toast.classList.remove('show');
        
        // Wait for the fade-out animation to complete before removing from DOM.
        setTimeout(() => {
            if (toast.parentNode) {
                toast.parentNode.removeChild(toast);
            }
            const index = this.toasts.indexOf(toast);
            if (index > -1) {
                this.toasts.splice(index, 1);
            }
        }, 300);
    }

    /**
     * Gets an appropriate emoji icon for the toast type.
     * @private
     * @param {string} type - The toast type.
     * @returns {string} An emoji.
     */
    _getIcon(type) {
        switch (type) {
            case 'success': return '✅';
            case 'warning': return '⚠️';
            case 'error':   return '❌';
            case 'info':
            default:        return 'ℹ️';
        }
    }

    /**
     * Clears all visible toasts.
     */
    clearAll() {
        [...this.toasts].forEach(toast => this.remove(toast));
    }
}

// Create and export a singleton instance.
const toast = new Toast();
window.toast = toast;