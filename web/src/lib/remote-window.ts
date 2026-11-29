/**
 * "A change just arrived from somewhere else" (ADR-011). Opened by live updates for events
 * from other clients; closed the moment this tab writes, so this tab's own changes never
 * animate as remote ones. Boards read it when adopting new server order.
 */
export const REMOTE_WINDOW_MS = 3000;

let until = 0;
export const openRemoteWindow = () => {
  until = Date.now() + REMOTE_WINDOW_MS;
};
export const closeRemoteWindow = () => {
  until = 0;
};
export const isRemoteWindow = () => Date.now() < until;
