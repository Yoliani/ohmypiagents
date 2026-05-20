/**
 * Builtin commands for ohmypiagents
 *
 * Provides quick access to common operations, similar to oh-my-openagent's
 * builtin-commands system. These are lightweight commands that don't require
 * full agent activation.
 */

import { Type } from "@earendil-works/pi-ai";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import type { AgentConfig } from "../../types";

/** Register all builtin commands */
export function registerBuiltinCommands(
	pi: ExtensionAPI,
	opts?: {
		skillsManager?: any;
		dagManager?: any;
		backgroundManager?: any;
		state?: any;
		contextMonitor?: any;
		hooksManager?: any;
		notificationManager?: any;
		mailbox?: any;
		agents?: Record<string, AgentConfig>;
	},
): void {
	const skillsManager = opts?.skillsManager;
	const dagManager = opts?.dagManager;
	const backgroundManager = opts?.backgroundManager;
	const state = opts?.state;
	const contextMonitor = opts?.contextMonitor;
	const hooksManager = opts?.hooksManager;

	// ─── Extension Status ───────────────────────────────────────────────
	// Status command - comprehensive overview of extension state
	pi.registerTool({
		name: "extension_status",
		label: "Extension Status",
		description:
			"Get a quick overview of the ohmypiagents extension state — active agents, skills, and tasks.",
		promptSnippet: "Check extension status",
		promptGuidelines: [
			"Use extension_status to get a quick overview of the extension",
			"Shows active agents, enabled skills, and running tasks",
		],
		parameters: Type.Object({}),
		execute: async (
			_toolCallId: string,
			_params: Record<string, any>,
			_ctx: any,
		) => {
			const lines: string[] = ["Oh My Pi Agents Status", ""];

			// ── Agents ───────────────────────────────────────────────────
			const agentList = Object.values(opts?.agents || {})
				.filter((a: any) => a.enabled !== false)
				.map(
					(a: any) =>
						`  ${a.icon} ${a.label.padEnd(14)} ${a.name} (${a.model === "auto" ? "auto" : a.model})`,
				);
			lines.push(`Agents: ${agentList.length} available`);
			if (agentList.length > 0) {
				lines.push(...agentList);
			}
			lines.push("");

			// ── Skills ───────────────────────────────────────────────────
			if (skillsManager) {
				const stats = skillsManager.getStats();
				const enabledSkills = skillsManager.getEnabled();
				lines.push(`Skills: ${stats.enabled}/${stats.total} enabled`);
				if (stats.byCategory && Object.keys(stats.byCategory).length > 0) {
					const catLines = Object.entries(
						stats.byCategory as Record<string, number>,
					)
						.map(([cat, count]) => `    ${cat}: ${count}`)
						.join("\n");
					lines.push(`By Category:\n${catLines}`);
				}
				if (enabledSkills.length > 0) {
					const skillLines = enabledSkills
						.slice(0, 10)
						.map((s: any) => `    ${s.icon || "⚡"} ${s.name}`)
						.join("\n");
					lines.push(`Enabled:\n${skillLines}`);
					if (enabledSkills.length > 10) {
						lines.push(`    ... and ${enabledSkills.length - 10} more`);
					}
				}
				lines.push("");
			}

			// ── Background Tasks ─────────────────────────────────────────
			if (backgroundManager) {
				const stats = backgroundManager.getStats();
				lines.push(`Background Tasks:`);
				lines.push(`  Total: ${stats.total}`);
				lines.push(`  Pending: ${stats.pending}`);
				lines.push(`  Running: ${stats.running}`);
				lines.push(`  Completed: ${stats.completed}`);
				lines.push(`  Error: ${stats.error}`);
				lines.push(`  Cancelled: ${stats.cancelled}`);
				if (stats.concurrencySlots.size > 0) {
					const slotLines: string[] = [];
					for (const [
						key,
						slot,
					] of stats.concurrencySlots.entries() as Iterable<
						[string, { active: number; queued: number }]
					>) {
						slotLines.push(
							`    ${key}: ${slot.active} active, ${slot.queued} queued`,
						);
					}
					lines.push(`  Concurrency Slots:\n${slotLines.join("\n")}`);
				}
				lines.push("");
			}

			// ── Task DAGs ────────────────────────────────────────────────
			if (dagManager) {
				const stats = dagManager.getStats();
				lines.push(
					`Task DAGs: ${stats.totalDAGs} DAGs, ${stats.totalTasks} tasks`,
				);
				if (stats.completionRate !== undefined) {
					lines.push(`  Completion: ${stats.completionRate}%`);
				}
				if (stats.byStatus && Object.keys(stats.byStatus).length > 0) {
					const statusLines = Object.entries(
						stats.byStatus as Record<string, number>,
					)
						.filter(([, count]) => count > 0)
						.map(([status, count]) => `    ${status}: ${count}`)
						.join("\n");
					lines.push(`  By Status:\n${statusLines}`);
				}
				lines.push("");
			}

			// ── Session State ────────────────────────────────────────────
			if (state) {
				lines.push(`Session State:`);
				lines.push(`  Tasks: ${state.tasks?.length} || 0`);
				lines.push(`  Plans: ${state.plans?.length} || 0`);
				lines.push(`  Analyses: ${state.analyses?.length} || 0`);
				lines.push(`  Queries: ${state.queries?.length} || 0`);
				lines.push("");
			}

			// ── Context Monitor ──────────────────────────────────────────
			if (contextMonitor) {
				const status = contextMonitor.getStatus?.();
				if (status) {
					const pct = status.maxTokens
						? Math.round((status.currentTokens / status.maxTokens) * 100)
						: 0;
					const icon =
						status.status === "critical"
							? "🔴"
							: status.status === "warning"
								? "🟡"
								: "🟢";
					lines.push(
						`Context Window: ${icon}${status.currentTokens.toLocaleString}()/ ${status.maxTokens.toLocaleString()} tokens (${pct}%) — ${status.status.toUpperCase()}`,
					);
					lines.push(
						`  Remaining: ${status.tokensRemaining.toLocaleString()} tokens`,
					);
					lines.push("");
				}
			}

			// ── Notifications ────────────────────────────────────────────
			if (opts?.notificationManager) {
				const nStats = opts.notificationManager.getStats?.();
				if (nStats) {
					lines.push(
						`Notifications: ${nStats.total} total, ${nStats.visible} visible, ${nStats.unacknowledged} unacknowledged`,
					);
					if (nStats.byType && Object.keys(nStats.byType).length > 0) {
						const typeLines = Object.entries(
							nStats.byType as Record<string, number>,
						)
							.filter(([, count]) => count > 0)
							.map(([type, count]) => `    ${type}: ${count}`)
							.join("\n");
						lines.push(`  By Type:\n${typeLines}`);
					}
					lines.push("");
				}
			}

			// ── Mailbox ──────────────────────────────────────────────────
			if (opts?.mailbox) {
				const mStats = opts.mailbox.getStats?.();
				if (mStats) {
					lines.push(
						`Team Mailbox: ${mStats.total} messages, ${mStats.unread} unread`,
					);
					if (mStats.byAgent && Object.keys(mStats.byAgent).length > 0) {
						const agentLines = Object.entries(mStats.byAgent)
							.map(
								([agent, data]: [string, any]) =>
									`    ${agent}: ${data.sent} sent, ${data.received} received`,
							)
							.join("\n");
						lines.push(`  By Agent:\n${agentLines}`);
					}
					lines.push("");
				}
			}

			// ── Hooks ────────────────────────────────────────────────────
			if (hooksManager) {
				const hStats = hooksManager.getStats?.();
				if (hStats) {
					lines.push(`Hooks: ${hStats.enabled}/${hStats.total} enabled`);
					if (hStats.byEvent && Object.keys(hStats.byEvent).length > 0) {
						const eventLines = Object.entries(
							hStats.byEvent as Record<string, number>,
						)
							.filter(([, count]) => count > 0)
							.map(([event, count]) => `    ${event}: ${count}`)
							.join("\n");
						lines.push(`  By Event:\n${eventLines}`);
					}
					lines.push("");
				}
			}

			// ── Footer ───────────────────────────────────────────────────
			lines.push("Commands: /agents, /skills, /dag, /hooks, /mailbox, /logs");

			return {
				content: [{ type: "text" as const, text: lines.join("\n") }],
				details: {
					status: "active",
					skills: skillsManager ? skillsManager.getStats() : null,
					dags: dagManager ? dagManager.getStats() : null,
					background: backgroundManager ? backgroundManager.getStats() : null,
					contextMonitor: contextMonitor ? contextMonitor.getStatus?.() : null,
					hooks: hooksManager ? hooksManager.getStats?.() : null,
					notifications: opts?.notificationManager
						? opts.notificationManager.getStats?.()
						: null,
					mailbox: opts?.mailbox ? opts.mailbox.getStats?.() : null,
				},
			};
		},
	});

	// Quick task command - create a simple task without full orchestration
	pi.registerTool({
		name: "quick_task",
		label: "Quick Task",
		description:
			"Create a simple task for an agent without full orchestration. Useful for small, focused tasks.",
		promptSnippet: "Create a quick task",
		promptGuidelines: [
			"Use quick_task for small, focused tasks",
			"Specify the agent and a clear task description",
			"Use run_in_background=true for longer tasks",
		],
		parameters: Type.Object({
			agent: Type.String({
				description:
					"Agent to assign the task to (e.g., sisyphus, oracle, librarian)",
			}),
			task: Type.String({
				description: "Clear, concise task description",
			}),
			run_in_background: Type.Boolean({
				description: "Run in background (default: false)",
				default: false,
			}),
		}),
		execute: async (
			_toolCallId: string,
			params: Record<string, any>,
			_ctx: any,
		) => {
			if (params.run_in_background && backgroundManager) {
				const taskId = `quick-${Date.now()}`;
				backgroundManager.createTask(taskId, params.agent, params.task, {
					category: "quick",
				});
				return {
					content: [
						{
							type: "text" as const,
							text: `Task '${params.task}' queued for ${params.agent} (background task: ${taskId})`,
						},
					],
					details: {
						taskId,
						agent: params.agent,
						task: params.task,
						status: "pending",
					},
				};
			}
			if (state) {
				const taskId = `quick-${Date.now()}`;
				state.tasks.push({
					id: taskId,
					agent: params.agent,
					task: params.task,
					status: "delegated",
					createdAt: Date.now(),
				});
				return {
					content: [
						{
							type: "text" as const,
							text: `Task created: ${params.task} assigned to ${params.agent} (id: ${taskId})`,
						},
					],
					details: {
						taskId,
						agent: params.agent,
						task: params.task,
						status: "delegated",
					},
				};
			}
			return {
				content: [
					{
						type: "text" as const,
						text: `Task created: ${params.task} assigned to ${params.agent}`,
					},
				],
				details: {
					taskId: `quick-fallback-${Date.now()}`,
					agent: params.agent,
					task: params.task,
					status: "delegated",
				},
			};
		},
	});

	// Quick search command - fast codebase search
	pi.registerTool({
		name: "quick_search",
		label: "Quick Search",
		description:
			"Fast codebase search for patterns, files, or symbols. Returns relevant results with file paths.",
		promptSnippet: "Search the codebase",
		promptGuidelines: [
			"Use quick_search for fast codebase searches",
			"Specify a pattern, file name, or symbol to search for",
			"Results include file paths and relevant line snippets",
		],
		parameters: Type.Object({
			pattern: Type.String({
				description: "Search pattern (file name, symbol, or code snippet)",
			}),
			limit: Type.Number({
				description: "Maximum number of results (default: 10)",
				default: 10,
			}),
		}),
		execute: async (
			_toolCallId: string,
			params: Record<string, any>,
			_ctx: any,
		) => {
			// Try to search the actual codebase using grep
			try {
				const { execSync } = await import("child_process");
				const startTime = Date.now();
				const limit = params.limit || 10;
				const pattern = params.pattern;

				// Use grep to search the codebase
				const command = `grep -rn -I -w "${pattern}" --include='*.{ts,tsx,js,jsx,md,json,yaml,yml,css,html,py,rb,go,rs,java,kt,swift}' . 2>/dev/null | head -${limit}`;
				const rawOutput = execSync(command, {
					encoding: "utf-8",
					timeout: 10000,
				}).trim();

				const elapsed = Date.now() - startTime;

				if (!rawOutput) {
					return {
						content: [
							{
								type: "text" as const,
								text: `No results found for '${pattern}' in the codebase.\n\nSearched in: ./\nTime: ${elapsed}ms`,
							},
						],
						details: {
							pattern: params.pattern,
							limit: params.limit,
							count: 0,
							results: [],
							timeMs: elapsed,
						},
					};
				}

				// Parse grep output (path:line:content)
				const results: Array<{ file: string; line: number; content: string }> =
					[];
				const lines = rawOutput.split("\n");
				for (const line of lines.slice(0, limit)) {
					const colonIdx = line.indexOf(":");
					if (colonIdx === -1) continue;
					const path = line.slice(0, colonIdx);
					const rest = line.slice(colonIdx + 1);
					const secondColonIdx = rest.indexOf(":");
					if (secondColonIdx === -1) continue;
					const lineNumber = parseInt(rest.slice(0, secondColonIdx), 10);
					const content = rest.slice(secondColonIdx + 1);
					if (!isNaN(lineNumber) && content) {
						results.push({ file: path, line: lineNumber, content });
					}
				}

				const formattedResults = results
					.map((r) => {
						const relPath = r.file.replace(/^\.\//, "");
						return relPath + ":" + r.line + "\n" + r.content;
					})
					.join("\n\n---\n\n");

				return {
					content: [
						{
							type: "text" as const,
							text:
								"Found " +
								results.length +
								" result(s) for '" +
								pattern +
								"':\n\n" +
								formattedResults +
								"\n\nTime: " +
								elapsed +
								"ms",
						},
					],
					details: {
						pattern: params.pattern,
						limit: params.limit,
						count: results.length,
						results: results.map((r) => ({
							file: r.file,
							line: r.line,
							content: r.content,
						})),
						timeMs: elapsed,
					},
				};
			} catch (error: unknown) {
				// Fallback to session entry search if grep fails
				if (_ctx?.sessionManager) {
					const entries = _ctx.sessionManager.getEntries?.() || [];
					const matching = entries
						.filter(
							(e: any) =>
								e.content
									?.toLowerCase()
									.includes(params.pattern.toLowerCase()) ||
								e.filePath
									?.toLowerCase()
									.includes(params.pattern.toLowerCase()),
						)
						.slice(0, params.limit || 10);
					return {
						content: [
							{
								type: "text" as const,
								text:
									"Found " +
										matching.length +
										" results for '" +
										params.pattern +
										"':\n\n" +
										matching
											.map(
												(m: any) =>
													"  - " +
													(m.filePath || m.customType) +
													": " +
													(m.content?.slice(0, 100) || ""),
											)
											.join("\n") || "  (no matches)",
							},
						],
						details: {
							pattern: params.pattern,
							limit: params.limit,
							count: matching.length,
							results: matching,
							timeMs: 0,
						},
					};
				}
				return {
					content: [
						{
							type: "text" as const,
							text:
								"Search for '" +
								params.pattern +
								"' returned no results (no session data available)",
						},
					],
					details: {
						pattern: params.pattern,
						limit: params.limit,
						count: 0,
						results: [],
						timeMs: 0,
					},
				};
			}
		},
	});

	// Quick plan command - create a simple plan
	pi.registerTool({
		name: "quick_plan",
		label: "Quick Plan",
		description:
			"Create a simple execution plan without full planning interview. Useful for straightforward tasks.",
		promptSnippet: "Create a quick plan",
		promptGuidelines: [
			"Use quick_plan for straightforward tasks",
			"Specify the goal and any constraints",
			"Plan will include milestones and estimated effort",
		],
		parameters: Type.Object({
			goal: Type.String({
				description: "Clear description of what needs to be accomplished",
			}),
			constraints: Type.Array(Type.String(), {
				description: "Any constraints or requirements (optional)",
			}),
		}),
		execute: async (
			_toolCallId: string,
			params: Record<string, any>,
			_ctx: any,
		) => {
			const planId = `plan-${Date.now()}`;
			const goalLower = params.goal.toLowerCase();

			// Detect complexity level for estimation
			const complexityWords = [
				"complex",
				"advanced",
				"enterprise",
				"full",
				"complete",
				"redesign",
				"refactor",
				"migrate",
				"scale",
				"optimize",
				"integrate",
				"implement",
				"build",
				"create",
			];
			const complexityScore = complexityWords.filter((w) =>
				goalLower.includes(w),
			).length;
			const complexity =
				complexityScore >= 4 ? "high" : complexityScore >= 2 ? "medium" : "low";

			// Base phases from Prometheus planning methodology
			const baseMilestones: any[] = [
				{
					id: 1,
					title: "Requirements Analysis",
					status: "pending",
					description:
						"Understand requirements, constraints, and success criteria",
					effort:
						complexity === "low"
							? "2-4h"
							: complexity === "medium"
								? "1-2d"
								: "2-3d",
					risks: [],
					dependsOn: [],
					parallelizable: false,
				},
				{
					id: 2,
					title: "Architecture & Design",
					status: "pending",
					description:
						"Design solution architecture, data models, and interfaces",
					effort:
						complexity === "low"
							? "2-4h"
							: complexity === "medium"
								? "2-3d"
								: "3-5d",
					risks: ["Design may need iteration based on feasibility findings"],
					dependsOn: [1],
					parallelizable: false,
				},
				{
					id: 3,
					title: "Core Implementation",
					status: "pending",
					description: "Build the core functionality in modular increments",
					effort:
						complexity === "low"
							? "1-2d"
							: complexity === "medium"
								? "1-2w"
								: "2-4w",
					risks: [
						"Scope creep — validate assumptions early",
						"Technical debt from rushing",
					],
					dependsOn: [2],
					parallelizable: true,
				},
				{
					id: 4,
					title: "Testing & Validation",
					status: "pending",
					description: "Write unit, integration, and end-to-end tests",
					effort:
						complexity === "low"
							? "1-2d"
							: complexity === "medium"
								? "3-5d"
								: "1-2w",
					risks: ["Edge cases may require rework"],
					dependsOn: [3],
					parallelizable: false,
				},
			];

			// Add domain-specific milestones using Prometheus-style risk assessment
			const extraMilestones: any[] = [];
			const hasKeyword = (kw: string) => goalLower.includes(kw);
			let nextId = baseMilestones.length + 1;

			if (hasKeyword("api") || hasKeyword("endpoint") || hasKeyword("route")) {
				extraMilestones.push(
					{
						id: nextId++,
						title: "API Contract Design",
						status: "pending",
						description:
							"Define OpenAPI/GraphQL schema, request/response types, error formats",
						effort: "1-2d",
						risks: ["Contract changes require client updates"],
						dependsOn: [2],
						parallelizable: false,
					},
					{
						id: nextId++,
						title: "API Implementation",
						status: "pending",
						description: "Implement routes, middleware, and business logic",
						effort: complexity === "low" ? "2-3d" : "1-2w",
						risks: ["Performance bottlenecks under load"],
						dependsOn: [nextId - 1],
						parallelizable: true,
					},
					{
						id: nextId++,
						title: "API Integration Tests",
						status: "pending",
						description: "Test all endpoints with real data flows",
						effort: "1-2d",
						risks: [],
						dependsOn: [nextId - 1],
						parallelizable: true,
					},
				);
			}
			if (
				hasKeyword("ui") ||
				hasKeyword("frontend") ||
				hasKeyword("component") ||
				hasKeyword("css")
			) {
				extraMilestones.push(
					{
						id: nextId++,
						title: "UI Component Library",
						status: "pending",
						description:
							"Build reusable components with consistent design tokens",
						effort: complexity === "low" ? "2-3d" : "1-2w",
						risks: ["Design system may need iteration"],
						dependsOn: [2],
						parallelizable: true,
					},
					{
						id: nextId++,
						title: "Page Assembly & State Management",
						status: "pending",
						description: "Wire components into pages with proper state flow",
						effort: "3-5d",
						risks: ["State management complexity may increase"],
						dependsOn: [nextId - 1],
						parallelizable: false,
					},
					{
						id: nextId++,
						title: "Cross-browser & Accessibility Testing",
						status: "pending",
						description: "Test UI across browsers and verify WCAG compliance",
						effort: "1-2d",
						risks: [],
						dependsOn: [nextId - 1],
						parallelizable: true,
					},
				);
			}
			if (
				hasKeyword("database") ||
				hasKeyword("db") ||
				hasKeyword("sql") ||
				hasKeyword("schema")
			) {
				extraMilestones.push(
					{
						id: nextId++,
						title: "Data Model Design",
						status: "pending",
						description: "Design normalized schema, relationships, and indexes",
						effort: "1-2d",
						risks: ["Schema changes are hard to reverse"],
						dependsOn: [2],
						parallelizable: false,
					},
					{
						id: nextId++,
						title: "Migration & Seed Implementation",
						status: "pending",
						description: "Write migrations, seed data, and backup strategy",
						effort: "1-2d",
						risks: ["Data migration risks in production"],
						dependsOn: [nextId - 1],
						parallelizable: false,
					},
				);
			}
			if (
				hasKeyword("auth") ||
				hasKeyword("security") ||
				hasKeyword("login") ||
				hasKeyword("oauth")
			) {
				extraMilestones.push(
					{
						id: nextId++,
						title: "Security Architecture Review",
						status: "pending",
						description:
							"Threat model, identify attack surfaces, plan defenses",
						effort: "1-2d",
						risks: ["Incomplete threat modeling leads to vulnerabilities"],
						dependsOn: [2],
						parallelizable: false,
					},
					{
						id: nextId++,
						title: "Authentication Implementation",
						status: "pending",
						description:
							"Implement auth flows, token management, session handling",
						effort: "3-5d",
						risks: [
							"Security vulnerabilities from misconfiguration",
							"Token management complexity",
						],
						dependsOn: [nextId - 1],
						parallelizable: false,
					},
				);
			}
			if (
				hasKeyword("deploy") ||
				hasKeyword("docker") ||
				hasKeyword("kubernetes") ||
				hasKeyword("ci")
			) {
				extraMilestones.push(
					{
						id: nextId++,
						title: "Infrastructure as Code",
						status: "pending",
						description:
							"Define Docker/Kubernetes manifests and environment configs",
						effort: "2-3d",
						risks: ["Environment drift between local and prod"],
						dependsOn: [2],
						parallelizable: true,
					},
					{
						id: nextId++,
						title: "CI/CD Pipeline",
						status: "pending",
						description: "Set up automated testing, building, and deployment",
						effort: "1-2d",
						risks: ["Pipeline failures block deployments"],
						dependsOn: [nextId - 1],
						parallelizable: false,
					},
				);
			}
			if (hasKeyword("doc") || hasKeyword("readme") || hasKeyword("wiki")) {
				extraMilestones.push({
					id: nextId++,
					title: "Documentation",
					status: "pending",
					description:
						"Write API docs, user guides, and architecture decision records",
					effort: "1-3d",
					risks: ["Docs become outdated quickly without maintenance plan"],
					dependsOn: [3],
					parallelizable: true,
				});
			}

			const allMilestones = [...baseMilestones, ...extraMilestones];

			// Identify parallelization opportunities
			const parallelGroups = allMilestones
				.filter((m) => m.parallelizable)
				.map((m) => m.title);
			const parallelNote =
				parallelGroups.length > 0
					? `\n\n⚡ Parallelization: These tasks can run concurrently: ${parallelGroups.join(", ")}`
					: "";

			// Collect all risks
			const allRisks = allMilestones
				.flatMap((m) => (m.risks || []).map((risk: string) => `  • ${risk}`))
				.filter((v, i, a) => a.indexOf(v) === i); // dedupe

			// Calculate total estimated effort
			const effortRange = (effort: string) => {
				const match = effort.match(/(\d+)-(\d+)/);
				if (match) {
					return { min: parseInt(match[1]), max: parseInt(match[2]) };
				}
				const single = parseInt(effort);
				return { min: single, max: single };
			};
			const totalMin = allMilestones.reduce((sum, m) => {
				const range = effortRange(m.effort || "1");
				return sum + range.min;
			}, 0);
			const totalMax = allMilestones.reduce((sum, m) => {
				const range = effortRange(m.effort || "1");
				return sum + range.max;
			}, 0);
			const effortLabel = allMilestones.every((m) =>
				(m.effort || "1").includes("h"),
			)
				? `${totalMin}-${totalMax} hours`
				: allMilestones.every((m) => (m.effort || "1").includes("d"))
					? `${totalMin}-${totalMax} days`
					: allMilestones.every((m) => (m.effort || "1").includes("w"))
						? `${totalMin}-${totalMax} weeks`
						: `${totalMin}-${totalMax} units`;

			if (state) {
				state.plans.push({
					id: planId,
					goal: params.goal,
					constraints: params.constraints || [],
					milestones: allMilestones.map((m: any) => m.title),
					status: "created",
					createdAt: Date.now(),
				});
			}

			// Format output with Prometheus-style richness
			const milestoneLines = allMilestones
				.map((m: any) => {
					const deps =
						m.dependsOn?.length > 0
							? ` [depends: ${m.dependsOn.join(", ")}]`
							: "";
					const effortInfo = m.effort ? ` (~${m.effort})` : "";
					return `  ${m.id}. ${m.title}${deps}${effortInfo}`;
				})
				.join("\n");

			const constraintText = params.constraints?.length
				? "\n\nConstraints: " + params.constraints.join(", ")
				: "";

			const riskText =
				allRisks.length > 0 ? "\n\n⚠️ Key Risks:\n" + allRisks.join("\n") : "";

			const content = `📋 **Plan Created**\n\n**Goal:** ${params.goal}\n**Complexity:** ${complexity}\n**Estimated Total Effort:** ${effortLabel}\n\n**Milestones:**\n${milestoneLines}${parallelNote}${riskText}${constraintText}\n\n💡 **Tip:** For complex tasks, use the \`create_plan\` tool for a more detailed planning interview with the Prometheus agent.`;

			return {
				content: [{ type: "text" as const, text: content }],
				details: {
					planId,
					goal: params.goal,
					complexity,
					constraints: params.constraints || [],
					milestones: allMilestones,
					extimatedEffort: effortLabel,
					risks: allRisks,
					parallelization: parallelGroups,
					status: "created",
				},
			};
		},
	});

	// Skill marketplace discovery — fetch skills from GitHub repositories
	const SKILL_REPOS = [
		{
			owner: "code-yeongyu",
			repo: "oh-my-openagent",
			path: "/src/features/builtin-skills",
		},
		{ owner: "anthropics", repo: "prompt-library", path: "/skills" },
	];

	pi.registerTool({
		name: "skill_discovery",
		label: "Skill Discovery",
		description:
			"Discover new skills from GitHub repositories. Searches for SKILL.md files in known repositories and returns available skills with metadata.",
		promptSnippet: "Discover new skills from GitHub",
		promptGuidelines: [
			"Use skill_discovery to find new skills from GitHub repositories",
			"Results include skill name, description, category, and install instructions",
			"Use install_skill tool to install discovered skills",
		],
		parameters: Type.Object({
			search: Type.String({
				description: "Optional search keyword to filter skills",
				default: "",
			}),
			category: Type.String({
				description:
					"Optional category filter (e.g., development, devops, security)",
				default: "",
			}),
			limit: Type.Number({
				description: "Maximum number of results (default: 20)",
				default: 20,
			}),
		}),
		execute: async (
			_toolCallId: string,
			params: Record<string, any>,
			_ctx: any,
		) => {
			const search = (params.search || "").toLowerCase();
			const category = (params.category || "").toLowerCase();
			const limit = params.limit || 20;
			const discoveredSkills: Array<{
				name: string;
				label: string;
				description: string;
				category: string;
				source: string;
				url: string;
				contentLength: number;
			}> = [];

			// Try to fetch from GitHub repositories
			for (const repo of SKILL_REPOS) {
				try {
					const { execSync } = await import("child_process");
					const startTime = Date.now();

					// Use GitHub CLI to search for SKILL.md files
					const command = `gh search code "SKILL.md in:${repo.path} repo:${repo.owner}/${repo.repo}" --limit 50 --json name,path,url --jq '.[].path' 2>/dev/null`;
					const rawOutput = execSync(command, {
						encoding: "utf-8",
						timeout: 15000,
					}).trim();

					if (!rawOutput) continue;

					const lines = rawOutput.split("\n");
					for (const filePath of lines.slice(
						0,
						limit - discoveredSkills.length,
					)) {
						if (discoveredSkills.length >= limit) break;

						try {
							// Fetch the SKILL.md content
							const fetchCommand = `curl -s "https://raw.githubusercontent.com/${repo.owner}/${repo.repo}/main/${filePath}" 2>/dev/null | head -50`;
							const content = execSync(fetchCommand, {
								encoding: "utf-8",
								timeout: 10000,
							});

							// Parse frontmatter for metadata
							const nameMatch = content.match(/name:\s*(.+)/);
							const descMatch = content.match(/description:\s*(.+)/);
							const catMatch = content.match(/category:\s*(.+)/);

							const name =
								nameMatch?.[1]?.trim() ||
								filePath.split("/").pop() ||
								"unknown";
							const label = name;
							const description =
								descMatch?.[1]?.trim() || "No description available";
							const skillCategory = catMatch?.[1]?.trim() || "general";

							// Apply filters
							if (
								search &&
								!name.toLowerCase().includes(search) &&
								!description.toLowerCase().includes(search) &&
								!skillCategory.toLowerCase().includes(search)
							) {
								continue;
							}
							if (category && !skillCategory.toLowerCase().includes(category)) {
								continue;
							}

							discoveredSkills.push({
								name,
								label,
								description,
								category: skillCategory,
								source: `${repo.owner}/${repo.repo}`,
								url: `https://github.com/${repo.owner}/${repo.repo}/blob/main/${filePath}`,
								contentLength: content.length,
							});
						} catch (_err) {}
					}

					const elapsed = Date.now() - startTime;
					if (elapsed > 14000) {
					}
				} catch (_err) {}
			}

			// Fallback: return built-in registry if GitHub search fails
			if (discoveredSkills.length === 0) {
				return {
					content: [
						{
							type: "text" as const,
							text: `Skill discovery requires GitHub CLI (gh) to be installed and authenticated.\n\nCurrent built-in skills available:\n  - ${SKILL_REPOS.map((r) => r.repo).join("\n  - ")}\n\nYou can also browse skills manually at:\n  - https://github.com/${SKILL_REPOS.map((r) => `${r.owner}/${r.repo}`).join("\n  - ")}\n\nTo install GitHub CLI: brew install gh\nThen authenticate: gh auth login`,
						},
					],
					details: {
						search,
						category,
						limit,
						count: 0,
						results: [],
						fallback: true,
					},
				};
			}

			const formattedResults = discoveredSkills
				.map((s, i) => {
					const catBadge = `[${s.category}]`;
					return `${i + 1}. ${s.name} ${catBadge}\n   ${s.description}\n   Source: ${s.source}\n   URL: ${s.url}`;
				})
				.join("\n\n");

			return {
				content: [
					{
						type: "text" as const,
						text: `Discovered ${discoveredSkills.length} skill(s)${search ? ` matching "${search}"` : ""}${category ? ` in category "${category}"` : ""}:\n\n${formattedResults}\n\n💡 Tip: Use the install_skill command to install any of these skills.`,
					},
				],
				details: {
					search,
					category,
					limit,
					count: discoveredSkills.length,
					results: discoveredSkills,
					fallback: false,
				},
			};
		},
	});
}

/** Get all builtin command definitions */
export function getBuiltinCommands(): Array<{
	name: string;
	label: string;
	description: string;
	execute: () => Promise<unknown>;
}> {
	return [
		{
			name: "extension_status",
			label: "Extension Status",
			description: "Get a quick overview of the ohmypiagents extension state",
			execute: async () => ({ status: "active" }),
		},
		{
			name: "quick_task",
			label: "Quick Task",
			description:
				"Create a simple task for an agent without full orchestration",
			execute: async () => ({ task: "created" }),
		},
		{
			name: "quick_search",
			label: "Quick Search",
			description: "Fast codebase search for patterns, files, or symbols",
			execute: async () => ({ results: [] }),
		},
		{
			name: "quick_plan",
			label: "Quick Plan",
			description:
				"Create a simple execution plan without full planning interview",
			execute: async () => ({ plan: "created" }),
		},
	];
}
