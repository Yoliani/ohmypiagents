/**
 * Session Notification Scheduler
 *
 * Manages idle notification scheduling with activity tracking and version control.
 * Inspired by oh-my-openagent's session-notification-scheduler:
 * https://github.com/code-yeongyu/oh-my-openagent/tree/master/src/hooks/session-notification-scheduler
 *
 * Features:
 * - Idle confirmation delay (1.5s default) to avoid false positives
 * - Activity grace period (100ms) to ignore late-arriving activity events
 * - Version tracking to prevent duplicate notifications
 * - Session cleanup to prevent memory leaks
 */

import type { NotificationPriority } from "./types.js";

/** Default idle confirmation delay in milliseconds */
const DEFAULT_IDLE_DELAY = 1500;

/** Default activity grace period in milliseconds */
const DEFAULT_ACTIVITY_GRACE_MS = 100;

/** Default max tracked sessions before cleanup */
const DEFAULT_MAX_SESSIONS = 100;

/** Scheduler configuration */
export interface NotificationSchedulerConfig {
	idleDelay?: number;
	activityGracePeriodMs?: number;
	maxTrackedSessions?: number;
	skipIfIncompleteTodos?: boolean;
}

/** Notification version for deduplication */
interface NotificationVersion {
	version: number;
	scheduledAt: number;
}

/**
 * Create an idle notification scheduler.
 */
export function createNotificationScheduler(
	config: NotificationSchedulerConfig = {},
) {
	const idleDelay = config.idleDelay ?? DEFAULT_IDLE_DELAY;
	const activityGracePeriodMs =
		config.activityGracePeriodMs ?? DEFAULT_ACTIVITY_GRACE_MS;
	const maxSessions = config.maxTrackedSessions ?? DEFAULT_MAX_SESSIONS;

	// State tracking
	const notifiedSessions = new Set<string>();
	const pendingTimers = new Map<string, ReturnType<typeof setTimeout>>();
	const sessionActivitySinceIdle = new Set<string>();
	const notificationVersions = new Map<string, NotificationVersion>();
	const executingNotifications = new Set<string>();
	const scheduledAt = new Map<string, number>();

	/** Clean up old sessions when exceeding max */
	function cleanupOldSessions(): void {
		const cleanupSet = (set: Set<string>) => {
			if (set.size > maxSessions) {
				const toRemove = Array.from(set).slice(0, set.size - maxSessions);
				toRemove.forEach((id) => set.delete(id));
			}
		};

		cleanupSet(notifiedSessions);
		cleanupSet(sessionActivitySinceIdle);
		cleanupSet(executingNotifications);
	}

	/** Cancel any pending notification for a session */
	function cancelPendingNotification(sessionID: string): void {
		const timer = pendingTimers.get(sessionID);
		if (timer) {
			clearTimeout(timer);
			pendingTimers.delete(sessionID);
		}
		scheduledAt.delete(sessionID);
		sessionActivitySinceIdle.add(sessionID);
		const current = notificationVersions.get(sessionID);
		notificationVersions.set(sessionID, {
			version: (current?.version ?? 0) + 1,
			scheduledAt: Date.now(),
		});
	}

	/** Mark a session as active (resets idle state) */
	function markSessionActivity(sessionID: string): void {
		const scheduledTime = scheduledAt.get(sessionID);
		if (
			activityGracePeriodMs > 0 &&
			scheduledTime !== undefined &&
			Date.now() - scheduledTime <= activityGracePeriodMs
		) {
			return; // Within grace period, ignore
		}

		cancelPendingNotification(sessionID);
		if (!executingNotifications.has(sessionID)) {
			notifiedSessions.delete(sessionID);
		}
	}

	/** Execute a pending notification */
	async function executeNotification(
		sessionID: string,
		onNotify: (
			title: string,
			message: string,
			priority: NotificationPriority,
		) => Promise<void>,
	): Promise<void> {
		if (executingNotifications.has(sessionID)) {
			pendingTimers.delete(sessionID);
			scheduledAt.delete(sessionID);
			return;
		}

		const version = notificationVersions.get(sessionID);
		if (
			!version ||
			version.version !== (notificationVersions.get(sessionID)?.version ?? 0)
		) {
			pendingTimers.delete(sessionID);
			scheduledAt.delete(sessionID);
			return;
		}

		if (sessionActivitySinceIdle.has(sessionID)) {
			sessionActivitySinceIdle.delete(sessionID);
			pendingTimers.delete(sessionID);
			scheduledAt.delete(sessionID);
			return;
		}

		if (notifiedSessions.has(sessionID)) {
			pendingTimers.delete(sessionID);
			scheduledAt.delete(sessionID);
			return;
		}

		executingNotifications.add(sessionID);
		try {
			notifiedSessions.add(sessionID);
			await onNotify("Agent Ready", "Agent is ready for input", "normal");
		} finally {
			executingNotifications.delete(sessionID);
			pendingTimers.delete(sessionID);
			scheduledAt.delete(sessionID);
			if (sessionActivitySinceIdle.has(sessionID)) {
				notifiedSessions.delete(sessionID);
				sessionActivitySinceIdle.delete(sessionID);
			}
		}
	}

	/** Schedule an idle notification */
	function scheduleIdleNotification(
		sessionID: string,
		onNotify: (
			title: string,
			message: string,
			priority: NotificationPriority,
		) => Promise<void>,
	): void {
		if (notifiedSessions.has(sessionID)) return;
		if (pendingTimers.has(sessionID)) return;
		if (executingNotifications.has(sessionID)) return;

		sessionActivitySinceIdle.delete(sessionID);
		scheduledAt.set(sessionID, Date.now());

		const currentVersion =
			(notificationVersions.get(sessionID)?.version ?? 0) + 1;
		notificationVersions.set(sessionID, {
			version: currentVersion,
			scheduledAt: Date.now(),
		});

		const timer = setTimeout(() => {
			executeNotification(sessionID, onNotify);
		}, idleDelay);

		pendingTimers.set(sessionID, timer);
		cleanupOldSessions();
	}

	/** Delete all state for a session */
	function deleteSession(sessionID: string): void {
		cancelPendingNotification(sessionID);
		notifiedSessions.delete(sessionID);
		sessionActivitySinceIdle.delete(sessionID);
		notificationVersions.delete(sessionID);
		executingNotifications.delete(sessionID);
		scheduledAt.delete(sessionID);
	}

	return {
		markSessionActivity,
		scheduleIdleNotification,
		deleteSession,
	};
}
