# XAHEEN Web App - Quick Start Guide

🎉 **Full-featured web version of XAHEEN is ready!**

## What You Can Do

✅ **Create Specs** - AI-powered spec generation wizard
✅ **Start/Stop Builds** - Full build lifecycle control
✅ **Real-time Progress** - Live WebSocket updates
✅ **Terminal Access** - Full PTY terminal in browser
✅ **Merge to Main** - One-click merge for approved specs
✅ **View Everything** - Specs, QA reports, implementation plans

---

## 🚀 Start in 3 Steps

### 1. Start the API Server

```bash
cd web-api

# Install dependencies (first time only)
pip install -r requirements.txt

# Configure (first time only)
cp .env.example .env
# Edit .env:
#   AUTO_CLAUDE_DIR=../.xaheen/specs
#   API_SECRET_KEY=<run: python -c "import secrets; print(secrets.token_urlsafe(32))">
#   ADMIN_PASSWORD=your-password-here

# Start server
python -m uvicorn api.server:app --reload --host 0.0.0.0 --port 8000
```

✅ API running at `http://localhost:8000`
📚 Docs at `http://localhost:8000/docs`

### 2. Start the Web Dashboard

```bash
cd apps/web-dashboard

# Install dependencies (first time only)
npm install

# Start dev server
npm run dev
```

✅ Dashboard at `http://localhost:3000`

### 3. Login & Use

1. Open `http://localhost:3000`
2. Login: `admin` / (your password from .env)
3. Click "Create New Spec" to start!

---

## 🎯 Feature Tour

### Creating a Spec

1. Click **"Create New Spec"** button
2. Enter task description (e.g., "Add user authentication")
3. Select complexity: Simple / Standard / Complex
4. Click **"Create Spec"**
5. AI generates the spec in ~30 seconds

### Starting a Build

1. Select a spec from the list
2. Check **"Auto QA"** to run tests automatically
3. Click **"Start Build"**
4. Watch real-time progress bar update live
5. Switch to **"Terminal"** tab to see Claude working

### Using the Terminal

1. Select a spec
2. Click **"Terminal"** tab
3. Full bash terminal in `apps/backend/` directory
4. Run commands: `ls`, `python run.py --help`, etc.
5. Terminal is PTY - full color support, history, etc.

### Merging a Spec

1. Wait for build to complete
2. QA runs automatically (if enabled)
3. When status shows **"Approved"**
4. Click **"Merge to Main"**
5. Spec branch merged into your main branch

---

## 📱 UI Components

### Dashboard Layout

```
┌─────────────────────────────────────────────┐
│ Header: Create Spec | Refresh | Logout      │
├───────────────┬─────────────────────────────┤
│ Spec List     │ Spec Detail                 │
│               ├─────────────────────────────┤
│ • Spec 1 ✓    │ Tabs: [Overview] [Terminal]│
│ • Spec 2 ⟳    ├─────────────────────────────┤
│ • Spec 3      │ [Start Build] [Auto QA ✓]   │
│               ├─────────────────────────────┤
│               │ Progress: ████░░░░░ 70%      │
│               │ Current: Implementing X      │
│               ├─────────────────────────────┤
│               │ Spec content / Terminal     │
└───────────────┴─────────────────────────────┘
```

### Components Created

- **CreateSpecModal.tsx** - Spec creation wizard
- **BuildControls.tsx** - Start/Stop/Merge buttons
- **Terminal.tsx** - xterm.js terminal emulator
- **Dashboard.tsx** - Main UI with tabs

---

## 🔌 API Endpoints

### Authentication
- `POST /api/v1/auth/token` - Login

### Specs (Read)
- `GET /api/v1/specs` - List specs
- `GET /api/v1/specs/{id}` - Get details
- `GET /api/v1/specs/{id}/progress` - Get progress

### Builds (Write)
- `POST /api/v1/builds/create-spec` - Create spec
- `POST /api/v1/builds/start` - Start build
- `POST /api/v1/builds/stop/{id}` - Stop build
- `POST /api/v1/builds/merge/{id}` - Merge spec
- `GET /api/v1/builds/{id}/status` - Build status

### WebSockets
- `WS /ws/specs/{id}/progress` - Progress stream
- `WS /ws/terminal/{id}` - Terminal PTY

---

## 🧪 Testing the App

### Test Spec Creation

```bash
# Via UI
1. Click "Create New Spec"
2. Enter: "Add a hello world function"
3. Select: Simple
4. Click "Create Spec"
5. Should see new spec in list within 30s

# Via API
curl -X POST http://localhost:8000/api/v1/builds/create-spec \
  -H "Authorization: Bearer <your-token>" \
  -H "Content-Type: application/json" \
  -d '{"task_description": "Add hello world", "complexity": "simple"}'
```

### Test Build Control

```bash
# Via UI
1. Select a spec
2. Click "Start Build"
3. Watch progress bar update
4. Click "Terminal" tab to see output
5. Click "Stop Build" to stop

# Via API
curl -X POST http://localhost:8000/api/v1/builds/start \
  -H "Authorization: Bearer <your-token>" \
  -H "Content-Type: application/json" \
  -d '{"spec_id": "001-feature", "auto_qa": true}'
```

### Test Terminal

```bash
# Via UI
1. Select a spec
2. Click "Terminal" tab
3. Type: ls -la
4. Type: pwd
5. Should see backend directory

# Terminal runs in: apps/backend/
# Environment variable SPEC_ID is set
```

### Test Real-time Progress

```bash
# In one terminal, start a build via UI
# In another terminal, watch WebSocket messages:

wscat -c ws://localhost:8000/ws/specs/001-feature/progress

# Should see JSON updates every second:
{
  "type": "progress_update",
  "total_tasks": 10,
  "completed": 3,
  "progress_percent": 30.0,
  "current_task": "Implementing feature X"
}
```

---

## 🐛 Troubleshooting

### API won't start

**Error:** `ModuleNotFoundError: No module named 'fastapi'`
**Fix:** `cd web-api && pip install -r requirements.txt`

**Error:** `Address already in use`
**Fix:** Another process using port 8000. Run `lsof -ti:8000 | xargs kill -9`

### Dashboard won't load

**Error:** `npm ERR! Cannot find module`
**Fix:** `cd apps/web-dashboard && npm install`

**Error:** Blank white screen
**Fix:** Check browser console. Likely CORS or API connection issue.

### Can't login

**Error:** "Login failed"
**Fix:**
1. Check API is running: `curl http://localhost:8000/health`
2. Verify password in `web-api/.env` matches what you're typing
3. Check browser console for CORS errors

### WebSocket connection fails

**Error:** "WebSocket connection error"
**Fix:**
1. Ensure API server is running
2. Check `CORS_ORIGINS` in `web-api/.env` includes `http://localhost:3000`
3. Restart API server after changing `.env`

### Terminal not working

**Error:** Terminal shows but no prompt
**Fix:**
1. Check terminal WebSocket connected (green indicator)
2. Try typing anyway - prompt may not have rendered
3. Check API logs for errors

**Error:** Terminal commands don't work
**Fix:**
1. Terminal runs in `apps/backend/` - verify path exists
2. Check you have bash installed: `which bash`
3. Look at API server logs for PTY errors

### Builds don't start

**Error:** "Failed to start build"
**Fix:**
1. Verify `apps/backend/` exists and has `run.py`
2. Check backend dependencies installed: `cd apps/backend && pip install -r requirements.txt`
3. Ensure spec exists in `.xaheen/specs/`
4. Check API server logs for subprocess errors

---

## 📊 System Requirements

### Backend
- Python 3.12+
- Bash (for terminal)
- 2GB RAM minimum
- Linux or macOS (for PTY support)

### Frontend
- Node.js 18+
- Modern browser (Chrome, Firefox, Safari, Edge)
- 1GB RAM

### Network
- Ports 8000 (API) and 3000 (Dashboard) available
- WebSocket support enabled

---

## 🔒 Security Notes

### Development (Current Setup)
- ⚠️ Default password in `.env.example`
- ⚠️ No rate limiting
- ⚠️ No HTTPS
- ⚠️ CORS allows localhost

### Production Checklist
- [ ] Change `ADMIN_PASSWORD` to strong password
- [ ] Generate new `API_SECRET_KEY`
- [ ] Enable HTTPS (reverse proxy)
- [ ] Restrict CORS to production domain
- [ ] Add rate limiting middleware
- [ ] Enable firewall rules
- [ ] Set up monitoring/logging

---

## 📚 Documentation

- **Full Guide:** `WEB_APP_GUIDE.md`
- **API Docs:** `http://localhost:8000/docs` (Swagger UI)
- **API README:** `web-api/README.md`
- **Project README:** `README.md`

---

## 🎨 Customization

### Change API Port

```bash
# In web-api/.env
API_PORT=9000

# In apps/web-dashboard/src/api/client.ts
const API_BASE = 'http://localhost:9000';
```

### Change Theme

Edit `apps/web-dashboard/src/index.css` and Tailwind classes in components.

### Add More Tabs

1. Add tab to `Dashboard.tsx` in SpecDetailView
2. Create new component in `src/components/`
3. Import and render in tab content

---

## 🚢 Deployment

See `WEB_APP_GUIDE.md` for deployment instructions:
- Docker
- Gunicorn (production server)
- Nginx (reverse proxy)
- Cloud deployment (AWS, Vercel, etc.)

---

## ✅ Success!

If you've made it here, you should have:
- ✅ API server running on port 8000
- ✅ Web dashboard on port 3000
- ✅ Ability to create specs, start builds, use terminal
- ✅ Real-time progress updates working
- ✅ Full feature parity with Electron app (web version)

**Congratulations! 🎉**

You now have a full-featured web version of XAHEEN that you can access from any device with a browser.

---

## 🆘 Need Help?

1. Check API logs in terminal running `uvicorn`
2. Check browser console for frontend errors
3. Review `WEB_APP_GUIDE.md` for detailed docs
4. Check Swagger UI at `/docs` for API reference

**Happy coding! 🚀**
