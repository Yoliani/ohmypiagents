/**
 * Oracle — Architecture & Debugging Agent
 *
 * Traces bugs through the codebase, analyzes architecture, and suggests fixes.
 */

import type { AgentConfig } from "../types";
import type { AvailableTool } from "./dynamic-prompt-builder";
import { buildOraclePrompt } from "./dynamic-prompt-builder";

export function createOracleAgent(tools: AvailableTool[] = []): AgentConfig {
	return {
		name: "oracle",
		label: "Oracle",
		icon: "🔮",
		model: "auto",
		temperature: 0.3,
		systemPrompt: buildOraclePrompt(tools),
		enabled: true,
	};
}
