#!/bin/sh
set -eu
mkdir -p SocialGame.app/Contents/MacOS
cp mac/Info.plist SocialGame.app/Contents/Info.plist
/usr/bin/swiftc -module-cache-path "${TMPDIR:-/tmp}/socialgame-swift" mac/Launcher.swift -o SocialGame.app/Contents/MacOS/SocialGame
/usr/bin/codesign --force --sign - SocialGame.app
