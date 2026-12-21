#!/bin/bash

# FreeChat 重启脚本
# 重启 FreeChat 应用

echo "🔄 重启FreeChat应用..."

# 停止应用
echo "⏹️ 停止应用..."
./stop.sh

# 等待进程完全停止
sleep 3

# 启动应用
echo "🚀 启动应用..."
./start.sh

echo "✅ FreeChat应用已重启"