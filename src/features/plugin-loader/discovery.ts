/**
 * Plugin Discovery — scans for and validates plugin manifests.
 *
 * Scans `./.ohmypiagents/plugins/` for plugin directories, each containing
 * a `manifest.json` with metadata about tools, hooks, and skills.
 */

import { readdirSync, readFileSync, existsSync } from "fs";
import { join } from "path";

/** Plugin manifest structure */
export interface PluginManifest {
	name: string;
	version: string;
	description?: string;
	tools?: string[];
	hooks?: string[];
	skills?: string[];
	requiredPiVersion?: string;
}

/** Discovered plugin with its resolved paths */
export interface DiscoveredPlugin {
	manifest: PluginManifest;
	pluginDir: string;
	toolsDir?: string;
	hooksDir?: string;
	skillsDir?: string;
}

/** Validation error details */
export interface ValidationError {
	plugin: string;
	field: string;
	message: string;
}

/** Default plugins directory */
const DEFAULT_PLUGINS_DIR = join(
	process.env.HOME ?? "",
	".ohmypiagents",
	"plugins",
);

/**
 * Validate a plugin manifest.
 */
export function validateManifest(
	manifest: PluginManifest,
	pluginName: string,
): ValidationError[] {
	const errors: ValidationError[] = [];

	if (!manifest.name || typeof manifest.name !== "string") {
		errors.push({
			plugin: pluginName,
			field: "name",
			message: "Missing or invalid 'name' field (must be a non-empty string)",
		});
	}

	if (!manifest.version || typeof manifest.version !== "string") {
		errors.push({
			plugin: pluginName,
			field: "version",
			message:
				"Missing or invalid 'version' field (must be a non-empty string)",
		});
	}

	if (manifest.tools && !Array.isArray(manifest.tools)) {
		errors.push({
			plugin: pluginName,
			field: "tools",
			message: "'tools' must be an array of tool names",
		});
	}

	if (manifest.hooks && !Array.isArray(manifest.hooks)) {
		errors.push({
			plugin: pluginName,
			field: "hooks",
			message: "'hooks' must be an array of hook names",
		});
	}

	if (manifest.skills && !Array.isArray(manifest.skills)) {
		errors.push({
			plugin: pluginName,
			field: "skills",
			message: "'skills' must be an array of skill names",
		});
	}

	return errors;
}

/**
 * Discover plugins in the plugins directory.
 */
export function discoverPlugins(pluginsDir: string = DEFAULT_PLUGINS_DIR): {
	plugins: DiscoveredPlugin[];
	errors: ValidationError[];
} {
	const plugins: DiscoveredPlugin[] = [];
	const errors: ValidationError[] = [];

	if (!existsSync(pluginsDir)) {
		return { plugins: [], errors: [] };
	}

	try {
		const entries = readdirSync(pluginsDir);

		for (const entry of entries) {
			const pluginPath = join(pluginsDir, entry);

			// Only consider directories
			try {
				const stat = require("fs").statSync(pluginPath);
				if (!stat.isDirectory()) continue;
			} catch {
				continue;
			}

			const manifestPath = join(pluginPath, "manifest.json");

			if (!existsSync(manifestPath)) {
				errors.push({
					plugin: entry,
					field: "manifest.json",
					message: "No manifest.json found in plugin directory",
				});
				continue;
			}

			let manifest: PluginManifest;
			try {
				const content = readFileSync(manifestPath, "utf-8");
				manifest = JSON.parse(content) as PluginManifest;
			} catch (parseError) {
				errors.push({
					plugin: entry,
					field: "manifest.json",
					message: `Failed to parse manifest: ${String(parseError)}`,
				});
				continue;
			}

			const validationErrors = validateManifest(manifest, entry);
			if (validationErrors.length > 0) {
				errors.push(...validationErrors);
				continue;
			}

			plugins.push({
				manifest,
				pluginDir: pluginPath,
				toolsDir: join(pluginPath, "tools"),
				hooksDir: join(pluginPath, "hooks"),
				skillsDir: join(pluginPath, "skills"),
			});
		}
	} catch (readError) {
		errors.push({
			plugin: "(plugins dir)",
			field: "directory",
			message: `Failed to read plugins directory: ${String(readError)}`,
		});
	}

	return { plugins, errors };
}
