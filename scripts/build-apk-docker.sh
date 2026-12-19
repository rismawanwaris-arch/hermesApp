#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

echo "1. Syncing web assets into Capacitor Android project..."
npm run android:sync

echo "2. Building Android builder Docker image..."
docker build -f Dockerfile.android -t hermes-hub-android-builder:local .

echo "3. Running Gradle assembleDebug inside Docker..."
mkdir -p dist-apk
docker run --rm \
  -v "$ROOT_DIR:/workspace" \
  -w /workspace/apps/web/android \
  hermes-hub-android-builder:local \
  ./gradlew assembleDebug

cp apps/web/android/app/build/outputs/apk/debug/app-debug.apk dist-apk/hermes-hub-debug.apk
echo "APK siap di: dist-apk/hermes-hub-debug.apk"
