// 前端配置文件 - 本地备用版本
// 当服务器配置不可用时使用此文件

// 基础配置
window.AppConfig = {
    // 服务器配置 - 使用动态地址
    serverUrl: window.location.origin, // 动态获取当前地址
    
    // Socket配置
    socketConfig: {
        path: '/socket.io',
        reconnection: true,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 60000,
        reconnectionAttempts: 10,
        timeout: 20000,
        pingInterval: 25000,
        pingTimeout: 20000,
        transports: ['websocket', 'polling'],
        upgrade: true,
        rememberUpgrade: true,
        rejectUnauthorized: false,
        forceNew: false,
        maxHttpBufferSize: 100000000,
        compression: true,
        secure: false
    },
    
    // UI配置
    ui: {
        messageMaxLength: 500,
        maxImageSize: 5242880,
        scrollAnimationDuration: 300,
        toastDuration: 3000
    },
    
    // 消息配置
    message: {
        maxHistoryMessages: 100,
        enableSound: true,
        enableNotification: true
    },
    

    
    // 调试配置
    debug: {
        logLevel: 2, // 0=OFF, 1=ERROR, 2=WARN, 3=INFO, 4=DEBUG
        enablePerformanceMonitor: false
    },
    
    // 安全配置
    security: {
        maxMessageLength: 500,
        maxFileSize: 5242880
    }
};

// 确保配置加载完成
console.log('✅ 本地前端配置已加载');

// 如果是管理员页面，添加管理员配置
if (window.location.pathname.includes('admin')) {
    window.AppConfig.admin = {
        enableDebugMode: true,
        showUserDetails: true,
        enableMessageFiltering: true,
        maxAdminMessageHistory: 200
    };
    console.log('✅ 管理员配置已添加');
}