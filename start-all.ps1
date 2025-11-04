Write-Host "Starting all FaceShine applications..." -ForegroundColor Green
Write-Host ""

$root = $PSScriptRoot

# Start Backend Server
Write-Host "Starting Backend Server..." -ForegroundColor Yellow
Start-Process powershell -WorkingDirectory (Join-Path $root 'faceshine-backend') -ArgumentList "-NoExit", "-Command", "npm run dev" -WindowStyle Normal

# Start Admin Panel
Write-Host "Starting Admin Panel..." -ForegroundColor Yellow
Start-Process powershell -WorkingDirectory (Join-Path $root 'faceshine-admin') -ArgumentList "-NoExit", "-Command", "npm run dev" -WindowStyle Normal

# Start Shopify App
Write-Host "Starting Shopify App..." -ForegroundColor Yellow
Start-Process powershell -WorkingDirectory (Join-Path $root 'shopifyApp') -ArgumentList "-NoExit", "-Command", "npm start" -WindowStyle Normal

Write-Host ""
Write-Host "All applications are starting in separate windows..." -ForegroundColor Green
Write-Host "Backend: http://localhost:3000 (or your configured port)" -ForegroundColor Cyan
Write-Host "Admin: http://localhost:5173 (Vite default)" -ForegroundColor Cyan
Write-Host "Shopify App: Expo development server will show QR code" -ForegroundColor Cyan
Write-Host ""
Write-Host "Press any key to continue..." -ForegroundColor White
$null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")














