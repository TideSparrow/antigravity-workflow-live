#!/usr/bin/env bash
set -euo pipefail

REPO_DIR="$(cd "$(dirname "$0")" && pwd)"
TARGET_DIR="${HOME}/.gemini/config/plugins/workflow-live"

echo "Installing Workflow Live plugin into: ${TARGET_DIR}"
mkdir -p "${TARGET_DIR}/assets" "${TARGET_DIR}/ui"

cp -R "${REPO_DIR}/package.json" \
      "${REPO_DIR}/plugin.json" \
      "${REPO_DIR}/mcp_config.json" \
      "${REPO_DIR}/hooks.json" \
      "${REPO_DIR}/rules" \
      "${REPO_DIR}/hooks" \
      "${REPO_DIR}/server" \
      "${TARGET_DIR}/"

cp "${REPO_DIR}/assets/logo.svg" "${TARGET_DIR}/assets/logo.svg"
cp -R "${REPO_DIR}/ui/src" "${REPO_DIR}/ui/build.mjs" "${TARGET_DIR}/ui/"
chmod +x "${TARGET_DIR}/hooks/track.mjs" "${TARGET_DIR}/server/index.mjs"

cd "${TARGET_DIR}"
echo "Installing dependencies..."
npm install --no-audit --no-fund --silent

echo "Building single-file MCP App UI..."
npm run build:ui

echo ""
echo "Done! Workflow Live has been installed to ${TARGET_DIR}."
echo "Open the right side pane '+' menu (or left sidebar) in Antigravity and choose 'Workflow Live'."
