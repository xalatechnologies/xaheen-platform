#!/bin/bash
# Auto-Claude VPS Deployment Verification Script
# Run this after deployment to verify everything is working

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo "=========================================="
echo "  Auto-Claude VPS Deployment Verification"
echo "=========================================="
echo ""

PASS=0
FAIL=0
WARN=0

check_pass() {
    echo -e "${GREEN}✓${NC} $1"
    ((PASS++))
}

check_fail() {
    echo -e "${RED}✗${NC} $1"
    ((FAIL++))
}

check_warn() {
    echo -e "${YELLOW}!${NC} $1"
    ((WARN++))
}

# Check Node.js
echo "[1/10] Checking Node.js..."
if command -v node &> /dev/null; then
    NODE_VERSION=$(node -v)
    if [[ "$NODE_VERSION" == v22* ]] || [[ "$NODE_VERSION" == v20* ]]; then
        check_pass "Node.js $NODE_VERSION installed"
    else
        check_warn "Node.js $NODE_VERSION (v20+ recommended)"
    fi
else
    check_fail "Node.js not installed"
fi

# Check pnpm
echo "[2/10] Checking pnpm..."
if command -v pnpm &> /dev/null; then
    check_pass "pnpm $(pnpm -v) installed"
else
    check_fail "pnpm not installed"
fi

# Check Claude CLI
echo "[3/10] Checking Claude CLI..."
if command -v claude &> /dev/null; then
    check_pass "Claude CLI installed"
else
    check_fail "Claude CLI not installed (npm install -g @anthropic-ai/claude-code)"
fi

# Check Xvfb
echo "[4/10] Checking Xvfb (virtual display)..."
if command -v Xvfb &> /dev/null; then
    check_pass "Xvfb installed"
else
    check_fail "Xvfb not installed (apt install xvfb)"
fi

# Check Redis
echo "[5/10] Checking Redis..."
if command -v redis-cli &> /dev/null; then
    if redis-cli ping 2>/dev/null | grep -q PONG; then
        check_pass "Redis running and responding"
    else
        check_warn "Redis installed but not responding"
    fi
else
    check_warn "Redis not installed (optional for task queue)"
fi

# Check environment variables
echo "[6/10] Checking environment variables..."
if [ -n "$ANTHROPIC_API_KEY" ]; then
    check_pass "ANTHROPIC_API_KEY is set"
else
    check_fail "ANTHROPIC_API_KEY not set (required)"
fi

if [ -n "$SLACK_BOT_TOKEN" ]; then
    check_pass "SLACK_BOT_TOKEN is set"
else
    check_warn "SLACK_BOT_TOKEN not set (optional for notifications)"
fi

# Check Ollama (optional local fallback)
echo "[7/10] Checking Ollama (local LLM fallback)..."
if command -v ollama &> /dev/null; then
    if curl -s http://localhost:11434/api/tags &> /dev/null; then
        MODELS=$(curl -s http://localhost:11434/api/tags | grep -o '"name":"[^"]*"' | wc -l)
        check_pass "Ollama running with $MODELS models"
    else
        check_warn "Ollama installed but not running"
    fi
else
    check_warn "Ollama not installed (optional fallback)"
fi

# Check project directory
echo "[8/10] Checking Auto-Claude installation..."
if [ -d "$HOME/auto-claude" ]; then
    check_pass "Auto-Claude installed at $HOME/auto-claude"
    
    if [ -f "$HOME/auto-claude/package.json" ]; then
        check_pass "package.json found"
    else
        check_fail "package.json not found"
    fi
    
    if [ -d "$HOME/auto-claude/node_modules" ]; then
        check_pass "Dependencies installed"
    else
        check_fail "Dependencies not installed (run pnpm install)"
    fi
else
    check_warn "Auto-Claude not found at $HOME/auto-claude"
fi

# Check systemd service
echo "[9/10] Checking systemd service..."
if systemctl list-unit-files | grep -q auto-claude; then
    if systemctl is-active --quiet auto-claude; then
        check_pass "auto-claude service is running"
    else
        check_warn "auto-claude service is not running"
    fi
else
    check_warn "auto-claude systemd service not found"
fi

# Check health endpoint (if server is running)
echo "[10/10] Checking health endpoint..."
if curl -s http://localhost:3000/health &> /dev/null; then
    HEALTH=$(curl -s http://localhost:3000/health)
    if echo "$HEALTH" | grep -q '"status":"ok"'; then
        check_pass "Health endpoint responding"
        
        # Check provider status
        if echo "$HEALTH" | grep -q '"claude":true'; then
            check_pass "Claude provider available"
        else
            check_warn "Claude provider not available"
        fi
        
        if echo "$HEALTH" | grep -q '"ollama":true'; then
            check_pass "Ollama fallback available"
        fi
    else
        check_warn "Health endpoint returned unexpected response"
    fi
else
    check_warn "Health endpoint not responding (server may not be running)"
fi

# Summary
echo ""
echo "=========================================="
echo "  Verification Summary"
echo "=========================================="
echo -e "${GREEN}Passed:${NC} $PASS"
echo -e "${YELLOW}Warnings:${NC} $WARN"
echo -e "${RED}Failed:${NC} $FAIL"
echo ""

if [ $FAIL -gt 0 ]; then
    echo -e "${RED}Some checks failed. Please fix the issues above.${NC}"
    exit 1
elif [ $WARN -gt 0 ]; then
    echo -e "${YELLOW}Deployment has warnings but should work.${NC}"
    exit 0
else
    echo -e "${GREEN}All checks passed! Deployment is ready.${NC}"
    exit 0
fi
