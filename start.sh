#!/bin/bash

# FreeChat 简化启动脚本
echo "🚀 启动FreeChat应用..."

# 检查Node.js
if ! command -v node &> /dev/null; then
    echo "❌ Node.js未安装"
    exit 1
fi

# 停止现有进程
echo "⏹️ 停止现有进程..."
pkill -f 'node server.js' || true
sleep 2

# 创建目录
mkdir -p logs data data/backup

# 设置环境变量
export NODE_ENV=development

# 启动应用（前台运行用于测试）
echo "🚀 启动应用..."
echo "📋 访问地址: http://localhost:3000"
echo "🛑 按 Ctrl+C 停止应用"
echo ""

# 直接运行，不重定向输出
node server.js