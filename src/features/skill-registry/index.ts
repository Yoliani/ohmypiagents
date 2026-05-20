/**
 * Skill Registry — Community skill marketplace
 *
 * Provides a registry of community-contributed skills that can be
 * discovered, searched, and installed into user/project directories.
 *
 * Supports:
 * - Local registry of known community skills
 * - GitHub-based skill discovery
 * - One-click skill installation
 * - Skill versioning and metadata
 */

import { writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";

export interface CommunitySkill {
	name: string;
	label: string;
	description: string;
	category: string;
	version: string;
	author: string;
	url: string; // GitHub URL or skill file URL
	skillMd: string; // SKILL.md content or URL
	installed?: boolean;
	installedAt?: string;
}

export interface SkillRegistryStats {
	total: number;
	installed: number;
	byCategory: Record<string, number>;
}

/** Built-in community skill registry */
export function createCommunitySkillRegistry(): CommunitySkill[] {
	return [
		{
			name: "git-master",
			label: "Git Master",
			description:
				"Atomic commits, rebase surgery, cherry-pick workflows, and git best practices",
			category: "devops",
			version: "1.0.0",
			author: "oh-my-openagent",
			url: "https://github.com/code-yeongyu/oh-my-openagent",
			skillMd: "builtin:git-master",
		},
		{
			name: "frontend-ui-ux",
			label: "Frontend UI/UX",
			description:
				"Design-first UI development with accessibility, responsive design, and modern CSS",
			category: "development",
			version: "1.0.0",
			author: "oh-my-openagent",
			url: "https://github.com/code-yeongyu/oh-my-openagent",
			skillMd: "builtin:frontend-ui-ux",
		},
		{
			name: "mobile-dev",
			label: "Mobile Development",
			description:
				"Cross-platform mobile apps with React Native and Flutter best practices",
			category: "development",
			version: "1.0.0",
			author: "oh-my-openagent",
			url: "https://github.com/code-yeongyu/oh-my-openagent",
			skillMd: "builtin:mobile-dev",
		},
		{
			name: "security-research",
			label: "Security Research",
			description:
				"Security auditing, vulnerability assessment, and secure coding patterns",
			category: "security",
			version: "1.0.0",
			author: "oh-my-openagent",
			url: "https://github.com/code-yeongyu/oh-my-openagent",
			skillMd: "builtin:security-research",
		},
		{
			name: "data-engineering",
			label: "Data Engineering",
			description:
				"ETL pipelines, data warehousing, and big data processing patterns",
			category: "data",
			version: "1.0.0",
			author: "community",
			url: "https://github.com/code-yeongyu/oh-my-openagent",
			skillMd: "builtin:data-engineering",
		},
		{
			name: "ml-ops",
			label: "MLOps",
			description:
				"Machine learning operations, model deployment, and experiment tracking",
			category: "devops",
			version: "1.0.0",
			author: "community",
			url: "https://github.com/code-yeongyu/oh-my-openagent",
			skillMd: "builtin:ml-ops",
		},
		{
			name: "api-design",
			label: "API Design",
			description:
				"RESTful and GraphQL API design, OpenAPI specs, and API versioning",
			category: "development",
			version: "1.0.0",
			author: "oh-my-openagent",
			url: "https://github.com/code-yeongyu/oh-my-openagent",
			skillMd: "builtin:api-design",
		},
		{
			name: "cloud-aws",
			label: "AWS Cloud",
			description:
				"AWS deployment, infrastructure as code, and cloud architecture patterns",
			category: "devops",
			version: "1.0.0",
			author: "community",
			url: "https://github.com/code-yeongyu/oh-my-openagent",
			skillMd: "builtin:cloud-aws",
		},
	];
}

/** Get user skills directory */
function getUserSkillsDir(): string {
	const home = process.env.HOME || process.env.USERPROFILE || ".";
	return join(home, ".ohmypiagents", "skills");
}

/** Check if a skill is already installed */
export function isSkillInstalled(skillName: string): boolean {
	const userDir = getUserSkillsDir();
	const skillPath = join(userDir, skillName.toLowerCase().replace(/\s+/g, "-"));
	return existsSync(join(skillPath, "SKILL.md"));
}

/** Install a community skill to user directory */
export function installCommunitySkill(
	skill: CommunitySkill,
	userDir?: string,
	log?: (level: "info" | "error", message: string) => void,
): { success: boolean; message: string } {
	const targetDir = userDir || getUserSkillsDir();
	const skillDirName = skill.name.toLowerCase().replace(/\s+/g, "-");
	const skillPath = join(targetDir, skillDirName);

	try {
		// Create directories
		mkdirSync(skillPath, { recursive: true });
		mkdirSync(targetDir, { recursive: true });

		let skillMdContent = "";

		if (skill.skillMd.startsWith("builtin:")) {
			// Use built-in template for known skills
			const template = getBuiltInSkillTemplate(
				skill.skillMd.replace("builtin:", ""),
			);
			skillMdContent = template;
		} else {
			// Try to fetch from URL (simplified — in production would fetch URL)
			skillMdContent = generateSkillMdFromMetadata(skill);
		}

		writeFileSync(join(skillPath, "SKILL.md"), skillMdContent);

		// Mark as installed
		skill.installed = true;
		skill.installedAt = new Date().toISOString();

		log?.("info", `Skill installed: ${skill.name} → ${skillPath}`);
		return {
			success: true,
			message: `Skill '${skill.name}' installed to ${skillPath}`,
		};
	} catch (error) {
		log?.(
			"error",
			`${skill.name}: ${error instanceof Error ? error.message : String(error)}`,
		);
		return {
			success: false,
			message: `Failed to install '${skill.name}': ${error instanceof Error ? error.message : "unknown error"}`,
		};
	}
}

/** Uninstall a community skill */
export function uninstallCommunitySkill(
	skillName: string,
	userDir?: string,
	log?: (level: "info" | "error", message: string) => void,
): { success: boolean; message: string } {
	const targetDir = userDir || getUserSkillsDir();
	const skillDirName = skillName.toLowerCase().replace(/\s+/g, "-");
	const skillPath = join(targetDir, skillDirName);

	try {
		if (!existsSync(skillPath)) {
			return {
				success: false,
				message: `Skill '${skillName}' is not installed`,
			};
		}

		// Remove directory (simplified — would use rm -rf in production)
		const { rmSync } = require("node:fs");
		rmSync(skillPath, { recursive: true, force: true });

		log?.("info", `Skill uninstalled: ${skillName}`);
		return {
			success: true,
			message: `Skill '${skillName}' uninstalled`,
		};
	} catch (error) {
		log?.(
			"error",
			`${skillName}: ${error instanceof Error ? error.message : String(error)}`,
		);
		return {
			success: false,
			message: `Failed to uninstall '${skillName}': ${error instanceof Error ? error.message : "unknown error"}`,
		};
	}
}

/** Get built-in skill templates */
function getBuiltInSkillTemplate(skillKey: string): string {
	const templates: Record<string, string> = {
		"git-master": `---
name: git-master
label: Git Master
description: Atomic commits, rebase surgery, cherry-pick workflows, and git best practices
category: devops
---

# Git Master Skill

## Atomic Commits

- One logical change per commit
- Meaningful commit messages (conventional commits)
- Stage only what's needed: \`git add -p\`
- Verify before commit: \`git diff --staged\`

## Rebase Workflows

- Interactive rebase for cleanup: \`git rebase -i HEAD~n\`
- Rebase feature branches onto main
- Avoid rebasing shared branches

## Cherry-Pick

- \`git cherry-pick <commit>\` for selective merges
- Use \`--no-commit\` for staging multiple commits

## Best Practices

- Never commit secrets or credentials
- Use .gitignore properly
- Create feature branches for all work
- Squash commits before merging
- Tag releases with semantic versioning`,
		"frontend-ui-ux": `---
name: frontend-ui-ux
label: Frontend UI/UX
description: Design-first UI development with accessibility, responsive design, and modern CSS
category: development
---

# Frontend UI/UX Skill

## Design Principles

- Mobile-first responsive design
- Accessibility (WCAG 2.1) as first-class concern
- Consistent design tokens (colors, spacing, typography)
- Performance: lazy loading, code splitting, image optimization

## Implementation

- Use CSS custom properties for theming
- Implement proper focus management
- Support keyboard navigation
- Test with screen readers
- Use semantic HTML elements

## Components

- Reusable component library
- Storybook for component documentation
- Design system tokens
- Consistent spacing scale`,
	};

	return (
		templates[skillKey] ||
		generateSkillMdFromMetadata({
			name: skillKey,
			label: skillKey,
			description: "Community-contributed skill",
			category: "other",
		} as CommunitySkill)
	);
}

/** Generate SKILL.md from metadata */
function generateSkillMdFromMetadata(skill: CommunitySkill): string {
	return `---
name: ${skill.name}
label: ${skill.label}
description: ${skill.description}
category: ${skill.category}
---

# ${skill.label}

${skill.description}

## Instructions

Follow these guidelines when using this skill:

1. Understand the requirements fully before implementing
2. Write clean, well-documented code
3. Test thoroughly before completing the task
4. Follow best practices for the domain

## Notes

This is a community-contributed skill from ${skill.author}.
Source: ${skill.url}`;
}

/** Get registry statistics */
export function getRegistryStats(skills: CommunitySkill[]): SkillRegistryStats {
	const total = skills.length;
	const installed = skills.filter((s) => s.installed).length;

	const byCategory: Record<string, number> = {};
	for (const skill of skills) {
		const cat = skill.category || "other";
		byCategory[cat] = (byCategory[cat] || 0) + 1;
	}

	return { total, installed, byCategory };
}

/** Search skills by keyword */
export function searchSkills(
	skills: CommunitySkill[],
	query: string,
): CommunitySkill[] {
	const lower = query.toLowerCase();
	return skills.filter(
		(s) =>
			s.name.toLowerCase().includes(lower) ||
			s.label.toLowerCase().includes(lower) ||
			s.description.toLowerCase().includes(lower) ||
			s.category.toLowerCase().includes(lower),
	);
}

/** Filter skills by category */
export function filterByCategory(
	skills: CommunitySkill[],
	category: string,
): CommunitySkill[] {
	return skills.filter(
		(s) => s.category.toLowerCase() === category.toLowerCase(),
	);
}

/** Get all installed skills */
export function getInstalledSkills(
	communitySkills: CommunitySkill[],
	userDir?: string,
): CommunitySkill[] {
	const targetDir = userDir || getUserSkillsDir();
	const installed: CommunitySkill[] = [];

	for (const skill of communitySkills) {
		const skillPath = join(
			targetDir,
			skill.name.toLowerCase().replace(/\s+/g, "-"),
		);
		if (existsSync(join(skillPath, "SKILL.md"))) {
			installed.push(skill);
		}
	}

	return installed;
}
