#!/bin/bash

# ============================================
# XAHEEN Platform - Deploy Script
# Deploy web app, MCP server, and FastAPI to VPS
# ============================================

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Configuration
VPS_USER="root"
VPS_HOST="72.62.146.123"
XAHEEN_DIR="/var/www/xaheen"
MCP_DIR="/var/www/xaheen-mcp"
WEB_API_DIR="/var/www/xaheen-api"

# Get script directory
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$(dirname "$SCRIPT_DIR")")"
MCP_ROOT="/Volumes/Laravel/Xaheen/xaheen-mcp"

echo -e "${BLUE}========================================${NC}"
echo -e "${BLUE}  XAHEEN Platform Deployment${NC}"
echo -e "${BLUE}  Target: ${VPS_HOST}${NC}"
echo -e "${BLUE}========================================${NC}"
echo ""

# ============================================
# 0. CHECK REQUIREMENTS
# ============================================
echo -e "${YELLOW}[0/5] Checking requirements...${NC}"

# Check SSH access
if ! ssh -o ConnectTimeout=5 -o StrictHostKeyChecking=no "${VPS_USER}@${VPS_HOST}" "echo 'OK'" > /dev/null 2>&1; then
  echo -e "${RED}Cannot connect to VPS. Check SSH access.${NC}"
  exit 1
fi
echo -e "${GREEN}  ✓ SSH access OK${NC}"

# ============================================
# 1. BUILD WEB APPLICATION
# ============================================
echo -e "${YELLOW}[1/5] Building XAHEEN web app...${NC}"

cd "$PROJECT_ROOT/apps/frontend"

# Install dependencies if needed
if [ ! -d "node_modules" ]; then
  npm install
fi

# Build for web
npm run build:web

if [ ! -d "dist-web" ]; then
  echo -e "${RED}Build failed - dist-web directory not found${NC}"
  exit 1
fi

echo -e "${GREEN}  ✓ Web app built successfully${NC}"

# ============================================
# 2. BUILD MCP SERVER (Optional)
# ============================================
echo -e "${YELLOW}[2/5] Building MCP server...${NC}"

SKIP_MCP=false

if [ ! -d "$MCP_ROOT" ]; then
  echo -e "${YELLOW}  ⚠ MCP server directory not found at $MCP_ROOT${NC}"
  echo -e "${YELLOW}  → Skipping MCP server deployment${NC}"
  SKIP_MCP=true
else
  cd "$MCP_ROOT"

  # Install dependencies if needed
  if [ ! -d "node_modules" ]; then
    npm install || {
      echo -e "${YELLOW}  ⚠ MCP npm install failed - skipping${NC}"
      SKIP_MCP=true
    }
  fi

  if [ "$SKIP_MCP" = false ]; then
    # Build TypeScript
    npm run build || {
      echo -e "${YELLOW}  ⚠ MCP build failed - skipping MCP deployment${NC}"
      SKIP_MCP=true
    }
  fi

  if [ "$SKIP_MCP" = false ] && [ ! -d "dist" ]; then
    echo -e "${YELLOW}  ⚠ MCP dist directory not found - skipping${NC}"
    SKIP_MCP=true
  fi
fi

if [ "$SKIP_MCP" = false ]; then
  echo -e "${GREEN}  ✓ MCP server built successfully${NC}"
else
  echo -e "${YELLOW}  → Continuing without MCP server${NC}"
fi

# ============================================
# 3. DEPLOY TO VPS
# ============================================
echo -e "${YELLOW}[3/5] Deploying to VPS...${NC}"

# Create directories on VPS
ssh -o StrictHostKeyChecking=no "${VPS_USER}@${VPS_HOST}" << 'ENDSSH'
mkdir -p /var/www/xaheen
mkdir -p /var/www/xaheen-mcp
mkdir -p /var/www/xaheen-api
mkdir -p /var/log/pm2
mkdir -p /opt/xaheen/specs
ENDSSH

# Deploy Web App (static files)
echo "  → Uploading web app..."
rsync -avz --delete --progress -e "ssh -o StrictHostKeyChecking=no" \
  "$PROJECT_ROOT/apps/frontend/dist-web/" \
  "${VPS_USER}@${VPS_HOST}:${XAHEEN_DIR}/"

# Deploy MCP Server (if built)
if [ "$SKIP_MCP" = false ]; then
  echo "  → Uploading MCP server..."
  rsync -avz --delete --progress -e "ssh -o StrictHostKeyChecking=no" \
    --exclude 'node_modules' \
    --exclude '.env' \
    --exclude '.env.local' \
    "$MCP_ROOT/dist/" \
    "${VPS_USER}@${VPS_HOST}:${MCP_DIR}/dist/"

  rsync -avz --progress -e "ssh -o StrictHostKeyChecking=no" \
    "$MCP_ROOT/package.json" \
    "$MCP_ROOT/package-lock.json" \
    "${VPS_USER}@${VPS_HOST}:${MCP_DIR}/"
else
  echo "  → Skipping MCP server upload"
fi

# Deploy Web API (FastAPI)
echo "  → Uploading web API..."
rsync -avz --delete --progress -e "ssh -o StrictHostKeyChecking=no" \
  --exclude 'venv' \
  --exclude '__pycache__' \
  --exclude '*.pyc' \
  --exclude '.pytest_cache' \
  --exclude '.env' \
  "$PROJECT_ROOT/web-api/" \
  "${VPS_USER}@${VPS_HOST}:${WEB_API_DIR}/"

echo -e "${GREEN}  ✓ Upload complete${NC}"

# ============================================
# 4. SETUP AND START SERVICES
# ============================================
echo -e "${YELLOW}[4/5] Setting up services on VPS...${NC}"

ssh -o StrictHostKeyChecking=no "${VPS_USER}@${VPS_HOST}" << 'ENDSSH'
set -e

echo "Installing MCP server dependencies..."
cd /var/www/xaheen-mcp
npm install --production

echo "Setting up Python environment..."
cd /var/www/xaheen-api
if [ ! -d "venv" ]; then
  python3 -m venv venv
fi
source venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt 2>/dev/null || pip install fastapi uvicorn python-dotenv httpx pydantic

# Create default .env if not exists
if [ ! -f "/var/www/xaheen-mcp/.env" ]; then
  cat > /var/www/xaheen-mcp/.env << 'EOF'
NODE_ENV=production
MCP_PORT=3100
MCP_HOST=0.0.0.0
AUTH_ENABLED=true
MASTER_API_KEY=xaheen_change_this_key
XAHEEN_API_URL=http://localhost:8000
EOF
  echo "Created default MCP .env - please update MASTER_API_KEY"
fi

if [ ! -f "/var/www/xaheen-api/.env" ]; then
  cat > /var/www/xaheen-api/.env << 'EOF'
SPECS_DIR=/opt/xaheen/specs
ADMIN_PASSWORD=change_this_password
API_SECRET_KEY=change_this_secret
EOF
  echo "Created default API .env - please update passwords"
fi

# Create PM2 ecosystem
cat > /var/www/xaheen-ecosystem.config.js << 'EOF'
module.exports = {
  apps: [
    {
      name: 'xaheen-mcp',
      cwd: '/var/www/xaheen-mcp',
      script: 'dist/server.js',
      instances: 1,
      env: {
        NODE_ENV: 'production',
        MCP_PORT: 3100
      },
      max_memory_restart: '500M',
      error_file: '/var/log/pm2/xaheen-mcp-error.log',
      out_file: '/var/log/pm2/xaheen-mcp-out.log'
    },
    {
      name: 'xaheen-api',
      cwd: '/var/www/xaheen-api',
      script: '/var/www/xaheen-api/venv/bin/uvicorn',
      args: 'api.server:app --host 0.0.0.0 --port 8000',
      interpreter: 'none',
      instances: 1,
      max_memory_restart: '500M',
      error_file: '/var/log/pm2/xaheen-api-error.log',
      out_file: '/var/log/pm2/xaheen-api-out.log'
    }
  ]
};
EOF

# Stop existing services
pm2 stop xaheen-mcp 2>/dev/null || true
pm2 stop xaheen-api 2>/dev/null || true
pm2 delete xaheen-mcp 2>/dev/null || true
pm2 delete xaheen-api 2>/dev/null || true

# Start services
pm2 start /var/www/xaheen-ecosystem.config.js
pm2 save
pm2 startup systemd -u root --hp /root 2>/dev/null || true

echo ""
echo "✅ Services started!"
pm2 status
ENDSSH

# ============================================
# 5. CONFIGURE NGINX
# ============================================
echo -e "${YELLOW}[5/5] Configuring Nginx...${NC}"

ssh -o StrictHostKeyChecking=no "${VPS_USER}@${VPS_HOST}" << 'ENDSSH'
# Create Nginx config for XAHEEN
cat > /etc/nginx/sites-available/xaheen << 'EOF'
# XAHEEN Web App - Port 5174 (static files)
server {
    listen 5174;
    server_name 72.62.146.123;
    root /var/www/xaheen;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }
}

# XAHEEN API (FastAPI) - Port 8000
server {
    listen 8000;
    server_name 72.62.146.123;

    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_read_timeout 86400;
    }

    location /ws {
        proxy_pass http://127.0.0.1:8000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}

# MCP Server - Port 3100
server {
    listen 3100;
    server_name 72.62.146.123;

    location / {
        proxy_pass http://127.0.0.1:3100;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
EOF

# Enable site
ln -sf /etc/nginx/sites-available/xaheen /etc/nginx/sites-enabled/

# Test and reload nginx
nginx -t && systemctl reload nginx

# Ensure firewall allows ports
ufw allow 5174/tcp 2>/dev/null || true
ufw allow 8000/tcp 2>/dev/null || true
ufw allow 3100/tcp 2>/dev/null || true

echo "✅ Nginx configured!"
ENDSSH

echo ""
echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}  XAHEEN Deployment Complete!${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo -e "Access your application:"
echo -e "  Web App:    ${GREEN}http://${VPS_HOST}:5174${NC}"
echo -e "  API:        ${GREEN}http://${VPS_HOST}:8000${NC}"
echo -e "  MCP Server: ${GREEN}http://${VPS_HOST}:3100${NC}"
echo ""
echo -e "Check status:"
echo -e "  ssh ${VPS_USER}@${VPS_HOST} 'pm2 status'"
echo ""
echo -e "View logs:"
echo -e "  ssh ${VPS_USER}@${VPS_HOST} 'pm2 logs xaheen-api'"
echo -e "  ssh ${VPS_USER}@${VPS_HOST} 'pm2 logs xaheen-mcp'"
echo ""
