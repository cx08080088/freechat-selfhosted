#!/bin/bash

# FreeChat 停止脚本
# 停止 FreeChat 应用

echo "🛑 停止FreeChat应用..."

# 停止应用
pkill -f 'node server.js'

# 等待进程完全停止
sleep 2

# 检查是否还有进程在运行
if pgrep -f 'node server.js' > /dev/null; then
    echo "⚠️ 强制停止进程..."
    pkill -9 -f 'node server.js'
    sleep 1
fi

# 检查是否完全停止
if ! pgrep -f 'node server.js' > /dev/null; then
    echo "✅ FreeChat应用已停止"
else
    echo "❌ 无法停止应用，请手动检查"
    ps aux | grep 'node server.js'
fi