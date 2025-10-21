@echo off
echo Starting all FaceShine applications...
echo.

echo Starting Backend Server...
start "FaceShine Backend" cmd /k "cd faceshine-backend && npm run dev"

echo Starting Admin Panel...
start "FaceShine Admin" cmd /k "cd faceshine-admin && npm run dev"

echo Starting Shopify App...
start "FaceShine Shopify App" cmd /k "cd shopifyApp && npm start"

echo.
echo All applications are starting in separate windows...
echo Backend: http://localhost:3000 (or your configured port)
echo Admin: http://localhost:5173 (Vite default)
echo Shopify App: Expo development server will show QR code
echo.
pause




