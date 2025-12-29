#!/bin/bash

# XAHEEN - Podman Stop Script
# Stops and removes containers

set -e

# Colors
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo -e "${BLUE}🛑 Stopping XAHEEN containers...${NC}"
echo ""

# Stop and remove containers
podman-compose -f podman-compose.yml down

echo ""
echo -e "${GREEN}✓ All containers stopped and removed${NC}"
echo ""

# Option to remove images
read -p "Remove images as well? (y/N) " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    echo -e "${YELLOW}Removing images...${NC}"
    podman rmi xala-pm-api xala-pm-dashboard 2>/dev/null || true
    echo -e "${GREEN}✓ Images removed${NC}"
fi

echo ""
echo "Container logs are preserved. To view them again:"
echo "  podman-compose -f podman-compose.yml logs"
