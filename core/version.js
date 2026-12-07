/**
 * WALKER IA - Centralized Version Management
 * Single source of truth for system version across all components.
 */

export const VERSION = '10.2.0';
export const VERSION_LABEL = 'WALKER IA 10.2';
export const VERSION_FULL = 'WALKER IA 10.2.0';

export function getUserAgent() {
  return `WalkerIA-Orchestrator/${VERSION}`;
}

export default { VERSION, VERSION_LABEL, VERSION_FULL, getUserAgent };