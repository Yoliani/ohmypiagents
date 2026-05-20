/**
 * Atlas — Master Orchestrator Agent
 *
 * The master orchestrator that coordinates multiple agent instances,
 * manages task dependencies, and handles complex multi-phase projects.
 * Uses the dynamic prompt builder to generate context-aware prompts.
 */

import type { AgentConfig } from "../types";
import type {
	AvailableAgent,
	AvailableTool,
	AvailableSkill,
	AvailableCategory,
} from "./dynamic-prompt-builder";
import { buildAtlasPrompt } from "./dynamic-prompt-builder";

export function createAtlasAgent(
	agents: AvailableAgent[] = [],
	tools: AvailableTool[] = [],
	skills: AvailableSkill[] = [],
	categories: AvailableCategory[] = [],
): AgentConfig {
	return {
		name: "atlas",
		label: "Atlas",
		icon: "🌐",
		model: "auto",
		temperature: 0.1,
		systemPrompt: buildAtlasPrompt(agents, tools, skills, categories),
		enabled: true,
	};
}
