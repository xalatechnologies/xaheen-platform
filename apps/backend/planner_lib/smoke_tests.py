"""
Smoke Test Script Generator

Generates project-specific smoke test scripts based on detected project type.
These scripts run before feature work to ensure baseline functionality.

Based on: docs/recommendations/mcp-lsp-testing.md
"""

import json
from pathlib import Path
from typing import Any


def detect_project_type(project_dir: Path) -> dict[str, Any]:
    """Detect project type from package files and structure."""
    result = {
        "type": "unknown",
        "framework": None,
        "package_manager": None,
        "has_tests": False,
        "test_command": None,
        "dev_command": None,
        "build_command": None,
        "lint_command": None,
    }
    
    # Check for Node.js project
    package_json = project_dir / "package.json"
    if package_json.exists():
        result["type"] = "node"
        
        # Determine package manager
        if (project_dir / "pnpm-lock.yaml").exists():
            result["package_manager"] = "pnpm"
        elif (project_dir / "yarn.lock").exists():
            result["package_manager"] = "yarn"
        else:
            result["package_manager"] = "npm"
        
        # Parse package.json for scripts
        try:
            with open(package_json) as f:
                pkg = json.load(f)
            
            scripts = pkg.get("scripts", {})
            deps = {**pkg.get("dependencies", {}), **pkg.get("devDependencies", {})}
            
            # Detect framework
            if "next" in deps:
                result["framework"] = "nextjs"
            elif "react" in deps:
                result["framework"] = "react"
            elif "vue" in deps:
                result["framework"] = "vue"
            elif "svelte" in deps or "@sveltejs/kit" in deps:
                result["framework"] = "svelte"
            elif "electron" in deps:
                result["framework"] = "electron"
            elif "express" in deps or "fastify" in deps or "koa" in deps:
                result["framework"] = "node-backend"
            elif "nestjs" in deps or "@nestjs/core" in deps:
                result["framework"] = "nestjs"
            
            # Detect test command
            if "test" in scripts:
                result["has_tests"] = True
                result["test_command"] = f"{result['package_manager']} test"
            elif "test:unit" in scripts:
                result["has_tests"] = True
                result["test_command"] = f"{result['package_manager']} run test:unit"
            
            # Detect dev command
            if "dev" in scripts:
                result["dev_command"] = f"{result['package_manager']} run dev"
            elif "start" in scripts:
                result["dev_command"] = f"{result['package_manager']} start"
            
            # Detect build command
            if "build" in scripts:
                result["build_command"] = f"{result['package_manager']} run build"
            
            # Detect lint command
            if "lint" in scripts:
                result["lint_command"] = f"{result['package_manager']} run lint"
            elif "eslint" in deps:
                result["lint_command"] = f"npx eslint ."
                
        except (json.JSONDecodeError, KeyError):
            pass
    
    # Check for Python project
    elif (project_dir / "pyproject.toml").exists() or (project_dir / "setup.py").exists():
        result["type"] = "python"
        
        # Check for virtual environment
        if (project_dir / ".venv").exists():
            result["package_manager"] = "venv"
        elif (project_dir / "poetry.lock").exists():
            result["package_manager"] = "poetry"
        else:
            result["package_manager"] = "pip"
        
        # Check for test frameworks
        if (project_dir / "tests").exists() or (project_dir / "test").exists():
            result["has_tests"] = True
            if (project_dir / "pytest.ini").exists() or (project_dir / "pyproject.toml").exists():
                result["test_command"] = "pytest"
            else:
                result["test_command"] = "python -m pytest"
        
        # Detect framework from imports
        pyproject = project_dir / "pyproject.toml"
        if pyproject.exists():
            content = pyproject.read_text()
            if "fastapi" in content.lower():
                result["framework"] = "fastapi"
            elif "django" in content.lower():
                result["framework"] = "django"
            elif "flask" in content.lower():
                result["framework"] = "flask"
        
        # Lint command
        if (project_dir / "ruff.toml").exists():
            result["lint_command"] = "ruff check ."
        else:
            result["lint_command"] = "ruff check . || python -m flake8"
    
    # Check for Go project
    elif (project_dir / "go.mod").exists():
        result["type"] = "go"
        result["package_manager"] = "go"
        result["test_command"] = "go test ./..."
        result["build_command"] = "go build ./..."
        result["lint_command"] = "golangci-lint run"
        if (project_dir / "cmd").exists() or list(project_dir.glob("*_test.go")):
            result["has_tests"] = True
    
    # Check for Rust project
    elif (project_dir / "Cargo.toml").exists():
        result["type"] = "rust"
        result["package_manager"] = "cargo"
        result["test_command"] = "cargo test"
        result["build_command"] = "cargo build"
        result["lint_command"] = "cargo clippy"
        result["has_tests"] = True
    
    return result


def generate_smoke_test_script(
    project_dir: Path,
    project_type: dict[str, Any] | None = None,
) -> str:
    """Generate a smoke test script for the project."""
    if project_type is None:
        project_type = detect_project_type(project_dir)
    
    script_lines = [
        "#!/bin/bash",
        "# Auto-generated smoke test script",
        "# Run this before starting feature work to ensure baseline functionality",
        "",
        "set -e  # Exit on first error",
        "",
        'echo "=== Smoke Test Starting ==="',
        f'echo "Project type: {project_type["type"]}"',
        f'echo "Framework: {project_type.get("framework", "N/A")}"',
        "",
    ]
    
    # Add type-specific checks
    if project_type["type"] == "node":
        pm = project_type["package_manager"] or "npm"
        
        script_lines.extend([
            "# Check Node.js environment",
            'echo "Checking Node.js..."',
            "node --version || { echo 'Node.js not found'; exit 1; }",
            "",
            "# Install dependencies if needed",
            'if [ ! -d "node_modules" ]; then',
            f'    echo "Installing dependencies..."',
            f"    {pm} install",
            "fi",
            "",
        ])
        
        if project_type["lint_command"]:
            script_lines.extend([
                "# Run linter",
                'echo "Running linter..."',
                f'{project_type["lint_command"]} || echo "Lint warnings found"',
                "",
            ])
        
        if project_type["build_command"]:
            script_lines.extend([
                "# Build project",
                'echo "Building project..."',
                f'{project_type["build_command"]}',
                "",
            ])
        
        if project_type["test_command"]:
            script_lines.extend([
                "# Run tests",
                'echo "Running tests..."',
                f'{project_type["test_command"]}',
                "",
            ])
        
        if project_type["framework"] == "nextjs":
            script_lines.extend([
                "# Next.js specific: check for build errors",
                'echo "Checking Next.js build..."',
                f"{pm} run build || {{ echo 'Next.js build failed'; exit 1; }}",
                "",
            ])
    
    elif project_type["type"] == "python":
        script_lines.extend([
            "# Check Python environment",
            'echo "Checking Python..."',
            "python3 --version || { echo 'Python not found'; exit 1; }",
            "",
            "# Activate virtual environment if exists",
            'if [ -d ".venv" ]; then',
            '    source .venv/bin/activate',
            "fi",
            "",
        ])
        
        if project_type["lint_command"]:
            script_lines.extend([
                "# Run linter",
                'echo "Running linter..."',
                f'{project_type["lint_command"]} || echo "Lint warnings found"',
                "",
            ])
        
        if project_type["test_command"]:
            script_lines.extend([
                "# Run tests",
                'echo "Running tests..."',
                f'{project_type["test_command"]}',
                "",
            ])
    
    elif project_type["type"] == "go":
        script_lines.extend([
            "# Check Go environment",
            'echo "Checking Go..."',
            "go version || { echo 'Go not found'; exit 1; }",
            "",
            "# Run tests",
            'echo "Running tests..."',
            "go test ./...",
            "",
            "# Build",
            'echo "Building..."',
            "go build ./...",
            "",
        ])
    
    elif project_type["type"] == "rust":
        script_lines.extend([
            "# Check Rust environment",
            'echo "Checking Rust..."',
            "cargo --version || { echo 'Cargo not found'; exit 1; }",
            "",
            "# Run tests",
            'echo "Running tests..."',
            "cargo test",
            "",
            "# Check build",
            'echo "Checking build..."',
            "cargo check",
            "",
        ])
    
    else:
        script_lines.extend([
            "# Unknown project type - add manual checks here",
            'echo "Unknown project type. Please add appropriate smoke tests."',
            "",
        ])
    
    script_lines.extend([
        'echo ""',
        'echo "=== Smoke Test Complete ==="',
        'echo "All checks passed. Ready for feature work."',
    ])
    
    return "\n".join(script_lines)


def generate_test_commands_json(
    project_dir: Path,
    project_type: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Generate test_commands.json artifact."""
    if project_type is None:
        project_type = detect_project_type(project_dir)
    
    return {
        "project_type": project_type["type"],
        "framework": project_type.get("framework"),
        "package_manager": project_type.get("package_manager"),
        "commands": {
            "unit_test": project_type.get("test_command"),
            "lint": project_type.get("lint_command"),
            "build": project_type.get("build_command"),
            "dev": project_type.get("dev_command"),
            "e2e": None,  # To be filled in by user/agent
            "smoke_test": "./scripts/smoke_test.sh",
        },
        "detected_at": __import__("datetime").datetime.now().isoformat(),
    }


def save_smoke_test_script(project_dir: Path, content: str) -> Path:
    """Save smoke test script to project."""
    scripts_dir = project_dir / "scripts"
    scripts_dir.mkdir(parents=True, exist_ok=True)
    
    script_path = scripts_dir / "smoke_test.sh"
    script_path.write_text(content)
    script_path.chmod(0o755)  # Make executable
    
    print(f"Smoke test script saved to: {script_path}")
    return script_path


def save_test_commands_json(project_dir: Path, commands: dict[str, Any]) -> Path:
    """Save test_commands.json to .xaheen directory."""
    auto_claude_dir = project_dir / ".xaheen"
    auto_claude_dir.mkdir(parents=True, exist_ok=True)
    
    output_path = auto_claude_dir / "test_commands.json"
    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(commands, f, indent=2, ensure_ascii=False)
    
    print(f"Test commands saved to: {output_path}")
    return output_path


def run_smoke_test_harness(
    project_dir: Path,
    on_start: bool = True,
    verbose: bool = False,
) -> dict[str, Any]:
    """
    Run smoke tests as a harness at session start.
    
    This is called at the beginning of agent sessions to ensure
    baseline functionality before starting feature work.
    
    Args:
        project_dir: Project root directory
        on_start: Whether this is a session start (vs manual run)
        verbose: Show detailed output
        
    Returns:
        Dict with status, passed tests, failed tests, and output
    """
    import subprocess
    import datetime
    
    result = {
        "ran_at": datetime.datetime.now().isoformat(),
        "on_session_start": on_start,
        "passed": False,
        "tests_run": [],
        "failures": [],
        "output": "",
        "skipped": False,
        "skip_reason": None,
    }
    
    # Check if smoke test script exists
    smoke_script = project_dir / "scripts" / "smoke_test.sh"
    if not smoke_script.exists():
        result["skipped"] = True
        result["skip_reason"] = "No smoke_test.sh found"
        if verbose:
            print(f"Smoke test skipped: {result['skip_reason']}")
        return result
    
    # Check for test_commands.json for additional context
    test_commands_file = project_dir / ".xaheen" / "test_commands.json"
    test_commands = None
    if test_commands_file.exists():
        try:
            with open(test_commands_file) as f:
                test_commands = json.load(f)
        except json.JSONDecodeError:
            pass
    
    if verbose:
        print("=== Running Smoke Test Harness ===")
        print(f"Script: {smoke_script}")
    
    # Run the smoke test script
    try:
        proc = subprocess.run(
            ["bash", str(smoke_script)],
            cwd=project_dir,
            capture_output=True,
            text=True,
            timeout=300,  # 5 minute timeout
        )
        
        result["output"] = proc.stdout + proc.stderr
        result["passed"] = proc.returncode == 0
        
        # Parse output for test results
        for line in proc.stdout.split("\n"):
            if "Running" in line or "Checking" in line:
                result["tests_run"].append(line.strip())
            if "failed" in line.lower() or "error" in line.lower():
                result["failures"].append(line.strip())
        
        if verbose:
            if result["passed"]:
                print("✓ Smoke tests passed")
            else:
                print("✗ Smoke tests failed")
                for failure in result["failures"]:
                    print(f"  - {failure}")
                    
    except subprocess.TimeoutExpired:
        result["passed"] = False
        result["failures"].append("Smoke test timed out after 5 minutes")
        result["output"] = "TIMEOUT"
        
    except Exception as e:
        result["passed"] = False
        result["failures"].append(f"Smoke test error: {str(e)}")
        result["output"] = str(e)
    
    # Save result to .xaheen for agent reference
    result_file = project_dir / ".xaheen" / "smoke_test_result.json"
    result_file.parent.mkdir(parents=True, exist_ok=True)
    with open(result_file, "w", encoding="utf-8") as f:
        json.dump(result, f, indent=2, ensure_ascii=False)
    
    return result


def should_run_smoke_tests(project_dir: Path, force: bool = False) -> bool:
    """
    Determine if smoke tests should run.
    
    Conditions:
    - smoke_test.sh exists
    - Haven't run in the last hour (unless forced)
    - Not explicitly disabled
    """
    import datetime
    
    smoke_script = project_dir / "scripts" / "smoke_test.sh"
    if not smoke_script.exists():
        return False
    
    if force:
        return True
    
    # Check if disabled via .xaheen/config.json
    config_file = project_dir / ".xaheen" / "config.json"
    if config_file.exists():
        try:
            with open(config_file) as f:
                config = json.load(f)
            if config.get("smoke_tests_disabled", False):
                return False
        except json.JSONDecodeError:
            pass
    
    # Check last run time
    result_file = project_dir / ".xaheen" / "smoke_test_result.json"
    if result_file.exists():
        try:
            with open(result_file) as f:
                last_result = json.load(f)
            last_run = datetime.datetime.fromisoformat(last_result["ran_at"])
            if datetime.datetime.now() - last_run < datetime.timedelta(hours=1):
                return False  # Ran recently, skip
        except (json.JSONDecodeError, KeyError, ValueError):
            pass
    
    return True


def get_smoke_test_status(project_dir: Path) -> dict[str, Any] | None:
    """Get the last smoke test result if available."""
    result_file = project_dir / ".xaheen" / "smoke_test_result.json"
    if result_file.exists():
        try:
            with open(result_file) as f:
                return json.load(f)
        except json.JSONDecodeError:
            return None
    return None
