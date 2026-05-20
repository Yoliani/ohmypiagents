/**
 * Chain file loader — discovers and parses .chain.md workflow files.
 *
 * Chains are reusable .chain.md workflows stored in:
 * - ~/.pi/agent/chains/*.chain.md (recursive)
 * - .pi/chains/*.chain.md (recursive)
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { parseFrontmatter } from "../subagents/agents";

export interface ChainStep {
	name: string;
	config: Record<string, string>;
	task: string;
}

export interface ChainDefinition {
	name: string;
	description: string;
	steps: ChainStep[];
	filePath: string;
}

export interface ChainDiscoveryResult {
	chains: ChainDefinition[];
	userChainsDir: string | null;
	projectChainsDir: string | null;
}

/** Parse a .chain.md file into a ChainDefinition */
export function parseChainFile(
	content: string,
	filePath: string,
): ChainDefinition | null {
	const { frontmatter, body } =
		parseFrontmatter<Record<string, string>>(content);

	if (!frontmatter.name) {
		return null;
	}

	const steps: ChainStep[] = [];
	// Split by ## headers
	const sectionRegex = /^##\s+(.+)$/gm;
	let lastMatch: RegExpExecArray | null;

	while ((lastMatch = sectionRegex.exec(body)) !== null) {
		const stepName = lastMatch[1].trim();
		const stepStart = lastMatch.index + lastMatch[0].length;

		// Find next section or end
		const nextMatch = sectionRegex.exec(body);
		const stepEnd = nextMatch ? nextMatch.index : body.length;

		const stepContent = body.slice(stepStart, stepEnd).trim();
		if (!stepContent) continue;

		// Parse config lines (lines before the first blank line)
		const lines = stepContent.split("\n");
		const config: Record<string, string> = {};
		let taskStart = 0;

		for (let i = 0; i < lines.length; i++) {
			const line = lines[i].trim();
			if (!line) {
				taskStart = i + 1;
				break;
			}
			// Config line: key: value or just a key (boolean)
			const colonIdx = line.indexOf(":");
			if (colonIdx === -1) {
				// Boolean flag like "progress"
				config[line] = "true";
				taskStart = i + 1;
				break;
			}
			const key = line.slice(0, colonIdx).trim();
			const value = line.slice(colonIdx + 1).trim();
			if (key && value) {
				config[key] = value;
			} else if (key) {
				config[key] = "true";
				taskStart = i + 1;
				break;
			}
		}

		const task = lines.slice(taskStart).join("\n").trim();
		if (task) {
			steps.push({ name: stepName, config, task });
		}
	}

	if (steps.length === 0) {
		return null;
	}

	return {
		name: frontmatter.name,
		description: frontmatter.description || "",
		steps,
		filePath,
	};
}

function loadChainsFromDir(dir: string): ChainDefinition[] {
	const chains: ChainDefinition[] = [];

	if (!fs.existsSync(dir)) {
		return chains;
	}

	let entries: fs.Dirent[];
	try {
		entries = fs.readdirSync(dir, { withFileTypes: true });
	} catch {
		return chains;
	}

	for (const entry of entries) {
		if (!entry.name.endsWith(".chain.md")) continue;
		if (!entry.isFile() && !entry.isSymbolicLink()) continue;

		const filePath = path.join(dir, entry.name);
		let content: string;
		try {
			content = fs.readFileSync(filePath, "utf-8");
		} catch {
			continue;
		}

		const chain = parseChainFile(content, filePath);
		if (chain) {
			chains.push(chain);
		}
	}

	return chains;
}

function isDirectory(p: string): boolean {
	try {
		return fs.statSync(p).isDirectory();
	} catch {
		return false;
	}
}

function findNearestProjectChainsDir(cwd: string): string | null {
	let currentDir = cwd;
	while (true) {
		const candidate = path.join(currentDir, ".pi", "chains");
		if (isDirectory(candidate)) return candidate;

		const parentDir = path.dirname(currentDir);
		if (parentDir === currentDir) return null;
		currentDir = parentDir;
	}
}

function getAgentDir(): string {
	return path.join(process.env.HOME || "", ".pi", "agent");
}

export function discoverChains(cwd: string): ChainDiscoveryResult {
	const userDir = path.join(getAgentDir(), "chains");
	const projectChainsDir = findNearestProjectChainsDir(cwd);

	const userChains = loadChainsFromDir(userDir);
	const projectChains = !projectChainsDir
		? []
		: loadChainsFromDir(projectChainsDir);

	const chainMap = new Map<string, ChainDefinition>();
	for (const chain of userChains) chainMap.set(chain.name, chain);
	for (const chain of projectChains) chainMap.set(chain.name, chain);

	return {
		chains: Array.from(chainMap.values()),
		userChainsDir: userDir,
		projectChainsDir,
	};
}
