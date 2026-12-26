#!/usr/bin/env bash
# Build the same thin AppImage as the 1.0.3 release, with host GTK and WebKit.
set -euo pipefail
out=$1
worker=$2
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
if [[ -n "${APPIMAGE_RUNTIME:-}" ]];then
 cp "$APPIMAGE_RUNTIME" "$tmp/runtime"
else
 curl -fLsS https://github.com/AppImage/type2-runtime/releases/download/continuous/runtime-x86_64 -o "$tmp/runtime"
fi
echo "617aa77314d57c8b8e4fae9c3f0b35af7b30d5529cb69e98f64f92510ed98a46  $tmp/runtime" | sha256sum -c -
mkdir -p "$tmp/app/usr/bin" "$tmp/app/usr/lib/lim-worker"
cp -R runtime "$tmp/app/usr/lib/lim-worker/"
cp packaging/AppImage-* "$tmp/app/usr/lib/lim-worker/runtime/"
cp packaging/{AppRun,lim-worker.desktop} "$tmp/app/"
cp icons/128x128.png "$tmp/app/lim-worker.png"
cp "$worker" "$tmp/app/usr/bin/lim-worker"
chmod +x "$tmp/app/AppRun"
mksquashfs "$tmp/app" "$tmp/fs" -noappend -all-root -comp zstd -processors 3
(set -C;cat "$tmp/runtime" "$tmp/fs" >"$out")
chmod +x "$out"
