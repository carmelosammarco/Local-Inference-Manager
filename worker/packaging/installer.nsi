Unicode True
!include "MUI2.nsh"
Name "LIM Worker ${VERSION}"
OutFile "/out/LIM-Worker-${VERSION}-windows-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\LIM Worker"
RequestExecutionLevel user
SetCompressor /FINAL zlib
!define MUI_ICON "/src/assets/icon.ico"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
Section
 SetOutPath "$INSTDIR"
 File "/win/lim-worker.exe"
 File "/win/WebView2Loader.dll"
 File /r "/win/runtime"
 WriteUninstaller "$INSTDIR\Uninstall.exe"
 CreateShortCut "$SMPROGRAMS\LIM Worker.lnk" "$INSTDIR\lim-worker.exe"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\LIMWorker" "DisplayName" "LIM Worker"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\LIMWorker" "DisplayVersion" "${VERSION}"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\LIMWorker" "UninstallString" '"$INSTDIR\Uninstall.exe"'
SectionEnd
Section "Uninstall"
 Delete "$SMPROGRAMS\LIM Worker.lnk"
 Delete "$SMSTARTUP\LIM Worker.vbs"
 Delete "$INSTDIR\lim-worker.exe"
 Delete "$INSTDIR\WebView2Loader.dll"
 Delete "$INSTDIR\Uninstall.exe"
 !include "/win/delete.nsh"
 RMDir "$INSTDIR\runtime"
 RMDir "$INSTDIR"
 DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\LIMWorker"
SectionEnd
