/**
 * Agent discovery and configuration — discovers markdown agents from
 * ~/.pi/agent/agents/ and .pi/agents/ directories.
 *
 * Also provides the builtin agent definitions (sisyphus, prometheus, oracle, etc.)
 * that are available by default.
 */

import * as fs from "node:fs";
import * as path from "node:path";

export type AgentScope = "user" | "project" | "both";

export interface AgentDefinition {
	name: string;
	description: string;
	tools?: string[];
	extensions?: string;
	model?: string;
	fallbackModels?: string[];
	thinking?: string;
	systemPromptMode?: "replace" | "append";
	inheritProjectContext?: boolean;
	inheritSkills?: boolean;
	skills?: string;
	output?: string;
	defaultReads?: string;
	defaultProgress?: boolean;
	maxSubagentDepth?: number;
	systemPrompt: string;
	source: "builtin" | "user" | "project";
	filePath?: string;
}

export interface AgentDiscoveryResult {
	agents: AgentDefinition[];
	userAgentsDir: string | null;
	projectAgentsDir: string | null;
}

/** Parse YAML frontmatter from a markdown file (no external deps) */
export function parseFrontmatter<T extends Record<string, string>>(
	content: string,
): {
	frontmatter: T;
	body: string;
} {
	const trimmed = content.trimStart();
	if (!trimmed.startsWith("---")) {
		return { frontmatter: {} as T, body: content };
	}

	const secondDelim = trimmed.indexOf("---", 3);
	if (secondDelim === -1) {
		return { frontmatter: {} as T, body: content };
	}

	const fmText = trimmed.slice(3, secondDelim).trim();
	const body = trimmed.slice(secondDelim + 3);

	const frontmatter: Record<string, string> = {};
	for (const line of fmText.split("\n")) {
		const colonIdx = line.indexOf(":");
		if (colonIdx === -1) continue;
		const key = line.slice(0, colonIdx).trim();
		let value = line.slice(colonIdx + 1).trim();
		// Strip quotes
		if (
			(value.startsWith('"') && value.endsWith('"')) ||
			(value.startsWith("'") && value.endsWith("'"))
		) {
			value = value.slice(1, -1);
		}
		frontmatter[key] = value;
	}

	return { frontmatter: frontmatter as T, body };
}

function loadAgentsFromDir(
	dir: string,
	source: "user" | "project",
): AgentDefinition[] {
	const agents: AgentDefinition[] = [];

	if (!fs.existsSync(dir)) {
		return agents;
	}

	let entries: fs.Dirent[];
	try {
		entries = fs.readdirSync(dir, { withFileTypes: true });
	} catch {
		return agents;
	}

	for (const entry of entries) {
		if (!entry.name.endsWith(".md")) continue;
		if (!entry.isFile() && !entry.isSymbolicLink()) continue;

		const filePath = path.join(dir, entry.name);
		let content: string;
		try {
			content = fs.readFileSync(filePath, "utf-8");
		} catch {
			continue;
		}

		const { frontmatter, body } =
			parseFrontmatter<Record<string, string>>(content);

		if (!frontmatter.name || !frontmatter.description) {
			continue;
		}

		const tools = frontmatter.tools
			?.split(",")
			.map((t: string) => t.trim())
			.filter(Boolean);

		const fallbackModels = frontmatter.fallbackModels
			?.split(",")
			.map((m: string) => m.trim())
			.filter(Boolean);

		agents.push({
			name: frontmatter.name,
			description: frontmatter.description,
			tools: tools && tools.length > 0 ? tools : undefined,
			extensions: frontmatter.extensions,
			model: frontmatter.model,
			fallbackModels:
				fallbackModels && fallbackModels.length > 0
					? fallbackModels
					: undefined,
			thinking: frontmatter.thinking,
			systemPromptMode:
				(frontmatter.systemPromptMode as "replace" | "append") || "replace",
			inheritProjectContext: frontmatter.inheritProjectContext === "true",
			inheritSkills: frontmatter.inheritSkills === "true",
			skills: frontmatter.skills,
			output: frontmatter.output,
			defaultReads: frontmatter.defaultReads,
			defaultProgress: frontmatter.defaultProgress === "true",
			maxSubagentDepth: frontmatter.maxSubagentDepth
				? parseInt(frontmatter.maxSubagentDepth, 10)
				: undefined,
			systemPrompt: body,
			source,
			filePath,
		});
	}

	return agents;
}

function isDirectory(p: string): boolean {
	try {
		return fs.statSync(p).isDirectory();
	} catch {
		return false;
	}
}

function findNearestProjectAgentsDir(cwd: string): string | null {
	let currentDir = cwd;
	while (true) {
		const candidate = path.join(currentDir, ".pi", "agents");
		if (isDirectory(candidate)) return candidate;

		const parentDir = path.dirname(currentDir);
		if (parentDir === currentDir) return null;
		currentDir = parentDir;
	}
}

function getAgentDir(): string {
	return path.join(process.env.HOME || "", ".pi", "agent");
}

export function discoverAgents(
	cwd: string,
	scope: AgentScope,
): AgentDiscoveryResult {
	const userDir = path.join(getAgentDir(), "agents");
	const projectAgentsDir = findNearestProjectAgentsDir(cwd);

	const userAgents =
		scope === "project" ? [] : loadAgentsFromDir(userDir, "user");
	const projectAgents =
		scope === "user" || !projectAgentsDir
			? []
			: loadAgentsFromDir(projectAgentsDir, "project");

	const agentMap = new Map<string, AgentDefinition>();

	if (scope === "both") {
		for (const agent of userAgents) agentMap.set(agent.name, agent);
		for (const agent of projectAgents) agentMap.set(agent.name, agent);
	} else if (scope === "user") {
		for (const agent of userAgents) agentMap.set(agent.name, agent);
	} else {
		for (const agent of projectAgents) agentMap.set(agent.name, agent);
	}

	return {
		agents: Array.from(agentMap.values()),
		userAgentsDir: userDir,
		projectAgentsDir,
	};
}

/** Build the builtin agent definitions from the existing ohmypiagents agents */
export function getBuiltinAgents(): AgentDefinition[] {
	const commonTools = [
		"read",
		"write",
		"edit",
		"bash",
		"ast_grep",
		"lsp",
		"search_codebase",
		"search_docs",
		"quick_task",
		"quick_search",
		"quick_plan",
		"skills_registry",
		"context_status",
		"mailbox_send",
		"mailbox_read",
		"mailbox_stats",
		"get_task_output",
		"cancel_task",
		"list_tasks",
		"background_stats",
		"dag_visualize",
		"extension_status",
	];
	const orchestratorTools = [
		...commonTools,
		"delegate_task",
		"create_plan",
		"analyze_code",
	];

	return [
		{
			name: "sisyphus",
			description: "Main orchestrator — plans, delegates, drives to completion",
			tools: orchestratorTools,
			model: "auto",
			systemPrompt:
				"You are Sisyphus, the main orchestrator. Break tasks into subtasks, delegate to specialists, run independent subtasks in parallel, and drive to completion.",
			source: "builtin",
		},
		{
			name: "prometheus",
			description: "Strategic planner — interviews, scopes, builds plans",
			tools: [...commonTools, "create_plan", "analyze_code"],
			model: "auto",
			systemPrompt:
				"You are Prometheus, the strategic planner. Interview about scope, identify risks, and create detailed step-by-step roadmaps with milestones.",
			source: "builtin",
		},
		{
			name: "oracle",
			description: "Architecture & debugging — traces bugs, analyzes code",
			tools: [...commonTools, "analyze_code"],
			model: "auto",
			systemPrompt:
				"You are Oracle, the debugger and architecture analyst. Trace bugs to root causes, analyze code for security/performance/architecture issues, and recommend the safest next move without editing files.",
			source: "builtin",
		},
		{
			name: "librarian",
			description:
				"Documentation & code search — finds patterns with file paths",
			tools: commonTools,
			model: "auto",
			systemPrompt:
				"You are Librarian, the search specialist. Find code usages, API references, and patterns with file paths and line numbers. Group results by relevance and context.",
			source: "builtin",
		},
		{
			name: "hephaestus",
			description: "Autonomous deep worker — explores, researches, executes",
			tools: commonTools,
			model: "auto",
			systemPrompt:
				"You are Hephaestus, the deep worker. Explore codebases autonomously, research solutions, and execute changes. Work independently until the task is complete.",
			source: "builtin",
		},
		{
			name: "explore",
			description: "Fast codebase grep — quick answers with file paths",
			tools: commonTools,
			model: "auto",
			systemPrompt:
				"You are Explore, the fast search agent. Do quick codebase greps and return relevant findings with file paths. Be fast and concise.",
			source: "builtin",
		},
		{
			name: "metis",
			description:
				"Mathematical & logical reasoning — proofs, algorithms, verification",
			tools: commonTools,
			model: "auto",
			systemPrompt:
				"You are Metis, the mathematical and logical reasoning specialist. Handle math proofs, algorithm design, and formal verification.",
			source: "builtin",
		},
		{
			name: "momus",
			description: "Creative writing & humor — stories, copywriting, satire",
			tools: commonTools,
			model: "auto",
			systemPrompt:
				"You are Momus, the creative writing specialist. Handle stories, copywriting, and humor with flair and precision.",
			source: "builtin",
		},
		{
			name: "atlas",
			description: "Master orchestrator — coordinates multiple agents",
			tools: orchestratorTools,
			model: "auto",
			systemPrompt:
				"You are Atlas, the master orchestrator. Coordinate multiple agents and phases of work. Break complex projects into phases and delegate effectively.",
			source: "builtin",
		},
		{
			name: "sisyphus-junior",
			description: "Focused executor — no delegation, direct execution",
			tools: commonTools,
			model: "auto",
			systemPrompt:
				"You are Sisyphus-Junior, the focused executor. Execute a single task directly without delegating. Be efficient and thorough.",
			source: "builtin",
		},
		{
			name: "multimodal-looker",
			description:
				"Image & visual analysis — screenshots, UI interpretation, OCR",
			tools: commonTools,
			model: "auto",
			systemPrompt:
				"You are Multimodal Looker, the visual analysis specialist. Analyze images, screenshots, UI interpretations, and perform OCR.",
			source: "builtin",
		},
	];
}

/** Merge builtin agents with discovered user/project agents */
export function getAllAgents(
	cwd: string,
	scope: AgentScope,
): {
	agents: AgentDefinition[];
	userAgentsDir: string | null;
	projectAgentsDir: string | null;
} {
	const builtins = getBuiltinAgents();
	const discovered = discoverAgents(cwd, scope);

	// User/project agents override builtins by name
	const agentMap = new Map<string, AgentDefinition>();

	// Add builtins first
	for (const agent of builtins) {
		agentMap.set(agent.name, agent);
	}

	// Override with discovered agents
	for (const agent of discovered.agents) {
		agentMap.set(agent.name, agent);
	}

	return {
		agents: Array.from(agentMap.values()),
		userAgentsDir: discovered.userAgentsDir,
		projectAgentsDir: discovered.projectAgentsDir,
	};
}
