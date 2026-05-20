/**
 * Hephaestus — Autonomous Deep Worker Agent
 *
 * Explores, researches, and executes end-to-end without hand-holding.
 */

import type { AgentConfig } from "../types";
import type { AvailableTool, AvailableSkill } from "./dynamic-prompt-builder";
import { buildHephaestusPrompt } from "./dynamic-prompt-builder";

export function createHephaestusAgent(
	tools: AvailableTool[] = [],
	skills: AvailableSkill[] = [],
): AgentConfig {
	return {
		name: "hephaestus",
		label: "Hephaestus",
		icon: "🔨",
		model: "auto",
		temperature: 0.2,
		systemPrompt: buildHephaestusPrompt(tools, skills),
		enabled: true,
	};
}
