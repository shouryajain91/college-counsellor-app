import { daysBetween, todayISO } from './format';
import { premiumOpen } from './openAccess';
import type { AppState } from './types';

/** 'open': everything is open to every student for now (lib/openAccess.ts), whatever their own plan says. */
export type Tier = 'open' | 'trial' | 'free' | 'premium';
export type Feature = 'search' | 'chat' | 'predictor' | 'scholarshipPredictor' | 'alerts';

export interface PlanStatus { tier: Tier; trialDaysLeft: number; searchesLeft: number; chatsLeft: number; alertsLeft: number }

export function planStatus(s: AppState, now = new Date()): PlanStatus {
  const { plan, settings } = s;
  const today = todayISO(now);
  const premium = plan.premiumUntil != null && Date.parse(plan.premiumUntil) > now.getTime();
  const used = Math.max(0, daysBetween(plan.installedAt.slice(0, 10), today));
  const trialDaysLeft = Math.max(0, settings.trialDays - used);
  const tier: Tier = premiumOpen() ? 'open' : premium ? 'premium' : trialDaysLeft > 0 ? 'trial' : 'free';
  const usage = plan.usage.date === today ? plan.usage : { date: today, searches: 0, chats: 0 };
  const unlimited = tier !== 'free';
  const following = s.follows.exams.length + s.follows.colleges.length + (s.follows.scholarships?.length ?? 0);
  return {
    tier,
    trialDaysLeft,
    searchesLeft: unlimited ? Infinity : Math.max(0, settings.freeSearchesPerDay - usage.searches),
    chatsLeft: unlimited ? Infinity : Math.max(0, settings.freeChatsPerDay - usage.chats),
    alertsLeft: unlimited ? Infinity : Math.max(0, settings.freeAlerts - following),
  };
}

/** Whether a feature can be used right now. Searches and chats also need quota left. */
export function canUse(s: AppState, f: Feature, now = new Date()): boolean {
  const st = planStatus(s, now);
  if (st.tier !== 'free') return true;
  switch (f) {
    case 'search': return st.searchesLeft > 0;
    case 'chat': return st.chatsLeft > 0;
    case 'alerts': return st.alertsLeft > 0;
    default: return false;
  }
}

export function consume(s: AppState, kind: 'searches' | 'chats', now = new Date()): AppState {
  // Nothing is counted while everything is open, so today's use isn't held against a student the day limits return.
  if (premiumOpen()) return s;
  const today = todayISO(now);
  const usage = s.plan.usage.date === today ? s.plan.usage : { date: today, searches: 0, chats: 0 };
  return { ...s, plan: { ...s.plan, usage: { ...usage, [kind]: usage[kind] + 1 } } };
}

/** Test mode only: turns on premium without taking any payment. */
export function activateDemoPremium(s: AppState, kind: 'monthly' | 'yearly', now = new Date()): AppState {
  const until = new Date(now.getTime() + (kind === 'monthly' ? 30 : 365) * 86400000);
  return { ...s, plan: { ...s.plan, premiumUntil: until.toISOString(), premiumKind: kind } };
}

export const FEATURE_COPY: Record<Feature, string> = {
  search: 'Unlimited college searches',
  chat: 'Unlimited chat with the counsellor',
  predictor: 'Your chances at every college',
  scholarshipPredictor: 'Scholarships matched to your profile',
  alerts: 'Alerts for every exam and college you follow',
};
