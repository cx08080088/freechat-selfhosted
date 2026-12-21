/**
 * URL Helper Utility
 * 统一处理动态URL获取，避免硬编码地址
 */

window.urlHelper = {
    /**
     * 获取当前服务器的基础URL
     * @returns {string} 基础URL
     */
    getBaseUrl: function() {
        // 优先使用配置中的publicUrl
        if (window.AppConfig && window.AppConfig.publicUrl) {
            return window.AppConfig.publicUrl;
        }
        
        // 自动检测当前页面的协议和域名
        const protocol = window.location.protocol;
        const hostname = window.location.hostname;
        const port = window.location.port;
        
        // 构建基础URL
        let baseUrl = `${protocol}//${hostname}`;
        
        // 添加端口号（如果不是标准端口）
        if (port && ((protocol === 'http:' && port !== '80') || (protocol === 'https:' && port !== '443'))) {
            baseUrl += `:${port}`;
        }
        
        return baseUrl;
    },

    /**
     * 获取完整的API URL
     * @param {string} path - API路径，如 '/config/admin.json'
     * @returns {string} 完整的API URL
     */
    getApiUrl: function(path) {
        if (!path) {
            return this.getBaseUrl();
        }
        
        // 确保路径以 / 开头
        const normalizedPath = path.startsWith('/') ? path : `/${path}`;
        return `${this.getBaseUrl()}${normalizedPath}`;
    },

    /**
     * 获取Socket连接URL
     * @returns {string} Socket连接URL
     */
    getSocketUrl: function() {
        const baseUrl = this.getBaseUrl();
        
        // 如果是HTTPS，使用wss://，否则使用ws://
        const protocol = baseUrl.startsWith('https://') ? 'wss://' : 'ws://';
        const urlWithoutProtocol = baseUrl.replace(/^https?:\/\//, '');
        
        return `${protocol}${urlWithoutProtocol}`;
    },

    /**
     * 获取配置文件URL
     * @param {string} configName - 配置文件名，如 'admin.json'
     * @returns {string} 配置文件URL
     */
    getConfigUrl: function(configName) {
        return this.getApiUrl(`/config/${configName}`);
    },

    /**
     * 获取上传文件URL
     * @param {string} filename - 文件名
     * @returns {string} 文件URL
     */
    getFileUrl: function(filename) {
        return this.getApiUrl(`/uploads/${filename}`);
    },

    /**
     * 获取静态资源URL
     * @param {string} path - 静态资源路径
     * @returns {string} 静态资源URL
     */
    getStaticUrl: function(path) {
        return this.getApiUrl(path);
    },

    /**
     * 检查URL是否为当前域
     * @param {string} url - 要检查的URL
     * @returns {boolean} 是否为当前域
     */
    isSameOrigin: function(url) {
        try {
            const urlObj = new URL(url, window.location.origin);
            return urlObj.origin === window.location.origin;
        } catch (error) {
            return false;
        }
    },

    /**
     * 格式化相对路径为绝对路径
     * @param {string} path - 相对路径
     * @returns {string} 绝对路径
     */
    resolvePath: function(path) {
        if (!path) return this.getBaseUrl();
        
        // 如果已经是绝对URL，直接返回
        if (path.startsWith('http://') || path.startsWith('https://')) {
            return path;
        }
        
        // 如果以 // 开头，使用当前协议
        if (path.startsWith('//')) {
            return `${window.location.protocol}${path}`;
        }
        
        // 处理相对路径
        return this.getApiUrl(path);
    }
};

// 向后兼容的别名
window.getServerBaseUrl = window.urlHelper.getBaseUrl;
window.getApiUrl = window.urlHelper.getApiUrl;

console.log('✅ URL Helper 工具已加载');