# Secrets Management Guide

Complete guide for securely managing API keys, tokens, and other sensitive credentials for the Autonomous Coding System.

## Overview

The system requires several secrets:
- **Claude API Key** or **OAuth Token** - For AI agent operations
- **GitHub Token** - For repository creation and management
- **Perplexity API Key** (optional) - For web research capabilities

**CRITICAL**: Never commit secrets to git or expose them in logs!

---

## Table of Contents

1. [Required Secrets](#required-secrets)
2. [Local Development](#local-development)
3. [VPS Deployment](#vps-deployment)
4. [GitHub Actions (CI/CD)](#github-actions-cicd)
5. [Security Best Practices](#security-best-practices)
6. [Rotating Secrets](#rotating-secrets)
7. [Troubleshooting](#troubleshooting)

---

## Required Secrets

### 1. Claude Authentication (Required - Choose ONE)

You need **either** OAuth Token **OR** API Key (not both).

**Option A: Claude Code OAuth Token** (Uses Claude Pro)

```bash
CLAUDE_CODE_OAUTH_TOKEN=xxxxx...
```

- Get from: Run `claude setup-token` in terminal, copy the token
- Billing: Uses your Claude Pro subscription
- Best for: Development, personal projects, if you have Claude Pro
- Advantage: No additional billing setup needed

**Option B: Anthropic API Key** (Pay-per-use)

```bash
ANTHROPIC_API_KEY=sk-ant-xxxxx...
```

- Get from: https://console.anthropic.com/settings/keys
- Billing: Separate pay-per-use billing
- Best for: Production deployments, team usage, precise cost tracking
- Advantage: Independent from Claude Pro, better for scaling

### 2. GitHub Token (Required for VPS)

```bash
GITHUB_TOKEN=ghp_xxxxx...
```

- Get from: https://github.com/settings/tokens
- Permissions needed:
  - ✅ `repo` (full control)
  - ✅ `workflow` (if using GitHub Actions)
- Used for: Creating repos, branches, pull requests

### 3. Perplexity API Key (Optional)

```bash
PERPLEXITY_API_KEY=pplx-xxxxx...
```

- Get from: https://www.perplexity.ai/settings/api
- Used for: Web research during brainstorming
- System works without this (gracefully degrades)

---

## Local Development

### Step 1: Create .env File

```bash
# Navigate to backend
cd python-backend

# Copy template
cp .env.example .env

# Edit with your secrets
nano .env
```

### Step 2: Add Your Secrets

```bash
# .env file (NEVER commit this!)
# Choose ONE Claude auth method:
CLAUDE_CODE_OAUTH_TOKEN=xxxxx
# OR
# ANTHROPIC_API_KEY=sk-ant-xxxxx

GITHUB_TOKEN=ghp_xxxxx
PERPLEXITY_API_KEY=pplx-xxxxx
```

### Step 3: Verify .gitignore

```bash
# Ensure .env is excluded
cat .gitignore | grep ".env"

# Should show:
# .env
# .env.local
# .env.*.local
```

### Step 4: Test

```bash
# Start backend
uvicorn server:app --reload

# Check logs - should NOT show actual keys
# ✅ Good: "Using Anthropic API key: sk-ant-***"
# ❌ Bad: "Using Anthropic API key: sk-ant-api03-full-key-here"
```

---

## VPS Deployment

### Method 1: Manual .env Creation (Recommended)

**After initial server setup**, SSH into VPS and create .env files manually:

```bash
# SSH into VPS
ssh root@72.62.146.123

# Create backend .env
cat > /var/www/autonomous-backend/.env << 'EOF'
# Claude Auth (choose ONE)
CLAUDE_CODE_OAUTH_TOKEN=xxxxx
# ANTHROPIC_API_KEY=sk-ant-xxxxx

GITHUB_TOKEN=ghp_xxxxx
PERPLEXITY_API_KEY=pplx-xxxxx
EOF

# Secure permissions
chmod 600 /var/www/autonomous-backend/.env

# Create frontend .env
cat > /var/www/autonomous-frontend/.env << 'EOF'
PYTHON_BACKEND_URL=http://127.0.0.1:8001
EOF

chmod 600 /var/www/autonomous-frontend/.env

# Verify
cat /var/www/autonomous-backend/.env
# Should show your actual keys

# Exit
exit
```

Now deploy normally:

```bash
./deploy/deploy-autonomous.sh
```

The deployment script preserves existing .env files (rsync with `--exclude '.env'`).

### Method 2: Secure Upload from Local

If you want to keep .env locally and upload securely:

```bash
# Create local .env.production
cat > python-backend/.env.production << 'EOF'
# Claude Auth (choose ONE)
CLAUDE_CODE_OAUTH_TOKEN=xxxxx
# ANTHROPIC_API_KEY=sk-ant-xxxxx

GITHUB_TOKEN=ghp_xxxxx
PERPLEXITY_API_KEY=pplx-xxxxx
EOF

# Upload to VPS
scp python-backend/.env.production root@72.62.146.123:/var/www/autonomous-backend/.env

# Secure permissions on VPS
ssh root@72.62.146.123 'chmod 600 /var/www/autonomous-backend/.env'

# DELETE local production env
rm python-backend/.env.production

# Deploy
./deploy/deploy-autonomous.sh
```

### Method 3: Using SSH Config + Environment Variables

For automated deployments:

```bash
# On VPS, create a secure env loader
ssh root@72.62.146.123

cat > /root/.autonomous-env << 'EOF'
export ANTHROPIC_API_KEY="sk-ant-xxxxx"
export GITHUB_TOKEN="ghp_xxxxx"
export PERPLEXITY_API_KEY="pplx-xxxxx"
EOF

chmod 600 /root/.autonomous-env

# Update PM2 ecosystem to source this
nano /var/www/autonomous-backend/ecosystem-backend.config.js
```

---

## GitHub Actions (CI/CD)

If you use GitHub Actions for deployment:

### Step 1: Add Repository Secrets

Go to: `https://github.com/YOUR_USERNAME/YOUR_REPO/settings/secrets/actions`

Add secrets:
- `CLAUDE_CODE_OAUTH_TOKEN` or `ANTHROPIC_API_KEY` (choose one)
- `GITHUB_TOKEN_AUTONOMOUS` (different from GITHUB_TOKEN used by Actions)
- `PERPLEXITY_API_KEY`
- `VPS_SSH_KEY` (your VPS SSH private key)

### Step 2: Create GitHub Actions Workflow

```yaml
# .github/workflows/deploy.yml
name: Deploy to VPS

on:
  push:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3

      - name: Setup SSH
        run: |
          mkdir -p ~/.ssh
          echo "${{ secrets.VPS_SSH_KEY }}" > ~/.ssh/id_rsa
          chmod 600 ~/.ssh/id_rsa
          ssh-keyscan 72.62.146.123 >> ~/.ssh/known_hosts

      - name: Create .env on VPS
        run: |
          ssh root@72.62.146.123 << EOF
            cat > /var/www/autonomous-backend/.env << 'ENVEOF'
          CLAUDE_CODE_OAUTH_TOKEN=${{ secrets.CLAUDE_CODE_OAUTH_TOKEN }}
          GITHUB_TOKEN=${{ secrets.GITHUB_TOKEN_AUTONOMOUS }}
          PERPLEXITY_API_KEY=${{ secrets.PERPLEXITY_API_KEY }}
          ENVEOF
            chmod 600 /var/www/autonomous-backend/.env
          EOF

      - name: Deploy
        run: ./deploy/deploy-autonomous.sh
```

---

## Security Best Practices

### 1. File Permissions

```bash
# Backend .env should be readable only by owner
chmod 600 /var/www/autonomous-backend/.env

# Verify
ls -la /var/www/autonomous-backend/.env
# Should show: -rw------- (600)
```

### 2. Never Log Secrets

The backend is configured to redact secrets in logs:

```python
# In server.py
if "ANTHROPIC_API_KEY" in os.environ:
    masked = os.environ["ANTHROPIC_API_KEY"][:10] + "***"
    print(f"Using Anthropic API key: {masked}")
```

### 3. Use .env.example as Template

**DO commit**: `.env.example` (template with no real values)
**DON'T commit**: `.env` (actual secrets)

```bash
# .env.example (safe to commit)
ANTHROPIC_API_KEY=sk-ant-xxxxx
GITHUB_TOKEN=ghp_xxxxx

# .env (NEVER commit)
ANTHROPIC_API_KEY=sk-ant-api03-real-key-here
GITHUB_TOKEN=ghp_real-token-here
```

### 4. Separate Dev and Production Keys

```bash
# Development (.env)
ANTHROPIC_API_KEY=sk-ant-dev-key

# Production (VPS)
ANTHROPIC_API_KEY=sk-ant-prod-key
```

This way, if dev key leaks, production is safe.

### 5. Rate Limiting and Monitoring

Monitor API usage:
- **Anthropic Console**: https://console.anthropic.com/settings/limits
- **GitHub Settings**: https://github.com/settings/tokens
- **Perplexity**: https://www.perplexity.ai/settings/api

Set up alerts for unusual activity.

---

## Rotating Secrets

### When to Rotate

- **Immediately** if:
  - Secret was accidentally committed to git
  - Secret appeared in logs
  - Team member with access left
  - Security breach suspected

- **Regularly**:
  - Every 90 days (recommended)
  - Before major deployments
  - After security audits

### How to Rotate

#### 1. Anthropic API Key

```bash
# Generate new key at console.anthropic.com
# Update local
nano python-backend/.env
# Change: ANTHROPIC_API_KEY=sk-ant-NEW-KEY

# Update VPS
ssh root@72.62.146.123
nano /var/www/autonomous-backend/.env
# Change: ANTHROPIC_API_KEY=sk-ant-NEW-KEY

# Restart
pm2 restart autonomous-backend

# Verify new key works
curl http://72.62.146.123:8000/docs

# Delete old key from Anthropic console
```

#### 2. GitHub Token

```bash
# Create new token at github.com/settings/tokens
# Update everywhere (local + VPS)
# Delete old token from GitHub
```

#### 3. Git History Cleanup (if secret was committed)

```bash
# If you accidentally committed secrets
# Use git-filter-repo or BFG Repo-Cleaner

# Install BFG
brew install bfg  # macOS
# or download from: https://rtyley.github.io/bfg-repo-cleaner/

# Remove secret from all commits
bfg --replace-text passwords.txt

# Force push (⚠️ careful!)
git reflog expire --expire=now --all
git gc --prune=now --aggressive
git push --force
```

**Better**: Assume it's compromised, rotate immediately, notify GitHub/Anthropic.

---

## Troubleshooting

### Error: "ANTHROPIC_API_KEY not set"

**Check:**

```bash
# On VPS
ssh root@72.62.146.123
cat /var/www/autonomous-backend/.env | grep ANTHROPIC
# Should show: ANTHROPIC_API_KEY=sk-ant-xxxxx

# If empty or missing
nano /var/www/autonomous-backend/.env
# Add the key

# Restart
pm2 restart autonomous-backend
```

### Error: "Invalid API key"

**Solutions:**

1. Verify key format:
   ```bash
   # Should start with: sk-ant-
   echo $ANTHROPIC_API_KEY
   ```

2. Check console.anthropic.com for:
   - Key still active (not deleted)
   - Usage limits not exceeded
   - Billing is current

3. Regenerate key if needed

### Error: "GitHub token permissions insufficient"

**Fix permissions:**

1. Go to: https://github.com/settings/tokens
2. Click your token
3. Enable:
   - ✅ `repo` (all checkboxes)
   - ✅ `workflow`
4. Save
5. Update .env with same token (permissions are updated server-side)
6. Restart service

### PM2 not loading .env

PM2 doesn't auto-load .env. We use explicit environment in ecosystem config:

```javascript
// ecosystem-backend.config.js
module.exports = {
  apps: [{
    name: 'autonomous-backend',
    script: 'venv/bin/uvicorn',
    args: 'server:app --host 0.0.0.0 --port 8001',
    cwd: '/var/www/autonomous-backend',
    // PM2 doesn't load .env by default
    // Python's dotenv library loads it from server.py
  }]
};
```

The Python app loads .env using `python-dotenv`:

```python
# server.py
from dotenv import load_dotenv
load_dotenv()  # Loads .env file
```

---

## Checklist

### Before Deployment

- [ ] `.env.example` exists with all required variables
- [ ] `.env` is in `.gitignore`
- [ ] No secrets in git history (`git log -p | grep "sk-ant"`)
- [ ] Secrets work locally (`uvicorn server:app --reload`)

### After VPS Setup

- [ ] `.env` created on VPS with production keys
- [ ] File permissions set to 600
- [ ] Services restarted (`pm2 restart all`)
- [ ] Keys verified working (check logs)
- [ ] Development keys != production keys

### Regular Maintenance

- [ ] Monitor API usage monthly
- [ ] Rotate keys quarterly
- [ ] Review access logs
- [ ] Update documentation

---

## Quick Reference

```bash
# Create .env on VPS
ssh root@72.62.146.123
cat > /var/www/autonomous-backend/.env << 'EOF'
# Claude Auth (choose ONE)
CLAUDE_CODE_OAUTH_TOKEN=xxxxx
# ANTHROPIC_API_KEY=sk-ant-xxxxx

GITHUB_TOKEN=ghp_xxxxx
PERPLEXITY_API_KEY=pplx-xxxxx
EOF
chmod 600 /var/www/autonomous-backend/.env
pm2 restart autonomous-backend

# Verify secrets loaded
ssh root@72.62.146.123 'pm2 logs autonomous-backend --lines 20'
# Should show authentication successful message

# Rotate key
# 1. Generate new key
# 2. Update .env
# 3. Restart: pm2 restart autonomous-backend
# 4. Delete old key
```

---

**Remember**: Security is only as strong as your weakest secret. Treat API keys like passwords!
