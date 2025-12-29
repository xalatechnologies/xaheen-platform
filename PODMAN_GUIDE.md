# XAHEEN - Podman Deployment Guide

## What is Podman?

**Podman** is a daemonless container engine - an open-source alternative to Docker that doesn't require a background daemon. It's fully compatible with Docker images and commands.

**Why Podman?**
- ✅ No daemon required (runs as regular user)
- ✅ Rootless containers by default (better security)
- ✅ Docker-compatible (same CLI interface)
- ✅ Works with Docker Compose files
- ✅ Built-in security features

---

## Quick Start (3 Commands)

```bash
# 1. Install Podman (if not already installed)
# macOS:
brew install podman podman-compose

# Linux (Fedora/RHEL):
sudo dnf install podman podman-compose

# Linux (Ubuntu/Debian):
sudo apt install podman
pip3 install podman-compose

# 2. Start everything
./start-podman.sh

# 3. Open browser
# http://localhost:3000
```

---

## Installation

### macOS

```bash
# Install Podman
brew install podman

# Initialize Podman machine (required on macOS)
podman machine init
podman machine start

# Install podman-compose
pip3 install podman-compose
```

### Linux (Fedora/RHEL/CentOS)

```bash
# Install Podman
sudo dnf install podman

# Install podman-compose
pip3 install podman-compose

# Enable lingering (for rootless containers)
loginctl enable-linger $USER
```

### Linux (Ubuntu/Debian)

```bash
# Install Podman
sudo apt update
sudo apt install podman

# Install podman-compose
pip3 install podman-compose

# Enable lingering
loginctl enable-linger $USER
```

### Verify Installation

```bash
# Check Podman version
podman --version
# Should show: podman version 4.x.x or higher

# Check podman-compose
podman-compose --version
# Should show: podman-compose version 1.x.x or higher

# Test Podman
podman run --rm hello-world
# Should download and run test container
```

---

## Configuration

### 1. Environment Variables

The `.env.podman` file contains all configuration:

```bash
# Security - CHANGE ADMIN_PASSWORD FOR PRODUCTION!
API_SECRET_KEY=NmLpFNn7iLTJ9-d-dDPTYf31eNntab_Xj_Du-xKu420
ADMIN_PASSWORD=admin

# API Configuration
API_HOST=0.0.0.0
API_PORT=8000

# Frontend Configuration
VITE_API_URL=http://localhost:8000
VITE_WS_URL=ws://localhost:8000

# CORS Origins
CORS_ORIGINS=http://localhost:3000,http://localhost:5173,http://localhost
```

**Before first run:**
```bash
# Copy example file
cp .env.podman .env.podman.local

# Edit with your values
nano .env.podman.local

# Use custom env file
podman-compose --env-file .env.podman.local up
```

### 2. Volume Mounts

The compose file mounts these directories:

```yaml
volumes:
  # Spec storage (shared between containers and host)
  - ./.xaheen:/app/.xaheen

  # Backend code (so API can spawn subprocess calls)
  - ./apps/backend:/app/backend
```

**Important:** The API container needs access to `apps/backend/` to run:
```bash
python run.py --spec 001
```

---

## Running with Podman

### Automated Startup (Recommended)

```bash
# Start everything
./start-podman.sh

# What it does:
# 1. Checks Podman installation
# 2. Initializes Podman machine (macOS only)
# 3. Loads environment variables
# 4. Builds images
# 5. Starts containers
# 6. Waits for health checks
# 7. Shows access URLs
```

**Output:**
```
🚀 Starting XAHEEN with Podman...
✓ Podman machine already running
✓ Building images...
✓ Starting services...
✓ API server ready
✓ Dashboard ready

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
✓ XAHEEN is running in Podman!
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📊 API Server:       http://localhost:8000
📚 API Docs:         http://localhost:8000/docs
🌐 Web Dashboard:    http://localhost:3000

🔑 Default credentials:
   Username: admin
   Password: admin
```

### Manual Commands

```bash
# Build images
podman-compose -f podman-compose.yml build

# Start containers (detached)
podman-compose -f podman-compose.yml up -d

# Start containers (foreground with logs)
podman-compose -f podman-compose.yml up

# Stop containers
podman-compose -f podman-compose.yml down

# Restart containers
podman-compose -f podman-compose.yml restart

# View logs
podman-compose -f podman-compose.yml logs -f

# View specific service logs
podman-compose -f podman-compose.yml logs -f api
podman-compose -f podman-compose.yml logs -f dashboard
```

### Stop Everything

```bash
# Automated stop
./stop-podman.sh

# Or manually
podman-compose -f podman-compose.yml down

# Stop and remove volumes
podman-compose -f podman-compose.yml down -v

# Stop and remove images
podman-compose -f podman-compose.yml down --rmi all
```

---

## Container Management

### View Running Containers

```bash
# List all containers
podman ps

# List all containers (including stopped)
podman ps -a

# View container details
podman inspect xala-pm-api
podman inspect xala-pm-dashboard
```

### Execute Commands in Container

```bash
# API container bash
podman exec -it xala-pm-api bash

# Dashboard container shell
podman exec -it xala-pm-dashboard sh

# Run Python in API container
podman exec xala-pm-api python -c "import sys; print(sys.version)"

# Check API health
podman exec xala-pm-api curl http://localhost:8000/health
```

### View Container Logs

```bash
# Follow all logs
podman-compose -f podman-compose.yml logs -f

# API logs only
podman logs -f xala-pm-api

# Dashboard logs only
podman logs -f xala-pm-dashboard

# Last 100 lines
podman logs --tail 100 xala-pm-api

# Logs since 1 hour ago
podman logs --since 1h xala-pm-api
```

---

## Networking

### Port Mapping

Default ports (configured in `podman-compose.yml`):

| Service | Container Port | Host Port |
|---------|---------------|-----------|
| API | 8000 | 8000 |
| Dashboard | 80 | 3000 |

**Change host ports:**
```yaml
services:
  api:
    ports:
      - "9000:8000"  # Access API on port 9000
  dashboard:
    ports:
      - "8080:80"    # Access dashboard on port 8080
```

### Network Inspection

```bash
# List networks
podman network ls

# Inspect Xala network
podman network inspect xala-network

# Test connectivity between containers
podman exec xala-pm-dashboard curl http://api:8000/health
```

---

## Data Persistence

### Volume Management

```bash
# List volumes
podman volume ls

# Inspect volume
podman volume inspect podman_specs-data

# Remove unused volumes
podman volume prune

# Backup specs data
tar -czf specs-backup.tar.gz .xaheen/
```

### Backup and Restore

**Backup:**
```bash
# Stop containers first
podman-compose -f podman-compose.yml down

# Backup specs
tar -czf backup-$(date +%Y%m%d).tar.gz .xaheen/

# Restart
podman-compose -f podman-compose.yml up -d
```

**Restore:**
```bash
# Stop containers
podman-compose -f podman-compose.yml down

# Restore from backup
tar -xzf backup-20250101.tar.gz

# Restart
podman-compose -f podman-compose.yml up -d
```

---

## Troubleshooting

### Podman Machine Issues (macOS)

**Error:** "Cannot connect to Podman"
```bash
# Check machine status
podman machine list

# Start machine
podman machine start

# Reset machine (if corrupted)
podman machine stop
podman machine rm
podman machine init
podman machine start
```

### Container Build Failures

**Error:** "Failed to build image"
```bash
# Clean build cache
podman system prune -a

# Rebuild without cache
podman-compose -f podman-compose.yml build --no-cache

# Check Dockerfile syntax
podman build -f web-api/Dockerfile web-api/
```

### Container Won't Start

**Error:** "Container exited with code 1"
```bash
# View container logs
podman logs xala-pm-api

# Check health status
podman inspect xala-pm-api | grep -A 10 Health

# Run container in foreground (see errors)
podman-compose -f podman-compose.yml up api
```

### Port Already in Use

**Error:** "address already in use"
```bash
# Find process using port
lsof -ti:8000
lsof -ti:3000

# Kill process
lsof -ti:8000 | xargs kill -9

# Or change port in podman-compose.yml
```

### Permission Errors

**Error:** "Permission denied"
```bash
# Check file permissions
ls -la .xaheen/

# Fix permissions
chmod -R 755 .xaheen/

# Run rootless (Podman default)
podman info | grep rootless
# Should show: rootless: true
```

### SELinux Issues (Linux)

**Error:** "Permission denied" on volume mounts
```bash
# Add :Z to volume mounts for SELinux
volumes:
  - ./.xaheen:/app/.xaheen:Z

# Or disable SELinux temporarily (not recommended)
sudo setenforce 0
```

---

## Performance Tuning

### Resource Limits

Add to `podman-compose.yml`:

```yaml
services:
  api:
    deploy:
      resources:
        limits:
          cpus: '2.0'
          memory: 2G
        reservations:
          cpus: '1.0'
          memory: 512M
```

### Build Optimization

```yaml
# Use build args for faster rebuilds
build:
  context: ./web-api
  args:
    - PYTHON_VERSION=3.12
    - BUILDKIT_INLINE_CACHE=1
```

### macOS Performance

```bash
# Increase Podman machine resources
podman machine stop
podman machine set --cpus 4 --memory 4096
podman machine start
```

---

## Production Deployment

### Security Checklist

- [ ] Change `ADMIN_PASSWORD` to strong password
- [ ] Generate new `API_SECRET_KEY`
- [ ] Enable HTTPS (use reverse proxy)
- [ ] Restrict CORS to production domain
- [ ] Run containers as non-root user
- [ ] Enable firewall rules
- [ ] Set up log rotation
- [ ] Configure automatic backups

### HTTPS with Caddy

**Caddyfile:**
```
yourdomain.com {
    reverse_proxy localhost:3000
}

api.yourdomain.com {
    reverse_proxy localhost:8000
}
```

**Run Caddy:**
```bash
podman run -d \
  -p 80:80 \
  -p 443:443 \
  -v ./Caddyfile:/etc/caddy/Caddyfile \
  -v caddy_data:/data \
  --name caddy \
  caddy:latest
```

### Systemd Service (Auto-start on boot)

**Create service file:**
```bash
sudo nano /etc/systemd/system/xala-pm.service
```

**Content:**
```ini
[Unit]
Description=XAHEEN Web App
Requires=podman.service
After=podman.service

[Service]
Type=oneshot
RemainAfterExit=yes
WorkingDirectory=/path/to/Xaheen
ExecStart=/usr/bin/podman-compose -f podman-compose.yml up -d
ExecStop=/usr/bin/podman-compose -f podman-compose.yml down
User=youruser

[Install]
WantedBy=multi-user.target
```

**Enable service:**
```bash
sudo systemctl daemon-reload
sudo systemctl enable xala-pm
sudo systemctl start xala-pm
sudo systemctl status xala-pm
```

---

## Migration from Docker

### Using Podman with Docker Compose

Podman is compatible with Docker Compose v1 and v2:

```bash
# Option 1: Use podman-compose
podman-compose -f podman-compose.yml up

# Option 2: Alias docker to podman
alias docker=podman
docker-compose -f podman-compose.yml up
```

### Convert Docker Images

```bash
# Pull Docker image
podman pull docker.io/library/python:3.12

# List images
podman images

# Tag image
podman tag python:3.12 localhost/python:3.12
```

---

## Comparison: Podman vs Docker

| Feature | Podman | Docker |
|---------|--------|--------|
| **Daemon** | Daemonless | Requires daemon |
| **Root** | Rootless by default | Requires root |
| **Security** | Better isolation | Daemon is single point |
| **CLI** | Compatible with Docker | Docker CLI |
| **Compose** | podman-compose | docker-compose |
| **Systemd** | Native integration | Third-party |
| **Kubernetes** | Built-in support | Separate tool |

---

## Useful Commands Reference

```bash
# System
podman version                 # Show version
podman info                    # System information
podman system df               # Disk usage
podman system prune            # Clean up unused data

# Images
podman images                  # List images
podman pull IMAGE              # Download image
podman rmi IMAGE               # Remove image
podman build -t NAME .         # Build image

# Containers
podman ps                      # Running containers
podman ps -a                   # All containers
podman run IMAGE               # Create and start container
podman start CONTAINER         # Start stopped container
podman stop CONTAINER          # Stop running container
podman rm CONTAINER            # Remove container

# Logs and Debugging
podman logs CONTAINER          # View logs
podman exec CONTAINER CMD      # Run command in container
podman inspect CONTAINER       # Inspect container
podman stats                   # Resource usage

# Networks
podman network ls              # List networks
podman network create NAME     # Create network
podman network rm NAME         # Remove network

# Volumes
podman volume ls               # List volumes
podman volume create NAME      # Create volume
podman volume rm NAME          # Remove volume

# Compose
podman-compose up              # Start services
podman-compose down            # Stop services
podman-compose logs            # View logs
podman-compose ps              # List services
```

---

## FAQ

**Q: Do I need to install Docker to use Podman?**
A: No, Podman is completely independent and doesn't require Docker.

**Q: Can I use existing Docker images with Podman?**
A: Yes, Podman is fully compatible with Docker images from Docker Hub and other registries.

**Q: Is Podman slower than Docker?**
A: No, Podman has similar or better performance. The daemonless architecture can be faster for some operations.

**Q: Can I run Podman in production?**
A: Yes, Podman is production-ready and used by Red Hat, Fedora, and many enterprises.

**Q: How do I enable auto-start on boot?**
A: Use systemd services (see Production Deployment section above).

**Q: Can multiple users share the same Podman installation?**
A: Yes, Podman runs rootless by default, so each user has their own isolated containers.

---

## Support

**Official Podman Documentation:**
- Website: https://podman.io
- Docs: https://docs.podman.io
- GitHub: https://github.com/containers/podman

**XAHEEN Issues:**
- Check logs: `podman-compose -f podman-compose.yml logs`
- View health: `podman inspect xala-pm-api | grep Health`
- Restart: `./start-podman.sh`

---

**Happy containerizing with Podman! 🐋**
