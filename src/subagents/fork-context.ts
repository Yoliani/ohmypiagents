/**
 * Forked context resolver — creates branched session copies for subagents.
 *
 * When context: "fork" is requested, this creates a copy of the parent
 * session file so the subagent starts with the same conversation history.
 *
 * This is the "fork" context mode from pi-subagents:
 * - "fresh": subagent gets no session history
 * - "fork": subagent inherits parent session history via a branched copy
 */

import * as fs from "node:fs";
import * as path from "node:path";
import * as os from "node:os";

export type ForkContext = "fresh" | "fork";

export interface ForkContextResolver {
	/** Returns the session file path for a given index, or undefined for fresh context */
	sessionFileForIndex(index?: number): string | undefined;
}

/**
 * Resolve whether the context should be forked.
 * Returns "fork" if the value is explicitly "fork", otherwise "fresh".
 */
export function resolveSubagentContext(value: unknown): ForkContext {
	return value === "fork" ? "fork" : "fresh";
}

/**
 * Resolve whether any agent in the list has defaultContext: "fork".
 * Used to auto-fork when any requested agent requires it.
 */
export function anyAgentRequiresFork(
	agentNames: string[],
	agentDefaults: Map<string, ForkContext>,
): boolean {
	return agentNames.some((name) => agentDefaults.get(name) === "fork");
}

/**
 * Create a forked session file by copying the parent session.
 * Returns the path to the new session file, or undefined if forking is not possible.
 */
export function createForkedSession(
	parentSessionFile: string,
	sessionDir?: string,
): string | undefined {
	if (!parentSessionFile || !fs.existsSync(parentSessionFile)) {
		return undefined;
	}

	const dir = sessionDir || path.dirname(parentSessionFile);
	const baseName = path.basename(parentSessionFile, ".jsonl");
	const forkName = `${baseName}-fork-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
	const forkPath = path.join(dir, `${forkName}.jsonl`);

	try {
		// Copy the parent session file
		fs.copyFileSync(parentSessionFile, forkPath);
		return forkPath;
	} catch {
		return undefined;
	}
}

/**
 * Create a forked session in a temp directory.
 * Used when no parent session directory is available.
 */
export function createForkedSessionTemp(
	parentSessionFile: string,
): string | undefined {
	if (!parentSessionFile || !fs.existsSync(parentSessionFile)) {
		return undefined;
	}

	const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-fork-"));
	const baseName = path.basename(parentSessionFile, ".jsonl");
	const forkPath = path.join(tmpDir, `${baseName}-fork.jsonl`);

	try {
		fs.copyFileSync(parentSessionFile, forkPath);
		return forkPath;
	} catch {
		return undefined;
	}
}

/**
 * Resolve fork context from session manager and agent defaults.
 * Returns a resolver that provides session files for each subagent index.
 */
export function createForkContextResolver(
	parentSessionFile: string | undefined,
	requestedContext: unknown,
	agentNames: string[],
	agentDefaults: Map<string, ForkContext>,
): ForkContextResolver {
	const effectiveContext = resolveSubagentContext(requestedContext);

	// Check if any agent requires fork
	const requiresFork =
		effectiveContext === "fork" ||
		anyAgentRequiresFork(agentNames, agentDefaults);

	if (!requiresFork) {
		return {
			sessionFileForIndex: () => undefined,
		};
	}

	if (!parentSessionFile) {
		return {
			sessionFileForIndex: () => undefined,
		};
	}

	// Cache forked session files by index
	const cachedFiles = new Map<number, string>();

	return {
		sessionFileForIndex(index = 0): string | undefined {
			const cached = cachedFiles.get(index);
			if (cached) return cached;

			try {
				if (!fs.existsSync(parentSessionFile)) {
					return undefined;
				}

				const forkPath = createForkedSession(parentSessionFile);
				if (!forkPath) {
					return undefined;
				}

				cachedFiles.set(index, forkPath);
				return forkPath;
			} catch {
				return undefined;
			}
		},
	};
}
