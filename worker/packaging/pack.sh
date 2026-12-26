#!/usr/bin/env bash
# Release packaging in the Debian cross-build container.
set -euo pipefail
version=$(sed -n 's/^version = "\(.*\)"/\1/p' /worker/Cargo.toml)
assets=/src/assets
pkg=/src/packaging
mkdir -p /out /deb/{DEBIAN,usr/{bin,lib/lim-worker/runtime,share/{applications,pixmaps}}} /win/runtime
d=/deb/usr/lib/lim-worker/runtime
for target in "$d" /win/runtime; do
 cp "$assets"/runtime/* "$target/"
 chmod 644 "$target"/*
done
cp "$assets"/linux-LICENSE "$d"/node-LICENSE
cp "$assets"/node /lin/bin/ggml-rpc-server "$d/"
chmod 755 "$d"/{node,ggml-rpc-server}
cp /worker/target/release/lim-worker /deb/usr/bin/
cp "$pkg"/lim-worker.desktop /deb/usr/share/applications/
cp "$assets"/128x128.png /deb/usr/share/pixmaps/lim-worker.png
cat > /deb/DEBIAN/control <<END
Package: lim-worker
Version: $version
Architecture: amd64
Maintainer: Carmelo Sammarco <lim-worker@localhost>
Section: utils
Priority: optional
Depends: libwebkit2gtk-4.1-0, libayatana-appindicator3-1, libgtk-3-0, libgomp1, libc6 (>= 2.36), libstdc++6, libssl3
Installed-Size: $(du -sk /deb/usr|cut -f1)
Description: Desktop RPC worker for Local Inference Manager
END
dpkg-deb --root-owner-group -Zxz -z4 --build /deb "/out/LIM-Worker-$version-linux-amd64.deb"
mkdir -p /appdir
cp -R /deb/usr /appdir/
cp "$pkg"/{AppRun,lim-worker.desktop} /appdir/
chmod +x /appdir/AppRun
cp "$assets"/128x128.png /appdir/lim-worker.png
cp "$assets"/AppImage-* /appdir/usr/lib/lim-worker/runtime/
image="/out/LIM-Worker-$version-linux-x86_64.AppImage"
cp "$assets"/app-runtime "$image"
mksquashfs /appdir "$image" -offset "$(stat -c%s "$image")" -noappend -all-root -comp zstd -processors 3
dd if="$assets/app-runtime" of="$image" conv=notrunc bs=1M
chmod +x "$image"
cp "$assets"/win-LICENSE /win/runtime/node-LICENSE
cp "$assets"/node.exe /winbuild/bin/ggml-rpc-server.exe /win/runtime/
cp /wtarget/x86_64-pc-windows-gnu/release/{lim-worker.exe,WebView2Loader.dll} /win/
for f in /win/runtime/*;do printf 'Delete "$INSTDIR\\runtime\\%s"\n' "$(basename "$f")";done >/win/delete.nsh
makensis -DVERSION="$version" "$pkg"/installer.nsi
