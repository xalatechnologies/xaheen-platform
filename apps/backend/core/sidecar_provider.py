"""
Sidecar LLM Provider
====================

Provides an alternative LLM for sidecar tasks like:
- Summarization
- Insight extraction
- Memory/embeddings (via Graphiti)

Supports OpenRouter, Ollama, and LM Studio as alternatives to Claude.

Environment Variables:
    SIDECAR_LLM_PROVIDER: openrouter|ollama|lmstudio|disabled (default: disabled)
    SIDECAR_LLM_BASE_URL: Base URL for the provider
    SIDECAR_LLM_MODEL: Model name to use
    SIDECAR_LLM_API_KEY: API key (for OpenRouter)
"""

import logging
import os
from dataclasses import dataclass
from enum import Enum
from typing import Any

logger = logging.getLogger(__name__)


class SidecarProvider(str, Enum):
    """Supported sidecar LLM providers."""
    DISABLED = "disabled"
    OPENROUTER = "openrouter"
    OLLAMA = "ollama"
    LMSTUDIO = "lmstudio"


class SidecarTaskType(str, Enum):
    """Task types that can be handled by sidecar LLM."""
    SUMMARIZATION = "summarization"
    INSIGHT = "insight"
    EMBEDDING = "embedding"
    # Extended task types for offline/fallback scenarios
    SPEC_CREATION = "spec_creation"
    PLANNING = "planning"
    SIMPLE_CODING = "simple_coding"
    CODE_REVIEW = "code_review"
    DOCUMENTATION = "documentation"


# Complexity thresholds for offline handling (1-10 scale)
# Tasks above threshold will be queued for cloud provider
OFFLINE_COMPLEXITY_THRESHOLDS: dict[SidecarTaskType, int] = {
    SidecarTaskType.SUMMARIZATION: 10,  # Always handle offline
    SidecarTaskType.INSIGHT: 8,
    SidecarTaskType.EMBEDDING: 10,  # Always handle offline
    SidecarTaskType.SPEC_CREATION: 6,
    SidecarTaskType.PLANNING: 5,
    SidecarTaskType.SIMPLE_CODING: 4,
    SidecarTaskType.CODE_REVIEW: 7,
    SidecarTaskType.DOCUMENTATION: 8,
}


@dataclass
class SidecarConfig:
    """Configuration for sidecar LLM provider."""
    provider: SidecarProvider
    base_url: str | None
    model: str | None
    api_key: str | None
    timeout: int = 60
    max_tokens: int = 4096
    
    @classmethod
    def from_env(cls) -> "SidecarConfig":
        """Load configuration from environment variables."""
        provider_str = os.getenv("SIDECAR_LLM_PROVIDER", "disabled").lower()
        
        try:
            provider = SidecarProvider(provider_str)
        except ValueError:
            logger.warning(f"Unknown sidecar provider: {provider_str}, defaulting to disabled")
            provider = SidecarProvider.DISABLED
        
        # Default base URLs per provider
        default_urls = {
            SidecarProvider.OPENROUTER: "https://openrouter.ai/api/v1",
            SidecarProvider.OLLAMA: os.getenv("OLLAMA_BASE_URL", "http://localhost:11434"),
            SidecarProvider.LMSTUDIO: "http://localhost:1234/v1",
        }
        
        # Default models per provider
        default_models = {
            SidecarProvider.OPENROUTER: "anthropic/claude-3-haiku",
            SidecarProvider.OLLAMA: "llama3.2:3b",
            SidecarProvider.LMSTUDIO: "local-model",
        }
        
        base_url = os.getenv("SIDECAR_LLM_BASE_URL") or default_urls.get(provider)
        model = os.getenv("SIDECAR_LLM_MODEL") or default_models.get(provider)
        api_key = os.getenv("SIDECAR_LLM_API_KEY") or os.getenv("OPENROUTER_API_KEY")
        
        return cls(
            provider=provider,
            base_url=base_url,
            model=model,
            api_key=api_key,
        )


def is_sidecar_enabled() -> bool:
    """Check if sidecar LLM is enabled."""
    config = SidecarConfig.from_env()
    return config.provider != SidecarProvider.DISABLED


def get_sidecar_config() -> SidecarConfig:
    """Get the current sidecar configuration."""
    return SidecarConfig.from_env()


async def sidecar_complete(
    prompt: str,
    system: str | None = None,
    max_tokens: int | None = None,
    temperature: float = 0.3,
) -> str | None:
    """
    Run a completion using the sidecar LLM.
    
    Args:
        prompt: User prompt
        system: Optional system prompt
        max_tokens: Max tokens for response
        temperature: Sampling temperature
        
    Returns:
        Response text, or None if sidecar is disabled/failed
    """
    config = SidecarConfig.from_env()
    
    if config.provider == SidecarProvider.DISABLED:
        logger.debug("Sidecar LLM is disabled")
        return None
    
    if not config.base_url or not config.model:
        logger.warning("Sidecar LLM misconfigured: missing base_url or model")
        return None
    
    try:
        if config.provider == SidecarProvider.OLLAMA:
            return await _ollama_complete(config, prompt, system, max_tokens, temperature)
        elif config.provider in (SidecarProvider.OPENROUTER, SidecarProvider.LMSTUDIO):
            return await _openai_compatible_complete(config, prompt, system, max_tokens, temperature)
        else:
            logger.warning(f"Unsupported sidecar provider: {config.provider}")
            return None
    except Exception as e:
        logger.error(f"Sidecar completion failed: {e}")
        return None


async def _ollama_complete(
    config: SidecarConfig,
    prompt: str,
    system: str | None,
    max_tokens: int | None,
    temperature: float,
) -> str | None:
    """Run completion via Ollama API."""
    import httpx
    
    url = f"{config.base_url}/api/generate"
    payload = {
        "model": config.model,
        "prompt": prompt,
        "stream": False,
        "options": {
            "temperature": temperature,
            "num_predict": max_tokens or config.max_tokens,
        },
    }
    
    if system:
        payload["system"] = system
    
    async with httpx.AsyncClient(timeout=config.timeout) as client:
        response = await client.post(url, json=payload)
        response.raise_for_status()
        data = response.json()
        return data.get("response")


async def _openai_compatible_complete(
    config: SidecarConfig,
    prompt: str,
    system: str | None,
    max_tokens: int | None,
    temperature: float,
) -> str | None:
    """Run completion via OpenAI-compatible API (OpenRouter, LM Studio)."""
    import httpx
    
    url = f"{config.base_url}/chat/completions"
    
    messages = []
    if system:
        messages.append({"role": "system", "content": system})
    messages.append({"role": "user", "content": prompt})
    
    payload = {
        "model": config.model,
        "messages": messages,
        "max_tokens": max_tokens or config.max_tokens,
        "temperature": temperature,
    }
    
    headers = {"Content-Type": "application/json"}
    if config.api_key:
        headers["Authorization"] = f"Bearer {config.api_key}"
    
    async with httpx.AsyncClient(timeout=config.timeout) as client:
        response = await client.post(url, json=payload, headers=headers)
        response.raise_for_status()
        data = response.json()
        return data["choices"][0]["message"]["content"]


async def sidecar_summarize(
    text: str,
    max_length: int = 500,
    focus: str | None = None,
) -> str | None:
    """
    Summarize text using the sidecar LLM.
    
    Args:
        text: Text to summarize
        max_length: Target summary length in words
        focus: Optional focus area for the summary
        
    Returns:
        Summary text, or None if failed
    """
    focus_str = f" Focus on: {focus}." if focus else ""
    
    prompt = f"""Summarize the following text in {max_length} words or less.{focus_str}

TEXT:
{text}

SUMMARY:"""
    
    return await sidecar_complete(
        prompt=prompt,
        system="You are a concise summarizer. Provide clear, accurate summaries.",
        temperature=0.2,
    )


async def sidecar_extract_insights(
    text: str,
    context: str | None = None,
) -> list[str] | None:
    """
    Extract key insights from text using the sidecar LLM.
    
    Args:
        text: Text to analyze
        context: Optional context about the text
        
    Returns:
        List of insights, or None if failed
    """
    context_str = f"\nContext: {context}" if context else ""
    
    prompt = f"""Extract the key insights from the following text. Return as a JSON array of strings.{context_str}

TEXT:
{text}

Return ONLY a valid JSON array, no other text:"""
    
    result = await sidecar_complete(
        prompt=prompt,
        system="You extract key insights and return them as JSON arrays.",
        temperature=0.1,
    )
    
    if result:
        try:
            import json
            # Try to parse as JSON
            cleaned = result.strip()
            if cleaned.startswith("```"):
                # Remove markdown code blocks
                lines = cleaned.split("\n")
                cleaned = "\n".join(lines[1:-1] if lines[-1] == "```" else lines[1:])
            return json.loads(cleaned)
        except json.JSONDecodeError:
            # Fall back to splitting by newlines
            return [line.strip("- ").strip() for line in result.split("\n") if line.strip()]
    
    return None


def can_handle_offline(task_type: SidecarTaskType, complexity: int) -> bool:
    """
    Determine if a task can be handled offline by the sidecar LLM.
    
    Args:
        task_type: Type of task to check
        complexity: Estimated complexity (1-10 scale)
        
    Returns:
        True if task can be handled offline, False if should wait for cloud
    """
    threshold = OFFLINE_COMPLEXITY_THRESHOLDS.get(task_type, 5)
    return complexity <= threshold


async def sidecar_create_spec(
    task_description: str,
    project_context: str | None = None,
    existing_code: str | None = None,
) -> str | None:
    """
    Create a task specification using the sidecar LLM.
    For simpler tasks when Claude is unavailable.
    
    Args:
        task_description: Description of the task
        project_context: Optional project context
        existing_code: Optional existing code to reference
        
    Returns:
        Spec content, or None if failed
    """
    context_section = f"\n\nPROJECT CONTEXT:\n{project_context}" if project_context else ""
    code_section = f"\n\nEXISTING CODE:\n{existing_code}" if existing_code else ""
    
    prompt = f"""Create a technical specification for the following task.

TASK DESCRIPTION:
{task_description}
{context_section}
{code_section}

Generate a spec with:
1. Overview - What needs to be done
2. Requirements - Specific requirements
3. Implementation Steps - How to implement
4. Files to Modify - Which files will be changed
5. Testing - How to verify the changes

SPECIFICATION:"""
    
    return await sidecar_complete(
        prompt=prompt,
        system="You are a senior developer creating clear, actionable technical specifications.",
        max_tokens=2000,
        temperature=0.3,
    )


async def sidecar_plan_implementation(
    spec: str,
    codebase_summary: str | None = None,
) -> str | None:
    """
    Create an implementation plan from a spec using the sidecar LLM.
    
    Args:
        spec: Task specification
        codebase_summary: Optional summary of relevant codebase
        
    Returns:
        Implementation plan, or None if failed
    """
    codebase_section = f"\n\nCODEBASE SUMMARY:\n{codebase_summary}" if codebase_summary else ""
    
    prompt = f"""Create an implementation plan for the following specification.
{codebase_section}

SPECIFICATION:
{spec}

Create a step-by-step plan with:
1. Phase breakdown (what to do in order)
2. File changes (specific files and what to change)
3. Dependencies (what needs to be done first)
4. Testing approach (how to verify each step)

IMPLEMENTATION PLAN:"""
    
    return await sidecar_complete(
        prompt=prompt,
        system="You are a senior developer creating detailed implementation plans.",
        max_tokens=2000,
        temperature=0.2,
    )


async def sidecar_simple_code(
    task: str,
    file_content: str,
    language: str = "typescript",
) -> str | None:
    """
    Generate simple code changes using the sidecar LLM.
    For bug fixes, refactors, and small features.
    
    Args:
        task: What to do to the code
        file_content: Current file content
        language: Programming language
        
    Returns:
        Modified code, or None if failed
    """
    prompt = f"""Modify the following {language} code according to the task.

TASK: {task}

CURRENT CODE:
```{language}
{file_content}
```

Return ONLY the modified code, no explanations:
```{language}"""
    
    result = await sidecar_complete(
        prompt=prompt,
        system=f"You are a {language} developer. Return only valid code.",
        max_tokens=4000,
        temperature=0.1,
    )
    
    if result:
        # Clean up code block markers
        result = result.strip()
        if result.endswith("```"):
            result = result[:-3].strip()
        return result
    return None


async def sidecar_code_review(
    code: str,
    language: str = "typescript",
    focus: str | None = None,
) -> str | None:
    """
    Review code using the sidecar LLM.
    
    Args:
        code: Code to review
        language: Programming language
        focus: Optional focus area (security, performance, etc.)
        
    Returns:
        Review comments, or None if failed
    """
    focus_str = f" Focus on: {focus}." if focus else ""
    
    prompt = f"""Review the following {language} code.{focus_str}

```{language}
{code}
```

Provide a concise review with:
1. Issues found (bugs, potential problems)
2. Suggestions for improvement
3. Overall assessment

REVIEW:"""
    
    return await sidecar_complete(
        prompt=prompt,
        system="You are a senior code reviewer. Be concise and constructive.",
        max_tokens=1500,
        temperature=0.2,
    )


async def sidecar_generate_docs(
    code: str,
    doc_type: str = "jsdoc",
    language: str = "typescript",
) -> str | None:
    """
    Generate documentation for code using the sidecar LLM.
    
    Args:
        code: Code to document
        doc_type: Type of docs (jsdoc, markdown, readme)
        language: Programming language
        
    Returns:
        Documentation, or None if failed
    """
    prompt = f"""Generate {doc_type} documentation for the following {language} code.

```{language}
{code}
```

DOCUMENTATION:"""
    
    return await sidecar_complete(
        prompt=prompt,
        system=f"You generate clear, professional {doc_type} documentation.",
        max_tokens=2000,
        temperature=0.2,
    )


def check_sidecar_health() -> dict[str, Any]:
    """
    Check the health of the sidecar LLM provider.
    
    Returns:
        Dict with status, provider, and any error
    """
    import asyncio
    
    config = SidecarConfig.from_env()
    
    result = {
        "enabled": config.provider != SidecarProvider.DISABLED,
        "provider": config.provider.value,
        "base_url": config.base_url,
        "model": config.model,
        "healthy": False,
        "error": None,
    }
    
    if not result["enabled"]:
        return result
    
    async def _check():
        try:
            response = await sidecar_complete(
                prompt="Say 'ok' and nothing else.",
                max_tokens=10,
                temperature=0.0,
            )
            return response is not None and len(response) > 0
        except Exception as e:
            result["error"] = str(e)
            return False
    
    try:
        result["healthy"] = asyncio.get_event_loop().run_until_complete(_check())
    except RuntimeError:
        # No event loop, create one
        result["healthy"] = asyncio.run(_check())
    
    return result
