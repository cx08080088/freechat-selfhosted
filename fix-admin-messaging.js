/**
 * 管理员之间消息发送修复脚本
 * 解决管理员与管理员之间只有一方能正常发送接收消息的问题
 */

// 修复管理员消息显示逻辑
window.fixAdminMessaging = function() {
    console.log('🔧 开始修复管理员消息功能...');
    
    // 1. 修复用户列表过滤逻辑
    if (typeof userListManager !== 'undefined' && userListManager) {
        // 保存原始过滤方法
        const originalFilterUsers = userListManager.filterUsers;
        
        userListManager.filterUsers = function(users, currentUser) {
            console.log('🔍 修复后的用户过滤逻辑, 当前用户:', currentUser.name, '角色:', currentUser.role);
            
            if (currentUser.role === 'admin') {
                // 管理员可以看到所有在线用户（包括其他管理员）
                const filteredUsers = users.filter(u => u.user.name !== currentUser.name);
                console.log('✅ 管理员可见用户:', filteredUsers.map(u => `${u.user.name}(${u.user.role})`));
                return filteredUsers;
            } else {
                // 普通用户只能看到管理员
                const filteredUsers = users.filter(u => 
                    u.user.name !== currentUser.name && u.user.role === 'admin'
                );
                console.log('✅ 普通用户可见管理员:', filteredUsers.map(u => u.user.name));
                return filteredUsers;
            }
        };
        
        console.log('✅ 用户列表过滤逻辑已修复');
    }
    
    // 2. 修复消息接收逻辑
    if (typeof messageManager !== 'undefined' && messageManager) {
        // 保存原始接收消息方法
        const originalReceiveMessage = messageManager.receiveMessage;
        
        messageManager.receiveMessage = function(msgBody) {
            console.log('📨 修复后的消息接收:', msgBody);
            
            const currentUser = storageUtil.getObj('user');
            if (!currentUser) return;
            
            // 检查消息是否是发给当前用户的
            const isForMe = msgBody.to === currentUser.name;
            const isFromMe = msgBody.from.name === currentUser.name;
            
            console.log('🎯 消息路由检查 - 发给谁:', msgBody.to, '谁发的:', msgBody.from.name, '当前用户:', currentUser.name);
            console.log('📍 消息状态 - 是发给我的:', isForMe, '是我发的:', isFromMe);
            
            // 如果消息是发给当前用户的，或者是当前用户发送的消息
            if (isForMe || isFromMe) {
                // 如果是管理员之间的消息，特殊处理
                if (currentUser.role === 'admin' && msgBody.from.role === 'admin') {
                    console.log('👥 管理员之间消息，特殊处理');
                    
                    // 确保发送者在用户列表中
                    if (!isFromMe) {
                        this.ensureUserInList(msgBody.from);
                    }
                }
                
                // 调用原始接收方法
                return originalReceiveMessage.call(this, msgBody);
            } else {
                console.log('⏭️ 消息不是发给当前用户的，跳过处理');
            }
        };
        
        // 添加确保用户在列表中的方法
        messageManager.ensureUserInList = function(user) {
            console.log('👤 确保用户在列表中:', user.name);
            
            // 检查用户元素是否存在
            const userElement = $('#u_' + user.name);
            if (userElement.length === 0) {
                console.log('➕ 用户不在列表中，动态添加');
                
                // 动态添加用户到列表
                if (typeof uiRenderer !== 'undefined' && uiRenderer) {
                    const userHtml = uiRenderer.renderUser({
                        user: user,
                        id: 'temp_' + Date.now()
                    });
                    
                    // 添加到第一个用户分组
                    const firstSection = $('.user-section:first .section-content');
                    if (firstSection.length > 0) {
                        firstSection.append(userHtml);
                        console.log('✅ 用户已动态添加到列表');
                    }
                }
            }
        };
        
        console.log('✅ 消息接收逻辑已修复');
    }
    
    // 3. 修复消息发送逻辑
    if (typeof messageManager !== 'undefined' && messageManager) {
        // 添加通用的 sendMessage 方法（如果不存在）
        if (!messageManager.sendMessage) {
            messageManager.sendMessage = function(msg, type = 'text') {
                console.log('📤 修复后的消息发送:', msg, '类型:', type);
                
                const currentChat = this.currentChat;
                const currentUser = storageUtil.getObj('user');
                
                if (!currentChat || !currentUser) {
                    console.error('❌ 无法发送消息：缺少聊天对象或用户信息');
                    return false;
                }
                
                console.log('🎯 发送消息 - 发送者:', currentUser.name, '接收者:', currentChat);
                
                let result;
                if (type === 'text' && typeof msg === 'string') {
                    result = this.sendTextMessage(msg);
                } else if (typeof msg === 'object' && msg.type) {
                    // 处理文件消息或其他对象消息
                    result = this.sendMessageObject(msg);
                } else {
                    console.error('❌ 不支持的消息类型:', type, msg);
                    return false;
                }
                
                // 如果是管理员之间的消息，额外处理
                if (currentUser.role === 'admin') {
                    console.log('👥 管理员发送消息，额外处理');
                    
                    // 确保接收者在发送者的用户列表中
                    this.ensureUserInList({ name: currentChat, role: 'admin' });
                }
                
                return result;
            };
            
            // 添加发送消息对象的方法
            messageManager.sendMessageObject = function(messageObj) {
                if (!messageObj.id) {
                    messageObj.id = this.generateMessageId();
                }
                
                // 转换文件数据结构以匹配渲染器期望的格式
                if (messageObj.fileData && messageObj.type) {
                    const isImage = messageObj.type === 'image';
                    const fileName = messageObj.msg || 'file';
                    
                    // 创建 fileData URL（如果是 base64）
                    let downloadUrl = messageObj.fileData;
                    if (messageObj.fileData.startsWith('data:')) {
                        // 对于 base64 数据，直接使用作为 src
                        downloadUrl = messageObj.fileData;
                    } else {
                        // 如果不是 base64，假设是 URL
                        downloadUrl = messageObj.fileData;
                    }
                    
                    // 转换为渲染器期望的 fileInfo 格式
                    messageObj.fileInfo = {
                        originalName: fileName,
                        name: fileName,
                        mimetype: isImage ? `image/${fileName.split('.').pop() || 'png'}` : 'application/octet-stream',
                        size: 0, // 无法从 base64 轻松获取大小
                        url: downloadUrl,
                        uploading: false
                    };
                    
                    // 保持原始类型，让渲染器能正确处理
                    // messageObj.type 保持不变 ('image' 或 'file')
                }
                
                // 通过socket发送消息
                if (typeof socketConnection !== 'undefined' && socketConnection) {
                    // Use the connection manager emit() to ensure consistent behavior
                    socketConnection.emit('personal', messageObj);
                    return true;
                } else {
                    console.error('❌ Socket连接不可用');
                    return false;
                }
            };
        }
        
        console.log('✅ 消息发送逻辑已修复');
    }
    
    // 4. 修复Socket事件绑定
    if (typeof socketConnection !== 'undefined' && socketConnection) {
        // 重新绑定personal事件 - 修复Android环境兼容性问题
        socketConnection.off('personal');
        socketConnection.on('personal', (msgBody) => {
            console.log('🔌 修复后的personal事件:', msgBody);
            
            if (typeof messageManager !== 'undefined' && messageManager) {
                messageManager.receiveMessage(msgBody);
            }
        });
        
        console.log('✅ Socket事件绑定已修复');
    }
    
    // 5. 强制刷新用户列表
    if (typeof userListManager !== 'undefined' && userListManager) {
        setTimeout(() => {
            console.log('🔄 强制刷新用户列表...');
            
            // 请求在线用户列表
            if (typeof socketConnection !== 'undefined' && socketConnection && socketConnection.isSocketConnected()) {
                socketConnection.emit('get_online_users');
            }
            
            // 重新渲染用户列表
            if (userListManager.users && userListManager.users.length > 0) {
                const currentUser = storageUtil.getObj('user');
                const filteredUsers = userListManager.filterUsers(userListManager.users, currentUser);
                console.log('📋 刷新后用户列表:', filteredUsers.map(u => `${u.user.name}(${u.user.role})`));
            }
        }, 1000);
    }
    
    console.log('🎉 管理员消息功能修复完成！');
    return true;
};

// 诊断管理员消息功能
window.diagnoseAdminMessaging = function() {
    console.log('🔍 开始诊断管理员消息功能...');
    
    // 延迟执行诊断，确保所有模块都已初始化
    setTimeout(() => {
        try {
            const diagnostics = {
                currentUser: null,
                socketConnected: false,
                messageManager: false,
                userListManager: false,
                onlineUsers: [],
                visibleUsers: []
            };
            
            // 1. 检查当前用户
            const currentUser = storageUtil.getObj('user');
            if (currentUser) {
                diagnostics.currentUser = {
                    name: currentUser.name,
                    role: currentUser.role
                };
                console.log('✅ 当前用户:', currentUser.name, '角色:', currentUser.role);
            } else {
                console.error('❌ 当前用户信息不存在');
                return null;
            }
            
            // 2. 检查Socket连接
            if (typeof socketConnection !== 'undefined' && socketConnection) {
                diagnostics.socketConnected = socketConnection.isSocketConnected();
                console.log('Socket连接状态:', diagnostics.socketConnected ? '✅ 已连接' : '❌ 未连接');
            } else {
                console.error('❌ Socket连接对象不存在');
            }
            
            // 3. 检查管理器
            try {
                diagnostics.messageManager = typeof messageManager !== 'undefined' && messageManager;
                diagnostics.userListManager = typeof userListManager !== 'undefined' && userListManager;
                console.log('MessageManager:', diagnostics.messageManager ? '✅' : '❌');
                console.log('UserListManager:', diagnostics.userListManager ? '✅' : '❌');
            } catch (error) {
                console.error('❌ 检查管理器时出错:', error.message);
                diagnostics.messageManager = false;
                diagnostics.userListManager = false;
            }
            
            // 4. 检查在线用户
            if (diagnostics.userListManager && userListManager.users) {
                diagnostics.onlineUsers = userListManager.users.map(u => ({
                    name: u.user.name,
                    role: u.user.role
                }));
                console.log('在线用户:', diagnostics.onlineUsers);
                
                // 检查可见用户
                if (currentUser) {
                    diagnostics.visibleUsers = userListManager.filterUsers(userListManager.users, currentUser);
                    console.log('可见用户:', diagnostics.visibleUsers.map(u => `${u.user.name}(${u.user.role})`));
                }
            }
            
            // 5. 生成诊断报告
            console.log('\n📋 管理员消息功能诊断报告:');
            console.log('=====================================');
            console.log('当前用户:', diagnostics.currentUser);
            console.log('Socket连接:', diagnostics.socketConnected ? '✅' : '❌');
            console.log('MessageManager:', diagnostics.messageManager ? '✅' : '❌');
            console.log('UserListManager:', diagnostics.userListManager ? '✅' : '❌');
            console.log('在线用户数:', diagnostics.onlineUsers.length);
            console.log('可见用户数:', diagnostics.visibleUsers.length);
            
            if (diagnostics.currentUser && diagnostics.currentUser.role === 'admin') {
                const adminUsers = diagnostics.onlineUsers.filter(u => u.role === 'admin' && u.name !== diagnostics.currentUser.name);
                console.log('其他管理员:', adminUsers);
                
                if (adminUsers.length === 0) {
                    console.log('⚠️ 没有其他管理员在线');
                } else {
                    console.log('✅ 有其他管理员在线，应该可以互相发送消息');
                }
            }
    
            return diagnostics;
        } catch (error) {
            console.error('❌ 诊断过程中发生错误:', error);
            return null;
        }
    }, 1000); // 延迟1秒执行，确保所有模块都已加载
};

// 页面加载完成后自动执行修复
document.addEventListener('DOMContentLoaded', function() {
    setTimeout(() => {
        // 先诊断
        diagnoseAdminMessaging();
        
        // 然后修复
        fixAdminMessaging();
    }, 2000);
});

// 导出修复函数
console.log('🔧 管理员消息修复脚本已加载');
console.log('可使用以下命令:');
console.log('- fixAdminMessaging() - 修复管理员消息功能');
console.log('- diagnoseAdminMessaging() - 诊断管理员消息功能');