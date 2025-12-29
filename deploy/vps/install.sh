#!/bin/bash
# Auto-Claude VPS Installation Script
# Tested on Ubuntu 22.04 LTS

set -e

echo "=========================================="
echo "  Auto-Claude VPS Installation"
echo "=========================================="

# Check if running as root
if [ "$EUID" -ne 0 ]; then
  echo "Please run as root (sudo ./install.sh)"
  exit 1
fi

# Get the actual user (not root)
ACTUAL_USER=${SUDO_USER:-$USER}
HOME_DIR=$(eval echo ~$ACTUAL_USER)
INSTALL_DIR="$HOME_DIR/auto-claude"

echo "Installing for user: $ACTUAL_USER"
echo "Install directory: $INSTALL_DIR"

# Update system
echo ""
echo "[1/8] Updating system packages..."
apt-get update -qq
apt-get upgrade -y -qq

# Install dependencies
echo "[2/8] Installing system dependencies..."
apt-get install -y -qq \
  curl \
  git \
  build-essential \
  python3 \
  python3-pip \
  python3-venv \
  xvfb \
  libgtk-3-0 \
  libnotify4 \
  libnss3 \
  libxss1 \
  libxtst6 \
  xdg-utils \
  libatspi2.0-0 \
  libdrm2 \
  libgbm1 \
  libasound2 \
  fonts-liberation \
  libappindicator3-1 \
  redis-server

# Install Node.js 22
echo "[3/8] Installing Node.js 22..."
if ! command -v node &> /dev/null || [[ $(node -v) != v22* ]]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y -qq nodejs
fi

# Install pnpm
echo "[4/8] Installing pnpm..."
npm install -g pnpm

# Install Claude CLI
echo "[5/8] Installing Claude CLI..."
if ! command -v claude &> /dev/null; then
  npm install -g @anthropic-ai/claude-code
fi

# Clone or update repository
echo "[6/8] Setting up Auto-Claude..."
if [ -d "$INSTALL_DIR" ]; then
  echo "Updating existing installation..."
  cd "$INSTALL_DIR"
  sudo -u $ACTUAL_USER git pull
else
  echo "Cloning repository..."
  sudo -u $ACTUAL_USER git clone https://github.com/xalatechnologies/Auto-Claude.git "$INSTALL_DIR"
  cd "$INSTALL_DIR"
fi

# Install dependencies
echo "[7/8] Installing project dependencies..."
cd "$INSTALL_DIR"
sudo -u $ACTUAL_USER pnpm install

# Build the application
echo "[8/8] Building application..."
sudo -u $ACTUAL_USER pnpm build

# Setup systemd service
echo ""
echo "Setting up systemd service..."
cat > /etc/systemd/system/auto-claude.service << EOF
[Unit]
Description=Auto-Claude Autonomous Coding Agent
After=network.target redis.target

[Service]
Type=simple
User=$ACTUAL_USER
WorkingDirectory=$INSTALL_DIR
Environment=DISPLAY=:99
Environment=NODE_ENV=production
ExecStartPre=/usr/bin/Xvfb :99 -screen 0 1920x1080x24 &
ExecStart=/usr/bin/pnpm start
Restart=on-failure
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF

# Create wrapper script
cat > "$INSTALL_DIR/start-headless.sh" << 'EOF'
#!/bin/bash
# Start Auto-Claude in headless mode

export DISPLAY=:99

# Start Xvfb if not running
if ! pgrep -x "Xvfb" > /dev/null; then
  Xvfb :99 -screen 0 1920x1080x24 &
  sleep 2
fi

# Start the application
cd "$(dirname "$0")"
pnpm start
EOF
chmod +x "$INSTALL_DIR/start-headless.sh"
chown $ACTUAL_USER:$ACTUAL_USER "$INSTALL_DIR/start-headless.sh"

# Enable and start Redis
systemctl enable redis-server
systemctl start redis-server

# Reload systemd
systemctl daemon-reload

echo ""
echo "=========================================="
echo "  Installation Complete!"
echo "=========================================="
echo ""
echo "Next steps:"
echo ""
echo "1. Configure your environment:"
echo "   cp $INSTALL_DIR/.env.example $INSTALL_DIR/.env"
echo "   nano $INSTALL_DIR/.env"
echo ""
echo "2. Set your API keys in .env:"
echo "   - ANTHROPIC_API_KEY (required)"
echo "   - OPENROUTER_API_KEY (optional fallback)"
echo "   - SLACK_BOT_TOKEN (optional notifications)"
echo ""
echo "3. Start the service:"
echo "   sudo systemctl enable auto-claude"
echo "   sudo systemctl start auto-claude"
echo ""
echo "4. Check status:"
echo "   sudo systemctl status auto-claude"
echo "   sudo journalctl -u auto-claude -f"
echo ""
echo "Manual start (for testing):"
echo "   cd $INSTALL_DIR && ./start-headless.sh"
echo ""
