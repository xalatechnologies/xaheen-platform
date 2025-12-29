# XAHEEN Web API

Standalone read-only API for monitoring XAHEEN specs and builds.

## Features

- **Read-only monitoring** - No changes to existing Electron/backend code
- **Real-time updates** - WebSocket streaming of build progress
- **JWT authentication** - Secure token-based auth
- **Automatic OpenAPI docs** - Interactive API documentation at `/docs`
- **CORS support** - Configure allowed origins for web dashboard

## Quick Start

### 1. Install Dependencies

```bash
cd web-api
pip install -r requirements.txt
```

### 2. Configure Environment

```bash
cp .env.example .env
```

Edit `.env` and configure:

- `AUTO_CLAUDE_DIR` - Path to your project's `.xaheen/specs` directory
- `API_SECRET_KEY` - Generate with: `python -c "import secrets; print(secrets.token_urlsafe(32))"`
- `ADMIN_PASSWORD` - Set a secure password

### 3. Run Server

```bash
# Method 1: Using uvicorn directly
python -m uvicorn api.server:app --reload --host 0.0.0.0 --port 8000

# Method 2: Run server.py
python -m api.server
```

Server will start on `http://localhost:8000`

### 4. Test API

Visit `http://localhost:8000/docs` for interactive API documentation.

Or test with curl:

```bash
# Get auth token
curl -X POST "http://localhost:8000/api/v1/auth/token" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "username=admin&password=YOUR_PASSWORD"

# List specs (replace TOKEN with actual token)
curl "http://localhost:8000/api/v1/specs" \
  -H "Authorization: Bearer TOKEN"
```

## API Endpoints

### Authentication

- `POST /api/v1/auth/token` - Get JWT access token

### Specs

- `GET /api/v1/specs` - List all specs with status
- `GET /api/v1/specs/{spec_id}` - Get spec details
- `GET /api/v1/specs/{spec_id}/progress` - Get implementation progress

### WebSocket

- `WS /ws/specs/{spec_id}/progress` - Real-time progress stream

### Health & Docs

- `GET /health` - Health check
- `GET /docs` - Swagger UI documentation
- `GET /redoc` - ReDoc documentation

## Authentication

The API uses JWT bearer tokens. To authenticate:

1. Get token: `POST /api/v1/auth/token` with username and password
2. Use token in requests: `Authorization: Bearer <token>`

Default credentials (change in production):
- Username: `admin`
- Password: Set in `.env` as `ADMIN_PASSWORD`

## WebSocket Usage

Connect to WebSocket for real-time progress updates:

```javascript
const ws = new WebSocket('ws://localhost:8000/ws/specs/001-feature/progress');

ws.onmessage = (event) => {
  const data = JSON.parse(event.data);
  console.log('Progress:', data.progress_percent);
  console.log('Current task:', data.current_task);
};
```

## Security Considerations

⚠️ **IMPORTANT FOR PRODUCTION:**

1. **Change default credentials** - Set strong `ADMIN_PASSWORD` in `.env`
2. **Use secure secret key** - Generate with `secrets.token_urlsafe(32)`
3. **Configure CORS** - Only allow your dashboard origin
4. **Use HTTPS** - Deploy behind reverse proxy with SSL
5. **Add rate limiting** - Consider adding rate limiting middleware

## Directory Structure

```
web-api/
├── api/
│   ├── __init__.py
│   ├── server.py          # FastAPI application
│   ├── auth.py            # JWT authentication
│   ├── routes/
│   │   ├── __init__.py
│   │   ├── specs.py       # Specs endpoints
│   │   └── websocket.py   # WebSocket progress
│   └── utils/
│       ├── __init__.py
│       └── file_reader.py # Read .xaheen/ files
├── requirements.txt
├── .env.example
└── README.md
```

## Deployment

### Development

```bash
python -m uvicorn api.server:app --reload --host 0.0.0.0 --port 8000
```

### Production (with Gunicorn)

```bash
pip install gunicorn
gunicorn api.server:app -w 4 -k uvicorn.workers.UvicornWorker --bind 0.0.0.0:8000
```

### Docker

Create `Dockerfile`:

```dockerfile
FROM python:3.12-slim

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY api/ ./api/
ENV AUTO_CLAUDE_DIR=/data/.xaheen/specs

CMD ["uvicorn", "api.server:app", "--host", "0.0.0.0", "--port", "8000"]
```

Run:

```bash
docker build -t xala-pm-api .
docker run -p 8000:8000 -v /path/to/.xaheen:/data/.xaheen xala-pm-api
```

## Troubleshooting

### "Spec directory not found"

- Check `AUTO_CLAUDE_DIR` in `.env` points to correct path
- Path can be absolute or relative to `web-api/` directory
- Example: `AUTO_CLAUDE_DIR=../.xaheen/specs`

### CORS errors in browser

- Add your web dashboard URL to `CORS_ORIGINS` in `.env`
- Restart the server after changing `.env`

### WebSocket connection fails

- Ensure server is running
- Check firewall/network settings
- WebSocket URL should be `ws://` (not `http://`)

## License

Same as XAHEEN project.
