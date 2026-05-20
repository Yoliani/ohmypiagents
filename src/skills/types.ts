/**
 * Skills system types for ohmypiagents
 *
 * Defines the structure and interfaces for agent skills.
 * Skills are reusable modules that provide domain-specific capabilities
 * to agents, similar to MCP tools or plugin systems.
 */

export type SkillCategory =
	| "development"
	| "testing"
	| "documentation"
	| "deployment"
	| "security"
	| "devops"
	| "data"
	| "other";

export interface SkillMCPConfig {
	command: string;
	args?: string[];
	env?: Record<string, string>;
	timeout?: number;
}

export interface SkillDefinition {
	name: string;
	label: string;
	description: string;
	category?: SkillCategory;
	instructions: string;
	icon?: string;
	enabled?: boolean;
	mcpConfig?: SkillMCPConfig;
	requiredTools?: string[];
	context?: {
		includes?: string[]; // Files/patterns to include in context
		excludes?: string[]; // Files/patterns to exclude
	};
}

export interface SkillInstance extends SkillDefinition {
	id: string;
	loadedAt: number;
	agent: string;
}

export interface SkillsRegistry {
	skills: Map<string, SkillInstance>;
	enabledSkills: SkillInstance[];
}
