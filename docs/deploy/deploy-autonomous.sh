#!/bin/bash

# ============================================
# Autonomous Coding System - Deploy Script
# Run from local machine to deploy to VPS
# ============================================

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

# Configuration
VPS_USER="root"
VPS_HOST="72.62.146.123"
BACKEND_DIR="/var/www/autonomous-backend"
FRONTEND_DIR="/var/www/autonomous-frontend"

# Get script directory
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}  Autonomous Coding Deployment${NC}"
echo -e "${GREEN}========================================${NC}"

# ============================================
# 0. CHECK SECRETS ON VPS
# ============================================
echo -e "${YELLOW}[0/4] Checking secrets on VPS...${NC}"

# Check if .env exists on VPS
if ! ssh -o StrictHostKeyChecking=no "${VPS_USER}@${VPS_HOST}" "test -f ${BACKEND_DIR}/.env"; then
  echo -e "${RED}========================================${NC}"
  echo -e "${RED}  ERROR: Secrets not configured!${NC}"
  echo -e "${RED}========================================${NC}"
  echo ""
  echo -e "${YELLOW}The backend .env file is missing on VPS.${NC}"
  echo ""
  echo "Please create it first:"
  echo ""
  echo "  ssh ${VPS_USER}@${VPS_HOST}"
  echo "  nano ${BACKEND_DIR}/.env"
  echo ""
  echo "Add your secrets (choose ONE Claude auth method):"
  echo "  CLAUDE_CODE_OAUTH_TOKEN=xxxxx  (from 'claude setup-token')"
  echo "  # OR"
  echo "  ANTHROPIC_API_KEY=sk-ant-xxxxx  (from console.anthropic.com)"
  echo ""
  echo "  GITHUB_TOKEN=ghp_xxxxx"
  echo "  PERPLEXITY_API_KEY=pplx-xxxxx"
  echo ""
  echo "Then run this deployment again."
  echo ""
  echo "See deploy/SECRETS_MANAGEMENT.md for details."
  echo ""
  exit 1
fi

echo -e "${GREEN}  ✓ Secrets file exists on VPS${NC}"

# ============================================
# 1. BUILD FRONTEND
# ============================================
echo -e "${YELLOW}[1/4] Building Next.js frontend...${NC}"
cd "$PROJECT_ROOT/dashboard"
npm install
npm run build

if [ ! -d ".next/standalone" ]; then
  echo -e "${RED}Build failed - standalone directory not found${NC}"
  exit 1
fi

echo -e "${GREEN}Frontend build successful!${NC}"

# ============================================
# 2. PREPARE DEPLOYMENT PACKAGES
# ============================================
echo -e "${YELLOW}[2/4] Preparing deployment packages...${NC}"

# Frontend package
FRONTEND_TMP="/tmp/autonomous-frontend-$(date +%s)"
mkdir -p "$FRONTEND_TMP"

# Copy standalone build
cp -a .next/standalone/. "$FRONTEND_TMP/"

# Copy static files
mkdir -p "$FRONTEND_TMP/.next/static"
cp -r .next/static/* "$FRONTEND_TMP/.next/static/"

# Copy public folder
cp -r public "$FRONTEND_TMP/"

# Backend package (just sync the directory)
cd "$PROJECT_ROOT/python-backend"

echo -e "${GREEN}Packages prepared!${NC}"

# ============================================
# 3. DEPLOY TO VPS
# ============================================
echo -e "${YELLOW}[3/4] Deploying to VPS...${NC}"

# Deploy frontend
echo "  → Uploading frontend..."
rsync -avz --delete --progress -e "ssh -o StrictHostKeyChecking=no" \
  "$FRONTEND_TMP/" \
  "${VPS_USER}@${VPS_HOST}:${FRONTEND_DIR}/"

# Deploy backend
echo "  → Uploading backend..."
rsync -avz --delete --progress -e "ssh -o StrictHostKeyChecking=no" \
  --exclude 'venv' \
  --exclude '__pycache__' \
  --exclude '*.pyc' \
  --exclude '.pytest_cache' \
  --exclude 'generations/*' \
  --exclude '.env' \
  --exclude '.env.local' \
  "$PROJECT_ROOT/python-backend/" \
  "${VPS_USER}@${VPS_HOST}:${BACKEND_DIR}/"

# Deploy PM2 configs
echo "  → Uploading PM2 configurations..."
scp -o StrictHostKeyChecking=no \
  "$SCRIPT_DIR/ecosystem-backend.config.js" \
  "${VPS_USER}@${VPS_HOST}:${BACKEND_DIR}/"

scp -o StrictHostKeyChecking=no \
  "$SCRIPT_DIR/ecosystem-frontend.config.js" \
  "${VPS_USER}@${VPS_HOST}:${FRONTEND_DIR}/"

echo -e "${GREEN}Upload complete!${NC}"

# ============================================
# 4. RESTART SERVICES ON VPS
# ============================================
echo -e "${YELLOW}[4/4] Restarting services on VPS...${NC}"

ssh -o StrictHostKeyChecking=no "${VPS_USER}@${VPS_HOST}" << 'ENDSSH'
set -e

# Create log directory
mkdir -p /var/log/pm2

# ============================================
# Setup Python Backend
# ============================================
echo "Setting up Python backend..."
cd /var/www/autonomous-backend

# Create virtual environment if not exists
if [ ! -d "venv" ]; then
  python3 -m venv venv
fi

# Activate and install dependencies
source venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt

# Ensure .env exists
if [ ! -f ".env" ]; then
  echo "Creating default .env file..."
  cat > .env << 'EOF'
ANTHROPIC_API_KEY=your_key_here
PERPLEXITY_API_KEY=your_key_here
GITHUB_TOKEN=your_token_here
EOF
  echo "⚠️  WARNING: Please update /var/www/autonomous-backend/.env with your API keys!"
fi

# Stop and restart backend
pm2 stop autonomous-backend 2>/dev/null || true
pm2 delete autonomous-backend 2>/dev/null || true
pm2 start ecosystem-backend.config.js

# ============================================
# Setup Next.js Frontend
# ============================================
echo "Setting up Next.js frontend..."
cd /var/www/autonomous-frontend

# Ensure .env exists
if [ ! -f ".env" ]; then
  echo "Creating default .env file..."
  cat > .env << 'EOF'
PYTHON_BACKEND_URL=http://127.0.0.1:8001
EOF
fi

# Stop and restart frontend
pm2 stop autonomous-frontend 2>/dev/null || true
pm2 delete autonomous-frontend 2>/dev/null || true
pm2 start ecosystem-frontend.config.js

# Save PM2 process list
pm2 save

# Ensure PM2 starts on boot
pm2 startup systemd -u root --hp /root 2>/dev/null || true

echo ""
echo "✅ Services restarted successfully!"
echo ""
pm2 status
ENDSSH

# Cleanup
rm -rf "$FRONTEND_TMP"

echo ""
echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}  Deployment complete!${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo -e "Access your application:"
echo -e "  Frontend: ${GREEN}http://${VPS_HOST}:3090${NC}"
echo -e "  Backend:  ${GREEN}http://${VPS_HOST}:8000${NC}"
echo ""
echo -e "Check status:"
echo -e "  ssh ${VPS_USER}@${VPS_HOST} 'pm2 status'"
echo ""
echo -e "View logs:"
echo -e "  ssh ${VPS_USER}@${VPS_HOST} 'pm2 logs autonomous-frontend'"
echo -e "  ssh ${VPS_USER}@${VPS_HOST} 'pm2 logs autonomous-backend'"
echo ""
