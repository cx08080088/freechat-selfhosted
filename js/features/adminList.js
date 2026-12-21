/**
 * Online Admin List UI Component
 * Displays a list of currently online administrators in the sidebar.
 * NOTE: This is a UI component and should ideally be in the 'js/ui' directory.
 */
class AdminList {
    constructor() {
        this.admins = [];
        this.init();
    }

    /**
     * Initializes the component, creates the container, and binds events.
     */
    init() {
        // Create the main UI container for the admin list.
        this.container = $('<div class="admin-list-container"></div>');
        $('#sidebar').append(this.container);
        
        // NOTE: The styles for this component should be moved to a dedicated .css file
        // (e.g., 'css/admin-list.css') and loaded via a <link> tag in the HTML.
        // Injecting styles via JavaScript is not a good practice.
        this.addStyles(); 
        
        // Listen for the 'online_admins' event to update the list.
        if (typeof eventBus !== 'undefined') {
            eventBus.on('online_admins', (admins) => this.updateAdminList(admins));
        }
        
        // Request the initial list of admins.
        if (typeof messageManager !== 'undefined') {
            messageManager.getOnlineAdmins();
        }
    }
    
    /**
     * Injects the necessary CSS for this component into the document head.
     * @deprecated This method is not a good practice. CSS should be in a separate file.
     */
    addStyles() {
        const styleId = 'admin-list-styles';
        if (document.getElementById(styleId)) return; // Prevent duplicate styles

        const style = document.createElement('style');
        style.id = styleId;
        style.textContent = `
            .admin-list-container {
                padding: 10px;
                background: #f5f5f5;
                border-bottom: 1px solid #e0e0e0;
            }
            .admin-list-title {
                font-weight: bold;
                margin-bottom: 8px;
                color: #666;
            }
            .admin-list {
                list-style: none;
                padding: 0;
                margin: 0;
            }
            .admin-item {
                padding: 6px 0;
                display: flex;
                align-items: center;
            }
            .admin-avatar {
                width: 24px;
                height: 24px;
                border-radius: 50%;
                margin-right: 8px;
                background-size: cover;
                background-position: center;
            }
            .admin-name {
                font-size: 13px;
                color: #333;
            }
        `;
        document.head.appendChild(style);
    }
    
    /**
     * Updates the internal list of admins and re-renders the component.
     * @param {Array} admins - The new list of online admin users.
     */
    updateAdminList(admins) {
        this.admins = admins || [];
        this.render();
    }
    
    /**
     * Renders the admin list UI based on the current state.
     */
    render() {
        this.container.empty();
        
        if (this.admins.length === 0) {
            this.container.hide();
            return;
        }
        
        this.container.show();
        
        this.container.append('<div class="admin-list-title">Online Admins</div>');
        const $list = $('<ul class="admin-list"></ul>').appendTo(this.container);
        
        this.admins.forEach(admin => {
            const avatarUrl = admin.user.img || 'img/none.jpg';
            const $avatar = $('<div>', {
                class: 'admin-avatar',
                style: `background-image: url('${avatarUrl}')`
            });
            const $name = $('<span>', { class: 'admin-name', text: admin.user.name });
            
            $('<li>', { class: 'admin-item' }).append($avatar, $name).appendTo($list);
        });
    }
}

// Create a singleton instance.
const adminList = new AdminList();