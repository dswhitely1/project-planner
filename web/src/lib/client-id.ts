/**
 * Random id for this browser tab (one per page load), sent as `X-Planner-Client` so live
 * updates can tell this tab's own changes from everyone else's (ADR-011). Not an identity.
 */
export const CLIENT_ID: string =
  globalThis.crypto?.randomUUID?.() ??
  `t-${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`;
