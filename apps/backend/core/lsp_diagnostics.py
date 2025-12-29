"""
LSP Diagnostics Tool
====================

Provides diagnostics retrieval for TypeScript and Python projects.
Uses internal tool wrapper approach (simpler than MCP-based LSP server).

Supported:
- TypeScript/JavaScript: tsc --noEmit, eslint
- Python: ruff, pyright, mypy

Environment Variables:
    LSP_DIAGNOSTICS_ENABLED: Set to "true" to enable (default: true)
    LSP_DIAGNOSTICS_TIMEOUT: Timeout in seconds (default: 60)
"""

import json
import logging
import os
import subprocess
from dataclasses import dataclass, field
from enum import Enum
from pathlib import Path
from typing import Any

logger = logging.getLogger(__name__)


class DiagnosticSeverity(str, Enum):
    """Diagnostic severity levels (LSP-compatible)."""
    ERROR = "error"
    WARNING = "warning"
    INFO = "info"
    HINT = "hint"


@dataclass
class Diagnostic:
    """A single diagnostic message."""
    file: str
    line: int
    column: int
    severity: DiagnosticSeverity
    message: str
    source: str  # e.g., "tsc", "eslint", "ruff"
    code: str | None = None
    
    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {
            "file": self.file,
            "line": self.line,
            "column": self.column,
            "severity": self.severity.value,
            "message": self.message,
            "source": self.source,
            "code": self.code,
        }


@dataclass
class DiagnosticsResult:
    """Result of diagnostics check."""
    success: bool
    diagnostics: list[Diagnostic] = field(default_factory=list)
    error_count: int = 0
    warning_count: int = 0
    tools_run: list[str] = field(default_factory=list)
    error: str | None = None
    
    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {
            "success": self.success,
            "diagnostics": [d.to_dict() for d in self.diagnostics],
            "error_count": self.error_count,
            "warning_count": self.warning_count,
            "tools_run": self.tools_run,
            "error": self.error,
        }


def is_diagnostics_enabled() -> bool:
    """Check if LSP diagnostics is enabled."""
    return os.getenv("LSP_DIAGNOSTICS_ENABLED", "true").lower() == "true"


def get_diagnostics_timeout() -> int:
    """Get diagnostics timeout in seconds."""
    return int(os.getenv("LSP_DIAGNOSTICS_TIMEOUT", "60"))


def detect_project_language(project_dir: Path) -> list[str]:
    """
    Detect project languages from configuration files.
    
    Returns:
        List of detected languages: ["typescript", "python", etc.]
    """
    languages = []
    
    # TypeScript/JavaScript
    if (project_dir / "tsconfig.json").exists():
        languages.append("typescript")
    elif (project_dir / "package.json").exists():
        languages.append("javascript")
    
    # Python
    if (project_dir / "pyproject.toml").exists() or \
       (project_dir / "setup.py").exists() or \
       (project_dir / "requirements.txt").exists():
        languages.append("python")
    
    return languages


def run_typescript_diagnostics(project_dir: Path, timeout: int) -> list[Diagnostic]:
    """Run TypeScript compiler diagnostics."""
    diagnostics = []
    
    # Check if tsc is available
    tsc_path = project_dir / "node_modules" / ".bin" / "tsc"
    if not tsc_path.exists():
        # Try global tsc
        tsc_cmd = "tsc"
    else:
        tsc_cmd = str(tsc_path)
    
    try:
        result = subprocess.run(
            [tsc_cmd, "--noEmit", "--pretty", "false"],
            cwd=project_dir,
            capture_output=True,
            text=True,
            timeout=timeout,
        )
        
        # Parse tsc output: file(line,col): error TS1234: message
        for line in result.stdout.split("\n") + result.stderr.split("\n"):
            if not line.strip():
                continue
            
            # Parse format: src/file.ts(10,5): error TS2345: Argument...
            import re
            match = re.match(r"(.+)\((\d+),(\d+)\):\s*(error|warning)\s*(TS\d+):\s*(.+)", line)
            if match:
                file_path, line_num, col, severity, code, message = match.groups()
                diagnostics.append(Diagnostic(
                    file=file_path,
                    line=int(line_num),
                    column=int(col),
                    severity=DiagnosticSeverity.ERROR if severity == "error" else DiagnosticSeverity.WARNING,
                    message=message,
                    source="tsc",
                    code=code,
                ))
                
    except subprocess.TimeoutExpired:
        logger.warning("TypeScript diagnostics timed out")
    except FileNotFoundError:
        logger.debug("tsc not found, skipping TypeScript diagnostics")
    except Exception as e:
        logger.error(f"TypeScript diagnostics failed: {e}")
    
    return diagnostics


def run_eslint_diagnostics(project_dir: Path, timeout: int) -> list[Diagnostic]:
    """Run ESLint diagnostics."""
    diagnostics = []
    
    eslint_path = project_dir / "node_modules" / ".bin" / "eslint"
    if not eslint_path.exists():
        return diagnostics
    
    try:
        result = subprocess.run(
            [str(eslint_path), ".", "--format", "json", "--max-warnings", "0"],
            cwd=project_dir,
            capture_output=True,
            text=True,
            timeout=timeout,
        )
        
        # Parse JSON output
        try:
            data = json.loads(result.stdout)
            for file_result in data:
                file_path = file_result.get("filePath", "")
                # Make path relative
                if file_path.startswith(str(project_dir)):
                    file_path = file_path[len(str(project_dir)) + 1:]
                
                for msg in file_result.get("messages", []):
                    severity = DiagnosticSeverity.ERROR if msg.get("severity") == 2 else DiagnosticSeverity.WARNING
                    diagnostics.append(Diagnostic(
                        file=file_path,
                        line=msg.get("line", 1),
                        column=msg.get("column", 1),
                        severity=severity,
                        message=msg.get("message", ""),
                        source="eslint",
                        code=msg.get("ruleId"),
                    ))
        except json.JSONDecodeError:
            pass
            
    except subprocess.TimeoutExpired:
        logger.warning("ESLint diagnostics timed out")
    except Exception as e:
        logger.error(f"ESLint diagnostics failed: {e}")
    
    return diagnostics


def run_python_ruff_diagnostics(project_dir: Path, timeout: int) -> list[Diagnostic]:
    """Run Ruff linter diagnostics."""
    diagnostics = []
    
    try:
        result = subprocess.run(
            ["ruff", "check", ".", "--output-format", "json"],
            cwd=project_dir,
            capture_output=True,
            text=True,
            timeout=timeout,
        )
        
        try:
            data = json.loads(result.stdout)
            for item in data:
                diagnostics.append(Diagnostic(
                    file=item.get("filename", ""),
                    line=item.get("location", {}).get("row", 1),
                    column=item.get("location", {}).get("column", 1),
                    severity=DiagnosticSeverity.ERROR if item.get("fix") is None else DiagnosticSeverity.WARNING,
                    message=item.get("message", ""),
                    source="ruff",
                    code=item.get("code"),
                ))
        except json.JSONDecodeError:
            pass
            
    except subprocess.TimeoutExpired:
        logger.warning("Ruff diagnostics timed out")
    except FileNotFoundError:
        logger.debug("ruff not found, skipping Python ruff diagnostics")
    except Exception as e:
        logger.error(f"Ruff diagnostics failed: {e}")
    
    return diagnostics


def run_python_pyright_diagnostics(project_dir: Path, timeout: int) -> list[Diagnostic]:
    """Run Pyright type checker diagnostics."""
    diagnostics = []
    
    try:
        result = subprocess.run(
            ["pyright", "--outputjson"],
            cwd=project_dir,
            capture_output=True,
            text=True,
            timeout=timeout,
        )
        
        try:
            data = json.loads(result.stdout)
            for diag in data.get("generalDiagnostics", []):
                severity_map = {
                    "error": DiagnosticSeverity.ERROR,
                    "warning": DiagnosticSeverity.WARNING,
                    "information": DiagnosticSeverity.INFO,
                }
                diagnostics.append(Diagnostic(
                    file=diag.get("file", ""),
                    line=diag.get("range", {}).get("start", {}).get("line", 0) + 1,
                    column=diag.get("range", {}).get("start", {}).get("character", 0) + 1,
                    severity=severity_map.get(diag.get("severity", "error"), DiagnosticSeverity.ERROR),
                    message=diag.get("message", ""),
                    source="pyright",
                    code=diag.get("rule"),
                ))
        except json.JSONDecodeError:
            pass
            
    except subprocess.TimeoutExpired:
        logger.warning("Pyright diagnostics timed out")
    except FileNotFoundError:
        logger.debug("pyright not found, skipping Python type checking")
    except Exception as e:
        logger.error(f"Pyright diagnostics failed: {e}")
    
    return diagnostics


def get_diagnostics(
    project_dir: Path,
    languages: list[str] | None = None,
    files: list[str] | None = None,
) -> DiagnosticsResult:
    """
    Get diagnostics for a project.
    
    Args:
        project_dir: Project root directory
        languages: Languages to check (auto-detected if None)
        files: Specific files to check (all if None)
        
    Returns:
        DiagnosticsResult with all diagnostics
    """
    if not is_diagnostics_enabled():
        return DiagnosticsResult(
            success=True,
            error="Diagnostics disabled via LSP_DIAGNOSTICS_ENABLED=false",
        )
    
    project_dir = Path(project_dir)
    if not project_dir.exists():
        return DiagnosticsResult(
            success=False,
            error=f"Project directory not found: {project_dir}",
        )
    
    # Auto-detect languages if not specified
    if languages is None:
        languages = detect_project_language(project_dir)
    
    if not languages:
        return DiagnosticsResult(
            success=True,
            error="No supported languages detected",
        )
    
    timeout = get_diagnostics_timeout()
    all_diagnostics = []
    tools_run = []
    
    # Run language-specific diagnostics
    if "typescript" in languages:
        all_diagnostics.extend(run_typescript_diagnostics(project_dir, timeout))
        tools_run.append("tsc")
        all_diagnostics.extend(run_eslint_diagnostics(project_dir, timeout))
        if any(d.source == "eslint" for d in all_diagnostics):
            tools_run.append("eslint")
    
    if "javascript" in languages:
        all_diagnostics.extend(run_eslint_diagnostics(project_dir, timeout))
        if any(d.source == "eslint" for d in all_diagnostics):
            tools_run.append("eslint")
    
    if "python" in languages:
        all_diagnostics.extend(run_python_ruff_diagnostics(project_dir, timeout))
        if any(d.source == "ruff" for d in all_diagnostics):
            tools_run.append("ruff")
        all_diagnostics.extend(run_python_pyright_diagnostics(project_dir, timeout))
        if any(d.source == "pyright" for d in all_diagnostics):
            tools_run.append("pyright")
    
    # Filter by files if specified
    if files:
        all_diagnostics = [d for d in all_diagnostics if d.file in files]
    
    # Count errors and warnings
    error_count = sum(1 for d in all_diagnostics if d.severity == DiagnosticSeverity.ERROR)
    warning_count = sum(1 for d in all_diagnostics if d.severity == DiagnosticSeverity.WARNING)
    
    return DiagnosticsResult(
        success=True,
        diagnostics=all_diagnostics,
        error_count=error_count,
        warning_count=warning_count,
        tools_run=list(set(tools_run)),
    )


def format_diagnostics_for_prompt(result: DiagnosticsResult, max_items: int = 20) -> str:
    """
    Format diagnostics result for inclusion in agent prompts.
    
    Args:
        result: DiagnosticsResult from get_diagnostics
        max_items: Maximum number of diagnostics to include
        
    Returns:
        Formatted string for prompt injection
    """
    if not result.success:
        return f"Diagnostics check failed: {result.error}"
    
    if not result.diagnostics:
        return f"No diagnostics issues found. Tools run: {', '.join(result.tools_run)}"
    
    lines = [
        f"## Diagnostics Summary",
        f"",
        f"**Errors**: {result.error_count} | **Warnings**: {result.warning_count}",
        f"**Tools**: {', '.join(result.tools_run)}",
        f"",
    ]
    
    # Group by file
    by_file: dict[str, list[Diagnostic]] = {}
    for d in result.diagnostics[:max_items]:
        if d.file not in by_file:
            by_file[d.file] = []
        by_file[d.file].append(d)
    
    for file_path, diags in by_file.items():
        lines.append(f"### {file_path}")
        for d in diags:
            icon = "❌" if d.severity == DiagnosticSeverity.ERROR else "⚠️"
            code_str = f" [{d.code}]" if d.code else ""
            lines.append(f"- {icon} Line {d.line}: {d.message}{code_str}")
        lines.append("")
    
    if len(result.diagnostics) > max_items:
        lines.append(f"*...and {len(result.diagnostics) - max_items} more issues*")
    
    return "\n".join(lines)


def save_diagnostics_report(project_dir: Path, result: DiagnosticsResult) -> Path:
    """Save diagnostics report to .xaheen directory."""
    output_dir = project_dir / ".xaheen"
    output_dir.mkdir(parents=True, exist_ok=True)
    
    output_path = output_dir / "diagnostics_report.json"
    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(result.to_dict(), f, indent=2, ensure_ascii=False)
    
    return output_path
