# Automated Tunnel Setup Script for FaceShine (PowerShell)
# This script detects ngrok tunnel URL and updates the app's environment variable

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "FaceShine - Tunnel Setup Script" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Check if ngrok is installed
$ngrokInstalled = Get-Command ngrok -ErrorAction SilentlyContinue
if (-not $ngrokInstalled) {
    Write-Host "ERROR: ngrok is not installed or not in PATH" -ForegroundColor Red
    Write-Host "Please install ngrok from: https://ngrok.com/download" -ForegroundColor Yellow
    Write-Host ""
    Read-Host "Press Enter to exit"
    exit 1
}

Write-Host "Step 1: Starting backend server..." -ForegroundColor Yellow
Write-Host "Please ensure your backend is running on port 4000" -ForegroundColor Gray
Write-Host ""

# Start ngrok in background
Write-Host "Step 2: Starting ngrok tunnel..." -ForegroundColor Yellow
Start-Process -FilePath "ngrok" -ArgumentList "http", "4000" -WindowStyle Minimized

# Wait for ngrok to start
Start-Sleep -Seconds 3

Write-Host ""
Write-Host "Step 3: Fetching ngrok tunnel URL..." -ForegroundColor Yellow
Write-Host ""

# Try to get ngrok URL from API
try {
    $response = Invoke-RestMethod -Uri "http://localhost:4040/api/tunnels" -ErrorAction Stop
    $httpsUrl = ($response.tunnels | Where-Object { $_.proto -eq "https" } | Select-Object -First 1).public_url
    
    if ($httpsUrl) {
        Write-Host "Tunnel URL detected: $httpsUrl" -ForegroundColor Green
        Write-Host ""
        Write-Host "Step 4: Updating environment file..." -ForegroundColor Yellow
        
        # Update .env file
        $envFile = Join-Path $PSScriptRoot "shopifyApp\.env"
        $envContent = ""
        
        if (Test-Path $envFile) {
            $envContent = Get-Content $envFile -Raw
        }
        
        # Check if EXPO_PUBLIC_API_URL exists
        if ($envContent -match "EXPO_PUBLIC_API_URL=") {
            $envContent = $envContent -replace "EXPO_PUBLIC_API_URL=.*", "EXPO_PUBLIC_API_URL=$httpsUrl"
        } else {
            $envContent += "`nEXPO_PUBLIC_API_URL=$httpsUrl`n"
        }
        
        Set-Content -Path $envFile -Value $envContent -NoNewline
        Write-Host "Environment file updated successfully!" -ForegroundColor Green
        Write-Host ""
        Write-Host "Updated EXPO_PUBLIC_API_URL=$httpsUrl" -ForegroundColor Green
    } else {
        throw "No HTTPS URL found"
    }
} catch {
    Write-Host ""
    Write-Host "WARNING: Could not automatically detect ngrok URL" -ForegroundColor Yellow
    Write-Host "Please manually check ngrok dashboard at http://localhost:4040" -ForegroundColor Gray
    Write-Host ""
    Write-Host "Opening ngrok dashboard..." -ForegroundColor Yellow
    Start-Process "http://localhost:4040"
    Write-Host ""
    Write-Host "Once you have the HTTPS URL, update shopifyApp/.env file manually:" -ForegroundColor Yellow
    Write-Host "EXPO_PUBLIC_API_URL=https://your-ngrok-url.ngrok-free.app" -ForegroundColor Cyan
    Write-Host ""
}

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Setup Complete!" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Next steps:" -ForegroundColor Yellow
Write-Host "1. Ensure backend is running on port 4000"
Write-Host "2. Check ngrok dashboard: http://localhost:4040"
Write-Host "3. Start your Expo app: cd shopifyApp; npx expo start --clear"
Write-Host ""
Read-Host "Press Enter to exit"


















