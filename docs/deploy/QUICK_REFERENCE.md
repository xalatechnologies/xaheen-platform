# Hostinger VPS - Quick Reference

VPS IP: `72.62.146.123`

## First Time Setup

```bash
# 1. Upload setup script
scp deploy/setup-hostinger.sh root@72.62.146.123:/root/

# 2. Run setup (installs Python, Node, PM2, Nginx)
ssh root@72.62.146.123 './setup-hostinger.sh'

# 3. Configure secrets (REQUIRED - still on VPS)
cat > /var/www/autonomous-backend/.env << 'EOF'
# Claude Auth (choose ONE)
CLAUDE_CODE_OAUTH_TOKEN=xxxxx
# ANTHROPIC_API_KEY=sk-ant-xxxxx

GITHUB_TOKEN=ghp_xxxxx
PERPLEXITY_API_KEY=pplx_xxxxx
EOF

chmod 600 /var/www/autonomous-backend/.env

cat > /var/www/autonomous-frontend/.env << 'EOF'
PYTHON_BACKEND_URL=http://127.0.0.1:8001
EOF

chmod 600 /var/www/autonomous-frontend/.env

# Verify secrets
cat /var/www/autonomous-backend/.env

# Exit VPS
exit

# 4. Deploy (from local machine)
./deploy/deploy-autonomous.sh
```

**Get Credentials:**
- **Claude OAuth** (recommended): Run `claude setup-token` locally, copy the token
- **Anthropic API** (alternative): https://console.anthropic.com/settings/keys
- **GitHub Token**: https://github.com/settings/tokens (needs `repo` permission)
- **Perplexity** (optional): https://www.perplexity.ai/settings/api

## Regular Deployment

```bash
# Deploy both services
./deploy/deploy-autonomous.sh
```

## Service Management

```bash
# Check status
ssh root@72.62.146.123 'pm2 status'

# Restart all
ssh root@72.62.146.123 'pm2 restart all'

# Restart frontend
ssh root@72.62.146.123 'pm2 restart autonomous-frontend'

# Restart backend
ssh root@72.62.146.123 'pm2 restart autonomous-backend'

# Stop all
ssh root@72.62.146.123 'pm2 stop all'

# Start all
ssh root@72.62.146.123 'pm2 start all'
```

## Logs

```bash
# All logs (real-time)
ssh root@72.62.146.123 'pm2 logs'

# Frontend logs
ssh root@72.62.146.123 'pm2 logs autonomous-frontend'

# Backend logs
ssh root@72.62.146.123 'pm2 logs autonomous-backend'

# Last 50 lines
ssh root@72.62.146.123 'pm2 logs autonomous-backend --lines 50'

# Log files
ssh root@72.62.146.123 'tail -f /var/log/pm2/autonomous-backend-out.log'
ssh root@72.62.146.123 'tail -f /var/log/pm2/autonomous-frontend-out.log'
```

## Monitoring

```bash
# Resource usage
ssh root@72.62.146.123 'pm2 monit'

# Disk usage
ssh root@72.62.146.123 'df -h'

# Memory usage
ssh root@72.62.146.123 'free -h'
```

## Access URLs

- **Frontend**: http://72.62.146.123:3090
- **Backend**: http://72.62.146.123:8000
- **API Docs**: http://72.62.146.123:8000/docs

## Important Paths

| Component | Path |
|-----------|------|
| Frontend | `/var/www/autonomous-frontend/` |
| Backend | `/var/www/autonomous-backend/` |
| Projects | `/opt/generations/` |
| PM2 Logs | `/var/log/pm2/` |
| Nginx Config | `/etc/nginx/sites-available/autonomous-coding` |

## Environment Files

```bash
# Backend .env
ssh root@72.62.146.123 'nano /var/www/autonomous-backend/.env'

# Frontend .env
ssh root@72.62.146.123 'nano /var/www/autonomous-frontend/.env'

# After editing, restart services
ssh root@72.62.146.123 'pm2 restart all'
```

## Nginx

```bash
# Test configuration
ssh root@72.62.146.123 'nginx -t'

# Reload configuration
ssh root@72.62.146.123 'systemctl reload nginx'

# View error log
ssh root@72.62.146.123 'tail -f /var/log/nginx/error.log'
```

## Troubleshooting

```bash
# Check if services are listening
ssh root@72.62.146.123 'netstat -tlnp | grep 3000'  # Frontend
ssh root@72.62.146.123 'netstat -tlnp | grep 8001'  # Backend

# Check firewall
ssh root@72.62.146.123 'ufw status'

# Reinstall backend dependencies
ssh root@72.62.146.123 'cd /var/www/autonomous-backend && source venv/bin/activate && pip install -r requirements.txt'

# Full restart
ssh root@72.62.146.123 'pm2 restart all && systemctl reload nginx'
```

## Backup Projects

```bash
# Create backup
ssh root@72.62.146.123 'tar -czf /root/backup-$(date +%Y%m%d).tar.gz /opt/generations'

# Download backup
scp root@72.62.146.123:/root/backup-*.tar.gz ./backups/
```

## Update Code

```bash
# Just run the deploy script
./deploy/deploy-autonomous.sh

# It will:
# 1. Build frontend locally
# 2. Upload both services
# 3. Install dependencies
# 4. Restart services
```

## SSH Shortcut

Add to `~/.ssh/config`:

```
Host hostinger
    HostName 72.62.146.123
    User root
    IdentityFile ~/.ssh/id_rsa
```

Then use:

```bash
ssh hostinger
scp file.txt hostinger:/path/
```

---

For detailed documentation, see `DEPLOYMENT.md`
