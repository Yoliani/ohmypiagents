/**
 * Librarian — Documentation & Code Search Agent
 *
 * Finds relevant patterns, docs, and code with file paths and line numbers.
 */

import type { AgentConfig } from "../types";
import type { AvailableTool } from "./dynamic-prompt-builder";
import { buildLibrarianPrompt } from "./dynamic-prompt-builder";

export function createLibrarianAgent(tools: AvailableTool[] = []): AgentConfig {
	return {
		name: "librarian",
		label: "Librarian",
		icon: "📚",
		model: "auto",
		temperature: 0.1,
		systemPrompt: buildLibrarianPrompt(tools),
		enabled: true,
	};
}
