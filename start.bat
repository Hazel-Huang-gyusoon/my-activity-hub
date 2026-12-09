@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

echo ========================================
echo   My Activity Hub - 本地开发启动器
echo ========================================
echo.

if not exist "output\index.html" (
    echo [1/3] 首次运行，正在构建站点...
    python src\build.py
    if errorlevel 1 goto :err
) else (
    echo [1/3] output\ 已存在，跳过构建
)

echo [2/3] 启动静态站 http://localhost:8000
start "My Activity Hub - 静态站" /D "%~dp0output" cmd /k python -m http.server 8000

timeout /t 2 >nul

echo [3/3] 打开浏览器
start "" "http://localhost:8000/interview.html"

echo.
echo ----------------------------------------
echo  本地代理将在此窗口运行
echo  关闭这个窗口 = 停止代理
echo ----------------------------------------
echo.

python local_proxy.py

if errorlevel 1 (
    echo.
    echo 代理启动失败。常见原因：
    echo   1. 8787 端口被占用 -^> 关掉占用它的程序
    echo   2. 未安装 Python -^> 检查 python 命令是否可用
    echo   3. 缺少 Key -^> 建 local_proxy_key.txt 或设 DEEPSEEK_API_KEY
    echo.
    pause
)
goto :eof

:err
echo.
echo 构建失败，请查看上面的报错信息
pause
