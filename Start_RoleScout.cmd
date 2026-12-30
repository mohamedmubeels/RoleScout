@echo off
cd /d "%~dp0"
if not exist RoleScout.exe call Build_Windows.cmd
if exist RoleScout.exe (
  start "" "%~dp0RoleScout.exe"
  exit /b 0
)
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required. Install the free LTS version from nodejs.org.
  pause
  exit /b 1
)
start "RoleScout Server" /min node server.mjs
timeout /t 2 /nobreak >nul
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
  start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" "http://127.0.0.1:8790"
) else if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" (
  start "" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" "http://127.0.0.1:8790"
) else (
  start "" "http://127.0.0.1:8790"
)
