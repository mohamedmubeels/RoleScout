@echo off
setlocal
cd /d "%~dp0"
set "CSC=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if not exist "%CSC%" (
  echo The Windows .NET Framework 4.x compiler is required.
  exit /b 1
)
"%CSC%" /nologo /optimize+ /target:winexe /platform:x64 /out:RoleScout.exe /reference:System.Drawing.dll /reference:System.Windows.Forms.dll RoleScout.cs
if errorlevel 1 exit /b 1
echo Built RoleScout.exe
