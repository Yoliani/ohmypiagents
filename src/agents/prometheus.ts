/**
 * Prometheus — Strategic Planner Agent
 *
 * The planner that interviews users, builds detailed execution plans,
 * and identifies risks and parallelization opportunities.
 */

import type { AgentConfig } from "../types";
import type { AvailableAgent, AvailableTool } from "./dynamic-prompt-builder";
import { buildPrometheusPrompt } from "./dynamic-prompt-builder";

export function createPrometheusAgent(
	agents: AvailableAgent[] = [],
	tools: AvailableTool[] = [],
): AgentConfig {
	return {
		name: "prometheus",
		label: "Prometheus",
		icon: "🔥",
		model: "auto",
		temperature: 0.1,
		systemPrompt: buildPrometheusPrompt(agents, tools),
		enabled: true,
	};
}
