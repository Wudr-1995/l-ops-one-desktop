#!/bin/bash

# macOS应用打包脚本

echo "🚀 开始构建macOS应用..."

# 检查Node.js环境  
if ! command -v node &> /dev/null; then
    echo "❌ Node.js未安装，请先安装Node.js"
    exit 1
fi

# 检查npm依赖
if [ ! -d "node_modules" ]; then
    echo "📦 安装依赖..."
    npm install
fi

# 构建React应用
echo "🔨 构建React应用..."
npm run build

# 检查构建结果
if [ ! -d "build" ]; then
    echo "❌ React应用构建失败"
    exit 1
fi

# 打包Electron应用
echo "📱 打包macOS应用..."
npm run build-mac

# 检查打包结果
if [ -d "dist" ]; then
    echo "✅ macOS应用构建成功！"
    echo "📁 输出目录: $(pwd)/dist"
    
    # 显示生成的文件
    ls -la dist/
    
    # 如果有.dmg文件，显示其路径
    DMG_FILE=$(find dist -name "*.dmg" -type f | head -n 1)
    if [ -n "$DMG_FILE" ]; then
        echo "💿 安装包: $DMG_FILE"
        echo "🎉 可以双击DMG文件进行安装"
    fi
else
    echo "❌ macOS应用打包失败"
    exit 1
fi

echo "🎯 构建完成！"