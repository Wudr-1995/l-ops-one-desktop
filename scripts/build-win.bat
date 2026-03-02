@echo off
chcp 65001 > nul

echo 🚀 开始构建Windows应用...

REM 检查Node.js环境
node --version > nul 2>&1
if %errorlevel% neq 0 (
    echo ❌ Node.js未安装，请先安装Node.js
    pause
    exit /b 1
)

REM 检查npm依赖
if not exist "node_modules" (
    echo 📦 安装依赖...
    npm install
    if %errorlevel% neq 0 (
        echo ❌ 依赖安装失败
        pause
        exit /b 1
    )
)

REM 构建React应用
echo 🔨 构建React应用...
npm run build
if %errorlevel% neq 0 (
    echo ❌ React应用构建失败
    pause
    exit /b 1
)

REM 检查构建结果
if not exist "build" (
    echo ❌ React应用构建失败
    pause
    exit /b 1
)

REM 打包Electron应用
echo 📱 打包Windows应用...
npm run build-win
if %errorlevel% neq 0 (
    echo ❌ Windows应用打包失败
    pause
    exit /b 1
)

REM 检查打包结果
if exist "dist" (
    echo ✅ Windows应用构建成功！
    echo 📁 输出目录: %cd%\dist
    
    REM 显示生成的文件
    dir /b dist\
    
    REM 查找安装包
    for %%f in (dist\*.exe) do (
        echo 💿 安装包: %%f
        echo 🎉 可以双击EXE文件进行安装
    )
) else (
    echo ❌ Windows应用打包失败
    pause
    exit /b 1
)

echo 🎯 构建完成！
pause