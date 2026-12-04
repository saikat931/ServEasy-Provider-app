import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  clearProviderPushTokenApi,
  fetchProviderBookingsApi,
  getStoredProviderUser,
  ProviderProfileData,
  saveProviderPushTokenApi,
} from './api';
import { getMissingProviderProfileFields } from './ProfileFieldChecker';

export const PENDING_BOOKINGS_NOTIFICATION_ID = 'pending-bookings-alert';
export const PENDING_BOOKINGS_CHANNEL_ID = 'pending-bookings';
export const PENDING_BOOKINGS_BG_TASK = 'serveasy-pending-bookings-bg-task';
export const PROFILE_REMINDERS_CHANNEL_ID = 'profile-reminders';
export const PROFILE_REMINDER_INTERVAL_MS = 30 * 60 * 1000;
const PROFILE_REMINDER_PREFIX = 'profile-reminder-';
const PROFILE_REMINDER_SIG_PREFIX = '@serveasy_profile_reminder_sig_';
const REMOTE_PUSH_SYNC_PREFIX = '@serveasy_remote_push_synced_';
const PROVIDER_ALERTS_KEY_PREFIX = 'serveasy_provider_alerts_';
export const ALERT_RETENTION_MS = 2 * 24 * 60 * 60 * 1000;

export function isAlertWithinRetention(timestamp?: string, nowMs = Date.now()): boolean {
  if (!timestamp) return false;
  const ts = new Date(timestamp).getTime();
  return Number.isFinite(ts) && nowMs - ts <= ALERT_RETENTION_MS;
}

export function pruneExpiredAlerts<T extends { timestamp?: string }>(alerts: T[], nowMs = Date.now()): T[] {
  return alerts.filter((item) => isAlertWithinRetention(item?.timestamp, nowMs));
}

function getNotificationsModule(): typeof import('expo-notifications') | null {
  try {
    return require('expo-notifications');
  } catch {
    return null;
  }
}

function getTaskManagerModule(): typeof import('expo-task-manager') | null {
  try {
    return require('expo-task-manager');
  } catch {
    return null;
  }
}

function getBackgroundTaskModule(): typeof import('expo-background-task') | null {
  try {
    return require('expo-background-task');
  } catch {
    return null;
  }
}

async function ensurePendingBookingsChannel(Notifications: typeof import('expo-notifications')): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync(PENDING_BOOKINGS_CHANNEL_ID, {
      name: 'Pending Booking Alerts',
      description: 'Shows awaiting customer booking requests in the phone notification bar.',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 800, 400, 800, 600],
      enableVibrate: true,
      showBadge: true,
      sound: 'serveasy_booking_ringtone.wav',
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
  } catch (err) {
    console.warn('[NotificationService] Failed to set notification channel:', err);
  }
}

async function ensureProfileRemindersChannel(Notifications: typeof import('expo-notifications')): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync(PROFILE_REMINDERS_CHANNEL_ID, {
      name: 'Profile Completion Reminders',
      description: 'Reminds you every 30 minutes when any profile field is still blank.',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 150, 250],
      enableVibrate: true,
      showBadge: true,
      sound: 'default',
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
  } catch (err) {
    console.warn('[NotificationService] Failed to set profile reminders channel:', err);
  }
}

async function ensureNotificationPermission(
  Notifications: typeof import('expo-notifications'),
  requestIfNeeded = true
): Promise<boolean> {
  try {
    const perms = await Notifications.getPermissionsAsync();
    if (perms.granted || perms.status === 'granted') {
      return true;
    }
    if (requestIfNeeded && perms.canAskAgain !== false) {
      const req = await Notifications.requestPermissionsAsync();
      return Boolean(req.granted || req.status === 'granted');
    }
  } catch (err) {
    console.warn('[NotificationService] Permission check error:', err);
  }
  return false;
}

async function cancelAllProfileReminderNotifications(
  Notifications: typeof import('expo-notifications')
): Promise<void> {
  try {
    if (!Notifications.getAllScheduledNotificationsAsync || !Notifications.cancelScheduledNotificationAsync) {
      return;
    }
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const targets = scheduled.filter(
      (req) =>
        req?.identifier?.startsWith(PROFILE_REMINDER_PREFIX) ||
        req?.content?.data?.type === 'profile_incomplete'
    );
    await Promise.all(
      targets.map((req) => Notifications.cancelScheduledNotificationAsync(req.identifier).catch(() => {}))
    );
  } catch (err) {
    console.warn('[NotificationService] Failed to cancel profile reminders:', err);
  }
}

async function recordProfileReminderInAlerts(providerId: number, data: Record<string, any>): Promise<void> {
  if (!providerId || !data?.fieldKey) return;
  try {
    const storageKey = `${PROVIDER_ALERTS_KEY_PREFIX}${providerId}`;
    const raw = await AsyncStorage.getItem(storageKey);
    const list: Array<Record<string, any>> = raw ? JSON.parse(raw) : [];
    const fieldLabel = String(data.fieldLabel || data.fieldKey);
    const alertId = `profile_missing_${String(data.fieldKey)}`;
    const nextItem = {
      id: alertId,
      title: `Missing Profile Info: ${fieldLabel}`,
      message: `Your "${fieldLabel}" is still blank in your Provider Profile. Tap to complete it.`,
      type: 'profile',
      timestamp: new Date().toISOString(),
      profileSection: data.profileSection ? String(data.profileSection) : 'personal',
      fieldKey: String(data.fieldKey),
      read: false,
    };
    const filtered = pruneExpiredAlerts(list).filter((item) => item?.id !== alertId);
    const updated = [nextItem, ...filtered].slice(0, 100);
    await AsyncStorage.setItem(storageKey, JSON.stringify(updated));
  } catch (_) {}
}

/**
 * Display or update the system notification bar alert for pending bookings.
 */
export async function showPendingBookingsNotification(pendingCount: number): Promise<void> {
  if (pendingCount <= 0) {
    await clearPendingBookingsNotification();
    return;
  }

  const Notifications = getNotificationsModule();
  if (!Notifications) return;

  try {
    const granted = await ensureNotificationPermission(Notifications, false);
    if (!granted) {
      return;
    }

    await ensurePendingBookingsChannel(Notifications);

    const plural = pendingCount > 1 ? 's' : '';
    await Notifications.scheduleNotificationAsync({
      identifier: PENDING_BOOKINGS_NOTIFICATION_ID,
      content: {
        title: `${pendingCount} Pending Booking${plural} Awaiting Action`,
        body: 'Tap to review and accept incoming requests.',
        sound: 'serveasy_booking_ringtone.wav',
        priority: Notifications.AndroidNotificationPriority.MAX,
        color: '#FFD60A',
        badge: pendingCount,
        data: {
          type: 'pending_bookings',
          actionTab: 'bookings',
          filter: 'pending',
          pendingCount,
        },
      },
      trigger: Platform.OS === 'android' ? { channelId: PENDING_BOOKINGS_CHANNEL_ID } : null,
    });
  } catch (err) {
    console.warn('[NotificationService] Failed to schedule pending booking notification:', err);
  }
}

/**
 * Dismiss the pending bookings notification from the system notification bar.
 */
export async function clearPendingBookingsNotification(): Promise<void> {
  const Notifications = getNotificationsModule();
  if (!Notifications) return;

  try {
    await Notifications.dismissNotificationAsync(PENDING_BOOKINGS_NOTIFICATION_ID);
  } catch (err) {
    console.warn('[NotificationService] Failed to dismiss notification:', err);
  }
}

// Register global TaskManager executor at module scope for periodic background wakes when closed.
(function registerBackgroundTaskDefinition() {
  const TaskManager = getTaskManagerModule();
  const BackgroundTask = getBackgroundTaskModule();
  if (!TaskManager || !BackgroundTask) return;

  try {
    if (!TaskManager.isTaskDefined(PENDING_BOOKINGS_BG_TASK)) {
      TaskManager.defineTask(PENDING_BOOKINGS_BG_TASK, async () => {
        try {
          const user = await getStoredProviderUser();
          if (!user?.id) {
            return BackgroundTask.BackgroundTaskResult.Success;
          }

          const bookings = await fetchProviderBookingsApi(user.id);
          const pendingCount = bookings.filter((b) => b.status === 'pending').length;

          // Only show in phone notification bar when app is closed/backgrounded
          if (AppState.currentState !== 'active') {
            if (pendingCount > 0) {
              await showPendingBookingsNotification(pendingCount);
            } else {
              await clearPendingBookingsNotification();
            }
          }
          return BackgroundTask.BackgroundTaskResult.Success;
        } catch (err) {
          console.warn('[NotificationService] Background pending check error:', err);
          return BackgroundTask.BackgroundTaskResult.Failed;
        }
      });
    }
  } catch (err) {
    console.warn('[NotificationService] Failed to define background task:', err);
  }
})();

class NotificationServiceManager {
  private isInitialized = false;
  private profileReminderSyncQueue: Promise<void> = Promise.resolve();
  private pushTokenSyncPromise: Promise<boolean> | null = null;
  private hasRemotePushSynced = false;

  /**
   * Configure foreground notification handler, Android channel, permissions,
   * and periodic background task for pending bookings.
   */
  public async initialize(): Promise<void> {
    const Notifications = getNotificationsModule();
    if (!Notifications) return;

    try {
      if (!this.isInitialized) {
        this.isInitialized = true;
        Notifications.setNotificationHandler({
          handleNotification: async (notification) => {
            const data = notification?.request?.content?.data as Record<string, any> | undefined;
            const isIncomingLiveForeground =
              AppState.currentState === 'active' &&
              data?.type === 'pending_bookings';
            return {
              shouldShowBanner: !isIncomingLiveForeground,
              shouldShowList: true,
              shouldPlaySound: !isIncomingLiveForeground,
              shouldSetBadge: true,
            };
          },
        });
      }

      await ensurePendingBookingsChannel(Notifications);
      await ensureProfileRemindersChannel(Notifications);

      const currentPerms = await Notifications.getPermissionsAsync();
      if (!currentPerms.granted && currentPerms.canAskAgain !== false) {
        await Notifications.requestPermissionsAsync();
      }

      const BackgroundTask = getBackgroundTaskModule();
      const TaskManager = getTaskManagerModule();
      if (BackgroundTask && TaskManager) {
        const status = await BackgroundTask.getStatusAsync();
        if (status === BackgroundTask.BackgroundTaskStatus.Available) {
          const alreadyRegistered = await TaskManager.isTaskRegisteredAsync(PENDING_BOOKINGS_BG_TASK);
          if (!alreadyRegistered) {
            await BackgroundTask.registerTaskAsync(PENDING_BOOKINGS_BG_TASK, {
              minimumInterval: 15,
            });
          }
        }
      }
    } catch (err) {
      console.warn('[NotificationService] Initialization error:', err);
    }
  }

  public showPendingBookingsNotification = showPendingBookingsNotification;
  public clearPendingBookingsNotification = clearPendingBookingsNotification;

  /**
   * Register the device's Expo push token and sync it to the backend so remote
   * push notifications wake closed/backgrounded phones with the live booking ringtone.
   */
  public async registerAndSyncPushToken(providerId: number): Promise<string | null> {
    if (!providerId) return null;
    const Notifications = getNotificationsModule();
    if (!Notifications || !Notifications.getExpoPushTokenAsync) return null;

    let resolvedToken: string | null = null;
    const syncWork = (async (): Promise<boolean> => {
      try {
        await ensurePendingBookingsChannel(Notifications);
        await ensureProfileRemindersChannel(Notifications);
        const granted = await ensureNotificationPermission(Notifications, true);
        if (!granted) return false;

        let projectId = 'fc1a7de7-01d6-47ae-8bd8-66afc8dfade4';
        try {
          const Constants = require('expo-constants')?.default || require('expo-constants');
          const configuredId =
            Constants?.expoConfig?.extra?.eas?.projectId ||
            Constants?.easConfig?.projectId;
          if (configuredId) projectId = configuredId;
        } catch (_) {}

        const tokenRes = await Notifications.getExpoPushTokenAsync({ projectId });
        const token = tokenRes?.data;
        if (token) {
          resolvedToken = token;
          const saved = await saveProviderPushTokenApi(providerId, token);
          this.hasRemotePushSynced = saved;
          if (saved) {
            await AsyncStorage.setItem(`${REMOTE_PUSH_SYNC_PREFIX}${providerId}`, '1').catch(() => {});
          }
          return saved;
        }
      } catch (err) {
        // Non-fatal if FCM V1 credentials are not configured on the build yet
        console.warn('[NotificationService] Push token registration skipped/unavailable:', err);
      }
      return false;
    })();

    this.pushTokenSyncPromise = syncWork;
    await syncWork;
    return resolvedToken;
  }

  /**
   * Audit provider profile fields and schedule 30-minute staggered reminders
   * (+30m, +60m, +90m, ...) when remote FCM push is unavailable; otherwise let
   * the backend cron dispatch remote FCM notifications even when the app is closed.
   */
  public syncProfileCompletionReminders(
    providerId: number,
    profile: ProviderProfileData | null
  ): Promise<void> {
    this.profileReminderSyncQueue = this.profileReminderSyncQueue
      .then(() => this.runProfileReminderSync(providerId, profile))
      .catch((err) => {
        console.warn('[NotificationService] Profile reminder sync error:', err);
      });
    return this.profileReminderSyncQueue;
  }

  private async runProfileReminderSync(
    providerId: number,
    profile: ProviderProfileData | null
  ): Promise<void> {
    const Notifications = getNotificationsModule();
    if (!Notifications || !Notifications.scheduleNotificationAsync) return;

    if (!providerId || !profile) {
      await cancelAllProfileReminderNotifications(Notifications);
      return;
    }

    if (this.pushTokenSyncPromise) {
      await this.pushTokenSyncPromise.catch(() => false);
    }

    const remoteSyncedFlag =
      this.hasRemotePushSynced ||
      (await AsyncStorage.getItem(`${REMOTE_PUSH_SYNC_PREFIX}${providerId}`).catch(() => null)) === '1';

    const sigKey = `${PROFILE_REMINDER_SIG_PREFIX}${providerId}`;

    // Remote backend cron -> FCM handles closed-app reminders cleanly without duplicates once token is synced
    if (remoteSyncedFlag) {
      await cancelAllProfileReminderNotifications(Notifications);
      await AsyncStorage.removeItem(sigKey).catch(() => {});
      return;
    }

    const missingFields = getMissingProviderProfileFields(profile);
    if (missingFields.length === 0) {
      await cancelAllProfileReminderNotifications(Notifications);
      await AsyncStorage.removeItem(sigKey).catch(() => {});
      return;
    }

    const granted = await ensureNotificationPermission(Notifications, true);
    if (!granted) {
      return;
    }

    const nextSig = missingFields.map((f) => f.key).join(',');
    const [storedSig, scheduledList] = await Promise.all([
      AsyncStorage.getItem(sigKey).catch(() => null),
      Notifications.getAllScheduledNotificationsAsync
        ? Notifications.getAllScheduledNotificationsAsync().catch(() => [])
        : Promise.resolve([]),
    ]);

    const remainingScheduledCount = scheduledList.filter(
      (req) =>
        req?.identifier?.startsWith(PROFILE_REMINDER_PREFIX) ||
        req?.content?.data?.type === 'profile_incomplete'
    ).length;

    // Keep the running 30-minute schedule untouched unless blank fields changed or the cycle finished
    if (storedSig === nextSig && remainingScheduledCount > 0) {
      return;
    }

    await ensureProfileRemindersChannel(Notifications);
    await cancelAllProfileReminderNotifications(Notifications);
    await AsyncStorage.setItem(sigKey, nextSig).catch(() => {});

    const baseTime = Date.now();
    for (let idx = 0; idx < missingFields.length; idx++) {
      const field = missingFields[idx];
      const delayMs = (idx + 1) * PROFILE_REMINDER_INTERVAL_MS;
      const fireDate = new Date(baseTime + delayMs);
      const trigger: import('expo-notifications').DateTriggerInput = {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: fireDate,
        ...(Platform.OS === 'android' ? { channelId: PROFILE_REMINDERS_CHANNEL_ID } : {}),
      };

      try {
        await Notifications.scheduleNotificationAsync({
          identifier: `${PROFILE_REMINDER_PREFIX}${field.key}`,
          content: {
            title: `Missing Profile Info: ${field.label}`,
            body: `Your "${field.label}" is still blank in your Provider Profile (${idx + 1} of ${missingFields.length} blank). Tap to fill it now.`,
            sound: 'default',
            priority: Notifications.AndroidNotificationPriority.HIGH,
            color: '#0084FF',
            data: {
              type: 'profile_incomplete',
              actionTab: 'profile',
              fieldKey: field.key,
              fieldLabel: field.label,
              profileSection: field.target,
              missingCount: missingFields.length,
            },
          },
          trigger,
        });
      } catch (schedErr) {
        console.warn(`[NotificationService] Failed to schedule profile reminder for ${field.key}:`, schedErr);
      }
    }
  }

  /**
   * Cancel all scheduled profile reminder notifications (e.g. on logout).
   */
  public async cancelProfileReminderNotifications(providerId?: number | null): Promise<void> {
    this.hasRemotePushSynced = false;
    this.pushTokenSyncPromise = null;
    const Notifications = getNotificationsModule();
    if (Notifications) {
      await cancelAllProfileReminderNotifications(Notifications);
    }
    if (providerId) {
      await Promise.all([
        AsyncStorage.removeItem(`${PROFILE_REMINDER_SIG_PREFIX}${providerId}`).catch(() => {}),
        AsyncStorage.removeItem(`${REMOTE_PUSH_SYNC_PREFIX}${providerId}`).catch(() => {}),
        clearProviderPushTokenApi(providerId).catch(() => false),
      ]);
    }
  }

  public recordProfileReminderInAlerts = recordProfileReminderInAlerts;

  public async recordApprovalInAlerts(providerId: number, data: Record<string, any>): Promise<void> {
    if (!providerId) return;
    try {
      const storageKey = `${PROVIDER_ALERTS_KEY_PREFIX}${providerId}`;
      const raw = await AsyncStorage.getItem(storageKey);
      const list: Array<Record<string, any>> = raw ? JSON.parse(raw) : [];
      const isService = data?.type === 'service_approved';
      const alertId = isService
        ? `service_approved_${String(data?.service_id || Date.now())}`
        : `verification_approved_${Date.now()}`;
      const nextItem = {
        id: alertId,
        title: isService ? '🎉 Service Approved!' : '✅ ID Verification Approved!',
        message: isService
          ? 'Your service has been approved and is now live for customers.'
          : 'Your Provider ID Verification is approved! You can now add services and go online.',
        type: 'system',
        timestamp: new Date().toISOString(),
        read: false,
      };
      const filtered = pruneExpiredAlerts(list).filter((item) => item?.id !== alertId);
      await AsyncStorage.setItem(storageKey, JSON.stringify([nextItem, ...filtered].slice(0, 100)));
    } catch (_) {}
  }

  /**
   * Subscribe to incoming push/scheduled notifications delivered while the JS runtime is awake.
   */
  public subscribeToForegroundNotification(
    onBookingPush: (data: Record<string, any>) => void,
    onProfileReminder?: (data: Record<string, any>) => void,
    onApprovalPush?: (data: Record<string, any>) => void
  ): () => void {
    const Notifications = getNotificationsModule();
    if (!Notifications || !Notifications.addNotificationReceivedListener) return () => {};

    let sub: { remove: () => void } | null = null;
    try {
      sub = Notifications.addNotificationReceivedListener((notification) => {
        const data = notification?.request?.content?.data as Record<string, any> | undefined;
        if (!data) return;
        if (data.type === 'verification_approved' || data.type === 'service_approved' || data.actionTab === 'services') {
          onApprovalPush?.(data);
        } else if (data.type === 'profile_incomplete' || data.actionTab === 'profile') {
          onProfileReminder?.(data);
        } else if (data.type === 'pending_bookings' || data.actionTab === 'bookings') {
          onBookingPush(data);
        }
      });
    } catch (err) {
      console.warn('[NotificationService] Foreground notification listener error:', err);
    }

    return () => {
      try {
        sub?.remove();
      } catch (_) {}
    };
  }

  /**
   * Subscribe to notification taps and handle any initial notification that launched the app.
   */
  public subscribeToNotificationTap(
    onOpenPendingBookings: (data?: Record<string, any>) => void,
    onOpenProfileReminder?: (data?: Record<string, any>) => void,
    onOpenApproval?: (data?: Record<string, any>) => void
  ): () => void {
    const Notifications = getNotificationsModule();
    if (!Notifications) return () => {};

    const dispatchTap = (data?: Record<string, any>) => {
      if (!data) return;
      if (data.type === 'verification_approved' || data.type === 'service_approved' || data.actionTab === 'services') {
        onOpenApproval?.(data);
      } else if (data.type === 'profile_incomplete' || data.actionTab === 'profile') {
        onOpenProfileReminder?.(data);
      } else if (data.actionTab === 'bookings' || data.type === 'pending_bookings') {
        onOpenPendingBookings(data);
      }
    };

    let isDisposed = false;
    (async () => {
      try {
        const lastResponse =
          (Notifications.getLastNotificationResponseAsync
            ? await Notifications.getLastNotificationResponseAsync()
            : Notifications.getLastNotificationResponse?.()) ?? null;
        const lastData = lastResponse?.notification?.request?.content?.data as Record<string, any> | undefined;
        if (!isDisposed && lastData) {
          dispatchTap(lastData);
          if (
            lastData.actionTab === 'bookings' ||
            lastData.type === 'pending_bookings' ||
            lastData.actionTab === 'profile' ||
            lastData.type === 'profile_incomplete' ||
            lastData.actionTab === 'services' ||
            lastData.type === 'verification_approved' ||
            lastData.type === 'service_approved'
          ) {
            Notifications.clearLastNotificationResponse?.();
          }
        }
      } catch (_) {}
    })();

    let sub: { remove: () => void } | null = null;
    try {
      sub = Notifications.addNotificationResponseReceivedListener((response) => {
        const data = response?.notification?.request?.content?.data as Record<string, any> | undefined;
        dispatchTap(data);
      });
    } catch (err) {
      console.warn('[NotificationService] Listener setup error:', err);
    }

    return () => {
      isDisposed = true;
      try {
        sub?.remove();
      } catch (_) {}
    };
  }
}

export const NotificationService = new NotificationServiceManager();
