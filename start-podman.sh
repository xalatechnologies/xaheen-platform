#!/bin/bash

# XAHEEN - Podman Startup Script
# Starts API and Dashboard using Podman Compose

set -e

# Colors
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

echo -e "${BLUE}🚀 Starting XAHEEN with Podman...${NC}"
echo ""

# Check if podman is installed
if ! command -v podman &> /dev/null; then
    echo -e "${RED}❌ Error: Podman not found${NC}"
    echo "Install Podman:"
    echo "  macOS:   brew install podman"
    echo "  Linux:   sudo dnf install podman   (Fedora/RHEL)"
    echo "           sudo apt install podman   (Ubuntu/Debian)"
    exit 1
fi

# Check if podman-compose is installed
if ! command -v podman-compose &> /dev/null; then
    echo -e "${YELLOW}⚠️  podman-compose not found. Installing...${NC}"
    pip3 install podman-compose
    echo -e "${GREEN}✓ podman-compose installed${NC}"
fi

# Check if .env.podman exists
if [ ! -f ".env.podman" ]; then
    echo -e "${RED}❌ Error: .env.podman not found${NC}"
    echo "Please create .env.podman file with required variables."
    exit 1
fi

# Load environment variables (filter out comments and empty lines)
export $(grep -v '^#' .env.podman | grep -v '^$' | xargs)

# Create .xaheen directory if it doesn't exist
if [ ! -d ".xaheen" ]; then
    echo -e "${YELLOW}Creating .xaheen directory...${NC}"
    mkdir -p .xaheen/specs
    echo -e "${GREEN}✓ Created .xaheen/specs${NC}"
fi

# Initialize Podman machine (macOS only)
if [[ "$OSTYPE" == "darwin"* ]]; then
    echo -e "${BLUE}Checking Podman machine...${NC}"
    if ! podman machine list | grep -q "Currently running"; then
        echo -e "${YELLOW}Starting Podman machine...${NC}"
        podman machine start || {
            echo -e "${YELLOW}Initializing Podman machine...${NC}"
            podman machine init
            podman machine start
        }
        echo -e "${GREEN}✓ Podman machine started${NC}"
    else
        echo -e "${GREEN}✓ Podman machine already running${NC}"
    fi
fi

# Stop any existing containers
echo ""
echo -e "${BLUE}Stopping existing containers...${NC}"
podman-compose -f podman-compose.yml down 2>/dev/null || true

# Build images
echo ""
echo -e "${BLUE}Building images...${NC}"
podman-compose -f podman-compose.yml build

# Start services
echo ""
echo -e "${BLUE}Starting services...${NC}"
podman-compose -f podman-compose.yml up -d

# Wait for services to be healthy
echo ""
echo -e "${BLUE}Waiting for services to be ready...${NC}"

# Wait for API
for i in {1..30}; do
    if curl -s http://localhost:8000/health > /dev/null 2>&1; then
        echo -e "${GREEN}✓ API server ready${NC}"
        break
    fi
    if [ $i -eq 30 ]; then
        echo -e "${RED}❌ API server failed to start${NC}"
        echo "Check logs: podman-compose -f podman-compose.yml logs api"
        exit 1
    fi
    sleep 1
done

# Wait for Dashboard
for i in {1..30}; do
    if curl -s http://localhost:3000 > /dev/null 2>&1; then
        echo -e "${GREEN}✓ Dashboard ready${NC}"
        break
    fi
    if [ $i -eq 30 ]; then
        echo -e "${RED}❌ Dashboard failed to start${NC}"
        echo "Check logs: podman-compose -f podman-compose.yml logs dashboard"
        exit 1
    fi
    sleep 1
done

echo ""
echo -e "${GREEN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${GREEN}✓ XAHEEN is running in Podman!${NC}"
echo -e "${GREEN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo ""
echo "📊 API Server:       http://localhost:8000"
echo "📚 API Docs:         http://localhost:8000/docs"
echo "🌐 Web Dashboard:    http://localhost:3000"
echo ""
echo "🔑 Default credentials:"
echo "   Username: admin"
echo "   Password: $ADMIN_PASSWORD"
echo ""
echo "📝 Useful commands:"
echo "   View logs:        podman-compose -f podman-compose.yml logs -f"
echo "   Stop services:    podman-compose -f podman-compose.yml down"
echo "   Restart:          podman-compose -f podman-compose.yml restart"
echo "   View containers:  podman ps"
echo ""
echo -e "${YELLOW}Press Ctrl+C and run 'podman-compose -f podman-compose.yml down' to stop${NC}"
echo ""

# Option to follow logs
read -p "Follow logs? (y/N) " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    podman-compose -f podman-compose.yml logs -f
fi
