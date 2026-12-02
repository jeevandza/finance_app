#!/usr/bin/env bash
# Builds a self-contained folder in dist/lambda for `sam deploy`.
set -euo pipefail
cd "$(dirname "$0")/.."
# Placeholders only satisfy the build-time check; real values are read when the server runs.
DATABASE_URL=${DATABASE_URL:-postgresql://build:build@localhost:5432/build} \
JWT_SECRET=${JWT_SECRET:-build-time-placeholder-not-a-real-secret-000} \
	npm run build
rm -rf dist/lambda && mkdir -p dist/lambda
cp -r build package.json package-lock.json dist/lambda/
cp deploy/run.sh dist/lambda/ && chmod +x dist/lambda/run.sh
(cd dist/lambda && npm ci --omit=dev --ignore-scripts --no-audit --no-fund)
echo "Ready: dist/lambda ($(du -sh dist/lambda | cut -f1))"
