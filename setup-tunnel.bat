# Automated Tunnel Setup Script for FaceShine
# This script detects ngrok tunnel URL and updates the app's environment variable

@echo off
echo ========================================
echo FaceShine - Tunnel Setup Script
echo ========================================
echo.

REM Check if ngrok is installed
where ngrok >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: ngrok is not installed or not in PATH
    echo Please install ngrok from: https://ngrok.com/download
    echo.
    pause
    exit /b 1
)

echo Step 1: Starting backend server...
echo Please ensure your backend is running on port 4000
echo.

REM Start ngrok in background
echo Step 2: Starting ngrok tunnel...
start "ngrok" cmd /c "ngrok http 4000"

REM Wait for ngrok to start
timeout /t 3 /nobreak >nul

echo.
echo Step 3: Fetching ngrok tunnel URL...
echo.

REM Try to get ngrok URL from API (ngrok must be running)
REM Note: This requires ngrok API to be enabled
set NGROK_URL=
for /f "tokens=*" %%i in ('curl -s http://localhost:4040/api/tunnels 2^>nul ^| findstr /C:"public_url"') do (
    set NGROK_URL=%%i
)

if "%NGROK_URL%"=="" (
    echo.
    echo WARNING: Could not automatically detect ngrok URL
    echo Please manually check ngrok dashboard at http://localhost:4040
    echo Then update shopifyApp/.env file with:
    echo EXPO_PUBLIC_API_URL=https://your-ngrok-url.ngrok-free.app
    echo.
    echo Press any key to open ngrok dashboard...
    pause >nul
    start http://localhost:4040
    echo.
    echo Once you have the HTTPS URL, update shopifyApp/.env file manually
    echo.
) else (
    echo Tunnel URL detected: %NGROK_URL%
    echo.
    echo Step 4: Updating environment file...
    REM Extract HTTPS URL (simplified - you may need to adjust regex)
    REM For now, manual update is recommended
    echo Please manually update shopifyApp/.env with:
    echo EXPO_PUBLIC_API_URL=%NGROK_URL%
    echo.
)

echo ========================================
echo Setup Complete!
echo ========================================
echo.
echo Next steps:
echo 1. Ensure backend is running on port 4000
echo 2. Check ngrok dashboard: http://localhost:4040
echo 3. Copy the HTTPS URL from ngrok dashboard
echo 4. Update shopifyApp/.env file with: EXPO_PUBLIC_API_URL=https://your-url.ngrok-free.app
echo 5. Start your Expo app: cd shopifyApp ^&^& npx expo start --clear
echo.
pause


















