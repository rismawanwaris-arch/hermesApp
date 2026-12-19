import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { Reminder } from '@hermes-hub/shared';

export interface LocalNotificationDriver {
  isNative(): boolean;
  requestPermission(): Promise<boolean>;
  getPendingIds(): Promise<number[]>;
  cancel(ids: number[]): Promise<void>;
  schedule(items: Array<{ id: number; title: string; body: string; at: Date }>): Promise<void>;
}

export const capacitorNotificationDriver: LocalNotificationDriver = {
  isNative: () => Capacitor.isNativePlatform(),
  async requestPermission(): Promise<boolean> {
    if (!Capacitor.isNativePlatform()) return false;
    const perm = await LocalNotifications.requestPermissions();
    if (perm.display !== 'granted') return false;
    await LocalNotifications.createChannel({
      id: 'hermes_reminders',
      name: 'Pengingat Hermes Hub',
      description: 'Notifikasi pengingat tugas dan jadwal Hermes',
      importance: 4,
      visibility: 1,
    }).catch(() => {});
    return true;
  },
  async getPendingIds(): Promise<number[]> {
    const res = await LocalNotifications.getPending();
    return res.notifications.map((n) => n.id);
  },
  async cancel(ids: number[]): Promise<void> {
    if (ids.length === 0) return;
    await LocalNotifications.cancel({ notifications: ids.map((id) => ({ id })) });
  },
  async schedule(items: Array<{ id: number; title: string; body: string; at: Date }>): Promise<void> {
    if (items.length === 0) return;
    await LocalNotifications.schedule({
      notifications: items.map((item) => ({
        id: item.id,
        title: item.title,
        body: item.body,
        channelId: 'hermes_reminders',
        schedule: { at: item.at, allowWhileIdle: true },
      })),
    });
  },
};

export async function reconcileReminderNotifications(
  reminders: Reminder[],
  driver: LocalNotificationDriver = capacitorNotificationDriver,
  now: Date = new Date(),
): Promise<{ scheduled: number; cancelled: number }> {
  if (!driver.isNative()) {
    return { scheduled: 0, cancelled: 0 };
  }

  const granted = await driver.requestPermission();
  if (!granted) {
    return { scheduled: 0, cancelled: 0 };
  }

  const pendingIds = await driver.getPendingIds();
  const toSchedule: Array<{ id: number; title: string; body: string; at: Date }> = [];
  const activeIds = new Set<number>();

  for (const r of reminders) {
    if (r.status === 'done') continue;
    const targetIso = r.status === 'snoozed' && r.snoozedUntil ? r.snoozedUntil : r.remindAt;
    const at = new Date(targetIso);
    if (Number.isNaN(at.getTime()) || at.getTime() <= now.getTime()) continue;
    activeIds.add(r.notificationId);
    toSchedule.push({
      id: r.notificationId,
      title: r.title,
      body: r.notes || 'Pengingat dari Hermes Hub',
      at,
    });
  }

  const toCancel = pendingIds.filter((id) => !activeIds.has(id));
  if (toCancel.length > 0) {
    await driver.cancel(toCancel);
  }
  if (toSchedule.length > 0) {
    await driver.schedule(toSchedule);
  }

  return { scheduled: toSchedule.length, cancelled: toCancel.length };
}
