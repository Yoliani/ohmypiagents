/**
 * Context Injector Hook
 *
 * Automatically injects AGENTS.md, README.md, and project rules into agent context.
 * Inspired by oh-my-openagent's context-injector:
 * https://github.com/code-yeongyu/oh-my-openagent/tree/master/src/hooks/context-injector
 *
 * Behavior:
 * - On session_start: reads project AGENTS.md if present
 * - On session_start: reads project README.md if present
 * - On agent_before_run: injects relevant rules based on agent type
 * - Respects file size limits (max 10k chars per file)
 */

import { readFileSync, existsSync } from "fs";
import { join, dirname } from "path";
import type { HookEvent, HookContext, HookResult } from "../types.js";

/** Maximum characters to inject per file */
const MAX_FILE_CHARS = 10_000;

/** Files to look for in project root */
const CONTEXT_FILES = ["AGENTS.md", "README.md", "CONTRIBUTING.md"] as const;

/**
 * Safely read a file and return its content.
 * Returns null if the file doesn't exist or can't be read.
 */
function safeReadFile(filePath: string): string | null {
	if (!existsSync(filePath)) return null;

	try {
		const content = readFileSync(filePath, "utf-8");
		return content.slice(0, MAX_FILE_CHARS);
	} catch {
		return null;
	}
}

/**
 * Collect context files from the project directory.
 */
function collectContextFiles(projectDir: string): string[] {
	const files: string[] = [];

	for (const fileName of CONTEXT_FILES) {
		const filePath = join(projectDir, fileName);
		const content = safeReadFile(filePath);
		if (content) {
			files.push(
				`\n--- ${fileName} ---\n${content}\n--- end ${fileName} ---\n`,
			);
		}
	}

	return files;
}

/**
 * Collect directory-specific AGENTS.md files by walking up the directory tree.
 */
function collectDirectoryAgents(startDir: string, maxDepth = 5): string[] {
	const files: string[] = [];
	let currentDir = startDir;

	for (let i = 0; i < maxDepth; i++) {
		const agentsPath = join(currentDir, "AGENTS.md");
		const content = safeReadFile(agentsPath);
		if (content) {
			files.push(
				`\n--- AGENTS.md (${currentDir}) ---\n${content}\n--- end AGENTS.md ---\n`,
			);
		}

		const parent = dirname(currentDir);
		if (parent === currentDir) break; // Reached root
		currentDir = parent;
	}

	return files;
}

/**
 * Hook that injects project context files into agent context.
 */
export function createContextInjectorHook() {
	return {
		id: "context-injector",
		name: "Context Injector",
		description:
			"Automatically injects AGENTS.md, README.md, and project rules into agent context",
		events: ["session_start", "agent_before_run"] as HookEvent[],
		priority: 1,
		handler: async (
			event: HookEvent,
			context: HookContext,
		): Promise<HookResult> => {
			const projectDir = (context.data?.projectDir as string) ?? process.cwd();

			if (event === "session_start") {
				const contextFiles = collectContextFiles(projectDir);
				if (contextFiles.length > 0) {
					return {
						shouldContinue: true,
						message: `Injected ${contextFiles.length} context file(s)`,
						modification: {
							contextInjection: contextFiles.join(""),
						},
					};
				}
			}

			if (event === "agent_before_run") {
				const dirAgents = collectDirectoryAgents(projectDir);
				if (dirAgents.length > 0) {
					return {
						shouldContinue: true,
						message: `Injected ${dirAgents.length} directory agent file(s)`,
						modification: {
							contextInjection: dirAgents.join(""),
						},
					};
				}
			}

			return { shouldContinue: true };
		},
	};
}
