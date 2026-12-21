/**
 * Logger Utility Class
 * Manages all project log outputs, supporting different levels and environment controls.
 */
class Logger {
    constructor() {
        // Log levels: 0=OFF, 1=ERROR, 2=WARN, 3=INFO, 4=DEBUG
        this.level = this._getLogLevel();
        this.prefix = '[FreeChat]';
    }

    /**
     * Retrieves the log level from localStorage or defaults to INFO.
     * @private
     */
    _getLogLevel() {
        try {
            const savedLevel = localStorage.getItem('logLevel');
            // Default to level 3 (INFO) if nothing is set.
            return savedLevel ? parseInt(savedLevel, 10) : 3;
        } catch (e) {
            return 3;
        }
    }

    /**
     * Sets the current log level and saves it to localStorage.
     * @param {number} level - The log level to set.
     */
    setLevel(level) {
        this.level = level;
        try {
            localStorage.setItem('logLevel', level.toString());
        } catch (e) {
            console.error('Failed to save log level to localStorage.', e);
        }
    }

    /**
     * Formats the log message with a prefix and timestamp.
     * @private
     * @returns {Array} An array of arguments to be passed to the console.
     */
    _format(level, message, ...args) {
        const timestamp = new Date().toLocaleTimeString();
        // Returning an array and using the spread operator in the console call
        // preserves the browser's interactive object inspection for logged objects.
        return [`${this.prefix}[${timestamp}][${level}]`, message, ...args];
    }

    /**
     * Logs an ERROR level message.
     */
    error(message, ...args) {
        if (this.level >= 1) {
            console.error(...this._format('ERROR', message, ...args));
        }
    }

    /**
     * Logs a WARN level message.
     */
    warn(message, ...args) {
        if (this.level >= 2) {
            console.warn(...this._format('WARN', message, ...args));
        }
    }

    /**
     * Logs an INFO level message.
     */
    info(message, ...args) {
        if (this.level >= 3) {
            console.log(...this._format('INFO', message, ...args));
        }
    }

    /**
     * Logs a DEBUG level message.
     */
    debug(message, ...args) {
        if (this.level >= 4) {
            // Using console.debug for browsers that support it, for better filtering.
            (console.debug || console.log)(...this._format('DEBUG', message, ...args));
        }
    }

    /**
     * Starts a collapsible log group.
     */
    group(title) {
        if (this.level >= 3) {
            console.group(`${this.prefix} ${title}`);
        }
    }

    /**
     * Ends the current log group.
     */
    groupEnd() {
        if (this.level >= 3) {
            console.groupEnd();
        }
    }

    /**
     * Starts a performance timer.
     */
    time(label) {
        if (this.level >= 4) {
            console.time(`${this.prefix} ${label}`);
        }
    }

    /**
     * Ends a performance timer and logs the result.
     */
    timeEnd(label) {
        if (this.level >= 4) {
            console.timeEnd(`${this.prefix} ${label}`);
        }
    }
}

// Create a singleton instance for the application to use.
const logger = new Logger();
