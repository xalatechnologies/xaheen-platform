"""
Functions to extract reasoning and rationale from agent responses.

Provides utilities for parsing agent outputs to identify:
- Decision rationale
- Confidence levels
- Tool usage patterns
- Error recovery strategies
"""

from __future__ import annotations

import re
from typing import Any

from .models import ToolCall


# =============================================================================
# RATIONALE EXTRACTION
# =============================================================================


def extract_rationale_from_response(response_text: str) -> dict[str, Any]:
    """
    Extract rationale and reasoning from an agent response.

    Parses common patterns in Claude agent responses to identify
    the reasoning behind decisions.

    Args:
        response_text: The full response text from the agent

    Returns:
        Dictionary containing:
        - rationale: Main reasoning extracted
        - confidence: Estimated confidence level (0.0-1.0)
        - approach: Identified approach or strategy
        - alternatives_considered: Any alternatives mentioned
        - concerns: Any concerns or caveats mentioned
    """
    result = {
        "rationale": "",
        "confidence": 0.5,
        "approach": "",
        "alternatives_considered": [],
        "concerns": [],
    }

    if not response_text:
        return result

    # Normalize line endings
    text = response_text.replace("\r\n", "\n")

    # Extract explicit rationale markers
    rationale_patterns = [
        r"(?:because|since|as|due to|reason(?:ing)?:?\s*)([^\n.]+(?:\.[^\n.]+)?)",
        r"(?:I (?:chose|decided|selected|went with|picked).*?because)([^\n]+)",
        r"(?:The reason (?:is|was|being))([^\n]+)",
        r"(?:This is (?:the best|optimal|preferred|appropriate).*?because)([^\n]+)",
        r"(?:My rationale:?\s*)([^\n]+(?:\n[^\n]+)?)",
    ]

    rationales = []
    for pattern in rationale_patterns:
        matches = re.findall(pattern, text, re.IGNORECASE)
        rationales.extend(matches)

    if rationales:
        result["rationale"] = " ".join(r.strip() for r in rationales[:3])

    # If no explicit rationale found, look for decision explanations
    if not result["rationale"]:
        explanation_patterns = [
            r"(?:I (?:will|am going to|should|need to))([^\n]+)",
            r"(?:Let me|I'll)([^\n]+)",
            r"(?:The (?:best|right|correct|proper) (?:approach|way|solution|method) is)([^\n]+)",
        ]
        for pattern in explanation_patterns:
            match = re.search(pattern, text, re.IGNORECASE)
            if match:
                result["rationale"] = match.group(1).strip()
                break

    # Extract confidence indicators
    result["confidence"] = _estimate_confidence(text)

    # Extract approach/strategy
    result["approach"] = _extract_approach(text)

    # Extract alternatives considered
    result["alternatives_considered"] = _extract_alternatives(text)

    # Extract concerns/caveats
    result["concerns"] = _extract_concerns(text)

    return result


def _estimate_confidence(text: str) -> float:
    """Estimate confidence level from response text."""
    # High confidence indicators
    high_confidence = [
        r"\bwill\b(?! not)",
        r"\bdefinitely\b",
        r"\bcertainly\b",
        r"\bclearly\b",
        r"\bobviously\b",
        r"\bconfident\b",
        r"\bstraightforward\b",
        r"\bsimple\b",
        r"\beasy\b",
    ]

    # Low confidence indicators
    low_confidence = [
        r"\bmight\b",
        r"\bmaybe\b",
        r"\bperhaps\b",
        r"\bpossibly\b",
        r"\bcould\b(?! not)",
        r"\bnot sure\b",
        r"\buncertain\b",
        r"\bdifficult\b",
        r"\bcomplex\b",
        r"\btricky\b",
        r"\bprobably\b",
        r"\bassuming\b",
    ]

    high_count = sum(1 for p in high_confidence if re.search(p, text, re.IGNORECASE))
    low_count = sum(1 for p in low_confidence if re.search(p, text, re.IGNORECASE))

    # Calculate confidence score
    if high_count == 0 and low_count == 0:
        return 0.5

    total = high_count + low_count
    confidence = 0.5 + (high_count - low_count) * 0.1

    return max(0.1, min(0.95, confidence))


def _extract_approach(text: str) -> str:
    """Extract the approach or strategy being used."""
    approach_patterns = [
        r"(?:I will|I'll|Let me|My approach is to)([^\n.]+)",
        r"(?:The (?:approach|strategy|plan|method) is)([^\n.]+)",
        r"(?:(?:First|To start),?\s*I (?:will|am going to|need to))([^\n.]+)",
    ]

    for pattern in approach_patterns:
        match = re.search(pattern, text, re.IGNORECASE)
        if match:
            return match.group(1).strip()

    return ""


def _extract_alternatives(text: str) -> list[str]:
    """Extract alternatives that were considered."""
    alternatives = []

    # Look for explicit alternative mentions
    alt_patterns = [
        r"(?:alternatively|another (?:option|approach|way|method))([^\n.]+)",
        r"(?:instead of|rather than)([^\n.]+)",
        r"(?:could also|might also|another possibility)([^\n.]+)",
        r"(?:one option (?:is|would be))([^\n.]+)",
    ]

    for pattern in alt_patterns:
        matches = re.findall(pattern, text, re.IGNORECASE)
        alternatives.extend(m.strip() for m in matches)

    return alternatives[:5]  # Limit to 5 alternatives


def _extract_concerns(text: str) -> list[str]:
    """Extract concerns or caveats mentioned."""
    concerns = []

    concern_patterns = [
        r"(?:however|but|although|though)([^\n.]+)",
        r"(?:concern(?:ed)?|worried|caveat|warning|note that|be aware)([^\n.]+)",
        r"(?:potential (?:issue|problem|risk))([^\n.]+)",
        r"(?:might (?:cause|lead to|result in))([^\n.]+)",
    ]

    for pattern in concern_patterns:
        matches = re.findall(pattern, text, re.IGNORECASE)
        concerns.extend(m.strip() for m in matches)

    return concerns[:5]  # Limit to 5 concerns


# =============================================================================
# TOOL SEQUENCE ANALYSIS
# =============================================================================


def summarize_tool_sequence(tool_calls: list[dict[str, Any]]) -> str:
    """
    Create a human-readable summary of a tool call sequence.

    Args:
        tool_calls: List of tool call dictionaries

    Returns:
        Readable summary string
    """
    if not tool_calls:
        return "No tools used"

    # Group consecutive tool calls
    groups: list[dict[str, Any]] = []
    for call in tool_calls:
        tool_name = call.get("name", "Unknown")
        success = call.get("success", True)

        if groups and groups[-1]["name"] == tool_name:
            groups[-1]["count"] += 1
            if not success:
                groups[-1]["failures"] += 1
        else:
            groups.append({
                "name": tool_name,
                "count": 1,
                "failures": 0 if success else 1,
            })

    # Build summary
    parts = []
    for g in groups:
        if g["count"] == 1:
            status = "failed" if g["failures"] else "succeeded"
            parts.append(f"{g['name']} ({status})")
        else:
            failure_info = f", {g['failures']} failed" if g["failures"] else ""
            parts.append(f"{g['name']} x{g['count']}{failure_info}")

    return " -> ".join(parts)


def analyze_tool_pattern(tool_calls: list[dict[str, Any]]) -> dict[str, Any]:
    """
    Analyze patterns in tool usage.

    Args:
        tool_calls: List of tool call dictionaries

    Returns:
        Dictionary with pattern analysis:
        - dominant_tool: Most used tool
        - tool_frequency: Count per tool
        - success_rate: Overall success rate
        - avg_duration_ms: Average duration per call
        - pattern_type: Identified pattern type
    """
    if not tool_calls:
        return {
            "dominant_tool": None,
            "tool_frequency": {},
            "success_rate": 0.0,
            "avg_duration_ms": 0,
            "pattern_type": "empty",
        }

    tool_freq: dict[str, int] = {}
    total_duration = 0
    success_count = 0

    for call in tool_calls:
        tool_name = call.get("name", "Unknown")
        tool_freq[tool_name] = tool_freq.get(tool_name, 0) + 1
        total_duration += call.get("duration_ms", 0)
        if call.get("success", True):
            success_count += 1

    dominant_tool = max(tool_freq.items(), key=lambda x: x[1])[0]
    success_rate = success_count / len(tool_calls)
    avg_duration = total_duration // len(tool_calls)

    # Identify pattern type
    pattern_type = _identify_pattern_type(tool_calls, tool_freq)

    return {
        "dominant_tool": dominant_tool,
        "tool_frequency": tool_freq,
        "success_rate": success_rate,
        "avg_duration_ms": avg_duration,
        "pattern_type": pattern_type,
    }


def _identify_pattern_type(
    tool_calls: list[dict[str, Any]],
    tool_freq: dict[str, int],
) -> str:
    """Identify the type of tool usage pattern."""
    tool_names = [c.get("name", "") for c in tool_calls]

    # Check for common patterns
    if len(tool_freq) == 1:
        return "single_tool_repeated"

    # Check for read-modify-write pattern
    read_tools = {"Read", "Glob", "Grep", "search_for_pattern", "find_symbol"}
    write_tools = {"Write", "Edit", "replace_content", "replace_symbol_body"}

    has_read = any(t in read_tools for t in tool_names)
    has_write = any(t in write_tools for t in tool_names)

    if has_read and has_write:
        # Check if reads come before writes
        first_write = next(
            (i for i, t in enumerate(tool_names) if t in write_tools),
            len(tool_names),
        )
        last_read = max(
            (i for i, t in enumerate(tool_names) if t in read_tools),
            default=-1,
        )
        if last_read < first_write:
            return "read_then_write"
        return "interleaved_read_write"

    if has_read and not has_write:
        return "exploration_only"

    if has_write and not has_read:
        return "write_only"

    # Check for bash-heavy patterns
    bash_count = tool_freq.get("Bash", 0)
    if bash_count > len(tool_calls) * 0.5:
        return "bash_heavy"

    # Check for retry patterns (failures followed by retries)
    failures = [i for i, c in enumerate(tool_calls) if not c.get("success", True)]
    if failures and len(failures) > 1:
        return "retry_pattern"

    return "mixed"


# =============================================================================
# RESPONSE CLASSIFICATION
# =============================================================================


def classify_response(response_text: str) -> dict[str, Any]:
    """
    Classify a response to understand its intent and content.

    Args:
        response_text: The response text to classify

    Returns:
        Dictionary with classification:
        - intent: Primary intent (explanation, action, question, etc.)
        - sentiment: positive, neutral, negative
        - complexity: simple, moderate, complex
        - has_code: Whether code blocks are present
        - has_error: Whether errors are mentioned
    """
    if not response_text:
        return {
            "intent": "empty",
            "sentiment": "neutral",
            "complexity": "simple",
            "has_code": False,
            "has_error": False,
        }

    # Detect intent
    intent = _detect_intent(response_text)

    # Detect sentiment
    sentiment = _detect_sentiment(response_text)

    # Detect complexity
    complexity = _detect_complexity(response_text)

    # Check for code blocks
    has_code = bool(re.search(r"```[\w]*\n", response_text))

    # Check for error mentions
    error_patterns = [
        r"\berror\b",
        r"\bfailed\b",
        r"\bfailure\b",
        r"\bexception\b",
        r"\bbug\b",
        r"\bissue\b",
    ]
    has_error = any(
        re.search(p, response_text, re.IGNORECASE) for p in error_patterns
    )

    return {
        "intent": intent,
        "sentiment": sentiment,
        "complexity": complexity,
        "has_code": has_code,
        "has_error": has_error,
    }


def _detect_intent(text: str) -> str:
    """Detect the primary intent of a response."""
    # Question markers
    if re.search(r"\?(?:\s|$)", text[:500]):
        return "question"

    # Action markers
    action_patterns = [
        r"(?:I (?:will|am going to|should|need to|have to))",
        r"(?:Let me|Let's)",
        r"(?:I'll|We'll)",
    ]
    if any(re.search(p, text[:500], re.IGNORECASE) for p in action_patterns):
        return "action"

    # Explanation markers
    explain_patterns = [
        r"(?:because|since|due to|reason)",
        r"(?:This means|This indicates|This shows)",
        r"(?:explanation|explain)",
    ]
    if any(re.search(p, text, re.IGNORECASE) for p in explain_patterns):
        return "explanation"

    # Completion/summary markers
    complete_patterns = [
        r"(?:done|completed|finished)",
        r"(?:summary|in conclusion|to summarize)",
        r"(?:all (?:tests|tasks|changes).*(?:pass|complete))",
    ]
    if any(re.search(p, text, re.IGNORECASE) for p in complete_patterns):
        return "completion"

    return "statement"


def _detect_sentiment(text: str) -> str:
    """Detect the sentiment of a response."""
    positive_patterns = [
        r"\bsuccess",
        r"\bgreat\b",
        r"\bexcellent\b",
        r"\bperfect\b",
        r"\bcompleted\b",
        r"\bworking\b",
        r"\bworks\b",
    ]
    negative_patterns = [
        r"\berror\b",
        r"\bfailed\b",
        r"\bproblem\b",
        r"\bissue\b",
        r"\bbroken\b",
        r"\bwrong\b",
        r"\bdifficult\b",
    ]

    positive_count = sum(
        1 for p in positive_patterns if re.search(p, text, re.IGNORECASE)
    )
    negative_count = sum(
        1 for p in negative_patterns if re.search(p, text, re.IGNORECASE)
    )

    if positive_count > negative_count:
        return "positive"
    if negative_count > positive_count:
        return "negative"
    return "neutral"


def _detect_complexity(text: str) -> str:
    """Detect the complexity level of a response."""
    # Simple indicators
    word_count = len(text.split())
    line_count = len(text.split("\n"))
    code_blocks = len(re.findall(r"```[\w]*\n", text))

    if word_count < 50 and line_count < 5 and code_blocks == 0:
        return "simple"
    if word_count > 500 or line_count > 50 or code_blocks > 3:
        return "complex"
    return "moderate"


# =============================================================================
# CONSENSUS EXTRACTION
# =============================================================================


def extract_consensus_info(
    individual_results: list[dict[str, Any]],
    consensus_response: str,
) -> dict[str, Any]:
    """
    Extract consensus information from multi-agent results.

    Args:
        individual_results: Results from individual agents
        consensus_response: The final consensus response

    Returns:
        Dictionary with consensus analysis:
        - agreement_level: 0.0-1.0 agreement level
        - common_themes: Themes appearing in multiple results
        - dissenting_views: Views that differ from consensus
        - confidence: Overall confidence in consensus
    """
    if not individual_results:
        return {
            "agreement_level": 0.0,
            "common_themes": [],
            "dissenting_views": [],
            "confidence": 0.0,
        }

    # Extract decisions from individual results
    decisions = [r.get("decision", "") for r in individual_results if r.get("decision")]

    # Calculate agreement level based on similarity
    agreement = _calculate_agreement(decisions)

    # Extract common themes
    common_themes = _extract_common_themes(decisions)

    # Identify dissenting views
    dissenting = _identify_dissenting_views(decisions, consensus_response)

    # Calculate overall confidence
    confidences = [r.get("confidence", 0.5) for r in individual_results]
    avg_confidence = sum(confidences) / len(confidences) if confidences else 0.5
    adjusted_confidence = avg_confidence * agreement

    return {
        "agreement_level": agreement,
        "common_themes": common_themes,
        "dissenting_views": dissenting,
        "confidence": adjusted_confidence,
    }


def _calculate_agreement(decisions: list[str]) -> float:
    """Calculate agreement level between decisions."""
    if len(decisions) < 2:
        return 1.0

    # Simple word overlap calculation
    word_sets = [set(d.lower().split()) for d in decisions]
    if not all(word_sets):
        return 0.5

    # Calculate average Jaccard similarity
    similarities = []
    for i in range(len(word_sets)):
        for j in range(i + 1, len(word_sets)):
            intersection = len(word_sets[i] & word_sets[j])
            union = len(word_sets[i] | word_sets[j])
            if union > 0:
                similarities.append(intersection / union)

    return sum(similarities) / len(similarities) if similarities else 0.5


def _extract_common_themes(decisions: list[str]) -> list[str]:
    """Extract themes that appear in multiple decisions."""
    if not decisions:
        return []

    # Find common significant words
    word_counts: dict[str, int] = {}
    stop_words = {
        "the", "a", "an", "is", "are", "was", "were", "be", "been",
        "to", "of", "in", "for", "on", "with", "at", "by", "from",
        "i", "we", "you", "it", "this", "that", "will", "would",
    }

    for decision in decisions:
        words = set(decision.lower().split()) - stop_words
        for word in words:
            if len(word) > 3:  # Skip short words
                word_counts[word] = word_counts.get(word, 0) + 1

    # Return words appearing in majority of decisions
    threshold = len(decisions) / 2
    common = [w for w, c in word_counts.items() if c >= threshold]

    return sorted(common, key=lambda w: word_counts[w], reverse=True)[:10]


def _identify_dissenting_views(
    decisions: list[str],
    consensus: str,
) -> list[str]:
    """Identify decisions that differ significantly from consensus."""
    if not decisions or not consensus:
        return []

    consensus_words = set(consensus.lower().split())
    dissenting = []

    for decision in decisions:
        decision_words = set(decision.lower().split())
        overlap = len(consensus_words & decision_words)
        total = len(consensus_words | decision_words)

        if total > 0 and overlap / total < 0.3:  # Less than 30% overlap
            dissenting.append(decision[:200])  # Truncate

    return dissenting[:5]
