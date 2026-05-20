/**
 * Sisyphus — Main Orchestrator Agent
 *
 * The primary orchestrator that breaks down tasks, delegates to specialists,
 * and drives execution to completion. Uses dynamic prompt building
 * based on available agents, tools, skills, and categories.
 */

import type { AgentConfig } from "../types";
import type {
	AvailableAgent,
	AvailableTool,
	AvailableSkill,
	AvailableCategory,
} from "./dynamic-prompt-builder";
import { buildSisyphusPrompt } from "./dynamic-prompt-builder";

export function createSisyphusAgent(
	agents: AvailableAgent[] = [],
	tools: AvailableTool[] = [],
	skills: AvailableSkill[] = [],
	categories: AvailableCategory[] = [],
): AgentConfig {
	return {
		name: "sisyphus",
		label: "Sisyphus",
		icon: "⚙️",
		model: "auto",
		temperature: 0.2,
		systemPrompt: buildSisyphusPrompt(agents, tools, skills, categories, {
			includeExplore: true,
			includeLibrarian: true,
			includeDelegationTable: true,
			includeKeyTriggers: true,
		}),
		enabled: true,
	};
}
