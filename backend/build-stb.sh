#!/bin/sh
set -eu

if [ "$(uname -m)" != aarch64 ]; then
    echo "Run this build on the ARM64 STB." >&2
    exit 1
fi

if ! mountpoint -q /mnt/storage; then
    echo "Mount the STB USB storage at /mnt/storage first." >&2
    exit 1
fi

backend_dir=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
version=0.40.6
if [ "${FORCE_BUILD:-0}" != 1 ] && [ "$(sudo docker run --rm --pull=never --network=none --entrypoint /pb/pocketbase intakely-pocketbase:latest --version 2>/dev/null || true)" = "pocketbase version $version" ]; then
    echo "Reusing the installed PocketBase $version image."
    exit 0
fi

build_dir=$(mktemp -d /mnt/storage/.intakely-build.XXXXXX)
cleanup() {
    rm -rf -- "$build_dir"
}
trap cleanup EXIT

checksum=d22c66ceb67ca92b7d767f36d826e848a276bcfa3c197ead20bf87c42208984f
archive="pocketbase_${version}_linux_arm64.zip"

curl -fsSL --max-time 120 -o "$build_dir/pocketbase.zip" \
    "https://github.com/pocketbase/pocketbase/releases/download/v${version}/$archive"
printf '%s  %s\n' "$checksum" "$build_dir/pocketbase.zip" | sha256sum -c -
cp -- "$backend_dir/Dockerfile" "$build_dir/Dockerfile"
# Compose mounts the project hooks and migrations at runtime.
sudo docker build --network=none -t intakely-pocketbase:latest "$build_dir"
