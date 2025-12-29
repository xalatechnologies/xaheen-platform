#!/bin/bash

# XAHEEN Web App Startup Script
# This script starts both the API server and web dashboard

set -e

echo "🚀 Starting XAHEEN Web App..."
echo ""

# Colors for output
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check if we're in the right directory
if [ ! -d "web-api" ] || [ ! -d "apps/web-dashboard" ]; then
    echo "❌ Error: Must run from project root directory"
    echo "Expected to find: web-api/ and apps/web-dashboard/"
    exit 1
fi

# Check Python
if ! command -v python &> /dev/null && ! command -v python3 &> /dev/null; then
    echo "❌ Error: Python not found"
    exit 1
fi

# Use python3 if available, otherwise python
PYTHON_CMD=$(command -v python3 || command -v python)

# Check Node.js
if ! command -v node &> /dev/null; then
    echo "❌ Error: Node.js not found"
    exit 1
fi

# Check if .env exists
if [ ! -f "web-api/.env" ]; then
    echo -e "${YELLOW}⚠️  No .env file found. Creating from template...${NC}"
    cp web-api/.env.example web-api/.env
    echo -e "${GREEN}✓ Created web-api/.env${NC}"
    echo -e "${YELLOW}   Please edit web-api/.env and set:${NC}"
    echo "   - AUTO_CLAUDE_DIR (path to .xaheen/specs)"
    echo "   - ADMIN_PASSWORD (your admin password)"
    echo ""
    read -p "Press Enter when ready to continue..."
fi

# Check if API dependencies are installed
echo -e "${BLUE}Checking API dependencies...${NC}"
if ! $PYTHON_CMD -c "import fastapi" 2>/dev/null; then
    echo -e "${YELLOW}Installing API dependencies...${NC}"
    cd web-api
    $PYTHON_CMD -m pip install -r requirements.txt
    cd ..
    echo -e "${GREEN}✓ API dependencies installed${NC}"
else
    echo -e "${GREEN}✓ API dependencies OK${NC}"
fi

# Check if frontend dependencies are installed
echo -e "${BLUE}Checking frontend dependencies...${NC}"
if [ ! -d "apps/web-dashboard/node_modules" ]; then
    echo -e "${YELLOW}Installing frontend dependencies...${NC}"
    cd apps/web-dashboard
    npm install
    cd ../..
    echo -e "${GREEN}✓ Frontend dependencies installed${NC}"
else
    echo -e "${GREEN}✓ Frontend dependencies OK${NC}"
fi

echo ""
echo -e "${GREEN}✓ All checks passed!${NC}"
echo ""
echo "Starting servers..."
echo ""

# Create log directory
mkdir -p .logs

# Start API server in background
echo -e "${BLUE}Starting API server on port 8000...${NC}"
cd web-api
$PYTHON_CMD -m uvicorn api.server:app --host 0.0.0.0 --port 8000 > ../.logs/api.log 2>&1 &
API_PID=$!
cd ..

# Wait for API to be ready
echo "Waiting for API server to start..."
for i in {1..30}; do
    if curl -s http://localhost:8000/health > /dev/null 2>&1; then
        echo -e "${GREEN}✓ API server ready${NC}"
        break
    fi
    if [ $i -eq 30 ]; then
        echo "❌ API server failed to start. Check .logs/api.log"
        kill $API_PID 2>/dev/null || true
        exit 1
    fi
    sleep 1
done

# Start frontend dev server in background
echo -e "${BLUE}Starting web dashboard on port 3000...${NC}"
cd apps/web-dashboard
npm run dev > ../../.logs/dashboard.log 2>&1 &
DASHBOARD_PID=$!
cd ../..

# Wait a moment for dashboard to start
sleep 3

echo ""
echo -e "${GREEN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${GREEN}✓ XAHEEN Web App is running!${NC}"
echo -e "${GREEN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo ""
echo "📊 API Server:       http://localhost:8000"
echo "📚 API Docs:         http://localhost:8000/docs"
echo "🌐 Web Dashboard:    http://localhost:3000"
echo ""
echo "📝 Logs:"
echo "   API:              .logs/api.log"
echo "   Dashboard:        .logs/dashboard.log"
echo ""
echo "🔑 Default credentials:"
echo "   Username: admin"
echo "   Password: (check web-api/.env)"
echo ""
echo -e "${YELLOW}Press Ctrl+C to stop all servers${NC}"
echo ""

# Function to cleanup on exit
cleanup() {
    echo ""
    echo "Stopping servers..."
    kill $API_PID 2>/dev/null || true
    kill $DASHBOARD_PID 2>/dev/null || true
    echo "✓ Servers stopped"
    exit 0
}

# Trap Ctrl+C
trap cleanup INT TERM

# Wait for user to stop
wait
