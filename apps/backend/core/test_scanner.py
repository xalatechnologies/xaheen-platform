"""
Test Scanner Service
====================

Scans codebase for test files and extracts test cases.
Supports: Jest, Vitest, Pytest, Go tests
"""

import json
import os
import re
import subprocess
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any


@dataclass
class TestCase:
    """A discovered test case."""
    id: str
    name: str
    description: str
    file: str
    line: int
    suite: str
    status: str = "pending"
    
    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "description": self.description,
            "file": self.file,
            "line": self.line,
            "suite": self.suite,
            "status": self.status,
            "linkedStories": [],
        }


@dataclass
class TestSuite:
    """A test suite (file or directory)."""
    id: str
    name: str
    file: str
    tests: list[TestCase] = field(default_factory=list)
    
    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "file": self.file,
            "tests": [t.to_dict() for t in self.tests],
            "expanded": True,
        }


def scan_jest_vitest_tests(project_dir: Path) -> list[TestSuite]:
    """Scan for Jest/Vitest test files."""
    suites: dict[str, TestSuite] = {}
    test_patterns = ["**/*.test.ts", "**/*.test.tsx", "**/*.test.js", "**/*.test.jsx", "**/*.spec.ts", "**/*.spec.tsx"]
    
    for pattern in test_patterns:
        for test_file in project_dir.glob(pattern):
            if "node_modules" in str(test_file) or ".venv" in str(test_file):
                continue
            
            relative_path = str(test_file.relative_to(project_dir))
            suite_name = test_file.parent.name or "root"
            
            if suite_name not in suites:
                suites[suite_name] = TestSuite(
                    id=f"suite-{suite_name}",
                    name=suite_name,
                    file=str(test_file.parent.relative_to(project_dir)),
                )
            
            try:
                content = test_file.read_text(encoding="utf-8")
                tests = extract_js_tests(content, relative_path, suite_name)
                suites[suite_name].tests.extend(tests)
            except Exception:
                pass
    
    return list(suites.values())


def extract_js_tests(content: str, file_path: str, suite_name: str) -> list[TestCase]:
    """Extract test cases from JS/TS test file."""
    tests = []
    lines = content.split("\n")
    
    # Match: it('...'), test('...'), it("..."), test("...")
    patterns = [
        r"(?:it|test)\s*\(\s*['\"](.+?)['\"]",
        r"(?:it|test)\s*\(\s*`(.+?)`",
    ]
    
    for line_num, line in enumerate(lines, 1):
        for pattern in patterns:
            match = re.search(pattern, line)
            if match:
                test_name = match.group(1)
                test_id = f"{file_path}:{line_num}"
                tests.append(TestCase(
                    id=test_id,
                    name=test_name,
                    description=f"Test in {file_path}",
                    file=file_path,
                    line=line_num,
                    suite=suite_name,
                ))
                break
    
    return tests


def scan_pytest_tests(project_dir: Path) -> list[TestSuite]:
    """Scan for Pytest test files."""
    suites: dict[str, TestSuite] = {}
    
    for test_file in project_dir.glob("**/test_*.py"):
        if ".venv" in str(test_file) or "node_modules" in str(test_file):
            continue
        
        relative_path = str(test_file.relative_to(project_dir))
        suite_name = test_file.parent.name or "root"
        
        if suite_name not in suites:
            suites[suite_name] = TestSuite(
                id=f"suite-{suite_name}",
                name=suite_name,
                file=str(test_file.parent.relative_to(project_dir)),
            )
        
        try:
            content = test_file.read_text(encoding="utf-8")
            tests = extract_python_tests(content, relative_path, suite_name)
            suites[suite_name].tests.extend(tests)
        except Exception:
            pass
    
    # Also check tests/ directory with *_test.py pattern
    for test_file in project_dir.glob("**/*_test.py"):
        if ".venv" in str(test_file) or "node_modules" in str(test_file):
            continue
        
        relative_path = str(test_file.relative_to(project_dir))
        suite_name = test_file.parent.name or "root"
        
        if suite_name not in suites:
            suites[suite_name] = TestSuite(
                id=f"suite-{suite_name}",
                name=suite_name,
                file=str(test_file.parent.relative_to(project_dir)),
            )
        
        try:
            content = test_file.read_text(encoding="utf-8")
            tests = extract_python_tests(content, relative_path, suite_name)
            suites[suite_name].tests.extend(tests)
        except Exception:
            pass
    
    return list(suites.values())


def extract_python_tests(content: str, file_path: str, suite_name: str) -> list[TestCase]:
    """Extract test cases from Python test file."""
    tests = []
    lines = content.split("\n")
    
    # Match: def test_..., async def test_...
    pattern = r"(?:async\s+)?def\s+(test_\w+)\s*\("
    
    for line_num, line in enumerate(lines, 1):
        match = re.search(pattern, line)
        if match:
            test_name = match.group(1)
            # Convert test_something_works to "Something works"
            readable_name = test_name.replace("test_", "").replace("_", " ").capitalize()
            test_id = f"{file_path}:{line_num}"
            tests.append(TestCase(
                id=test_id,
                name=readable_name,
                description=f"Test in {file_path}",
                file=file_path,
                line=line_num,
                suite=suite_name,
            ))
    
    return tests


def scan_go_tests(project_dir: Path) -> list[TestSuite]:
    """Scan for Go test files."""
    suites: dict[str, TestSuite] = {}
    
    for test_file in project_dir.glob("**/*_test.go"):
        relative_path = str(test_file.relative_to(project_dir))
        suite_name = test_file.parent.name or "root"
        
        if suite_name not in suites:
            suites[suite_name] = TestSuite(
                id=f"suite-{suite_name}",
                name=suite_name,
                file=str(test_file.parent.relative_to(project_dir)),
            )
        
        try:
            content = test_file.read_text(encoding="utf-8")
            tests = extract_go_tests(content, relative_path, suite_name)
            suites[suite_name].tests.extend(tests)
        except Exception:
            pass
    
    return list(suites.values())


def extract_go_tests(content: str, file_path: str, suite_name: str) -> list[TestCase]:
    """Extract test cases from Go test file."""
    tests = []
    lines = content.split("\n")
    
    # Match: func Test...(t *testing.T)
    pattern = r"func\s+(Test\w+)\s*\("
    
    for line_num, line in enumerate(lines, 1):
        match = re.search(pattern, line)
        if match:
            test_name = match.group(1)
            test_id = f"{file_path}:{line_num}"
            tests.append(TestCase(
                id=test_id,
                name=test_name,
                description=f"Test in {file_path}",
                file=file_path,
                line=line_num,
                suite=suite_name,
            ))
    
    return tests


def scan_all_tests(project_dir: str | Path) -> list[TestSuite]:
    """
    Scan project for all test files.
    
    Args:
        project_dir: Root directory of the project
        
    Returns:
        List of TestSuite objects with discovered tests
    """
    project_dir = Path(project_dir)
    all_suites: list[TestSuite] = []
    
    # Scan for different test frameworks
    all_suites.extend(scan_jest_vitest_tests(project_dir))
    all_suites.extend(scan_pytest_tests(project_dir))
    all_suites.extend(scan_go_tests(project_dir))
    
    # Deduplicate suites by name
    seen_names: set[str] = set()
    unique_suites: list[TestSuite] = []
    for suite in all_suites:
        if suite.name not in seen_names:
            seen_names.add(suite.name)
            unique_suites.append(suite)
        else:
            # Merge tests into existing suite
            for existing in unique_suites:
                if existing.name == suite.name:
                    existing.tests.extend(suite.tests)
                    break
    
    return unique_suites


def scan_tests_to_json(project_dir: str | Path) -> str:
    """Scan tests and return as JSON string."""
    suites = scan_all_tests(project_dir)
    return json.dumps([s.to_dict() for s in suites], indent=2)


def save_test_discovery(project_dir: str | Path) -> Path:
    """Scan tests and save to .xaheen/discovered_tests.json."""
    project_dir = Path(project_dir)
    suites = scan_all_tests(project_dir)
    
    output_dir = project_dir / ".xaheen"
    output_dir.mkdir(parents=True, exist_ok=True)
    
    output_path = output_dir / "discovered_tests.json"
    with open(output_path, "w", encoding="utf-8") as f:
        json.dump([s.to_dict() for s in suites], f, indent=2)
    
    return output_path


if __name__ == "__main__":
    import sys
    if len(sys.argv) > 1:
        project = sys.argv[1]
    else:
        project = "."
    
    print(scan_tests_to_json(project))
