"""
XAHEEN Schemas Package
======================

JSON schemas for validating configuration files.

Available Schemas:
- agentic_config_schema.json: Schema for agentic pattern configuration
"""

from pathlib import Path

SCHEMAS_DIR = Path(__file__).parent


def get_schema_path(schema_name: str) -> Path:
    """
    Get the path to a schema file.

    Args:
        schema_name: Name of the schema file (with or without .json extension)

    Returns:
        Path to the schema file

    Raises:
        FileNotFoundError: If the schema file does not exist
    """
    if not schema_name.endswith(".json"):
        schema_name = f"{schema_name}.json"

    path = SCHEMAS_DIR / schema_name
    if not path.exists():
        raise FileNotFoundError(f"Schema not found: {path}")

    return path


__all__ = ["SCHEMAS_DIR", "get_schema_path"]
