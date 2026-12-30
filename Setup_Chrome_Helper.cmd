@echo off
cd /d "%~dp0"
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
  start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" "chrome://extensions/"
) else if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" (
  start "" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" "chrome://extensions/"
) else (
  echo Open chrome://extensions/ in Chrome manually.
)
start "" explorer.exe "%~dp0chrome-extension"
echo Enable Developer mode, select Load unpacked, choose the chrome-extension folder.
pause
