/**
 * FreeChat Server
 * A real-time chat server based on Express and Socket.IO.
 * Uses a unified configuration management system.
 * @author FreeChat Team
 * @version 2.0.2
 */

// Import necessary modules
const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');
const fs = require('fs');
const multer = require('multer');

// Import unified configuration management
const unifiedConfig = require('./config/app.config.js');

// Import unified logging system
const unifiedLogger = require('./config/unified-logger.js');

// Print configuration information
unifiedLogger.info('📋 Unified configuration information:');
unifiedConfig.printConfig();

// Create Express application
const app = express();

// Set a custom Content-Security-Policy header
app.use((req, res, next) => {
    res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; " +
        "script-src 'self' 'unsafe-inline'; " +
        "connect-src 'self' ws: wss: http: https:; " +
        "img-src 'self' data: http: https: blob:; " +
        "style-src 'self' 'unsafe-inline'; " +
        "font-src 'self' data:;"
    );
    next();
});

// Set static file directory
app.use(express.static(path.join(__dirname, '.')));

// Ensure the upload directory exists
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

// Configure multer for file uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDir),
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const ext = path.extname(file.originalname);
        cb(null, file.fieldname + '-' + uniqueSuffix + ext);
    }
});

const upload = multer({ 
    storage: storage,
    limits: { fileSize: 50 * 1024 * 1024 }, // 50MB
    fileFilter: (req, file, cb) => {
        const allowedExts = /jpeg|jpg|png|gif|bmp|webp|mp4|mp3|wav|pdf|doc|docx|txt|zip|rar|7z|json/;
        const extname = allowedExts.test(path.extname(file.originalname).toLowerCase());
        const allowedMimes = ['image/jpeg', 'image/png', 'video/mp4', 'audio/mp3', 'application/pdf']; // Simplified
        const mimetype = allowedMimes.includes(file.mimetype) || extname;
        if (mimetype) {
            cb(null, true);
        } else {
            cb(new Error(`Unsupported file type: ${file.originalname}`));
        }
    }
});

// Routes
app.post('/upload', upload.single('file'), (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    const fileInfo = {
        filename: req.file.filename,
        originalName: req.file.originalname,
        size: req.file.size,
        mimetype: req.file.mimetype,
        url: `/uploads/${req.file.filename}`
    };
    unifiedLogger.info(`File uploaded: ${fileInfo.originalName} -> ${fileInfo.url}`);
    res.json(fileInfo);
});
app.use('/uploads', express.static(uploadDir));
app.get('/config/frontend.js', (req, res) => {
    res.set('Content-Type', 'application/javascript');
    res.send(unifiedConfig.exportFrontendConfig());
});
// ... other config routes

// Create HTTP server
const server = http.createServer(app);

// Create Socket.IO instance
const io = socketIo(server, {
  cors: unifiedConfig.get('server.cors'),
  transports: unifiedConfig.get('socket.transports'),
  path: unifiedConfig.get('socket.path'),
  maxHttpBufferSize: unifiedConfig.get('socket.maxHttpBufferSize', 1e8), // 100MB
  compression: unifiedConfig.get('socket.compression', true)
});

let onlineUsers = [];

io.on('connection', (socket) => {
    unifiedLogger.info(`New user connected: ${socket.id}`);

    socket.on('online_user', (user) => {
        const existingUser = onlineUsers.find(u => u.id === socket.id);
        if (existingUser) {
            existingUser.user = user;
        } else {
            onlineUsers.push({ id: socket.id, user: user });
        }
        io.emit('online_user', onlineUsers);
        unifiedLogger.info(`User ${user.name} is online. Total: ${onlineUsers.length}`);
    });

    socket.on('personal', (msgBody) => {
        unifiedLogger.info(`📧 Received personal message: ${msgBody.from.name} -> ${msgBody.to}`);

        // If this is a confirmation from a client, just forward it.
        if (msgBody.type === 'message_confirmation') {
            const targetUser = onlineUsers.find(u => u.user.name === msgBody.to);
            if (targetUser) {
                io.to(targetUser.id).emit('personal', msgBody);
                unifiedLogger.info(`✅ ACK forwarded to: ${msgBody.to}`);
            }
            return;
        }

        // Immediately send an acknowledgement back to the sender from the server.
        // This confirms server receipt and prevents client-side timeouts.
        if (msgBody.requiresAck && msgBody.id) {
            const ackMsg = {
                type: 'message_confirmation',
                originalMessageId: msgBody.id,
                from: { name: 'Server', role: 'system' },
                to: msgBody.from.name,
                timestamp: Date.now()
            };
            socket.emit('personal', ackMsg); // Send back to the original sender
            unifiedLogger.info(`✅ Server ACK sent for message: ${msgBody.id}`);
        }
        
        // Forward the message to the recipient.
        const targetUser = onlineUsers.find(u => u.user.name === msgBody.to);
        if (targetUser && targetUser.id !== socket.id) { // Ensure we don't send it back to the sender
            io.to(targetUser.id).emit('personal', msgBody);
            unifiedLogger.info(`✅ Message forwarded to: ${msgBody.to}`);
        } else if (!targetUser) {
            unifiedLogger.warn(`⚠️ Target user ${msgBody.to} is not online.`);
            // Optionally, send a delivery failure message back to the sender.
            if (msgBody.id) {
                const failureMsg = {
                    type: 'message_delivery_failure',
                    originalMessageId: msgBody.id,
                    from: { name: 'System', role: 'system' },
                    to: msgBody.from.name,
                    timestamp: Date.now(),
                    msg: `Could not deliver message to ${msgBody.to}. User is offline.`
                };
                socket.emit('personal', failureMsg);
                unifiedLogger.info(`📤 Sent delivery failure for message ${msgBody.id} to: ${msgBody.from.name}`);
            }
        }
    });

    socket.on('get_online_admins', () => {
        const admins = onlineUsers.filter(u => u.user.role === 'admin');
        socket.emit('online_admins', admins);
    });

    socket.on('disconnect', (reason) => {
        const userIndex = onlineUsers.findIndex(u => u.id === socket.id);
        if (userIndex !== -1) {
            const user = onlineUsers[userIndex];
            unifiedLogger.info(`User ${user.user.name} disconnected: ${socket.id}, Reason: ${reason}`);
            onlineUsers.splice(userIndex, 1);
            io.emit('online_user', onlineUsers);
        }
    });
  
    // System-level socket events
    socket.on('connect_error', (err) => unifiedLogger.error('Socket connection error:', err));
    socket.on('connect_timeout', (timeout) => unifiedLogger.warn('Socket connection timeout:', timeout));
    socket.on('error', (error) => unifiedLogger.error('Socket error:', error));
});


// Start the server
const PORT = process.env.PORT || unifiedConfig.get('server.port');
let HOST = unifiedConfig.get('server.host');

if (process.env.NODE_ENV === 'production') {
    HOST = '127.0.0.1';
}

server.listen(PORT, HOST, () => {
    unifiedLogger.info('='.repeat(50));
    unifiedLogger.info(`🚀 FreeChat server has started.`);
    unifiedLogger.info(`📍 Host: ${HOST}`);
    unifiedLogger.info(`📍 Port: ${PORT}`);
    unifiedLogger.info(`🔗 Access URL: ${unifiedConfig.get('server.protocol')}://${HOST}:${PORT}`);
    unifiedLogger.info('='.repeat(50));
}).on('error', (error) => {
    unifiedLogger.error('❌ Server failed to start:', error.message);
    process.exit(1);
});

// ... existing code ...

// Export for Cloudflare Workers compatibility
if (typeof module !== 'undefined' && module.exports) {
    module.exports = app;
    // Also export a fetch handler for Workers
    module.exports = {
        default: app,
        fetch: app
    };
}