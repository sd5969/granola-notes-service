#!/bin/bash
set -euo pipefail

SERVICE_NAME="com.granola-sync"
PLIST_PATH="$HOME/Library/LaunchAgents/${SERVICE_NAME}.plist"

echo "Uninstalling Granola Notes Sync service..."

if launchctl list | grep -q "$SERVICE_NAME"; then
  launchctl unload "$PLIST_PATH"
  echo "  Service stopped."
else
  echo "  Service was not running."
fi

if [ -f "$PLIST_PATH" ]; then
  rm "$PLIST_PATH"
  echo "  Removed $PLIST_PATH"
else
  echo "  No plist found."
fi

echo ""
echo "Uninstalled. Config and state at ~/.granola-sync/ were preserved."
echo "To remove all data: rm -rf ~/.granola-sync"
