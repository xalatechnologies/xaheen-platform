# XAHEEN

**Autonomous multi-agent coding framework that plans, builds, and validates software for you.**

![XAHEEN Kanban Board](.github/assets/Xaheen-Kanban.png)

[![Version](https://img.shields.io/badge/version-2.7.2-blue?style=flat-square)](https://github.com/xalatechnologies/Xala-PM-Agent/releases/latest)
[![License](https://img.shields.io/badge/license-AGPL--3.0-green?style=flat-square)](./agpl-3.0.txt)
[![Discord](https://img.shields.io/badge/Discord-Join%20Community-5865F2?style=flat-square&logo=discord&logoColor=white)](https://discord.gg/KCXaPBr4Dj)
[![CI](https://img.shields.io/github/actions/workflow/status/xalatechnologies/Xala-PM-Agent/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/xalatechnologies/Xala-PM-Agent/actions)

---

## Download

Get the latest pre-built release for your platform:

| Platform | Download | Notes |
|----------|----------|-------|
| **Windows** | [Xaheen-2.7.2.exe](https://github.com/xalatechnologies/Xala-PM-Agent/releases/latest) | Installer (NSIS) |
| **macOS (Apple Silicon)** | [Xaheen-2.7.2-arm64.dmg](https://github.com/xalatechnologies/Xala-PM-Agent/releases/latest) | M1/M2/M3 Macs |
| **macOS (Intel)** | [Xaheen-2.7.2-x64.dmg](https://github.com/xalatechnologies/Xala-PM-Agent/releases/latest) | Intel Macs |
| **Linux** | [Xaheen-2.7.2.AppImage](https://github.com/xalatechnologies/Xala-PM-Agent/releases/latest) | Universal |
| **Linux (Debian)** | [Xaheen-2.7.2.deb](https://github.com/xalatechnologies/Xala-PM-Agent/releases/latest) | Ubuntu/Debian |

> All releases include SHA256 checksums and VirusTotal scan results for security verification.

---

## Requirements

- **Claude Pro/Max subscription** - [Get one here](https://claude.ai/upgrade)
- **Claude Code CLI** - `npm install -g @anthropic-ai/claude-code`
- **Git repository** - Your project must be initialized as a git repo
- **Python 3.12+** - Required for the backend and Memory Layer

---

## Quick Start

1. **Download and install** the app for your platform
2. **Open your project** - Select a git repository folder
3. **Connect Claude** - The app will guide you through OAuth setup
4. **Create a task** - Describe what you want to build
5. **Watch it work** - Agents plan, code, and validate autonomously

---

## Features

| Feature | Description |
|---------|-------------|
| **Autonomous Tasks** | Describe your goal; agents handle planning, implementation, and validation |
| **Parallel Execution** | Run multiple builds simultaneously with up to 12 agent terminals |
| **Isolated Workspaces** | All changes happen in git worktrees - your main branch stays safe |
| **Self-Validating QA** | Built-in quality assurance loop catches issues before you review |
| **AI-Powered Merge** | Automatic conflict resolution when integrating back to main |
| **Memory Layer** | Agents retain insights across sessions for smarter builds |
| **Cross-Platform** | Native desktop apps for Windows, macOS, and Linux |
| **Auto-Updates** | App updates automatically when new versions are released |

---

## Interface

### Kanban Board
Visual task management from planning through completion. Create tasks and monitor agent progress in real-time.

### Agent Terminals
AI-powered terminals with one-click task context injection. Spawn multiple agents for parallel work.

![Agent Terminals](.github/assets/Xaheen-Agents-terminals.png)

### Roadmap
AI-assisted feature planning with competitor analysis and audience targeting.

![Roadmap](.github/assets/Xaheen-roadmap.png)

### Additional Features
- **Insights** - Chat interface for exploring your codebase
- **Ideation** - Discover improvements, performance issues, and vulnerabilities
- **Changelog** - Generate release notes from completed tasks

---

## Project Structure

```
Xaheen/
├── apps/
│   ├── backend/        # Python agents, specs, QA pipeline
│   ├── frontend/       # Electron desktop application
│   └── web-dashboard/  # Web UI (React + Vite)
├── web-api/            # Standalone FastAPI server
├── guides/             # Additional documentation
├── tests/              # Test suite
└── scripts/            # Build utilities
```

---

## CLI Usage

For headless operation, CI/CD integration, or terminal-only workflows:

```bash
cd apps/backend

# Create a spec interactively
python spec_runner.py --interactive

# Run autonomous build
python run.py --spec 001

# Review and merge
python run.py --spec 001 --review
python run.py --spec 001 --merge
```

See [guides/CLI-USAGE.md](guides/CLI-USAGE.md) for complete CLI documentation.

---

## Web App

**NEW:** Access XAHEEN from any browser with full feature parity to the desktop app.

```bash
# Quick start
./start-web-app.sh

# Then open http://localhost:3000
```

**Features:**
- ✅ Create specs via AI-powered wizard
- ✅ Start/stop builds with real-time progress
- ✅ Full PTY terminal in browser
- ✅ Merge approved specs
- ✅ Live WebSocket updates

**Architecture:**
- Standalone FastAPI server (`web-api/`)
- React dashboard (`apps/web-dashboard/`)
- Zero interference with existing backend
- Works alongside desktop app

**Documentation:**
- Quick start: [QUICK_START.md](QUICK_START.md)
- Complete setup: [WEB_APP_SETUP.md](WEB_APP_SETUP.md)
- Technical guide: [WEB_APP_GUIDE.md](WEB_APP_GUIDE.md)

---

## Configuration

Create `apps/backend/.env` from the example:

```bash
cp apps/backend/.env.example apps/backend/.env
```

| Variable | Required | Description |
|----------|----------|-------------|
| `CLAUDE_CODE_OAUTH_TOKEN` | Yes | OAuth token from `claude setup-token` |
| `GRAPHITI_ENABLED` | No | Enable Memory Layer for cross-session context |
| `AUTO_BUILD_MODEL` | No | Override the default Claude model |

---

## Building from Source

For contributors and development:

```bash
# Clone the repository
git clone https://github.com/xalatechnologies/Xala-PM-Agent.git
cd Xaheen

# Install all dependencies
npm run install:all

# Run in development mode
npm run dev

# Or build and run
npm start
```

**System requirements for building:**
- Node.js 24+
- Python 3.12+
- npm 10+

See [CONTRIBUTING.md](CONTRIBUTING.md) for detailed development setup.

---

## Security

XAHEEN uses a three-layer security model:

1. **OS Sandbox** - Bash commands run in isolation
2. **Filesystem Restrictions** - Operations limited to project directory
3. **Dynamic Command Allowlist** - Only approved commands based on detected project stack

All releases are:
- Scanned with VirusTotal before publishing
- Include SHA256 checksums for verification
- Code-signed where applicable (macOS)

---

## Available Scripts

| Command | Description |
|---------|-------------|
| `npm run install:all` | Install backend and frontend dependencies |
| `npm start` | Build and run the desktop app |
| `npm run dev` | Run in development mode with hot reload |
| `npm run package` | Package for current platform |
| `npm run package:mac` | Package for macOS |
| `npm run package:win` | Package for Windows |
| `npm run package:linux` | Package for Linux |
| `npm run lint` | Run linter |
| `npm test` | Run frontend tests |
| `npm run test:backend` | Run backend tests |

---

## Contributing

We welcome contributions! Please read [CONTRIBUTING.md](CONTRIBUTING.md) for:
- Development setup instructions
- Code style guidelines
- Testing requirements
- Pull request process

---

## Community

- **Discord** - [Join our community](https://discord.gg/KCXaPBr4Dj)
- **Issues** - [Report bugs or request features](https://github.com/xalatechnologies/Xala-PM-Agent/issues)
- **Discussions** - [Ask questions](https://github.com/xalatechnologies/Xala-PM-Agent/discussions)

---

## License

**AGPL-3.0** - GNU Affero General Public License v3.0

XAHEEN is free to use. If you modify and distribute it, or run it as a service, your code must also be open source under AGPL-3.0.

Commercial licensing available for closed-source use cases.
