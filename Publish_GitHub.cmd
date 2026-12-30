@echo off
cd /d "%~dp0"
where git >nul || exit /b 1
where gh >nul || (echo Install GitHub CLI first. & pause & exit /b 1)
gh auth status || exit /b 1
choice /M "Create a private RoleScout repository in this account"
if errorlevel 2 exit /b 1
if not exist .git git init -b main
git add .gitignore README.md ARCHITECTURE.md PERFORMANCE.md package.json RoleScout.cs desktop.js *.mjs *.cmd public chrome-extension
git diff --cached --quiet || git commit -m "Build RoleScout job finder"
git rev-parse --verify HEAD || exit /b 1
gh repo create RoleScout --private --source=. --remote=origin --push
pause
