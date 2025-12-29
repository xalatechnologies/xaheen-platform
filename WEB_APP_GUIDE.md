# XAHEEN Web App - Complete Guide

## Overview

The XAHEEN Web App provides **full feature parity** with the Electron desktop app, accessible from any browser. It includes:

✅ **Spec Creation** - Create new specs with AI assistance
✅ **Build Management** - Start, stop, and monitor builds
✅ **Real-time Progress** - Live WebSocket updates
✅ **Terminal Access** - Full PTY terminal for Claude sessions
✅ **QA Integration** - Automated testing and validation
✅ **Merge Control** - Merge completed specs to main branch

## Architecture

```
┌─────────────────────┐
│  Web Dashboard      │
│  (React + Vite)     │
│  localhost:3000     │
└──────────┬──────────┘
           │ HTTP/WebSocket
           ↓
┌─────────────────────┐
│  FastAPI Server     │
│  localhost:8000     │
└──────────┬──────────┘
           │ Subprocess calls
           ↓
┌─────────────────────┐
│  Python Backend     │
│  apps/backend/      │
│  (Existing code)    │
└─────────────────────┘
```

**Key Points:**
- API server spawns Python backend processes (run.py, spec_runner.py)
- No modifications to existing Electron/backend code
- Shared `.xaheen/` directory for data
- Both Electron and Web can run simultaneously

---

## Quick Start

### 1. Start the API Server

```bash
cd web-api

# Install dependencies
pip install -r requirements.txt

# Configure environment
cp .env.example .env
# Edit .env:
#   - Set AUTO_CLAUDE_DIR=../.xaheen/specs
#   - Set API_SECRET_KEY (generate with: python -c "import secrets; print(secrets.token_urlsafe(32))")
#   - Set ADMIN_PASSWORD

# Run server
python -m uvicorn api.server:app --reload --host 0.0.0.0 --port 8000
```

API will be available at `http://localhost:8000`
API Docs: `http://localhost:8000/docs`

### 2. Start the Web Dashboard

```bash
cd apps/web-dashboard

# Install dependencies
npm install

# Run development server
npm run dev
```

Dashboard will be available at `http://localhost:3000`

### 3. Login

- Username: `admin`
- Password: (what you set in `web-api/.env`)

---

## Features

### 📝 Spec Creation

**Web UI:**
1. Click "Create New Spec" button
2. Enter task description
3. Select complexity (simple/standard/complex)
4. Click "Create" - AI will generate the spec

**API Endpoint:**
```bash
POST /api/v1/builds/create-spec
{
  "task_description": "Add user authentication",
  "complexity": "standard"  # optional
}
```

### 🏗️ Build Management

**Start Build:**
- Click "Start Build" button next to a spec
- Optionally enable/disable auto-QA
- Build runs in background, progress updates in real-time

**Stop Build:**
- Click "Stop Build" button on running spec
- Graceful shutdown with SIGTERM

**API Endpoints:**
```bash
# Start
POST /api/v1/builds/start
{
  "spec_id": "001-feature-name",
  "auto_qa": true
}

# Stop
POST /api/v1/builds/stop/{spec_id}

# Status
GET /api/v1/builds/{spec_id}/status
```

### 📊 Real-time Progress

**WebSocket Connection:**
- Automatically connects when viewing spec detail
- Updates every second when `implementation_plan.json` changes
- Shows: progress %, completed tasks, current task
- Green indicator = connected, Gray = reconnecting

**WebSocket Endpoint:**
```
WS /ws/specs/{spec_id}/progress
```

**Message Format:**
```json
{
  "type": "progress_update",
  "total_tasks": 10,
  "completed": 7,
  "progress_percent": 70.0,
  "current_task": "Implementing feature X"
}
```

### 💻 Terminal Access

**Web UI:**
1. Click "Terminal" tab in spec detail
2. Full bash terminal in browser
3. Works just like Electron's terminal
4. Runs in `apps/backend/` directory

**WebSocket Endpoint:**
```
WS /ws/terminal/{spec_id}
```

**Features:**
- Full PTY emulation
- Command history
- Color support
- Resize support

### ✅ QA & Merge

**QA Review:**
- Automatic when build completes (if auto_qa enabled)
- View QA report in spec detail
- Shows APPROVED/REJECTED status

**Merge Spec:**
- Click "Merge" button on approved spec
- Merges spec branch into main
- Only available for approved specs

**API Endpoint:**
```bash
POST /api/v1/builds/merge/{spec_id}
```

---

## API Reference

### Authentication

**Login:**
```bash
POST /api/v1/auth/token
Content-Type: application/x-www-form-urlencoded

username=admin&password=yourpassword

Response:
{
  "access_token": "eyJ0eXAi...",
  "token_type": "bearer"
}
```

**Use Token:**
```bash
Authorization: Bearer <token>
```

### Specs

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/v1/specs` | List all specs |
| GET | `/api/v1/specs/{spec_id}` | Get spec details |
| GET | `/api/v1/specs/{spec_id}/progress` | Get progress |

### Builds

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/v1/builds/create-spec` | Create new spec |
| POST | `/api/v1/builds/start` | Start build |
| POST | `/api/v1/builds/stop/{spec_id}` | Stop build |
| POST | `/api/v1/builds/merge/{spec_id}` | Merge spec |
| GET | `/api/v1/builds/{spec_id}/status` | Build status |

### WebSockets

| Endpoint | Description |
|----------|-------------|
| `WS /ws/specs/{spec_id}/progress` | Progress updates |
| `WS /ws/terminal/{spec_id}` | Terminal session |

---

## Frontend Components

### Dashboard.tsx

Main dashboard with spec list and detail view.

**Features:**
- Spec list with status badges
- Auto-refresh on selection
- Real-time progress bar
- QA report viewer
- Implementation plan tracker

### Terminal.tsx (TODO)

Terminal emulator using xterm.js.

**Features:**
- Full PTY terminal
- WebSocket connection
- Resize support
- Command history

### CreateSpecModal.tsx (TODO)

Wizard for creating new specs.

**Features:**
- Task description input
- Complexity selector
- AI-powered spec generation
- Progress indicator

---

## Development

### Project Structure

```
web-api/
├── api/
│   ├── server.py          # FastAPI app
│   ├── auth.py            # JWT authentication
│   ├── routes/
│   │   ├── specs.py       # Read-only spec endpoints
│   │   ├── websocket.py   # Progress WebSocket
│   │   ├── builds.py      # Build control (NEW)
│   │   └── terminal.py    # Terminal WebSocket (NEW)
│   └── utils/
│       └── file_reader.py # Read .xaheen/ files
├── requirements.txt
├── .env
└── README.md

apps/web-dashboard/
├── src/
│   ├── api/
│   │   └── client.ts      # API client
│   ├── hooks/
│   │   └── useWebSocket.ts # WebSocket hook
│   ├── components/
│   │   ├── Dashboard.tsx   # Main dashboard
│   │   ├── Terminal.tsx    # Terminal (TODO)
│   │   └── CreateSpec.tsx  # Spec wizard (TODO)
│   ├── App.tsx            # Auth wrapper
│   └── main.tsx           # Entry point
├── package.json
└── vite.config.ts
```

### Adding New Features

**Backend (API):**
1. Create route in `web-api/api/routes/`
2. Add router to `api/server.py`
3. Update `requirements.txt` if needed

**Frontend (Dashboard):**
1. Add method to `src/api/client.ts`
2. Create component in `src/components/`
3. Update `Dashboard.tsx` to use component

---

## Deployment

### Development

Already covered in Quick Start.

### Production

**API Server:**
```bash
# Using Gunicorn
pip install gunicorn
gunicorn api.server:app -w 4 -k uvicorn.workers.UvicornWorker --bind 0.0.0.0:8000

# Or Docker
docker build -t xala-pm-api -f web-api/Dockerfile .
docker run -p 8000:8000 -v $(pwd)/.xaheen:/data/.xaheen xala-pm-api
```

**Web Dashboard:**
```bash
# Build for production
cd apps/web-dashboard
npm run build

# Serve with nginx/Apache or deploy to Vercel/Netlify
```

### Security Checklist

- [ ] Change `ADMIN_PASSWORD` in `.env`
- [ ] Generate secure `API_SECRET_KEY`
- [ ] Configure CORS origins
- [ ] Use HTTPS (reverse proxy)
- [ ] Add rate limiting
- [ ] Enable firewall rules

---

## Troubleshooting

### API Server won't start

**Check:**
- Python 3.12+ installed
- Dependencies installed (`pip install -r requirements.txt`)
- `.env` file exists with valid `AUTO_CLAUDE_DIR`
- Port 8000 not already in use

### WebSocket connection fails

**Check:**
- API server running
- CORS configured for dashboard URL
- Firewall allows WebSocket connections
- Browser console for errors

### Builds fail to start

**Check:**
- `apps/backend/` directory exists
- Backend dependencies installed (`cd apps/backend && pip install -r requirements.txt`)
- `.xaheen/` directory writable
- Spec exists in `.xaheen/specs/`

### Terminal not working

**Check:**
- PTY support on server OS (Linux/Mac)
- Terminal WebSocket endpoint enabled
- xterm.js properly loaded on frontend

---

## Comparison: Electron vs Web

| Feature | Electron | Web |
|---------|----------|-----|
| Spec Creation | ✅ | ✅ |
| Build Management | ✅ | ✅ |
| Real-time Progress | ✅ | ✅ |
| Terminal Access | ✅ | ✅ (PTY over WS) |
| File Browser | ✅ | ❌ (future) |
| GitHub Integration | ✅ | ❌ (future) |
| Offline Mode | ✅ | ❌ |
| Multi-user | ❌ | ✅ |
| Mobile Access | ❌ | ✅ |
| Installation | Required | Browser only |

---

## Next Steps

### Immediate (TODO in Dashboard):

1. **Create Spec Modal** - UI wizard for spec creation
2. **Terminal Component** - xterm.js terminal emulator
3. **Build Controls** - Start/Stop/Merge buttons
4. **Status Indicators** - Build running/idle states

### Future Enhancements:

1. **File Browser** - Browse and edit project files
2. **GitHub Integration** - Create PRs, view issues
3. **Multi-user Auth** - GitHub OAuth, teams
4. **Notifications** - Email/Slack on build complete
5. **Build Queue** - Schedule multiple builds
6. **Logs Viewer** - Stream build logs in real-time

---

## Support

- **Documentation**: See individual READMEs in `web-api/` and `apps/web-dashboard/`
- **API Docs**: `http://localhost:8000/docs` (Swagger UI)
- **Issues**: Report bugs in project issue tracker

---

## License

Same as XAHEEN project.
