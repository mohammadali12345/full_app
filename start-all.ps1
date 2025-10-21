Write-Host "Starting all FaceShine applications..." -ForegroundColor Green
Write-Host ""

# Start Backend Server
Write-Host "Starting Backend Server..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd faceshine-backend; npm run dev" -WindowStyle Normal

# Start Admin Panel
Write-Host "Starting Admin Panel..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd faceshine-admin; npm run dev" -WindowStyle Normal

# Start Shopify App
Write-Host "Starting Shopify App..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd shopifyApp; npm start" -WindowStyle Normal

Write-Host ""
Write-Host "All applications are starting in separate windows..." -ForegroundColor Green
Write-Host "Backend: http://localhost:3000 (or your configured port)" -ForegroundColor Cyan
Write-Host "Admin: http://localhost:5173 (Vite default)" -ForegroundColor Cyan
Write-Host "Shopify App: Expo development server will show QR code" -ForegroundColor Cyan
Write-Host ""
Write-Host "Press any key to continue..." -ForegroundColor White
$null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")




