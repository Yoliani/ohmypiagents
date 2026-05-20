/**
 * Subagent executor — spawns child pi processes for subagent tasks.
 *
 * Each subagent is a separate `pi --mode json -p` invocation with the
 * agent's system prompt, tools, and model configuration.
 */

import { spawn } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { AgentDefinition, AgentScope } from "./agents";
import { createForkContextResolver, type ForkContext } from "./fork-context";
import {
	type WorktreeSetup,
	type WorktreeDiff,
	createWorktrees,
	cleanupWorktrees,
	diffWorktrees,
	findWorktreeTaskCwdConflict,
	formatWorktreeTaskCwdConflict,
	formatWorktreeDiffSummary,
} from "./worktree";
import type { TextContent } from "@earendil-works/pi-ai";

// ─── Types ──────────────────────────────────────────────────────────────────

export interface UsageStats {
	input: number;
	output: number;
	cacheRead: number;
	cacheWrite: number;
	cost: number;
	contextTokens: number;
	turns: number;
}

export interface SingleResult {
	agent: string;
	agentSource: "builtin" | "user" | "project" | "unknown";
	task: string;
	exitCode: number;
	messages: Array<{
		role: string;
		content: Array<{ type: string; text?: string }>;
	}>;
	stderr: string;
	usage: UsageStats;
	model?: string;
	stopReason?: string;
	errorMessage?: string;
	step?: number;
}

export type SubagentMode = "single" | "parallel" | "chain";

export interface SubagentDetails {
	mode: SubagentMode;
	results: SingleResult[];
}

// ─── Constants ──────────────────────────────────────────────────────────────

const MAX_PARALLEL_TASKS = 8;
const MAX_CONCURRENCY = 4;

// ─── Helpers ────────────────────────────────────────────────────────────────

function getPiInvocation(args: string[]): { command: string; args: string[] } {
	const currentScript = process.argv[1];
	const isBunVirtualScript = currentScript?.startsWith("/$bunfs/root/");
	if (currentScript && !isBunVirtualScript && fs.existsSync(currentScript)) {
		return { command: process.execPath, args: [currentScript, ...args] };
	}

	const execName = path.basename(process.execPath).toLowerCase();
	const isGenericRuntime = /^(node|bun)(\.exe)?$/.test(execName);
	if (!isGenericRuntime) {
		return { command: process.execPath, args };
	}

	return { command: "pi", args };
}

async function writePromptToTempFile(
	agentName: string,
	prompt: string,
): Promise<{ dir: string; filePath: string }> {
	const tmpDir = await fs.promises.mkdtemp(
		path.join(os.tmpdir(), "pi-subagent-"),
	);
	const safeName = agentName.replace(/[^\w.-]+/g, "_");
	const filePath = path.join(tmpDir, `prompt-${safeName}.md`);
	await fs.promises.writeFile(filePath, prompt, {
		encoding: "utf-8",
		mode: 0o600,
	});
	return { dir: tmpDir, filePath };
}

function getFinalOutput(
	messages: Array<{
		role: string;
		content: Array<{ type: string; text?: string }>;
	}>,
): string {
	for (let i = messages.length - 1; i >= 0; i--) {
		const msg = messages[i];
		if (msg.role === "assistant") {
			for (const part of msg.content) {
				if (part.type === "text" && part.text) return part.text;
			}
		}
	}
	return "";
}

// ─── Concurrency helper ────────────────────────────────────────────────────

async function mapWithConcurrencyLimit<TIn, TOut>(
	items: TIn[],
	concurrency: number,
	fn: (item: TIn, index: number) => Promise<TOut>,
): Promise<TOut[]> {
	if (items.length === 0) return [];
	const limit = Math.max(1, Math.min(concurrency, items.length));
	const results: TOut[] = new Array(items.length);
	let nextIndex = 0;
	const workers = new Array(limit).fill(null).map(async () => {
		while (true) {
			const current = nextIndex++;
			if (current >= items.length) return;
			results[current] = await fn(items[current], current);
		}
	});
	await Promise.all(workers);
	return results;
}

// ─── Core executor ──────────────────────────────────────────────────────────

type OnUpdateCallback = (partial: {
	content: TextContent[];
	details?: SubagentDetails;
}) => void;

async function runSingleAgent(
	defaultCwd: string,
	agent: AgentDefinition,
	task: string,
	cwd: string | undefined,
	step: number | undefined,
	signal: AbortSignal | undefined,
	onUpdate: OnUpdateCallback | undefined,
	makeDetails: (results: SingleResult[]) => SubagentDetails,
	sessionFile?: string,
): Promise<SingleResult> {
	const args: string[] = ["--mode", "json", "-p"];
	if (!sessionFile) args.push("--no-session");
	if (agent.model && agent.model !== "auto") args.push("--model", agent.model);
	if (agent.tools && agent.tools.length > 0)
		args.push("--tools", agent.tools.join(","));

	const currentResult: SingleResult = {
		agent: agent.name,
		agentSource: agent.source,
		task,
		exitCode: 0,
		messages: [],
		stderr: "",
		usage: {
			input: 0,
			output: 0,
			cacheRead: 0,
			cacheWrite: 0,
			cost: 0,
			contextTokens: 0,
			turns: 0,
		},
		model: agent.model,
		step,
	};

	const emitUpdate = () => {
		if (onUpdate) {
			onUpdate({
				content: [
					{
						type: "text",
						text: getFinalOutput(currentResult.messages) || "(running...)",
					},
				],
				details: makeDetails([currentResult]),
			});
		}
	};

	let tmpPromptDir: string | null = null;
	let tmpPromptPath: string | null = null;

	try {
		// Write system prompt to temp file if agent has one
		if (agent.systemPrompt && agent.systemPrompt.trim()) {
			const tmp = await writePromptToTempFile(agent.name, agent.systemPrompt);
			tmpPromptDir = tmp.dir;
			tmpPromptPath = tmp.filePath;
			args.push("--append-system-prompt", tmpPromptPath);
		}

		// Use forked session file if provided
		if (sessionFile) {
			args.push("--session", sessionFile);
		}

		args.push(task);
		let wasAborted = false;

		const exitCode = await new Promise<number>((resolve) => {
			const invocation = getPiInvocation(args);
			const proc = spawn(invocation.command, invocation.args, {
				cwd: cwd ?? defaultCwd,
				shell: false,
				stdio: ["ignore", "pipe", "pipe"],
			});
			let buffer = "";

			const processLine = (line: string) => {
				if (!line.trim()) return;
				let event: any;
				try {
					event = JSON.parse(line);
				} catch {
					return;
				}

				if (event.type === "message_end" && event.message) {
					const msg = event.message as any;
					currentResult.messages.push(msg);

					if (msg.role === "assistant") {
						currentResult.usage.turns++;
						const usage = msg.usage;
						if (usage) {
							currentResult.usage.input += usage.input || 0;
							currentResult.usage.output += usage.output || 0;
							currentResult.usage.cacheRead += usage.cacheRead || 0;
							currentResult.usage.cacheWrite += usage.cacheWrite || 0;
							currentResult.usage.cost += usage.cost?.total || 0;
							currentResult.usage.contextTokens = usage.totalTokens || 0;
						}
						if (!currentResult.model && msg.model)
							currentResult.model = msg.model;
						if (msg.stopReason) currentResult.stopReason = msg.stopReason;
						if (msg.errorMessage) currentResult.errorMessage = msg.errorMessage;
					}
					emitUpdate();
				}

				if (event.type === "tool_result_end" && event.message) {
					currentResult.messages.push(event.message as any);
					emitUpdate();
				}
			};

			proc.stdout.on("data", (data) => {
				buffer += data.toString();
				const lines = buffer.split("\n");
				buffer = lines.pop() || "";
				for (const line of lines) processLine(line);
			});

			proc.stderr.on("data", (data) => {
				currentResult.stderr += data.toString();
			});

			proc.on("close", (code) => {
				if (buffer.trim()) processLine(buffer);
				resolve(code ?? 0);
			});

			proc.on("error", () => {
				resolve(1);
			});

			if (signal) {
				const killProc = () => {
					wasAborted = true;
					proc.kill("SIGTERM");
					setTimeout(() => {
						if (!proc.killed) proc.kill("SIGKILL");
					}, 5000);
				};
				if (signal.aborted) killProc();
				else signal.addEventListener("abort", killProc, { once: true });
			}
		});

		currentResult.exitCode = exitCode;
		if (wasAborted) throw new Error("Subagent was aborted");
		return currentResult;
	} finally {
		if (tmpPromptPath)
			try {
				fs.unlinkSync(tmpPromptPath);
			} catch {
				/* ignore */
			}
		if (tmpPromptDir)
			try {
				fs.rmdirSync(tmpPromptDir);
			} catch {
				/* ignore */
			}
	}
}

// ─── Main executor ──────────────────────────────────────────────────────────

export interface SubagentParams {
	agent?: string;
	task?: string;
	tasks?: Array<{
		agent: string;
		task: string;
		cwd?: string;
		output?: string | boolean;
		outputMode?: "inline" | "file-only";
		reads?: string[] | boolean;
		progress?: boolean;
		model?: string;
		skill?: string[] | boolean | string;
	}>;
	chain?: Array<{
		agent: string;
		task: string;
		cwd?: string;
		output?: string | boolean;
		outputMode?: "inline" | "file-only";
		reads?: string[] | boolean;
		progress?: boolean;
		model?: string;
		skill?: string[] | boolean | string;
	}>;
	agentScope?: "user" | "project" | "both";
	cwd?: string;
	/** 'fresh' or 'fork' — branch from parent session */
	context?: "fresh" | "fork";
	/** Create isolated git worktrees for each parallel task */
	worktree?: boolean;
	/** Agent session file (from fork context resolver) */
	forkSessionFile?: string;
}

export interface SubagentExecuteContext {
	cwd: string;
	agents: AgentDefinition[];
	agentScope: AgentScope;
	projectAgentsDir: string | null;
	parentSessionFile?: string;
	signal?: AbortSignal;
	onUpdate?: OnUpdateCallback;
}

export async function executeSubagent(
	params: SubagentParams,
	ctx: SubagentExecuteContext,
): Promise<{
	content: TextContent[];
	details: SubagentDetails;
	isError?: boolean;
}> {
	const agents = ctx.agents;
	// agentScope is used for agent discovery; kept for future use

	const hasChain = (params.chain?.length ?? 0) > 0;
	const hasTasks = (params.tasks?.length ?? 0) > 0;
	const hasSingle = Boolean(params.agent && params.task);
	const modeCount = Number(hasChain) + Number(hasTasks) + Number(hasSingle);

	const makeDetails =
		(mode: SubagentMode) =>
		(results: SingleResult[]): SubagentDetails => ({
			mode,
			results,
		});

	if (modeCount !== 1) {
		const available = agents.map((a) => `"${a.name}"`).join(", ") || "none";
		return {
			content: [
				{
					type: "text",
					text: `Invalid parameters. Provide exactly one mode.\nAvailable agents: ${available}`,
				},
			],
			details: makeDetails("single")([]),
		};
	}

	// ─── Chain mode ───────────────────────────────────────────────────────
	if (params.chain && params.chain.length > 0) {
		const results: SingleResult[] = [];
		let previousOutput = "";

		// Build fork context resolver for chain steps
		const forkResolver = createForkContextResolver(
			ctx.parentSessionFile,
			params.context,
			params.chain.map((s) => s.agent),
			new Map(agents.map((a) => [a.name, "fresh" as ForkContext])),
		);

		for (let i = 0; i < params.chain.length; i++) {
			const step = params.chain[i];
			const agent = agents.find((a) => a.name === step.agent);

			if (!agent) {
				const available = agents.map((a) => `"${a.name}"`).join(", ");
				const errorMsg = `Unknown agent: "${step.agent}". Available agents: ${available || "none"}`;
				results.push({
					agent: step.agent,
					agentSource: "unknown",
					task: step.task,
					exitCode: 1,
					messages: [],
					stderr: errorMsg,
					usage: {
						input: 0,
						output: 0,
						cacheRead: 0,
						cacheWrite: 0,
						cost: 0,
						contextTokens: 0,
						turns: 0,
					},
					step: i + 1,
				});
				return {
					content: [
						{
							type: "text",
							text: `Chain stopped at step ${i + 1} (${step.agent}): ${errorMsg}`,
						},
					],
					details: makeDetails("chain")(results),
					isError: true,
				};
			}

			const taskWithContext = step.task.replace(
				/\{previous\}/g,
				previousOutput,
			);

			const chainUpdate: OnUpdateCallback | undefined = ctx.onUpdate
				? (partial) => {
						const currentResult = partial.details?.results[0];
						if (currentResult) {
							const allResults = [...results, currentResult];
							ctx.onUpdate!({
								content: partial.content,
								details: makeDetails("chain")(allResults),
							});
						}
					}
				: undefined;

			const sessionFile = forkResolver.sessionFileForIndex(i);

			const result = await runSingleAgent(
				ctx.cwd,
				agent,
				taskWithContext,
				step.cwd,
				i + 1,
				ctx.signal,
				chainUpdate,
				makeDetails("chain"),
				sessionFile,
			);
			results.push(result);

			const isError =
				result.exitCode !== 0 ||
				result.stopReason === "error" ||
				result.stopReason === "aborted";
			if (isError) {
				const errorMsg =
					result.errorMessage ||
					result.stderr ||
					getFinalOutput(result.messages) ||
					"(no output)";
				return {
					content: [
						{
							type: "text",
							text: `Chain stopped at step ${i + 1} (${step.agent}): ${errorMsg}`,
						},
					],
					details: makeDetails("chain")(results),
					isError: true,
				};
			}
			previousOutput = getFinalOutput(result.messages);
		}

		return {
			content: [
				{
					type: "text",
					text:
						getFinalOutput(results[results.length - 1].messages) ||
						"(no output)",
				},
			],
			details: makeDetails("chain")(results),
		};
	}

	// ─── Parallel mode ────────────────────────────────────────────────────
	if (params.tasks && params.tasks.length > 0) {
		if (params.tasks.length > MAX_PARALLEL_TASKS) {
			return {
				content: [
					{
						type: "text",
						text: `Too many parallel tasks (${params.tasks.length}). Max is ${MAX_PARALLEL_TASKS}.`,
					},
				],
				details: makeDetails("parallel")([]),
			};
		}

		// ─── Worktree isolation ───────────────────────────────────────
		let worktreeSetup: WorktreeSetup | null = null;
		let worktreeDiffs: WorktreeDiff[] = [];
		let diffsDir: string | null = null;

		if (params.worktree) {
			const conflict = findWorktreeTaskCwdConflict(params.tasks, ctx.cwd);
			if (conflict) {
				return {
					content: [
						{
							type: "text",
							text: formatWorktreeTaskCwdConflict(conflict, ctx.cwd),
						},
					],
					details: makeDetails("parallel")([]),
				};
			}

			try {
				worktreeSetup = createWorktrees(
					ctx.cwd,
					`subagent-${Date.now()}`,
					params.tasks.length,
					params.tasks.map((t) => t.agent),
				);

				diffsDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-diffs-"));
			} catch (error) {
				const msg = error instanceof Error ? error.message : String(error);
				return {
					content: [
						{
							type: "text",
							text: `Worktree setup failed: ${msg}`,
						},
					],
					details: makeDetails("parallel")([]),
				};
			}
		}

		const allResults: SingleResult[] = new Array(params.tasks.length);
		for (let i = 0; i < params.tasks.length; i++) {
			allResults[i] = {
				agent: params.tasks[i].agent,
				agentSource: "unknown",
				task: params.tasks[i].task,
				exitCode: -1,
				messages: [],
				stderr: "",
				usage: {
					input: 0,
					output: 0,
					cacheRead: 0,
					cacheWrite: 0,
					cost: 0,
					contextTokens: 0,
					turns: 0,
				},
			};
		}

		const emitParallelUpdate = () => {
			if (ctx.onUpdate) {
				const running = allResults.filter((r) => r.exitCode === -1).length;
				const done = allResults.filter((r) => r.exitCode !== -1).length;
				ctx.onUpdate({
					content: [
						{
							type: "text",
							text: `Parallel: ${done}/${allResults.length} done, ${running} running...`,
						},
					],
					details: makeDetails("parallel")([...allResults]),
				});
			}
		};

		// Build fork context resolver
		const forkResolver = createForkContextResolver(
			ctx.parentSessionFile,
			params.context,
			params.tasks.map((t) => t.agent),
			new Map(agents.map((a) => [a.name, "fresh" as ForkContext])),
		);

		const results = await mapWithConcurrencyLimit(
			params.tasks,
			MAX_CONCURRENCY,
			async (t, index) => {
				const agent = agents.find((a) => a.name === t.agent);
				if (!agent) {
					const available = agents.map((a) => `"${a.name}"`).join(", ");
					const result: SingleResult = {
						agent: t.agent,
						agentSource: "unknown",
						task: t.task,
						exitCode: 1,
						messages: [],
						stderr: `Unknown agent: "${t.agent}". Available agents: ${
							available || "none"
						}`,
						usage: {
							input: 0,
							output: 0,
							cacheRead: 0,
							cacheWrite: 0,
							cost: 0,
							contextTokens: 0,
							turns: 0,
						},
					};
					allResults[index] = result;
					emitParallelUpdate();
					return result;
				}

				// Determine the effective cwd (worktree or original)
				let effectiveCwd: string | undefined;
				if (worktreeSetup) {
					const wt = worktreeSetup.worktrees[index];
					if (wt) effectiveCwd = wt.agentCwd;
				}

				// Determine the session file (forked or none)
				const sessionFile = forkResolver.sessionFileForIndex(index);

				const result = await runSingleAgent(
					effectiveCwd ?? ctx.cwd,
					agent,
					t.task,
					undefined, // worktree provides its own cwd
					undefined,
					ctx.signal,
					(partial) => {
						if (partial.details?.results[0]) {
							allResults[index] = partial.details.results[0];
							emitParallelUpdate();
						}
					},
					makeDetails("parallel"),
					sessionFile,
				);
				allResults[index] = result;
				emitParallelUpdate();
				return result;
			},
		);

		// Capture worktree diffs
		if (worktreeSetup && diffsDir) {
			worktreeDiffs = diffWorktrees(
				worktreeSetup,
				params.tasks.map((t) => t.agent),
				diffsDir,
			);
		}

		const successCount = results.filter((r) => r.exitCode === 0).length;
		const summaries = results.map((r) => {
			const output = getFinalOutput(r.messages);
			const preview = output.slice(0, 100) + (output.length > 100 ? "..." : "");
			return `[${r.agent}] ${
				r.exitCode === 0 ? "completed" : "failed"
			}: ${preview || "(no output)"}`;
		});

		// Append worktree diff summary
		let extraInfo = "";
		if (params.worktree && worktreeDiffs.length > 0) {
			const summary = formatWorktreeDiffSummary(worktreeDiffs);
			if (summary) extraInfo = "\n\n" + summary;
		}

		// Clean up worktrees
		if (worktreeSetup) {
			cleanupWorktrees(worktreeSetup);
		}

		return {
			content: [
				{
					type: "text",
					text: `Parallel: ${successCount}/${results.length} succeeded\n\n${summaries.join("\n\n")}${extraInfo}`,
				},
			],
			details: makeDetails("parallel")(results),
		};
	}

	// ─── Single mode ──────────────────────────────────────────────────────
	if (params.agent && params.task) {
		const agent = agents.find((a) => a.name === params.agent);

		if (!agent) {
			const available = agents.map((a) => `"${a.name}"`).join(", ") || "none";
			return {
				content: [
					{
						type: "text",
						text: `Unknown agent: "${params.agent}". Available agents: ${available}`,
					},
				],
				details: makeDetails("single")([]),
			};
		}

		// Resolve forked session file for single mode
		const forkResolver = createForkContextResolver(
			ctx.parentSessionFile,
			params.context,
			[params.agent],
			new Map(agents.map((a) => [a.name, "fresh" as ForkContext])),
		);
		const sessionFile = forkResolver.sessionFileForIndex(0);

		const result = await runSingleAgent(
			ctx.cwd,
			agent,
			params.task,
			params.cwd,
			undefined,
			ctx.signal,
			ctx.onUpdate,
			makeDetails("single"),
			sessionFile,
		);

		const isError =
			result.exitCode !== 0 ||
			result.stopReason === "error" ||
			result.stopReason === "aborted";
		if (isError) {
			const errorMsg =
				result.errorMessage ||
				result.stderr ||
				getFinalOutput(result.messages) ||
				"(no output)";
			return {
				content: [
					{
						type: "text",
						text: `Agent ${result.stopReason || "failed"}: ${errorMsg}`,
					},
				],
				details: makeDetails("single")([result]),
				isError: true,
			};
		}
		return {
			content: [
				{
					type: "text",
					text: getFinalOutput(result.messages) || "(no output)",
				},
			],
			details: makeDetails("single")([result]),
		};
	}

	// ─── Fallback ─────────────────────────────────────────────────────────
	const available = agents.map((a) => `"${a.name}"`).join(", ") || "none";
	return {
		content: [
			{
				type: "text",
				text: `Invalid parameters. Available agents: ${available}`,
			},
		],
		details: makeDetails("single")([]),
	};
}
