/**
 * Configuration module for ohmypiagents
 *
 * Exports config loading, validation, and schema definitions.
 */

export {
	loadConfig,
	createDefaultConfig,
	ensureGlobalConfig,
	ConfigError,
} from "./loader.js";
export type {
	ConfigSchema,
	AgentConfigSchema,
	BackgroundConfigSchema,
	DefaultsConfigSchema,
} from "./schema.js";
export { DEFAULT_SCHEMA } from "./schema.js";
