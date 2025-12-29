#!/bin/bash

# XAHEEN Web App Verification Script
# Checks if everything is configured correctly

set -e

echo "🔍 Verifying XAHEEN Web App setup..."
echo ""

# Colors
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m'

ERRORS=0
WARNINGS=0

# Check 1: Directory structure
echo "Checking directory structure..."
if [ -d "web-api" ]; then
    echo -e "  ${GREEN}✓${NC} web-api/ exists"
else
    echo -e "  ${RED}✗${NC} web-api/ not found"
    ((ERRORS++))
fi

if [ -d "apps/web-dashboard" ]; then
    echo -e "  ${GREEN}✓${NC} apps/web-dashboard/ exists"
else
    echo -e "  ${RED}✗${NC} apps/web-dashboard/ not found"
    ((ERRORS++))
fi

if [ -d ".xaheen/specs" ]; then
    echo -e "  ${GREEN}✓${NC} .xaheen/specs/ exists"
else
    echo -e "  ${YELLOW}⚠${NC} .xaheen/specs/ not found (will be created on first spec)"
    ((WARNINGS++))
fi

# Check 2: Python
echo ""
echo "Checking Python..."
if command -v python3 &> /dev/null; then
    PYTHON_VERSION=$(python3 --version)
    echo -e "  ${GREEN}✓${NC} Python found: $PYTHON_VERSION"
elif command -v python &> /dev/null; then
    PYTHON_VERSION=$(python --version)
    echo -e "  ${GREEN}✓${NC} Python found: $PYTHON_VERSION"
else
    echo -e "  ${RED}✗${NC} Python not found"
    ((ERRORS++))
fi

# Check 3: Node.js
echo ""
echo "Checking Node.js..."
if command -v node &> /dev/null; then
    NODE_VERSION=$(node --version)
    echo -e "  ${GREEN}✓${NC} Node.js found: $NODE_VERSION"
else
    echo -e "  ${RED}✗${NC} Node.js not found"
    ((ERRORS++))
fi

# Check 4: .env file
echo ""
echo "Checking configuration..."
if [ -f "web-api/.env" ]; then
    echo -e "  ${GREEN}✓${NC} web-api/.env exists"

    # Check required variables
    if grep -q "AUTO_CLAUDE_DIR=" web-api/.env; then
        AUTO_CLAUDE_DIR=$(grep "AUTO_CLAUDE_DIR=" web-api/.env | cut -d'=' -f2)
        if [ -n "$AUTO_CLAUDE_DIR" ] && [ "$AUTO_CLAUDE_DIR" != "../.xaheen/specs" ]; then
            echo -e "  ${GREEN}✓${NC} AUTO_CLAUDE_DIR is configured: $AUTO_CLAUDE_DIR"
        else
            echo -e "  ${YELLOW}⚠${NC} AUTO_CLAUDE_DIR uses default value (../.xaheen/specs)"
            ((WARNINGS++))
        fi
    else
        echo -e "  ${RED}✗${NC} AUTO_CLAUDE_DIR not set in .env"
        ((ERRORS++))
    fi

    if grep -q "ADMIN_PASSWORD=" web-api/.env; then
        ADMIN_PASSWORD=$(grep "ADMIN_PASSWORD=" web-api/.env | cut -d'=' -f2)
        if [ -n "$ADMIN_PASSWORD" ] && [ "$ADMIN_PASSWORD" != "admin" ]; then
            echo -e "  ${GREEN}✓${NC} ADMIN_PASSWORD is set (not using default)"
        else
            echo -e "  ${YELLOW}⚠${NC} ADMIN_PASSWORD is using default value 'admin'"
            ((WARNINGS++))
        fi
    else
        echo -e "  ${RED}✗${NC} ADMIN_PASSWORD not set in .env"
        ((ERRORS++))
    fi

    if grep -q "API_SECRET_KEY=" web-api/.env; then
        API_SECRET_KEY=$(grep "API_SECRET_KEY=" web-api/.env | cut -d'=' -f2)
        if [ -n "$API_SECRET_KEY" ] && [ "$API_SECRET_KEY" != "dev-secret-key-for-local-testing-change-in-production" ]; then
            echo -e "  ${GREEN}✓${NC} API_SECRET_KEY is set (not using default)"
        else
            echo -e "  ${YELLOW}⚠${NC} API_SECRET_KEY is using default dev value"
            ((WARNINGS++))
        fi
    fi
else
    echo -e "  ${RED}✗${NC} web-api/.env not found"
    echo "      Run: cp web-api/.env.example web-api/.env"
    ((ERRORS++))
fi

# Check 5: Python dependencies
echo ""
echo "Checking Python dependencies..."
PYTHON_CMD=$(command -v python3 || command -v python || echo "")
if [ -n "$PYTHON_CMD" ]; then
    if $PYTHON_CMD -c "import fastapi" 2>/dev/null; then
        echo -e "  ${GREEN}✓${NC} fastapi installed"
    else
        echo -e "  ${RED}✗${NC} fastapi not installed"
        echo "      Run: cd web-api && pip install -r requirements.txt"
        ((ERRORS++))
    fi

    if $PYTHON_CMD -c "import uvicorn" 2>/dev/null; then
        echo -e "  ${GREEN}✓${NC} uvicorn installed"
    else
        echo -e "  ${RED}✗${NC} uvicorn not installed"
        ((ERRORS++))
    fi
fi

# Check 6: Node dependencies
echo ""
echo "Checking Node.js dependencies..."
if [ -d "apps/web-dashboard/node_modules" ]; then
    echo -e "  ${GREEN}✓${NC} node_modules exists"

    if [ -d "apps/web-dashboard/node_modules/@xterm/xterm" ]; then
        echo -e "  ${GREEN}✓${NC} @xterm/xterm installed"
    else
        echo -e "  ${RED}✗${NC} @xterm/xterm not installed"
        ((ERRORS++))
    fi

    if [ -d "apps/web-dashboard/node_modules/lucide-react" ]; then
        echo -e "  ${GREEN}✓${NC} lucide-react installed"
    else
        echo -e "  ${RED}✗${NC} lucide-react not installed"
        ((ERRORS++))
    fi
else
    echo -e "  ${RED}✗${NC} node_modules not found"
    echo "      Run: cd apps/web-dashboard && npm install"
    ((ERRORS++))
fi

# Check 7: Required backend files
echo ""
echo "Checking backend files..."
BACKEND_FILES=(
    "web-api/api/server.py"
    "web-api/api/auth.py"
    "web-api/api/routes/specs.py"
    "web-api/api/routes/builds.py"
    "web-api/api/routes/terminal.py"
    "web-api/api/routes/websocket.py"
    "web-api/api/utils/file_reader.py"
)

for file in "${BACKEND_FILES[@]}"; do
    if [ -f "$file" ]; then
        echo -e "  ${GREEN}✓${NC} $file"
    else
        echo -e "  ${RED}✗${NC} $file missing"
        ((ERRORS++))
    fi
done

# Check 8: Required frontend files
echo ""
echo "Checking frontend files..."
FRONTEND_FILES=(
    "apps/web-dashboard/src/components/Dashboard.tsx"
    "apps/web-dashboard/src/components/CreateSpecModal.tsx"
    "apps/web-dashboard/src/components/BuildControls.tsx"
    "apps/web-dashboard/src/components/Terminal.tsx"
    "apps/web-dashboard/src/api/client.ts"
    "apps/web-dashboard/src/hooks/useWebSocket.ts"
)

for file in "${FRONTEND_FILES[@]}"; do
    if [ -f "$file" ]; then
        echo -e "  ${GREEN}✓${NC} $(basename $file)"
    else
        echo -e "  ${RED}✗${NC} $(basename $file) missing"
        ((ERRORS++))
    fi
done

# Summary
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
if [ $ERRORS -eq 0 ] && [ $WARNINGS -eq 0 ]; then
    echo -e "${GREEN}✓ All checks passed!${NC}"
    echo ""
    echo "You're ready to start the web app:"
    echo "  ./start-web-app.sh"
elif [ $ERRORS -eq 0 ]; then
    echo -e "${YELLOW}⚠ Setup complete with $WARNINGS warning(s)${NC}"
    echo ""
    echo "You can start the web app, but consider addressing warnings:"
    echo "  ./start-web-app.sh"
else
    echo -e "${RED}✗ Found $ERRORS error(s) and $WARNINGS warning(s)${NC}"
    echo ""
    echo "Please fix the errors above before starting."
fi
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

exit $ERRORS
