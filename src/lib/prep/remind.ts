// The daily practice reminder: one repeating phone notification at the time the student picks.
// It has its own id, which the exam-date reminders leave alone when they are rescheduled.
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { PREP_REMINDER_ID } from './ids';
import { setReminder } from './store';

export { PREP_REMINDER_ID };

export const reminderText = (streak: number) => ({
  title: 'Your Daily 10 is ready',
  body: streak > 1 ? `Ten questions, about 15 minutes. Keep your ${streak}-day streak going.` : 'Ten questions from past papers, about 15 minutes.',
});

/** Turns the daily reminder on at hour:minute, or off. Returns false when the phone didn't allow notifications. */
export async function setDailyReminder(on: boolean, hour = 19, minute = 0, streak = 0): Promise<boolean> {
  setReminder({ on, hour, minute });
  if (!Capacitor.isNativePlatform()) return true;
  await LocalNotifications.cancel({ notifications: [{ id: PREP_REMINDER_ID }] });
  if (!on) return true;
  let perm = await LocalNotifications.checkPermissions();
  if (perm.display !== 'granted') perm = await LocalNotifications.requestPermissions();
  if (perm.display !== 'granted') { setReminder({ on: false, hour, minute }); return false; }
  const t = reminderText(streak);
  await LocalNotifications.schedule({
    notifications: [{ id: PREP_REMINDER_ID, title: t.title, body: t.body, schedule: { on: { hour, minute }, allowWhileIdle: true }, extra: { prep: true } }],
  });
  return true;
}
