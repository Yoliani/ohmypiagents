/**
 * Hooks re-exports
 */

export type {
	HookEvent,
	HookContext,
	HookResult,
	HookHandler,
	HookDefinition,
	HooksRegistry,
} from "./types.js";

export {
	HooksManager,
	BUILT_IN_HOOKS,
	setHooksLog,
} from "./manager.js";

// ─── Built-in Hook Factories ───

export { createEditErrorRecoveryHook } from "./built-in/edit-error-recovery.js";
export { createToolOutputTruncatorHook } from "./built-in/tool-output-truncator.js";
export { createJsonErrorRecoveryHook } from "./built-in/json-error-recovery.js";
export { createThinkingBlockValidatorHook } from "./built-in/thinking-block-validator.js";
export { createContextInjectorHook } from "./built-in/context-injector.js";
export { createDirectoryInjectorHook } from "./built-in/directory-injector.js";
export { createPreemptiveCompactionHook } from "./built-in/preemptive-compaction.js";
