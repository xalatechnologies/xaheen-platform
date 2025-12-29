"""
Glossary Terms

Provides terminology mappings between BMAD and native Xaheen concepts.
"""

from typing import TypedDict


class GlossaryTerms(TypedDict):
    """Type definition for glossary entries."""
    term: str
    definition: str
    aliases: list[str]


BMAD_GLOSSARY: dict[str, GlossaryTerms] = {
    "epic": {
        "term": "Epic",
        "definition": "A large body of work that can be broken down into stories",
        "aliases": ["feature", "initiative"],
    },
    "story": {
        "term": "Story",
        "definition": "A user-focused unit of work deliverable in a sprint",
        "aliases": ["user_story", "feature_story"],
    },
    "task": {
        "term": "Task",
        "definition": "A technical unit of work required to complete a story",
        "aliases": ["subtask", "work_item"],
    },
    "sprint": {
        "term": "Sprint",
        "definition": "A time-boxed iteration for completing work",
        "aliases": ["iteration", "cycle"],
    },
    "backlog": {
        "term": "Backlog",
        "definition": "Prioritized list of work to be done",
        "aliases": ["product_backlog", "sprint_backlog"],
    },
    "checkpoint": {
        "term": "Checkpoint",
        "definition": "A quality gate or milestone that must be passed",
        "aliases": ["milestone", "gate", "review_point"],
    },
    "pm_agent": {
        "term": "Product Manager Agent",
        "definition": "AI agent responsible for product vision and requirements",
        "aliases": ["pm", "product_owner"],
    },
    "architect_agent": {
        "term": "Architect Agent",
        "definition": "AI agent responsible for technical architecture",
        "aliases": ["arc", "tech_lead"],
    },
    "developer_agent": {
        "term": "Developer Agent",
        "definition": "AI agent responsible for implementation",
        "aliases": ["dev", "coder"],
    },
    "qa_agent": {
        "term": "QA Agent",
        "definition": "AI agent responsible for quality assurance",
        "aliases": ["tester", "test_architect"],
    },
    "ux_agent": {
        "term": "UX Designer Agent",
        "definition": "AI agent responsible for user experience design",
        "aliases": ["uxd", "designer"],
    },
    "bmad_master": {
        "term": "BMAD Master",
        "definition": "Orchestrator agent that routes work to specialized agents",
        "aliases": ["orchestrator", "coordinator"],
    },
    "quick_flow": {
        "term": "Quick Flow",
        "definition": "Lightweight track for small features (1-15 stories)",
        "aliases": ["quick", "lite"],
    },
    "bmad_method": {
        "term": "BMAD Method",
        "definition": "Standard track for medium features (10-50+ stories)",
        "aliases": ["standard", "full"],
    },
    "enterprise_method": {
        "term": "Enterprise Method",
        "definition": "Comprehensive track for large features (30+ stories)",
        "aliases": ["enterprise", "extended"],
    },
}


NATIVE_GLOSSARY: dict[str, GlossaryTerms] = {
    "spec": {
        "term": "Specification",
        "definition": "A detailed description of a feature to be implemented",
        "aliases": ["spec_file", "feature_spec"],
    },
    "task": {
        "term": "Task",
        "definition": "A unit of work in the kanban board",
        "aliases": ["kanban_task", "board_task"],
    },
    "subtask": {
        "term": "Subtask",
        "definition": "A sub-unit of work within a task",
        "aliases": ["chunk", "work_item"],
    },
    "phase": {
        "term": "Phase",
        "definition": "A stage in the implementation plan",
        "aliases": ["stage", "step"],
    },
    "implementation_plan": {
        "term": "Implementation Plan",
        "definition": "JSON file containing phases and subtasks",
        "aliases": ["plan", "impl_plan"],
    },
    "spec_gatherer": {
        "term": "Spec Gatherer",
        "definition": "Agent that collects requirements for a spec",
        "aliases": ["gatherer", "requirements_collector"],
    },
    "spec_writer": {
        "term": "Spec Writer",
        "definition": "Agent that writes the specification document",
        "aliases": ["writer", "spec_author"],
    },
    "planner": {
        "term": "Planner",
        "definition": "Agent that creates the implementation plan",
        "aliases": ["plan_creator", "task_planner"],
    },
    "coder": {
        "term": "Coder",
        "definition": "Agent that implements the code",
        "aliases": ["developer", "implementer"],
    },
    "qa_reviewer": {
        "term": "QA Reviewer",
        "definition": "Agent that reviews code quality",
        "aliases": ["reviewer", "qa"],
    },
    "qa_fixer": {
        "term": "QA Fixer",
        "definition": "Agent that fixes issues found in QA",
        "aliases": ["fixer", "bug_fixer"],
    },
    "worktree": {
        "term": "Worktree",
        "definition": "Isolated git worktree for task implementation",
        "aliases": ["branch", "workspace"],
    },
    "knowledge_base": {
        "term": "Knowledge Base",
        "definition": "Project documentation (PRD, ERD, SRSD, UX)",
        "aliases": ["kb", "docs"],
    },
}


def get_bmad_term(key: str) -> str | None:
    """Get a BMAD glossary term by key."""
    entry = BMAD_GLOSSARY.get(key)
    return entry["term"] if entry else None


def get_native_term(key: str) -> str | None:
    """Get a native glossary term by key."""
    entry = NATIVE_GLOSSARY.get(key)
    return entry["term"] if entry else None


def find_by_alias(alias: str, glossary: dict[str, GlossaryTerms]) -> str | None:
    """Find a glossary key by alias."""
    alias_lower = alias.lower()
    for key, entry in glossary.items():
        if alias_lower in [a.lower() for a in entry["aliases"]]:
            return key
    return None
