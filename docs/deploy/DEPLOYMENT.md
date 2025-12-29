# Hostinger VPS Deployment Guide

Complete deployment guide for the Autonomous Coding System on Hostinger VPS at `72.62.146.123`.

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Hostinger VPS                             │
│                  72.62.146.123                              │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  Nginx (Reverse Proxy)                               │  │
│  │  - Port 3090 → Frontend (Next.js on 3000)           │  │
│  │  - Port 8000 → Backend (Python on 8001)             │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                              │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  PM2 Process Manager                                 │  │
│  │                                                       │  │
│  │  ┌─────────────────────────────────────────────┐    │  │
│  │  │  autonomous-frontend                         │    │  │
│  │  │  Next.js Dashboard (Port 3000)              │    │  │
│  │  │  /var/www/autonomous-frontend                │    │  │
│  │  └─────────────────────────────────────────────┘    │  │
│  │                                                       │  │
│  │  ┌─────────────────────────────────────────────┐    │  │
│  │  │  autonomous-backend                          │    │  │
│  │  │  Python FastAPI (Port 8001)                 │    │  │
│  │  │  /var/www/autonomous-backend                 │    │  │
│  │  └─────────────────────────────────────────────┘    │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                              │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  File System                                         │  │
│  │  /opt/generations - Generated projects              │  │
│  │  /var/log/pm2 - Application logs                    │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

## Prerequisites

### Local Machine
- SSH access to VPS
- Git repository access
- Node.js 20+ installed
- SSH key configured for VPS access

### VPS Requirements
- Ubuntu 22.04 or later
- Root access
- 2GB+ RAM recommended
- 20GB+ disk space

### API Keys & Tokens Required

You'll need these secrets before deploying:

| Secret | Required | Where to Get |
|--------|----------|--------------|
| `CLAUDE_CODE_OAUTH_TOKEN` | ✅ Yes* | Run `claude setup-token` locally |
| `ANTHROPIC_API_KEY` | ✅ Yes* | https://console.anthropic.com/settings/keys |
| `GITHUB_TOKEN` | ✅ Yes (VPS) | https://github.com/settings/tokens |
| `PERPLEXITY_API_KEY` | ⚪ Optional | https://www.perplexity.ai/settings/api |

**\*Claude Authentication**: Choose **ONE** - either OAuth Token (uses Claude Pro) OR API Key (pay-per-use).

**GitHub Token Permissions**: Enable `repo` (full control) and `workflow` (if using CI/CD).

**⚠️ SECURITY WARNING**: Never commit secrets to git! The deployment script excludes .env files and checks for their presence on VPS before deploying.

**📖 Complete Guide**: See `deploy/SECRETS_MANAGEMENT.md` for:
- How to securely configure secrets
- Rotating credentials
- GitHub Actions integration
- Troubleshooting

## Initial Setup (One-Time)

### Step 1: Prepare VPS Access

```bash
# Add your SSH key to VPS (if not already done)
ssh-copy-id root@72.62.146.123

# Test connection
ssh root@72.62.146.123
```

### Step 2: Run Initial Server Setup

On your **local machine**, upload and execute the setup script:

```bash
# Upload setup script
scp deploy/setup-hostinger.sh root@72.62.146.123:/root/

# SSH into VPS
ssh root@72.62.146.123

# Make executable and run
chmod +x setup-hostinger.sh
./setup-hostinger.sh
```

This script will:
1. Update system packages
2. Install Python 3.12
3. Install Node.js 20
4. Install PM2 process manager
5. Install Nginx
6. Create application directories
7. Configure Nginx reverse proxy
8. Configure firewall (UFW)

**Time estimate**: 10-15 minutes

### Step 3: Configure Environment Variables

SSH into the VPS and create environment files:

```bash
ssh root@72.62.146.123

# Backend environment
nano /var/www/autonomous-backend/.env
```

Add your API keys:

```env
ANTHROPIC_API_KEY=sk-ant-xxxxx
PERPLEXITY_API_KEY=pplx-xxxxx
GITHUB_TOKEN=ghp_xxxxx
```

```bash
# Frontend environment
nano /var/www/autonomous-frontend/.env
```

Add backend URL:

```env
PYTHON_BACKEND_URL=http://127.0.0.1:8001
```

Save and exit (`Ctrl+X`, `Y`, `Enter`).

## Deployment Process

### Deploy from Local Machine

Make the deployment script executable and run it:

```bash
# Make executable (one-time)
chmod +x deploy/deploy-autonomous.sh

# Deploy
./deploy/deploy-autonomous.sh
```

The script will:
1. Build Next.js frontend locally
2. Create deployment packages
3. Upload frontend to VPS via rsync
4. Upload backend to VPS via rsync
5. Install Python dependencies on VPS
6. Restart both services with PM2

**Time estimate**: 3-5 minutes

### What Gets Deployed

**Frontend** (`/var/www/autonomous-frontend/`):
- Next.js standalone build
- Static files (`.next/static/`)
- Public assets
- PM2 configuration

**Backend** (`/var/www/autonomous-backend/`):
- Python FastAPI application
- All route handlers
- GitHub integration
- Claude SDK client
- PM2 configuration

## Post-Deployment

### Verify Services

```bash
ssh root@72.62.146.123 'pm2 status'
```

You should see:

```
┌─────┬─────────────────────────┬─────────┬─────────┬──────────┐
│ id  │ name                    │ status  │ restart │ uptime   │
├─────┼─────────────────────────┼─────────┼─────────┼──────────┤
│ 0   │ autonomous-frontend     │ online  │ 0       │ 2m       │
│ 1   │ autonomous-backend      │ online  │ 0       │ 2m       │
└─────┴─────────────────────────┴─────────┴─────────┴──────────┘
```

### Access the Application

**Frontend**: http://72.62.146.123:3090
**Backend**: http://72.62.146.123:8000

### View Logs

```bash
# Frontend logs
ssh root@72.62.146.123 'pm2 logs autonomous-frontend'

# Backend logs
ssh root@72.62.146.123 'pm2 logs autonomous-backend'

# All logs
ssh root@72.62.146.123 'pm2 logs'

# Log files
ssh root@72.62.146.123 'tail -f /var/log/pm2/autonomous-frontend-out.log'
ssh root@72.62.146.123 'tail -f /var/log/pm2/autonomous-backend-out.log'
```

## Common Operations

### Restart Services

```bash
# Restart both
ssh root@72.62.146.123 'pm2 restart all'

# Restart frontend only
ssh root@72.62.146.123 'pm2 restart autonomous-frontend'

# Restart backend only
ssh root@72.62.146.123 'pm2 restart autonomous-backend'
```

### Stop Services

```bash
ssh root@72.62.146.123 'pm2 stop all'
```

### Check Resource Usage

```bash
ssh root@72.62.146.123 'pm2 monit'
```

### Update Environment Variables

```bash
# Edit .env
ssh root@72.62.146.123 'nano /var/www/autonomous-backend/.env'

# Restart to apply changes
ssh root@72.62.146.123 'pm2 restart autonomous-backend'
```

## Troubleshooting

### Frontend Not Accessible

```bash
# Check if frontend is running
ssh root@72.62.146.123 'pm2 status autonomous-frontend'

# Check frontend logs
ssh root@72.62.146.123 'pm2 logs autonomous-frontend --lines 50'

# Check Nginx
ssh root@72.62.146.123 'nginx -t'
ssh root@72.62.146.123 'systemctl status nginx'

# Check if port 3000 is listening
ssh root@72.62.146.123 'netstat -tlnp | grep 3000'
```

### Backend Not Accessible

```bash
# Check if backend is running
ssh root@72.62.146.123 'pm2 status autonomous-backend'

# Check backend logs
ssh root@72.62.146.123 'pm2 logs autonomous-backend --lines 50'

# Check if port 8001 is listening
ssh root@72.62.146.123 'netstat -tlnp | grep 8001'

# Test backend directly
ssh root@72.62.146.123 'curl http://127.0.0.1:8001'
```

### Python Dependencies Issue

```bash
# SSH into VPS
ssh root@72.62.146.123

# Reinstall dependencies
cd /var/www/autonomous-backend
source venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt

# Restart backend
pm2 restart autonomous-backend
```

### Firewall Blocking Ports

```bash
# Check firewall status
ssh root@72.62.146.123 'ufw status'

# Ensure ports are open
ssh root@72.62.146.123 'ufw allow 3090/tcp'
ssh root@72.62.146.123 'ufw allow 8000/tcp'
```

### Out of Disk Space

```bash
# Check disk usage
ssh root@72.62.146.123 'df -h'

# Clean up old PM2 logs
ssh root@72.62.146.123 'pm2 flush'

# Clean up old generations
ssh root@72.62.146.123 'du -sh /opt/generations/*'
ssh root@72.62.146.123 'rm -rf /opt/generations/old-project-name'
```

## Monitoring

### Set Up Log Rotation

```bash
ssh root@72.62.146.123

# Install logrotate config for PM2
pm2 install pm2-logrotate

# Configure log rotation
pm2 set pm2-logrotate:max_size 10M
pm2 set pm2-logrotate:retain 7
```

### Health Check Endpoints

**Frontend**: http://72.62.146.123:3090/
**Backend**: http://72.62.146.123:8000/docs (FastAPI docs)

## Optional: Domain Setup

If you want to use a domain instead of IP:

### Step 1: Configure DNS

Point your domain to `72.62.146.123`:

```
A record:  yourdomain.com → 72.62.146.123
A record:  www.yourdomain.com → 72.62.146.123
A record:  api.yourdomain.com → 72.62.146.123
```

### Step 2: Update Nginx Configuration

```bash
ssh root@72.62.146.123

nano /etc/nginx/sites-available/autonomous-coding
```

Change `server_name` from `72.62.146.123` to your domain:

```nginx
server_name yourdomain.com www.yourdomain.com;
```

```bash
nginx -t
systemctl reload nginx
```

### Step 3: Install SSL Certificate

```bash
ssh root@72.62.146.123

apt install certbot python3-certbot-nginx -y
certbot --nginx -d yourdomain.com -d www.yourdomain.com
```

## Backup Strategy

### Backup Generated Projects

```bash
# Create backup
ssh root@72.62.146.123 'tar -czf /root/generations-backup-$(date +%Y%m%d).tar.gz /opt/generations'

# Download backup
scp root@72.62.146.123:/root/generations-backup-*.tar.gz ./backups/
```

### Backup Environment Files

```bash
# Backup .env files
ssh root@72.62.146.123 'tar -czf /root/env-backup-$(date +%Y%m%d).tar.gz /var/www/autonomous-backend/.env /var/www/autonomous-frontend/.env'

scp root@72.62.146.123:/root/env-backup-*.tar.gz ./backups/
```

## Performance Optimization

### Increase PM2 Instances (if needed)

For the frontend, you can run multiple instances:

```bash
ssh root@72.62.146.123

nano /var/www/autonomous-frontend/ecosystem-frontend.config.js
```

Change:
```javascript
instances: 1,
exec_mode: 'fork',
```

To:
```javascript
instances: 'max', // Or specific number like 2
exec_mode: 'cluster',
```

```bash
pm2 restart autonomous-frontend
```

### Enable Nginx Caching

Edit `/etc/nginx/sites-available/autonomous-coding` and add caching directives for static assets.

## Security Hardening

### Disable Root SSH Login (Recommended)

After setting up a non-root user:

```bash
nano /etc/ssh/sshd_config
# Set: PermitRootLogin no
systemctl restart sshd
```

### Enable Automatic Security Updates

```bash
ssh root@72.62.146.123
apt install unattended-upgrades -y
dpkg-reconfigure --priority=low unattended-upgrades
```

### Install Fail2Ban

```bash
ssh root@72.62.146.123
apt install fail2ban -y
systemctl enable fail2ban
systemctl start fail2ban
```

## Quick Reference

### Deployment Commands

```bash
# First time setup
scp deploy/setup-hostinger.sh root@72.62.146.123:/root/
ssh root@72.62.146.123 './setup-hostinger.sh'

# Deploy updates
./deploy/deploy-autonomous.sh

# Check status
ssh root@72.62.146.123 'pm2 status'

# View logs
ssh root@72.62.146.123 'pm2 logs'

# Restart all
ssh root@72.62.146.123 'pm2 restart all'
```

### Important Paths

| Component | Path |
|-----------|------|
| Frontend | `/var/www/autonomous-frontend/` |
| Backend | `/var/www/autonomous-backend/` |
| Generated Projects | `/opt/generations/` |
| PM2 Logs | `/var/log/pm2/` |
| Nginx Config | `/etc/nginx/sites-available/autonomous-coding` |

### Important URLs

| Service | URL |
|---------|-----|
| Frontend | http://72.62.146.123:3090 |
| Backend | http://72.62.146.123:8000 |
| API Docs | http://72.62.146.123:8000/docs |

---

**Last updated**: 2025-12-25
**VPS IP**: 72.62.146.123
**System**: Autonomous Coding System
