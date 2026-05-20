/**
 * Plugin Loader — discovers, loads, and manages plugins.
 *
 * Scans `./.ohmypiagents/plugins/` for plugin manifests, validates them,
 * and provides lifecycle management (load, unload, list, stats).
 */

import { join } from "path";
import type { HookDefinition } from "../../hooks/types.js";
import type { AvailableTool } from "../../agents/dynamic-prompt-builder.js";
import type { AvailableSkill } from "../../agents/dynamic-prompt-builder.js";
import {
	discoverPlugins,
	type PluginManifest,
	type ValidationError,
} from "./discovery.js";

let _hooksLog: ((level: "info" | "error", message: string) => void) | null =
	null;

export function setPluginsLog(
	log: (level: "info" | "error", message: string) => void,
): void {
	_hooksLog = log;
}

/** Loaded plugin with resolved metadata */
export interface LoadedPlugin {
	manifest: PluginManifest;
	pluginDir: string;
	registeredTools: AvailableTool[];
	registeredHooks: HookDefinition[];
	registeredSkills: AvailableSkill[];
}

/** Plugin loader statistics */
export interface PluginStats {
	totalPlugins: number;
	loadedPlugins: number;
	failedPlugins: number;
	totalTools: number;
	totalHooks: number;
	totalSkills: number;
	errors: ValidationError[];
}

/**
 * Plugin loader with lifecycle management.
 */
export class PluginLoader {
	private pluginsDir: string;
	private loaded: Map<string, LoadedPlugin> = new Map();
	private discoveryErrors: ValidationError[] = [];

	constructor(pluginsDir?: string) {
		this.pluginsDir = pluginsDir ?? "";
	}

	/**
	 * Discover and load all valid plugins.
	 */
	load(): PluginStats {
		const pluginsDir =
			this.pluginsDir ||
			join(process.env.HOME ?? "", ".ohmypiagents", "plugins");

		const { plugins, errors } = discoverPlugins(pluginsDir);
		this.discoveryErrors = errors;

		for (const plugin of plugins) {
			try {
				this.loaded.set(plugin.manifest.name, {
					manifest: plugin.manifest,
					pluginDir: plugin.pluginDir,
					registeredTools: [],
					registeredHooks: [],
					registeredSkills: [],
				});

				_hooksLog?.(
					"info",
					`Plugin loaded: ${plugin.manifest.name}@${plugin.manifest.version}`,
				);
			} catch (loadError) {
				this.discoveryErrors.push({
					plugin: plugin.manifest.name,
					field: "load",
					message: String(loadError),
				});

				_hooksLog?.(
					"error",
					`Failed to load plugin ${plugin.manifest.name}: ${loadError}`,
				);
			}
		}

		return this.getStats();
	}

	/**
	 * Unload a specific plugin by name.
	 */
	unload(name: string): boolean {
		if (!this.loaded.has(name)) {
			return false;
		}

		this.loaded.delete(name);
		_hooksLog?.("info", `Plugin unloaded: ${name}`);
		return true;
	}

	/**
	 * Unload all loaded plugins.
	 */
	unloadAll(): void {
		this.loaded.clear();
		_hooksLog?.("info", "All plugins unloaded");
	}

	/**
	 * List all loaded plugins.
	 */
	list(): LoadedPlugin[] {
		return Array.from(this.loaded.values());
	}

	/**
	 * Get a specific loaded plugin by name.
	 */
	get(name: string): LoadedPlugin | undefined {
		return this.loaded.get(name);
	}

	/**
	 * Get plugin loader statistics.
	 */
	getStats(): PluginStats {
		const loadedPlugins = this.loaded.size;
		const totalTools = Array.from(this.loaded.values()).reduce(
			(sum, p) => sum + p.registeredTools.length,
			0,
		);
		const totalHooks = Array.from(this.loaded.values()).reduce(
			(sum, p) => sum + p.registeredHooks.length,
			0,
		);
		const totalSkills = Array.from(this.loaded.values()).reduce(
			(sum, p) => sum + p.registeredSkills.length,
			0,
		);

		return {
			totalPlugins: loadedPlugins + this.discoveryErrors.length,
			loadedPlugins,
			failedPlugins: this.discoveryErrors.length,
			totalTools,
			totalHooks,
			totalSkills,
			errors: this.discoveryErrors,
		};
	}

	/**
	 * Check if a specific plugin is loaded.
	 */
	isLoaded(name: string): boolean {
		return this.loaded.has(name);
	}
}
