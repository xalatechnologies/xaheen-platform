# XAHEEN Web App - Complete Setup Guide

## Quick Setup (3 Steps)

```bash
# 1. Verify setup
./verify-web-setup.sh

# 2. Install dependencies (if needed)
cd web-api && pip install -r requirements.txt && cd ..
cd apps/web-dashboard && npm install && cd ../..

# 3. Start everything
./start-web-app.sh
```

Then open http://localhost:3000 and login with `admin` / `admin`.

---

## Detailed Setup

### Prerequisites

- **Python 3.12+** (you have 3.14.0 ✓)
- **Node.js 18+** (you have 22.19.0 ✓)
- **Git** (for worktree support)

### Step 1: Install Backend Dependencies

```bash
cd web-api

# Option A: Using pip
pip install -r requirements.txt

# Option B: Using uv (faster)
uv pip install -r requirements.txt

cd ..
```

**What gets installed:**
- `fastapi` - Modern async web framework
- `uvicorn` - ASGI server for FastAPI
- `python-jose` - JWT token creation/validation
- `websockets` - WebSocket support
- `pydantic` - Data validation

### Step 2: Install Frontend Dependencies

```bash
cd apps/web-dashboard
npm install
cd ../..
```

**What gets installed:**
- `react` + `react-dom` - UI framework
- `@xterm/xterm` - Terminal emulator
- `@xterm/addon-fit` - Terminal auto-resize
- `lucide-react` - Icon library
- `vite` - Build tool
- `tailwindcss` - CSS framework

### Step 3: Configure Environment

```bash
# Edit web-api/.env (already created for you)
nano web-api/.env
```

**Required settings:**
```bash
# Path to your specs directory (relative or absolute)
AUTO_CLAUDE_DIR=../.xaheen/specs

# Change this password for production!
ADMIN_PASSWORD=your-secure-password

# Generate a new secret key for production
# Run: python -c "import secrets; print(secrets.token_urlsafe(32))"
API_SECRET_KEY=your-secret-key-here

# Default ports (change if needed)
API_PORT=8000
API_HOST=0.0.0.0

# Allowed frontend origins
CORS_ORIGINS=http://localhost:3000,http://localhost:5173
```

### Step 4: Verify Setup

```bash
./verify-web-setup.sh
```

**Expected output:**
```
✓ All checks passed!
You're ready to start the web app:
  ./start-web-app.sh
```

---

## Running the Web App

### Option 1: Automatic Startup (Recommended)

```bash
./start-web-app.sh
```

**What happens:**
1. Checks dependencies
2. Starts API server on port 8000
3. Starts web dashboard on port 3000
4. Opens both in background
5. Shows access URLs

**Logs:**
- API: `.logs/api.log`
- Dashboard: `.logs/dashboard.log`

**Stop servers:** Press `Ctrl+C`

### Option 2: Manual Startup

**Terminal 1 - API Server:**
```bash
cd web-api
python -m uvicorn api.server:app --reload --host 0.0.0.0 --port 8000
```

**Terminal 2 - Web Dashboard:**
```bash
cd apps/web-dashboard
npm run dev
```

---

## First-Time Usage

### 1. Login

1. Open http://localhost:3000
2. Username: `admin`
3. Password: (from `web-api/.env`, default is `admin`)

### 2. Create Your First Spec

**Via Web UI:**
1. Click "Create New Spec"
2. Enter task: `"Add a hello world function to the backend"`
3. Select complexity: **Simple**
4. Click "Create Spec"
5. Wait ~30 seconds
6. New spec appears in list

**Via CLI (alternative):**
```bash
cd apps/backend
python spec_runner.py --task "Add hello world function" --complexity simple
```

Then refresh the web dashboard to see it.

### 3. Start a Build

1. Select the spec from list
2. Check "Auto QA" checkbox
3. Click "Start Build"
4. Watch progress bar update in real-time
5. Switch to "Terminal" tab to see Claude working

### 4. Use the Terminal

1. Click "Terminal" tab
2. Type commands:
   ```bash
   pwd
   # Shows: /path/to/apps/backend

   ls -la
   # Shows backend files

   python --version
   # Shows Python version
   ```

### 5. Merge When Approved

1. Wait for build to complete
2. QA runs automatically (if Auto QA was checked)
3. Status changes to "Approved" ✓
4. Click "Merge to Main"
5. Feature is now in your project!

---

## Architecture Overview

```
┌─────────────┐
│   Browser   │
│ localhost:  │
│    3000     │
└──────┬──────┘
       │ HTTP/WebSocket
       ↓
┌─────────────────────┐
│   FastAPI Server    │
│   localhost:8000    │
│                     │
│  • JWT Auth         │
│  • REST APIs        │
│  • WebSocket        │
│  • PTY Terminal     │
└──────┬──────────────┘
       │ subprocess
       │ calls
       ↓
┌─────────────────────┐
│  Existing Backend   │
│  apps/backend/      │
│                     │
│  • spec_runner.py   │
│  • run.py           │
│  • Agent logic      │
└──────┬──────────────┘
       │ reads/writes
       ↓
┌─────────────────────┐
│  .xaheen/      │
│    specs/           │
│                     │
│  • spec.md          │
│  • plan.json        │
│  • qa_report.md     │
└─────────────────────┘
```

**Key points:**
- ✅ **Zero interference** - Web API doesn't modify existing backend code
- ✅ **Subprocess calls** - API spawns `python run.py --spec 001` as needed
- ✅ **File watching** - API monitors `implementation_plan.json` for progress
- ✅ **PTY terminal** - Python's `pty.openpty()` → WebSocket → xterm.js

---

## API Endpoints

### Authentication
```http
POST /api/v1/auth/token
Content-Type: application/x-www-form-urlencoded

username=admin&password=your-password

→ { "access_token": "eyJ...", "token_type": "bearer" }
```

### Specs (Read)
```http
GET /api/v1/specs
Authorization: Bearer <token>

→ { "specs": [...] }
```

```http
GET /api/v1/specs/{spec_id}
Authorization: Bearer <token>

→ { "id": "001-feature", "spec": "...", "plan": {...}, "qa_report": "..." }
```

```http
GET /api/v1/specs/{spec_id}/progress
Authorization: Bearer <token>

→ { "total_tasks": 10, "completed": 3, "progress_percent": 30.0, ... }
```

### Builds (Write)
```http
POST /api/v1/builds/create-spec
Authorization: Bearer <token>
Content-Type: application/json

{ "task_description": "Add feature X", "complexity": "standard" }

→ { "spec_id": "002-feature", "message": "Spec created" }
```

```http
POST /api/v1/builds/start
Authorization: Bearer <token>
Content-Type: application/json

{ "spec_id": "002-feature", "auto_qa": true }

→ { "message": "Build started", "spec_id": "002-feature" }
```

```http
POST /api/v1/builds/stop/{spec_id}
Authorization: Bearer <token>

→ { "message": "Build stopped" }
```

```http
POST /api/v1/builds/merge/{spec_id}
Authorization: Bearer <token>

→ { "message": "Spec merged successfully" }
```

```http
GET /api/v1/builds/{spec_id}/status
Authorization: Bearer <token>

→ { "is_running": true, "spec_id": "002-feature" }
```

### WebSockets
```javascript
// Progress updates
ws://localhost:8000/ws/specs/{spec_id}/progress

→ { "type": "progress_update", "total_tasks": 10, "completed": 3, ... }

// Terminal
ws://localhost:8000/ws/terminal/{spec_id}

→ bidirectional terminal I/O
```

---

## Testing

### 1. API Health Check
```bash
curl http://localhost:8000/health
# → {"status":"healthy"}
```

### 2. Login Test
```bash
curl -X POST http://localhost:8000/api/v1/auth/token \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "username=admin&password=admin"

# → {"access_token":"eyJ...","token_type":"bearer"}
```

### 3. List Specs
```bash
TOKEN="your-token-from-login"

curl http://localhost:8000/api/v1/specs \
  -H "Authorization: Bearer $TOKEN"

# → {"specs":[...]}
```

### 4. Create Spec via API
```bash
curl -X POST http://localhost:8000/api/v1/builds/create-spec \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "task_description": "Add a function that returns hello world",
    "complexity": "simple"
  }'

# → {"spec_id":"003-hello","message":"Spec created successfully"}
```

### 5. WebSocket Test
```bash
# Install wscat if not available
npm install -g wscat

# Connect to progress stream
wscat -c ws://localhost:8000/ws/specs/003-hello/progress

# You'll see JSON messages like:
# {"type":"progress_update","total_tasks":10,"completed":0,...}
```

---

## Troubleshooting

### API Won't Start

**Error:** `ModuleNotFoundError: No module named 'fastapi'`
```bash
cd web-api
pip install -r requirements.txt
```

**Error:** `Address already in use`
```bash
# Kill process on port 8000
lsof -ti:8000 | xargs kill -9

# Or use different port in .env
echo "API_PORT=8001" >> .env
```

**Error:** `Permission denied`
```bash
# Make scripts executable
chmod +x start-web-app.sh verify-web-setup.sh
```

### Dashboard Won't Load

**Error:** `npm ERR! Cannot find module`
```bash
cd apps/web-dashboard
rm -rf node_modules package-lock.json
npm install
```

**Error:** Blank white screen
1. Open browser DevTools (F12)
2. Check Console for errors
3. Verify API is running: `curl http://localhost:8000/health`

**Error:** CORS errors in console
```bash
# Add your frontend URL to web-api/.env
echo "CORS_ORIGINS=http://localhost:3000,http://localhost:5173" >> web-api/.env

# Restart API server
```

### WebSocket Connection Fails

**Error:** `WebSocket connection error`
1. Verify API server is running
2. Check firewall isn't blocking WebSocket connections
3. Try accessing http://localhost:8000/docs to verify server is up

### Terminal Not Working

**Error:** Terminal shows but no prompt
1. Check WebSocket connected (green indicator in UI)
2. Try typing anyway - prompt may not have rendered
3. Check API logs: `tail -f .logs/api.log`

**Error:** Terminal commands don't execute
1. Verify backend directory exists: `ls apps/backend`
2. Check PTY support: `python -c "import pty; print('OK')"`
3. Look for errors in API logs

### Builds Don't Start

**Error:** `Failed to start build`
1. Verify backend exists: `ls apps/backend/run.py`
2. Check backend dependencies: `cd apps/backend && pip list | grep anthropic`
3. Verify spec directory: `ls .xaheen/specs/`
4. Check API logs for subprocess errors

### Can't Login

**Error:** "Login failed"
1. Verify API is running: `curl http://localhost:8000/health`
2. Check password in `web-api/.env` matches what you're typing
3. Check browser console for CORS errors
4. Verify you're using username `admin` (case-sensitive)

---

## Development Tips

### Hot Reload

**API:** Already enabled with `--reload` flag
```bash
# Edit any file in web-api/api/
# Server automatically restarts
```

**Frontend:** Already enabled with Vite
```bash
# Edit any file in apps/web-dashboard/src/
# Browser automatically refreshes
```

### Debugging

**API Logs:**
```bash
tail -f .logs/api.log
```

**Frontend DevTools:**
1. Press F12 in browser
2. Console tab - JavaScript errors
3. Network tab - API calls
4. WebSocket tab - Real-time connections

**Enable verbose logging:**
```python
# In web-api/api/server.py
import logging
logging.basicConfig(level=logging.DEBUG)
```

### Testing API Changes

```bash
# Restart just the API
pkill -f "uvicorn api.server"
cd web-api && python -m uvicorn api.server:app --reload
```

### Testing Frontend Changes

```bash
# Frontend has HMR - just save files
# Or force restart:
cd apps/web-dashboard
npm run dev
```

---

## Production Deployment

### Security Checklist

- [ ] Change `ADMIN_PASSWORD` to strong password
- [ ] Generate new `API_SECRET_KEY` (use: `python -c "import secrets; print(secrets.token_urlsafe(32))"`)
- [ ] Enable HTTPS (use reverse proxy like nginx)
- [ ] Restrict `CORS_ORIGINS` to production domain only
- [ ] Add rate limiting middleware
- [ ] Set up monitoring/logging
- [ ] Enable firewall rules
- [ ] Use environment-specific `.env` files

### Docker Deployment

**Coming soon** - See `WEB_APP_GUIDE.md` for Docker Compose setup.

### Cloud Deployment

**API Options:**
- AWS EC2 + nginx
- Google Cloud Run
- Heroku
- DigitalOcean App Platform

**Frontend Options:**
- Vercel (recommended for React)
- Netlify
- AWS S3 + CloudFront
- GitHub Pages

---

## File Structure

```
autonomous-coding/
├── web-api/                    # Standalone API server
│   ├── api/
│   │   ├── server.py          # FastAPI app
│   │   ├── auth.py            # JWT authentication
│   │   ├── routes/
│   │   │   ├── specs.py       # Read endpoints
│   │   │   ├── builds.py      # Write endpoints
│   │   │   ├── terminal.py    # PTY terminal
│   │   │   └── websocket.py   # Real-time updates
│   │   └── utils/
│   │       └── file_reader.py # Read .xaheen/
│   ├── requirements.txt
│   ├── .env                   # Your configuration
│   └── .env.example           # Template
│
├── apps/
│   ├── backend/               # Existing backend (UNCHANGED)
│   │   ├── run.py
│   │   └── spec_runner.py
│   │
│   └── web-dashboard/         # Web UI
│       ├── src/
│       │   ├── components/
│       │   │   ├── Dashboard.tsx
│       │   │   ├── CreateSpecModal.tsx
│       │   │   ├── BuildControls.tsx
│       │   │   └── Terminal.tsx
│       │   ├── hooks/
│       │   │   └── useWebSocket.ts
│       │   └── api/
│       │       └── client.ts
│       └── package.json
│
├── .xaheen/specs/        # Shared data storage
│
├── start-web-app.sh           # 🚀 Easy startup
├── verify-web-setup.sh        # 🔍 Setup verification
├── QUICK_START.md             # Quick reference
├── WEB_APP_GUIDE.md           # Technical docs
└── WEB_APP_SETUP.md           # This file
```

---

## Comparison: Web vs Electron

| Feature | Electron App | Web App |
|---------|-------------|---------|
| **Create Specs** | ✓ CLI + UI | ✓ UI Wizard |
| **Start Builds** | ✓ UI Button | ✓ UI Button |
| **Real-time Progress** | ✓ | ✓ WebSocket |
| **Terminal Access** | ✓ Native | ✓ Browser (xterm.js) |
| **Merge to Main** | ✓ | ✓ |
| **View Specs/QA** | ✓ | ✓ |
| **File Browser** | ✓ | ✗ |
| **Native Performance** | ✓ | ~ (browser-based) |
| **Cross-Device Access** | ✗ (desktop only) | ✓ (any browser) |
| **Installation** | App bundle | Just browse |
| **Updates** | Re-download | Auto (on refresh) |

Both share the same backend logic - web app just provides browser access!

---

## Need Help?

1. **Run verification:** `./verify-web-setup.sh`
2. **Check logs:**
   - API: `.logs/api.log`
   - Dashboard: `.logs/dashboard.log`
3. **Review docs:**
   - Quick start: `QUICK_START.md`
   - Technical guide: `WEB_APP_GUIDE.md`
4. **API reference:** http://localhost:8000/docs (Swagger UI)

---

**Happy coding! 🚀**
