#!/usr/bin/env bash
# Usage: package.sh <version>. Writes dist/themes-engine-<version>.tgz and dist/SHA256SUMS.
set -euo pipefail
version=${1:?version}
cd "$(dirname "$0")/.."

rm -rf dist
mkdir -p dist/themes-engine
cp themes-engine/index.php themes-engine/themes-engine.js LICENSE NOTICE dist/themes-engine/
# fixed order, owner and time, so the same commit gives the same bytes
tar -C dist --sort=name --owner=0 --group=0 --numeric-owner --mtime="@$(git log -1 --format=%ct)" \
    -cf - themes-engine | gzip -n > "dist/themes-engine-$version.tgz"
rm -rf dist/themes-engine
(cd dist && sha256sum ./*.tgz > SHA256SUMS)
