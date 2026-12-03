import type { ProviderProfileData } from '../src/services/api';
import { getMissingProviderProfileFields } from '../src/services/ProfileFieldChecker';
import {
  NotificationService,
  PROFILE_REMINDER_INTERVAL_MS,
  PROFILE_REMINDERS_CHANNEL_ID,
} from '../src/services/NotificationService';

jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  AppState: { currentState: 'background', addEventListener: jest.fn(() => ({ remove: jest.fn() })) },
}));

jest.mock('../src/services/api', () => ({
  clearProviderPushTokenApi: jest.fn(async () => true),
  fetchProviderBookingsApi: jest.fn(async () => []),
  getStoredProviderUser: jest.fn(async () => null),
  saveProviderPushTokenApi: jest.fn(async () => true),
}));

const mockScheduleNotificationAsync = jest.fn(async (req: any) => req.identifier);
const mockCancelScheduledNotificationAsync = jest.fn(async (_id: string) => {});
const mockGetAllScheduledNotificationsAsync = jest.fn(async () => [] as any[]);
const mockGetExpoPushTokenAsync = jest.fn(async () => ({ data: 'ExponentPushToken[test-token-123]' }));
const mockGetPermissionsAsync = jest.fn(async () => ({ granted: true, status: 'granted', canAskAgain: true }));
const mockSetNotificationChannelAsync = jest.fn(async () => {});

jest.mock('expo-notifications', () => ({
  AndroidImportance: { MAX: 5, HIGH: 4 },
  AndroidNotificationPriority: { MAX: 'max', HIGH: 'high' },
  AndroidNotificationVisibility: { PUBLIC: 1 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  getPermissionsAsync: mockGetPermissionsAsync,
  requestPermissionsAsync: mockGetPermissionsAsync,
  getExpoPushTokenAsync: mockGetExpoPushTokenAsync,
  setNotificationChannelAsync: mockSetNotificationChannelAsync,
  scheduleNotificationAsync: mockScheduleNotificationAsync,
  cancelScheduledNotificationAsync: mockCancelScheduledNotificationAsync,
  getAllScheduledNotificationsAsync: mockGetAllScheduledNotificationsAsync,
}));

const mockStorage = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k: string) => mockStorage.get(k) ?? null),
  setItem: jest.fn(async (k: string, v: string) => {
    mockStorage.set(k, v);
  }),
  removeItem: jest.fn(async (k: string) => {
    mockStorage.delete(k);
  }),
}));

function buildCompleteProfile(): ProviderProfileData {
  return {
    id: 1,
    full_name: 'Ravi Kumar',
    display_name: 'Ravi Kumar',
    avatar_url: 'https://example.com/selfie.jpg',
    email: 'ravi@example.com',
    phone: '9876543210',
    alt_phone_number: '9876543211',
    whatsapp_number: '9876543210',
    gender: 'Male',
    dob: '1992-05-14',
    age: 34,
    company_name: '',
    has_company: false,
    location_address: '12 Salt Lake Sector V',
    permanent_address: '12 Salt Lake Sector V',
    city: 'Kolkata',
    state: 'West Bengal',
    country: 'India',
    landmark: 'Near Webel More',
    pincode: '700091',
    service_range_km: 15,
    verified_status: 'approved',
    status: 'ACTIVE',
    created_at: '2026-01-01',
    about_me: 'Certified detailer and mechanic',
    years_of_experience: 6,
    languages_spoken: 'Hindi, English, Bengali',
    preferred_work_type: 'On-demand',
    working_hours: '09:00 AM - 08:00 PM',
    available_from: '2026-01-01',
    service_description: 'Foam wash, interior detailing, AC cleaning',
    hourly_rate: 300,
    daily_rate: 1500,
    monthly_rate: 25000,
    expected_salary: 30000,
    bank_account: {
      account_holder_name: 'Ravi Kumar',
      bank_name: 'HDFC Bank',
      account_number: '123456789012',
      ifsc_code: 'HDFC0001234',
    },
    progress: {
      percentage: 100,
      is_100: true,
      missing: [],
      id_status: 'approved',
      pillars: {
        phone: { name: 'Phone', done: true, val: '9876543210', percent: 20, badge: 'Verified', badge_class: 'success' },
        email: { name: 'Email', done: true, val: 'ravi@example.com', percent: 20, badge: 'Verified', badge_class: 'success' },
        address: { name: 'Address', done: true, val: 'Salt Lake', percent: 20, badge: 'Completed', badge_class: 'success' },
        id_proof: { name: 'Govt ID', done: true, val: 'PAN', percent: 20, badge: 'Approved', badge_class: 'success' },
        selfie: { name: 'Selfie', done: true, val: 'Done', percent: 20, badge: 'Verified', badge_class: 'success' },
      },
    },
  };
}

describe('ProfileFieldChecker & 30-minute staggered notifications', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStorage.clear();
    mockGetAllScheduledNotificationsAsync.mockResolvedValue([]);
  });

  it('returns empty array when all profile fields are filled', () => {
    const profile = buildCompleteProfile();
    expect(getMissingProviderProfileFields(profile)).toEqual([]);
  });

  it('detects only blank profile fields and schedules them 30 minutes apart', async () => {
    const profile = buildCompleteProfile();
    profile.landmark = '';
    profile.about_me = '';
    profile.bank_account = null;

    const missing = getMissingProviderProfileFields(profile);
    expect(missing.map((m) => m.key)).toEqual(['landmark', 'about_me', 'bank_account']);

    const startNow = Date.now();
    await NotificationService.syncProfileCompletionReminders(1, profile);

    expect(mockScheduleNotificationAsync).toHaveBeenCalledTimes(3);
    const calls = mockScheduleNotificationAsync.mock.calls.map((c) => c[0]);

    expect(calls[0].identifier).toBe('profile-reminder-landmark');
    expect(calls[0].content.title).toContain('Nearby Landmark');
    expect(calls[0].content.data.profileSection).toBe('location');
    expect(calls[0].trigger.channelId).toBe(PROFILE_REMINDERS_CHANNEL_ID);

    expect(calls[1].identifier).toBe('profile-reminder-about_me');
    expect(calls[1].content.title).toContain('About Me / Bio');
    expect(calls[2].identifier).toBe('profile-reminder-bank_account');

    const t0 = calls[0].trigger.date.getTime();
    const t1 = calls[1].trigger.date.getTime();
    const t2 = calls[2].trigger.date.getTime();
    expect(t0 - startNow).toBeGreaterThanOrEqual(PROFILE_REMINDER_INTERVAL_MS - 1000);
    expect(Math.abs(t1 - t0 - PROFILE_REMINDER_INTERVAL_MS)).toBeLessThan(1000);
    expect(Math.abs(t2 - t1 - PROFILE_REMINDER_INTERVAL_MS)).toBeLessThan(1000);
  });

  it('cancels existing reminders and resets nothing unnecessarily when unchanged', async () => {
    const profile = buildCompleteProfile();
    profile.landmark = '';
    profile.about_me = '';

    await NotificationService.syncProfileCompletionReminders(1, profile);
    expect(mockScheduleNotificationAsync).toHaveBeenCalledTimes(2);

    // Subsequent poll with still-scheduled reminders must not reset timers
    mockGetAllScheduledNotificationsAsync.mockResolvedValue([
      { identifier: 'profile-reminder-landmark', content: { data: { type: 'profile_incomplete' } } },
    ]);
    await NotificationService.syncProfileCompletionReminders(1, profile);
    expect(mockScheduleNotificationAsync).toHaveBeenCalledTimes(2);

    // Completing all fields cancels remaining scheduled notifications
    profile.landmark = 'Near Axis Mall';
    profile.about_me = 'Updated bio';
    await NotificationService.syncProfileCompletionReminders(1, profile);
    expect(mockCancelScheduledNotificationAsync).toHaveBeenCalledWith('profile-reminder-landmark');
  });

  it('skips duplicate local alarms when remote FCM push token is synced and cleans up on logout', async () => {
    const profile = buildCompleteProfile();
    profile.landmark = '';

    await NotificationService.registerAndSyncPushToken(1);
    await NotificationService.syncProfileCompletionReminders(1, profile);

    expect(mockScheduleNotificationAsync).not.toHaveBeenCalled();

    await NotificationService.cancelProfileReminderNotifications(1);
    await NotificationService.syncProfileCompletionReminders(1, profile);
    expect(mockScheduleNotificationAsync).toHaveBeenCalledTimes(1);
  });
});
