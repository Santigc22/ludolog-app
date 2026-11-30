export const ACHIEVEMENTS_CHANGED_EVENT = "ludolog:achievements-changed";

export function announceAchievementsChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(ACHIEVEMENTS_CHANGED_EVENT));
  }
}
