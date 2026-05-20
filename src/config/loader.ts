/**
 * Configuration loader for ohmypiagents
 *
 * Loads configuration from a JSON file, validates it against the schema,
 * and merges with defaults.
 *
 * Resolution order: local (project) -> global (~/.pi/agent/ohmyagents.json) -> defaults
 */

import { readFileSync, existsSync, writeFileSync } from "fs";
import { join } from "path";
import type { ConfigSchema } from "./schema.js";
import { DEFAULT_SCHEMA } from "./schema.js";

const CONFIG_FILENAMES = [
	"ohmypiagents.json",
	".ohmypiagents.json",
	"ohmypiagents.config.json",
];

const GLOBAL_CONFIG_DIR = join(process.env.HOME || "/", ".pi", "agent");
const GLOBAL_CONFIG_FILE = "ohmyagents.json";

export class ConfigError extends Error {
	constructor(
		message: string,
		public path?: string,
	) {
		super(message);
		this.name = "ConfigError";
	}
}

/**
 * Ensure the global config file exists. If missing, create it from the extension's
 * default config so the user has a starting point.
 */
export function ensureGlobalConfig(
	extensionDefaultConfig: string,
	log?: (level: "info" | "error", message: string) => void,
): void {
	const globalPath = join(GLOBAL_CONFIG_DIR, GLOBAL_CONFIG_FILE);
	if (!existsSync(globalPath)) {
		try {
			writeFileSync(globalPath, extensionDefaultConfig, "utf-8");
			log?.(
				"info",
				`Global config created at ${globalPath} from extension defaults`,
			);
		} catch {
			log?.("error", `Failed to create global config at ${globalPath}`);
		}
	}
}

export function loadConfig(
	baseDir: string = process.cwd(),
	log?: (level: "info" | "error", message: string) => void,
): ConfigSchema {
	// Try local config first
	const localConfig = loadFromDir(baseDir, log);
	if (localConfig) {
		log?.("info", "Using local config");
		return localConfig;
	}

	// Fall back to global config
	const globalConfig = loadGlobalConfig(log);
	if (globalConfig) {
		log?.("info", "Using global config");
		return globalConfig;
	}

	log?.("info", "No config file found, using defaults");
	return DEFAULT_SCHEMA;
}

function loadFromDir(
	dir: string,
	log?: (level: "info" | "error", message: string) => void,
): ConfigSchema | null {
	const configPath = findConfigFile(dir);
	if (!configPath) return null;

	try {
		const raw = readFileSync(configPath, "utf-8");
		const parsed = JSON.parse(raw);
		const validated = validateConfig(parsed, configPath);
		const merged = mergeWithDefaults(validated);
		log?.("info", `Config loaded from ${configPath}`);
		return merged;
	} catch (error) {
		if (error instanceof ConfigError) {
			log?.(
				"error",
				`${configPath}: ${error instanceof Error ? error.message : String(error)}`,
			);
		}
		log?.("info", `Skipping ${configPath}, falling back`);
		return null;
	}
}

function loadGlobalConfig(
	log?: (level: "info" | "error", message: string) => void,
): ConfigSchema | null {
	const globalPath = join(GLOBAL_CONFIG_DIR, GLOBAL_CONFIG_FILE);
	if (!existsSync(globalPath)) {
		return null;
	}

	try {
		const raw = readFileSync(globalPath, "utf-8");
		const parsed = JSON.parse(raw);
		const validated = validateConfig(parsed, globalPath);
		const merged = mergeWithDefaults(validated);
		log?.("info", `Global config loaded from ${globalPath}`);
		return merged;
	} catch (error) {
		if (error instanceof ConfigError) {
			log?.(
				"error",
				`${globalPath}: ${error instanceof Error ? error.message : String(error)}`,
			);
		}
		log?.("info", `Skipping global config, falling back to defaults`);
		return null;
	}
}

function findConfigFile(baseDir: string): string | null {
	for (const filename of CONFIG_FILENAMES) {
		const path = join(baseDir, filename);
		if (existsSync(path)) {
			return path;
		}
	}
	return null;
}

function validateConfig(input: any, path: string): ConfigSchema {
	if (!input || typeof input !== "object") {
		throw new ConfigError("Config must be a JSON object", path);
	}

	const schema: ConfigSchema = {
		version: input.version || DEFAULT_SCHEMA.version,
		agents: input.agents || {},
		background: input.background || {},
		browser_automation: input.browser_automation || {},
		defaults: input.defaults || {},
	};

	// Validate agents
	if (input.agents && typeof input.agents === "object") {
		for (const [name, agent] of Object.entries(input.agents)) {
			validateAgentConfig(agent, name, path);
		}
	}

	// Validate background config
	if (input.background && typeof input.background === "object") {
		const bg = input.background;
		if (
			bg.maxConcurrent !== undefined &&
			(!Number.isInteger(bg.maxConcurrent) || bg.maxConcurrent < 1)
		) {
			throw new ConfigError(
				"background.maxConcurrent must be a positive integer",
				path,
			);
		}
		if (
			bg.timeout !== undefined &&
			(!Number.isInteger(bg.timeout) || bg.timeout < 1000)
		) {
			throw new ConfigError("background.timeout must be at least 1000ms", path);
		}
	}

	// Validate defaults
	if (input.defaults && typeof input.defaults === "object") {
		const defaults = input.defaults;
		if (defaults.orchestrator && typeof defaults.orchestrator !== "string") {
			throw new ConfigError("defaults.orchestrator must be a string", path);
		}
		if (defaults.planner && typeof defaults.planner !== "string") {
			throw new ConfigError("defaults.planner must be a string", path);
		}
		if (defaults.debugger && typeof defaults.debugger !== "string") {
			throw new ConfigError("defaults.debugger must be a string", path);
		}
	}

	// Validate browser automation config
	if (
		input.browser_automation &&
		typeof input.browser_automation === "object"
	) {
		const browser = input.browser_automation;
		if (browser.enabled !== undefined && typeof browser.enabled !== "boolean") {
			throw new ConfigError(
				"browser_automation.enabled must be a boolean",
				path,
			);
		}
		if (
			browser.provider !== undefined &&
			browser.provider !== "playwright-cli"
		) {
			throw new ConfigError(
				"browser_automation.provider must be 'playwright-cli'",
				path,
			);
		}
		if (
			browser.browser !== undefined &&
			!["chromium", "firefox", "webkit"].includes(browser.browser)
		) {
			throw new ConfigError(
				"browser_automation.browser must be 'chromium', 'firefox', or 'webkit'",
				path,
			);
		}
		if (browser.headed !== undefined && typeof browser.headed !== "boolean") {
			throw new ConfigError(
				"browser_automation.headed must be a boolean",
				path,
			);
		}
	}

	return schema;
}

function validateAgentConfig(agent: any, name: string, path: string): void {
	if (typeof agent !== "object" || agent === null) {
		throw new ConfigError(`Agent '${name}' must be an object`, path);
	}

	if (
		agent.model !== undefined &&
		typeof agent.model !== "string" &&
		agent.model !== "auto"
	) {
		throw new ConfigError(
			`Agent '${name}' model must be a string or "auto"`,
			path,
		);
	}

	if (agent.temperature !== undefined) {
		if (
			typeof agent.temperature !== "number" ||
			agent.temperature < 0 ||
			agent.temperature > 2
		) {
			throw new ConfigError(
				`Agent '${name}' temperature must be between 0 and 2`,
				path,
			);
		}
	}

	if (agent.enabled !== undefined && typeof agent.enabled !== "boolean") {
		throw new ConfigError(`Agent '${name}' enabled must be a boolean`, path);
	}

	if (agent.permissions !== undefined && !Array.isArray(agent.permissions)) {
		throw new ConfigError(`Agent '${name}' permissions must be an array`, path);
	}
}

function mergeWithDefaults(schema: ConfigSchema): ConfigSchema {
	return {
		...schema,
		agents: {
			...DEFAULT_SCHEMA.agents,
			...schema.agents,
		},
		background: {
			...DEFAULT_SCHEMA.background,
			...schema.background,
		},
		browser_automation: {
			...DEFAULT_SCHEMA.browser_automation,
			...schema.browser_automation,
		},
		defaults: {
			...DEFAULT_SCHEMA.defaults,
			...schema.defaults,
		},
	};
}

export function createDefaultConfig(_baseDir: string): string {
	const config: ConfigSchema = {
		...DEFAULT_SCHEMA,
		agents: {
			sisyphus: {
				label: "Sisyphus",
				icon: "🔨",
				model: "auto",
				temperature: 0.7,
				enabled: true,
			},
			prometheus: {
				label: "Prometheus",
				icon: "🔮",
				model: "auto",
				temperature: 0.5,
				enabled: true,
			},
			oracle: {
				label: "Oracle",
				icon: "👁️",
				model: "auto",
				temperature: 0.3,
				enabled: true,
			},
		},
		background: {
			maxConcurrent: 3,
			timeout: 300000,
			pollingIntervalMs: 2000,
			taskTTL: 30 * 60 * 1000,
		},
		defaults: {
			orchestrator: "sisyphus",
			planner: "prometheus",
			debugger: "oracle",
		},
	};

	return JSON.stringify(config, null, 2);
}
