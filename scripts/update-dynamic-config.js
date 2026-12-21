#!/usr/bin/env node

/**
 * 动态配置更新脚本
 * 确保项目使用动态地址获取，避免硬编码
 */

const fs = require('fs');
const path = require('path');

console.log('🔧 开始更新项目配置以使用动态地址获取...');

// 需要更新的配置文件
const configFiles = [
    'config/app.config.json',
    'config/frontend.js'
];

// 更新 JSON 配置文件
function updateJsonConfig(filePath) {
    try {
        const fullPath = path.join(__dirname, '..', filePath);
        if (!fs.existsSync(fullPath)) {
            console.log(`⚠️ 配置文件不存在: ${filePath}`);
            return;
        }

        const config = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
        
        // 清除硬编码的域名
        if (config.server) {
            config.server.domain = '';
            config.server.publicUrl = '';
            console.log(`✅ 已清除 ${filePath} 中的硬编码域名`);
        }

        fs.writeFileSync(fullPath, JSON.stringify(config, null, 2));
        console.log(`✅ 已更新 ${filePath}`);
    } catch (error) {
        console.error(`❌ 更新 ${filePath} 失败:`, error.message);
    }
}

// 更新 JavaScript 配置文件
function updateJsConfig(filePath) {
    try {
        const fullPath = path.join(__dirname, '..', filePath);
        if (!fs.existsSync(fullPath)) {
            console.log(`⚠️ 配置文件不存在: ${filePath}`);
            return;
        }

        let content = fs.readFileSync(fullPath, 'utf8');
        
        // 替换硬编码的服务器地址
        const oldUrl = 'serverUrl: \'https://chat.example.com\'';
        const newUrl = 'serverUrl: \'\', // 将由 urlHelper 动态获取';
        
        if (content.includes(oldUrl)) {
            content = content.replace(oldUrl, newUrl);
            fs.writeFileSync(fullPath, content);
            console.log(`✅ 已更新 ${filePath} 中的服务器地址配置`);
        } else {
            console.log(`ℹ️ ${filePath} 中未找到硬编码地址，无需更新`);
        }
    } catch (error) {
        console.error(`❌ 更新 ${filePath} 失败:`, error.message);
    }
}

// 检查 URL Helper 工具是否存在
function checkUrlHelper() {
    const urlHelperPath = path.join(__dirname, '..', 'js/utils/urlHelper.js');
    if (fs.existsSync(urlHelperPath)) {
        console.log('✅ URL Helper 工具已存在');
    } else {
        console.log('❌ URL Helper 工具不存在，请确保已创建该文件');
    }
}

// 验证 HTML 文件是否包含 URL Helper
function checkHtmlFiles() {
    const htmlFiles = ['index.html', 'admin.html'];
    
    htmlFiles.forEach(htmlFile => {
        const filePath = path.join(__dirname, '..', htmlFile);
        if (fs.existsSync(filePath)) {
            const content = fs.readFileSync(filePath, 'utf8');
            if (content.includes('urlHelper.js')) {
                console.log(`✅ ${htmlFile} 已包含 URL Helper`);
            } else {
                console.log(`⚠️ ${htmlFile} 未包含 URL Helper`);
            }
        } else {
            console.log(`⚠️ HTML 文件不存在: ${htmlFile}`);
        }
    });
}

// 主函数
function main() {
    console.log('📋 配置文件更新报告:');
    console.log('=====================================');
    
    // 检查 URL Helper
    checkUrlHelper();
    
    // 更新配置文件
    configFiles.forEach(file => {
        if (file.endsWith('.json')) {
            updateJsonConfig(file);
        } else if (file.endsWith('.js')) {
            updateJsConfig(file);
        }
    });
    
    // 验证 HTML 文件
    checkHtmlFiles();
    
    console.log('=====================================');
    console.log('🎉 动态配置更新完成！');
    console.log('');
    console.log('📝 使用说明:');
    console.log('1. 所有配置现在使用动态地址获取');
    console.log('2. URL Helper 工具会自动从当前请求地址获取服务器URL');
    console.log('3. 无需在不同环境中修改配置文件');
    console.log('4. 支持本地开发、测试和生产环境');
}

// 运行脚本
if (require.main === module) {
    main();
}

module.exports = {
    updateJsonConfig,
    updateJsConfig,
    checkUrlHelper,
    checkHtmlFiles
};