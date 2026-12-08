# CREDO One-Command Local Launcher (PostgreSQL 17 + Express API :5000 + CRA Client :3000)
$ErrorActionPreference = "Continue"

$pgBin = "C:\Users\kiddiex\pgsql\bin_root\bin\postgres.exe"
$pgData = "C:\Users\kiddiex\pgsql\data"

$pgListening = netstat -ano | Select-String "127.0.0.1:5432"
if (-not $pgListening -and (Test-Path $pgBin)) {
    Write-Host "Starting PostgreSQL 17 on port 5432..."
    Start-Process -FilePath $pgBin -ArgumentList "-D `"$pgData`" -p 5432" -WindowStyle Minimized
    Start-Sleep -Seconds 3
}

Write-Host "Starting CREDO Express API Server on http://localhost:5000..."
Start-Process -FilePath "npm.cmd" -ArgumentList "start" -WorkingDirectory "$PSScriptRoot\server"

Write-Host "Starting CREDO Create React App Frontend on http://localhost:3000..."
Start-Process -FilePath "npm.cmd" -ArgumentList "start" -WorkingDirectory "$PSScriptRoot\client"
