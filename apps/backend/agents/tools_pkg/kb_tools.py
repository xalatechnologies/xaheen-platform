"""
Knowledge Base Query Tools
===========================

MCP tools for querying the project knowledge base during agent execution.
Provides semantic and keyword search across project documentation.
"""

import json
import re
from pathlib import Path
from typing import Any

try:
    from claude_agent_sdk import tool
    SDK_TOOLS_AVAILABLE = True
except ImportError:
    SDK_TOOLS_AVAILABLE = False
    tool = None


def create_kb_tools(spec_dir: Path, project_dir: Path) -> list:
    """
    Create knowledge base query tools.

    Args:
        spec_dir: Path to the spec directory
        project_dir: Path to the project root

    Returns:
        List of KB tool functions
    """
    if not SDK_TOOLS_AVAILABLE:
        return []

    kb_base_path = project_dir / "docs" / "knowledge_base"
    tools = []

    # -------------------------------------------------------------------------
    # Tool: kb_search
    # -------------------------------------------------------------------------
    @tool(
        "kb_search",
        "Search the project knowledge base semantically or by keywords. "
        "Returns relevant excerpts from documentation, requirements, decisions, and other project artifacts. "
        "Use this to understand project context, find specific requirements, or locate relevant documentation.",
        {
            "query": str,
            "categories": list[str],
            "limit": int,
        },
    )
    async def kb_search(args: dict[str, Any]) -> dict[str, Any]:
        """
        Search the project knowledge base semantically or by keywords.

        Args:
            query: Natural language search query
            categories: Optional list of categories to search within
                       (prd, requirements, data, ui-ux, decisions, tasks, bmad)
            limit: Maximum number of results to return (default: 5)

        Returns:
            List of matching documents with content, source, and relevance score
        """
        query = args["query"]
        categories = args.get("categories")
        limit = args.get("limit", 5)

        if not kb_base_path.exists():
            return {
                "content": [
                    {
                        "type": "text",
                        "text": json.dumps({
                            "results": [],
                            "message": "Knowledge base not found. Run project analysis first.",
                        }, indent=2),
                    }
                ]
            }

        results = []
        all_categories = categories or [
            "prd",
            "requirements",
            "data",
            "ui-ux",
            "decisions",
            "tasks",
            "bmad",
        ]

        # Normalize query for keyword matching
        query_terms = set(query.lower().split())

        for category in all_categories:
            category_path = kb_base_path / category
            if not category_path.exists():
                continue

            # Find all markdown files in category
            for md_file in category_path.glob("*.md"):
                try:
                    content = md_file.read_text(encoding="utf-8")

                    # Calculate relevance score based on keyword frequency
                    content_lower = content.lower()
                    matches = sum(
                        1 for term in query_terms if term in content_lower
                    )
                    if matches == 0:
                        continue

                    relevance = matches / len(query_terms) if query_terms else 0

                    # Extract relevant excerpt (around first match)
                    excerpt = _extract_excerpt(content, query_terms)

                    results.append(
                        {
                            "content": excerpt,
                            "source": {
                                "category": category,
                                "title": md_file.stem,
                                "filePath": str(md_file.relative_to(project_dir)),
                            },
                            "relevance": round(relevance, 2),
                            "fullPath": str(md_file),
                        }
                    )
                except Exception as e:
                    print(f"[KB Tools] Error reading {md_file}: {e}")
                    continue

        # Sort by relevance and limit results
        results.sort(key=lambda x: x["relevance"], reverse=True)
        results = results[:limit]

        return {
            "content": [
                {
                    "type": "text",
                    "text": json.dumps({
                        "results": results,
                        "count": len(results),
                        "message": f"Found {len(results)} result(s) for '{query}'",
                    }, indent=2),
                }
            ]
        }

    tools.append(kb_search)

    # -------------------------------------------------------------------------
    # Tool: kb_get_document
    # -------------------------------------------------------------------------
    @tool(
        "kb_get_document",
        "Retrieve a specific knowledge base document by category and title. "
        "Use this when you know exactly which document you need (e.g., 'PRD', 'ROADMAP', 'ERD'). "
        "Can return full content, summary, or just an outline.",
        {
            "category": str,
            "title": str,
            "format": str,
            "max_length": int,
        },
    )
    async def kb_get_document(args: dict[str, Any]) -> dict[str, Any]:
        """
        Retrieve a specific knowledge base document.

        Args:
            category: Document category (prd, requirements, data, ui-ux, decisions, tasks, bmad)
            title: Document title (without .md extension)
            format: Return format - 'full', 'summary', or 'outline'
                   - full: Complete document content
                   - summary: First section or overview
                   - outline: Just the headers
            max_length: Maximum content length (default: 10000 chars)

        Returns:
            Document content with source information
        """
        category = args["category"]
        title = args["title"]
        format_type = args.get("format", "full")
        max_length = args.get("max_length", 10000)

        file_path = kb_base_path / category / f"{title}.md"

        if not file_path.exists():
            return {
                "content": [
                    {
                        "type": "text",
                        "text": json.dumps({
                            "content": None,
                            "error": f"Document not found: {category}/{title}",
                        }, indent=2),
                    }
                ]
            }

        try:
            content = file_path.read_text(encoding="utf-8")

            if format_type == "summary":
                content = _extract_summary(content)
            elif format_type == "outline":
                content = _extract_outline(content)

            # Truncate if too long
            if len(content) > max_length:
                content = content[:max_length] + "\n\n[... truncated ...]"

            return {
                "content": [
                    {
                        "type": "text",
                        "text": json.dumps({
                            "content": content,
                            "source": {
                                "category": category,
                                "title": title,
                                "filePath": str(file_path.relative_to(project_dir)),
                            },
                        }, indent=2),
                    }
                ]
            }
        except Exception as e:
            return {
                "content": [
                    {
                        "type": "text",
                        "text": json.dumps({
                            "content": None,
                            "error": f"Failed to read document: {str(e)}",
                        }, indent=2),
                    }
                ]
            }

    tools.append(kb_get_document)

    # -------------------------------------------------------------------------
    # Tool: kb_list_documents
    # -------------------------------------------------------------------------
    @tool(
        "kb_list_documents",
        "List all documents in the knowledge base, optionally filtered by category. "
        "Use this to discover what documentation is available before searching or retrieving specific documents.",
        {
            "category": str,
        },
    )
    async def kb_list_documents(args: dict[str, Any]) -> dict[str, Any]:
        """
        List all documents in the knowledge base.

        Args:
            category: Optional category to filter by
                     (prd, requirements, data, ui-ux, decisions, tasks, bmad)

        Returns:
            List of available documents with metadata
        """
        category = args.get("category")

        if not kb_base_path.exists():
            return {
                "content": [
                    {
                        "type": "text",
                        "text": json.dumps({
                            "documents": [],
                            "message": "Knowledge base not found",
                        }, indent=2),
                    }
                ]
            }

        documents = []
        categories_to_scan = (
            [category]
            if category
            else [
                "prd",
                "requirements",
                "data",
                "ui-ux",
                "decisions",
                "tasks",
                "bmad",
            ]
        )

        for cat in categories_to_scan:
            cat_path = kb_base_path / cat
            if not cat_path.exists():
                continue

            for md_file in cat_path.glob("*.md"):
                try:
                    # Get first line as description (usually the title)
                    content = md_file.read_text(encoding="utf-8")
                    first_line = content.split("\n")[0].strip("#").strip()

                    documents.append(
                        {
                            "category": cat,
                            "title": md_file.stem,
                            "description": first_line,
                            "filePath": str(md_file.relative_to(project_dir)),
                            "size": len(content),
                        }
                    )
                except Exception:
                    continue

        return {
            "content": [
                {
                    "type": "text",
                    "text": json.dumps({
                        "documents": documents,
                        "count": len(documents),
                        "message": f"Found {len(documents)} document(s)",
                    }, indent=2),
                }
            ]
        }

    tools.append(kb_list_documents)

    # -------------------------------------------------------------------------
    # Tool: kb_get_related
    # -------------------------------------------------------------------------
    @tool(
        "kb_get_related",
        "Find documents related to a given document based on content similarity. "
        "Use this to discover connected documentation when working on a specific area.",
        {
            "category": str,
            "title": str,
            "limit": int,
        },
    )
    async def kb_get_related(args: dict[str, Any]) -> dict[str, Any]:
        """
        Find documents related to a given document.

        Args:
            category: Source document category
            title: Source document title
            limit: Maximum number of related documents (default: 5)

        Returns:
            List of related documents based on content similarity
        """
        category = args["category"]
        title = args["title"]
        limit = args.get("limit", 5)

        # First, get the source document
        source_result = await kb_get_document({
            "category": category,
            "title": title,
            "format": "summary",
        })

        # Extract the content from the result
        source_data = json.loads(source_result["content"][0]["text"])
        if not source_data.get("content"):
            return {
                "content": [
                    {
                        "type": "text",
                        "text": json.dumps({
                            "results": [],
                            "error": source_data.get("error", "Source document not found"),
                        }, indent=2),
                    }
                ]
            }

        # Search using the source document's content
        search_result = await kb_search({
            "query": source_data["content"][:500],  # Use first 500 chars as query
            "limit": limit + 1,  # Get extra to exclude source
        })

        # Extract search results
        search_data = json.loads(search_result["content"][0]["text"])

        # Filter out the source document itself
        results = [
            r
            for r in search_data.get("results", [])
            if not (
                r["source"]["category"] == category
                and r["source"]["title"] == title
            )
        ][:limit]

        return {
            "content": [
                {
                    "type": "text",
                    "text": json.dumps({
                        "results": results,
                        "count": len(results),
                        "message": f"Found {len(results)} related document(s)",
                    }, indent=2),
                }
            ]
        }

    tools.append(kb_get_related)

    return tools


def _extract_excerpt(content: str, query_terms: set[str], context_chars: int = 300) -> str:
    """
    Extract relevant excerpt from content around the first query match.

    Args:
        content: Full document content
        query_terms: Set of search terms
        context_chars: Characters of context around the match

    Returns:
        Relevant excerpt with context
    """
    content_lower = content.lower()

    # Find first occurrence of any query term
    earliest_pos = len(content)
    for term in query_terms:
        pos = content_lower.find(term)
        if pos != -1 and pos < earliest_pos:
            earliest_pos = pos

    if earliest_pos == len(content):
        # No match found, return beginning
        return content[:context_chars] + "..."

    # Extract context around the match
    start = max(0, earliest_pos - context_chars // 2)
    end = min(len(content), earliest_pos + context_chars // 2)

    excerpt = content[start:end].strip()

    # Add ellipsis if truncated
    if start > 0:
        excerpt = "..." + excerpt
    if end < len(content):
        excerpt = excerpt + "..."

    return excerpt


def _extract_summary(content: str) -> str:
    """
    Extract summary/overview from markdown content.

    Args:
        content: Full markdown content

    Returns:
        Summary section or first substantial paragraph
    """
    # Try to find a summary/overview section
    lines = content.split("\n")
    summary_lines = []
    in_summary = False

    for i, line in enumerate(lines):
        # Check for summary headers
        if re.match(r"^#{1,3}\s+(summary|overview|vision|description)", line, re.I):
            in_summary = True
            continue

        # Stop at next section header
        if in_summary and re.match(r"^#{1,3}\s+", line):
            break

        if in_summary and line.strip():
            summary_lines.append(line)

    if summary_lines:
        return "\n".join(summary_lines).strip()

    # Fallback: return first substantial paragraph
    for line in lines:
        if line.strip() and not line.startswith("#"):
            # Found a non-header line, return next few paragraphs
            para_start = lines.index(line)
            paragraphs = []
            for j in range(para_start, min(para_start + 10, len(lines))):
                if lines[j].strip():
                    paragraphs.append(lines[j])
                elif paragraphs:
                    break
            return "\n".join(paragraphs).strip()

    return content[:500]  # Ultimate fallback


def _extract_outline(content: str) -> str:
    """
    Extract outline (headers) from markdown content.

    Args:
        content: Full markdown content

    Returns:
        Outline with headers only
    """
    headers = []
    for line in content.split("\n"):
        if re.match(r"^#{1,3}\s+", line):
            headers.append(line)

    return "\n".join(headers) if headers else "No headers found"
