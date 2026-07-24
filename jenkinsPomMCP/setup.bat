@echo off
echo.
echo ================================
echo Jenkins POM Updater - Setup
echo ================================
echo.

REM Check if Node.js is installed
where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Node.js is not installed!
    echo Please install Node.js from: https://nodejs.org/
    pause
    exit /b 1
)

echo [1/4] Checking Node.js installation...
node --version
npm --version
echo.

echo [2/4] Installing dependencies...
call npm install
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Failed to install dependencies
    pause
    exit /b 1
)
echo.

echo [3/4] Checking config.json...
if not exist "config.json" (
    echo config.json not found, creating from example...
    copy config.example.json config.json
    echo.
    echo [ACTION REQUIRED] Please edit config.json and add your Jenkins credentials:
    echo   - username
    echo   - apiToken
    echo.
    echo Press any key to open config.json in notepad...
    pause >nul
    notepad config.json
) else (
    echo config.json already exists
)
echo.

echo [4/4] Building the project...
call npm run build
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Build failed
    pause
    exit /b 1
)
echo.

echo ================================
echo Setup Complete! ✓
echo ================================
echo.
echo Next steps:
echo 1. Make sure config.json has your Jenkins credentials
echo 2. Add this server to Cursor MCP settings
echo 3. Restart Cursor
echo.
echo See QUICKSTART.md for detailed instructions.
echo.
pause

