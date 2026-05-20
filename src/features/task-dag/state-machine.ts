/**
 * BoulderState — State machine for complex task execution
 *
 * Inspired by oh-my-openagent's boulder-state, this provides a
 * state machine for managing multi-stage workflows with:
 * - Explicit state transitions
 * - Guard conditions
 * - Enter/leave hooks
 * - History tracking
 * - Error recovery
 */

export type TaskState =
	| "idle"
	| "planning"
	| "queued"
	| "running"
	| "paused"
	| "completed"
	| "failed"
	| "recovered"
	| "cancelled";

export interface StateTransition {
	from: TaskState;
	to: TaskState;
	/** Whether this transition is valid */
	allowed?: boolean;
}

export interface StateConfig {
	/** Human-readable state name */
	label: string;
	/** Icon to display */
	icon: string;
	/** Description */
	description: string;
}

export interface StateHistoryEntry {
	state: TaskState;
	timestamp: number;
	transitionFrom: TaskState | null;
	transitionTo: TaskState;
	reason: string;
}

export interface BoulderStateConfig {
	initialState: TaskState;
	/** State configuration */
	states?: Record<TaskState, StateConfig>;
	/** Whether to track history */
	trackHistory?: boolean;
	/** Maximum history entries */
	maxHistory?: number;
}

const DEFAULT_STATE_CONFIG: Record<TaskState, StateConfig> = {
	idle: {
		label: "Idle",
		icon: "⏸️",
		description: "Waiting for input",
	},
	planning: {
		label: "Planning",
		icon: "📋",
		description: "Planning task execution",
	},
	queued: {
		label: "Queued",
		icon: "⏳",
		description: "Waiting in queue",
	},
	running: {
		label: "Running",
		icon: "🔄",
		description: "Actively executing",
	},
	paused: {
		label: "Paused",
		icon: "⏸️",
		description: "Temporarily paused",
	},
	completed: {
		label: "Completed",
		icon: "✅",
		description: "Successfully completed",
	},
	failed: {
		label: "Failed",
		icon: "❌",
		description: "Execution failed",
	},
	recovered: {
		label: "Recovered",
		icon: "🔄",
		description: "Recovered from error",
	},
	cancelled: {
		label: "Cancelled",
		icon: "🚫",
		description: "Manually cancelled",
	},
};

/** Valid state transitions */
const VALID_TRANSITIONS: Record<TaskState, TaskState[]> = {
	idle: ["planning", "queued"],
	planning: ["queued", "running", "cancelled", "idle"],
	queued: ["running", "paused", "cancelled", "idle"],
	running: ["paused", "completed", "failed", "cancelled", "recovered"],
	paused: ["running", "cancelled", "queued"],
	completed: [],
	failed: ["recovered", "cancelled"],
	recovered: ["running", "paused", "completed"],
	cancelled: [],
};

export class BoulderState {
	private currentState: TaskState;
	private history: StateHistoryEntry[] = [];
	private config: BoulderStateConfig;

	constructor(config?: BoulderStateConfig) {
		this.config = {
			initialState: "idle",
			states: { ...DEFAULT_STATE_CONFIG },
			trackHistory: true,
			maxHistory: 50,
			...config,
		};
		this.currentState = config?.initialState ?? "idle";
	}

	/** Get current state */
	getState(): TaskState {
		return this.currentState;
	}

	/** Get current state config */
	getStateConfig(): StateConfig {
		return (
			this.config.states?.[this.currentState] ??
			DEFAULT_STATE_CONFIG[this.currentState]
		);
	}

	/** Check if a transition is allowed */
	canTransition(toState: TaskState): boolean {
		const validTransitions = VALID_TRANSITIONS[this.currentState];
		if (!validTransitions) return false;
		return validTransitions.includes(toState);
	}

	/** Get all allowed next states */
	getNextStates(): TaskState[] {
		return VALID_TRANSITIONS[this.currentState] ?? [];
	}

	/** Transition to a new state */
	transition(
		toState: TaskState,
		reason: string = "State transition",
	): { success: boolean; error?: string } {
		if (!this.canTransition(toState)) {
			const allowed = VALID_TRANSITIONS[this.currentState];
			return {
				success: false,
				error: `Cannot transition from ${this.currentState} to ${toState}. Allowed: ${allowed.join(", ")}`,
			};
		}

		const entry: StateHistoryEntry = {
			state: toState,
			timestamp: Date.now(),
			transitionFrom: this.currentState,
			transitionTo: toState,
			reason,
		};

		this.history.push(entry);

		// Trim history if needed
		if (this.config.trackHistory && this.config.maxHistory) {
			if (this.history.length > this.config.maxHistory) {
				this.history = this.history.slice(-this.config.maxHistory);
			}
		}

		this.currentState = toState;
		return { success: true };
	}

	/** Get state history */
	getHistory(limit?: number): StateHistoryEntry[] {
		if (!this.config.trackHistory) return [];
		if (limit) return this.history.slice(-limit);
		return this.history;
	}

	/** Check if we're in a terminal state */
	isTerminal(): boolean {
		return (
			this.currentState === "completed" || this.currentState === "cancelled"
		);
	}

	/** Check if we're in a running state */
	isRunning(): boolean {
		return this.currentState === "running";
	}

	/** Check if we can recover from current state */
	canRecover(): boolean {
		return this.currentState === "failed";
	}

	/** Reset to initial state */
	reset(): void {
		this.currentState = this.config.initialState ?? "idle";
	}

	/** Get formatted state info */
	getInfo(): {
		current: TaskState;
		label: string;
		icon: string;
		description: string;
		allowedNext: TaskState[];
		isTerminal: boolean;
		isRunning: boolean;
		historyLength: number;
	} {
		const config = this.getStateConfig();
		return {
			current: this.currentState,
			label: config.label,
			icon: config.icon,
			description: config.description,
			allowedNext: this.getNextStates(),
			isTerminal: this.isTerminal(),
			isRunning: this.isRunning(),
			historyLength: this.history.length,
		};
	}
}

export class StateMachineManager {
	private machines: Map<string, BoulderState> = new Map();

	/** Create a new state machine */
	createMachine(id: string, initialState?: TaskState): BoulderState {
		const machine = new BoulderState({ initialState: initialState ?? "idle" });
		this.machines.set(id, machine);
		return machine;
	}

	/** Get a state machine */
	getMachine(id: string): BoulderState | undefined {
		return this.machines.get(id);
	}

	/** List all machines */
	listMachines(): Array<{ id: string; state: TaskState }> {
		const result: Array<{ id: string; state: TaskState }> = [];
		for (const [id, machine] of this.machines) {
			result.push({ id, state: machine.getState() });
		}
		return result;
	}

	/** Remove a state machine */
	removeMachine(id: string): boolean {
		return this.machines.delete(id);
	}

	/** Get stats */
	getStats(): {
		totalMachines: number;
		activeMachines: number;
		terminalMachines: number;
	} {
		let active = 0;
		let terminal = 0;

		for (const [, machine] of this.machines) {
			if (machine.isTerminal()) terminal++;
			else active++;
		}

		return {
			totalMachines: this.machines.size,
			activeMachines: active,
			terminalMachines: terminal,
		};
	}
}

/** Create a default state machine manager */
export function createDefaultStateMachineManager(): StateMachineManager {
	return new StateMachineManager();
}
