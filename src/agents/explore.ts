/**
 * Explore — Fast Codebase Search Agent
 *
 * Quick code grep and pattern finding with file paths and line numbers.
 */

import type { AgentConfig } from "../types";
import type { AvailableTool } from "./dynamic-prompt-builder";
import { buildExplorePrompt } from "./dynamic-prompt-builder";

export function createExploreAgent(tools: AvailableTool[] = []): AgentConfig {
	return {
		name: "explore",
		label: "Explore",
		icon: "🔍",
		model: "auto",
		temperature: 0.1,
		systemPrompt: buildExplorePrompt(tools),
		enabled: true,
	};
}
