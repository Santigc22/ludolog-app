export const NOTIFICATIONS_CHANGED_EVENT = "ludolog:notifications-changed";

export function announceNotificationsChanged() {
  window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));
}
