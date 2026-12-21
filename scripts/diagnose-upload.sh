#!/bin/bash

# FreeChat 文件上传问题诊断脚本

echo "🔍 FreeChat 文件上传问题诊断"
echo "================================"

# 检查服务器配置
echo "1. 检查服务器配置..."
echo "   当前环境: ${NODE_ENV:-development}"
echo "   监听主机: ${HOST:-localhost}"
echo "   监听端口: ${PORT:-3000}"
echo ""

# 检查上传目录
echo "2. 检查上传目录..."
UPLOAD_DIR="./uploads"
if [ -d "$UPLOAD_DIR" ]; then
    echo "   ✅ 上传目录存在: $UPLOAD_DIR"
    echo "   📁 权限: $(ls -ld $UPLOAD_DIR | awk '{print $1,$3,$4}')"
    echo "   📊 空间: $(du -sh $UPLOAD_DIR | cut -f1)"
    echo "   📄 文件数: $(find $UPLOAD_DIR -type f | wc -l)"
else
    echo "   ❌ 上传目录不存在: $UPLOAD_DIR"
    echo "   🔧 创建上传目录..."
    mkdir -p "$UPLOAD_DIR"
    chmod 755 "$UPLOAD_DIR"
    echo "   ✅ 上传目录已创建"
fi
echo ""

# 检查Nginx配置
echo "3. 检查Nginx配置..."
NGINX_CONF="/etc/nginx/sites-available/chat.example.com"
if [ -f "$NGINX_CONF" ]; then
    echo "   ✅ Nginx配置文件存在"
    if grep -q "location /upload" "$NGINX_CONF"; then
        echo "   ✅ /upload 路由已配置"
    else
        echo "   ❌ /upload 路由未配置"
    fi
    if grep -q "location /uploads/" "$NGINX_CONF"; then
        echo "   ✅ /uploads/ 静态文件访问已配置"
    else
        echo "   ❌ /uploads/ 静态文件访问未配置"
    fi
    if grep -q "client_max_body_size" "$NGINX_CONF"; then
        echo "   ✅ 文件大小限制已配置"
    else
        echo "   ❌ 文件大小限制未配置"
    fi
else
    echo "   ⚠️  Nginx配置文件不存在，请手动配置"
fi
echo ""

# 检查Node.js进程
echo "4. 检查Node.js进程..."
NODE_PID=$(pgrep -f "node server.js")
if [ -n "$NODE_PID" ]; then
    echo "   ✅ Node.js进程运行中 (PID: $NODE_PID)"
    echo "   🔍 监听端口:"
    netstat -tuln 2>/dev/null | grep ":3000" || echo "   ❌ 端口3000未监听"
else
    echo "   ❌ Node.js进程未运行"
fi
echo ""

# 测试文件上传API
echo "5. 测试文件上传API..."
if command -v curl &> /dev/null; then
    echo "   📤 测试 /upload 端点..."
    HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST http://localhost:3000/upload)
    if [ "$HTTP_CODE" = "400" ]; then
        echo "   ✅ /upload 端点响应正常 (400: 无文件上传)"
    elif [ "$HTTP_CODE" = "200" ]; then
        echo "   ✅ /upload 端点响应正常 (200)"
    else
        echo "   ❌ /upload 端点响应异常 (HTTP $HTTP_CODE)"
    fi
    
    echo "   📁 测试 /uploads/ 静态访问..."
    HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/uploads/)
    if [ "$HTTP_CODE" = "200" ] || [ "$HTTP_CODE" = "403" ] || [ "$HTTP_CODE" = "404" ]; then
        echo "   ✅ /uploads/ 端点可访问 (HTTP $HTTP_CODE)"
    else
        echo "   ❌ /uploads/ 端点不可访问 (HTTP $HTTP_CODE)"
    fi
else
    echo "   ⚠️  curl 命令不可用，跳过API测试"
fi
echo ""

# 检查磁盘空间
echo "6. 检查磁盘空间..."
if command -v df &> /dev/null; then
    DISK_USAGE=$(df . | tail -1 | awk '{print $5}' | sed 's/%//')
    if [ "$DISK_USAGE" -lt 80 ]; then
        echo "   ✅ 磁盘空间充足 (使用率: ${DISK_USAGE}%)"
    else
        echo "   ⚠️  磁盘空间不足 (使用率: ${DISK_USAGE}%)"
    fi
else
    echo "   ⚠️  无法检查磁盘空间"
fi
echo ""

# 检查权限
echo "7. 检查文件权限..."
echo "   📁 当前目录权限: $(ls -ld . | awk '{print $1,$3,$4}')"
echo "   📄 server.js 权限: $(ls -l server.js | awk '{print $1,$3,$4}')"
if [ -d "$UPLOAD_DIR" ]; then
    echo "   📁 uploads 目录权限: $(ls -ld $UPLOAD_DIR | awk '{print $1,$3,$4}')"
fi
echo ""

# 生成修复建议
echo "8. 修复建议..."
echo "   🔧 如果发现问题，请按以下步骤修复:"
echo ""
echo "   a) 更新 Nginx 配置:"
echo "      sudo cp config/nginx.conf /etc/nginx/sites-available/chat.example.com"
echo "      sudo ln -s /etc/nginx/sites-available/chat.example.com /etc/nginx/sites-enabled/"
echo "      sudo nginx -t && sudo systemctl reload nginx"
echo ""
echo "   b) 创建必要目录:"
echo "      mkdir -p uploads logs data data/backup"
echo "      chmod 755 uploads logs data"
echo "      chmod 666 logs/*.log"
echo ""
echo "   c) 启动应用:"
echo "      NODE_ENV=production node server.js"
echo ""
echo "   d) 检查日志:"
echo "      tail -f logs/server.log"
echo ""

echo "🎯 诊断完成!"