/**
 * Agent registry — builds agents dynamically using the prompt builder.
 *
 * Inspired by oh-my-openagent's dynamic-agent-prompt-builder.ts:
 * https://github.com/code-yeongyu/oh-my-openagent/blob/master/src/agents/dynamic-agent-prompt-builder.ts
 *
 * Agents are constructed with context-aware prompts that include
 * available tools, skills, and categories — making them adaptive.
 */

import type { AgentConfig } from "../types";
import type {
	AvailableAgent,
	AvailableTool,
	AvailableSkill,
	AvailableCategory,
} from "./dynamic-prompt-builder";
import type { ConfigSchema } from "../config/schema.js";
import { createSisyphusAgent } from "./sisyphus";
import { createSisyphusJuniorAgent } from "./sisyphus-junior";
import { createAtlasAgent } from "./atlas";
import { createPrometheusAgent } from "./prometheus";
import { createOracleAgent } from "./oracle";
import { createLibrarianAgent } from "./librarian";
import { createHephaestusAgent } from "./hephaestus";
import { createExploreAgent } from "./explore";
import { createMetisAgent } from "./metis";
import { createMomusAgent } from "./momus";
import { createMultimodalLookerAgent } from "./multimodal-looker";

// ─── Convert SkillInstance to AvailableSkill ───

// ─── Available Agent Metadata ───

const AVAILABLE_AGENTS: AvailableAgent[] = [
	{
		name: "sisyphus",
		label: "Sisyphus",
		description: "Main orchestrator — plans, delegates, drives to completion",
		category: "advisor",
		cost: "EXPENSIVE",
		keyTrigger: "Complex task with 2+ subtasks → delegate to Sisyphus",
	},
	{
		name: "sisyphus-junior",
		label: "Sisyphus-Junior",
		description: "Focused executor — no delegation, direct execution",
		category: "specialist",
		cost: "CHEAP",
		keyTrigger: "Single focused task → use Sisyphus-Junior",
	},
	{
		name: "atlas",
		label: "Atlas",
		description: "Master orchestrator — coordinates multiple agents",
		category: "advisor",
		cost: "EXPENSIVE",
		keyTrigger: "Multi-phase project → use Atlas",
	},
	{
		name: "prometheus",
		label: "Prometheus",
		description: "Strategic planner — interviews, scopes, builds plans",
		category: "advisor",
		cost: "CHEAP",
		keyTrigger: "Need planning before coding → use Prometheus",
	},
	{
		name: "oracle",
		label: "Oracle",
		description: "Architecture & debugging — traces bugs, analyzes code",
		category: "specialist",
		cost: "CHEAP",
		keyTrigger: "Debugging or architecture review → use Oracle",
	},
	{
		name: "librarian",
		label: "Librarian",
		description: "Documentation & code search — finds patterns with file paths",
		category: "utility",
		cost: "FREE",
		keyTrigger: "Need to search docs/code → use Librarian",
	},
	{
		name: "hephaestus",
		label: "Hephaestus",
		description: "Autonomous deep worker — explores, researches, executes",
		category: "specialist",
		cost: "CHEAP",
		keyTrigger: "Autonomous exploration → use Hephaestus",
	},
	{
		name: "explore",
		label: "Explore",
		description: "Fast codebase grep — quick answers with file paths",
		category: "exploration",
		cost: "FREE",
		keyTrigger: "2+ modules involved → fire Explore",
	},
	{
		name: "metis",
		label: "Metis",
		description:
			"Mathematical & logical reasoning — proofs, algorithms, verification",
		category: "specialist",
		cost: "CHEAP",
		keyTrigger:
			"Math proofs, algorithm design, formal verification → use Metis",
	},
	{
		name: "momus",
		label: "Momus",
		description: "Creative writing & humor — stories, copywriting, satire",
		category: "specialist",
		cost: "CHEAP",
		keyTrigger: "Creative writing, humor, copywriting → use Momus",
	},
	{
		name: "multimodal-looker",
		label: "Multimodal Looker",
		description:
			"Image & visual analysis — screenshots, UI interpretation, OCR",
		category: "specialist",
		cost: "CHEAP",
		keyTrigger: "Image analysis, screenshot review → use Multimodal Looker",
	},
];

// ─── Available Tool Metadata ───

const AVAILABLE_TOOLS: AvailableTool[] = [
	{
		name: "delegate_task",
		description:
			"Delegate subtasks to specialist agents for parallel execution",
		category: "command",
		cost: "CHEAP",
		promptSnippet:
			"Delegate subtasks to specialist agents for parallel execution",
		promptGuidelines: [
			"Use delegate_task when you can parallelize independent subtasks",
			"Choose the right agent for each subtask based on their specialty",
			"Be specific about expected output and acceptance criteria",
			"Run independent subtasks simultaneously, not sequentially",
			"Always verify delegated results when they complete",
		],
	},
	{
		name: "create_plan",
		description: "Build detailed execution plans with milestones and risks",
		category: "command",
		cost: "FREE",
		promptSnippet:
			"Create detailed execution plans with milestones, risks, and parallelization opportunities",
		promptGuidelines: [
			"Use create_plan before starting complex tasks",
			"Plans should include milestones, dependencies, and risk assessments",
			"Suggest parallelization where possible",
			"Always ask clarifying questions if scope is unclear",
		],
	},
	{
		name: "analyze_code",
		description:
			"Deep code analysis for security, performance, architecture, or refactoring",
		category: "lsp",
		cost: "CHEAP",
		promptSnippet:
			"Analyze code for security, performance, architecture, or refactoring",
		promptGuidelines: [
			"Use analyze_code for deep analysis of files, functions, or patterns",
			"Specify the analysis type: security, performance, architecture, or refactoring",
			"Provide the target file path or code snippet",
			"Analysis results are stored and can be referenced later",
		],
	},
	{
		name: "search_docs",
		description: "Search documentation, codebase, and patterns with file paths",
		category: "search",
		cost: "FREE",
		promptSnippet:
			"Search documentation, codebase, and patterns with file paths",
		promptGuidelines: [
			"Use search_docs to find code usages, API references, and patterns",
			"Specify the search type: code, docs, or pattern",
			"Librarian always provides file paths and line numbers",
			"Group results by relevance and context",
		],
	},
];

// ─── Available Category Metadata ───

const AVAILABLE_CATEGORIES: AvailableCategory[] = [
	{
		name: "Planning & Strategy",
		description: "Agents and tools for planning, scoping, and strategy",
		agents: ["prometheus", "atlas"],
		tools: ["create_plan"],
		skills: [],
		delegationGuide:
			"Use Prometheus for detailed planning, Atlas for multi-agent coordination",
	},
	{
		name: "Debugging & Analysis",
		description: "Agents and tools for debugging, analysis, and code review",
		agents: ["oracle"],
		tools: ["analyze_code"],
		skills: [],
		delegationGuide: "Use Oracle for debugging, trace root causes not symptoms",
	},
	{
		name: "Search & Exploration",
		description: "Agents and tools for searching codebases and documentation",
		agents: ["librarian", "explore"],
		tools: ["search_docs"],
		skills: [],
		delegationGuide: "Use Librarian for deep search, Explore for quick grep",
	},
	{
		name: "Execution & Deep Work",
		description: "Agents and tools for autonomous execution and deep work",
		agents: ["hephaestus", "sisyphus-junior"],
		tools: [],
		skills: [],
		delegationGuide:
			"Use Hephaestus for autonomous exploration, Sisyphus-Junior for focused execution",
	},
];

// ─── Agent Factory ───

export function buildAgents(
	skills: AvailableSkill[] = [],
	configOverrides?: ConfigSchema,
): Record<string, AgentConfig> {
	const agentOverrides = configOverrides?.agents || {};

	function applyOverrides(
		agent: AgentConfig,
		override: Record<string, any>,
	): AgentConfig {
		if (override.model !== undefined && override.model !== "auto") {
			agent.model = override.model;
		}
		if (override.temperature !== undefined) {
			agent.temperature = override.temperature;
		}
		if (override.enabled !== undefined) {
			agent.enabled = override.enabled;
		}
		return agent;
	}

	const agents: Record<string, AgentConfig> = {
		sisyphus: createSisyphusAgent(
			AVAILABLE_AGENTS,
			AVAILABLE_TOOLS,
			skills,
			AVAILABLE_CATEGORIES,
		),
		"sisyphus-junior": createSisyphusJuniorAgent(AVAILABLE_TOOLS, skills),
		atlas: createAtlasAgent(
			AVAILABLE_AGENTS,
			AVAILABLE_TOOLS,
			skills,
			AVAILABLE_CATEGORIES,
		),
		prometheus: createPrometheusAgent(AVAILABLE_AGENTS, AVAILABLE_TOOLS),
		oracle: createOracleAgent(AVAILABLE_TOOLS),
		librarian: createLibrarianAgent(AVAILABLE_TOOLS),
		hephaestus: createHephaestusAgent(AVAILABLE_TOOLS, skills),
		explore: createExploreAgent(AVAILABLE_TOOLS),
		metis: createMetisAgent(AVAILABLE_TOOLS),
		momus: createMomusAgent(AVAILABLE_TOOLS),
		"multimodal-looker": createMultimodalLookerAgent(AVAILABLE_TOOLS),
	};

	// Apply config overrides per agent
	for (const [name, override] of Object.entries(agentOverrides)) {
		if (agents[name]) {
			agents[name] = applyOverrides(agents[name], override);
		}
	}

	return agents;
}

// ─── Default Agents (backward compatible) ───

export const DEFAULT_AGENTS = buildAgents();

export const DEFAULT_CONFIG = {
	agents: DEFAULT_AGENTS,
	background: {
		maxConcurrent: 3,
		timeout: 300000, // 5 minutes
	},
	defaults: {
		orchestrator: "sisyphus",
		planner: "prometheus",
		debugger: "oracle",
	},
};
