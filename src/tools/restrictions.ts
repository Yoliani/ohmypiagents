/**
 * Tool restrictions for ohmypiagents
 *
 * Provides per-agent tool permission checking. Inspired by oh-my-openagent's
 * tool restriction system where each agent has a whitelist of allowed tools.
 */

export interface ToolRestrictionsConfig {
	[agentName: string]: string[]; // agent name → allowed tool names
}

export class ToolRestrictionsManager {
	private restrictions: ToolRestrictionsConfig = {};

	/** Set tool restrictions for an agent */
	set(agentName: string, allowedTools: string[]): void {
		this.restrictions[agentName] = allowedTools;
	}

	/** Check if an agent can use a specific tool */
	canUse(agentName: string, toolName: string): boolean {
		const allowed = this.restrictions[agentName];
		// No restrictions = all tools allowed
		if (!allowed) return true;
		// Empty list = no tools allowed
		if (allowed.length === 0) return false;
		// Check whitelist
		return allowed.includes(toolName);
	}

	/** Get allowed tools for an agent */
	getAllowedTools(agentName: string): string[] {
		return this.restrictions[agentName] || [];
	}

	/** Get all restrictions */
	getAll(): ToolRestrictionsConfig {
		return { ...this.restrictions };
	}

	/** Get stats */
	getStats(): {
		total: number;
		restricted: number;
		unrestricted: number;
	} {
		const total = Object.keys(this.restrictions).length;
		const unrestricted = Object.keys(DEFAULT_RESTRICTIONS).filter(
			(agent) => !this.restrictions[agent],
		).length;
		return {
			total,
			restricted: total - unrestricted,
			unrestricted,
		};
	}
}

/** Default tool restrictions per agent */
export const DEFAULT_RESTRICTIONS: ToolRestrictionsConfig = {
	// Sisyphus (orchestrator) — full access
	sisyphus: ["delegate_task", "create_plan", "analyze_code", "search_docs"],
	// Prometheus (planner) — planning + search
	prometheus: ["create_plan", "search_docs"],
	// Oracle (debugger) — analysis + search
	oracle: ["analyze_code", "search_docs"],
	// Librarian (search) — search only
	librarian: ["search_docs"],
	// Hephaestus (deep worker) — delegation + analysis + search
	hephaestus: ["delegate_task", "analyze_code", "search_docs"],
	// Explore (fast search) — search only
	explore: ["search_docs"],
	// Sisyphus-Junior (focused executor) — no delegation
	"sisyphus-junior": ["analyze_code", "search_docs"],
};

/** Create a manager with default restrictions */
export function createDefaultRestrictionsManager(): ToolRestrictionsManager {
	const manager = new ToolRestrictionsManager();
	for (const [agent, tools] of Object.entries(DEFAULT_RESTRICTIONS)) {
		manager.set(agent, tools);
	}
	return manager;
}
