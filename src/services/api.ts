import { Platform } from 'react-native';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';

// Dynamically determine the backend API base endpoint
const getBaseApiUrl = (): string => {
  const envApiUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (envApiUrl) {
    let clean = envApiUrl.replace(/\/+$/, '');
    if (!clean.endsWith('/api') && !clean.includes('/api/')) {
      clean = `${clean}/api`;
    }
    return clean;
  }
  return 'https://beige-curlew-610555.hostingersite.com/api';
};

export const API_BASE_URL = getBaseApiUrl();

// ─── Interfaces ──────────────────────────────────────────────────────────────
export interface ProviderBooking {
  id: string;
  numericId: number;
  bookingNumber: string;
  customerName: string;
  customerPhone?: string;
  serviceId?: number;
  service_id?: number;
  serviceName: string;
  packageName?: string;
  price: number;
  date: string;
  time: string;
  status: 'pending' | 'accepted' | 'in_progress' | 'completed' | 'rejected' | 'cancelled';
  paymentMethod: string;
  paymentStatus: string;
  locationType: 'doorstep' | 'shop';
  bookingDomain?: string;
  isBroadcast?: boolean;
  isBroadcastOffer?: boolean;
  address: string;
  landmark?: string;
  pincode?: string;
  vehicleType?: string;
  vehicleBrand?: string;
  vehicleModel?: string;
  vehicleRegNo?: string;
  vehicleColor?: string;
  subcategoryId?: number;
  serviceType?: string;
  issueCategory?: string;
  isBreakdown?: boolean;
  serviceMetadata?: Record<string, any>;
  vehicleImageUrl?: string;
  partSource?: string;
  partName?: string;
  extras?: any[];
  notes?: string;
  startedAt?: string | null;
  completedAt?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  latitude?: number;
  longitude?: number;
}

export interface ServiceAddonItem {
  id?: number;
  name: string;
  price: number;
}

export type ServiceModeValue = 'offline' | 'online' | 'doorstep' | 'service_center' | 'both';

export const VEHICLE_CATEGORY_OPTIONS = [
  { key: 'Bike', title: 'Bike', desc: 'Motorcycles & Cruisers', icon: 'motorbike' as const },
  { key: 'Scooter', title: 'Scooter', desc: 'Scootys & EV Mopeds', icon: 'scooter' as const },
  { key: 'Car', title: 'Car', desc: 'Hatchbacks & Sedans', icon: 'car-side' as const },
  { key: 'SUV', title: 'SUV', desc: 'SUVs & Compact MUVs', icon: 'car-estate' as const },
  { key: 'Luxury', title: 'Luxury Car', desc: 'Sports, German & Exotic Cars', icon: 'car-sports' as const },
] as const;

export interface ProviderServiceItem {
  id: string;
  numericId: number;
  name: string;
  subcategory: string;
  subcategoryId?: number;
  description?: string;
  worksList?: string[];
  serviceMode?: ServiceModeValue;
  vehicleTypes?: string[];
  tradeVariants?: { trade: string; price?: number }[];
  serviceRangeKm?: number;
  addons?: ServiceAddonItem[];
  primaryImage?: string | null;
  rate: string;
  duration: string;
  price: number;
  isActive: boolean;
  approvalStatus: string;
}

export interface ProviderStats {
  totalServices?: number;
  totalBookings?: number;
  totalRevenue?: number;
  pendingCount?: number;
  acceptedCount?: number;
  inProgressCount?: number;
  completedCount?: number;
  products?: number;
  orders?: number;
  sales?: string | number;
  total_services?: number;
  total_bookings?: number;
  total_sales?: number;
}

export interface LiveProviderEvent {
  id: number;
  event_name: 'booking.created' | 'booking.accepted' | 'booking.rejected' | 'booking.cancelled' | 'booking.updated' | 'booking.taken';
  booking_id: number;
  payload: {
    booking_id: number;
    booking_number: string;
    status: string;
    remarks?: string | null;
    service_name?: string;
    customer_name?: string;
    total_amount?: string | number;
    [key: string]: any;
  };
  created_at: string;
}

export interface OtpConfig {
  email_otp_enabled: boolean;
  phone_otp_enabled: boolean;
  mode: 'email' | 'phone' | 'both';
  label: string;
  placeholder: string;
  validation_message: string;
  input_type: string;
}

export interface ProviderUser {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  role: string;
  avatar_url?: string | null;
  access_token?: string;
  refresh_token?: string;
}

export interface ProviderSubcategoryItem {
  id: number;
  categoryId?: number;
  categoryName?: string;
  name: string;
  iconClass?: string;
}

export interface ProfilePillar {
  name: string;
  done: boolean;
  val: string;
  percent: number;
  badge: string;
  badge_class: string;
  status?: string;
  url?: string;
}

export interface ProfileProgress {
  percentage: number;
  is_100: boolean;
  pillars: {
    phone: ProfilePillar;
    email: ProfilePillar;
    address: ProfilePillar;
    id_proof: ProfilePillar;
    selfie?: ProfilePillar;
  };
  missing: string[];
  id_status: string;
  ver_record?: {
    id_type?: string;
    id_number?: string;
    id_front_image?: string;
    id_back_image?: string;
    selfie_image?: string;
    verification_status?: string;
  } | null;
}

export interface ProviderBankAccount {
  id?: number;
  account_holder_name: string;
  bank_name: string;
  account_number: string;
  masked_account_number?: string;
  ifsc_code: string;
  upi_id?: string;
  is_verified?: number;
}

export interface ProviderBranchItem {
  id: number;
  branch_name: string;
  address: string;
  phone?: string;
  latitude?: string;
  longitude?: string;
}

export interface ProviderProfileData {
  id: number;
  full_name: string;
  display_name: string;
  avatar_url?: string | null;
  email: string;
  phone: string;
  alt_phone_number?: string | null;
  whatsapp_number?: string | null;
  gender?: string | null;
  dob?: string | null;
  age?: number | null;
  company_name: string;
  has_company: boolean;
  location_address: string;
  other_address?: string | null;
  permanent_address?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  languages_spoken?: string | null;
  about_me?: string | null;
  years_of_experience?: number | null;
  preferred_work_type?: string | null;
  working_hours?: string | null;
  available_from?: string | null;
  expected_salary?: number | null;
  hourly_rate?: number | null;
  daily_rate?: number | null;
  monthly_rate?: number | null;
  service_description?: string | null;
  profile_status?: string | null;
  rejection_reason?: string | null;
  landmark: string;
  pincode: string;
  latitude?: string;
  longitude?: string;
  service_range_km: number;
  verified_status: string;
  is_active?: number;
  is_on_duty?: boolean;
  status: 'ACTIVE' | 'SUSPENDED';
  created_at: string;
  badge?: 'owner' | 'staff';
  company_badge?: 'company' | 'shop';
  owner_id?: number | null;
  company_id?: number | null;
  assigned_services?: Array<{ id: number; service_id: number; name: string; price: number; duration?: string }>;
  assigned_service_ids?: number[];
  progress: ProfileProgress;
  bank_account?: ProviderBankAccount | null;
  branches?: ProviderBranchItem[];
  stats?: {
    total_services: number;
    total_bookings: number;
    total_sales: number;
  };
}

// ─── API Functions ────────────────────────────────────────────────────────────

/**
 * Helper to construct authenticated headers for provider requests
 */
async function getAuthHeaders(providerId?: number): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Accept': 'application/json',
  };
  if (providerId) {
    headers['X-Provider-Id'] = String(providerId);
  }
  try {
    const user = await getStoredProviderUser();
    if (user?.access_token) {
      headers['Authorization'] = `Bearer ${user.access_token}`;
    }
    if (!headers['X-Provider-Id'] && user?.id) {
      headers['X-Provider-Id'] = String(user.id);
    }
  } catch (e) {
    // Ignore storage read failures
  }
  return headers;
}

/**
 * Fetch all live bookings assigned to this provider from the backend API
 * Strictly returns only bookings assigned to the specified providerId
 */
export async function fetchProviderBookingsApi(providerId: number): Promise<ProviderBooking[]> {
  if (!providerId) return [];
  try {
    const authHeaders = await getAuthHeaders(providerId);
    const res = await fetch(`${API_BASE_URL}/bookings.php?provider_id=${providerId}`, {
      method: 'GET',
      headers: authHeaders,
    });

    if (res.ok) {
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        // Strict provider isolation: ONLY return bookings belonging to this provider
        const myBookings = json.data.filter((item: any) => Number(item.provider_id) === Number(providerId));
        return myBookings.map((item: any): ProviderBooking => {
          let parsedExtras: any[] = [];
          if (item.extras) {
            try {
              parsedExtras = typeof item.extras === 'string' ? JSON.parse(item.extras) : item.extras;
              if (!Array.isArray(parsedExtras)) parsedExtras = [];
            } catch {
              parsedExtras = [];
            }
          }

          const rawStatus = (item.status || 'pending').toLowerCase();
          const cleanStatus = (
            rawStatus === 'confirmed' ? 'accepted' :
            rawStatus === 'accepted' ? 'accepted' :
            rawStatus === 'in_progress' ? 'in_progress' :
            rawStatus === 'completed' ? 'completed' :
            rawStatus === 'rejected' ? 'rejected' :
            rawStatus === 'cancelled' ? 'cancelled' : 'pending'
          ) as ProviderBooking['status'];

          return {
            id: `${item.booking_domain || 'vehicle'}-${item.booking_number || item.id}`,
            numericId: Number(item.id),
            bookingDomain: item.booking_domain || 'vehicle',
            bookingNumber: item.booking_number || `SN-${item.id}`,
            customerName: item.customer_first_name || 'Verified Customer',
            customerPhone: item.customer_phone || undefined,
            serviceId: Number(item.service_id) || undefined,
            service_id: Number(item.service_id) || undefined,
            serviceName: item.service_name || 'Vehicle Service',
            packageName: item.vehicle_type ? `${item.vehicle_type} Service` : 'Standard Package',
            price: Number(item.total_amount) || 0,
            date: item.schedule_date || '',
            time: item.schedule_time ? item.schedule_time.substring(0, 5) : '',
            status: cleanStatus,
            paymentMethod: item.payment_method || 'COD',
            paymentStatus: (item.payment_status || 'PENDING').toUpperCase(),
            locationType: ((item.location_type === 'shop' || item.location_type === 'service_center' || item.location_type === 'center') ? 'shop' : 'doorstep') as 'doorstep' | 'shop',
            isBroadcast: Boolean(Number(item.is_broadcast || 0)),
            isBroadcastOffer: Boolean(Number(item.is_broadcast_offer || 0)),
            address: item.address || 'Customer doorstep location',
            landmark: item.landmark || undefined,
            pincode: item.pincode || undefined,
            vehicleType: item.vehicle_type || undefined,
            vehicleBrand: item.vehicle_brand || undefined,
            vehicleModel: item.vehicle_model || undefined,
            vehicleRegNo: item.vehicle_reg_no || undefined,
            vehicleColor: item.vehicle_color || undefined,
            subcategoryId: item.subcategory_id ? Number(item.subcategory_id) : undefined,
            serviceType: item.service_type || undefined,
            issueCategory: item.issue_category || undefined,
            isBreakdown: Boolean(Number(item.is_breakdown || 0)),
            ...(() => {
              let meta: Record<string, any> = {};
              if (item.service_metadata) {
                try {
                  meta = typeof item.service_metadata === 'string' ? JSON.parse(item.service_metadata) : item.service_metadata;
                  if (!meta || typeof meta !== 'object') meta = {};
                } catch {
                  meta = {};
                }
              }
              return {
                serviceMetadata: Object.keys(meta).length > 0 ? meta : undefined,
                vehicleImageUrl: meta.vehicle_image_url ? String(meta.vehicle_image_url) : undefined,
                partSource: meta.part_source ? String(meta.part_source) : undefined,
                partName: meta.part_name ? String(meta.part_name) : undefined,
              };
            })(),
            extras: parsedExtras,
            notes: item.notes || undefined,
            startedAt: item.started_at || null,
            completedAt: item.completed_at || null,
            createdAt: item.created_at || null,
            updatedAt: item.updated_at || null,
            latitude: item.latitude && Number(item.latitude) !== 0 ? Number(item.latitude) : undefined,
            longitude: item.longitude && Number(item.longitude) !== 0 ? Number(item.longitude) : undefined,
          };
        });
      }
    }
  } catch (e) {
    console.log('[Provider API] Error fetching live bookings:', e);
  }
  return [];
}

/**
 * Update the booking status (accepted, in_progress, completed, rejected, cancelled)
 */
export async function updateProviderBookingStatusApi(
  bookingId: number,
  status: 'accepted' | 'in_progress' | 'completed' | 'rejected' | 'cancelled',
  providerId: number,
  remarks?: string,
  bookingDomain: string = 'vehicle'
): Promise<{ success: boolean; message: string }> {
  if (!providerId) return { success: false, message: 'Provider ID required' };
  try {
    const authHeaders = await getAuthHeaders(providerId);
    authHeaders['Content-Type'] = 'application/json';
    const res = await fetch(`${API_BASE_URL}/bookings.php`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        action: 'update_status',
        id: bookingId,
        booking_domain: bookingDomain,
        status: status,
        provider_id: providerId,
        remarks: remarks || `Status updated to ${status} via Provider App`,
      }),
    });

    const json = await res.json().catch(() => null);
    if (res.ok && (json?.success || json?.status === 'success')) {
      return {
        success: true,
        message: json?.message || `Booking status updated to ${status.replace('_', ' ').toUpperCase()}`,
      };
    }
    return { success: false, message: json?.message || 'Failed to update booking status' };
  } catch (e) {
    console.log('[Provider API] Error updating booking status:', e);
  }
  return { success: false, message: 'Network error updating booking status' };
}

/**
 * Mark a completed COD booking as PAID (cash collected by provider at doorstep)
 * Incurs ₹20 site service charge
 */
export async function markBookingPaidApi(
  bookingId: number,
  providerId: number
): Promise<{ success: boolean; message: string; serviceChargeDue?: number }> {
  if (!providerId) return { success: false, message: 'Provider ID required' };
  try {
    const authHeaders = await getAuthHeaders(providerId);
    authHeaders['Content-Type'] = 'application/json';
    const res = await fetch(`${API_BASE_URL}/bookings.php`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        action: 'mark_paid',
        id: bookingId,
        provider_id: providerId,
      }),
    });

    const json = await res.json().catch(() => null);
    if (res.ok && (json?.success || json?.status === 'success')) {
      return {
        success: true,
        message: json?.message || 'Payment marked as PAID!',
        serviceChargeDue: json?.data?.service_charge_due || 20.0,
      };
    }
    return { success: false, message: json?.message || 'Failed to mark payment as paid' };
  } catch (e) {
    console.log('[Provider API] Error marking booking paid:', e);
  }
  return { success: false, message: 'Network error recording payment' };
}

/**
 * Clear outstanding site service charges (via wallet balance or online payment)
 */
export async function payProviderServiceChargeApi(
  providerId: number,
  method: 'wallet' | 'online' = 'wallet'
): Promise<{ success: boolean; message: string; clearedAmount?: number }> {
  if (!providerId) return { success: false, message: 'Provider ID required' };
  try {
    const authHeaders = await getAuthHeaders(providerId);
    authHeaders['Content-Type'] = 'application/json';
    const res = await fetch(`${API_BASE_URL}/bookings.php`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        action: 'pay_service_charge',
        provider_id: providerId,
        payment_method: method,
      }),
    });

    const json = await res.json().catch(() => null);
    if (res.ok && (json?.success || json?.status === 'success')) {
      return {
        success: true,
        message: json?.message || 'Site service charge cleared successfully!',
        clearedAmount: json?.data?.cleared_amount || 0,
      };
    }
    return { success: false, message: json?.message || 'Failed to clear service charges' };
  } catch (e) {
    console.log('[Provider API] Error paying service charge:', e);
  }
  return { success: false, message: 'Network error processing service charge payment' };
}

/**
 * Fetch provider service charge dues and balance
 */
export async function getProviderServiceChargesApi(
  providerId: number
): Promise<{ success: boolean; totalDue: number; availableBalance: number; canAcceptBookings: boolean; charges: any[] }> {
  if (!providerId) {
    return { success: false, totalDue: 0, availableBalance: 0, canAcceptBookings: true, charges: [] };
  }
  try {
    const authHeaders = await getAuthHeaders(providerId);
    const res = await fetch(`${API_BASE_URL}/bookings.php?action=get_service_charges&provider_id=${providerId}`, {
      headers: authHeaders,
    });

    const json = await res.json().catch(() => null);
    if (res.ok && (json?.success || json?.status === 'success')) {
      const data = json.data || {};
      return {
        success: true,
        totalDue: Number(data.total_due) || 0,
        availableBalance: Number(data.available_balance) || 0,
        canAcceptBookings: Boolean(data.can_accept_bookings),
        charges: data.charges || [],
      };
    }
  } catch (e) {
    console.log('[Provider API] Error fetching service charges:', e);
  }
  return { success: false, totalDue: 0, availableBalance: 0, canAcceptBookings: true, charges: [] };
}

/**
 * Real-time SSE / push event stream poller for live provider booking alerts
 */
export async function pollProviderLiveEventsApi(
  providerId: number,
  lastEventId?: number | null
): Promise<{ success: boolean; events: LiveProviderEvent[]; lastEventId: number }> {
  if (!providerId) {
    return { success: false, events: [], lastEventId: lastEventId || 0 };
  }
  try {
    const user = await getStoredProviderUser();
    const query = new URLSearchParams({
      format: 'json',
      channel: 'provider',
      provider_id: String(providerId),
    });
    if (user?.access_token) {
      query.set('token', user.access_token);
    }
    if (lastEventId !== undefined && lastEventId !== null && lastEventId >= 0) {
      query.set('last_event_id', String(lastEventId));
    }

    const authHeaders = await getAuthHeaders(providerId);
    const res = await fetch(`${API_BASE_URL}/sse-events.php?${query.toString()}`, {
      headers: authHeaders,
    });

    if (res.ok) {
      const json = await res.json();
      if (json.success) {
        return {
          success: true,
          events: json.events || [],
          lastEventId: typeof json.last_event_id === 'number' ? json.last_event_id : (lastEventId || 0),
        };
      }
    }
  } catch (e) {
    // Background poller silent catch
  }
  return { success: false, events: [], lastEventId: lastEventId || 0 };
}

/**
 * Fetch provider services registered in serveasy-services
 * Strictly returns only services created by the specified providerId
 */
export async function fetchProviderServicesApi(providerId: number): Promise<ProviderServiceItem[]> {
  if (!providerId) return [];
  try {
    const authHeaders = await getAuthHeaders(providerId);
    const res = await fetch(`${API_BASE_URL}/services.php?provider_id=${providerId}`, {
      method: 'GET',
      headers: authHeaders,
    });

    if (res.ok) {
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        // Backend strictly scopes by provider_id (or owner assigned services for staff)
        return json.data.map((s: any): ProviderServiceItem => {
          let parsedWorks: string[] = [];
          if (Array.isArray(s.works_list)) {
            parsedWorks = s.works_list.map((w: any) => String(w || '').trim()).filter(Boolean);
          } else if (typeof s.works_list === 'string' && s.works_list.trim()) {
            try {
              const dec = JSON.parse(s.works_list);
              if (Array.isArray(dec)) {
                parsedWorks = dec.map((w: any) => String(w || '').trim()).filter(Boolean);
              }
            } catch {
              parsedWorks = s.works_list.split(/[\r\n,]+/).map((w: string) => w.trim()).filter(Boolean);
            }
          }
          const parsedAddons: ServiceAddonItem[] = Array.isArray(s.addons)
            ? s.addons
                .map((a: any) => ({
                  id: a.id ? Number(a.id) : undefined,
                  name: String(a.name || '').trim(),
                  price: Number(a.price) || 0,
                }))
                .filter((a: ServiceAddonItem) => a.name.length > 0)
            : [];
          const rawImg = s.primary_image ? String(s.primary_image).trim() : '';
          return {
            id: `#${s.id}`,
            numericId: Number(s.id),
            name: s.name,
            subcategory: s.subcategory_name || s.category_name || 'Vehicle Service',
            subcategoryId: Number(s.subcategory_id || 0) || undefined,
            description: s.description ? String(s.description) : '',
            worksList: parsedWorks,
            serviceMode: (() => {
              const rawMode = String(s.service_mode || 'offline').toLowerCase().trim();
              if (rawMode === 'online') return 'online' as const;
              if (rawMode === 'both') return 'both' as const;
              if (rawMode === 'doorstep') return 'doorstep' as const;
              if (rawMode === 'service_center' || rawMode === 'shop' || rawMode === 'center') return 'service_center' as const;
              return 'offline' as const;
            })(),
            vehicleTypes: (() => {
              if (!s.vehicle_types) return undefined;
              try {
                const parsed = typeof s.vehicle_types === 'string' ? JSON.parse(s.vehicle_types) : s.vehicle_types;
                return Array.isArray(parsed) && parsed.length > 0 ? parsed.map(String) : undefined;
              } catch {
                return undefined;
              }
            })(),
            tradeVariants: (() => {
              if (!s.trade_variants_json) return undefined;
              try {
                const parsed = typeof s.trade_variants_json === 'string' ? JSON.parse(s.trade_variants_json) : s.trade_variants_json;
                return Array.isArray(parsed) && parsed.length > 0 ? parsed : undefined;
              } catch {
                return undefined;
              }
            })(),
            serviceRangeKm: Number(s.service_range_km) || 10,
            addons: parsedAddons,
            primaryImage: rawImg && !rawImg.includes('service-placeholder') ? rawImg : null,
            rate: `₹${Number(s.base_price).toFixed(2)}`,
            duration: `${s.duration_minutes || 60} mins`,
            price: Number(s.base_price) || 0,
            isActive: s.is_active == 1,
            approvalStatus: String(s.approval_status || 'pending').toLowerCase(),
          };
        });
      }
    }
  } catch (e) {
    console.log('[Provider API] Error fetching services:', e);
  }
  return [];
}

/**
 * Fetch provider live statistics directly from backend database
 */
export async function fetchProviderStatsApi(providerId: number): Promise<ProviderStats | null> {
  if (!providerId) return null;
  try {
    const authHeaders = await getAuthHeaders(providerId);
    const res = await fetch(`${API_BASE_URL}/dealer-auth-api.php?action=get_stats&provider_id=${providerId}`, {
      method: 'GET',
      headers: authHeaders,
    });
    if (res.ok) {
      const json = await res.json();
      if (json.status === 'success' && json.data) {
        return json.data as ProviderStats;
      }
    }
  } catch (e) {
    console.log('[Provider API] Error fetching provider stats:', e);
  }
  return null;
}

export const DEFAULT_SUBCATEGORIES: ProviderSubcategoryItem[] = [
  { id: 2, categoryId: 1, categoryName: 'Automotive & Vehicles', name: 'Bike Wash' },
  { id: 1, categoryId: 1, categoryName: 'Automotive & Vehicles', name: 'Car Wash' },
  { id: 3, categoryId: 1, categoryName: 'Automotive & Vehicles', name: 'Vehicle Repair' },
  { id: 6, categoryId: 1, categoryName: 'Automotive & Vehicles', name: 'Vehicle Servicing' },
  { id: 7, categoryId: 1, categoryName: 'Automotive & Vehicles', name: 'Vehicle Parts' },
  { id: 4, categoryId: 2, categoryName: 'Home & Living Services', name: 'Room Cleaning' },
  { id: 9, categoryId: 2, categoryName: 'Home & Living Services', name: 'Home Maintenance' },
  { id: 10, categoryId: 2, categoryName: 'Home & Living Services', name: 'Bathroom Wash' },
  { id: 11, categoryId: 2, categoryName: 'Home & Living Services', name: 'Kitchen Wash' },
  { id: 12, categoryId: 2, categoryName: 'Home & Living Services', name: 'Deep Cleaning' },
  { id: 13, categoryId: 2, categoryName: 'Home & Living Services', name: 'Room Decor' },
  { id: 14, categoryId: 2, categoryName: 'Home & Living Services', name: 'AC Service' },
];

/**
 * Fetch available service subcategories from backend catalog (falls back cleanly if offline)
 */
export async function fetchSubcategoriesApi(): Promise<ProviderSubcategoryItem[]> {
  try {
    const res = await fetch(`${API_BASE_URL}/categories.php?action=overview`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const json = await res.json();
      const rawSubs = json?.data?.subcategories;
      if (json?.success && Array.isArray(rawSubs) && rawSubs.length > 0) {
        const seen = new Set<string>();
        const parsed: ProviderSubcategoryItem[] = [];
        for (const row of rawSubs) {
          const id = Number(row.subcategory_id ?? row.id ?? 0);
          const name = String(row.subcategory_name ?? row.name ?? '').trim();
          if (!id || !name) continue;
          const dedupeKey = `${id}:${name.toLowerCase()}`;
          if (seen.has(dedupeKey)) continue;
          seen.add(dedupeKey);
          parsed.push({
            id,
            categoryId: Number(row.category_id ?? 0) || undefined,
            categoryName: row.category_name ? String(row.category_name).trim() : undefined,
            name,
            iconClass: row.icon_class ? String(row.icon_class).trim() : undefined,
          });
        }
        if (parsed.length > 0) {
          return parsed;
        }
      }
    }
  } catch (e) {
    console.log('[Provider API] Error fetching subcategories:', e);
  }
  return DEFAULT_SUBCATEGORIES;
}

/**
 * Create a new service for the provider in serveasy-services
 */
export async function createProviderServiceApi(
  providerId: number,
  serviceData: {
    name: string;
    subcategory_id?: number;
    subcategory_name?: string;
    description?: string;
    works_list?: string | string[];
    service_mode?: ServiceModeValue;
    vehicle_types?: string[];
    trade_variants?: { trade: string; price?: number }[];
    service_range_km?: number;
    addons?: ServiceAddonItem[];
    image_url?: string;
    base_price: number;
    duration_minutes?: number;
  }
): Promise<{ success: boolean; message: string; service?: any }> {
  if (!providerId) return { success: false, message: 'Provider ID required' };
  try {
    const authHeaders = await getAuthHeaders(providerId);
    authHeaders['Content-Type'] = 'application/json';
    const res = await fetch(`${API_BASE_URL}/services.php`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        provider_id: providerId,
        subcategory_id: serviceData.subcategory_id || undefined,
        subcategory_name: serviceData.subcategory_name || undefined,
        name: serviceData.name,
        description: serviceData.description || undefined,
        works_list: serviceData.works_list || undefined,
        service_mode: serviceData.service_mode || 'offline',
        vehicle_types: serviceData.vehicle_types || undefined,
        trade_variants: serviceData.trade_variants || undefined,
        service_range_km: serviceData.service_range_km ?? 10,
        addons: serviceData.addons || undefined,
        image_url: serviceData.image_url || undefined,
        base_price: serviceData.base_price,
        duration_minutes: serviceData.duration_minutes || 60,
      }),
    });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.success) {
      return { success: true, message: json?.message || 'Service submitted for Admin approval!', service: json?.data };
    }
    return { success: false, message: json?.message || 'Failed to create service' };
  } catch (e) {
    return { success: false, message: 'Network error creating service' };
  }
}

/**
 * Update an existing service in serveasy-services
 */
export async function updateProviderServiceApi(
  serviceId: number,
  providerId: number,
  serviceData: {
    name: string;
    subcategory_id?: number;
    subcategory_name?: string;
    description?: string;
    works_list?: string | string[];
    service_mode?: ServiceModeValue;
    vehicle_types?: string[];
    trade_variants?: { trade: string; price?: number }[];
    service_range_km?: number;
    addons?: ServiceAddonItem[];
    image_url?: string;
    base_price: number;
    duration_minutes: number;
    is_active: number;
  }
): Promise<{ success: boolean; message: string }> {
  if (!providerId || !serviceId) return { success: false, message: 'Service ID and Provider ID required' };
  try {
    const authHeaders = await getAuthHeaders(providerId);
    authHeaders['Content-Type'] = 'application/json';
    const res = await fetch(`${API_BASE_URL}/services.php`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({
        id: serviceId,
        provider_id: providerId,
        name: serviceData.name,
        subcategory_id: serviceData.subcategory_id || undefined,
        subcategory_name: serviceData.subcategory_name || undefined,
        description: serviceData.description ?? undefined,
        works_list: serviceData.works_list ?? undefined,
        service_mode: serviceData.service_mode || undefined,
        vehicle_types: serviceData.vehicle_types !== undefined ? serviceData.vehicle_types : undefined,
        trade_variants: serviceData.trade_variants !== undefined ? serviceData.trade_variants : undefined,
        service_range_km: serviceData.service_range_km ?? undefined,
        addons: serviceData.addons ?? undefined,
        image_url: serviceData.image_url || undefined,
        base_price: serviceData.base_price,
        duration_minutes: serviceData.duration_minutes,
        is_active: serviceData.is_active,
      }),
    });
    const json = await res.json().catch(() => null);
    if (res.ok && (json?.success || json?.status === 'success')) {
      return { success: true, message: json?.message || 'Service updated successfully!' };
    }
    return { success: false, message: json?.message || 'Failed to update service' };
  } catch (e) {
    return { success: false, message: 'Network error updating service' };
  }
}

/**
 * Delete a service (pending, rejected, or approved without active bookings) from serveasy-services
 */
export async function deleteProviderServiceApi(
  serviceId: number,
  providerId: number
): Promise<{ success: boolean; message: string }> {
  if (!providerId || !serviceId) return { success: false, message: 'Service ID and Provider ID required' };
  try {
    const authHeaders = await getAuthHeaders(providerId);
    authHeaders['Content-Type'] = 'application/json';
    const res = await fetch(`${API_BASE_URL}/services.php?id=${serviceId}&provider_id=${providerId}`, {
      method: 'DELETE',
      headers: authHeaders,
      body: JSON.stringify({
        action: 'delete',
        id: serviceId,
        provider_id: providerId,
      }),
    });
    const json = await res.json().catch(() => null);
    if (res.ok && (json?.success || json?.status === 'success')) {
      return { success: true, message: json?.message || 'Service deleted successfully!' };
    }
    return { success: false, message: json?.message || 'Failed to delete service' };
  } catch (e) {
    return { success: false, message: 'Network error deleting service' };
  }
}

let cachedOtpConfig: OtpConfig | null = null;

/**
 * Fetch global OTP configuration managed by Super Admin
 */
export async function fetchOtpConfigApi(): Promise<OtpConfig | null> {
  if (!API_BASE_URL) return null;
  if (cachedOtpConfig) return cachedOtpConfig;
  try {
    const res = await fetch(`${API_BASE_URL}/platform-settings.php?action=get_otp_config`, {
      method: 'GET',
      headers: { 'Accept': 'application/json' },
    });
    if (res.ok) {
      const json = await res.json();
      const data = json?.data || (json?.success ? json : null);
      if (data && (json?.status === 'success' || json?.success || data?.mode)) {
        cachedOtpConfig = (json.data || data) as OtpConfig;
        return cachedOtpConfig;
      }
    }
  } catch (e) {
    console.log('[Provider API] Error fetching OTP config:', e);
  }
  return null;
}

/**
 * Send OTP for Provider Login (dealer-auth-api.php)
 */
export async function sendProviderOtpApi(
  identity: string,
  signal?: AbortSignal
): Promise<{ success: boolean; message: string; otp?: string; attempt?: number; max_attempts?: number }> {
  if (!API_BASE_URL) {
    return { success: false, message: 'Failed to connect with server' };
  }
  try {
    const res = await fetch(`${API_BASE_URL}/dealer-auth-api.php`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Accept': 'application/json',
      },
      body: `action=send_otp&identity=${encodeURIComponent(identity.trim())}`,
      signal,
    });

    if (res.ok) {
      const json = await res.json();
      if (json.status === 'success') {
        return {
          success: true,
          message: json.message || 'OTP sent successfully',
          otp: json.otp,
          attempt: json.attempt,
          max_attempts: json.max_attempts,
        };
      }
      return { success: false, message: json.message || 'Failed to send OTP' };
    }
    return { success: false, message: 'Failed to connect with server' };
  } catch (e: any) {
    if (e?.name === 'AbortError' || signal?.aborted) {
      return { success: false, message: 'Request cancelled.' };
    }
    console.log('[Provider API] Send OTP error:', e);
    return { success: false, message: 'Failed to connect with server' };
  }
}

/**
 * Verify OTP for Provider Login (dealer-auth-api.php)
 */
export async function verifyProviderOtpApi(
  identity: string,
  otp: string,
  signal?: AbortSignal
): Promise<{ success: boolean; message: string; user?: ProviderUser; access_token?: string }> {
  if (!API_BASE_URL) {
    return { success: false, message: 'Failed to connect with server' };
  }
  try {
    const res = await fetch(`${API_BASE_URL}/dealer-auth-api.php`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Accept': 'application/json',
      },
      body: `action=verify_otp&identity=${encodeURIComponent(identity.trim())}&otp=${encodeURIComponent(otp.trim())}`,
      signal,
    });

    if (res.ok) {
      const json = await res.json();
      if (json.status === 'success') {
        const fullUser: ProviderUser | undefined = json.user
          ? {
              ...json.user,
              access_token: json.access_token || undefined,
            }
          : undefined;
        return {
          success: true,
          message: json.message || 'Login successful',
          user: fullUser,
          access_token: json.access_token,
        };
      }
      return { success: false, message: json.message || 'Invalid verification code' };
    }
    return { success: false, message: 'Failed to connect with server' };
  } catch (e: any) {
    if (e?.name === 'AbortError' || signal?.aborted) {
      return { success: false, message: 'Request cancelled.' };
    }
    console.log('[Provider API] Verify OTP error:', e);
    return { success: false, message: 'Failed to connect with server' };
  }
}

/**
 * Fetch Provider Account Profile strictly matching Service Provider index.php
 */
export async function fetchProviderProfileApi(providerId: number): Promise<ProviderProfileData | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/dealer-auth-api.php?action=get_profile&provider_id=${providerId}`, {
      headers: {
        'Accept': 'application/json',
        'X-Provider-Id': String(providerId),
      },
    });

    if (res.ok) {
      const json = await res.json();
      if (json.status === 'success' && json.data) {
        return json.data as ProviderProfileData;
      }
    }
  } catch (e) {
    console.log('[Provider API] Error fetching provider profile:', e);
  }
  return null;
}

/**
 * Toggle or Set Provider On/Off Duty Status (serveasy-providers.is_active)
 */
export async function toggleProviderDutyApi(
  providerId: number,
  isOnDuty: boolean
): Promise<{ success: boolean; is_active?: number; is_on_duty?: boolean; message?: string }> {
  try {
    const activeVal = isOnDuty ? 1 : 0;
    const url = `${API_BASE_URL}/dealer-auth-api.php?action=set_duty_status&provider_id=${providerId}&is_active=${activeVal}&is_on_duty=${isOnDuty}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'X-Provider-Id': String(providerId),
      },
      body: JSON.stringify({
        action: 'set_duty_status',
        provider_id: providerId,
        is_active: activeVal,
        is_on_duty: isOnDuty,
      }),
    });

    if (res.ok) {
      const json = await res.json();
      return {
        success: json.status === 'success',
        is_active: json.is_active,
        is_on_duty: json.is_on_duty,
        message: json.message,
      };
    }
  } catch (err: any) {
    console.warn('[Duty Toggle] Error updating duty status in serveasy-providers:', err);
  }
  return { success: false };
}

/**
 * Save Provider Profile details matching Service Provider portal
 */
export async function saveProviderProfileApi(
  providerId: number,
  data: {
    full_name: string;
    company_name?: string;
    email: string;
    phone: string;
    location_address?: string;
    landmark?: string;
    pincode?: string;
    service_range_km?: number;
    latitude?: string;
    longitude?: string;
    avatar_url?: string;
    alt_phone_number?: string;
    other_address?: string;
    whatsapp_number?: string;
    gender?: string;
    dob?: string;
    age?: number | string;
    permanent_address?: string;
    city?: string;
    state?: string;
    country?: string;
    languages_spoken?: string;
    about_me?: string;
    years_of_experience?: number | string;
    preferred_work_type?: string;
    working_hours?: string;
    available_from?: string;
    expected_salary?: number | string;
    hourly_rate?: number | string;
    daily_rate?: number | string;
    monthly_rate?: number | string;
    service_description?: string;
    company_badge?: 'company' | 'shop';
    badge?: 'owner' | 'staff';
  }
): Promise<{ success: boolean; message: string; progress?: ProfileProgress }> {
  try {
    const res = await fetch(`${API_BASE_URL}/dealer-auth-api.php`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'X-Provider-Id': String(providerId),
      },
      body: JSON.stringify({
        action: 'save_profile',
        provider_id: providerId,
        ...data,
      }),
    });

    if (res.ok) {
      const json = await res.json();
      if (json.status === 'success') {
        return {
          success: true,
          message: json.message || 'Profile saved successfully!',
          progress: json.progress,
        };
      }
      return { success: false, message: json.message || 'Failed to save profile' };
    }
  } catch (e) {
    console.log('[Provider API] Error saving provider profile:', e);
  }
  return { success: false, message: 'Network error saving profile' };
}

/**
 * Update Provider Avatar URL in database
 */
export async function updateProviderAvatarApi(
  providerId: number,
  avatarUrl: string
): Promise<{ success: boolean; message: string; avatar_url?: string; progress?: ProfileProgress }> {
  try {
    // 1. Direct update_avatar action
    const res = await fetch(`${API_BASE_URL}/dealer-auth-api.php`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'X-Provider-Id': String(providerId),
      },
      body: JSON.stringify({
        action: 'update_avatar',
        provider_id: providerId,
        avatar_url: avatarUrl,
      }),
    });

    if (res.ok) {
      const json = await res.json();
      if (json.status === 'success') {
        return {
          success: true,
          message: json.message || 'Avatar updated successfully!',
          avatar_url: json.avatar_url,
          progress: json.progress,
        };
      }
    }

    // 2. High-compatibility fallback via save_profile (guaranteed support across remote server versions)
    const fallbackRes = await fetch(`${API_BASE_URL}/dealer-auth-api.php`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'X-Provider-Id': String(providerId),
      },
      body: JSON.stringify({
        action: 'save_profile',
        provider_id: providerId,
        avatar_url: avatarUrl,
      }),
    });

    if (fallbackRes.ok) {
      const fbJson = await fallbackRes.json();
      if (fbJson.status === 'success') {
        return {
          success: true,
          message: 'Avatar updated successfully!',
          avatar_url: avatarUrl,
          progress: fbJson.progress,
        };
      }
    }
  } catch (e) {
    console.log('[Provider API] Error updating avatar:', e);
  }
  return { success: false, message: 'Network error updating avatar' };
}

/**
 * Submit Government ID Proof Document (Aadhaar, PAN, Voter ID, etc.)
 */
export async function submitProviderKycApi(
  providerId: number,
  data: {
    id_type: string;
    id_number: string;
    id_front_image: string;
    id_back_image?: string;
  }
): Promise<{ success: boolean; message: string; progress?: ProfileProgress }> {
  try {
    const res = await fetch(`${API_BASE_URL}/dealer-auth-api.php`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'X-Provider-Id': String(providerId),
      },
      body: JSON.stringify({
        action: 'submit_kyc_document',
        provider_id: providerId,
        ...data,
      }),
    });

    if (res.ok) {
      const json = await res.json();
      if (json.status === 'success') {
        return {
          success: true,
          message: json.message || 'ID Proof submitted successfully!',
          progress: json.progress,
        };
      }
      return { success: false, message: json.message || 'Failed to submit ID Proof' };
    }
  } catch (e) {
    console.log('[Provider API] Error submitting KYC ID proof:', e);
  }
  return { success: false, message: 'Network error submitting ID Proof' };
}

/**
 * Submit Real Native Camera Live Verification Selfie
 */
export async function submitProviderLiveSelfieApi(
  providerId: number,
  selfieUrl: string
): Promise<{ success: boolean; message: string; selfie_url?: string; progress?: ProfileProgress }> {
  try {
    const res = await fetch(`${API_BASE_URL}/dealer-auth-api.php`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'X-Provider-Id': String(providerId),
      },
      body: JSON.stringify({
        action: 'submit_live_selfie',
        provider_id: providerId,
        selfie_url: selfieUrl,
      }),
    });

    if (res.ok) {
      const json = await res.json();
      if (json.status === 'success') {
        return {
          success: true,
          message: json.message || 'Live Selfie verified and submitted!',
          selfie_url: json.selfie_url,
          progress: json.progress,
        };
      }
      return { success: false, message: json.message || 'Failed to submit Live Selfie' };
    }
  } catch (e) {
    console.log('[Provider API] Error submitting Live Selfie:', e);
  }
  return { success: false, message: 'Network error submitting Live Selfie' };
}

/**
 * Submit Complete 5-Step Provider ID Verification in ONE Single Server Request
 * Uses compact compressed base64 JSON payload (immune to Android FormData multi-file failures) with URL reuse support.
 */
export async function submitFullProviderVerificationApi(
  providerId: number,
  data: {
    full_name?: string;
    gender?: string;
    dob?: string;
    age?: string | number;
    whatsapp_number?: string;
    phone: string;
    alt_phone_number?: string;
    email: string;
    location_address: string;
    other_address?: string;
    landmark?: string;
    pincode?: string;
    latitude?: number;
    longitude?: number;
    id_type: string;
    id_number: string;
    id_front_uri: string;
    id_front_base64?: string | null;
    id_back_uri?: string | null;
    id_back_base64?: string | null;
    selfie_uri: string;
    selfie_base64?: string | null;
  }
): Promise<{
  success: boolean;
  message: string;
  verified_status?: string;
  selfie_url?: string;
  progress?: ProfileProgress;
}> {
  if (!providerId) {
    return { success: false, message: 'Provider ID is required' };
  }

  const resolveImageAsUrlOrDataUri = async (
    uri: string | null | undefined,
    precomputedB64: string | null | undefined
  ): Promise<string> => {
    const cleanB64 = (precomputedB64 || '').trim();
    if (cleanB64) {
      return cleanB64.startsWith('data:image/') ? cleanB64 : `data:image/jpeg;base64,${cleanB64}`;
    }
    const cleanUri = (uri || '').trim();
    if (!cleanUri) return '';
    if (/^https?:\/\//i.test(cleanUri) || cleanUri.startsWith('data:image/')) {
      return cleanUri;
    }
    if (Platform.OS === 'web') {
      const r = await fetch(cleanUri);
      const blob = await r.blob();
      const b64: string = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read selected image'));
        reader.readAsDataURL(blob);
      });
      return b64;
    }
    if (FileSystem.readAsStringAsync) {
      const encodingOpt = (FileSystem as any).EncodingType?.Base64 || 'base64';
      const rawB64 = await FileSystem.readAsStringAsync(cleanUri, { encoding: encodingOpt });
      const rawExt = cleanUri.split('.').pop()?.split('?')[0]?.toLowerCase() || 'jpg';
      const mime = rawExt === 'png' ? 'image/png' : rawExt === 'webp' ? 'image/webp' : 'image/jpeg';
      return `data:${mime};base64,${rawB64}`;
    }
    return '';
  };

  try {
    const [frontPayload, backPayload, selfiePayload] = await Promise.all([
      resolveImageAsUrlOrDataUri(data.id_front_uri, data.id_front_base64),
      data.id_back_uri ? resolveImageAsUrlOrDataUri(data.id_back_uri, data.id_back_base64) : Promise.resolve(''),
      resolveImageAsUrlOrDataUri(data.selfie_uri, data.selfie_base64),
    ]);

    if (!frontPayload) {
      return { success: false, message: 'Could not read Government ID front photo. Please reselect it.' };
    }
    if (!selfiePayload) {
      return { success: false, message: 'Could not read live selfie photo. Please retake it.' };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);

    const payload: Record<string, any> = {
      action: 'submit_full_verification',
      provider_id: providerId,
      full_name: data.full_name?.trim() || '',
      gender: data.gender?.trim() || '',
      dob: data.dob?.trim() || '',
      age: data.age !== undefined && String(data.age).trim() !== '' ? String(data.age).trim() : '',
      whatsapp_number: data.whatsapp_number?.trim() || '',
      phone: data.phone.trim(),
      alt_phone_number: data.alt_phone_number?.trim() || '',
      email: data.email.trim(),
      location_address: data.location_address.trim(),
      other_address: data.other_address?.trim() || '',
      landmark: data.landmark?.trim() || '',
      pincode: data.pincode?.trim() || '',
      id_type: data.id_type,
      id_number: data.id_number.trim(),
    };
    if (typeof data.latitude === 'number' && Number.isFinite(data.latitude)) {
      payload.latitude = data.latitude;
    }
    if (typeof data.longitude === 'number' && Number.isFinite(data.longitude)) {
      payload.longitude = data.longitude;
    }

    if (frontPayload.startsWith('data:image/')) {
      payload.id_front_base64 = frontPayload;
    } else {
      payload.id_front_image_url = frontPayload;
    }
    if (backPayload) {
      if (backPayload.startsWith('data:image/')) {
        payload.id_back_base64 = backPayload;
      } else {
        payload.id_back_image_url = backPayload;
      }
    }
    if (selfiePayload.startsWith('data:image/')) {
      payload.selfie_base64 = selfiePayload;
    } else {
      payload.selfie_image_url = selfiePayload;
    }

    const res = await fetch(`${API_BASE_URL}/dealer-auth-api.php?action=submit_full_verification`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Provider-Id': String(providerId),
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timer);

    const rawText = await res.text();
    let json: any = null;
    try {
      json = JSON.parse(rawText.replace(/^\uFEFF/, '').trim());
    } catch (_) {
      json = null;
    }

    if (res.ok && json?.status === 'success') {
      return {
        success: true,
        message: json.message || 'Verification submitted successfully!',
        verified_status: json.verified_status,
        selfie_url: json.selfie_url,
        progress: json.progress,
      };
    }
    return {
      success: false,
      message: json?.message || `Submission failed (HTTP ${res.status})`,
    };
  } catch (e: any) {
    console.log('[Provider API] Error submitting full verification:', e);
    const reason = e?.name === 'AbortError'
      ? 'Request timed out. Please try with smaller photos or check your internet.'
      : (e?.message ? `Network error: ${e.message}` : 'Network error while submitting full verification.');
    return { success: false, message: reason };
  }
}

/**
 * Save Provider Linked Bank Account details
 */
export async function saveProviderBankAccountApi(
  providerId: number,
  data: ProviderBankAccount
): Promise<{ success: boolean; message: string }> {
  try {
    const res = await fetch(`${API_BASE_URL}/dealer-auth-api.php`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'X-Provider-Id': String(providerId),
      },
      body: JSON.stringify({
        action: 'save_bank_account',
        provider_id: providerId,
        ...data,
      }),
    });

    if (res.ok) {
      const json = await res.json();
      if (json.status === 'success') {
        return { success: true, message: json.message || 'Bank account details saved successfully!' };
      }
      return { success: false, message: json.message || 'Failed to save bank account' };
    }
  } catch (e) {
    console.log('[Provider API] Error saving bank account:', e);
  }
  return { success: false, message: 'Network error saving bank account' };
}

/**
 * Register Shop or Company for Provider
 */
export async function registerCompanyApi(
  providerId: number,
  companyName: string,
  companyBadge: 'company' | 'shop' = 'company'
): Promise<{ success: boolean; message: string; company_name?: string; company_badge?: 'company' | 'shop' }> {
  try {
    const res = await fetch(`${API_BASE_URL}/dealer-auth-api.php`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'X-Provider-Id': String(providerId),
      },
      body: JSON.stringify({
        action: 'register_company',
        provider_id: providerId,
        company_name: companyName.trim(),
        badge: companyBadge,
        company_badge: companyBadge,
      }),
    });

    if (res.ok) {
      const json = await res.json();
      if (json.status === 'success') {
        return {
          success: true,
          message: json.message || `${companyBadge === 'shop' ? 'Shop' : 'Company'} registered successfully!`,
          company_name: json.company_name,
          company_badge: json.company_badge || companyBadge,
        };
      }
      return { success: false, message: json.message || 'Failed to register business' };
    }
  } catch (e) {
    console.log('[Provider API] Error registering shop/company:', e);
  }
  return { success: false, message: 'Network error registering business' };
}

/**
 * Add Branch Location for Provider
 */
export async function addBranchApi(
  providerId: number,
  branchData: {
    branch_name: string;
    phone?: string;
    address?: string;
    landmark?: string;
    pincode?: string;
  }
): Promise<{ success: boolean; message: string }> {
  try {
    const res = await fetch(`${API_BASE_URL}/dealer-auth-api.php`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'X-Provider-Id': String(providerId),
      },
      body: JSON.stringify({
        action: 'add_branch',
        provider_id: providerId,
        ...branchData,
      }),
    });

    if (res.ok) {
      const json = await res.json();
      if (json.status === 'success') {
        return { success: true, message: json.message || 'Branch added successfully!' };
      }
      return { success: false, message: json.message || 'Failed to add branch' };
    }
  } catch (e) {
    console.log('[Provider API] Error adding branch:', e);
  }
  return { success: false, message: 'Network error adding branch' };
}

// ─── AsyncStorage Helpers for Persistent Provider Login ──────────────────────
const STORAGE_KEY_PROVIDER = '@serveasy_provider_user';

export async function getStoredProviderUser(): Promise<ProviderUser | null> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY_PROVIDER);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (e) {
    console.log('[Provider API] Error reading stored provider user:', e);
  }
  return null;
}

export async function storeProviderUser(user: ProviderUser): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY_PROVIDER, JSON.stringify(user));
  } catch (e) {
    console.log('[Provider API] Error storing provider user:', e);
  }
}

export async function clearStoredProviderUser(): Promise<void> {
  try {
    await AsyncStorage.removeItem(STORAGE_KEY_PROVIDER);
  } catch (e) {
    console.log('[Provider API] Error clearing provider user:', e);
  }
}

// ─── Live GPS Location Streaming & Retrieval ─────────────────────────────────
export interface ProviderLiveLocationPayload {
  provider_id: number;
  booking_id?: number;
  latitude: number;
  longitude: number;
  heading?: number;
  speed?: number;
  accuracy?: number;
  status?: string;
}

export async function updateProviderLiveLocationApi(
  payload: ProviderLiveLocationPayload
): Promise<{ success: boolean; message: string; data?: any }> {
  try {
    const res = await fetch(`${API_BASE_URL}/provider-location.php`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'X-Provider-Id': String(payload.provider_id),
      },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const json = await res.json();
      if (json.status === 'success' || json.success) {
        return { success: true, message: json.message || 'Location updated', data: json.data };
      }
      return { success: false, message: json.message || 'Failed to update location' };
    }
  } catch (e) {
    console.log('[Provider API] Error updating live location:', e);
  }
  return { success: false, message: 'Network error updating location' };
}

export async function fetchProviderLiveLocationApi(
  providerId?: number,
  bookingId?: number
): Promise<{ success: boolean; data?: any; message?: string }> {
  try {
    const params = new URLSearchParams();
    if (providerId) params.append('provider_id', String(providerId));
    if (bookingId) params.append('booking_id', String(bookingId));
    const res = await fetch(`${API_BASE_URL}/provider-location.php?${params.toString()}`, {
      headers: { 'Accept': 'application/json' },
    });
    if (res.ok) {
      const json = await res.json();
      if (json.status === 'success' || json.success) {
        return { success: true, data: json.data };
      }
      return { success: false, message: json.message || 'Failed to fetch location' };
    }
  } catch (e) {
    console.log('[Provider API] Error fetching live location:', e);
  }
  return { success: false, message: 'Network error fetching location' };
}

/**
 * Persist the device's Expo push token so incoming bookings wake closed/backgrounded phones.
 */
async function postProviderPushTokenAction(
  providerId: number,
  action: 'save_push_token' | 'clear_push_token',
  expoPushToken?: string
): Promise<boolean> {
  if (!providerId) return false;
  if (action === 'save_push_token' && !expoPushToken) return false;
  try {
    const formData = new URLSearchParams();
    formData.append('action', action);
    formData.append('provider_id', String(providerId));
    if (expoPushToken) {
      formData.append('expo_push_token', expoPushToken);
    }

    const authHeaders = await getAuthHeaders(providerId);
    const res = await fetch(`${API_BASE_URL}/dealer-auth-api.php`, {
      method: 'POST',
      headers: {
        ...authHeaders,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: formData.toString(),
    });
    if (res.ok) {
      const json = await res.json();
      return json.status === 'success';
    }
  } catch (e) {
    console.log(`[Provider API] Error in ${action}:`, e);
  }
  return false;
}

export async function saveProviderPushTokenApi(
  providerId: number,
  expoPushToken: string
): Promise<boolean> {
  return postProviderPushTokenAction(providerId, 'save_push_token', expoPushToken);
}

export async function clearProviderPushTokenApi(providerId: number): Promise<boolean> {
  return postProviderPushTokenAction(providerId, 'clear_push_token');
}


