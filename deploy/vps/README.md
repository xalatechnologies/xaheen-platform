# Auto-Claude VPS Deployment

Run Auto-Claude 24/7 on a VPS for autonomous coding.

## Quick Start (Ubuntu)

```bash
# Download and run installer
curl -fsSL https://raw.githubusercontent.com/xalatechnologies/Auto-Claude/main/deploy/vps/install.sh | sudo bash

# Configure
cp ~/.auto-claude/.env.example ~/.auto-claude/.env
nano ~/.auto-claude/.env  # Add your API keys

# Start
sudo systemctl start auto-claude
```

## Docker Deployment

```bash
# Clone repository
git clone https://github.com/xalatechnologies/Auto-Claude.git
cd Auto-Claude/deploy/vps

# Configure
cp .env.example .env
nano .env  # Add your API keys

# Start
docker-compose up -d

# View logs
docker-compose logs -f auto-claude
```

## Requirements

### Minimum VPS Specs
- **CPU**: 2 cores
- **RAM**: 4GB (8GB recommended)
- **Storage**: 20GB SSD
- **OS**: Ubuntu 22.04 LTS

### API Keys
- **Anthropic API Key** (required) - For Claude
- **OpenRouter API Key** (optional) - Cloud fallback
- **Slack Bot Token** (optional) - Notifications

## Slack Integration

### Create Slack App

1. Go to [api.slack.com/apps](https://api.slack.com/apps)
2. Click "Create New App" → "From scratch"
3. Name it "Auto-Claude" and select your workspace

### Configure Bot

**OAuth & Permissions** - Add scopes:
- `chat:write` - Send messages
- `commands` - Slash commands
- `app_mentions:read` - Respond to mentions

**Slash Commands** - Add:
- `/auto-claude status` - Get current status
- `/auto-claude start <task>` - Start a task
- `/auto-claude stop` - Stop current task
- `/auto-claude approve` - Approve pending review
- `/auto-claude reject <reason>` - Reject with feedback

### Get Tokens

1. **Bot Token**: OAuth & Permissions → Bot User OAuth Token (`xoxb-...`)
2. **Signing Secret**: Basic Information → Signing Secret
3. **App Token**: Basic Information → App-Level Tokens → Create with `connections:write`

## Monitoring

```bash
# Service status
sudo systemctl status auto-claude

# Live logs
sudo journalctl -u auto-claude -f

# Docker logs
docker-compose logs -f auto-claude
```

## Health Check

```bash
curl http://localhost:3000/health
```

Response:
```json
{
  "status": "ok",
  "providers": {
    "claude": true,
    "openrouter": true,
    "ollama": true
  },
  "activeTask": null,
  "slack": "connected"
}
```

## Updating

```bash
# Systemd
cd ~/auto-claude
git pull
pnpm install
pnpm build
sudo systemctl restart auto-claude

# Docker
docker-compose pull
docker-compose up -d --build
```

## Troubleshooting

### Electron won't start
```bash
# Check Xvfb is running
pgrep Xvfb || Xvfb :99 -screen 0 1920x1080x24 &
export DISPLAY=:99
```

### Claude CLI not found
```bash
npm install -g @anthropic-ai/claude-code
claude --version
```

### Permission denied
```bash
sudo chown -R $USER:$USER ~/auto-claude
```

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                        VPS                               │
│  ┌─────────────────────────────────────────────────────┐│
│  │                    Xvfb :99                          ││
│  │  ┌─────────────────────────────────────────────────┐││
│  │  │              Auto-Claude (Electron)             │││
│  │  │  ┌──────────┐  ┌──────────┐  ┌──────────┐      │││
│  │  │  │ Task Mgr │  │  Agent   │  │  Slack   │      │││
│  │  │  └──────────┘  └──────────┘  └──────────┘      │││
│  │  └─────────────────────────────────────────────────┘││
│  └─────────────────────────────────────────────────────┘│
│  ┌──────────┐  ┌──────────┐  ┌──────────┐              │
│  │  Redis   │  │  Ollama  │  │ Claude   │              │
│  │  (queue) │  │  (local) │  │  (cloud) │              │
│  └──────────┘  └──────────┘  └──────────┘              │
└─────────────────────────────────────────────────────────┘
```
