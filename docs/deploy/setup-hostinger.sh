#!/bin/bash

# ============================================
# Autonomous Coding System - Initial Server Setup
# Run this ONCE on fresh Hostinger VPS: 72.62.146.123
# ============================================

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

VPS_IP="72.62.146.123"

echo -e "${BLUE}========================================${NC}"
echo -e "${BLUE}  Autonomous Coding - Server Setup${NC}"
echo -e "${BLUE}  VPS: ${VPS_IP}${NC}"
echo -e "${BLUE}========================================${NC}"
echo ""

# ============================================
# 1. UPDATE SYSTEM
# ============================================
echo -e "${BLUE}[1/8] Updating system...${NC}"
apt update && apt upgrade -y

# ============================================
# 2. INSTALL PYTHON 3.12
# ============================================
echo -e "${BLUE}[2/8] Installing Python 3.12...${NC}"
apt install -y software-properties-common
add-apt-repository ppa:deadsnakes/ppa -y
apt update
apt install -y python3.12 python3.12-venv python3.12-dev python3-pip

# Set Python 3.12 as default
update-alternatives --install /usr/bin/python3 python3 /usr/bin/python3.12 1

echo "Python version: $(python3 --version)"
echo "Pip version: $(pip3 --version)"

# ============================================
# 3. INSTALL NODE.JS 20
# ============================================
echo -e "${BLUE}[3/8] Installing Node.js 20...${NC}"
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs

echo "Node version: $(node -v)"
echo "NPM version: $(npm -v)"

# ============================================
# 4. INSTALL PM2
# ============================================
echo -e "${BLUE}[4/8] Installing PM2...${NC}"
npm install -g pm2

# ============================================
# 5. INSTALL NGINX
# ============================================
echo -e "${BLUE}[5/8] Installing Nginx...${NC}"
apt install -y nginx

# ============================================
# 6. CREATE DIRECTORIES
# ============================================
echo -e "${BLUE}[6/8] Creating directories...${NC}"
mkdir -p /var/www/autonomous-backend
mkdir -p /var/www/autonomous-frontend
mkdir -p /var/log/pm2
mkdir -p /opt/generations

# Set permissions
chmod 755 /var/www/autonomous-backend
chmod 755 /var/www/autonomous-frontend
chmod 755 /opt/generations

# ============================================
# 7. CONFIGURE NGINX
# ============================================
echo -e "${BLUE}[7/8] Configuring Nginx...${NC}"

# Combined configuration for both services
cat > /etc/nginx/sites-available/autonomous-coding << 'EOF'
# Frontend - Port 3090
server {
    listen 3090;
    server_name 72.62.146.123;

    # Serve Next.js static files directly
    location /_next/static/ {
        alias /var/www/autonomous-frontend/.next/static/;
        expires 365d;
        add_header Cache-Control "public, immutable";
    }

    # Serve public files
    location ~* \.(jpg|jpeg|png|gif|ico|svg|woff|woff2|ttf|eot|pdf)$ {
        root /var/www/autonomous-frontend/public;
        expires 30d;
        add_header Cache-Control "public";
        try_files $uri @nextjs;
    }

    location @nextjs {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        proxy_read_timeout 86400;
    }
}

# Backend API - Port 8000
server {
    listen 8000;
    server_name 72.62.146.123;

    client_max_body_size 100M;

    location / {
        proxy_pass http://127.0.0.1:8001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        proxy_read_timeout 86400;

        # CORS headers for API
        add_header Access-Control-Allow-Origin *;
        add_header Access-Control-Allow-Methods "GET, POST, PUT, DELETE, OPTIONS";
        add_header Access-Control-Allow-Headers "Authorization, Content-Type";
    }
}
EOF

# Enable site
ln -sf /etc/nginx/sites-available/autonomous-coding /etc/nginx/sites-enabled/
rm -f /etc/nginx/sites-enabled/default

# Test and reload nginx
nginx -t
systemctl reload nginx

# ============================================
# 8. CONFIGURE FIREWALL
# ============================================
echo -e "${BLUE}[8/8] Configuring firewall...${NC}"
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 3090/tcp
ufw allow 8000/tcp
ufw --force enable

echo ""
echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}  Server setup complete!${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo -e "${YELLOW}⚠️  IMPORTANT: Configure secrets before deploying${NC}"
echo ""
echo -e "${RED}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${RED}  STEP 1: Create Backend Environment File${NC}"
echo -e "${RED}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo ""
echo "Run this command now (still on VPS):"
echo ""
echo "cat > /var/www/autonomous-backend/.env << 'EOF'
# Claude Auth (choose ONE - OAuth Token OR API Key)
CLAUDE_CODE_OAUTH_TOKEN=your-oauth-token-here
# ANTHROPIC_API_KEY=sk-ant-your-key-here

# GitHub Integration
GITHUB_TOKEN=ghp_your-token-here

# Optional: Web Research
PERPLEXITY_API_KEY=pplx_your-key-here
EOF"
echo ""
echo "Then secure it:"
echo "chmod 600 /var/www/autonomous-backend/.env"
echo ""
echo -e "${YELLOW}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${YELLOW}  STEP 2: Create Frontend Environment File${NC}"
echo -e "${YELLOW}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo ""
echo "cat > /var/www/autonomous-frontend/.env << 'EOF'
PYTHON_BACKEND_URL=http://127.0.0.1:8001
EOF"
echo ""
echo "chmod 600 /var/www/autonomous-frontend/.env"
echo ""
echo -e "${GREEN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${GREEN}  STEP 3: Deploy from Local Machine${NC}"
echo -e "${GREEN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo ""
echo "Exit VPS and run on your local machine:"
echo "  ./deploy/deploy-autonomous.sh"
echo ""
echo -e "${YELLOW}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo ""
echo "Where to get credentials:"
echo "  • Claude OAuth:  Run 'claude setup-token' locally, then copy token"
echo "  • Anthropic API: https://console.anthropic.com/settings/keys (alternative to OAuth)"
echo "  • GitHub Token:  https://github.com/settings/tokens (needs 'repo' permission)"
echo "  • Perplexity:    https://www.perplexity.ai/settings/api (optional)"
echo ""
echo "Documentation:"
echo "  • Full guide: deploy/SECRETS_MANAGEMENT.md"
echo "  • Deployment: deploy/DEPLOYMENT.md"
echo ""
echo "Access URLs (after deployment):"
echo "  • Frontend: http://${VPS_IP}:3090"
echo "  • Backend:  http://${VPS_IP}:8000"
echo ""
