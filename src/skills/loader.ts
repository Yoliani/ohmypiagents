/**
 * Dynamic skill loader for ohmypiagents
 *
 * Loads custom skills from user directories at runtime.
 * Supports SKILL.md files and JSON configuration.
 * Inspired by oh-my-openagent's opencode-skill-loader.
 */

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import type { SkillDefinition } from "../skills/types.js";

export interface LoadedSkill {
	definition: SkillDefinition;
	source: "built-in" | "user" | "project";
	skillFile?: string;
}

export interface SkillLoaderConfig {
	/** User skill directory (default: ~/.ohmypiagents/skills) */
	userSkillsDir?: string;
	/** Project skill directory (default: .ohmypiagents/skills) */
	projectSkillsDir?: string;
	/** Enable dynamic loading */
	enabled?: boolean;
}

/** Load a single SKILL.md file into a SkillDefinition */
function loadSkillFromMarkdown(
	skillDir: string,
	fileName: string,
): LoadedSkill | null {
	const skillPath = join(skillDir, fileName, "SKILL.md");

	try {
		const content = readFileSync(skillPath, "utf-8");
		if (!content) return null;

		// Parse YAML frontmatter if present
		let name = fileName;
		let label = fileName;
		let description = "";
		let category: SkillDefinition["category"] = "other";

		const frontmatterMatch = content.match(/^---\n([\s\S]*?)\n---/);
		if (frontmatterMatch) {
			const frontmatter = frontmatterMatch[1];
			const nameMatch = frontmatter.match(/name:\s*(.+)/);
			const labelMatch = frontmatter.match(/label:\s*(.+)/);
			const descMatch = frontmatter.match(/description:\s*(.+)/);
			const catMatch = frontmatter.match(/category:\s*(.+)/);

			if (nameMatch) name = nameMatch[1].trim();
			if (labelMatch) label = labelMatch[1].trim();
			if (descMatch) description = descMatch[1].trim();
			if (catMatch) {
				const cat = catMatch[1].trim().toLowerCase();
				if (cat) category = cat as SkillDefinition["category"];
			}
		}

		// Extract instructions (everything after frontmatter or first heading)
		let instructions = "";
		if (frontmatterMatch) {
			instructions = content.replace(frontmatterMatch[0], "").trim();
		} else {
			const firstHeading = content.indexOf("#");
			if (firstHeading >= 0) {
				instructions = content.slice(firstHeading).trim();
			} else {
				instructions = content;
			}
		}

		if (!description) {
			// Use first non-empty line as description
			const lines = instructions.split("\n").filter((l) => l.trim());
			if (lines.length > 0) {
				description = lines[0].replace(/^#+\s*/, "").slice(0, 100);
			}
		}

		const definition: SkillDefinition = {
			name,
			label,
			description,
			instructions,
			category,
			enabled: true,
		};

		return {
			definition,
			source: "user",
			skillFile: skillPath,
		};
	} catch {
		return null;
	}
}

/** Load a JSON skill config file */
function loadSkillFromJSON(
	skillDir: string,
	fileName: string,
): LoadedSkill | null {
	const skillPath = join(skillDir, fileName);

	try {
		const content = readFileSync(skillPath, "utf-8");
		const config = JSON.parse(content) as Partial<SkillDefinition>;

		if (!config.name) return null;

		const definition: SkillDefinition = {
			name: config.name,
			label: config.label || config.name,
			description: config.description || "",
			instructions: config.instructions || "",
			category: config.category || "other",
			enabled: config.enabled !== false,
		};

		return {
			definition,
			source: "user",
			skillFile: skillPath,
		};
	} catch {
		return null;
	}
}

/** Load skills from a directory */
function loadSkillsFromDir(
	dir: string,
	source: "user" | "project",
): LoadedSkill[] {
	const skills: LoadedSkill[] = [];

	try {
		if (!statSync(dir).isDirectory()) return skills;

		const entries = readdirSync(dir);
		for (const entry of entries) {
			const entryPath = join(dir, entry);
			const stat = statSync(entryPath);

			if (stat.isDirectory()) {
				// Try SKILL.md first, then JSON
				const skillFromMD = loadSkillFromMarkdown(dir, entry);
				if (skillFromMD) {
					skills.push(skillFromMD);
				} else {
					const skillFromJSON = loadSkillFromJSON(dir, entry + ".json");
					if (skillFromJSON) {
						skills.push(skillFromJSON);
					}
				}
			} else if (entry.endsWith(".json")) {
				const skillFromJSON = loadSkillFromJSON(dir, entry);
				if (skillFromJSON) {
					skills.push(skillFromJSON);
				}
			}
		}
	} catch {
		// Directory doesn't exist or isn't accessible - that's OK
	}

	return skills;
}

/** Get user skills directory */
function getUserSkillsDir(): string {
	const home = process.env.HOME || process.env.USERPROFILE || ".";
	return join(home, ".ohmypiagents", "skills");
}

/** Get project skills directory */
function getProjectSkillsDir(cwd: string): string {
	return join(cwd, ".ohmypiagents", "skills");
}

/** Load all dynamic skills */
export function loadDynamicSkills(
	config?: SkillLoaderConfig,
	cwd?: string,
): LoadedSkill[] {
	const loaderConfig = {
		userSkillsDir: config?.userSkillsDir ?? getUserSkillsDir(),
		projectSkillsDir:
			config?.projectSkillsDir ??
			(cwd ? getProjectSkillsDir(cwd) : getUserSkillsDir()),
		enabled: config?.enabled ?? true,
	};

	if (!loaderConfig.enabled) return [];

	const allSkills: LoadedSkill[] = [];

	// Load project skills first (lower priority)
	const projectSkills = loadSkillsFromDir(
		loaderConfig.projectSkillsDir,
		"project",
	);
	allSkills.push(...projectSkills);

	// Load user skills (higher priority, can override)
	const userSkills = loadSkillsFromDir(loaderConfig.userSkillsDir, "user");
	allSkills.push(...userSkills);

	return allSkills;
}

/** Find a skill by name in the loaded skills */
export function findSkill(
	skills: LoadedSkill[],
	name: string,
): LoadedSkill | undefined {
	return skills.find((s) => s.definition.name === name);
}

/** Check if a skill directory exists */
export function skillDirExists(dir: string): boolean {
	try {
		return statSync(dir).isDirectory();
	} catch {
		return false;
	}
}

/** Create a skill directory if it doesn't exist */
export function createSkillDirectory(dir: string): void {
	const { mkdirSync } = require("node:fs");
	const { dirname } = require("node:path");

	try {
		mkdirSync(dirname(dir), { recursive: true });
		mkdirSync(dir, { recursive: true });
	} catch {
		// Directory creation failed - that's OK
	}
}

/** Get skill directory paths */
export function getSkillDirectories(cwd?: string): {
	userDir: string;
	projectDir: string;
	userExists: boolean;
	projectExists: boolean;
} {
	const userDir = getUserSkillsDir();
	const projectDir = cwd ? getProjectSkillsDir(cwd) : userDir;

	return {
		userDir,
		projectDir,
		userExists: skillDirExists(userDir),
		projectExists: skillDirExists(projectDir),
	};
}

/** Create a new skill from template */
export function createSkill(
	name: string,
	description: string,
	dir: string,
	cwd?: string,
): boolean {
	const { writeFileSync, mkdirSync } = require("node:fs");
	const { join } = require("node:path");

	try {
		const skillDir = join(dir, name.toLowerCase().replace(/\s+/g, "-"));
		mkdirSync(skillDir, { recursive: true });

		const skillMd = `---
name: ${name}
label: ${name}
description: ${description}
category: other
---

# ${name}

${description}

## Instructions

Follow these guidelines when using this skill:

1. Understand the requirements fully before implementing
2. Write clean, well-documented code
3. Test thoroughly before completing the task
4. Follow best practices for the domain

## Notes

Add any additional notes or constraints here.`;

		writeFileSync(join(skillDir, "SKILL.md"), skillMd);
		return true;
	} catch {
		return false;
	}
}
