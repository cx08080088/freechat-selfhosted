/**
 * 连接诊断脚本
 * 用于快速诊断前端配置和连接问题
 */

// 诊断函数
function diagnoseConnection() {
    console.group('🔍 FreeChat 连接诊断');
    
    // 1. 环境信息
    console.log('📍 环境信息:');
    console.log('  当前URL:', window.location.href);
    console.log('  主机:', window.location.hostname);
    console.log('  协议:', window.location.protocol);
    console.log('  端口:', window.location.port);
    console.log('  Origin:', window.location.origin);
    
    // 2. 环境检测
    const isProduction = window.location.hostname === 'chat.example.com' || 
                        window.location.protocol === 'https:';
    console.log('🏭 环境检测:', isProduction ? '生产环境' : '开发环境');
    
    // 3. 配置检查
    console.log('⚙️ 配置检查:');
    
    // 检查全局配置
    if (window.AppConfig) {
        console.log('  ✅ window.AppConfig 存在');
        console.log('  服务器URL:', window.AppConfig.serverUrl);
        console.log('  Socket配置:', window.AppConfig.socketConfig);
    } else {
        console.log('  ❌ window.AppConfig 不存在');
    }
    
    // 检查配置加载器
    if (typeof configLoader !== 'undefined') {
        console.log('  ✅ configLoader 存在');
        try {
            const config = configLoader.getConfig();
            console.log('  配置对象:', config);
            console.log('  服务器地址:', configLoader.getServerUrl());
        } catch (error) {
            console.log('  ❌ 配置获取失败:', error.message);
        }
    } else {
        console.log('  ❌ configLoader 不存在');
    }
    
    // 4. Socket连接检查
    console.log('🔌 Socket连接检查:');
    if (typeof socketConnection !== 'undefined') {
        console.log('  ✅ socketConnection 存在');
        console.log('  连接状态:', socketConnection.isConnected ? '已连接' : '未连接');
        console.log('  Socket ID:', socketConnection.socket ? socketConnection.socket.id : 'null');
        
        if (socketConnection.socket) {
            console.log('  Socket URL:', socketConnection.socket.io.uri);
        }
    } else {
        console.log('  ❌ socketConnection 不存在');
    }
    
    // 5. 预期连接地址
    console.log('🎯 预期连接地址:');
    const expectedUrl = isProduction ? 
        'https://chat.example.com' : 
        'http://127.0.0.1:3000';
    console.log('  应该连接到:', expectedUrl);
    
    // 6. 网络测试建议
    console.log('🌐 网络测试建议:');
    if (isProduction) {
        console.log('  1. 检查 https://chat.example.com 是否可访问');
        console.log('  2. 检查 https://chat.example.com/config/frontend.json');
        console.log('  3. 检查防火墙和SSL证书');
    } else {
        console.log('  1. 检查本地服务器是否启动: node server.js');
        console.log('  2. 检查 http://127.0.0.1:3000 是否可访问');
        console.log('  3. 检查 http://127.0.0.1:3000/config/frontend.json');
    }
    
    console.groupEnd();
}

// 自动运行诊断
if (typeof window !== 'undefined') {
    // 延迟执行，确保所有模块加载完成
    setTimeout(diagnoseConnection, 2000);
}

// 导出到全局，方便手动调用
if (typeof window !== 'undefined') {
    window.diagnoseConnection = diagnoseConnection;
}

// Node.js环境导出
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { diagnoseConnection };
}