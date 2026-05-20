/**
 * Directory Agents/README Injector Hook
 *
 * Injects directory-specific AGENTS.md files for context-aware agent behavior.
 * Inspired by oh-my-openagent's directory-agents-injector and directory-readme-injector:
 * https://github.com/code-yeongyu/oh-my-openagent/tree/master/src/hooks
 *
 * Behavior:
 * - Walks up the directory tree from the current file
 * - Collects AGENTS.md files at each level
 * - Injects them in order (closest first, root last)
 * - Limits total injected content to 5k chars
 */

import { readFileSync, existsSync } from "fs";
import { join, dirname } from "path";
import type { HookEvent, HookContext, HookResult } from "../types.js";

/** Maximum total characters for directory context injection */
const MAX_DIR_CONTEXT_CHARS = 5_000;

/**
 * Safely read a file and return its content.
 * Returns null if the file doesn't exist or can't be read.
 */
function safeReadFile(filePath: string): string | null {
	if (!existsSync(filePath)) return null;

	try {
		return readFileSync(filePath, "utf-8");
	} catch {
		return null;
	}
}

/**
 * Collect directory-specific AGENTS.md files by walking up the directory tree.
 * Returns files in order from closest to root.
 */
function collectDirectoryAgents(
	startDir: string,
	maxDepth = 5,
): { path: string; content: string }[] {
	const files: { path: string; content: string }[] = [];
	let currentDir = startDir;

	for (let i = 0; i < maxDepth; i++) {
		const agentsPath = join(currentDir, "AGENTS.md");
		const content = safeReadFile(agentsPath);
		if (content) {
			files.push({
				path: currentDir,
				content,
			});
		}

		const parent = dirname(currentDir);
		if (parent === currentDir) break; // Reached root
		currentDir = parent;
	}

	return files;
}

/**
 * Collect directory-specific README.md files.
 */
function collectDirectoryReadmes(startDir: string, maxDepth = 3): string[] {
	const files: string[] = [];
	let currentDir = startDir;

	for (let i = 0; i < maxDepth; i++) {
		const readmePath = join(currentDir, "README.md");
		const content = safeReadFile(readmePath);
		if (content) {
			files.push(content);
		}

		const parent = dirname(currentDir);
		if (parent === currentDir) break;
		currentDir = parent;
	}

	return files;
}

/**
 * Hook that injects directory-specific context files.
 */
export function createDirectoryInjectorHook() {
	return {
		id: "directory-injector",
		name: "Directory Injector",
		description:
			"Injects directory-specific AGENTS.md and README.md files for context-aware behavior",
		events: ["agent_before_run"] as HookEvent[],
		priority: 2,
		handler: async (
			event: HookEvent,
			context: HookContext,
		): Promise<HookResult> => {
			if (event !== "agent_before_run") return { shouldContinue: true };

			const projectDir = (context.data?.projectDir as string) ?? process.cwd();
			const currentFile =
				(context.data?.currentFile as string | undefined) ?? "";

			// Use current file's directory if available, otherwise project dir
			const startDir = currentFile
				? dirname(join(projectDir, currentFile))
				: projectDir;

			const agents = collectDirectoryAgents(startDir);
			const readmes = collectDirectoryReadmes(startDir);

			if (agents.length === 0 && readmes.length === 0) {
				return { shouldContinue: true };
			}

			// Build injection content with size limit
			let injection = "";
			const parts: string[] = [];

			for (const agent of agents) {
				parts.push(
					`\n--- Directory AGENTS.md (${agent.path}) ---\n${agent.content}\n--- end ---\n`,
				);
			}

			for (const readme of readmes) {
				parts.push(`\n--- Directory README.md ---\n${readme}\n--- end ---\n`);
			}

			// Respect size limit
			for (const part of parts) {
				if (injection.length + part.length <= MAX_DIR_CONTEXT_CHARS) {
					injection += part;
				} else {
					// Add partial content with truncation notice
					const remaining = MAX_DIR_CONTEXT_CHARS - injection.length;
					if (remaining > 50) {
						injection += part.slice(0, remaining) + "\n... [truncated]\n";
					}
					break;
				}
			}

			if (injection) {
				return {
					shouldContinue: true,
					message: `Injected ${agents.length} AGENTS.md(s) and ${readmes.length} README.md(s)`,
					modification: {
						contextInjection: injection,
					},
				};
			}

			return { shouldContinue: true };
		},
	};
}
