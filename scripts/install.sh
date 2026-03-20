#!/bin/bash
set -euo pipefail

SERVICE_NAME="com.granola-sync"
PLIST_PATH="$HOME/Library/LaunchAgents/${SERVICE_NAME}.plist"
PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
CONFIG_DIR="$HOME/.granola-sync"
LOG_DIR="$CONFIG_DIR/logs"
NODE_BIN="$(which node)"

# Read interval from config, default to 5 minutes
INTERVAL_MINUTES=5
if [ -f "$CONFIG_DIR/config.json" ]; then
  PARSED=$(python3 -c "import json; print(json.load(open('$CONFIG_DIR/config.json')).get('intervalMinutes', 5))" 2>/dev/null || echo "5")
  INTERVAL_MINUTES="$PARSED"
fi
INTERVAL_SECONDS=$((INTERVAL_MINUTES * 60))

echo "Installing Granola Notes Sync service..."
echo "  Project:  $PROJECT_DIR"
echo "  Node:     $NODE_BIN"
echo "  Interval: ${INTERVAL_MINUTES}m (${INTERVAL_SECONDS}s)"
echo "  Logs:     $LOG_DIR"

# Create dirs
mkdir -p "$CONFIG_DIR" "$LOG_DIR"

# Build if needed
if [ ! -f "$PROJECT_DIR/dist/index.js" ]; then
  echo "  Building project..."
  cd "$PROJECT_DIR" && npm run build
fi

# Unload existing if present
if launchctl list | grep -q "$SERVICE_NAME"; then
  echo "  Unloading existing service..."
  launchctl unload "$PLIST_PATH" 2>/dev/null || true
fi

# Write plist
cat > "$PLIST_PATH" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${SERVICE_NAME}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${NODE_BIN}</string>
    <string>${PROJECT_DIR}/dist/index.js</string>
  </array>
  <key>StartInterval</key>
  <integer>${INTERVAL_SECONDS}</integer>
  <key>StandardOutPath</key>
  <string>${LOG_DIR}/sync.log</string>
  <key>StandardErrorPath</key>
  <string>${LOG_DIR}/sync-error.log</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key>
    <string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin</string>
  </dict>
  <key>RunAtLoad</key>
  <true/>
  <key>Nice</key>
  <integer>10</integer>
</dict>
</plist>
EOF

# Load the service
launchctl load "$PLIST_PATH"

echo ""
echo "Installed and started."
echo "  View logs:   tail -f $LOG_DIR/sync.log"
echo "  Stop:        launchctl unload $PLIST_PATH"
echo "  Uninstall:   $PROJECT_DIR/scripts/uninstall.sh"
