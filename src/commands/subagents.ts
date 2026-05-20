/**
 * Slash commands for subagent orchestration.
 *
 * Provides: /run, /chain, /parallel, /run-chain, /subagents-doctor
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { getAllAgents } from "../subagents/agents";
import { executeSubagent } from "../subagents/executor";

// ─── Parse inline config: agent[model=foo,skills=bar] ──────────────────────

function parseAgentWithConfig(name: string): {
	agent: string;
	config: Record<string, string>;
} {
	const bracketIdx = name.indexOf("[");
	if (bracketIdx === -1) {
		return { agent: name.trim(), config: {} };
	}
	const agent = name.slice(0, bracketIdx).trim();
	const configStr = name.slice(bracketIdx + 1, name.lastIndexOf("]"));
	const config: Record<string, string> = {};
	for (const pair of configStr.split(",")) {
		const eqIdx = pair.indexOf("=");
		if (eqIdx === -1) continue;
		config[pair.slice(0, eqIdx).trim()] = pair.slice(eqIdx + 1).trim();
	}
	return { agent, config };
}

// ─── Parse slash command input ─────────────────────────────────────────────

function parseChainInput(
	input: string,
): Array<{ agent: string; task: string; config: Record<string, string> }> {
	const steps: Array<{
		agent: string;
		task: string;
		config: Record<string, string>;
	}> = [];
	// Split by -> but respect quoted strings
	const parts = input.split(/->/);
	for (const part of parts) {
		const trimmed = part.trim();
		if (!trimmed) continue;

		// Check for -- delimiter
		let taskPart = trimmed;
		const delimIdx = trimmed.indexOf("-- ");
		if (delimIdx !== -1) {
			taskPart = trimmed.slice(delimIdx + 3).trim();
		}

		// First word(s) before space or -- is the agent name(s)
		const words = taskPart.split(/\s+/);
		const agentNames: string[] = [];
		let taskStart = 0;

		for (let i = 0; i < words.length; i++) {
			const w = words[i];
			if (!w) continue;
			// Check if it looks like an agent name (no quotes, no special chars)
			if (w.startsWith('"') || w.startsWith("'") || w === "--") {
				taskStart = i;
				break;
			}
			const parsed = parseAgentWithConfig(w);
			agentNames.push(parsed.agent);
			taskStart = i + 1;
		}

		const task = taskStart > 0 ? words.slice(taskStart).join(" ") : "";

		// If multiple agent names, create one step per agent with the same task
		if (agentNames.length > 1) {
			for (const aname of agentNames) {
				steps.push({ agent: aname, task, config: {} });
			}
		} else {
			const parsed = parseAgentWithConfig(agentNames[0] || "");
			steps.push({ agent: parsed.agent, task, config: parsed.config });
		}
	}
	return steps;
}

// ─── /run command ──────────────────────────────────────────────────────────

export function registerRunCommand(pi: ExtensionAPI): void {
	pi.registerCommand("run", {
		description: "Run a subagent — /run <agent> [task] [--bg] [--fork]",
		handler: async (args: string, ctx: any) => {
			if (!args || args.trim().length === 0) {
				ctx.ui.notify(
					'Usage: /run <agent> <task>\nExample: /run oracle "Debug this error: ..."\nOptions: --fork (inherit parent session history)',
					"warning",
				);
				return;
			}

			const trimmed = args.trim();
			const hasFork = trimmed.includes("--fork");
			const cleanArgs = trimmed.replace(/--(bg|fork)/g, "").trim();

			const agents = getAllAgents(ctx.cwd, "both");
			const available = agents.agents.map((a) => `"${a.name}"`).join(", ");

			// Parse agent name and task
			const firstSpace = cleanArgs.indexOf(" ");
			let agentName: string;
			let task: string;

			if (firstSpace === -1) {
				ctx.ui.notify(
					`No task provided. Available agents: ${available}`,
					"warning",
				);
				return;
			}

			const rawAgent = cleanArgs.slice(0, firstSpace).trim();
			const parsed = parseAgentWithConfig(rawAgent);
			agentName = parsed.agent;
			task = cleanArgs.slice(firstSpace + 1).trim();

			const agent = agents.agents.find((a) => a.name === agentName);
			if (!agent) {
				ctx.ui.notify(
					`Unknown agent: "${agentName}". Available: ${available}`,
					"warning",
				);
				return;
			}

			ctx.ui.notify(`Running ${agentName}...`, "info");

			const result = await executeSubagent(
				{
					agent: agentName,
					task,
					context: hasFork ? "fork" : "fresh",
				},
				{
					cwd: ctx.cwd,
					agents: agents.agents,
					agentScope: "both",
					projectAgentsDir: agents.projectAgentsDir,
					parentSessionFile: ctx.sessionFile,
				},
			);

			if (result.isError) {
				ctx.ui.notify(
					`Error: ${result.content[0]?.type === "text" ? result.content[0].text : "Unknown error"}`,
					"error",
				);
			} else {
				const text =
					result.content[0]?.type === "text" ? result.content[0].text : "";
				ctx.ui.notify(
					text.slice(0, 500) + (text.length > 500 ? "..." : ""),
					"info",
				);
			}
		},
	});
}

// ─── /chain command ────────────────────────────────────────────────────────

export function registerChainCommand(pi: ExtensionAPI): void {
	pi.registerCommand("chain", {
		description:
			'Run agents in sequence — /chain agent1 "task1" -> agent2 "task2"\nOptions: --fork (inherit parent session history)',
		handler: async (args: string, ctx: any) => {
			if (!args || args.trim().length === 0) {
				ctx.ui.notify(
					'Usage: /chain agent1 "task1" -> agent2 "task2"\nExample: /chain scout "scan code" -> planner "create plan"\nOptions: --fork',
					"warning",
				);
				return;
			}

			const hasFork = args.includes("--fork");
			const steps = parseChainInput(args);
			if (steps.length === 0) {
				ctx.ui.notify(
					'No valid steps found. Use: /chain agent1 "task1" -> agent2 "task2"',
					"warning",
				);
				return;
			}

			const agents = getAllAgents(ctx.cwd, "both");
			const available = agents.agents.map((a) => `"${a.name}"`).join(", ");

			// Validate all agents
			for (const step of steps) {
				if (!agents.agents.find((a) => a.name === step.agent)) {
					ctx.ui.notify(
						`Unknown agent: "${step.agent}". Available: ${available}`,
						"warning",
					);
					return;
				}
			}

			ctx.ui.notify(
				`Running chain: ${steps.map((s) => s.agent).join(" -> ")}...`,
				"info",
			);

			const result = await executeSubagent(
				{
					chain: steps.map((s) => ({ agent: s.agent, task: s.task })),
					context: hasFork ? "fork" : "fresh",
				},
				{
					cwd: ctx.cwd,
					agents: agents.agents,
					agentScope: "both",
					projectAgentsDir: agents.projectAgentsDir,
					parentSessionFile: ctx.sessionFile,
				},
			);

			if (result.isError) {
				ctx.ui.notify(
					`Error: ${result.content[0]?.type === "text" ? result.content[0].text : "Unknown error"}`,
					"error",
				);
			} else {
				const text =
					result.content[0]?.type === "text" ? result.content[0].text : "";
				ctx.ui.notify(
					text.slice(0, 500) + (text.length > 500 ? "..." : ""),
					"info",
				);
			}
		},
	});
}

// ─── /parallel command ─────────────────────────────────────────────────────

export function registerParallelCommand(pi: ExtensionAPI): void {
	pi.registerCommand("parallel", {
		description:
			'Run agents in parallel — /parallel agent1 "task1" -> agent2 "task2"\nOptions: --fork (inherit parent session history), --worktree (isolated git worktrees)',
		handler: async (args: string, ctx: any) => {
			if (!args || args.trim().length === 0) {
				ctx.ui.notify(
					'Usage: /parallel agent1 "task1" -> agent2 "task2"\nExample: /parallel scout "scan frontend" -> scout "scan backend"\nOptions: --fork, --worktree',
					"warning",
				);
				return;
			}

			const hasFork = args.includes("--fork");
			const hasWorktree = args.includes("--worktree");
			const steps = parseChainInput(args);
			if (steps.length === 0) {
				ctx.ui.notify(
					'No valid steps found. Use: /parallel agent1 "task1" -> agent2 "task2"',
					"warning",
				);
				return;
			}

			const agents = getAllAgents(ctx.cwd, "both");
			const available = agents.agents.map((a) => `"${a.name}"`).join(", ");

			// Validate all agents
			for (const step of steps) {
				if (!agents.agents.find((a) => a.name === step.agent)) {
					ctx.ui.notify(
						`Unknown agent: "${step.agent}". Available: ${available}`,
						"warning",
					);
					return;
				}
			}

			ctx.ui.notify(
				`Running parallel: ${steps.map((s) => s.agent).join(", ")}...`,
				"info",
			);

			const result = await executeSubagent(
				{
					tasks: steps.map((s) => ({ agent: s.agent, task: s.task })),
					context: hasFork ? "fork" : "fresh",
					worktree: hasWorktree,
				},
				{
					cwd: ctx.cwd,
					agents: agents.agents,
					agentScope: "both",
					projectAgentsDir: agents.projectAgentsDir,
					parentSessionFile: ctx.sessionFile,
				},
			);

			if (result.isError) {
				ctx.ui.notify(
					`Error: ${result.content[0]?.type === "text" ? result.content[0].text : "Unknown error"}`,
					"error",
				);
			} else {
				const text =
					result.content[0]?.type === "text" ? result.content[0].text : "";
				ctx.ui.notify(
					text.slice(0, 500) + (text.length > 500 ? "..." : ""),
					"info",
				);
			}
		},
	});
}

// ─── /run-chain command ────────────────────────────────────────────────────

export function registerRunChainCommand(pi: ExtensionAPI): void {
	pi.registerCommand("run-chain", {
		description:
			"Launch a saved .chain.md workflow — /run-chain <chainName> -- <task>",
		handler: async (args: string, ctx: any) => {
			if (!args || args.trim().length === 0) {
				ctx.ui.notify("Usage: /run-chain <chainName> -- <task>", "warning");
				return;
			}

			const agents = getAllAgents(ctx.cwd, "both");
			const available = agents.agents.map((a) => `"${a.name}"`).join(", ");

			// Parse chain name and task
			const delimIdx = args.indexOf("-- ");
			let chainName: string;
			let task: string;

			if (delimIdx === -1) {
				ctx.ui.notify(
					"Missing -- delimiter. Usage: /run-chain <chainName> -- <task>",
					"warning",
				);
				return;
			}

			chainName = args.slice(0, delimIdx).trim();
			task = args.slice(delimIdx + 3).trim();

			// For now, treat the chain name as a comma-separated list of agents
			// Chain file support will be added later
			const agentList = chainName.split(",").map((a) => a.trim());

			if (agentList.length === 0) {
				ctx.ui.notify(
					`Unknown chain: "${chainName}". For now, use /chain directly.`,
					"warning",
				);
				return;
			}

			// Validate agents
			for (const aname of agentList) {
				if (!agents.agents.find((a) => a.name === aname)) {
					ctx.ui.notify(
						`Unknown agent: "${aname}". Available: ${available}`,
						"warning",
					);
					return;
				}
			}

			ctx.ui.notify(`Running chain: ${agentList.join(" -> ")}...`, "info");

			const steps = agentList.map((aname) => ({ agent: aname, task }));
			const result = await executeSubagent(
				{ chain: steps },
				{
					cwd: ctx.cwd,
					agents: agents.agents,
					agentScope: "both",
					projectAgentsDir: agents.projectAgentsDir,
					parentSessionFile: ctx.sessionFile,
				},
			);

			if (result.isError) {
				ctx.ui.notify(
					`Error: ${result.content[0]?.type === "text" ? result.content[0].text : "Unknown error"}`,
					"error",
				);
			} else {
				const text =
					result.content[0]?.type === "text" ? result.content[0].text : "";
				ctx.ui.notify(
					text.slice(0, 500) + (text.length > 500 ? "..." : ""),
					"info",
				);
			}
		},
	});
}

// ─── /subagents-doctor command ─────────────────────────────────────────────

export function registerDoctorCommand(pi: ExtensionAPI): void {
	pi.registerCommand("subagents-doctor", {
		description: "Show read-only setup diagnostics for subagents",
		handler: async (_args: string, ctx: any) => {
			const home = process.env.HOME || "";
			const userAgentsDir = `${home}/.pi/agent/agents`;
			const projectAgentsDir = findProjectAgentsDir(ctx.cwd);
			const userChainsDir = `${home}/.pi/agent/chains`;
			const projectChainsDir = findProjectChainsDir(ctx.cwd);

			const lines: string[] = [
				"Subagents Doctor:\n",
				`  User agents dir: ${userAgentsDir} ${dirExists(userAgentsDir) ? "✓" : "✗ (not found — only builtins available)"}`,
				`  Project agents dir: ${projectAgentsDir || "(not found)"} ${projectAgentsDir ? "✓" : "✗"}`,
				`  User chains dir: ${userChainsDir} ${dirExists(userChainsDir) ? "✓" : "✗"}`,
				`  Project chains dir: ${projectChainsDir || "(not found)"} ${projectChainsDir ? "✓" : "✗"}`,
				"",
			];

			// Count agents
			const agents = getAllAgents(ctx.cwd, "both");
			const builtins = agents.agents.filter((a) => a.source === "builtin");
			const userAgents = agents.agents.filter((a) => a.source === "user");
			const projectAgents = agents.agents.filter((a) => a.source === "project");

			lines.push(`  Builtins: ${builtins.length}`);
			for (const a of builtins) {
				lines.push(`    ✓ ${a.name}: ${a.description}`);
			}
			lines.push(`  User agents: ${userAgents.length}`);
			for (const a of userAgents) {
				lines.push(`    ✓ ${a.name}: ${a.description} (${a.filePath})`);
			}
			lines.push(`  Project agents: ${projectAgents.length}`);
			for (const a of projectAgents) {
				lines.push(`    ✓ ${a.name}: ${a.description} (${a.filePath})`);
			}

			lines.push("");
			lines.push(`  Pi binary: ${process.execPath}`);
			lines.push(`  Node version: ${process.version}`);
			lines.push(`  CWD: ${ctx.cwd}`);

			ctx.ui.notify(lines.join("\n"), "info");
		},
	});
}

function dirExists(p: string): boolean {
	try {
		return (
			require("node:fs").existsSync(p) &&
			require("node:fs").statSync(p).isDirectory()
		);
	} catch {
		return false;
	}
}

function findProjectAgentsDir(cwd: string): string | null {
	let currentDir = cwd;
	while (true) {
		const candidate = `${currentDir}/.pi/agents`;
		try {
			if (
				require("node:fs").existsSync(candidate) &&
				require("node:fs").statSync(candidate).isDirectory()
			) {
				return candidate;
			}
		} catch {
			// ignore
		}
		const parentDir = require("node:path").dirname(currentDir);
		if (parentDir === currentDir) return null;
		currentDir = parentDir;
	}
}

function findProjectChainsDir(cwd: string): string | null {
	let currentDir = cwd;
	while (true) {
		const candidate = `${currentDir}/.pi/chains`;
		try {
			if (
				require("node:fs").existsSync(candidate) &&
				require("node:fs").statSync(candidate).isDirectory()
			) {
				return candidate;
			}
		} catch {
			// ignore
		}
		const parentDir = require("node:path").dirname(currentDir);
		if (parentDir === currentDir) return null;
		currentDir = parentDir;
	}
}
