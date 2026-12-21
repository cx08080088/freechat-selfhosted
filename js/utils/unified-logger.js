/**
 * 统一日志管理系统 - 前端版本
 * 支持通过配置文件控制日志输出级别和目标
 */

class UnifiedLoggerFrontend {
    constructor() {
        this.config = {};
        this.levels = {
            ERROR: 1,
            WARN: 2,
            INFO: 3,
            DEBUG: 4,
            TRACE: 5
        };
        
        this.prefix = '[FreeChat]';
        this.enabled = true; // 默认启用
        this.level = 3; // 默认INFO级别
        this.target = 'console'; // 默认控制台输出
        
        // 初始化配置
        this.initPromise = this.loadConfig();
        this.isReady = false;
    }
    
    /**
     * 加载配置
     */
    async loadConfig() {
        try {
            // 尝试从统一配置系统获取配置
            if (window.UnifiedConfig) {
                await window.UnifiedConfig.waitForReady();
                const config = window.UnifiedConfig.get('frontend.debug');
                if (config) {
                    this.config = config;
                    this.enabled = config.enableLogging !== false;
                    this.level = config.logLevel || 3;
                    this.target = config.logTarget || 'console';
                }
            }
            
            // 如果统一配置不可用，尝试从localStorage获取
            if (!this.config.debug) {
                const savedLevel = localStorage.getItem('logLevel');
                if (savedLevel) {
                    this.level = parseInt(savedLevel);
                }
            }
            
            console.log('📋 统一日志系统配置加载成功');
        } catch (error) {
            console.warn('⚠️ 统一日志配置加载失败，使用默认配置:', error.message);
        } finally {
            this.isReady = true;
        }
    }
    
    /**
     * 等待配置加载完成
     */
    async waitForReady() {
        await this.initPromise;
        return this;
    }
    
    /**
     * 格式化日志消息
     */
    format(level, message, ...args) {
        const timestamp = new Date().toLocaleTimeString();
        const levelName = Object.keys(this.levels).find(key => this.levels[key] === level) || 'UNKNOWN';
        
        let formattedMessage = `${this.prefix}[${timestamp}][${levelName}] ${message}`;
        
        if (args.length > 0) {
            formattedMessage += ' ' + args.map(arg => 
                typeof arg === 'object' ? JSON.stringify(arg, null, 2) : String(arg)
            ).join(' ');
        }
        
        return formattedMessage;
    }
    
    /**
     * 输出日志
     */
    output(level, message, ...args) {
        if (!this.enabled || level > this.level) {
            return;
        }
        
        const formattedMessage = this.format(level, message, ...args);
        
        switch (level) {
            case 1: // ERROR
                console.error(formattedMessage);
                break;
            case 2: // WARN
                console.warn(formattedMessage);
                break;
            case 3: // INFO
            case 4: // DEBUG
            case 5: // TRACE
            default:
                console.log(formattedMessage);
                break;
        }
    }
    
    /**
     * 错误日志
     */
    error(message, ...args) {
        this.output(1, message, ...args);
    }
    
    /**
     * 警告日志
     */
    warn(message, ...args) {
        this.output(2, message, ...args);
    }
    
    /**
     * 信息日志
     */
    info(message, ...args) {
        this.output(3, message, ...args);
    }
    
    /**
     * 调试日志
     */
    debug(message, ...args) {
        this.output(4, message, ...args);
    }
    
    /**
     * 跟踪日志
     */
    trace(message, ...args) {
        this.output(5, message, ...args);
    }
    
    /**
     * 分组日志开始
     */
    group(title) {
        if (this.enabled && this.level >= 3) {
            console.group(`${this.prefix} ${title}`);
        }
    }
    
    /**
     * 分组日志结束
     */
    groupEnd() {
        if (this.enabled && this.level >= 3) {
            console.groupEnd();
        }
    }
    
    /**
     * 性能计时开始
     */
    time(label) {
        if (this.enabled && this.level >= 4) {
            console.time(`${this.prefix} ${label}`);
        }
    }
    
    /**
     * 性能计时结束
     */
    timeEnd(label) {
        if (this.enabled && this.level >= 4) {
            console.timeEnd(`${this.prefix} ${label}`);
        }
    }
    
    /**
     * 设置日志级别
     */
    setLevel(level) {
        this.level = level;
        try {
            localStorage.setItem('logLevel', level.toString());
        } catch (e) {
            // ignore
        }
    }
    
    /**
     * 启用/禁用日志
     */
    setEnabled(enabled) {
        this.enabled = enabled;
    }
    
    /**
     * 获取当前配置
     */
    getConfig() {
        return {
            enabled: this.enabled,
            level: this.level,
            target: this.target,
            levelName: this.getLevelName(this.level)
        };
    }
    
    /**
     * 获取级别名称
     */
    getLevelName(level) {
        const levelMap = {
            1: 'ERROR',
            2: 'WARN',
            3: 'INFO',
            4: 'DEBUG',
            5: 'TRACE'
        };
        return levelMap[level] || 'UNKNOWN';
    }
}

// 创建单例
const unifiedLogger = new UnifiedLoggerFrontend();

// 导出到全局
if (typeof window !== 'undefined') {
    window.UnifiedLogger = unifiedLogger;
    
    // 兼容原有logger接口
    window.logger = {
        error: (...args) => unifiedLogger.error(...args),
        warn: (...args) => unifiedLogger.warn(...args),
        info: (...args) => unifiedLogger.info(...args),
        debug: (...args) => unifiedLogger.debug(...args),
        group: (...args) => unifiedLogger.group(...args),
        groupEnd: (...args) => unifiedLogger.groupEnd(...args),
        time: (...args) => unifiedLogger.time(...args),
        timeEnd: (...args) => unifiedLogger.timeEnd(...args)
    };
}