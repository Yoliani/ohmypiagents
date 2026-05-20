/**
 * Skills module for ohmypiagents
 *
 * Exports skills manager, types, and built-in skill definitions.
 */

export {
	SkillsManager,
	BUILT_IN_SKILLS,
	createDefaultSkillsManager,
	setSkillsLog,
} from "./manager.js";
export type {
	SkillDefinition,
	SkillInstance,
	SkillsRegistry,
	SkillCategory,
	SkillMCPConfig,
} from "./types.js";
