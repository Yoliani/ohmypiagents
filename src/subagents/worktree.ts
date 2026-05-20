/**
 * Git worktree isolation — creates isolated worktrees for parallel subagent tasks.
 *
 * Each parallel task gets its own git worktree in a temp directory,
 * with a unique branch. Changes are captured as diffs before cleanup.
 *
 * Adapted from pi-subagents worktree isolation:
 * https://github.com/earendil-works/pi-coding-agent/blob/main/examples/extensions/subagent/
 */

import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

// ─── Types ──────────────────────────────────────────────────────────────────

export interface WorktreeSetup {
	cwd: string;
	worktrees: WorktreeInfo[];
	baseCommit: string;
}

export interface WorktreeInfo {
	path: string;
	agentCwd: string;
	branch: string;
	index: number;
	nodeModulesLinked: boolean;
	syntheticPaths: string[];
}

export interface WorktreeDiff {
	index: number;
	agent: string;
	branch: string;
	diffStat: string;
	filesChanged: number;
	insertions: number;
	deletions: number;
	patchPath: string;
}

export interface WorktreeTaskCwdConflict {
	index: number;
	agent: string;
	cwd: string;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function runGit(
	cwd: string,
	args: string[],
): {
	stdout: string;
	stderr: string;
	status: number | null;
} {
	const result = spawnSync("git", ["-C", cwd, ...args], {
		encoding: "utf-8",
	});
	return {
		stdout: result.stdout ?? "",
		stderr: result.stderr ?? "",
		status: result.status,
	};
}

function runGitChecked(cwd: string, args: string[]): string {
	const result = runGit(cwd, args);
	if (result.status !== 0) {
		const command = `git -C ${cwd} ${args.join(" ")}`;
		const message =
			result.stderr.trim() || result.stdout.trim() || `${command} failed`;
		throw new Error(message);
	}
	return result.stdout;
}

function safePatchAgentName(agent: string): string {
	return agent.replace(/[^\w.-]/g, "_");
}

function buildWorktreeBranch(runId: string, index: number): string {
	return `pi-parallel-${runId}-${index}`;
}

function buildWorktreePath(runId: string, index: number): string {
	return path.join(os.tmpdir(), `pi-worktree-${runId}-${index}`);
}

// ─── Repo state ─────────────────────────────────────────────────────────────

interface RepoState {
	toplevel: string;
	cwdRelative: string;
	baseCommit: string;
}

function resolveRepoState(cwd: string): RepoState {
	const cwdRelative = resolveRepoCwdRelative(cwd);
	const toplevel = runGitChecked(cwd, ["rev-parse", "--show-toplevel"]).trim();

	const status = runGitChecked(toplevel, ["status", "--porcelain"]);
	if (status.trim().length > 0) {
		throw new Error(
			"worktree isolation requires a clean git working tree. Commit or stash changes first.",
		);
	}

	const baseCommit = runGitChecked(toplevel, ["rev-parse", "HEAD"]).trim();
	return { toplevel, cwdRelative, baseCommit };
}

function resolveRepoCwdRelative(cwd: string): string {
	const repoCheck = runGit(cwd, ["rev-parse", "--is-inside-work-tree"]);
	if (repoCheck.status !== 0 || repoCheck.stdout.trim() !== "true") {
		throw new Error("worktree isolation requires a git repository");
	}
	const rawPrefix = runGitChecked(cwd, ["rev-parse", "--show-prefix"]).trim();
	const normalizedPrefix = rawPrefix
		? path.normalize(rawPrefix.replace(/[\\/]+$/, ""))
		: "";
	return normalizedPrefix === "." ? "" : normalizedPrefix;
}

// ─── CWD conflict detection ─────────────────────────────────────────────────

function normalizeComparableCwd(cwd: string): string {
	const resolved = path.resolve(cwd);
	try {
		return fs.realpathSync(resolved);
	} catch {
		return resolved;
	}
}

export function findWorktreeTaskCwdConflict(
	tasks: ReadonlyArray<{ agent: string; cwd?: string }>,
	sharedCwd: string,
): WorktreeTaskCwdConflict | undefined {
	const normalizedSharedCwd = normalizeComparableCwd(sharedCwd);
	for (let index = 0; index < tasks.length; index++) {
		const task = tasks[index]!;
		if (!task.cwd) continue;
		const taskCwd = path.isAbsolute(task.cwd)
			? task.cwd
			: path.resolve(sharedCwd, task.cwd);
		if (normalizeComparableCwd(taskCwd) === normalizedSharedCwd) continue;
		return { index, agent: task.agent, cwd: task.cwd };
	}
	return undefined;
}

export function formatWorktreeTaskCwdConflict(
	conflict: WorktreeTaskCwdConflict,
	sharedCwd: string,
): string {
	return `worktree isolation uses the shared cwd (${sharedCwd}); task ${conflict.index + 1} (${conflict.agent}) sets cwd to ${conflict.cwd}. Remove task-level cwd overrides or disable worktree.`;
}

// ─── Node modules linking ───────────────────────────────────────────────────

function linkNodeModulesIfPresent(
	toplevel: string,
	worktreePath: string,
): boolean {
	const nodeModulesPath = path.join(toplevel, "node_modules");
	const nodeModulesLinkPath = path.join(worktreePath, "node_modules");
	if (!fs.existsSync(nodeModulesPath) || fs.existsSync(nodeModulesLinkPath))
		return false;

	try {
		fs.symlinkSync(nodeModulesPath, nodeModulesLinkPath);
		return true;
	} catch {
		return false;
	}
}

// ─── Single worktree creation ───────────────────────────────────────────────

function createSingleWorktree(
	toplevel: string,
	cwdRelative: string,
	runId: string,
	index: number,
	_baseCommit: string,
	_agent: string | undefined,
): WorktreeInfo {
	const branch = buildWorktreeBranch(runId, index);
	const worktreePath = buildWorktreePath(runId, index);
	const add = runGit(toplevel, [
		"worktree",
		"add",
		worktreePath,
		"-b",
		branch,
		"HEAD",
	]);
	if (add.status !== 0) {
		const message =
			add.stderr.trim() ||
			add.stdout.trim() ||
			`failed to create worktree ${worktreePath}`;
		throw new Error(message);
	}

	const agentCwd = cwdRelative
		? path.join(worktreePath, cwdRelative)
		: worktreePath;
	const nodeModulesLinked = linkNodeModulesIfPresent(toplevel, worktreePath);

	return {
		path: worktreePath,
		agentCwd,
		branch,
		index,
		nodeModulesLinked,
		syntheticPaths: nodeModulesLinked ? ["node_modules"] : [],
	};
}

function cleanupSingleWorktree(repoCwd: string, worktree: WorktreeInfo): void {
	try {
		runGitChecked(repoCwd, ["worktree", "remove", "--force", worktree.path]);
	} catch {
		// Best-effort cleanup
	}
	try {
		runGitChecked(repoCwd, ["branch", "-D", worktree.branch]);
	} catch {
		// Best-effort cleanup
	}
}

// ─── Diff capture ───────────────────────────────────────────────────────────

function removeSyntheticPath(
	worktree: WorktreeInfo,
	syntheticPath: string,
): void {
	const resolved = path.resolve(worktree.path, syntheticPath);
	const relative = path.relative(worktree.path, resolved);
	if (!relative || relative === "." || relative.startsWith("..")) return;

	let stat: fs.Stats;
	try {
		stat = fs.lstatSync(resolved);
	} catch (error) {
		const code =
			error && typeof error === "object" && "code" in error
				? (error as { code?: unknown }).code
				: undefined;
		if (code === "ENOENT") return;
		throw error;
	}

	if (stat.isSymbolicLink()) {
		fs.unlinkSync(resolved);
		return;
	}
	if (stat.isDirectory()) {
		fs.rmSync(resolved, { recursive: true, force: true });
		return;
	}
	fs.rmSync(resolved, { force: true });
}

function removeSyntheticPathsBeforeDiff(worktree: WorktreeInfo): void {
	if (worktree.syntheticPaths.length === 0) return;
	const seen = new Set<string>();
	for (const syntheticPath of worktree.syntheticPaths) {
		if (seen.has(syntheticPath)) continue;
		seen.add(syntheticPath);
		removeSyntheticPath(worktree, syntheticPath);
	}
}

function parseNumstat(numstat: string): {
	filesChanged: number;
	insertions: number;
	deletions: number;
} {
	const lines = numstat
		.split("\n")
		.map((line) => line.trim())
		.filter(Boolean);
	let filesChanged = 0;
	let insertions = 0;
	let deletions = 0;

	for (const line of lines) {
		const [rawInsertions, rawDeletions] = line.split("\t");
		if (rawInsertions === undefined || rawDeletions === undefined) continue;
		filesChanged++;
		if (/^\d+$/.test(rawInsertions)) insertions += parseInt(rawInsertions, 10);
		if (/^\d+$/.test(rawDeletions)) deletions += parseInt(rawDeletions, 10);
	}

	return { filesChanged, insertions, deletions };
}

function captureWorktreeDiff(
	setup: WorktreeSetup,
	worktree: WorktreeInfo,
	agent: string,
	patchPath: string,
): WorktreeDiff {
	removeSyntheticPathsBeforeDiff(worktree);
	runGitChecked(worktree.path, ["add", "-A"]);
	const diffStat = runGitChecked(worktree.path, [
		"diff",
		"--cached",
		"--stat",
		setup.baseCommit,
	]).trim();
	const patch = runGitChecked(worktree.path, [
		"diff",
		"--cached",
		setup.baseCommit,
	]);
	const numstat = runGitChecked(worktree.path, [
		"diff",
		"--cached",
		"--numstat",
		setup.baseCommit,
	]);
	fs.writeFileSync(patchPath, patch, "utf-8");

	if (!patch.trim()) {
		return {
			index: worktree.index,
			agent,
			branch: worktree.branch,
			diffStat: "",
			filesChanged: 0,
			insertions: 0,
			deletions: 0,
			patchPath,
		};
	}

	const parsed = parseNumstat(numstat);
	return {
		index: worktree.index,
		agent,
		branch: worktree.branch,
		diffStat,
		filesChanged: parsed.filesChanged,
		insertions: parsed.insertions,
		deletions: parsed.deletions,
		patchPath,
	};
}

function hasWorktreeChanges(diff: WorktreeDiff): boolean {
	return (
		diff.filesChanged > 0 ||
		diff.insertions > 0 ||
		diff.deletions > 0 ||
		diff.diffStat.trim().length > 0
	);
}

// ─── Public API ─────────────────────────────────────────────────────────────

/**
 * Create isolated git worktrees for parallel tasks.
 * Each worktree is a separate git branch with its own filesystem.
 *
 * Requires:
 * - A git repository at the shared cwd
 * - A clean working tree (no uncommitted changes)
 *
 * @param cwd - The shared working directory (must be in a git repo)
 * @param runId - Unique identifier for this run (used for branch names)
 * @param count - Number of worktrees to create
 * @param agents - Agent names for labeling diffs (optional)
 * @returns WorktreeSetup with worktree paths and branches
 */
export function createWorktrees(
	cwd: string,
	runId: string,
	count: number,
	agents?: string[],
): WorktreeSetup {
	const repo = resolveRepoState(cwd);
	const worktrees: WorktreeInfo[] = [];

	try {
		for (let index = 0; index < count; index++) {
			worktrees.push(
				createSingleWorktree(
					repo.toplevel,
					repo.cwdRelative,
					runId,
					index,
					repo.baseCommit,
					agents?.[index],
				),
			);
		}
	} catch (error) {
		cleanupWorktrees({
			cwd: repo.toplevel,
			worktrees,
			baseCommit: repo.baseCommit,
		});
		throw error;
	}

	return {
		cwd: repo.toplevel,
		worktrees,
		baseCommit: repo.baseCommit,
	};
}

/**
 * Capture diffs from worktrees and write patch files.
 * Call this after parallel tasks complete to get per-task change summaries.
 */
export function diffWorktrees(
	setup: WorktreeSetup,
	agents: string[],
	diffsDir: string,
): WorktreeDiff[] {
	try {
		fs.mkdirSync(diffsDir, { recursive: true });
	} catch {
		return [];
	}

	const diffs: WorktreeDiff[] = [];
	for (let index = 0; index < setup.worktrees.length; index++) {
		const worktree = setup.worktrees[index]!;
		const agent = agents[index] ?? `task-${index + 1}`;
		const patchPath = path.join(
			diffsDir,
			`task-${index}-${safePatchAgentName(agent)}.patch`,
		);
		try {
			diffs.push(captureWorktreeDiff(setup, worktree, agent, patchPath));
		} catch {
			// Preserve execution flow; failed diff capture maps to empty patch
			try {
				fs.writeFileSync(patchPath, "", "utf-8");
			} catch {
				/* ignore */
			}
			diffs.push({
				index,
				agent,
				branch: worktree.branch,
				diffStat: "",
				filesChanged: 0,
				insertions: 0,
				deletions: 0,
				patchPath,
			});
		}
	}

	return diffs;
}

/**
 * Clean up all worktrees and branches created by createWorktrees.
 * Call this after diffWorktrees to remove the worktrees.
 */
export function cleanupWorktrees(setup: WorktreeSetup): void {
	for (let index = setup.worktrees.length - 1; index >= 0; index--) {
		cleanupSingleWorktree(setup.cwd, setup.worktrees[index]!);
	}
	try {
		runGitChecked(setup.cwd, ["worktree", "prune"]);
	} catch {
		// Best-effort cleanup
	}
}

/**
 * Format a human-readable summary of worktree changes.
 */
export function formatWorktreeDiffSummary(diffs: WorktreeDiff[]): string {
	const changed = diffs.filter(hasWorktreeChanges);
	if (changed.length === 0) return "";

	const lines: string[] = ["=== Worktree Changes ===", ""];
	for (const diff of changed) {
		lines.push(
			`--- Task ${diff.index + 1} (${diff.agent}): ${diff.filesChanged} files changed, +${diff.insertions} -${diff.deletions} ---`,
		);
		if (diff.diffStat.trim().length > 0) {
			lines.push(diff.diffStat);
		}
		lines.push("");
	}

	const patchesDir = path.dirname(changed[0]!.patchPath);
	lines.push(`Full patches: ${patchesDir}`);
	return lines.join("\n").trimEnd();
}
