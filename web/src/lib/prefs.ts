/** Per-browser conveniences. Never required for correctness. */
export function getPref(key: string): string | null {
  try {
    return localStorage.getItem(`planner.${key}`);
  } catch {
    return null;
  }
}
export function setPref(key: string, value: string) {
  try {
    localStorage.setItem(`planner.${key}`, value);
  } catch {
    // ignore
  }
}
export const lastProjectId = {
  get: () => Number(getPref('lastProjectId')) || null,
  set: (id: number) => setPref('lastProjectId', String(id)),
};
