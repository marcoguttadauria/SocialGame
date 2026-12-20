#!/bin/sh
set -eu
mkdir -p ZeroChiacchiere.app/Contents/MacOS
cp mac/Info.plist ZeroChiacchiere.app/Contents/Info.plist
/usr/bin/swiftc -module-cache-path "${TMPDIR:-/tmp}/socialgame-swift" mac/Launcher.swift -o ZeroChiacchiere.app/Contents/MacOS/ZeroChiacchiere
/usr/bin/codesign --force --sign - ZeroChiacchiere.app
