/**
 * XAHEEN Shared Services Index
 *
 * All integration services with unified auth pattern:
 * - OAuth (when available)
 * - API Key (always)
 */

// GitHub
export { githubService, GitHubService } from './github';
export type { GitHubRepo, GitHubUser, ImportResult, CreateRepoResult } from './github';

// OpenAI
export { openaiService, OpenAIService } from './openai';
export type { OpenAIModel } from './openai';

// Claude/Anthropic
export { claudeService, ClaudeService, CLAUDE_MODELS } from './claude';
export type { ClaudeModel } from './claude';

// Perplexity
export { perplexityService, PerplexityService, PERPLEXITY_MODELS } from './perplexity';
export type { PerplexityModel } from './perplexity';

// Notion
export { notionService, NotionService } from './notion';
export type { NotionPage, NotionDatabase } from './notion';

// Slack
export { slackService, SlackService } from './slack';
export type { SlackChannel, SlackUser } from './slack';
