/**
 * Task DAG — Directed Acyclic Graph for task dependencies
 *
 * Enables tasks with explicit dependencies: Task B waits for Task A to complete.
 * This enables complex workflows like:
 *   - Fetch data → Process data → Report results
 *   - Run tests → If pass → Deploy
 *   - Build docs → Build site → Deploy site
 */

import type {
	BackgroundTask,
	BackgroundTaskStatus,
} from "../background-task/types.js";

export interface TaskDependency {
	/** Task ID that must complete before this task can run */
	dependsOn: string;
	/** What happens if the dependency fails: "fail" (default) or "skip" */
	onFailure?: "fail" | "skip";
}

export interface TaskDAG {
	/** Unique identifier for this DAG */
	id: string;
	/** Display name */
	name: string;
	/** Tasks in the DAG */
	tasks: Map<string, DAGTask>;
	/** Completed task IDs (for tracking progress) */
	completed: Set<string>;
	/** Failed task IDs */
	failed: Set<string>;
	/** Created timestamp */
	createdAt: number;
	/** Completed timestamp (set when all tasks done) */
	completedAt?: number;
}

export interface DAGTask extends BackgroundTask {
	/** Optional dependencies on other tasks in this DAG */
	dependencies?: string[];
	/** Whether this task is waiting on dependencies */
	waitingOnDependencies?: boolean;
	/** The DAG this task belongs to */
	dagId: string;
}

// Helper to safely access id and status on DAGTask
function getTaskId(task: DAGTask): string {
	return (task as any).id;
}

function setTaskStatus(task: DAGTask, status: BackgroundTaskStatus): void {
	(task as any).status = status;
}

// Export helpers for use in class methods
export { getTaskId, setTaskStatus };

export class TaskDAGManager {
	private dags: Map<string, TaskDAG> = new Map();
	private taskToDAG: Map<string, string> = new Map();

	/** Create a new task DAG */
	createDAG(id: string, name: string): TaskDAG {
		const dag: TaskDAG = {
			id,
			name,
			tasks: new Map(),
			completed: new Set(),
			failed: new Set(),
			createdAt: Date.now(),
		};
		this.dags.set(id, dag);
		return dag;
	}

	/** Add a task to a DAG */
	addTask(
		dagId: string,
		task: DAGTask,
	): { dag: TaskDAG; canRun: boolean; waitingOn: string[] } {
		const dag = this.dags.get(dagId);
		if (!dag) {
			throw new Error(`DAG '${dagId}' not found`);
		}

		dag.tasks.set(task.id, task);
		this.taskToDAG.set(task.id, dagId);

		// Check if dependencies are met
		const deps = task.dependencies || [];
		const waitingOn: string[] = [];
		for (const depId of deps) {
			if (!dag.completed.has(depId)) {
				waitingOn.push(depId);
			}
		}

		task.waitingOnDependencies = waitingOn.length > 0;

		return { dag, canRun: waitingOn.length === 0, waitingOn };
	}

	/** Mark a task as completed and check for newly unblocked tasks */
	completeTask(
		dagId: string,
		taskId: string,
	): {
		dag: TaskDAG;
		unblocked: DAGTask[];
		allDone: boolean;
	} {
		const dag = this.dags.get(dagId);
		if (!dag) {
			throw new Error(`DAG '${dagId}' not found`);
		}

		dag.completed.add(taskId);
		const task = dag.tasks.get(taskId);
		if (task) {
			task.status = "completed" as BackgroundTaskStatus;
		}

		// Find newly unblocked tasks
		const unblocked: DAGTask[] = [];
		for (const [, t] of dag.tasks) {
			if (t.waitingOnDependencies) {
				const deps = t.dependencies || [];
				const stillWaiting: string[] = [];
				for (const depId of deps) {
					if (!dag.completed.has(depId) && !dag.failed.has(depId)) {
						stillWaiting.push(depId);
					}
				}
				if (stillWaiting.length === 0) {
					t.waitingOnDependencies = false;
					unblocked.push(t);
				}
			}
		}

		// Check if all tasks are done
		const allDone = dag.completed.size + dag.failed.size === dag.tasks.size;
		if (allDone) {
			dag.completedAt = Date.now();
		}

		return { dag, unblocked, allDone };
	}

	/** Mark a task as failed and propagate to dependents */
	failTask(
		dagId: string,
		taskId: string,
	): {
		dag: TaskDAG;
		propagatedFailures: string[];
		allDone: boolean;
	} {
		const dag = this.dags.get(dagId);
		if (!dag) {
			throw new Error(`DAG '${dagId}' not found`);
		}

		dag.failed.add(taskId);
		const task = dag.tasks.get(taskId);
		if (task) {
			task.status = "error" as BackgroundTaskStatus;
		}

		// Propagate failures to dependent tasks
		const propagatedFailures: string[] = [];
		for (const [depTaskId, depTask] of dag.tasks) {
			if (depTask.dependencies?.includes(taskId)) {
				// Find the dependency spec
				const depSpec = dag.tasks.get(depTaskId);
				if (depSpec) {
					depTask.status = "error" as BackgroundTaskStatus;
					propagatedFailures.push(depTaskId);
					dag.failed.add(depTaskId);
				}
			}
		}

		// Check if all tasks are done
		const allDone = dag.completed.size + dag.failed.size === dag.tasks.size;
		if (allDone) {
			dag.completedAt = Date.now();
		}

		return { dag, propagatedFailures, allDone };
	}

	/** Get all tasks that can currently run (dependencies met) */
	getRunnableTasks(dagId: string): DAGTask[] {
		const dag = this.dags.get(dagId);
		if (!dag) return [];

		const runnable: DAGTask[] = [];
		for (const [, task] of dag.tasks) {
			if (!task.waitingOnDependencies && task.status === "pending") {
				runnable.push(task);
			}
		}
		return runnable;
	}

	/** Get DAG status summary */
	getStatus(dagId: string) {
		const dag = this.dags.get(dagId);
		if (!dag) return null;

		const total = dag.tasks.size;
		const completed = dag.completed.size;
		const failed = dag.failed.size;
		const pending = total - completed - failed;
		const progress = total > 0 ? (completed / total) * 100 : 0;

		return {
			id: dag.id,
			name: dag.name,
			total,
			completed,
			failed,
			pending,
			progress: Math.round(progress),
			allDone: dag.completedAt !== undefined,
			completedAt: dag.completedAt,
		};
	}

	/** List all DAGs */
	listDAGs() {
		const result: Array<{ id: string; name: string; createdAt: number }> = [];
		for (const [, dag] of this.dags) {
			result.push({
				id: dag.id,
				name: dag.name,
				createdAt: dag.createdAt,
			});
		}
		return result;
	}

	/** Get a specific DAG */
	getDAG(dagId: string): TaskDAG | undefined {
		return this.dags.get(dagId);
	}

	/** Remove a DAG and all its tasks */
	removeDAG(dagId: string): boolean {
		const dag = this.dags.get(dagId);
		if (!dag) return false;

		// Clean up task-to-DAG mappings
		for (const taskId of dag.tasks.keys()) {
			this.taskToDAG.delete(taskId);
		}

		this.dags.delete(dagId);
		return true;
	}

	/** Get DAGs that a task belongs to */
	getDAGForTask(taskId: string): string | undefined {
		return this.taskToDAG.get(taskId);
	}

	/** Get stats */
	getStats() {
		let totalTasks = 0;
		let totalCompleted = 0;
		let totalFailed = 0;

		for (const [, dag] of this.dags) {
			totalTasks += dag.tasks.size;
			totalCompleted += dag.completed.size;
			totalFailed += dag.failed.size;
		}

		return {
			totalDAGs: this.dags.size,
			totalTasks,
			totalCompleted,
			totalFailed,
			completionRate:
				totalTasks > 0 ? Math.round((totalCompleted / totalTasks) * 100) : 0,
		};
	}
}
