#!/bin/sh
# Builds Hazecard.apk signed with your own key. The password is asked for and never saved.
set -e
cd "$(dirname "$0")"
export HAZECARD_KEYSTORE="${HAZECARD_KEYSTORE:-$HOME/hazecard-release.jks}"
[ -f "$HAZECARD_KEYSTORE" ] || { echo "No key at $HAZECARD_KEYSTORE"; exit 1; }

# Use Android Studio's Java and SDK on a Mac if nothing else is set.
studio="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
[ -z "$JAVA_HOME" ] && [ -d "$studio" ] && export JAVA_HOME="$studio"
[ -z "$ANDROID_HOME" ] && [ -d "$HOME/Library/Android/sdk" ] && export ANDROID_HOME="$HOME/Library/Android/sdk"

printf 'Key password: '
trap 'stty echo 2>/dev/null || true' EXIT
stty -echo 2>/dev/null || true
read -r HAZECARD_PASSWORD
stty echo 2>/dev/null || true
echo
export HAZECARD_PASSWORD

./gradlew --no-daemon --no-configuration-cache -q assembleRelease
cp app/build/outputs/apk/release/app-release.apk Hazecard.apk
echo "Done: $(pwd)/Hazecard.apk"
