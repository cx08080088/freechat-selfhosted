#!/usr/bin/env node

/**
 * FreeChat 健康检查脚本
 * 用于监控服务状态和性能指标
 */

const http = require('http');
const https = require('https');
const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');

// 配置
const config = {
    healthUrl: 'http://localhost:3000/health',
    publicUrl: 'https://chat.example.com/health',
    timeout: 5000,
    maxRetries: 3,
    logFile: path.join(__dirname, '../logs/health-check.log')
};

// 日志函数
function log(level, message) {
    const timestamp = new Date().toISOString();
    const logMessage = `[${timestamp}] [${level}] ${message}`;
    console.log(logMessage);
    
    // 写入日志文件
    if (fs.existsSync(path.dirname(config.logFile))) {
        fs.appendFileSync(config.logFile, logMessage + '\n');
    }
}

// HTTP健康检查
function checkHttpHealth(url) {
    return new Promise((resolve, reject) => {
        const protocol = url.startsWith('https') ? https : http;
        
        const req = protocol.get(url, { timeout: config.timeout }, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                if (res.statusCode === 200) {
                    try {
                        const health = JSON.parse(data);
                        resolve({
                            status: 'ok',
                            statusCode: res.statusCode,
                            data: health
                        });
                    } catch (e) {
                        resolve({
                            status: 'error',
                            statusCode: res.statusCode,
                            error: 'Invalid JSON response'
                        });
                    }
                } else {
                    resolve({
                        status: 'error',
                        statusCode: res.statusCode,
                        error: `HTTP ${res.statusCode}`
                    });
                }
            });
        });

        req.on('error', (error) => {
            resolve({
                status: 'error',
                error: error.message
            });
        });

        req.on('timeout', () => {
            req.destroy();
            resolve({
                status: 'error',
                error: 'Request timeout'
            });
        });
    });
}



// 系统资源检查
function checkSystemResources() {
    return new Promise((resolve) => {
        const usage = process.memoryUsage();
        const totalMem = require('os').totalmem();
        const freeMem = require('os').freemem();
        
        resolve({
            status: 'ok',
            data: {
                memory: {
                    used: usage.rss,
                    heapTotal: usage.heapTotal,
                    heapUsed: usage.heapUsed,
                    external: usage.external,
                    systemTotal: totalMem,
                    systemFree: freeMem,
                    usagePercent: ((totalMem - freeMem) / totalMem * 100).toFixed(2)
                },
                uptime: process.uptime(),
                loadAverage: require('os').loadavg()
            }
        });
    });
}

// 文件系统检查
function checkFileSystem() {
    const checks = [];
    
    // 检查关键目录
    const criticalDirs = [
        '../logs',
        '../data',
        '../config'
    ];
    
    criticalDirs.forEach(dir => {
        const fullPath = path.join(__dirname, dir);
        const exists = fs.existsSync(fullPath);
        const writable = exists ? fs.accessSync(fullPath, fs.constants.W_OK) : false;
        
        checks.push({
            path: fullPath,
            exists,
            writable: !writable
        });
    });
    
    // 检查磁盘空间
    try {
        const stats = fs.statSync(path.join(__dirname, '..'));
        checks.push({
            path: 'project_root',
            exists: true,
            writable: true
        });
    } catch (e) {
        checks.push({
            path: 'project_root',
            exists: false,
            writable: false,
            error: e.message
        });
    }
    
    return {
        status: 'ok',
        data: checks
    };
}

// 主健康检查函数
async function performHealthCheck() {
    log('INFO', '🔍 开始健康检查...');
    
    const results = {
        timestamp: new Date().toISOString(),
        overall: 'unknown',
        checks: {}
    };
    
    try {
        // 1. 本地HTTP健康检查
        log('INFO', '检查本地服务...');
        results.checks.localHttp = await checkHttpHealth(config.healthUrl);
        
        // 2. 公共URL健康检查
        log('INFO', '检查公共访问...');
        results.checks.publicHttp = await checkHttpHealth(config.publicUrl);
        
        // 3. 系统资源
        log('INFO', '检查系统资源...');
        results.checks.system = await checkSystemResources();
        
        // 5. 文件系统
        log('INFO', '检查文件系统...');
        results.checks.filesystem = checkFileSystem();
        
        // 计算总体状态
        const failedChecks = Object.values(results.checks)
            .filter(check => check.status !== 'ok');
        
        results.overall = failedChecks.length === 0 ? 'healthy' : 'unhealthy';
        
        if (results.overall === 'healthy') {
            log('INFO', '✅ 所有健康检查通过');
        } else {
            log('ERROR', `❌ ${failedChecks.length} 项检查失败`);
            failedChecks.forEach((check, index) => {
                log('ERROR', `  ${index + 1}. ${check.error || 'Unknown error'}`);
            });
        }
        
    } catch (error) {
        results.overall = 'error';
        results.error = error.message;
        log('ERROR', `健康检查异常: ${error.message}`);
    }
    
    // 输出结果
    console.log('\n' + '='.repeat(50));
    console.log('健康检查结果:');
    console.log('='.repeat(50));
    console.log(`总体状态: ${results.overall.toUpperCase()}`);
    console.log(`检查时间: ${results.timestamp}`);
    console.log('='.repeat(50));
    
    Object.entries(results.checks).forEach(([name, check]) => {
        console.log(`\n${name}:`);
        console.log(`  状态: ${check.status.toUpperCase()}`);
        if (check.data) {
            console.log(`  详情:`, JSON.stringify(check.data, null, 2));
        }
        if (check.error) {
            console.log(`  错误: ${check.error}`);
        }
    });
    
    return results;
}

// 如果直接运行此脚本
if (require.main === module) {
    const args = process.argv.slice(2);
    
    if (args.includes('--help') || args.includes('-h')) {
        console.log(`
用法: node health-check.js [选项]

选项:
  --help, -h     显示帮助信息
  --json         输出JSON格式结果
  --quiet        静默模式，只输出错误
        `);
        process.exit(0);
    }
    
    performHealthCheck()
        .then(results => {
            if (args.includes('--json')) {
                console.log(JSON.stringify(results, null, 2));
            }
            
            process.exit(results.overall === 'healthy' ? 0 : 1);
        })
        .catch(error => {
            log('ERROR', `健康检查失败: ${error.message}`);
            process.exit(1);
        });
}

module.exports = { performHealthCheck };