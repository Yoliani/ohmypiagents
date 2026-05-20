/**
 * Configuration schema for ohmypiagents
 *
 * Defines the structure and validation for the extension's configuration file.
 * Inspired by oh-my-openagent's config system.
 */

export interface AgentConfigSchema {
	name: string;
	label: string;
	icon: string;
	model: string | "auto";
	temperature: number;
	enabled: boolean;
	permissions?: string[];
}

export interface BackgroundConfigSchema {
	maxConcurrent: number;
	timeout: number;
	pollingIntervalMs: number;
	taskTTL: number;
}

export interface BrowserAutomationConfigSchema {
	enabled: boolean;
	provider: "playwright-cli";
	browser: "chromium" | "firefox" | "webkit";
	headed: boolean;
}

export interface DefaultsConfigSchema {
	orchestrator: string;
	planner: string;
	debugger: string;
}

export interface ConfigSchema {
	version: string;
	agents: Record<string, Partial<AgentConfigSchema>>;
	background: Partial<BackgroundConfigSchema>;
	browser_automation: Partial<BrowserAutomationConfigSchema>;
	defaults: Partial<DefaultsConfigSchema>;
}

export const DEFAULT_SCHEMA: ConfigSchema = {
	version: "1.0.0",
	agents: {},
	background: {},
	browser_automation: {
		enabled: false,
		provider: "playwright-cli",
		browser: "chromium",
		headed: false,
	},
	defaults: {},
};
