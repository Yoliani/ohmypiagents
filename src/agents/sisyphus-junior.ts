/**
 * Sisyphus-Junior — Focused Executor Agent
 *
 * A focused executor that runs tasks directly without delegation.
 * Same discipline as Sisyphus but no delegation allowed — just execution.
 * Uses the dynamic prompt builder to generate context-aware prompts.
 */

import type { AgentConfig } from "../types";
import type { AvailableTool, AvailableSkill } from "./dynamic-prompt-builder";
import { buildSisyphusJuniorPrompt } from "./dynamic-prompt-builder";

export function createSisyphusJuniorAgent(
	tools: AvailableTool[] = [],
	skills: AvailableSkill[] = [],
): AgentConfig {
	return {
		name: "sisyphus-junior",
		label: "Sisyphus-Junior",
		icon: "⚡",
		model: "auto",
		temperature: 0.2,
		systemPrompt: buildSisyphusJuniorPrompt(tools, skills),
		enabled: true,
	};
}
