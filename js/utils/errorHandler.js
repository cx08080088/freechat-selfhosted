/**
 * Global Error Handler
 * Centralizes the handling of application-wide errors.
 */
class ErrorHandler {
    constructor() {
        this.errors = [];
        this.maxErrors = 50; // Maximum number of errors to keep in memory.
        this.initialized = false;
        
        // Delay setup of global handlers to ensure other components are loaded.
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => this.setupGlobalHandlers());
        } else {
            // Use a timeout to ensure it runs after the current execution stack.
            setTimeout(() => this.setupGlobalHandlers(), 100);
        }
    }

    /**
     * Sets up global handlers for uncaught exceptions and unhandled promise rejections.
     */
    setupGlobalHandlers() {
        if (this.initialized) return;
        this.initialized = true;

        window.addEventListener('error', (event) => {
            this.handleError({
                type: 'runtime',
                message: event.message,
                filename: event.filename,
                lineno: event.lineno,
                colno: event.colno,
                error: event.error,
                timestamp: Date.now()
            });
        });

        window.addEventListener('unhandledrejection', (event) => {
            this.handleError({
                type: 'promise',
                message: event.reason?.message || event.reason,
                error: event.reason,
                timestamp: Date.now()
            });
        });
    }

    /**
     * Central processing function for all caught errors.
     * @param {object} errorInfo - An object containing details about the error.
     */
    handleError(errorInfo) {
        this.errors.push(errorInfo);
        if (this.errors.length > this.maxErrors) {
            this.errors.shift();
        }

        logger.error(`[${errorInfo.type}] ${errorInfo.message}`, errorInfo);

        this.handleErrorByType(errorInfo);
        
        // In a production environment, this would send the error details to a logging service.
        // this.reportToServer(errorInfo);
    }

    /**
     * Routes the error to a specific handler based on its type.
     * @param {object} errorInfo - The error details.
     */
    handleErrorByType(errorInfo) {
        switch (errorInfo.type) {
            case 'runtime': this.handleRuntimeError(errorInfo); break;
            case 'promise': this.handlePromiseError(errorInfo); break;
            case 'network': this.handleNetworkError(errorInfo); break;
            case 'socket': this.handleSocketError(errorInfo); break;
            case 'message': this.handleMessageError(errorInfo); break;
            case 'manual': this.handleManualError(errorInfo); break;
            default: this.handleGenericError(errorInfo); break;
        }
    }

    /**
     * Handles generic JavaScript runtime errors.
     * @param {object} errorInfo
     */
    handleRuntimeError(errorInfo) {
        // Filter out common, non-actionable errors from third-party scripts or extensions.
        if (errorInfo.message.includes('Script error')) {
            return;
        }
        this.showUserError('The application encountered an error. We are working on a fix.', 'error');
        this.attemptRecovery(errorInfo);
    }

    /**
     * Handles unhandled promise rejections.
     * @param {object} errorInfo
     */
    handlePromiseError(errorInfo) {
        logger.warn('Unhandled Promise Rejection:', errorInfo.message);
        if (errorInfo.message.includes('timeout') || errorInfo.message.includes('network')) {
            this.showUserError('Network connection is unstable. Please check your settings.', 'warning');
        }
    }
    
    /**
     * Handles network-related errors.
     * @param {object} errorInfo
     */
    handleNetworkError(errorInfo) {
        this.showUserError('Network connection failed. Please check your connection.', 'error');
        if (typeof socketConnection !== 'undefined' && socketConnection) {
            // Check if already reconnecting to avoid multiple reconnection attempts
            if (!socketConnection.isInitializing && !socketConnection.isConnected) {
                setTimeout(() => {
                    if (socketConnection && !socketConnection.isConnected) {
                        socketConnection.initialize();
                    }
                }, 3000);
            }
        }
    }

    /**
     * Handles socket-specific errors.
     * @param {object} errorInfo
     */
    handleSocketError(errorInfo) {
        logger.warn('Socket connection error:', errorInfo.message);
        // Socket errors are usually handled by the connection manager; we just log them here.
    }

    /**
     * Handles errors related to message processing.
     * @param {object} errorInfo
     */
    handleMessageError(errorInfo) {
        if (errorInfo.context?.messageId && typeof messageManager !== 'undefined') {
            messageManager.handleMessageFailed(errorInfo.context.messageId);
        }
    }
    
    /**
     * Handles errors that were logged manually via `logError`.
     * @param {object} errorInfo
     */
    handleManualError(errorInfo) {
        // Usually, no additional action is needed as the calling code should have handled it.
    }

    /**
     * Handles any other generic errors.
     * @param {object} errorInfo
     */
    handleGenericError(errorInfo) {
        this.showUserError('The application has encountered a problem. Please refresh the page to continue.');
    }

    /**
     * Attempts to recover from a known error state.
     * @param {object} errorInfo
     */
    attemptRecovery(errorInfo) {
        if (errorInfo.message.includes('out of memory') && typeof memoryManager !== 'undefined') {
            logger.warn('Out of memory detected. Attempting to clean up resources.');
            memoryManager.cleanup();
        }
    }

    /**
     * Displays a user-friendly error message using the toast component.
     * @param {string} message - The message to display.
     * @param {string} [type='error'] - The type of message (e.g., 'info', 'warning', 'error').
     */
    showUserError(message, type = 'error') {
        logger.warn('Displaying user error:', message);
        try {
            if (typeof toast !== 'undefined' && toast.initialized) {
                toast.show(message, type);
            } else {
                // Fallback to a simple alert if the toast component is not ready.
                alert(message);
            }
        } catch (error) {
            console.error('Failed to display toast notification, falling back to alert:', error);
            alert(message);
        }
    }

    /**
     * Manually logs an error with additional context.
     * @param {Error} error - The Error object.
     * @param {object} [context={}] - Additional context to include with the error log.
     */
    logError(error, context = {}) {
        this.handleError({
            type: 'manual',
            message: error.message,
            error: error,
            context: context,
            timestamp: Date.now()
        });
    }

    /**
     * Returns the list of all recorded errors for the current session.
     * @returns {Array<object>}
     */
    getErrors() {
        return this.errors;
    }

    /**
     * Clears all recorded errors from memory.
     */
    clearErrors() {
        this.errors = [];
    }

    /**
     * Exports the recorded errors to a JSON file for debugging.
     */
    exportErrors() {
        const data = JSON.stringify(this.errors, null, 2);
        const blob = new Blob([data], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `error-log-${Date.now()}.json`;
        a.click();
        URL.revokeObjectURL(url);
    }
    
    /**
     * A stub for reporting errors to a server-side logging service.
     * In a production application, this would send sanitized error data to an endpoint
     * for aggregation and analysis.
     * @param {object} errorInfo - The error details.
     */
    reportToServer(errorInfo) {
        // Example implementation:
        // const sanitizedError = { message: errorInfo.message, stack: errorInfo.error?.stack, ... };
        // fetch('/api/error-report', {
        //     method: 'POST',
        //     headers: { 'Content-Type': 'application/json' },
        //     body: JSON.stringify(sanitizedError)
        // });
    }
}

// Create a singleton instance.
const errorHandler = new ErrorHandler();
