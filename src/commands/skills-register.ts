/**
 * /skills register command — Community skill marketplace
 *
 * Provides:
 * - /skills register list — List all community skills
 * - /skills register discover <query> — Search community skills
 * - /skills register install <name> — Install a community skill
 * - /skills register uninstall <name> — Uninstall a community skill
 * - /skills register stats — Show registry statistics
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import {
	createCommunitySkillRegistry,
	searchSkills,
	getRegistryStats,
	installCommunitySkill,
	uninstallCommunitySkill,
	getInstalledSkills,
	isSkillInstalled,
} from "../features/skill-registry/index.js";

export function registerSkillsRegisterCommand(pi: ExtensionAPI): void {
	pi.registerCommand("skills register", {
		description:
			"Manage community skills — list, discover, install, uninstall skills from the registry",
		handler: async (args: string, ctx: any) => {
			const registry = createCommunitySkillRegistry();
			const subCommand = args.trim().toLowerCase();

			if (subCommand === "" || subCommand === "list") {
				const stats = getRegistryStats(registry);

				const lines = registry.map((skill) => {
					const installedIcon = isSkillInstalled(skill.name) ? "✅" : "  ";
					return `  ${installedIcon} ${skill.label} (${skill.name}) — ${skill.description} [${skill.category}]`;
				});

				const installed = getInstalledSkills(registry);
				const installedLines = installed
					.map((s) => `  ✅ ${s.label}`)
					.join("\n");

				ctx.ui.notify(
					`Community Skill Registry\n\n  Total: ${stats.total} | Installed: ${stats.installed}\n\nAvailable Skills:\n${lines.join("\n")}\n\nInstalled Skills:\n${installedLines || "  (none)"}\n\nCategories: ${Object.keys(stats.byCategory).join(", ")}`,
					"info",
				);
			} else if (
				subCommand === "discover" ||
				subCommand.startsWith("discover ")
			) {
				const query = subCommand.replace("discover ", "").trim();
				if (!query) {
					ctx.ui.notify(
						"Usage: /skills register discover <query>\n\nExamples:\n  /skills register discover git\n  /skills register discover frontend\n  /skills register discover security",
						"warning",
					);
					return;
				}

				const results = searchSkills(registry, query);

				if (results.length === 0) {
					ctx.ui.notify(
						`No skills found matching "${query}". Try listing all skills with /skills register list`,
						"warning",
					);
					return;
				}

				const lines = results.map((skill) => {
					const installedIcon = isSkillInstalled(skill.name) ? "✅" : "  ";
					return `  ${installedIcon} ${skill.label} (${skill.name}) — ${skill.description} [${skill.category}] v${skill.version}`;
				});

				ctx.ui.notify(
					`Search Results for "${query}" (${results.length} found):\n\n${lines.join("\n")}\n\nInstall with: /skills register install <name>`,
					"info",
				);
			} else if (
				subCommand === "install" ||
				subCommand.startsWith("install ")
			) {
				const name = subCommand.replace("install ", "").trim();
				if (!name) {
					ctx.ui.notify(
						"Usage: /skills register install <name>\n\nExamples:\n  /skills register install git-master\n  /skills register install frontend-ui-ux",
						"warning",
					);
					return;
				}

				const skill = registry.find((s) => s.name === name);
				if (!skill) {
					ctx.ui.notify(
						`Skill '${name}' not found in registry. Try /skills register discover ${name}`,
						"warning",
					);
					return;
				}

				if (isSkillInstalled(name)) {
					ctx.ui.notify(`Skill '${name}' is already installed.`, "warning");
					return;
				}

				const result = installCommunitySkill(skill);
				ctx.ui.notify(result.message, result.success ? "success" : "error");
			} else if (
				subCommand === "uninstall" ||
				subCommand.startsWith("uninstall ")
			) {
				const name = subCommand.replace("uninstall ", "").trim();
				if (!name) {
					ctx.ui.notify(
						"Usage: /skills register uninstall <name>\n\nExamples:\n  /skills register uninstall git-master",
						"warning",
					);
					return;
				}

				if (!isSkillInstalled(name)) {
					ctx.ui.notify(`Skill '${name}' is not installed.`, "warning");
					return;
				}

				const result = uninstallCommunitySkill(name);
				ctx.ui.notify(result.message, result.success ? "success" : "error");
			} else if (subCommand === "stats") {
				const stats = getRegistryStats(registry);

				const catLines = Object.entries(stats.byCategory)
					.map(([cat, count]) => `  ${cat}: ${count}`)
					.join("\n");

				ctx.ui.notify(
					`Skill Registry Statistics\n\n  Total skills: ${stats.total}\n  Installed: ${stats.installed}\n  Available: ${stats.total - stats.installed}\n\nBy Category:\n${catLines}`,
					"info",
				);
			} else {
				ctx.ui.notify(
					`Unknown subcommand: ${args}\n\nUsage:\n  /skills register list          — List all community skills\n  /skills register discover <q>  — Search skills by keyword\n  /skills register install <n>   — Install a skill\n  /skills register uninstall <n> — Uninstall a skill\n  /skills register stats         — Show registry statistics`,
					"warning",
				);
			}
		},
	});
}
