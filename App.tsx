import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  StatusBar,
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Modal,
  Dimensions,
  Image,
  Platform,
  StyleProp,
  ViewStyle,
  RefreshControl,
  ActivityIndicator,
  Linking,
  Animated,
  Vibration,
  AppState,
  Alert,
  NativeModules,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import * as Updates from 'expo-updates';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Import our custom reusable components
import { GlassCard } from './src/components/GlassCard';
import { KeyboardView, useKeyboardVisible } from './src/components/KeyboardView';
import { Splash } from './src/components/Splash';
import { ProviderAuthModal } from './src/components/ProviderAuthModal';
import { RingtoneSettingsModal } from './src/components/RingtoneSettingsModal';
import { RingtoneService } from './src/services/RingtoneService';
import { NotificationService } from './src/services/NotificationService';
import { GreetingWeatherCard } from './src/components/GreetingWeatherCard';
import { ProudMadeInIndiaFooter } from './src/components/ProudMadeInIndiaFooter';
import { EarningsAnalyseSection } from './src/components/EarningsAnalyseSection';
import { PromoBannerCarousel } from './src/components/PromoBannerCarousel';
import { WhyPartnerCarousel } from './src/components/WhyPartnerCarousel';
import { IdApprovalModal } from './src/components/IdApprovalModal';
import { ProviderNotificationsSection } from './src/components/ProviderNotificationsSection';
import { getServiceIcon } from './src/services/serviceIcons';
import {
  ProviderBooking,
  ProviderServiceItem,
  ServiceModeValue,
  VEHICLE_CATEGORY_OPTIONS,
  ServiceAddonItem,
  ProviderUser,
  ProviderProfileData,
  ProviderBankAccount,
  ProviderBranchItem,
  ProviderStats,
  ProviderSubcategoryItem,
  DEFAULT_SUBCATEGORIES,
  fetchProviderBookingsApi,
  fetchProviderServicesApi,
  fetchProviderStatsApi,
  fetchSubcategoriesApi,
  updateProviderBookingStatusApi,
  pollProviderLiveEventsApi,
  fetchProviderProfileApi,
  saveProviderProfileApi,
  saveProviderBankAccountApi,
  registerCompanyApi,
  addBranchApi,
  getStoredProviderUser,
  storeProviderUser,
  clearStoredProviderUser,
  LiveProviderEvent,
  markBookingPaidApi,
  payProviderServiceChargeApi,
  getProviderServiceChargesApi,
  createProviderServiceApi,
  updateProviderServiceApi,
  deleteProviderServiceApi,
  updateProviderLiveLocationApi,
  fetchProviderLiveLocationApi,
  updateProviderAvatarApi,
  submitProviderKycApi,
  submitProviderLiveSelfieApi,
  submitFullProviderVerificationApi,
  toggleProviderDutyApi,
} from './src/services/api';
import {
  uploadProviderAvatarToScalePixel,
  uploadProviderDocToScalePixel,
  uploadProviderGalleryPhotoToScalePixel,
  uploadProviderServiceImageToMediaServer,
} from './src/services/scalePixelService';
import { reverseGeocodeCoords, acquireDeviceLocation, getGoogleMapTileUrl, DoorstepAddressResult } from './src/services/locationHelper';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

interface ServiceFormDraft {
  name: string;
  description: string;
  worksListText: string;
  subcategory: string;
  subcategoryId?: number;
  serviceMode: ServiceModeValue;
  vehicleTypes: string[];
  tradeVariants: { trade: string; price?: string }[];
  rate: string;
  duration: string;
  rangeKm: number;
  addons: ServiceAddonItem[];
  localImageUri: string;
  existingImageUrl?: string | null;
}

const HOME_TRADE_OPTIONS = [
  { key: 'Plumbing', icon: 'pipe-wrench' as const },
  { key: 'Electrical', icon: 'lightning-bolt' as const },
  { key: 'Carpentry', icon: 'hammer' as const },
  { key: 'Wall Fix', icon: 'format-paint' as const },
  { key: 'General', icon: 'wrench-outline' as const },
];

const isHomeMaintenanceSelection = (name: string, subName: string, subId?: number): boolean => {
  if (subId === 9) return true;
  const combo = `${name || ''} ${subName || ''}`.toLowerCase();
  return combo.includes('home maintenance') || combo.includes('home-maintenance');
};

const createEmptyServiceDraft = (): ServiceFormDraft => ({
  name: '',
  description: '',
  worksListText: '',
  subcategory: '',
  subcategoryId: undefined,
  serviceMode: 'offline',
  vehicleTypes: [],
  tradeVariants: [],
  rate: '',
  duration: '60',
  rangeKm: 10,
  addons: [],
  localImageUri: '',
  existingImageUrl: null,
});

const isWashServiceSelection = (name: string, subName: string, subId?: number): boolean => {
  const n = (name || '').toLowerCase();
  const s = (subName || '').toLowerCase();
  return (
    subId === 1 ||
    subId === 2 ||
    subId === 41 ||
    s.includes('bike wash') ||
    s.includes('car wash') ||
    s.includes('wash') ||
    n.includes('wash')
  );
};

const isPartsServiceSelection = (name: string, subName: string, subId?: number): boolean => {
  const n = (name || '').toLowerCase();
  const s = (subName || '').toLowerCase();
  return (
    subId === 7 ||
    s.includes('vehicle parts') ||
    s.includes('parts') ||
    n.includes('parts')
  );
};

const resolveServiceModeForCategory = (
  mode: ServiceModeValue | undefined,
  name: string,
  subName: string,
  subId?: number
): ServiceModeValue => {
  if (isWashServiceSelection(name, subName, subId)) {
    return 'offline';
  }
  if (isPartsServiceSelection(name, subName, subId)) {
    if (mode === 'doorstep' || mode === 'service_center' || mode === 'both') {
      return mode;
    }
    return 'both';
  }
  return mode === 'online' ? 'online' : 'offline';
};

const formatServiceModeLabel = (mode?: ServiceModeValue): string => {
  if (mode === 'both') return 'Both (Doorstep & At Shop)';
  if (mode === 'doorstep') return 'Doorstep Replacement';
  if (mode === 'service_center') return 'At Shop / Workshop';
  if (mode === 'online') return 'Online';
  return 'Offline';
};

// Android optimization wrapper to bypass expensive BlurView screenshots on Android
interface GlassWrapperProps {
  intensity: number;
  tint: 'light' | 'dark' | 'default';
  style: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

const GlassWrapper: React.FC<GlassWrapperProps> = ({ intensity, tint, style, children }) => {
  if (Platform.OS === 'android') {
    const fallbackBg = tint === 'dark' ? 'rgba(15, 17, 20, 0.88)' : 'rgba(240, 246, 255, 0.90)';
    return <View style={[{ backgroundColor: fallbackBg }, style]}>{children}</View>;
  }
  return (
    <BlurView intensity={intensity} tint={tint} style={style}>
      {children}
    </BlurView>
  );
};

// Responsive check (tablet/large screen vs mobile phone)
const isMobile = SCREEN_WIDTH < 768;

interface ToastNotice {
  id: number;
  title: string;
  message: string;
  type: 'success' | 'info' | 'warning';
  actionTab?: 'dashboard' | 'services' | 'bookings' | 'wallet' | 'profile' | 'verification' | 'earnings' | 'alerts';
  isLiveBooking?: boolean;
  bookingId?: number;
}

interface CustomAlertButton {
  text?: string;
  onPress?: () => void;
  style?: 'default' | 'cancel' | 'destructive';
}

interface CustomAlertData {
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'danger' | 'start';
  icon: string;
  iconColor: string;
  buttons: CustomAlertButton[];
}

function ProviderAppContent() {
  const insets = useSafeAreaInsets();
  // Splash Screen Visibility State
  const [showSplash, setShowSplash] = useState(true);

  // Authentication State
  const [providerUser, setProviderUser] = useState<ProviderUser | null>(null);
  const [authModalVisible, setAuthModalVisible] = useState(false);
  const [logoutModalVisible, setLogoutModalVisible] = useState(false);

  // Theme Toggle: 'dark' (Pure Dark Theme) or 'light' (Bright Blue & White Theme)
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const isKeyboardVisible = useKeyboardVisible();

  // Sidebar state: collapsed or expanded (only used on tablet/desktop)
  const [sidebarExpanded, setSidebarExpanded] = useState(true);

  // Active navigation section: 'dashboard', 'services', 'bookings', 'wallet', 'profile', 'verification', 'earnings', 'alerts'
  const [activeSection, setActiveSection] = useState<'dashboard' | 'services' | 'bookings' | 'wallet' | 'profile' | 'verification' | 'earnings' | 'alerts'>('dashboard');

  // Mobile Right Sidebar Drawer State & Smooth Slide Animation
  const [rightSidebarVisible, setRightSidebarVisible] = useState(false);
  const drawerSlideAnim = useRef(new Animated.Value(SCREEN_WIDTH)).current;

  useEffect(() => {
    if (rightSidebarVisible) {
      Animated.spring(drawerSlideAnim, {
        toValue: 0,
        useNativeDriver: true,
        damping: 24,
        mass: 0.8,
        stiffness: 180,
      }).start();
    } else {
      Animated.timing(drawerSlideAnim, {
        toValue: SCREEN_WIDTH,
        duration: 200,
        useNativeDriver: true,
      }).start();
    }
  }, [rightSidebarVisible]);

  // OTA Update check helper callable on mount, pull-to-refresh, or manually by the user
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const checkAndApplyUpdates = useCallback(async (showFeedback = false) => {
    try {
      if (__DEV__) {
        if (showFeedback) Alert.alert('Development Mode', 'OTA updates are disabled in development mode.');
        return;
      }
      if (showFeedback) setIsCheckingUpdate(true);
      const update = await Updates.checkForUpdateAsync();
      if (update.isAvailable) {
        if (showFeedback) {
          Alert.alert('Update Found', 'Downloading the latest ServEasy Provider update...');
        }
        await Updates.fetchUpdateAsync();
        await Updates.reloadAsync();
      } else {
        if (showFeedback) {
          Alert.alert('App Up to Date', 'You are running the latest version of ServEasy Provider.');
        }
      }
    } catch (e: any) {
      console.warn('[Updates] OTA check error:', e);
      if (showFeedback) {
        Alert.alert('Update Check', 'Unable to check for updates at this moment: ' + (e?.message || 'Network error'));
      }
    } finally {
      if (showFeedback) setIsCheckingUpdate(false);
    }
  }, []);

  // Instantly apply the latest OTA update on launch so stale bundles with gray screens are automatically purged
  useEffect(() => {
    checkAndApplyUpdates(false);
  }, [checkAndApplyUpdates]);

  // Smoothly slide out right drawer before setting visible to false
  const closeRightDrawer = () => {
    Animated.timing(drawerSlideAnim, {
      toValue: SCREEN_WIDTH,
      duration: 180,
      useNativeDriver: true,
    }).start(() => {
      setRightSidebarVisible(false);
    });
  };

  // Bookings filter for Bookings Manager tab
  const [bookingFilter, setBookingFilter] = useState<'all' | 'pending' | 'accepted' | 'in_progress' | 'completed' | 'cancelled'>('all');
  const [closedOrderNowTick, setClosedOrderNowTick] = useState<number>(() => Date.now());

  // Live Booking Ringtone & Alert Settings States
  const [ringtoneSettingsModalVisible, setRingtoneSettingsModalVisible] = useState<boolean>(false);
  const activeRingingBookingIdRef = useRef<number | string | null>(null);
  const handledBookingIdsRef = useRef<Set<number>>(new Set());
  const knownBookingIdsRef = useRef<Set<number>>(new Set());
  const mutedBookingIdsRef = useRef<Set<number>>(new Set());
  const hasLoadedInitialBookingsRef = useRef<boolean>(false);
  const providerRoleRef = useRef<'owner' | 'staff'>('owner');
  const loadLiveDataRef = useRef<(isPullRefresh?: boolean, overrideProviderId?: number) => Promise<void>>(async () => {});

  // Provider Online / Off Duty Toggle + Bottom-Slide Confirmation Sheet States
  const [isOnDuty, setIsOnDuty] = useState<boolean>(true);
  const isOnDutyRef = useRef<boolean>(true);
  const [offDutySheetVisible, setOffDutySheetVisible] = useState<boolean>(false);
  const offDutySheetAnim = useRef(new Animated.Value(400)).current;
  const offDutyBackdropAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    isOnDutyRef.current = isOnDuty;
  }, [isOnDuty]);

  // Site Service Charge Dues State
  const [serviceChargeDue, setServiceChargeDue] = useState(0);
  const [walletBalance, setWalletBalance] = useState(0);
  const [showPayDuesModal, setShowPayDuesModal] = useState(false);
  const [isPayingDues, setIsPayingDues] = useState(false);

  // Add / Edit Service Modal state
  const [subcategoriesList, setSubcategoriesList] = useState<ProviderSubcategoryItem[]>(DEFAULT_SUBCATEGORIES);
  const [addServiceModalVisible, setAddServiceModalVisible] = useState(false);
  const [addServiceDraft, setAddServiceDraft] = useState<ServiceFormDraft>(createEmptyServiceDraft);
  const [addSubDropdownOpen, setAddSubDropdownOpen] = useState(false);
  const [addModeDropdownOpen, setAddModeDropdownOpen] = useState(false);
  const [isSavingService, setIsSavingService] = useState(false);
  const [serviceRangeTrackWidth, setServiceRangeTrackWidth] = useState(240);

  // Quick View Modal state
  const [quickViewBooking, setQuickViewBooking] = useState<ProviderBooking | null>(null);
  const [quickViewService, setQuickViewService] = useState<ProviderServiceItem | null>(null);
  const [qrModalBooking, setQrModalBooking] = useState<ProviderBooking | null>(null);

  // Edit Service Modal state
  const [editingService, setEditingService] = useState<ProviderServiceItem | null>(null);
  const [editServiceDraft, setEditServiceDraft] = useState<ServiceFormDraft>(createEmptyServiceDraft);
  const [editSubDropdownOpen, setEditSubDropdownOpen] = useState(false);
  const [editModeDropdownOpen, setEditModeDropdownOpen] = useState(false);
  const [editServiceIsActive, setEditServiceIsActive] = useState(true);

  // Stylish Custom Alert / Confirmation Modal State
  const [customAlert, setCustomAlert] = useState<CustomAlertData | null>(null);

  const showCustomAlert = (
    title: string,
    message?: string,
    buttons?: CustomAlertButton[]
  ) => {
    const lowerTitle = (title || '').toLowerCase();
    const lowerMsg = (message || '').toLowerCase();

    let type: 'info' | 'success' | 'warning' | 'danger' | 'start' = 'info';
    let icon = 'information-outline';
    let iconColor = '#0084FF';

    if (lowerTitle.includes('start') || lowerTitle.includes('begin')) {
      type = 'start';
      icon = 'play-circle-outline';
      iconColor = '#0084FF';
    } else if (
      lowerTitle.includes('decline') ||
      lowerTitle.includes('reject') ||
      lowerTitle.includes('delete') ||
      lowerTitle.includes('cancel') ||
      lowerTitle.includes('failed') ||
      lowerTitle.includes('error')
    ) {
      type = 'danger';
      icon = lowerTitle.includes('delete') ? 'trash-can-outline' : 'close-circle-outline';
      iconColor = '#FF453A';
    } else if (
      lowerTitle.includes('complete') ||
      lowerTitle.includes('completed') ||
      lowerTitle.includes('accepted') ||
      lowerTitle.includes('success') ||
      lowerTitle.includes('saved') ||
      lowerTitle.includes('added') ||
      lowerTitle.includes('registered')
    ) {
      type = 'success';
      icon = 'check-circle-outline';
      iconColor = '#30D158';
    } else if (
      lowerTitle.includes('missing') ||
      lowerTitle.includes('incomplete') ||
      lowerTitle.includes('required') ||
      lowerTitle.includes('sign in')
    ) {
      type = 'warning';
      icon = 'alert-circle-outline';
      iconColor = '#FF9500';
    }

    setCustomAlert({
      title,
      message: message || '',
      type,
      icon,
      iconColor,
      buttons: buttons && buttons.length > 0 ? buttons : [{ text: 'OK', style: 'default' }],
    });
  };

  // Shadow native Alert to use our stylish glassmorphic custom alert dialog
  const Alert = {
    alert: (title: string, message?: string, buttons?: CustomAlertButton[]) => {
      showCustomAlert(title, message, buttons);
    },
  };

  // Toast Notification state for Live Events
  const [liveToast, setLiveToast] = useState<ToastNotice | null>(null);
  const hasShownWelcomeToastRef = useRef(false);
  const profileCompletionSyncRef = useRef<number | null>(null);

  // Live Data States
  const [services, setServices] = useState<ProviderServiceItem[]>([]);
  const [bookings, setBookings] = useState<ProviderBooking[]>([]);
  const [profileData, setProfileData] = useState<ProviderProfileData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [actionInProgressId, setActionInProgressId] = useState<number | null>(null);

  // Profile Form Edit States
  const [formFullName, setFormFullName] = useState('');
  const [isUploadingAvatar, setIsUploadingAvatar] = useState<boolean>(false);
  const [avatarPickerModalVisible, setAvatarPickerModalVisible] = useState<boolean>(false);
  const [localAvatarUrl, setLocalAvatarUrl] = useState<string | null>(null);
  const [formCompanyName, setFormCompanyName] = useState('');
  const [providerRole, setProviderRole] = useState<'owner' | 'staff'>('owner');
  const [companyBadge, setCompanyBadge] = useState<'company' | 'shop'>('company');
  const [assignedServiceIds, setAssignedServiceIds] = useState<number[]>([]);
  const [formEmail, setFormEmail] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [formLandmark, setFormLandmark] = useState('');
  const [formPincode, setFormPincode] = useState('');
  const [formRangeKm, setFormRangeKm] = useState('10');
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // Additional Profile Fields (alt phone and secondary address)
  const [formAltPhone, setFormAltPhone] = useState('');
  const [formOtherAddress, setFormOtherAddress] = useState('');

  // Comprehensive Provider Profile Schema Fields (matching provider_profiles.sql)
  const [formGender, setFormGender] = useState('');
  const [formDob, setFormDob] = useState('');
  const [formAge, setFormAge] = useState('');
  const [formWhatsapp, setFormWhatsapp] = useState('');
  const [formPermanentAddress, setFormPermanentAddress] = useState('');
  const [formCity, setFormCity] = useState('');
  const [formState, setFormState] = useState('');
  const [formCountry, setFormCountry] = useState('India');
  const [formLanguages, setFormLanguages] = useState('');
  const [formAboutMe, setFormAboutMe] = useState('');
  const [formExperience, setFormExperience] = useState('0');
  const [formWorkType, setFormWorkType] = useState('');
  const [formWorkingHours, setFormWorkingHours] = useState('');
  const [formAvailableFrom, setFormAvailableFrom] = useState('');
  const [formHourlyRate, setFormHourlyRate] = useState('');
  const [formDailyRate, setFormDailyRate] = useState('');
  const [formMonthlyRate, setFormMonthlyRate] = useState('');
  const [formExpectedSalary, setFormExpectedSalary] = useState('');
  const [formServiceDesc, setFormServiceDesc] = useState('');

  // Pretty Profile Container Edit Mode ('personal' | 'contact' | 'location' | 'professional' | 'rates' | null)
  const [openProfileSection, setOpenProfileSection] = useState<string | null>(null);
  const toggleProfileSection = (section: string) => {
    setOpenProfileSection((prev) => (prev === section ? null : section));
  };
  const handleCancelProfileEdit = () => {
    if (profileData) {
      setFormFullName(profileData.full_name || providerUser?.first_name || '');
      setFormCompanyName(profileData.company_name || '');
      setShopFormName(profileData.company_name || '');
      setShopFormPhone(profileData.phone || '');
      setShopFormAddress(profileData.location_address || '');
      setShopFormHours(profileData.working_hours || '');
      setShopFormDesc(profileData.service_description || '');
      setShopFormBadge((profileData.company_badge as 'company' | 'shop') || 'shop');
      setProviderRole((profileData.badge as 'owner' | 'staff') || 'owner');
      setCompanyBadge((profileData.company_badge as 'company' | 'shop') || 'company');
      setFormGender(profileData.gender || '');
      setFormDob(profileData.dob || '');
      setFormAge(profileData.age ? String(profileData.age) : '');
      setFormEmail(profileData.email || '');
      setFormPhone(profileData.phone || '');
      setFormAltPhone(profileData.alt_phone_number || '');
      setFormWhatsapp(profileData.whatsapp_number || '');
      setFormAddress(profileData.location_address || '');
      setFormOtherAddress(profileData.other_address || '');
      setFormPermanentAddress(profileData.permanent_address || '');
      setFormLandmark(profileData.landmark || '');
      setFormCity(profileData.city || '');
      setFormState(profileData.state || '');
      setFormCountry(profileData.country || 'India');
      setFormPincode(profileData.pincode || '');
      setFormRangeKm(String(profileData.service_range_km || 10));
      setFormLanguages(profileData.languages_spoken || '');
      setFormAboutMe(profileData.about_me || '');
      setFormExperience(profileData.years_of_experience ? String(profileData.years_of_experience) : '0');
      setFormWorkType(profileData.preferred_work_type || '');
      setFormWorkingHours(profileData.working_hours || '');
      setFormAvailableFrom(profileData.available_from || '');
      setFormHourlyRate(profileData.hourly_rate ? String(profileData.hourly_rate) : '');
      setFormDailyRate(profileData.daily_rate ? String(profileData.daily_rate) : '');
      setFormMonthlyRate(profileData.monthly_rate ? String(profileData.monthly_rate) : '');
      setFormExpectedSalary(profileData.expected_salary ? String(profileData.expected_salary) : '');
      setFormServiceDesc(profileData.service_description || '');
    }
    setOpenProfileSection(null);
  };

  // 5 KYC Verification Pillars & Modals States
  const [phoneModalVisible, setPhoneModalVisible] = useState(false);
  const [emailModalVisible, setEmailModalVisible] = useState(false);
  const [addressModalVisible, setAddressModalVisible] = useState(false);
  const [kycModalVisible, setKycModalVisible] = useState(false);
  const [idApprovalModalVisible, setIdApprovalModalVisible] = useState(false);
  const [kycIdType, setKycIdType] = useState<'aadhaar' | 'pan' | 'voter_id' | 'driving_license' | 'passport'>('aadhaar');
  const [kycIdNumber, setKycIdNumber] = useState('');
  const [kycFrontImage, setKycFrontImage] = useState<string | null>(null);
  const [kycBackImage, setKycBackImage] = useState<string | null>(null);
  const [isUploadingKycFront, setIsUploadingKycFront] = useState(false);
  const [isUploadingKycBack, setIsUploadingKycBack] = useState(false);
  const [isSubmittingKyc, setIsSubmittingKyc] = useState(false);
  const [isCapturingSelfie, setIsCapturingSelfie] = useState(false);
  const [selfieModalVisible, setSelfieModalVisible] = useState(false);

  // Unified 6-Step ID Verification Wizard States (Single Atomic Server Submit)
  const [wizStep, setWizStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [wizForceEdit, setWizForceEdit] = useState(false);
  const [wizInitializedForId, setWizInitializedForId] = useState<number | null>(null);
  const [wizFullName, setWizFullName] = useState('');
  const [wizGender, setWizGender] = useState('');
  const [wizDob, setWizDob] = useState('');
  const [wizAge, setWizAge] = useState('');
  const [wizWhatsapp, setWizWhatsapp] = useState('');
  const [wizPhone, setWizPhone] = useState('');
  const [wizAltPhone, setWizAltPhone] = useState('');
  const [wizEmail, setWizEmail] = useState('');
  const [wizAddress, setWizAddress] = useState('');
  const [wizOtherAddress, setWizOtherAddress] = useState('');
  const [wizLandmark, setWizLandmark] = useState('');
  const [wizPincode, setWizPincode] = useState('');
  const [wizLat, setWizLat] = useState<number | undefined>(undefined);
  const [wizLng, setWizLng] = useState<number | undefined>(undefined);
  const [wizIdType, setWizIdType] = useState<'aadhaar' | 'pan' | 'voter_id' | 'driving_license' | 'passport'>('aadhaar');
  const [wizIdNumber, setWizIdNumber] = useState('');
  const [wizFrontImageUri, setWizFrontImageUri] = useState<string | null>(null);
  const [wizFrontBase64, setWizFrontBase64] = useState<string | null>(null);
  const [wizBackImageUri, setWizBackImageUri] = useState<string | null>(null);
  const [wizBackBase64, setWizBackBase64] = useState<string | null>(null);
  const [wizSelfieImageUri, setWizSelfieImageUri] = useState<string | null>(null);
  const [wizSelfieBase64, setWizSelfieBase64] = useState<string | null>(null);
  const [isDetectingWizLoc, setIsDetectingWizLoc] = useState(false);
  const [isSubmittingFullVerification, setIsSubmittingFullVerification] = useState(false);
  const [dobCalendarTarget, setDobCalendarTarget] = useState<'wiz' | 'profile' | null>(null);
  const [dobCalYear, setDobCalYear] = useState(1995);
  const [dobCalMonth, setDobCalMonth] = useState(0);
  const [dobYearPickerOpen, setDobYearPickerOpen] = useState(false);

  // Map Pinning & Location States (Toggleable inline map)
  const [showProfileMap, setShowProfileMap] = useState(false);
  const [mapLatitude, setMapLatitude] = useState(22.6231);
  const [mapLongitude, setMapLongitude] = useState(88.4348);
  const [mapZoom, setMapZoom] = useState(16);
  const [mapLayer, setMapLayer] = useState<'roadmap' | 'satellite'>('roadmap');
  const [showMapPopup, setShowMapPopup] = useState(true);
  const [isLocating, setIsLocating] = useState(false);

  // Live GPS Tracking & Broadcaster States for In-Progress Jobs
  const [liveGpsActive, setLiveGpsActive] = useState(false);
  const [liveGpsCoords, setLiveGpsCoords] = useState<{ latitude: number; longitude: number; accuracy?: number } | null>(null);
  const [liveGpsLastSent, setLiveGpsLastSent] = useState<string | null>(null);
  const [isBroadcastingGps, setIsBroadcastingGps] = useState(false);
  const watchIdRef = useRef<number | null>(null);
  const lastSendTimeRef = useRef<number>(0);

  // Bank Account Modal & Edit States
  const [bankModalVisible, setBankModalVisible] = useState(false);
  const [bankHolderName, setBankHolderName] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [bankIfsc, setBankIfsc] = useState('');
  const [bankUpi, setBankUpi] = useState('');
  const [isSavingBank, setIsSavingBank] = useState(false);

  // Register Company / Shop States
  const [companyModalVisible, setCompanyModalVisible] = useState(false);
  const [companyModalBadge, setCompanyModalBadge] = useState<'company' | 'shop'>('company');
  const [newCompanyName, setNewCompanyName] = useState('');
  const [isRegisteringCompany, setIsRegisteringCompany] = useState(false);

  // Register as a Shop Form States (Inline on Profile Page)
  const [shopFormName, setShopFormName] = useState('');
  const [shopFormPhone, setShopFormPhone] = useState('');
  const [shopFormAddress, setShopFormAddress] = useState('');
  const [shopFormHours, setShopFormHours] = useState('');
  const [shopFormDesc, setShopFormDesc] = useState('');
  const [shopFormBadge, setShopFormBadge] = useState<'shop' | 'company'>('shop');
  const [isRegisteringShop, setIsRegisteringShop] = useState(false);

  // Add Branch Modal States
  const [branchModalVisible, setBranchModalVisible] = useState(false);
  const [newBranchName, setNewBranchName] = useState('');
  const [newBranchPhone, setNewBranchPhone] = useState('');
  const [newBranchAddress, setNewBranchAddress] = useState('');
  const [newBranchLandmark, setNewBranchLandmark] = useState('');
  const [newBranchPincode, setNewBranchPincode] = useState('');
  const [isAddingBranch, setIsAddingBranch] = useState(false);
  const [isLocatingBranch, setIsLocatingBranch] = useState(false);

  // Active navigation section & open modal tracker refs for real-time async callbacks
  const activeSectionRef = useRef(activeSection);
  useEffect(() => {
    activeSectionRef.current = activeSection;
  }, [activeSection]);

  const hasActiveModalRef = useRef(false);
  useEffect(() => {
    hasActiveModalRef.current =
      authModalVisible ||
      logoutModalVisible ||
      ringtoneSettingsModalVisible ||
      addServiceModalVisible ||
      bankModalVisible ||
      companyModalVisible ||
      branchModalVisible ||
      offDutySheetVisible;
  }, [
    authModalVisible,
    logoutModalVisible,
    ringtoneSettingsModalVisible,
    addServiceModalVisible,
    bankModalVisible,
    companyModalVisible,
    branchModalVisible,
    offDutySheetVisible,
  ]);

  // Active Provider ID in use (null if not logged in)
  const activeProviderId = (providerUser?.id ? Number(providerUser.id) : null) || (profileData?.id ? Number(profileData.id) : null) || null;

  // Sync 5-step ID verification wizard draft once per loaded provider profile
  useEffect(() => {
    if (!profileData || !activeProviderId) return;
    if (wizInitializedForId === activeProviderId) return;
    setWizInitializedForId(activeProviderId);
    setWizFullName(
      profileData.full_name ||
        [providerUser?.first_name, providerUser?.last_name].filter(Boolean).join(' ').trim() ||
        ''
    );
    setWizGender(profileData.gender || '');
    setWizDob(profileData.dob || '');
    setWizAge(profileData.age ? String(profileData.age) : '');
    setWizWhatsapp(profileData.whatsapp_number || '');
    setWizPhone(profileData.phone || providerUser?.phone || '');
    setWizAltPhone(profileData.alt_phone_number || '');
    setWizEmail(profileData.email || providerUser?.email || '');
    setWizAddress(profileData.location_address || '');
    setWizOtherAddress(profileData.other_address || '');
    setWizLandmark(profileData.landmark || '');
    setWizPincode(profileData.pincode || '');
    const parsedLat = profileData.latitude ? parseFloat(String(profileData.latitude)) : NaN;
    const parsedLng = profileData.longitude ? parseFloat(String(profileData.longitude)) : NaN;
    setWizLat(Number.isFinite(parsedLat) ? parsedLat : undefined);
    setWizLng(Number.isFinite(parsedLng) ? parsedLng : undefined);
    const verRec = profileData.progress?.ver_record;
    if (verRec?.id_type && ['aadhaar', 'pan', 'voter_id', 'driving_license', 'passport'].includes(verRec.id_type)) {
      setWizIdType(verRec.id_type as any);
    }
    setWizIdNumber(verRec?.id_number && verRec.id_number !== 'VERIFY' ? verRec.id_number : '');
    setWizFrontImageUri(verRec?.id_front_image || null);
    setWizFrontBase64(null);
    setWizBackImageUri(verRec?.id_back_image || null);
    setWizBackBase64(null);
    setWizSelfieImageUri(verRec?.selfie_image || profileData.progress?.pillars?.selfie?.url || profileData.avatar_url || null);
    setWizSelfieBase64(null);
  }, [profileData, activeProviderId, providerUser, wizInitializedForId]);

  // ─── Provider KYC Verification Status Helper ─────────────────────────────────
  const isProviderIdApproved = (): boolean => {
    const progress = profileData?.progress;
    const idStatus = (progress?.id_status || profileData?.verified_status || '').toLowerCase();
    return idStatus === 'approved' || idStatus === 'verified';
  };


  // Load persisted On/Off Duty status whenever provider logs in
  useEffect(() => {
    if (!activeProviderId) return;
    let mounted = true;
    AsyncStorage.getItem(`serveasy_provider_duty_${activeProviderId}`)
      .then((val) => {
        if (!mounted || val === null) return;
        // Wait until profileData is actually loaded before forcing Offline for unapproved ID
        if (profileData && !isProviderIdApproved()) {
          setIsOnDuty(false);
          isOnDutyRef.current = false;
          return;
        }
        const duty = val !== '0';
        setIsOnDuty(duty);
        isOnDutyRef.current = duty;
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [activeProviderId, profileData?.verified_status, profileData?.progress?.id_status]);

  const openOffDutySheet = () => {
    offDutySheetAnim.setValue(400);
    offDutyBackdropAnim.setValue(0);
    setOffDutySheetVisible(true);
    Animated.parallel([
      Animated.timing(offDutyBackdropAnim, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }),
      Animated.spring(offDutySheetAnim, {
        toValue: 0,
        useNativeDriver: true,
        damping: 22,
        mass: 0.85,
        stiffness: 200,
      }),
    ]).start();
  };

  const closeOffDutySheet = (afterClose?: () => void) => {
    Animated.parallel([
      Animated.timing(offDutyBackdropAnim, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(offDutySheetAnim, {
        toValue: 400,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setOffDutySheetVisible(false);
      afterClose?.();
    });
  };

  const handleDutyTogglePress = () => {
    // When currently Online, prompt with "Are you sure?" confirmation sheet before turning Offline
    if (isOnDuty) {
      openOffDutySheet();
      return;
    }

    // SECURITY & COMPLIANCE GATE: Prevent going Online if ID is not approved by admin / superadmin
    if (!isProviderIdApproved()) {
      setIdApprovalModalVisible(true);
      return;
    }

    // When currently Offline and approved, tap turns Online
    const targetId = Number(activeProviderId || profileData?.id || providerUser?.id || 0);
    setIsOnDuty(true);
    isOnDutyRef.current = true;

    if (targetId > 0) {
      AsyncStorage.setItem(`serveasy_provider_duty_${targetId}`, '1').catch(() => {});
      toggleProviderDutyApi(targetId, true).catch(() => {});
    }

    setLiveToast({
      id: Date.now(),
      title: '🟢 You are Online',
      message: 'Live booking alerts and incoming ringtones are now active.',
      type: 'success',
    });
  };

  const confirmGoOffDuty = () => {
    const targetId = Number(activeProviderId || profileData?.id || providerUser?.id || 0);
    setIsOnDuty(false);
    isOnDutyRef.current = false;
    if (targetId > 0) {
      AsyncStorage.setItem(`serveasy_provider_duty_${targetId}`, '0').catch(() => {});
      toggleProviderDutyApi(targetId, false).catch(() => {});
    }
    stopIncomingBookingAlert({ clearNotification: true });
    setLiveToast({
      id: Date.now(),
      title: '⏸️ You are Offline',
      message: 'Incoming booking ringtones and instant job alerts are paused.',
      type: 'warning',
    });
    closeOffDutySheet();
  };

  // Reference to track last SSE event ID to avoid duplicate alerts
  const lastEventIdRef = useRef<number | null>(null);
  const pollerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    lastEventIdRef.current = null;
    handledBookingIdsRef.current.clear();
    knownBookingIdsRef.current.clear();
    mutedBookingIdsRef.current.clear();
    hasLoadedInitialBookingsRef.current = false;
    activeRingingBookingIdRef.current = null;
  }, [activeProviderId]);

  // Check stored login on mount
  useEffect(() => {
    (async () => {
      try {
        const stored = await getStoredProviderUser();
        if (stored) {
          const storedAvatar = await AsyncStorage.getItem(`@serveasy_avatar_${stored.id}`);
          if (storedAvatar) {
            stored.avatar_url = storedAvatar;
            setLocalAvatarUrl(storedAvatar);
          } else if (stored.avatar_url) {
            setLocalAvatarUrl(stored.avatar_url);
          }
          setProviderUser(stored);
          loadLiveData(false, stored.id);
        } else {
          // If not logged in, show benefits and prompt provider to log in via OTP
          setAuthModalVisible(true);
        }
      } catch (e) {
        console.log('Error checking stored provider:', e);
      }
    })();
  }, []);

  // Server live statistics state
  const [serverStats, setServerStats] = useState<ProviderStats | null>(null);
  const [weatherRefreshNonce, setWeatherRefreshNonce] = useState<number>(0);

  const isBookingRecentlyCreatedIST = useCallback((createdAt?: string | null, withinMinutes: number = 60): boolean => {
    if (!createdAt) return false;
    try {
      const normalized = String(createdAt).trim().replace(' ', 'T');
      const withTz = /([zZ]|[+-]\d{2}:?\d{2})$/.test(normalized) ? normalized : `${normalized}+05:30`;
      const ts = new Date(withTz).getTime();
      if (Number.isNaN(ts)) return false;
      const ageMs = closedOrderNowTick - ts;
      return ageMs >= -5 * 60 * 1000 && ageMs <= withinMinutes * 60 * 1000;
    } catch (_) {
      return false;
    }
  }, [closedOrderNowTick]);

  // Periodically refresh current time so closed/rejected bookings disappear automatically after 30 minutes
  useEffect(() => {
    const hasClosedOrRejected = bookings.some((b) => b.status === 'cancelled' || b.status === 'rejected');
    if (!hasClosedOrRejected) return;
    const timer = setInterval(() => {
      setClosedOrderNowTick(Date.now());
    }, 30000);
    return () => clearInterval(timer);
  }, [bookings]);

  const stopIncomingBookingAlert = useCallback(
    (options?: { muteBookingId?: number; clearToast?: boolean; clearNotification?: boolean }) => {
      try {
        Vibration.cancel();
        RingtoneService.stopRinging();
      } catch (_) {}
      activeRingingBookingIdRef.current = null;

      if (options?.muteBookingId && options.muteBookingId > 0) {
        mutedBookingIdsRef.current.add(Number(options.muteBookingId));
      }
      if (options?.clearNotification) {
        try {
          NotificationService.clearPendingBookingsNotification();
        } catch (_) {}
      }
      if (options?.clearToast) {
        setLiveToast((prev) => (prev?.isLiveBooking ? null : prev));
      }
    },
    []
  );

  const triggerIncomingBookingAlert = useCallback(
    (bId: number, bNumber: string, customerName: string) => {
      if (!bId) return;
      if (providerRoleRef.current === 'staff' || !isOnDutyRef.current) {
        return;
      }
      if (mutedBookingIdsRef.current.has(bId)) {
        return;
      }
      const alreadyHandled = handledBookingIdsRef.current.has(bId);
      handledBookingIdsRef.current.add(bId);
      activeRingingBookingIdRef.current = bId;

      try {
        RingtoneService.startRinging(bId, () => {
          mutedBookingIdsRef.current.add(bId);
          activeRingingBookingIdRef.current = null;
        });
      } catch (rErr) {
        console.warn('Ringtone error:', rErr);
      }

      if (alreadyHandled) {
        return;
      }

      if (activeSectionRef.current === 'dashboard' && !hasActiveModalRef.current) {
        setBookingFilter('pending');
        setActiveSection('bookings');
      }

      setLiveToast({
        id: Date.now(),
        title: '🔔 New Booking Alert!',
        message: `New booking ${bNumber} received from ${customerName || 'Customer'}!`,
        type: 'success',
        actionTab: 'bookings',
        isLiveBooking: true,
        bookingId: bId,
      });
    },
    []
  );

  const syncContinuousPendingAlert = useCallback(
    (bookingList: ProviderBooking[], roleOverride?: 'owner' | 'staff', dutyOverride?: boolean) => {
      const effectiveRole = roleOverride ?? providerRoleRef.current;
      const effectiveDuty = dutyOverride ?? isOnDutyRef.current;

      const pendingList = bookingList.filter(
        (b) => b.status === 'pending' && Number(b.numericId || 0) > 0
      );

      if (!effectiveDuty || effectiveRole === 'staff' || pendingList.length === 0) {
        stopIncomingBookingAlert({ clearToast: true, clearNotification: true });
        return;
      }

      const activeUnmuted = pendingList.find(
        (b) => !mutedBookingIdsRef.current.has(Number(b.numericId))
      );

      if (!activeUnmuted) {
        return;
      }

      const bId = Number(activeUnmuted.numericId);
      activeRingingBookingIdRef.current = bId;
      if (!RingtoneService.isRinging()) {
        RingtoneService.startRinging(bId, () => {
          mutedBookingIdsRef.current.add(bId);
          activeRingingBookingIdRef.current = null;
        });
      }

      if (!handledBookingIdsRef.current.has(bId)) {
        triggerIncomingBookingAlert(
          bId,
          activeUnmuted.bookingNumber || `#${bId}`,
          activeUnmuted.customerName || 'Customer'
        );
      }
    },
    [stopIncomingBookingAlert, triggerIncomingBookingAlert]
  );

  // Load Live Data from Database
  const loadLiveData = useCallback(async (isPullRefresh: boolean = false, overrideProviderId?: number) => {
    const targetProviderId = overrideProviderId || activeProviderId;
    if (!targetProviderId) {
      setBookings([]);
      setServices([]);
      setProfileData(null);
      setServerStats(null);
      setIsLoading(false);
      setRefreshing(false);
      return;
    }

    if (isPullRefresh) {
      setRefreshing(true);
      setWeatherRefreshNonce((n) => n + 1);
      // Auto-check for OTA app updates on pull-to-refresh
      if (!__DEV__) {
        Updates.checkForUpdateAsync()
          .then(async (u) => {
            if (u.isAvailable) {
              await Updates.fetchUpdateAsync();
              await Updates.reloadAsync();
            }
          })
          .catch(() => {});
      }
    }
    try {
      const [fetchedBookings, fetchedServices, fetchedProfile, fetchedCharges, fetchedStats, fetchedSubcategories] = await Promise.all([
        fetchProviderBookingsApi(targetProviderId),
        fetchProviderServicesApi(targetProviderId),
        fetchProviderProfileApi(targetProviderId),
        getProviderServiceChargesApi(targetProviderId),
        fetchProviderStatsApi(targetProviderId),
        fetchSubcategoriesApi(),
      ]);

      if (fetchedSubcategories && fetchedSubcategories.length > 0) {
        setSubcategoriesList(fetchedSubcategories);
      }

      if (fetchedStats) {
        setServerStats(fetchedStats);
      }

      if (fetchedCharges && fetchedCharges.success) {
        setServiceChargeDue(fetchedCharges.totalDue);
        setWalletBalance(fetchedCharges.availableBalance);
      }

      if (fetchedBookings && Array.isArray(fetchedBookings)) {
        setBookings(fetchedBookings);

        if (!hasLoadedInitialBookingsRef.current) {
          fetchedBookings.forEach((b) => {
            const bId = Number(b.numericId || 0);
            if (!bId) return;
            knownBookingIdsRef.current.add(bId);
            if (b.status === 'pending' && !isBookingRecentlyCreatedIST(b.createdAt, 60) && !handledBookingIdsRef.current.has(bId)) {
              mutedBookingIdsRef.current.add(bId);
            }
          });
          hasLoadedInitialBookingsRef.current = true;
        } else {
          for (const b of fetchedBookings) {
            const bId = Number(b.numericId || 0);
            if (!bId) continue;
            if (!knownBookingIdsRef.current.has(bId)) {
              knownBookingIdsRef.current.add(bId);
              if (b.status === 'pending') {
                triggerIncomingBookingAlert(bId, b.bookingNumber || `#${bId}`, b.customerName || 'Customer');
              }
            }
          }
        }
      } else {
        setBookings([]);
      }
      if (fetchedServices && Array.isArray(fetchedServices)) {
        setServices(fetchedServices);
      } else {
        setServices([]);
      }
      if (fetchedProfile) {
        const effectiveAvatar = fetchedProfile.avatar_url || providerUser?.avatar_url || localAvatarUrl;
        if (effectiveAvatar) {
          fetchedProfile.avatar_url = effectiveAvatar;
        }
        setProfileData(fetchedProfile);

        const nextRole = (fetchedProfile.badge as 'owner' | 'staff') || 'owner';
        providerRoleRef.current = nextRole;

        // Sync On/Off Duty state with serveasy-providers.is_active (Gated by ID Approval)
        const verStatus = (fetchedProfile.verified_status || fetchedProfile.progress?.id_status || '').toLowerCase();
        const isApproved = verStatus === 'approved' || verStatus === 'verified';
        if (!isApproved) {
          setIsOnDuty(false);
          isOnDutyRef.current = false;
          if (activeProviderId) {
            AsyncStorage.setItem(`serveasy_provider_duty_${activeProviderId}`, '0').catch(() => {});
          }
        } else if (fetchedProfile && fetchedProfile.is_active !== undefined && fetchedProfile.is_active !== null) {
          const serverDuty = Boolean(Number(fetchedProfile.is_active));
          setIsOnDuty(serverDuty);
          isOnDutyRef.current = serverDuty;
          if (activeProviderId) {
            AsyncStorage.setItem(`serveasy_provider_duty_${activeProviderId}`, serverDuty ? '1' : '0').catch(() => {});
          }
        }

        setFormFullName(fetchedProfile.full_name || '');
        setFormCompanyName(fetchedProfile.company_name || '');
        setShopFormName(fetchedProfile.company_name || '');
        setShopFormPhone(fetchedProfile.phone || '');
        setShopFormAddress(fetchedProfile.location_address || '');
        setShopFormHours(fetchedProfile.working_hours || '');
        setShopFormDesc(fetchedProfile.service_description || '');
        setShopFormBadge((fetchedProfile.company_badge as 'company' | 'shop') || 'shop');
        setProviderRole(nextRole);
        setCompanyBadge((fetchedProfile.company_badge as 'company' | 'shop') || 'company');
        setAssignedServiceIds(fetchedProfile.assigned_service_ids || []);
        setFormEmail(fetchedProfile.email || '');
        setFormPhone(fetchedProfile.phone || '');
        setFormAltPhone(fetchedProfile.alt_phone_number || '');
        setFormGender(fetchedProfile.gender || '');
        setFormDob(fetchedProfile.dob || '');
        setFormAge(fetchedProfile.age ? String(fetchedProfile.age) : '');
        setFormWhatsapp(fetchedProfile.whatsapp_number || '');
        setFormAddress(fetchedProfile.location_address || '');
        setFormOtherAddress(fetchedProfile.other_address || '');
        setFormPermanentAddress(fetchedProfile.permanent_address || '');
        setFormLandmark(fetchedProfile.landmark || '');
        setFormCity(fetchedProfile.city || '');
        setFormState(fetchedProfile.state || '');
        setFormCountry(fetchedProfile.country || 'India');
        setFormPincode(fetchedProfile.pincode || '');
        setFormRangeKm(String(fetchedProfile.service_range_km || 10));
        setFormLanguages(fetchedProfile.languages_spoken || '');
        setFormAboutMe(fetchedProfile.about_me || '');
        setFormExperience(fetchedProfile.years_of_experience ? String(fetchedProfile.years_of_experience) : '0');
        setFormWorkType(fetchedProfile.preferred_work_type || '');
        setFormWorkingHours(fetchedProfile.working_hours || '');
        setFormAvailableFrom(fetchedProfile.available_from || '');
        setFormHourlyRate(fetchedProfile.hourly_rate ? String(fetchedProfile.hourly_rate) : '');
        setFormDailyRate(fetchedProfile.daily_rate ? String(fetchedProfile.daily_rate) : '');
        setFormMonthlyRate(fetchedProfile.monthly_rate ? String(fetchedProfile.monthly_rate) : '');
        setFormExpectedSalary(fetchedProfile.expected_salary ? String(fetchedProfile.expected_salary) : '');
        setFormServiceDesc(fetchedProfile.service_description || '');
        if (fetchedProfile.latitude) setMapLatitude(parseFloat(fetchedProfile.latitude) || 22.6231);
        if (fetchedProfile.longitude) setMapLongitude(parseFloat(fetchedProfile.longitude) || 88.4348);

        if (fetchedProfile.bank_account) {
          setBankHolderName(fetchedProfile.bank_account.account_holder_name || '');
          setBankName(fetchedProfile.bank_account.bank_name || '');
          setBankAccountNumber(fetchedProfile.bank_account.account_number || '');
          setBankIfsc(fetchedProfile.bank_account.ifsc_code || '');
          setBankUpi(fetchedProfile.bank_account.upi_id || '');
        }
      } else if (providerUser) {
        setFormFullName(`${providerUser.first_name || ''} ${providerUser.last_name || ''}`.trim());
        setFormEmail(providerUser.email || '');
        setFormPhone(providerUser.phone || '');
      }

      if (fetchedBookings && Array.isArray(fetchedBookings)) {
        syncContinuousPendingAlert(fetchedBookings);
      }
    } catch (e) {
      console.log('Error loading provider data:', e);
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  }, [activeProviderId, providerUser, triggerIncomingBookingAlert, syncContinuousPendingAlert, isBookingRecentlyCreatedIST]);

  loadLiveDataRef.current = loadLiveData;

  // Initial Data Load
  useEffect(() => {
    loadLiveData();
  }, [loadLiveData]);

  // Real-Time SSE Poller (matching Service Provider Web Portal index.php SSE listener)
  useEffect(() => {
    if (!activeProviderId) return;
    let isActive = true;

    const runPoll = async () => {
      try {
        const result = await pollProviderLiveEventsApi(activeProviderId, lastEventIdRef.current);
        if (!isActive) return;

        if (result.success) {
          if (typeof result.lastEventId === 'number' && result.lastEventId >= 0) {
            lastEventIdRef.current = result.lastEventId;
          }

          if (result.events && result.events.length > 0) {
            let triggeredLiveRing = false;
            let lastUpdateEvent: LiveProviderEvent | null = null;

            for (const ev of result.events) {
              const bId = Number(ev.booking_id || ev.payload?.booking_id || 0);
              const bNumber = ev.payload?.booking_number || `#${ev.booking_id}`;

              if (ev.event_name === 'booking.created') {
                if (bId) {
                  knownBookingIdsRef.current.add(bId);
                  if ((ev.payload as any)?.reapplied) {
                    mutedBookingIdsRef.current.delete(bId);
                    handledBookingIdsRef.current.delete(bId);
                  }
                  if (isOnDutyRef.current && providerRoleRef.current !== 'staff') {
                    triggerIncomingBookingAlert(bId, bNumber, ev.payload?.customer_name || 'Customer');
                    triggeredLiveRing = true;
                  }
                }
              } else if (ev.event_name === 'booking.cancelled') {
                stopIncomingBookingAlert({ muteBookingId: bId, clearNotification: true });
                lastUpdateEvent = ev;
              } else if (ev.event_name === 'booking.taken') {
                stopIncomingBookingAlert({ muteBookingId: bId, clearToast: true, clearNotification: true });
                setBookings((prev) => prev.filter((b) => b.numericId !== bId));
                lastUpdateEvent = ev;
              } else {
                lastUpdateEvent = ev;
              }
            }

            if (!triggeredLiveRing && lastUpdateEvent) {
              const bNumber = lastUpdateEvent.payload?.booking_number || `#${lastUpdateEvent.booking_id}`;
              let toastTitle = '⚡ Live Booking Update';
              let toastMsg = `Booking ${bNumber} was updated`;
              let toastType: 'success' | 'info' | 'warning' = 'info';

              if (lastUpdateEvent.event_name === 'booking.accepted') {
                toastTitle = '✅ Booking Accepted';
                toastMsg = `Booking ${bNumber} has been accepted.`;
              } else if (lastUpdateEvent.event_name === 'booking.rejected') {
                toastTitle = '❌ Booking Rejected';
                toastMsg = `Booking ${bNumber} was declined.`;
                toastType = 'warning';
              } else if (lastUpdateEvent.event_name === 'booking.cancelled') {
                toastTitle = '❌ Booking Cancelled';
                toastMsg = `Booking ${bNumber} was cancelled by the customer.`;
                toastType = 'warning';
              } else if (lastUpdateEvent.event_name === 'booking.taken') {
                toastTitle = '⚡ Request Claimed';
                toastMsg = (lastUpdateEvent.payload as any)?.declined_by_self
                  ? `You declined request ${bNumber}.`
                  : `Booking ${bNumber} was accepted by another provider.`;
                toastType = 'info';
              }

              setLiveToast({
                id: Date.now(),
                title: toastTitle,
                message: toastMsg,
                type: toastType,
                actionTab: 'bookings',
                isLiveBooking: false,
                bookingId: Number(lastUpdateEvent.booking_id || lastUpdateEvent.payload?.booking_id),
              });
            }

            loadLiveData(false);
          }
        }
      } catch (e) {
        // Silent catch
      } finally {
        if (isActive) {
          pollerTimerRef.current = setTimeout(runPoll, 3500);
        }
      }
    };

    pollerTimerRef.current = setTimeout(runPoll, 1500);

    return () => {
      isActive = false;
      if (pollerTimerRef.current) clearTimeout(pollerTimerRef.current);
    };
  }, [activeProviderId, loadLiveData, triggerIncomingBookingAlert]);

  // Auto-dismiss live toast after 5 seconds (except for live incoming bookings which require provider action)
  useEffect(() => {
    if (!liveToast) return;
    if (liveToast.isLiveBooking) return;
    const t = setTimeout(() => {
      setLiveToast(null);
    }, 5000);
    return () => clearTimeout(t);
  }, [liveToast]);

  // Surface sleek Welcome Again notification on app open, and 100% Profile Complete only once upon completion
  const isProfile100 = Boolean(
    (profileData?.progress?.is_100 ?? ((profileData?.progress?.percentage ?? 0) >= 100)) ||
    (profileData?.progress?.percentage ?? 0) >= 100
  );
  const completionPercent = profileData?.progress?.percentage ?? (isProfile100 ? 100 : 0);
  const idProofStatus = (
    profileData?.progress?.pillars?.id_proof?.status ||
    profileData?.progress?.id_status ||
    profileData?.verified_status ||
    'pending'
  ).toLowerCase();
  const isProviderIdVerified =
    Boolean(profileData) &&
    (Boolean(profileData?.progress?.pillars?.id_proof?.done) ||
      idProofStatus === 'approved' ||
      idProofStatus === 'verified');

  // Ensure ID verification approval is recorded in the Alerts page list even if approved while app was closed
  useEffect(() => {
    if (!activeProviderId || !profileData) return;
    const key = `@serveasy_id_approved_alert_v1_${activeProviderId}`;
    (async () => {
      try {
        if (!isProviderIdVerified) {
          await AsyncStorage.removeItem(key);
          return;
        }
        const already = await AsyncStorage.getItem(key);
        if (already !== '1') {
          await AsyncStorage.setItem(key, '1');
          await NotificationService.recordApprovalInAlerts(activeProviderId, { type: 'verification_approved' });
        }
      } catch (_) {}
    })();
  }, [activeProviderId, profileData, isProviderIdVerified]);

  const WELCOME_TOAST_COOLDOWN_MS = 24 * 60 * 60 * 1000;

  useEffect(() => {
    if (!showSplash && providerUser?.id && !hasShownWelcomeToastRef.current) {
      hasShownWelcomeToastRef.current = true;
      const welcomeKey = `@serveasy_welcome_toast_last_shown_v1_${providerUser.id}`;
      let cancelled = false;
      (async () => {
        try {
          const lastShownRaw = await AsyncStorage.getItem(welcomeKey);
          const lastShownMs = lastShownRaw ? Number(lastShownRaw) : 0;
          if (Number.isFinite(lastShownMs) && lastShownMs > 0 && Date.now() - lastShownMs < WELCOME_TOAST_COOLDOWN_MS) {
            return;
          }
          await AsyncStorage.setItem(welcomeKey, String(Date.now()));
          if (cancelled) return;
          const providerName =
            profileData?.full_name?.trim() ||
            [providerUser.first_name, providerUser.last_name].filter(Boolean).join(' ').trim() ||
            profileData?.company_name?.trim() ||
            'Service Provider';
          setLiveToast({
            id: Date.now(),
            title: `👋 Welcome Again, ${providerName}!`,
            message: 'You are online and ready to receive live bookings.',
            type: 'success',
            actionTab: 'dashboard',
          });
        } catch (_) {}
      })();
      return () => {
        cancelled = true;
      };
    }
  }, [showSplash, providerUser, profileData]);

  useEffect(() => {
    if (!providerUser?.id || !profileData) return;
    let cancelled = false;
    const providerId = providerUser.id;
    const notifiedKey = `@serveasy_profile_100_notified_v1_${providerId}`;
    const lastPctKey = `@serveasy_profile_last_pct_v1_${providerId}`;

    (async () => {
      try {
        const [alreadyNotified, storedLastPctRaw] = await Promise.all([
          AsyncStorage.getItem(notifiedKey),
          AsyncStorage.getItem(lastPctKey),
        ]);
        if (cancelled) return;

        const currentPct = completionPercent;
        const inMemoryPrevPct = profileCompletionSyncRef.current;
        const storedLastPct = storedLastPctRaw !== null ? Number(storedLastPctRaw) : null;
        profileCompletionSyncRef.current = currentPct;

        if (!isProfile100) {
          await AsyncStorage.setItem(lastPctKey, String(currentPct));
          if (alreadyNotified) {
            await AsyncStorage.removeItem(notifiedKey);
          }
          return;
        }

        const transitionedFromIncomplete =
          (inMemoryPrevPct !== null && inMemoryPrevPct < 100) ||
          (storedLastPct !== null && storedLastPct < 100);

        await AsyncStorage.setItem(lastPctKey, '100');

        if (alreadyNotified !== '1' && transitionedFromIncomplete) {
          await AsyncStorage.setItem(notifiedKey, '1');
          setLiveToast({
            id: Date.now(),
            title: '✅ Profile 100% Complete!',
            message: 'All 4 verification pillars are approved! You are eligible to add and offer services freely.',
            type: 'success',
            actionTab: 'services',
          });
        } else if (alreadyNotified !== '1') {
          await AsyncStorage.setItem(notifiedKey, '1');
        }
      } catch (err) {
        console.warn('[App] Profile 100% notification state error:', err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [providerUser?.id, profileData, isProfile100, completionPercent]);

  // Dynamic Stats calculated from database live statistics
  const totalServices = profileData?.stats?.total_services ?? serverStats?.total_services ?? serverStats?.products ?? services.length;
  const totalBookings = profileData?.stats?.total_bookings ?? serverStats?.total_bookings ?? serverStats?.orders ?? bookings.length;
  const completedBookings = bookings.filter((b) => b.status === 'completed');
  const totalRevenue = profileData?.stats?.total_sales ?? serverStats?.total_sales ?? (serverStats?.sales ? parseFloat(String(serverStats.sales).replace(/[^0-9.]/g, '')) : completedBookings.reduce((sum, b) => sum + (Number(b.price) || 0), 0));
  const pendingCount = providerRole === 'staff' ? 0 : bookings.filter((b) => b.status === 'pending').length;

  // Real-time Today's Earnings and Weekly Goal calculated from bookings
  const todayEarnings = useMemo(() => {
    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    return completedBookings
      .filter((b) => (b.date && b.date.startsWith(todayStr)) || (b.completedAt && b.completedAt.startsWith(todayStr)))
      .reduce((sum, b) => sum + (Number(b.price) || 0), 0);
  }, [completedBookings]);

  const weeklyGoalPercent = useMemo(() => {
    const target = 5000;
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const thisWeekEarned = completedBookings
      .filter((b) => {
        const d = b.completedAt ? new Date(b.completedAt) : b.date ? new Date(b.date) : null;
        return d && d >= weekAgo;
      })
      .reduce((sum, b) => sum + (Number(b.price) || 0), 0);
    return Math.min(Math.round((thisWeekEarned / target) * 100), 100);
  }, [completedBookings]);

  // ─── Phone Notification Bar Alerts for Pending Bookings (When App Closed/Backgrounded) ─
  const pendingCountRef = useRef(pendingCount);
  pendingCountRef.current = pendingCount;
  const activeProviderIdRef = useRef(activeProviderId);
  activeProviderIdRef.current = activeProviderId;

  const navigateToProfileSection = useCallback((target?: string) => {
    setActiveSection('profile');
    if (!target) return;
    if (target === 'phone_modal') {
      setPhoneModalVisible(true);
    } else if (target === 'address_modal') {
      setAddressModalVisible(true);
    } else if (target === 'kyc_modal') {
      setKycModalVisible(true);
    } else if (target === 'selfie_modal') {
      setSelfieModalVisible(true);
    } else if (target === 'bank_modal') {
      setBankModalVisible(true);
    } else {
      setOpenProfileSection(target);
    }
  }, []);

  useEffect(() => {
    NotificationService.initialize();

    const unsubscribeTap = NotificationService.subscribeToNotificationTap(
      (data) => {
        setBookingFilter('pending');
        setActiveSection('bookings');
        NotificationService.clearPendingBookingsNotification();
        const tappedId = Number(data?.booking_id || 0);
        if (tappedId && isOnDutyRef.current && providerRoleRef.current !== 'staff' && !mutedBookingIdsRef.current.has(tappedId)) {
          triggerIncomingBookingAlert(
            tappedId,
            String(data?.booking_number || `#${tappedId}`),
            String(data?.customer_name || 'Customer')
          );
        }
        if (activeProviderIdRef.current) {
          loadLiveDataRef.current(false);
        }
      },
      (data) => {
        if (activeProviderIdRef.current && data) {
          NotificationService.recordProfileReminderInAlerts(activeProviderIdRef.current, data);
        }
        navigateToProfileSection(data?.profileSection ? String(data.profileSection) : undefined);
      },
      (data) => {
        if (activeProviderIdRef.current && data) {
          NotificationService.recordApprovalInAlerts(activeProviderIdRef.current, data);
          loadLiveDataRef.current(false);
        }
        setActiveSection(data?.actionTab === 'verification' ? 'verification' : 'services');
      }
    );

    const unsubscribeForegroundPush = NotificationService.subscribeToForegroundNotification(
      (data) => {
        const pushId = Number(data?.booking_id || 0);
        if (pushId && isOnDutyRef.current && providerRoleRef.current !== 'staff' && !mutedBookingIdsRef.current.has(pushId)) {
          triggerIncomingBookingAlert(
            pushId,
            String(data?.booking_number || `#${pushId}`),
            String(data?.customer_name || 'Customer')
          );
        }
        if (activeProviderIdRef.current) {
          loadLiveDataRef.current(false);
        }
      },
      (data) => {
        if (activeProviderIdRef.current) {
          NotificationService.recordProfileReminderInAlerts(activeProviderIdRef.current, data);
        }
        const fieldLabel = String(data?.fieldLabel || 'Profile field');
        setLiveToast({
          id: Date.now(),
          title: `📝 Missing: ${fieldLabel}`,
          message: `Your "${fieldLabel}" field is still blank. Tap to complete your profile.`,
          type: 'info',
          actionTab: 'profile',
        });
      },
      (data) => {
        if (activeProviderIdRef.current) {
          NotificationService.recordApprovalInAlerts(activeProviderIdRef.current, data);
          loadLiveDataRef.current(false);
        }
      }
    );

    const appStateSub = AppState.addEventListener('change', (nextAppState) => {
      if (nextAppState === 'background') {
        if (activeProviderIdRef.current && pendingCountRef.current > 0) {
          NotificationService.showPendingBookingsNotification(pendingCountRef.current);
        }
      } else if (nextAppState === 'active') {
        NotificationService.clearPendingBookingsNotification();
        if (activeProviderIdRef.current) {
          loadLiveDataRef.current(false);
        }
        checkAndApplyUpdates(false);
      }
    });

    return () => {
      unsubscribeTap();
      unsubscribeForegroundPush();
      appStateSub.remove();
    };
  }, [navigateToProfileSection, triggerIncomingBookingAlert]);

  useEffect(() => {
    if (!activeProviderId) return;
    NotificationService.registerAndSyncPushToken(activeProviderId);
  }, [activeProviderId]);

  useEffect(() => {
    if (!activeProviderId || !profileData) return;
    NotificationService.syncProfileCompletionReminders(activeProviderId, profileData);
  }, [activeProviderId, profileData]);

  useEffect(() => {
    if (!activeProviderId || pendingCount <= 0) {
      NotificationService.clearPendingBookingsNotification();
    } else if (AppState.currentState === 'background') {
      NotificationService.showPendingBookingsNotification(pendingCount);
    }
  }, [activeProviderId, pendingCount]);

  // ─── Real-Time Live GPS Location Streaming for In-Progress Jobs ────────────
  const activeInProgressJob = bookings.find((b) => b.status === 'in_progress');

  useEffect(() => {
    const geo = (globalThis as any)?.navigator?.geolocation;
    if (!geo || !activeProviderId) {
      if (watchIdRef.current !== null) {
        try { geo?.clearWatch?.(watchIdRef.current); } catch (e) {}
        watchIdRef.current = null;
        setLiveGpsActive(false);
      }
      return;
    }

    if (activeInProgressJob) {
      setLiveGpsActive(true);
      const targetBookingId = activeInProgressJob.numericId;

      const handlePos = (pos: any) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const accuracy = Number(pos.coords.accuracy?.toFixed(1) || 0);
        const heading = Number(pos.coords.heading?.toFixed(1) || 0);
        const speed = Number(pos.coords.speed?.toFixed(1) || 0);

        setLiveGpsCoords({ latitude: lat, longitude: lng, accuracy });
        setMapLatitude(lat);
        setMapLongitude(lng);

        // Throttle updates: send at most once every 6 seconds
        const now = Date.now();
        if (now - lastSendTimeRef.current >= 6000) {
          lastSendTimeRef.current = now;
          updateProviderLiveLocationApi({
            provider_id: activeProviderId,
            booking_id: targetBookingId,
            latitude: lat,
            longitude: lng,
            heading,
            speed,
            accuracy,
            status: 'in_progress',
          }).then((res) => {
            if (res.success) {
              setLiveGpsLastSent(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
            }
          }).catch(() => {});
        }
      };

      try {
        if (watchIdRef.current === null) {
          watchIdRef.current = geo.watchPosition(
            handlePos,
            (err: any) => {
              console.log('[GPS Watcher] Geolocation watch error:', err);
            },
            { enableHighAccuracy: true, timeout: 12000, maximumAge: 2000 }
          );
        }
      } catch (e) {
        console.log('[GPS Watcher] Error starting watchPosition:', e);
      }
    } else {
      if (watchIdRef.current !== null) {
        try { geo.clearWatch(watchIdRef.current); } catch (e) {}
        watchIdRef.current = null;
      }
      setLiveGpsActive(false);
    }

    return () => {
      if (watchIdRef.current !== null && !activeInProgressJob) {
        try { geo?.clearWatch?.(watchIdRef.current); } catch (e) {}
        watchIdRef.current = null;
      }
    };
  }, [activeProviderId, activeInProgressJob?.numericId, activeInProgressJob?.status]);

  const handleManualBroadcastLocation = async () => {
    if (!activeProviderId) return;
    setIsBroadcastingGps(true);
    try {
      const loc = await acquireDeviceLocation();
      const lat = loc.latitude;
      const lng = loc.longitude;
      setLiveGpsCoords({ latitude: lat, longitude: lng, accuracy: 10 });
      setMapLatitude(lat);
      setMapLongitude(lng);

      const res = await updateProviderLiveLocationApi({
        provider_id: activeProviderId,
        booking_id: activeInProgressJob?.numericId,
        latitude: lat,
        longitude: lng,
        heading: 0,
        speed: 0,
        accuracy: 10,
        status: activeInProgressJob ? 'in_progress' : 'online',
      });

      if (res.success) {
        const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        setLiveGpsLastSent(timeStr);
        showCustomAlert('Live GPS Synced 📍', `Location broadcasted to customer:\nLat: ${lat}\nLng: ${lng}\nTime: ${timeStr}`);
      } else {
        showCustomAlert('Broadcast Failed', res.message);
      }
    } catch (err) {
      showCustomAlert('GPS Notice', 'Unable to acquire current location.');
    } finally {
      setIsBroadcastingGps(false);
    }
  };

  // Theme Constants mapping
  const activeTheme = {
    gradientColors: theme === 'dark' ? (['#08090C', '#121417'] as const) : (['#D6ECFF', '#EBF5FF'] as const),
    circleGradient1: theme === 'dark' ? (['rgba(0, 132, 255, 0.22)', 'rgba(138, 43, 226, 0.05)'] as const) : (['#9AD0FF', '#E1F0FF'] as const),
    circleGradient2: theme === 'dark' ? (['rgba(213, 0, 249, 0.18)', 'rgba(0, 0, 0, 0)'] as const) : (['#BFE3FF', '#F2F9FF'] as const),
    cardBorder: theme === 'dark' ? 'rgba(255, 255, 255, 0.16)' : 'rgba(255, 255, 255, 0.4)',
    statsCardBg: theme === 'dark' ? 'rgba(20, 22, 26, 0.22)' : 'rgba(0, 132, 255, 0.07)',
    statsCardBorder: theme === 'dark' ? 'rgba(255, 255, 255, 0.16)' : 'rgba(0, 132, 255, 0.2)',
    textPrimary: theme === 'dark' ? '#FFFFFF' : '#1E293B',
    textSecondary: theme === 'dark' ? '#A0A5AD' : '#64748B',
    iconColor: theme === 'dark' ? '#FFFFFF' : '#0084FF',
    tableHeaderBg: theme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,132,255,0.06)',
    activeNavBg: theme === 'dark' ? 'rgba(255, 255, 255, 0.15)' : 'rgba(0, 132, 255, 0.15)',
    activeNavText: theme === 'dark' ? '#FFFFFF' : '#0084FF',
    statusPendingText: theme === 'dark' ? '#FFD60A' : '#B28600',
    statusPendingBg: theme === 'dark' ? 'rgba(255, 214, 10, 0.15)' : 'rgba(255, 214, 10, 0.25)',
    statusApprovedText: theme === 'dark' ? '#30D158' : '#1E873C',
    statusApprovedBg: theme === 'dark' ? 'rgba(48, 209, 88, 0.15)' : 'rgba(48, 209, 88, 0.25)',
    statusInProgressText: '#AF52DE',
    statusInProgressBg: 'rgba(175, 82, 222, 0.15)',
    statusCancelledText: '#FF453A',
    statusCancelledBg: 'rgba(255, 69, 58, 0.15)',
    glassIntensity: theme === 'dark' ? 25 : 30,
    accentBtnBg: theme === 'dark' ? 'rgba(25, 27, 30, 0.4)' : '#0084FF',
    accentBtnText: '#FFFFFF',
    inputBg: theme === 'dark' ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 132, 255, 0.04)',
    inputBorder: theme === 'dark' ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 132, 255, 0.2)',
    pillInactiveBg: theme === 'dark' ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 132, 255, 0.06)',
    pillInactiveText: theme === 'dark' ? '#A0A5AD' : '#64748B',
    navBg: Platform.OS === 'android'
      ? (theme === 'dark' ? 'rgba(15, 17, 20, 0.82)' : 'rgba(240, 246, 255, 0.85)')
      : (theme === 'dark' ? 'rgba(8, 9, 12, 0.22)' : 'rgba(255, 255, 255, 0.35)'),
  };

  const formatCurrency = (amt: number) => `₹${amt.toFixed(2)}`;

  const getStatusBadgeStyle = (status: ProviderBooking['status']) => {
    switch (status) {
      case 'pending':
        return { bg: activeTheme.statusPendingBg, text: activeTheme.statusPendingText, label: 'PENDING' };
      case 'accepted':
        return { bg: 'rgba(0, 132, 255, 0.15)', text: '#0084FF', label: 'ACCEPTED' };
      case 'in_progress':
        return { bg: activeTheme.statusInProgressBg, text: activeTheme.statusInProgressText, label: 'IN PROGRESS' };
      case 'completed':
        return { bg: activeTheme.statusApprovedBg, text: activeTheme.statusApprovedText, label: 'COMPLETED' };
      case 'rejected':
        return { bg: activeTheme.statusCancelledBg, text: activeTheme.statusCancelledText, label: 'REJECTED' };
      case 'cancelled':
      default:
        return { bg: activeTheme.statusCancelledBg, text: activeTheme.statusCancelledText, label: 'CANCELLED' };
    }
  };

  // Handle Logout (Triggers Pretty Confirmation Modal)
  const handleLogout = () => {
    setLogoutModalVisible(true);
  };

  const confirmLogout = async () => {
    try {
      Vibration.cancel();
      RingtoneService.stopRinging();
      NotificationService.clearPendingBookingsNotification();
      await NotificationService.cancelProfileReminderNotifications(activeProviderId);
    } catch (_) {}
    activeRingingBookingIdRef.current = null;
    hasShownWelcomeToastRef.current = false;
    profileCompletionSyncRef.current = null;
    setWizInitializedForId(null);
    setWizForceEdit(false);
    setWizStep(1);
    setWizFullName('');
    setWizGender('');
    setWizDob('');
    setWizAge('');
    setWizWhatsapp('');
    setWizIdNumber('');
    setWizFrontImageUri(null);
    setWizFrontBase64(null);
    setWizBackImageUri(null);
    setWizBackBase64(null);
    setWizSelfieImageUri(null);
    setWizSelfieBase64(null);
    setLogoutModalVisible(false);
    await clearStoredProviderUser();
    setProviderUser(null);
    setBookings([]);
    setServices([]);
    setProfileData(null);
    setActiveSection('dashboard');
    setAuthModalVisible(true);
    setLiveToast({
      id: Date.now(),
      title: '🔒 Signed Out',
      message: 'You have been safely signed out.',
      type: 'info',
    });
  };

  // ─── Booking Status Actions ──────────────────────────────────────────────────
  const handleAcceptBooking = async (booking: ProviderBooking) => {
    stopIncomingBookingAlert({
      muteBookingId: booking.numericId,
      clearToast: true,
      clearNotification: true,
    });
    if (!activeProviderId) {
      showCustomAlert('Sign In Required', 'Please sign in to accept bookings.');
      return;
    }
    if (providerRole === 'staff') {
      showCustomAlert('Staff Account', 'Staff members cannot accept bookings. Only the company or shop owner can accept customer bookings.');
      return;
    }
    try {
      setActionInProgressId(booking.numericId);
      const res = await updateProviderBookingStatusApi(booking.numericId, 'accepted', activeProviderId, undefined, booking.bookingDomain || 'vehicle');
      if (res.success) {
        setBookings((prev) =>
          prev.map((b) => (b.numericId === booking.numericId ? { ...b, status: 'accepted' } : b))
        );
        if (quickViewBooking && quickViewBooking.numericId === booking.numericId) {
          setQuickViewBooking({ ...quickViewBooking, status: 'accepted' });
        }
        showCustomAlert('Booking Accepted', `Booking ${booking.bookingNumber} is now confirmed.`);
      } else {
        const msg = res.message || '';
        if (msg.includes('ALREADY_TAKEN')) {
          setBookings((prev) => prev.filter((b) => b.numericId !== booking.numericId));
          if (quickViewBooking && quickViewBooking.numericId === booking.numericId) {
            setQuickViewBooking(null);
          }
          showCustomAlert(
            'Already Taken',
            msg.replace('ALREADY_TAKEN:', '').trim() || 'Another service provider accepted this booking first.'
          );
          loadLiveData(false);
        } else if (msg.includes('OUTSTANDING_SERVICE_CHARGE')) {
          showCustomAlert(
            'Cannot Accept Booking',
            msg.replace('OUTSTANDING_SERVICE_CHARGE:', '').trim() + '\n\nPlease pay your site service charge to accept new customer bookings.',
            [
              { text: 'Later', style: 'cancel' },
              { text: 'Pay Service Charge', onPress: () => setShowPayDuesModal(true) }
            ]
          );
        } else {
          showCustomAlert('Update Failed', msg);
        }
      }
    } finally {
      setActionInProgressId(null);
    }
  };

  const handleRejectBooking = (booking: ProviderBooking) => {
    if (!activeProviderId) {
      showCustomAlert('Sign In Required', 'Please sign in to decline bookings.');
      return;
    }
    showCustomAlert(
      'Decline Booking',
      `Are you sure you want to decline booking ${booking.bookingNumber}? This will notify the customer.`,
      [
        { text: 'Keep Booking', style: 'cancel' },
        {
          text: 'Decline Booking',
          style: 'destructive',
          onPress: async () => {
            stopIncomingBookingAlert({
              muteBookingId: booking.numericId,
              clearToast: true,
              clearNotification: true,
            });
            try {
              setActionInProgressId(booking.numericId);
              const res = await updateProviderBookingStatusApi(booking.numericId, 'rejected', activeProviderId, 'Declined by provider', booking.bookingDomain || 'vehicle');
              if (res.success) {
                const nowIso = new Date().toISOString();
                if (booking.isBroadcastOffer) {
                  setBookings((prev) => prev.filter((b) => b.numericId !== booking.numericId));
                  if (quickViewBooking && quickViewBooking.numericId === booking.numericId) {
                    setQuickViewBooking(null);
                  }
                  showCustomAlert('Request Declined', `Open request ${booking.bookingNumber} was removed from your queue.`);
                } else {
                  setBookings((prev) =>
                    prev.map((b) => (b.numericId === booking.numericId ? { ...b, status: 'rejected', updatedAt: nowIso } : b))
                  );
                  if (quickViewBooking && quickViewBooking.numericId === booking.numericId) {
                    setQuickViewBooking({ ...quickViewBooking, status: 'rejected', updatedAt: nowIso });
                  }
                  showCustomAlert('Booking Declined', `Booking ${booking.bookingNumber} has been rejected.`);
                }
              } else {
                const msg = res.message || '';
                if (msg.includes('ALREADY_TAKEN')) {
                  setBookings((prev) => prev.filter((b) => b.numericId !== booking.numericId));
                  if (quickViewBooking && quickViewBooking.numericId === booking.numericId) {
                    setQuickViewBooking(null);
                  }
                  showCustomAlert('Already Taken', msg.replace('ALREADY_TAKEN:', '').trim() || 'Another service provider accepted this booking.');
                } else {
                  showCustomAlert('Update Failed', msg);
                }
              }
            } finally {
              setActionInProgressId(null);
            }
          },
        },
      ]
    );
  };

  const handleCancelBooking = (booking: ProviderBooking) => {
    if (!activeProviderId) {
      showCustomAlert('Sign In Required', 'Please sign in to cancel bookings.');
      return;
    }
    showCustomAlert(
      'Cancel Booking',
      `Are you sure you want to cancel booking ${booking.bookingNumber}? The customer will be notified immediately.`,
      [
        { text: 'Keep Booking', style: 'cancel' },
        {
          text: 'Cancel Booking',
          style: 'destructive',
          onPress: async () => {
            stopIncomingBookingAlert({
              muteBookingId: booking.numericId,
              clearToast: true,
              clearNotification: true,
            });
            try {
              setActionInProgressId(booking.numericId);
              const res = await updateProviderBookingStatusApi(booking.numericId, 'cancelled', activeProviderId, 'Cancelled by provider', booking.bookingDomain || 'vehicle');
              if (res.success) {
                const nowIso = new Date().toISOString();
                setBookings((prev) =>
                  prev.map((b) => (b.numericId === booking.numericId ? { ...b, status: 'cancelled', updatedAt: nowIso } : b))
                );
                if (quickViewBooking && quickViewBooking.numericId === booking.numericId) {
                  setQuickViewBooking({ ...quickViewBooking, status: 'cancelled', updatedAt: nowIso });
                }
                showCustomAlert('Booking Cancelled', `Booking ${booking.bookingNumber} has been cancelled.`);
              } else {
                showCustomAlert('Update Failed', res.message);
              }
            } finally {
              setActionInProgressId(null);
            }
          },
        },
      ]
    );
  };

  const handleStartJob = (booking: ProviderBooking) => {
    if (!activeProviderId) {
      showCustomAlert('Sign In Required', 'Please sign in to start jobs.');
      return;
    }
    showCustomAlert(
      'Start Service Job',
      `Begin service for booking ${booking.bookingNumber}? This marks the status as IN PROGRESS.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Start Job',
          onPress: async () => {
            stopIncomingBookingAlert({
              muteBookingId: booking.numericId,
              clearToast: true,
              clearNotification: true,
            });
            try {
              setActionInProgressId(booking.numericId);
              const res = await updateProviderBookingStatusApi(booking.numericId, 'in_progress', activeProviderId, undefined, booking.bookingDomain || 'vehicle');
              if (res.success) {
                setBookings((prev) =>
                  prev.map((b) => (b.numericId === booking.numericId ? { ...b, status: 'in_progress' } : b))
                );
                if (quickViewBooking && quickViewBooking.numericId === booking.numericId) {
                  setQuickViewBooking({ ...quickViewBooking, status: 'in_progress' });
                }
                showCustomAlert('Job Started', `Booking ${booking.bookingNumber} is now In Progress.`);
              } else {
                showCustomAlert('Update Failed', res.message);
              }
            } finally {
              setActionInProgressId(null);
            }
          },
        },
      ]
    );
  };

  const fetchServiceChargeDues = async () => {
    if (!activeProviderId) return;
    const res = await getProviderServiceChargesApi(activeProviderId);
    if (res.success) {
      setServiceChargeDue(res.totalDue);
      setWalletBalance(res.availableBalance);
    }
  };

  const handleShowQrModal = (booking: ProviderBooking) => {
    setQrModalBooking(booking);
  };

  const handleMarkBookingPaid = (booking: ProviderBooking) => {
    if (!activeProviderId) {
      showCustomAlert('Sign In Required', 'Please sign in to record payments.');
      return;
    }
    showCustomAlert(
      'Confirm Cash Payment',
      `Did you collect ₹${booking.price.toFixed(2)} in cash from the customer for booking ${booking.bookingNumber}?\n\nThis marks the booking as PAID and records ₹20.00 site service charge due to your account.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Cash Collected',
          onPress: async () => {
            stopIncomingBookingAlert({
              muteBookingId: booking.numericId,
              clearToast: true,
              clearNotification: true,
            });
            try {
              setActionInProgressId(booking.numericId);
              const res = await markBookingPaidApi(booking.numericId, activeProviderId);
              if (res.success) {
                setBookings((prev) =>
                  prev.map((b) =>
                    b.numericId === booking.numericId
                      ? { ...b, paymentStatus: 'PAID', paymentMethod: 'COD' }
                      : b
                  )
                );
                if (quickViewBooking && quickViewBooking.numericId === booking.numericId) {
                  setQuickViewBooking({ ...quickViewBooking, paymentStatus: 'PAID', paymentMethod: 'COD' });
                }
                fetchServiceChargeDues();
                showCustomAlert(
                  'Payment Marked as PAID! 🎉',
                  res.message + '\n\nNote: Please clear your site service charge to accept future bookings.'
                );
              } else {
                showCustomAlert('Payment Failed', res.message);
              }
            } finally {
              setActionInProgressId(null);
            }
          },
        },
      ]
    );
  };

  const handlePayServiceCharge = async (method: 'wallet' | 'online') => {
    if (!activeProviderId) return;
    setIsPayingDues(true);
    try {
      const res = await payProviderServiceChargeApi(activeProviderId, method);
      if (res.success) {
        setShowPayDuesModal(false);
        fetchServiceChargeDues();
        showCustomAlert('Dues Cleared! 🎉', res.message);
      } else {
        showCustomAlert('Payment Failed', res.message);
      }
    } finally {
      setIsPayingDues(false);
    }
  };

  const handleCompleteJob = (booking: ProviderBooking) => {
    if (!activeProviderId) {
      showCustomAlert('Sign In Required', 'Please sign in to complete jobs.');
      return;
    }
    showCustomAlert(
      'Complete Service',
      `Confirm service completion for booking ${booking.bookingNumber}? This will record revenue and conclude the booking.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Complete Job',
          onPress: async () => {
            stopIncomingBookingAlert({
              muteBookingId: booking.numericId,
              clearToast: true,
              clearNotification: true,
            });
            try {
              setActionInProgressId(booking.numericId);
              const res = await updateProviderBookingStatusApi(booking.numericId, 'completed', activeProviderId, undefined, booking.bookingDomain || 'vehicle');
              if (res.success) {
                setBookings((prev) =>
                  prev.map((b) => (b.numericId === booking.numericId ? { ...b, status: 'completed' } : b))
                );
                if (quickViewBooking && quickViewBooking.numericId === booking.numericId) {
                  setQuickViewBooking({ ...quickViewBooking, status: 'completed' });
                }
                showCustomAlert('Job Completed! 🎉', `Booking ${booking.bookingNumber} marked as completed.`);
              } else {
                showCustomAlert('Update Failed', res.message);
              }
            } finally {
              setActionInProgressId(null);
            }
          },
        },
      ]
    );
  };

  // ─── Save Profile Handler (Matching Service Provider index.php) ─────────────
  const buildProfilePayload = (overrides: Record<string, any> = {}) => ({
    full_name: formFullName,
    company_name: formCompanyName,
    company_badge: companyBadge,
    badge: providerRole,
    gender: formGender,
    dob: formDob,
    age: formAge,
    email: formEmail,
    phone: formPhone,
    alt_phone_number: formAltPhone,
    whatsapp_number: formWhatsapp,
    location_address: formAddress,
    other_address: formOtherAddress,
    permanent_address: formPermanentAddress,
    landmark: formLandmark,
    pincode: formPincode,
    city: formCity,
    state: formState,
    country: formCountry,
    about_me: formAboutMe,
    years_of_experience: formExperience,
    languages_spoken: formLanguages,
    preferred_work_type: formWorkType,
    working_hours: formWorkingHours,
    available_from: formAvailableFrom,
    service_description: formServiceDesc,
    hourly_rate: formHourlyRate,
    daily_rate: formDailyRate,
    monthly_rate: formMonthlyRate,
    expected_salary: formExpectedSalary,
    service_range_km: parseFloat(formRangeKm) || 10,
    latitude: String(mapLatitude),
    longitude: String(mapLongitude),
    ...overrides,
  });

  const handleSaveProfile = async () => {
    if (!activeProviderId) {
      Alert.alert('Sign In Required', 'Please sign in to save your profile.');
      return;
    }
    if (!formFullName || !formEmail || !formPhone) {
      Alert.alert('Missing Fields', 'Full Name, Email, and Phone Number are required.');
      return;
    }

    setIsSavingProfile(true);
    try {
      const res = await saveProviderProfileApi(activeProviderId, buildProfilePayload());

      if (res.success) {
        Alert.alert('Profile Saved', 'Your provider account details and completion progress have been updated!');
        setOpenProfileSection(null);
        loadLiveData(false);
      } else {
        Alert.alert('Save Failed', res.message);
      }
    } finally {
      setIsSavingProfile(false);
    }
  };

  // ─── Map Pinning Handlers (Matching toggleProfileMap & useProfileLiveLocation) ─
  const handleUseLiveLocation = async () => {
    setIsLocating(true);
    try {
      const res = await acquireDeviceLocation();
      const lat = res.latitude;
      const lng = res.longitude;
      setMapLatitude(lat);
      setMapLongitude(lng);
      setShowMapPopup(true);

      if (res.address) setFormAddress(res.address);
      if (res.landmark) setFormLandmark(res.landmark);
      if (res.pincode) setFormPincode(res.pincode);

      if (activeProviderId) {
        updateProviderLiveLocationApi({
          provider_id: activeProviderId,
          latitude: lat,
          longitude: lng,
          accuracy: 10,
          status: 'online',
        }).catch(() => {});
      }

      Alert.alert(
        '📍 Live Location Pinned',
        `Doorstep location set:\n\n${res.address}\n\nLandmark: ${res.landmark || 'Nearby'}\nPincode: ${res.pincode || '6-digit'}`
      );
    } catch (e) {
      Alert.alert('Live Location Set 📍', `Pin coordinates updated.`);
    } finally {
      setIsLocating(false);
    }
  };

  const handleNudgeCoords = async (dLat: number, dLng: number) => {
    const newLat = Number((mapLatitude + dLat).toFixed(6));
    const newLng = Number((mapLongitude + dLng).toFixed(6));
    setMapLatitude(newLat);
    setMapLongitude(newLng);
    setShowMapPopup(true);

    try {
      const res = await reverseGeocodeCoords(newLat, newLng);
      if (res.address) setFormAddress(res.address);
      if (res.landmark) setFormLandmark(res.landmark);
      if (res.pincode) setFormPincode(res.pincode);
    } catch (e) {}
  };

  const handleZoomIn = () => setMapZoom((prev) => Math.min(prev + 1, 19));
  const handleZoomOut = () => setMapZoom((prev) => Math.max(prev - 1, 12));
  const handleToggleLayer = () => setMapLayer((prev) => (prev === 'roadmap' ? 'satellite' : 'roadmap'));

  const handleSyncPinDetails = async () => {
    setIsLocating(true);
    try {
      const res = await reverseGeocodeCoords(mapLatitude, mapLongitude);
      if (res.address) setFormAddress(res.address);
      if (res.landmark) setFormLandmark(res.landmark);
      if (res.pincode) setFormPincode(res.pincode);
      setShowMapPopup(true);
      Alert.alert('Pin Synced 📍', `Address updated from pin:\n\n${res.address}`);
    } catch (e) {
      // ignore
    } finally {
      setIsLocating(false);
    }
  };

  const handleOpenExternalMap = () => {
    const url = `https://www.google.com/maps/search/?api=1&query=${mapLatitude},${mapLongitude}`;
    Linking.openURL(url).catch(() => {
      Alert.alert('Error', 'Unable to open Google Maps app.');
    });
  };

  // ─── Save Bank Account Handler ──────────────────────────────────────────────
  const handleSaveBankAccount = async () => {
    if (!activeProviderId) {
      Alert.alert('Sign In Required', 'Please sign in to save bank details.');
      return;
    }
    if (!bankHolderName || !bankName || !bankAccountNumber || !bankIfsc) {
      Alert.alert('Incomplete Bank Details', 'Account Holder Name, Bank Name, Account Number and IFSC Code are required.');
      return;
    }

    setIsSavingBank(true);
    try {
      const res = await saveProviderBankAccountApi(activeProviderId, {
        account_holder_name: bankHolderName,
        bank_name: bankName,
        account_number: bankAccountNumber,
        ifsc_code: bankIfsc,
        upi_id: bankUpi,
      });

      if (res.success) {
        Alert.alert('Bank Account Saved', 'Payout details saved successfully!');
        setBankModalVisible(false);
        loadLiveData(false);
      } else {
        Alert.alert('Update Failed', res.message);
      }
    } finally {
      setIsSavingBank(false);
    }
  };

  // ─── Register Shop or Company Handler ───────────────────────────────────────
  const handleRegisterCompany = async () => {
    if (!activeProviderId) return;
    if (!newCompanyName.trim()) {
      Alert.alert('Missing Name', `Please enter your ${companyModalBadge === 'shop' ? 'shop' : 'company'} name.`);
      return;
    }

    setIsRegisteringCompany(true);
    try {
      const res = await registerCompanyApi(activeProviderId, newCompanyName.trim(), companyModalBadge);
      if (res.success) {
        Alert.alert(
          `${companyModalBadge === 'shop' ? 'Shop' : 'Company'} Registered! 🎉`,
          res.message || 'Business name registered and branches unlocked.'
        );
        setCompanyModalVisible(false);
        setNewCompanyName('');
        loadLiveData(false);
      } else {
        Alert.alert('Registration Failed', res.message);
      }
    } finally {
      setIsRegisteringCompany(false);
    }
  };

  // ─── Register as a Shop Form Handler (Inline on Profile Page) ──────────────
  const handleRegisterShopForm = async () => {
    if (!activeProviderId) {
      Alert.alert('Sign In Required', 'Please sign in to register your shop.');
      return;
    }
    const cleanShopName = shopFormName.trim();
    if (!cleanShopName) {
      Alert.alert('Shop Name Required', 'Please enter your Shop or Business Name.');
      return;
    }

    setIsRegisteringShop(true);
    try {
      const regRes = await registerCompanyApi(activeProviderId, cleanShopName, shopFormBadge);
      if (!regRes.success) {
        Alert.alert('Registration Failed', regRes.message);
        return;
      }

      const nextPhone = shopFormPhone.trim() || formPhone;
      const nextAddress = shopFormAddress.trim() || formAddress;
      const nextHours = shopFormHours.trim() || formWorkingHours;
      const nextDesc = shopFormDesc.trim() || formServiceDesc;

      if (
        nextPhone !== formPhone ||
        nextAddress !== formAddress ||
        nextHours !== formWorkingHours ||
        nextDesc !== formServiceDesc
      ) {
        await saveProviderProfileApi(
          activeProviderId,
          buildProfilePayload({
            company_name: cleanShopName,
            company_badge: shopFormBadge,
            badge: 'owner',
            phone: nextPhone,
            location_address: nextAddress,
            working_hours: nextHours,
            service_description: nextDesc,
          })
        );
      }

      setFormCompanyName(cleanShopName);
      setCompanyBadge(shopFormBadge);
      setProviderRole('owner');
      setOpenProfileSection(null);
      Alert.alert(
        shopFormBadge === 'shop' ? 'Registered as a Shop! 🏪' : 'Registered as a Company! 🏢',
        regRes.message || 'Your shop profile is now active and branches/staff are unlocked.'
      );
      loadLiveData(false);
    } finally {
      setIsRegisteringShop(false);
    }
  };

  const handleLocateShopAddress = async () => {
    setIsLocating(true);
    try {
      const res = await acquireDeviceLocation();
      if (res.address) setShopFormAddress(res.address);
      if (res.latitude) setMapLatitude(res.latitude);
      if (res.longitude) setMapLongitude(res.longitude);
      if (res.landmark) setFormLandmark(res.landmark);
      if (res.pincode) setFormPincode(res.pincode);
    } catch (_) {
      Alert.alert('Location Notice', 'Could not detect current GPS address.');
    } finally {
      setIsLocating(false);
    }
  };

  // ─── Pin Branch Location Handler ───────────────────────────────────────────
  const handlePinBranchLocation = async () => {
    setIsLocatingBranch(true);
    try {
      const res = await acquireDeviceLocation();
      if (res.address) setNewBranchAddress(res.address);
      if (res.landmark) setNewBranchLandmark(res.landmark);
      if (res.pincode) setNewBranchPincode(res.pincode);
      Alert.alert('Branch Location Pinned 📍', `Branch doorstep address detected:\n\n${res.address}`);
    } catch (e) {
      Alert.alert('Location Notice', 'Could not resolve branch location.');
    } finally {
      setIsLocatingBranch(false);
    }
  };

  // ─── Add Branch Handler ────────────────────────────────────────────────────
  const handleAddBranch = async () => {
    if (!activeProviderId) return;
    if (!newBranchName.trim()) {
      Alert.alert('Missing Branch Name', 'Please enter a name for this branch.');
      return;
    }

    setIsAddingBranch(true);
    try {
      const res = await addBranchApi(activeProviderId, {
        branch_name: newBranchName.trim(),
        phone: newBranchPhone.trim(),
        address: newBranchAddress.trim(),
        landmark: newBranchLandmark.trim(),
        pincode: newBranchPincode.trim(),
      });

      if (res.success) {
        Alert.alert('Branch Added! 📍', res.message || 'Branch location added successfully.');
        setBranchModalVisible(false);
        setNewBranchName('');
        setNewBranchPhone('');
        setNewBranchAddress('');
        setNewBranchLandmark('');
        setNewBranchPincode('');
        loadLiveData(false);
      } else {
        Alert.alert('Failed to Add Branch', res.message);
      }
    } finally {
      setIsAddingBranch(false);
    }
  };


  // ─── Provider Avatar Upload via ScalePixel (In-App Flow with Security Gate) ───
  const promptAvatarSource = () => {
    if (!activeProviderId) {
      Alert.alert('Sign In Required', 'Please sign in to update your profile photo.');
      return;
    }

    // SECURITY GATE: Prevent unauthorized/unverified profile picture changes before ID approval
    if (!isProviderIdApproved()) {
      Alert.alert(
        'ID Approval Required 🛡️',
        'To prevent impersonation and maintain trust on ServEasy, custom gallery photo uploads are unlocked only after your Government ID & Live Verification Selfie are approved.\n\nYou can take your live verification selfie right now using your device front camera!',
        [
          { text: 'Take Live Selfie 📸', onPress: () => handleCaptureLiveSelfie() },
          { text: 'Submit Govt ID 🪪', onPress: () => setKycModalVisible(true) },
          { text: 'Cancel', style: 'cancel' },
        ]
      );
      return;
    }

    // Pre-warm ScalePixel in background while user selects photo so compression completes in <1s
    fetch('https://scalepixel.onrender.com/api/v1/compress.php').catch(() => {});
    setAvatarPickerModalVisible(true);
  };

  const handlePickAndUploadAvatar = async (source: 'camera' | 'gallery') => {
    if (source === 'gallery' && !isProviderIdApproved()) {
      Alert.alert('Access Restricted 🛡️', 'Gallery uploads are locked until your Government ID and Live Selfie are approved.');
      return;
    }

    let ImagePicker: any = null;
    try {
      ImagePicker = require('expo-image-picker');
    } catch (_) {
      ImagePicker = null;
    }

    if (!ImagePicker || (!ImagePicker.launchImageLibraryAsync && !ImagePicker.launchCameraAsync)) {
      Alert.alert(
        'APK Update Required',
        'Direct in-app camera and gallery require the updated ServEasy Provider APK (v1.0.8).\n\nPlease install the updated APK on your device to pick photos directly inside the app.',
        [{ text: 'OK', style: 'cancel' }]
      );
      return;
    }

    try {
      let result;
      if (source === 'camera') {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Permission Denied', 'Camera permission is required to capture your photo.');
          return;
        }
        result = await ImagePicker.launchCameraAsync({
          allowsEditing: false,
          quality: 0.8,
        });
      } else {
        // Modern Android Photo Picker does not require storage permissions
        try {
          if (ImagePicker.getMediaLibraryPermissionsAsync) {
            const perm = await ImagePicker.getMediaLibraryPermissionsAsync();
            if (!perm.granted && perm.canAskAgain && ImagePicker.requestMediaLibraryPermissionsAsync) {
              await ImagePicker.requestMediaLibraryPermissionsAsync();
            }
          }
        } catch (_) {}

        result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ImagePicker.MediaTypeOptions ? ImagePicker.MediaTypeOptions.Images : ['images'],
          allowsEditing: false,
          quality: 0.8,
        });
      }

      if (result.canceled || !result.assets || !result.assets[0]?.uri) {
        return;
      }

      const selectedUri = result.assets[0].uri;
      setIsUploadingAvatar(true);

      // Single-hop upload: backend deletes old photo, compresses to WebP, and saves on ServEasy Media Server
      const uploadResult = await uploadProviderAvatarToScalePixel(selectedUri, activeProviderId!);

      if (uploadResult.success && uploadResult.downloadUrl) {
        const newAvatarUrl = uploadResult.downloadUrl;

        // Persist avatar in DB only if not already saved by the single-hop backend endpoint
        if (!uploadResult.alreadySavedInDb) {
          await updateProviderAvatarApi(activeProviderId!, newAvatarUrl);
        }

        // Update local React state instantly
        setLocalAvatarUrl(newAvatarUrl);
        setProfileData((prev) => (prev ? { ...prev, avatar_url: newAvatarUrl } : ({ avatar_url: newAvatarUrl } as any)));
        setProviderUser((prev) => (prev ? { ...prev, avatar_url: newAvatarUrl } : ({ avatar_url: newAvatarUrl } as any)));

        // Update AsyncStorage
        const cached = await getStoredProviderUser();
        if (cached) {
          cached.avatar_url = newAvatarUrl;
          await storeProviderUser(cached);
        } else if (providerUser) {
          await storeProviderUser({ ...providerUser, avatar_url: newAvatarUrl });
        }
        if (activeProviderId) {
          await AsyncStorage.setItem(`@serveasy_avatar_${activeProviderId}`, newAvatarUrl);
        }

        Alert.alert(
          'Photo Uploaded Successfully! ✅',
          'Your profile photo has been optimized to WebP and updated across your profile!'
        );
      } else {
        Alert.alert('Upload Failed', uploadResult.message || 'ScalePixel could not process the photo.');
      }
    } catch (err: any) {
      console.error('[Avatar] In-app upload error:', err);
      Alert.alert('Upload Error', err?.message || 'Failed to capture or upload photo.');
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  // ─── Real Native Camera Live Verification Selfie (5th Pillar) ─────────────
  const handleCaptureLiveSelfie = async () => {
    if (!activeProviderId) {
      Alert.alert('Sign In Required', 'Please sign in to complete live selfie verification.');
      return;
    }

    let ImagePicker: any = null;
    try {
      ImagePicker = require('expo-image-picker');
    } catch (_) {
      ImagePicker = null;
    }

    if (!ImagePicker || !ImagePicker.launchCameraAsync) {
      Alert.alert(
        'Camera Required',
        'Live verification selfie requires camera access on the ServEasy Provider app.\n\nPlease ensure camera hardware is enabled.',
        [{ text: 'OK', style: 'cancel' }]
      );
      return;
    }

    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Camera permission is required to capture your live verification selfie.');
        return;
      }

      setIsCapturingSelfie(true);
      // Strictly real front camera with native face framing
      const cameraTypeVal = ImagePicker.CameraType?.front ?? 'front';
      const result = await ImagePicker.launchCameraAsync({
        cameraType: cameraTypeVal,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });

      if (result.canceled || !result.assets || !result.assets[0]?.uri) {
        setIsCapturingSelfie(false);
        return;
      }

      const selfieUri = result.assets[0].uri;
      setLiveToast({
        id: Date.now(),
        title: 'Analyzing Live Selfie',
        message: 'Uploading and processing real camera verification selfie...',
        type: 'info',
      });

      // Single-hop selfie upload & DB verification update
      const uploadRes = await uploadProviderDocToScalePixel(selfieUri, activeProviderId, 'selfie');
      if (uploadRes.success && uploadRes.downloadUrl) {
        const selfieUrl = uploadRes.downloadUrl;

        // Submit to backend only if not already saved by single-hop endpoint
        const subRes = uploadRes.alreadySavedInDb
          ? { success: true, message: uploadRes.message || 'Live selfie saved!' }
          : await submitProviderLiveSelfieApi(activeProviderId, selfieUrl);
        if (subRes.success) {
          // Update profile photo and local state
          setLocalAvatarUrl(selfieUrl);
          setProfileData((prev) => (prev ? { ...prev, avatar_url: selfieUrl } : ({ avatar_url: selfieUrl } as any)));
          setProviderUser((prev) => (prev ? { ...prev, avatar_url: selfieUrl } : ({ avatar_url: selfieUrl } as any)));

          const cached = await getStoredProviderUser();
          if (cached) {
            cached.avatar_url = selfieUrl;
            await storeProviderUser(cached);
          }
          await AsyncStorage.setItem(`@serveasy_avatar_${activeProviderId}`, selfieUrl);

          Alert.alert(
            'Live Selfie Captured! ✅',
            'Your real live camera selfie has been successfully recorded and submitted as your 5th trust verification pillar.'
          );
          loadLiveData(false);
        } else {
          Alert.alert('Submission Failed', subRes.message || 'Could not record live selfie.');
        }
      } else {
        Alert.alert('Upload Failed', uploadRes.message || 'ScalePixel could not process your selfie.');
      }
    } catch (err: any) {
      console.error('[Live Selfie] Error:', err);
      Alert.alert('Capture Error', err?.message || 'Failed to capture live selfie.');
    } finally {
      setIsCapturingSelfie(false);
    }
  };

  // ─── Document KYC Photo Picker (Front & Back) ──────────────────────────────
  const handlePickKycDocImage = async (side: 'front' | 'back', source: 'camera' | 'gallery') => {
    if (!activeProviderId) {
      Alert.alert('Sign In Required', 'Please sign in to upload ID documents.');
      return;
    }

    let ImagePicker: any = null;
    try {
      ImagePicker = require('expo-image-picker');
    } catch (_) {
      ImagePicker = null;
    }

    if (!ImagePicker) {
      Alert.alert('Error', 'Image picker is not available on this device.');
      return;
    }

    try {
      let result;
      if (source === 'camera') {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Permission Denied', 'Camera permission is required to photograph your ID document.');
          return;
        }
        result = await ImagePicker.launchCameraAsync({
          allowsEditing: false,
          quality: 0.85,
        });
      } else {
        result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ImagePicker.MediaTypeOptions ? ImagePicker.MediaTypeOptions.Images : ['images'],
          allowsEditing: false,
          quality: 0.85,
        });
      }

      if (result.canceled || !result.assets || !result.assets[0]?.uri) {
        return;
      }

      const pickedUri = result.assets[0].uri;
      if (side === 'front') setIsUploadingKycFront(true);
      else setIsUploadingKycBack(true);

      const uploadRes = await uploadProviderDocToScalePixel(pickedUri, activeProviderId, side);
      if (uploadRes.success && uploadRes.downloadUrl) {
        if (side === 'front') {
          setKycFrontImage(uploadRes.downloadUrl);
        } else {
          setKycBackImage(uploadRes.downloadUrl);
        }
        setLiveToast({
          id: Date.now(),
          title: `${side === 'front' ? 'Front' : 'Back'} Photo Ready`,
          message: 'Document photo uploaded and optimized successfully.',
          type: 'success',
        });
      } else {
        Alert.alert('Upload Failed', uploadRes.message || 'ScalePixel could not process document photo.');
      }
    } catch (err: any) {
      console.error('[KYC Doc] Upload error:', err);
      Alert.alert('Upload Error', err?.message || 'Failed to upload document photo.');
    } finally {
      if (side === 'front') setIsUploadingKycFront(false);
      else setIsUploadingKycBack(false);
    }
  };

  // ─── Submit Government ID Proof Document ─────────────────────────────────────
  const handleSubmitKycDocument = async () => {
    if (!activeProviderId) {
      Alert.alert('Sign In Required', 'Please sign in to submit KYC documents.');
      return;
    }
    if (!kycIdNumber || kycIdNumber.trim().length < 4) {
      Alert.alert('Invalid ID Number', 'Please enter a valid Government ID / Document Number.');
      return;
    }
    if (!kycFrontImage) {
      Alert.alert('Front Photo Required', 'Please capture or upload the front photo of your Government ID.');
      return;
    }

    setIsSubmittingKyc(true);
    try {
      const res = await submitProviderKycApi(activeProviderId, {
        id_type: kycIdType,
        id_number: kycIdNumber.trim(),
        id_front_image: kycFrontImage,
        id_back_image: kycBackImage || undefined,
      });

      if (res.success) {
        setKycModalVisible(false);
        Alert.alert(
          'Government ID Submitted! 🪪',
          'Your ID verification documents have been submitted and are now under review by the ServEasy administration team.'
        );
        loadLiveData(false);
      } else {
        Alert.alert('Submission Failed', res.message || 'Could not submit KYC document.');
      }
    } catch (err: any) {
      Alert.alert('Submission Error', err?.message || 'Network error submitting KYC document.');
    } finally {
      setIsSubmittingKyc(false);
    }
  };

  // ─── Unified 5-Step ID Verification Wizard Handlers (Local until Step 5 Submit) ───
  const handleDetectWizardLocation = async () => {
    setIsDetectingWizLoc(true);
    try {
      const res = await acquireDeviceLocation();
      setWizLat(res.latitude);
      setWizLng(res.longitude);
      if (res.address) setWizAddress(res.address);
      if (res.landmark) setWizLandmark(res.landmark);
      if (res.pincode) setWizPincode(res.pincode);
      setLiveToast({
        id: Date.now(),
        title: 'Location Detected',
        message: 'Address auto-filled locally. Tap Next to continue.',
        type: 'success',
      });
    } catch (_) {
      Alert.alert('Location Error', 'Could not detect current GPS location. Please enter your address manually.');
    } finally {
      setIsDetectingWizLoc(false);
    }
  };

  const handlePickWizardDocImage = async (side: 'front' | 'back', source: 'camera' | 'gallery') => {
    let ImagePicker: any = null;
    try {
      ImagePicker = require('expo-image-picker');
    } catch (_) {
      ImagePicker = null;
    }
    if (!ImagePicker) {
      Alert.alert('Unavailable', 'Image picker is not available on this device.');
      return;
    }
    try {
      let result: any;
      if (source === 'camera') {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Permission Denied', 'Camera permission is required to photograph your ID document.');
          return;
        }
        result = await ImagePicker.launchCameraAsync({ allowsEditing: false, quality: 0.45, base64: true });
      } else {
        result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ImagePicker.MediaTypeOptions ? ImagePicker.MediaTypeOptions.Images : ['images'],
          allowsEditing: false,
          quality: 0.45,
          base64: true,
        });
      }
      if (result?.canceled || !result?.assets?.[0]?.uri) return;
      const localUri = result.assets[0].uri;
      const assetB64 = result.assets[0].base64 || null;
      if (side === 'front') {
        setWizFrontImageUri(localUri);
        setWizFrontBase64(assetB64);
      } else {
        setWizBackImageUri(localUri);
        setWizBackBase64(assetB64);
      }
    } catch (err: any) {
      Alert.alert('Selection Error', err?.message || 'Could not select document image.');
    }
  };

  const handleCaptureWizardSelfie = async () => {
    let ImagePicker: any = null;
    try {
      ImagePicker = require('expo-image-picker');
    } catch (_) {
      ImagePicker = null;
    }
    if (!ImagePicker || !ImagePicker.launchCameraAsync) {
      Alert.alert('Camera Required', 'Live verification selfie requires camera access on your device.');
      return;
    }
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Camera permission is required to capture your live selfie.');
        return;
      }
      const cameraTypeVal = ImagePicker.CameraType?.front ?? 'front';
      const result = await ImagePicker.launchCameraAsync({
        cameraType: cameraTypeVal,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.45,
        base64: true,
      });
      if (result?.canceled || !result?.assets?.[0]?.uri) return;
      setWizSelfieImageUri(result.assets[0].uri);
      setWizSelfieBase64(result.assets[0].base64 || null);
    } catch (err: any) {
      Alert.alert('Camera Error', err?.message || 'Could not capture live selfie.');
    }
  };

  const computeAgeFromDob = (dobStr: string): string => {
    const m = dobStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return '';
    const y = Number(m[1]);
    const mo = Number(m[2]) - 1;
    const d = Number(m[3]);
    const birth = new Date(y, mo, d);
    const now = new Date();
    if (isNaN(birth.getTime()) || birth > now) return '';
    let calcAge = now.getFullYear() - birth.getFullYear();
    const md = now.getMonth() - birth.getMonth();
    if (md < 0 || (md === 0 && now.getDate() < birth.getDate())) calcAge--;
    return calcAge > 0 && calcAge < 120 ? String(calcAge) : '';
  };

  const openDobCalendar = (target: 'wiz' | 'profile') => {
    const existing = (target === 'wiz' ? wizDob : formDob).trim();
    const m = existing.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) {
      setDobCalYear(Number(m[1]));
      setDobCalMonth(Math.max(0, Math.min(11, Number(m[2]) - 1)));
    } else {
      setDobCalYear(1995);
      setDobCalMonth(0);
    }
    setDobYearPickerOpen(false);
    setDobCalendarTarget(target);
  };

  const validateWizardStep = (step: 1 | 2 | 3 | 4 | 5 | 6): boolean => {
    if (step === 1) {
      if (wizFullName.trim().length < 2) {
        Alert.alert('Personal Info Required', 'Please enter your full name before proceeding.');
        return false;
      }
      if (!wizGender.trim()) {
        Alert.alert('Personal Info Required', 'Please select your gender before proceeding.');
        return false;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(wizDob.trim())) {
        Alert.alert('Personal Info Required', 'Please enter your Date of Birth in YYYY-MM-DD format.');
        return false;
      }
      const ageNum = Number(wizAge.trim());
      if (!wizAge.trim() || !Number.isFinite(ageNum) || ageNum <= 0) {
        Alert.alert('Personal Info Required', 'Please enter a valid age.');
        return false;
      }
      return true;
    }
    if (step === 2) {
      const digits = wizPhone.replace(/[^0-9]/g, '');
      if (digits.length < 10) {
        Alert.alert('Invalid Phone', 'Please enter a valid 10-digit primary phone number.');
        return false;
      }
      return true;
    }
    if (step === 3) {
      const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(wizEmail.trim());
      if (!emailOk) {
        Alert.alert('Invalid Email', 'Please enter a valid email address.');
        return false;
      }
      return true;
    }
    if (step === 4) {
      if (wizAddress.trim().length < 5) {
        Alert.alert('Address Required', 'Please enter your complete workshop or residential address.');
        return false;
      }
      return true;
    }
    if (step === 5) {
      if (wizIdNumber.trim().length < 4) {
        Alert.alert('ID Number Required', 'Please enter a valid Government ID / Document number.');
        return false;
      }
      if (!wizFrontImageUri) {
        Alert.alert('Front Photo Required', 'Please capture or upload the front photo of your Government ID.');
        return false;
      }
      return true;
    }
    if (!wizSelfieImageUri) {
      Alert.alert('Live Selfie Required', 'Please capture a live front-camera selfie before submitting.');
      return false;
    }
    return true;
  };

  const handleWizardNext = () => {
    if (!validateWizardStep(wizStep)) return;
    if (wizStep < 6) {
      setWizStep((prev) => (prev < 6 ? ((prev + 1) as 1 | 2 | 3 | 4 | 5 | 6) : 6));
    }
  };

  const handleSubmitFullVerification = async () => {
    if (!activeProviderId) {
      Alert.alert('Sign In Required', 'Please sign in to submit verification.');
      return;
    }
    for (const s of [1, 2, 3, 4, 5, 6] as const) {
      if (!validateWizardStep(s)) {
        setWizStep(s);
        return;
      }
    }
    if (isSubmittingFullVerification) return;

    setIsSubmittingFullVerification(true);
    try {
      const res = await submitFullProviderVerificationApi(activeProviderId, {
        full_name: wizFullName.trim(),
        gender: wizGender.trim(),
        dob: wizDob.trim() || undefined,
        age: wizAge.trim() || undefined,
        whatsapp_number: wizWhatsapp.trim() || undefined,
        phone: wizPhone.trim(),
        alt_phone_number: wizAltPhone.trim() || undefined,
        email: wizEmail.trim(),
        location_address: wizAddress.trim(),
        other_address: wizOtherAddress.trim() || undefined,
        landmark: wizLandmark.trim() || undefined,
        pincode: wizPincode.trim() || undefined,
        latitude: wizLat,
        longitude: wizLng,
        id_type: wizIdType,
        id_number: wizIdNumber.trim(),
        id_front_uri: wizFrontImageUri!,
        id_front_base64: wizFrontBase64,
        id_back_uri: wizBackImageUri || undefined,
        id_back_base64: wizBackBase64,
        selfie_uri: wizSelfieImageUri!,
        selfie_base64: wizSelfieBase64,
      });

      if (res.success) {
        setFormFullName(wizFullName.trim());
        setFormGender(wizGender.trim());
        setFormDob(wizDob.trim());
        setFormAge(wizAge.trim());
        setFormWhatsapp(wizWhatsapp.trim());
        setFormPhone(wizPhone.trim());
        setFormAltPhone(wizAltPhone.trim());
        setFormEmail(wizEmail.trim());
        setFormAddress(wizAddress.trim());
        setFormOtherAddress(wizOtherAddress.trim());
        setFormLandmark(wizLandmark.trim());
        setFormPincode(wizPincode.trim());
        if (typeof wizLat === 'number') setMapLatitude(wizLat);
        if (typeof wizLng === 'number') setMapLongitude(wizLng);

        if (res.selfie_url) {
          setLocalAvatarUrl(res.selfie_url);
          setProviderUser((prev) => (prev ? { ...prev, avatar_url: res.selfie_url } : prev));
          const cached = await getStoredProviderUser();
          if (cached) {
            cached.avatar_url = res.selfie_url;
            await storeProviderUser(cached);
          }
          await AsyncStorage.setItem(`@serveasy_avatar_${activeProviderId}`, res.selfie_url);
        }

        setProfileData((prev) =>
          prev
            ? {
                ...prev,
                full_name: wizFullName.trim(),
                gender: wizGender.trim(),
                dob: wizDob.trim(),
                age: wizAge.trim() ? Number(wizAge.trim()) : prev.age,
                whatsapp_number: wizWhatsapp.trim(),
                phone: wizPhone.trim(),
                alt_phone_number: wizAltPhone.trim(),
                email: wizEmail.trim(),
                location_address: wizAddress.trim(),
                other_address: wizOtherAddress.trim(),
                landmark: wizLandmark.trim(),
                pincode: wizPincode.trim(),
                verified_status: res.verified_status || 'under_review',
                avatar_url: res.selfie_url || prev.avatar_url,
                progress: res.progress || prev.progress,
              }
            : prev
        );
        setWizForceEdit(false);
        setWizInitializedForId(null);
        loadLiveData(false);
        Alert.alert(
          'Verification Submitted! ✅',
          'All 6 verification steps were saved together in one request and sent for Admin approval.'
        );
      } else {
        Alert.alert('Submission Failed', res.message || 'Could not submit verification details.');
      }
    } catch (err: any) {
      Alert.alert('Network Error', err?.message || 'Error while submitting verification.');
    } finally {
      setIsSubmittingFullVerification(false);
    }
  };

  const getServiceApprovalMeta = (approvalStatus?: string) => {
    const norm = (approvalStatus || 'pending').toLowerCase();
    if (norm === 'approved') {
      return {
        label: 'Approved',
        bg: 'rgba(48, 209, 88, 0.14)',
        border: 'rgba(48, 209, 88, 0.35)',
        color: '#30D158',
        icon: 'check-decagram' as const,
      };
    }
    if (norm === 'rejected') {
      return {
        label: 'Rejected',
        bg: 'rgba(255, 69, 58, 0.14)',
        border: 'rgba(255, 69, 58, 0.35)',
        color: '#FF453A',
        icon: 'close-circle' as const,
      };
    }
    return {
      label: 'Pending Approval',
      bg: 'rgba(255, 193, 7, 0.16)',
      border: 'rgba(255, 193, 7, 0.40)',
      color: '#F59E0B',
      icon: 'clock-outline' as const,
    };
  };

  const promptIdVerificationRequired = () => {
    const hasSubmittedId = Boolean(profileData?.progress?.pillars?.id_proof?.val);
    let msg = 'Provider ID verification is required before adding services. Please submit your Government ID Proof first.';
    if (idProofStatus === 'rejected') {
      msg = 'Your Government ID verification was rejected. Please resubmit a valid ID Proof before adding services.';
    } else if (idProofStatus === 'under_review' || (idProofStatus === 'pending' && hasSubmittedId)) {
      msg = 'Your Government ID Proof is currently under admin review. You can add services once your ID verification is approved.';
    }
    Alert.alert(
      'ID Verification Required',
      msg,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Verify ID Now', onPress: () => setActiveSection('verification') },
      ]
    );
  };

  const openAddServiceModal = () => {
    if (!isProviderIdVerified) {
      promptIdVerificationRequired();
      return;
    }
    setAddServiceDraft(createEmptyServiceDraft());
    setAddSubDropdownOpen(false);
    setAddModeDropdownOpen(false);
    setAddServiceModalVisible(true);
  };

  const launchServiceImagePicker = async (source: 'camera' | 'gallery', target: 'add' | 'edit') => {
    let ImagePicker: any = null;
    try {
      ImagePicker = require('expo-image-picker');
    } catch (_) {
      ImagePicker = null;
    }
    if (!ImagePicker || (!ImagePicker.launchImageLibraryAsync && !ImagePicker.launchCameraAsync)) {
      Alert.alert('Unavailable', 'Image picker requires Camera/Gallery access on this device.');
      return;
    }

    try {
      let result: any;
      if (source === 'camera') {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Permission Denied', 'Camera permission is required to capture a service image.');
          return;
        }
        result = await ImagePicker.launchCameraAsync({ allowsEditing: false, quality: 0.85 });
      } else {
        try {
          if (ImagePicker.getMediaLibraryPermissionsAsync) {
            const perm = await ImagePicker.getMediaLibraryPermissionsAsync();
            if (!perm.granted && perm.canAskAgain && ImagePicker.requestMediaLibraryPermissionsAsync) {
              await ImagePicker.requestMediaLibraryPermissionsAsync();
            }
          }
        } catch (_) {}
        result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ImagePicker.MediaTypeOptions ? ImagePicker.MediaTypeOptions.Images : ['images'],
          allowsEditing: false,
          quality: 0.85,
        });
      }

      if (!result?.canceled && result?.assets?.[0]?.uri) {
        const uri = result.assets[0].uri;
        if (target === 'add') {
          setAddServiceDraft((prev) => ({ ...prev, localImageUri: uri }));
        } else {
          setEditServiceDraft((prev) => ({ ...prev, localImageUri: uri }));
        }
      }
    } catch (err: any) {
      Alert.alert('Image Error', err?.message || 'Could not select service image.');
    }
  };

  const handlePickServiceImage = (target: 'add' | 'edit') => {
    if (Platform.OS === 'web') {
      launchServiceImagePicker('gallery', target);
      return;
    }
    Alert.alert('Service Image (Optional)', 'Choose how to add a service photo:', [
      { text: 'Camera', onPress: () => launchServiceImagePicker('camera', target) },
      { text: 'Photo Library', onPress: () => launchServiceImagePicker('gallery', target) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const parseWorksLines = (raw: string): string[] =>
    raw
      .split(/[\r\n,]+/)
      .map((item) => item.trim())
      .filter(Boolean);

  const handleAddService = async () => {
    if (!isProviderIdVerified) {
      setAddServiceModalVisible(false);
      promptIdVerificationRequired();
      return;
    }
    const cleanName = addServiceDraft.name.trim();
    const cleanDesc = addServiceDraft.description.trim();
    const cleanSub = addServiceDraft.subcategory.trim();
    const priceNum = parseFloat(addServiceDraft.rate);
    const durNum = parseInt(addServiceDraft.duration, 10);

    if (!cleanName || !cleanDesc || !cleanSub || isNaN(priceNum) || priceNum <= 0 || isNaN(durNum) || durNum <= 0) {
      Alert.alert('Missing Info', 'Please fill in Service Name, Description, Subcategory, Base Price, and Duration.');
      return;
    }
    if (isSavingService) return;

    const matchedSubId =
      addServiceDraft.subcategoryId ??
      subcategoriesList.find((item) => item.name.toLowerCase() === cleanSub.toLowerCase())?.id;
    const isParts = isPartsServiceSelection(cleanName, cleanSub, matchedSubId);
    const isHomeMaint = isHomeMaintenanceSelection(cleanName, cleanSub, matchedSubId);
    const cleanVehicleTypes = isParts
      ? addServiceDraft.vehicleTypes.filter(Boolean)
      : [];
    const cleanTradeVariants = isHomeMaint
      ? addServiceDraft.tradeVariants
          .filter((t) => !!t.trade)
          .map((t) => {
            const p = parseFloat(String(t.price || ''));
            return !isNaN(p) && p > 0 ? { trade: t.trade, price: p } : { trade: t.trade };
          })
      : [];
    if (isParts && cleanVehicleTypes.length === 0) {
      Alert.alert(
        'Vehicle Category Required',
        'Please select at least one vehicle category (Bike, Scooter, Car, SUV, or Luxury Car) for Vehicle Parts.'
      );
      return;
    }
    if (isHomeMaint && cleanTradeVariants.length === 0) {
      Alert.alert(
        'Trade Skill Required',
        'Please select at least one supported trade (Plumbing, Electrical, Carpentry, Wall Fix, or General) for Home Maintenance.'
      );
      return;
    }
    const finalMode: ServiceModeValue = resolveServiceModeForCategory(
      addServiceDraft.serviceMode,
      cleanName,
      cleanSub,
      matchedSubId
    );
    const worksArr = parseWorksLines(addServiceDraft.worksListText);
    const cleanAddons = addServiceDraft.addons
      .map((a) => ({ name: (a.name || '').trim(), price: Math.max(0, Number(a.price) || 0) }))
      .filter((a) => a.name.length > 0);
    const rangeKm = Math.max(1, Math.min(200, Math.round(addServiceDraft.rangeKm || 10)));

    setIsSavingService(true);
    try {
      let uploadedImageUrl: string | undefined;
      if (addServiceDraft.localImageUri && activeProviderId) {
        const upRes = await uploadProviderServiceImageToMediaServer(addServiceDraft.localImageUri, activeProviderId);
        if (!upRes.success || !upRes.downloadUrl) {
          Alert.alert('Image Upload Failed', upRes.message || 'Could not upload service image. Please try again or remove the image.');
          return;
        }
        uploadedImageUrl = upRes.downloadUrl;
      }

      const tempIdNum = Math.floor(100 + Math.random() * 900);
      const tempId = `#${tempIdNum}`;
      const newService: ProviderServiceItem = {
        id: tempId,
        numericId: tempIdNum,
        name: cleanName,
        subcategory: cleanSub,
        subcategoryId: matchedSubId,
        description: cleanDesc,
        worksList: worksArr,
        serviceMode: finalMode,
        vehicleTypes: cleanVehicleTypes.length > 0 ? cleanVehicleTypes : undefined,
        tradeVariants: cleanTradeVariants.length > 0 ? cleanTradeVariants : undefined,
        serviceRangeKm: rangeKm,
        addons: cleanAddons,
        primaryImage: uploadedImageUrl || null,
        rate: `₹${priceNum.toFixed(2)}`,
        duration: `${durNum} mins`,
        price: priceNum,
        isActive: false,
        approvalStatus: 'pending',
      };
      setServices((prev) => [newService, ...prev]);

      if (activeProviderId) {
        const res = await createProviderServiceApi(activeProviderId, {
          name: cleanName,
          description: cleanDesc,
          works_list: worksArr,
          service_mode: finalMode,
          vehicle_types: cleanVehicleTypes.length > 0 ? cleanVehicleTypes : undefined,
          trade_variants: cleanTradeVariants.length > 0 ? cleanTradeVariants : undefined,
          service_range_km: rangeKm,
          addons: cleanAddons,
          image_url: uploadedImageUrl,
          base_price: priceNum,
          duration_minutes: durNum,
          subcategory_id: matchedSubId,
          subcategory_name: cleanSub,
        });
        if (!res.success) {
          setServices((prev) => prev.filter((s) => s.id !== tempId));
          Alert.alert('Could Not Add Service', res.message || 'Please check your profile verification status.');
          return;
        }
        loadLiveData(false);
        Alert.alert('Submitted for Approval', 'Your service has been added and is pending Admin approval before going live.');
      }

      setAddServiceDraft(createEmptyServiceDraft());
      setAddSubDropdownOpen(false);
      setAddModeDropdownOpen(false);
      setAddServiceModalVisible(false);
    } catch (e) {
      Alert.alert('Error', 'Network error while adding service.');
    } finally {
      setIsSavingService(false);
    }
  };

  const handleDeleteService = (target: ProviderServiceItem | string) => {
    const item = typeof target === 'string' ? services.find((s) => s.id === target) : target;
    const targetId = typeof target === 'string' ? target : target.id;
    const numericId = item?.numericId || Number(String(targetId).replace(/[^0-9]/g, ''));

    Alert.alert(
      'Delete Service',
      `Are you sure you want to delete "${item?.name || 'this service'}"? This action cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            if (!activeProviderId || !numericId) {
              setServices((prev) => prev.filter((s) => s.id !== targetId));
              return;
            }
            const res = await deleteProviderServiceApi(numericId, activeProviderId);
            if (res.success) {
              setServices((prev) => prev.filter((s) => s.id !== targetId));
              setLiveToast({
                id: Date.now(),
                title: 'Service Deleted',
                message: res.message || 'Service removed successfully.',
                type: 'success',
              });
              loadLiveData(false);
            } else {
              Alert.alert('Delete Failed', res.message || 'Could not delete this service.');
            }
          },
        },
      ]
    );
  };

  const handleOpenEditService = (service: ProviderServiceItem) => {
    setEditingService(service);
    const rawRate = service.rate ? service.rate.replace(/[^0-9.]/g, '') : String(service.price || '');
    const rawDur = service.duration ? service.duration.replace(/[^0-9]/g, '') : '60';
    const matchedSub = subcategoriesList.find(
      (item) => item.id === service.subcategoryId || item.name.toLowerCase() === (service.subcategory || '').toLowerCase()
    );
    const matchedSubId = matchedSub?.id || service.subcategoryId;
    setEditServiceDraft({
      name: service.name || '',
      description: service.description || '',
      worksListText: (service.worksList || []).join('\n'),
      subcategory: service.subcategory || '',
      subcategoryId: service.subcategoryId ?? matchedSub?.id,
      serviceMode: resolveServiceModeForCategory(
        service.serviceMode,
        service.name || '',
        service.subcategory || '',
        matchedSubId
      ),
      vehicleTypes: Array.isArray(service.vehicleTypes) ? [...service.vehicleTypes] : [],
      tradeVariants: Array.isArray(service.tradeVariants)
        ? service.tradeVariants.map((t) => ({ trade: t.trade, price: t.price ? String(t.price) : '' }))
        : [],
      rate: rawRate,
      duration: rawDur || '60',
      rangeKm: Math.max(1, Math.min(200, Math.round(service.serviceRangeKm || 10))),
      addons: (service.addons || []).map((a) => ({ id: a.id, name: a.name, price: a.price })),
      localImageUri: '',
      existingImageUrl: service.primaryImage || null,
    });
    setEditSubDropdownOpen(false);
    setEditModeDropdownOpen(false);
    setEditServiceIsActive(service.isActive !== false && (service.approvalStatus || '').toLowerCase() === 'approved');
  };

  const handleSaveEditService = async () => {
    if (!editingService) return;
    const cleanName = editServiceDraft.name.trim();
    const cleanDesc = editServiceDraft.description.trim();
    const cleanSub = editServiceDraft.subcategory.trim();
    const priceNum = parseFloat(editServiceDraft.rate);
    const durNum = parseInt(editServiceDraft.duration, 10);

    if (!cleanName || !cleanSub || isNaN(priceNum) || priceNum <= 0 || isNaN(durNum) || durNum <= 0) {
      Alert.alert('Missing Info', 'Please fill in Service Name, Subcategory, Base Price, and Duration.');
      return;
    }
    if (isSavingService) return;

    const matchedSubId =
      editServiceDraft.subcategoryId ??
      subcategoriesList.find((item) => item.name.toLowerCase() === cleanSub.toLowerCase())?.id;
    const isParts = isPartsServiceSelection(cleanName, cleanSub, matchedSubId);
    const isHomeMaint = isHomeMaintenanceSelection(cleanName, cleanSub, matchedSubId);
    const cleanVehicleTypes = isParts
      ? editServiceDraft.vehicleTypes.filter(Boolean)
      : [];
    const cleanTradeVariants = isHomeMaint
      ? editServiceDraft.tradeVariants
          .filter((t) => !!t.trade)
          .map((t) => {
            const p = parseFloat(String(t.price || ''));
            return !isNaN(p) && p > 0 ? { trade: t.trade, price: p } : { trade: t.trade };
          })
      : [];
    if (isParts && cleanVehicleTypes.length === 0) {
      Alert.alert(
        'Vehicle Category Required',
        'Please select at least one vehicle category (Bike, Scooter, Car, SUV, or Luxury Car) for Vehicle Parts.'
      );
      return;
    }
    if (isHomeMaint && cleanTradeVariants.length === 0) {
      Alert.alert(
        'Trade Skill Required',
        'Please select at least one supported trade for Home Maintenance.'
      );
      return;
    }
    const finalMode: ServiceModeValue = resolveServiceModeForCategory(
      editServiceDraft.serviceMode,
      cleanName,
      cleanSub,
      matchedSubId
    );
    const worksArr = parseWorksLines(editServiceDraft.worksListText);
    const cleanAddons = editServiceDraft.addons
      .map((a) => ({ name: (a.name || '').trim(), price: Math.max(0, Number(a.price) || 0) }))
      .filter((a) => a.name.length > 0);
    const rangeKm = Math.max(1, Math.min(200, Math.round(editServiceDraft.rangeKm || 10)));

    const isApproved = (editingService.approvalStatus || '').toLowerCase() === 'approved';
    const nextIsActive = isApproved ? editServiceIsActive : false;

    setIsSavingService(true);
    try {
      let nextImageUrl = editServiceDraft.existingImageUrl || undefined;
      if (editServiceDraft.localImageUri && activeProviderId) {
        const upRes = await uploadProviderServiceImageToMediaServer(
          editServiceDraft.localImageUri,
          activeProviderId,
          editingService.primaryImage || undefined
        );
        if (!upRes.success || !upRes.downloadUrl) {
          Alert.alert('Image Upload Failed', upRes.message || 'Could not upload service image.');
          return;
        }
        nextImageUrl = upRes.downloadUrl;
      }

      if (activeProviderId && editingService.numericId) {
        const res = await updateProviderServiceApi(editingService.numericId, activeProviderId, {
          name: cleanName,
          description: cleanDesc,
          works_list: worksArr,
          subcategory_id: matchedSubId,
          subcategory_name: cleanSub,
          service_mode: finalMode,
          vehicle_types: isParts ? cleanVehicleTypes : undefined,
          trade_variants: isHomeMaint ? cleanTradeVariants : undefined,
          service_range_km: rangeKm,
          addons: cleanAddons,
          image_url: nextImageUrl,
          base_price: priceNum,
          duration_minutes: durNum,
          is_active: nextIsActive ? 1 : 0,
        });
        if (!res.success) {
          Alert.alert('Update Failed', res.message || 'Could not update service details.');
          return;
        }
      }

      const updatedServices = services.map((s) => {
        if (s.id === editingService.id) {
          return {
            ...s,
            name: cleanName,
            subcategory: cleanSub,
            subcategoryId: matchedSubId,
            description: cleanDesc,
            worksList: worksArr,
            serviceMode: finalMode,
            vehicleTypes: isParts ? cleanVehicleTypes : s.vehicleTypes,
            tradeVariants: isHomeMaint ? cleanTradeVariants : s.tradeVariants,
            serviceRangeKm: rangeKm,
            addons: cleanAddons,
            primaryImage: nextImageUrl || null,
            rate: `₹${priceNum.toFixed(2)}`,
            duration: `${durNum} mins`,
            price: priceNum,
            isActive: nextIsActive,
          };
        }
        return s;
      });

      setServices(updatedServices);
      setEditingService(null);
      setEditSubDropdownOpen(false);
      setEditModeDropdownOpen(false);
      loadLiveData(false);
      Alert.alert('Service Updated', `"${cleanName}" details have been updated.`);
    } catch (e) {
      Alert.alert('Error', 'Network error while saving service changes.');
    } finally {
      setIsSavingService(false);
    }
  };

  const renderSubcategoryDropdown = ({
    label,
    selectedName,
    serviceNameHint,
    isOpen,
    onToggle,
    onSelect,
  }: {
    label: string;
    selectedName: string;
    serviceNameHint: string;
    isOpen: boolean;
    onToggle: () => void;
    onSelect: (sub: ProviderSubcategoryItem) => void;
  }) => {
    const selectedLabel = selectedName.trim();
    return (
      <View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[styles.modalInputLabel, { color: activeTheme.textSecondary }]}>{label}</Text>
          {selectedLabel ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 }}>
              <MaterialCommunityIcons name={getServiceIcon(serviceNameHint, selectedLabel)} size={14} color="#0084FF" />
              <Text style={{ fontSize: 11, color: '#0084FF', fontWeight: '600' }}>Icon Preview</Text>
            </View>
          ) : null}
        </View>

        <TouchableOpacity
          activeOpacity={0.8}
          onPress={onToggle}
          style={[
            styles.modalInput,
            {
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderColor: isOpen ? '#0084FF' : activeTheme.cardBorder,
              marginBottom: isOpen ? 6 : 12,
            },
          ]}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
            {selectedLabel ? (
              <MaterialCommunityIcons
                name={getServiceIcon(serviceNameHint, selectedLabel)}
                size={16}
                color="#0084FF"
              />
            ) : (
              <MaterialCommunityIcons name="shape-outline" size={16} color={activeTheme.textSecondary} />
            )}
            <Text
              numberOfLines={1}
              style={{
                flex: 1,
                fontSize: 13,
                fontWeight: '600',
                color: selectedLabel ? activeTheme.textPrimary : activeTheme.textSecondary,
              }}
            >
              {selectedLabel || 'Select subcategory'}
            </Text>
          </View>
          <MaterialCommunityIcons
            name={isOpen ? 'chevron-up' : 'chevron-down'}
            size={20}
            color={activeTheme.textSecondary}
          />
        </TouchableOpacity>

        {isOpen && (
          <View
            style={{
              maxHeight: 210,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: activeTheme.cardBorder,
              backgroundColor: theme === 'dark' ? '#1C1F24' : '#F8FAFC',
              marginBottom: 12,
              overflow: 'hidden',
            }}
          >
            <ScrollView nestedScrollEnabled={true} showsVerticalScrollIndicator={true} keyboardShouldPersistTaps="handled">
              {subcategoriesList.map((sub, index) => {
                const isSelected = selectedLabel.toLowerCase() === sub.name.toLowerCase();
                return (
                  <TouchableOpacity
                    key={`${sub.id}-${sub.name}`}
                    onPress={() => onSelect(sub)}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      borderBottomWidth: index < subcategoriesList.length - 1 ? 1 : 0,
                      borderBottomColor: activeTheme.cardBorder,
                      backgroundColor: isSelected ? 'rgba(0, 132, 255, 0.14)' : 'transparent',
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                      <MaterialCommunityIcons
                        name={getServiceIcon(sub.name, sub.name)}
                        size={16}
                        color={isSelected ? '#0084FF' : activeTheme.textSecondary}
                      />
                      <View style={{ flex: 1 }}>
                        <Text
                          numberOfLines={1}
                          style={{
                            fontSize: 13,
                            fontWeight: isSelected ? '700' : '600',
                            color: isSelected ? '#0084FF' : activeTheme.textPrimary,
                          }}
                        >
                          {sub.name}
                        </Text>
                        {sub.categoryName ? (
                          <Text numberOfLines={1} style={{ fontSize: 10, color: activeTheme.textSecondary }}>
                            {sub.categoryName}
                          </Text>
                        ) : null}
                      </View>
                    </View>
                    {isSelected ? (
                      <MaterialCommunityIcons name="check" size={16} color="#0084FF" />
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )}
      </View>
    );
  };

  const renderServiceFormFields = ({
    mode,
    draft,
    setDraft,
    subDropdownOpen,
    onToggleSubDropdown,
    onCloseSubDropdown,
    modeDropdownOpen,
    onToggleModeDropdown,
    onCloseModeDropdown,
  }: {
    mode: 'add' | 'edit';
    draft: ServiceFormDraft;
    setDraft: React.Dispatch<React.SetStateAction<ServiceFormDraft>>;
    subDropdownOpen: boolean;
    onToggleSubDropdown: () => void;
    onCloseSubDropdown: () => void;
    modeDropdownOpen: boolean;
    onToggleModeDropdown: () => void;
    onCloseModeDropdown: () => void;
  }) => {
    const washLocked = isWashServiceSelection(draft.name, draft.subcategory, draft.subcategoryId);
    const isPartsMode = !washLocked && isPartsServiceSelection(draft.name, draft.subcategory, draft.subcategoryId);
    const isHomeMaintMode = !washLocked && isHomeMaintenanceSelection(draft.name, draft.subcategory, draft.subcategoryId);
    const activeImagePreview = draft.localImageUri || draft.existingImageUrl || '';
    const clampedRange = Math.max(1, Math.min(200, Math.round(draft.rangeKm || 10)));
    const rangePct = ((clampedRange - 1) / 199) * 100;

    const handleSliderTouch = (locationX: number) => {
      if (!serviceRangeTrackWidth) return;
      const ratio = Math.max(0, Math.min(1, locationX / serviceRangeTrackWidth));
      const nextKm = Math.max(1, Math.min(200, Math.round(1 + ratio * 199)));
      setDraft((prev) => ({ ...prev, rangeKm: nextKm }));
    };

    return (
      <View>
        {/* 1. Service Name */}
        <Text style={[styles.modalInputLabel, { color: activeTheme.textSecondary }]}>Service Name</Text>
        <TextInput
          style={[styles.modalInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder }]}
          placeholder="Enter service name..."
          placeholderTextColor={activeTheme.textSecondary}
          value={draft.name}
          onChangeText={(text) => {
            setDraft((prev) => ({
              ...prev,
              name: text,
              serviceMode: resolveServiceModeForCategory(prev.serviceMode, text, prev.subcategory, prev.subcategoryId),
            }));
          }}
        />

        {/* 2. Description */}
        <Text style={[styles.modalInputLabel, { color: activeTheme.textSecondary }]}>Description</Text>
        <TextInput
          style={[
            styles.modalInput,
            {
              color: activeTheme.textPrimary,
              borderColor: activeTheme.cardBorder,
              height: 82,
              paddingTop: 10,
              paddingBottom: 10,
              textAlignVertical: 'top',
            },
          ]}
          placeholder="Enter service description..."
          placeholderTextColor={activeTheme.textSecondary}
          multiline
          numberOfLines={3}
          value={draft.description}
          onChangeText={(text) => setDraft((prev) => ({ ...prev, description: text }))}
        />

        {/* 3. Works List / Inclusions */}
        <Text style={[styles.modalInputLabel, { color: activeTheme.textSecondary }]}>Works List / Inclusions</Text>
        <Text style={{ fontSize: 10, color: activeTheme.textSecondary, marginBottom: 6 }}>
          Enter each work / task included on a new line or separated by commas.
        </Text>
        <TextInput
          style={[
            styles.modalInput,
            {
              color: activeTheme.textPrimary,
              borderColor: activeTheme.cardBorder,
              height: 98,
              paddingTop: 10,
              paddingBottom: 10,
              textAlignVertical: 'top',
              marginBottom: 4,
            },
          ]}
          placeholder={'e.g.\nComplete high-pressure foam wash\nChassis & wheels degreasing\nMicrofiber air dry & glass clean'}
          placeholderTextColor={activeTheme.textSecondary}
          multiline
          numberOfLines={4}
          value={draft.worksListText}
          onChangeText={(text) => setDraft((prev) => ({ ...prev, worksListText: text }))}
        />
        <Text style={{ fontSize: 10, color: activeTheme.textSecondary, marginBottom: 12 }}>
          These will appear as verified checklist items with green checkmarks during customer booking on Web and Phone.
        </Text>

        {/* 4. Subcategory */}
        {renderSubcategoryDropdown({
          label: 'Subcategory',
          selectedName: draft.subcategory,
          serviceNameHint: draft.name,
          isOpen: subDropdownOpen,
          onToggle: () => {
            onCloseModeDropdown();
            onToggleSubDropdown();
          },
          onSelect: (sub) => {
            setDraft((prev) => ({
              ...prev,
              subcategory: sub.name,
              subcategoryId: sub.id,
              serviceMode: resolveServiceModeForCategory(prev.serviceMode, prev.name, sub.name, sub.id),
            }));
            onCloseSubDropdown();
          },
        })}

        {/* 5. Service Mode */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[styles.modalInputLabel, { color: activeTheme.textSecondary }]}>Service Mode</Text>
          {washLocked ? (
            <Text style={{ fontSize: 10, color: '#F59E0B', fontWeight: '600', marginBottom: 4 }}>
              Wash services require Offline
            </Text>
          ) : isPartsMode ? (
            <Text style={{ fontSize: 10, color: '#30D158', fontWeight: '600', marginBottom: 4 }}>
              Doorstep, At Shop, or Both
            </Text>
          ) : null}
        </View>
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => {
            onCloseSubDropdown();
            onToggleModeDropdown();
          }}
          style={[
            styles.modalInput,
            {
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderColor: modeDropdownOpen ? '#0084FF' : activeTheme.cardBorder,
              marginBottom: modeDropdownOpen ? 6 : 12,
            },
          ]}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <MaterialCommunityIcons
              name={
                draft.serviceMode === 'online'
                  ? 'wifi'
                  : draft.serviceMode === 'both'
                    ? 'map-marker-check-outline'
                    : draft.serviceMode === 'doorstep'
                      ? 'home-map-marker'
                      : draft.serviceMode === 'service_center'
                        ? 'garage-open'
                        : 'map-marker-radius-outline'
              }
              size={16}
              color={draft.serviceMode === 'doorstep' || draft.serviceMode === 'both' ? '#30D158' : '#0084FF'}
            />
            <Text style={{ fontSize: 13, fontWeight: '600', color: activeTheme.textPrimary }}>
              {formatServiceModeLabel(draft.serviceMode)}
            </Text>
          </View>
          <MaterialCommunityIcons
            name={modeDropdownOpen ? 'chevron-up' : 'chevron-down'}
            size={20}
            color={activeTheme.textSecondary}
          />
        </TouchableOpacity>
        {modeDropdownOpen && (
          <View
            style={{
              borderRadius: 10,
              borderWidth: 1,
              borderColor: activeTheme.cardBorder,
              backgroundColor: theme === 'dark' ? '#1C1F24' : '#F8FAFC',
              marginBottom: 12,
              overflow: 'hidden',
            }}
          >
            {(isPartsMode ? (['both', 'doorstep', 'service_center'] as const) : (['offline', 'online'] as const)).map((optMode, idx, arr) => {
              const disabled = optMode === 'online' && washLocked;
              const isSelected = draft.serviceMode === optMode;
              const optIcon =
                optMode === 'online'
                  ? 'wifi'
                  : optMode === 'both'
                    ? 'map-marker-check-outline'
                    : optMode === 'doorstep'
                      ? 'home-map-marker'
                      : optMode === 'service_center'
                        ? 'garage-open'
                        : 'map-marker-radius-outline';
              const optLabel =
                optMode === 'both'
                  ? 'Both (Doorstep & At Shop / Workshop)'
                  : optMode === 'doorstep'
                    ? 'Doorstep Replacement'
                    : optMode === 'service_center'
                      ? 'At Shop / Workshop'
                      : optMode === 'online'
                        ? 'Online (Remote / Virtual)'
                        : 'Offline (Doorstep / Shop Visit)';
              return (
                <TouchableOpacity
                  key={optMode}
                  disabled={disabled}
                  onPress={() => {
                    setDraft((prev) => ({ ...prev, serviceMode: optMode }));
                    onCloseModeDropdown();
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    borderBottomWidth: idx < arr.length - 1 ? 1 : 0,
                    borderBottomColor: activeTheme.cardBorder,
                    backgroundColor: isSelected ? 'rgba(0, 132, 255, 0.14)' : 'transparent',
                    opacity: disabled ? 0.45 : 1,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <MaterialCommunityIcons
                      name={optIcon}
                      size={16}
                      color={isSelected ? (optMode === 'doorstep' || optMode === 'both' ? '#30D158' : '#0084FF') : activeTheme.textSecondary}
                    />
                    <Text style={{ fontSize: 13, fontWeight: isSelected ? '700' : '600', color: isSelected ? (optMode === 'doorstep' || optMode === 'both' ? '#30D158' : '#0084FF') : activeTheme.textPrimary }}>
                      {optLabel}
                    </Text>
                  </View>
                  {isSelected ? <MaterialCommunityIcons name="check" size={16} color={optMode === 'doorstep' || optMode === 'both' ? '#30D158' : '#0084FF'} /> : null}
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* 5b. Vehicle Categories (Vehicle Parts) */}
        {isPartsMode && (
          <View style={{ marginBottom: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <Text style={[styles.modalInputLabel, { color: activeTheme.textSecondary, marginBottom: 0 }]}>
                Vehicle Categories Supported *
              </Text>
              <TouchableOpacity
                onPress={() => {
                  const allKeys = VEHICLE_CATEGORY_OPTIONS.map((v) => v.key);
                  const allSelected = allKeys.every((k) => draft.vehicleTypes.includes(k));
                  setDraft((prev) => ({
                    ...prev,
                    vehicleTypes: allSelected ? [] : allKeys,
                  }));
                }}
              >
                <Text style={{ fontSize: 11, fontWeight: '700', color: '#0084FF' }}>
                  {VEHICLE_CATEGORY_OPTIONS.every((v) => draft.vehicleTypes.includes(v.key)) ? 'Clear All' : 'Select All'}
                </Text>
              </TouchableOpacity>
            </View>
            <Text style={{ fontSize: 10, color: activeTheme.textSecondary, marginBottom: 8 }}>
              Choose one or more (e.g. only Bike parts, or Bike + Scooter, or all 5).
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {VEHICLE_CATEGORY_OPTIONS.map((opt) => {
                const selected = draft.vehicleTypes.includes(opt.key);
                return (
                  <TouchableOpacity
                    key={opt.key}
                    onPress={() => {
                      setDraft((prev) => {
                        const exists = prev.vehicleTypes.includes(opt.key);
                        const next = exists
                          ? prev.vehicleTypes.filter((v) => v !== opt.key)
                          : [...prev.vehicleTypes, opt.key];
                        return { ...prev, vehicleTypes: next };
                      });
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                      paddingHorizontal: 10,
                      paddingVertical: 8,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: selected ? '#30D158' : activeTheme.cardBorder,
                      backgroundColor: selected
                        ? 'rgba(48, 209, 88, 0.16)'
                        : theme === 'dark'
                          ? '#1C1F24'
                          : '#F8FAFC',
                    }}
                  >
                    <MaterialCommunityIcons
                      name={opt.icon}
                      size={16}
                      color={selected ? '#30D158' : activeTheme.textSecondary}
                    />
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: selected ? '700' : '600',
                        color: selected ? '#30D158' : activeTheme.textPrimary,
                      }}
                    >
                      {opt.title}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        {/* 5c. Supported Home Maintenance Trades */}
        {isHomeMaintMode && (
          <View style={{ marginBottom: 12 }}>
            <Text style={[styles.modalInputLabel, { color: activeTheme.textSecondary, marginBottom: 6 }]}>
              Supported Trades & Per-Work Rates *
            </Text>
            <Text style={{ fontSize: 10, color: activeTheme.textSecondary, marginBottom: 8 }}>
              Choose only the trades you cover (e.g. Plumbing only, Electrical only, or multiple). Leave rate blank to use your Base Price.
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
              {HOME_TRADE_OPTIONS.map((opt) => {
                const found = draft.tradeVariants.find((t) => t.trade === opt.key);
                const selected = !!found;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    onPress={() => {
                      setDraft((prev) => {
                        const exists = prev.tradeVariants.some((t) => t.trade === opt.key);
                        const next = exists
                          ? prev.tradeVariants.filter((t) => t.trade !== opt.key)
                          : [...prev.tradeVariants, { trade: opt.key, price: '' }];
                        return { ...prev, tradeVariants: next };
                      });
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                      paddingHorizontal: 10,
                      paddingVertical: 8,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: selected ? '#8B5CF6' : activeTheme.cardBorder,
                      backgroundColor: selected
                        ? 'rgba(139, 92, 246, 0.16)'
                        : theme === 'dark'
                          ? '#1C1F24'
                          : '#F8FAFC',
                    }}
                  >
                    <MaterialCommunityIcons name={opt.icon} size={15} color={selected ? '#8B5CF6' : activeTheme.textSecondary} />
                    <Text style={{ fontSize: 12, fontWeight: selected ? '700' : '600', color: selected ? '#8B5CF6' : activeTheme.textPrimary }}>
                      {opt.key}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            {draft.tradeVariants.map((tv) => (
              <View key={tv.trade} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <Text style={{ width: 92, fontSize: 12, fontWeight: '700', color: activeTheme.textPrimary }}>{tv.trade}</Text>
                <TextInput
                  keyboardType="numeric"
                  placeholder="Unit rate ₹ (optional)"
                  placeholderTextColor={activeTheme.textSecondary}
                  value={tv.price ?? ''}
                  onChangeText={(txt) => {
                    setDraft((prev) => ({
                      ...prev,
                      tradeVariants: prev.tradeVariants.map((x) => (x.trade === tv.trade ? { ...x, price: txt } : x)),
                    }));
                  }}
                  style={[styles.modalInput, { flex: 1, marginBottom: 0, paddingVertical: 6, color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder }]}
                />
              </View>
            ))}
          </View>
        )}

        {/* 6. Base Price & Duration */}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.modalInputLabel, { color: activeTheme.textSecondary }]}>Base Price (₹)</Text>
            <TextInput
              style={[styles.modalInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder }]}
              placeholder="0.00"
              keyboardType="decimal-pad"
              placeholderTextColor={activeTheme.textSecondary}
              value={draft.rate}
              onChangeText={(text) => setDraft((prev) => ({ ...prev, rate: text }))}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.modalInputLabel, { color: activeTheme.textSecondary }]}>Duration (minutes)</Text>
            <TextInput
              style={[styles.modalInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder }]}
              placeholder="60"
              keyboardType="number-pad"
              placeholderTextColor={activeTheme.textSecondary}
              value={draft.duration}
              onChangeText={(text) => setDraft((prev) => ({ ...prev, duration: text }))}
            />
          </View>
        </View>

        {/* 7. Service Range (1 km - 200 km) */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
          <Text style={[styles.modalInputLabel, { color: activeTheme.textSecondary, marginBottom: 0 }]}>Service Range</Text>
          <Text style={{ fontSize: 13, fontWeight: '800', color: '#05C279' }}>{clampedRange} km</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
          <TouchableOpacity
            onPress={() => setDraft((prev) => ({ ...prev, rangeKm: Math.max(1, clampedRange - 1) }))}
            style={{
              width: 30,
              height: 30,
              borderRadius: 8,
              borderWidth: 1,
              borderColor: activeTheme.cardBorder,
              backgroundColor: activeTheme.tableHeaderBg,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <MaterialCommunityIcons name="minus" size={16} color={activeTheme.textPrimary} />
          </TouchableOpacity>
          <View
            onLayout={(e) => setServiceRangeTrackWidth(Math.max(80, e.nativeEvent.layout.width))}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderGrant={(e) => handleSliderTouch(e.nativeEvent.locationX)}
            onResponderMove={(e) => handleSliderTouch(e.nativeEvent.locationX)}
            style={{
              flex: 1,
              height: 28,
              justifyContent: 'center',
            }}
          >
            <View
              style={{
                height: 6,
                borderRadius: 999,
                backgroundColor: theme === 'dark' ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.12)',
                overflow: 'hidden',
              }}
            >
              <View style={{ width: `${rangePct}%`, height: '100%', backgroundColor: '#05C279' }} />
            </View>
            <View
              style={{
                position: 'absolute',
                left: `${rangePct}%`,
                marginLeft: -9,
                width: 18,
                height: 18,
                borderRadius: 9,
                backgroundColor: '#05C279',
                borderWidth: 2,
                borderColor: '#FFFFFF',
              }}
            />
          </View>
          <TouchableOpacity
            onPress={() => setDraft((prev) => ({ ...prev, rangeKm: Math.min(200, clampedRange + 1) }))}
            style={{
              width: 30,
              height: 30,
              borderRadius: 8,
              borderWidth: 1,
              borderColor: activeTheme.cardBorder,
              backgroundColor: activeTheme.tableHeaderBg,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <MaterialCommunityIcons name="plus" size={16} color={activeTheme.textPrimary} />
          </TouchableOpacity>
        </View>
        <Text style={{ fontSize: 10, color: activeTheme.textSecondary, marginBottom: 12 }}>
          Maximum distance you are willing to travel to serve this specific service.
        </Text>

        {/* 8. Additional Small Services (Addons) */}
        <Text style={[styles.modalInputLabel, { color: activeTheme.textSecondary }]}>Additional Small Services</Text>
        {draft.addons.map((addon, idx) => (
          <View key={idx} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
            <TextInput
              style={[styles.modalInput, { flex: 1.8, marginBottom: 0, color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder }]}
              placeholder="e.g. Interior Polish"
              placeholderTextColor={activeTheme.textSecondary}
              value={addon.name}
              onChangeText={(txt) =>
                setDraft((prev) => ({
                  ...prev,
                  addons: prev.addons.map((item, i) => (i === idx ? { ...item, name: txt } : item)),
                }))
              }
            />
            <TextInput
              style={[styles.modalInput, { flex: 0.9, marginBottom: 0, color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder }]}
              placeholder="₹ Price"
              keyboardType="decimal-pad"
              placeholderTextColor={activeTheme.textSecondary}
              value={addon.price === 0 ? '' : String(addon.price)}
              onChangeText={(txt) =>
                setDraft((prev) => ({
                  ...prev,
                  addons: prev.addons.map((item, i) => (i === idx ? { ...item, price: parseFloat(txt) || 0 } : item)),
                }))
              }
            />
            <TouchableOpacity
              onPress={() =>
                setDraft((prev) => ({
                  ...prev,
                  addons: prev.addons.filter((_, i) => i !== idx),
                }))
              }
              style={{
                width: 38,
                height: 42,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: 'rgba(255, 69, 58, 0.45)',
                backgroundColor: 'rgba(255, 69, 58, 0.12)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <MaterialCommunityIcons name="trash-can-outline" size={17} color="#FF453A" />
            </TouchableOpacity>
          </View>
        ))}
        <TouchableOpacity
          onPress={() =>
            setDraft((prev) => ({
              ...prev,
              addons: [...prev.addons, { name: '', price: 0 }],
            }))
          }
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            alignSelf: 'flex-start',
            gap: 6,
            paddingHorizontal: 12,
            paddingVertical: 8,
            borderRadius: 8,
            borderWidth: 1,
            borderColor: '#05C279',
            backgroundColor: 'rgba(5, 194, 121, 0.10)',
            marginBottom: 14,
          }}
        >
          <MaterialCommunityIcons name="plus" size={15} color="#05C279" />
          <Text style={{ fontSize: 12, fontWeight: '700', color: '#05C279' }}>Add Small Service</Text>
        </TouchableOpacity>

        {/* 9. Service Image (Optional) */}
        <Text style={[styles.modalInputLabel, { color: activeTheme.textSecondary }]}>Service Image (Optional)</Text>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            padding: 10,
            borderRadius: 10,
            borderWidth: 1,
            borderColor: activeTheme.cardBorder,
            backgroundColor: activeTheme.tableHeaderBg,
            marginBottom: 14,
          }}
        >
          {activeImagePreview ? (
            <Image
              source={{ uri: activeImagePreview }}
              style={{ width: 52, height: 52, borderRadius: 8, backgroundColor: '#1F2937' }}
            />
          ) : (
            <View
              style={{
                width: 52,
                height: 52,
                borderRadius: 8,
                backgroundColor: theme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.06)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <MaterialCommunityIcons name="image-outline" size={24} color={activeTheme.textSecondary} />
            </View>
          )}
          <View style={{ flex: 1 }}>
            <TouchableOpacity
              onPress={() => handlePickServiceImage(mode)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                alignSelf: 'flex-start',
                gap: 6,
                paddingHorizontal: 12,
                paddingVertical: 7,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: '#0084FF',
                backgroundColor: 'rgba(0, 132, 255, 0.12)',
              }}
            >
              <MaterialCommunityIcons name="camera-plus-outline" size={15} color="#0084FF" />
              <Text style={{ fontSize: 12, fontWeight: '700', color: '#0084FF' }}>
                {activeImagePreview ? 'Change Photo' : 'Choose Image'}
              </Text>
            </TouchableOpacity>
            <Text numberOfLines={1} style={{ fontSize: 10, color: activeTheme.textSecondary, marginTop: 4 }}>
              {activeImagePreview ? 'Compressed to WebP on save' : 'No file chosen (optional)'}
            </Text>
          </View>
          {draft.localImageUri ? (
            <TouchableOpacity
              onPress={() => setDraft((prev) => ({ ...prev, localImageUri: '' }))}
              style={{ padding: 6 }}
            >
              <MaterialCommunityIcons name="close-circle" size={20} color="#FF453A" />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    );
  };

  if (showSplash) {
    return <Splash onAnimationEnd={() => setShowSplash(false)} />;
  }

  // ─── Render Booking Card (Reusable & Distinct Card) ──────────────────────────
  const renderBookingCard = (booking: ProviderBooking, isCompact: boolean = false) => {
    const statusStyle = getStatusBadgeStyle(booking.status);
    const isBusy = actionInProgressId === booking.numericId;

    return (
      <View
        key={booking.id}
        style={[
          styles.distinctBookingCard,
          {
            backgroundColor: theme === 'dark' ? '#171B24' : '#FFFFFF',
            borderColor: theme === 'dark' ? 'rgba(255, 255, 255, 0.09)' : 'rgba(0, 0, 0, 0.08)',
          },
        ]}
      >
        {/* Status Accent Bar at top edge */}
        <View
          style={[
            styles.cardStatusAccentBar,
            { backgroundColor: statusStyle.text || '#0084FF' },
          ]}
        />

        {/* Top Header: ID Pill + Doorstep/Shop Badge + Status Badge */}
        <View style={styles.bookingCardHeaderRow}>
          <View style={styles.bookingCardIdGroup}>
            <View style={[styles.bookingIdPill, { backgroundColor: activeTheme.tableHeaderBg }]}>
              <MaterialCommunityIcons name="ticket-outline" size={12} color={activeTheme.textSecondary} />
              <Text style={[styles.bookingIdPillText, { color: activeTheme.textSecondary }]} numberOfLines={1}>
                {booking.bookingNumber}
              </Text>
            </View>

            <View
              style={[
                styles.locationTypePillNew,
                {
                  backgroundColor: booking.locationType === 'doorstep' ? 'rgba(0,132,255,0.12)' : 'rgba(175,82,222,0.12)',
                  borderColor: booking.locationType === 'doorstep' ? 'rgba(0,132,255,0.25)' : 'rgba(175,82,222,0.25)',
                },
              ]}
            >
              <MaterialCommunityIcons
                name={booking.locationType === 'doorstep' ? 'home-map-marker' : 'storefront-outline'}
                size={11}
                color={booking.locationType === 'doorstep' ? '#0084FF' : '#AF52DE'}
              />
              <Text
                style={[
                  styles.locationTypePillTextNew,
                  { color: booking.locationType === 'doorstep' ? '#0084FF' : '#AF52DE' },
                ]}
              >
                {booking.locationType === 'doorstep' ? 'Doorstep' : 'At Shop'}
              </Text>
            </View>
            {booking.bookingDomain && booking.bookingDomain !== 'vehicle' && (
              <View
                style={[
                  styles.locationTypePillNew,
                  {
                    backgroundColor: 'rgba(139, 92, 246, 0.16)',
                    borderColor: 'rgba(139, 92, 246, 0.35)',
                  },
                ]}
              >
                <Text style={[styles.locationTypePillTextNew, { color: '#A78BFA' }]}>
                  {booking.bookingDomain.replace('_', ' ').toUpperCase()}
                </Text>
              </View>
            )}
            {booking.isBroadcastOffer && booking.status === 'pending' && (
              <View
                style={[
                  styles.locationTypePillNew,
                  {
                    backgroundColor: 'rgba(255, 159, 10, 0.16)',
                    borderColor: 'rgba(255, 159, 10, 0.45)',
                  },
                ]}
              >
                <MaterialCommunityIcons name="lightning-bolt" size={11} color="#FF9F0A" />
                <Text style={[styles.locationTypePillTextNew, { color: '#FF9F0A' }]}>
                  Open • First Wins
                </Text>
              </View>
            )}
          </View>

          <View style={[styles.bookingStatusBadgeNew, { backgroundColor: statusStyle.bg }]}>
            <View style={[styles.statusDotSmall, { backgroundColor: statusStyle.text }]} />
            <Text style={[styles.bookingStatusTextNew, { color: statusStyle.text }]}>
              {statusStyle.label}
            </Text>
          </View>
        </View>

        {/* Customer Row */}
        <View style={styles.customerRow}>
          <View style={[styles.customerAvatar, { backgroundColor: activeTheme.activeNavBg }]}>
            <MaterialCommunityIcons name="account" size={18} color={activeTheme.activeNavText} />
          </View>
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={[styles.customerNameTitle, { color: activeTheme.textPrimary }]} numberOfLines={1}>
              {booking.customerName}
            </Text>
            {booking.customerPhone ? (
              <Text style={[styles.customerSubText, { color: activeTheme.textSecondary }]}>
                {booking.customerPhone}
              </Text>
            ) : null}
          </View>
        </View>

        {/* Inset Service & Price Box */}
        <View
          style={[
            styles.serviceInsetBox,
            {
              backgroundColor: theme === 'dark' ? 'rgba(0, 0, 0, 0.32)' : '#F8FAFC',
              borderColor: theme === 'dark' ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.05)',
            },
          ]}
        >
          {/* Service Name & Price Row */}
          <View style={styles.servicePriceHeaderRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 8 }}>
              <MaterialCommunityIcons name="car-wash" size={16} color="#0084FF" />
              <Text style={[styles.serviceNameBold, { color: activeTheme.textPrimary }]} numberOfLines={1}>
                {booking.serviceName}
              </Text>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={styles.priceHighlightText}>
                {formatCurrency(booking.price)}
              </Text>
              <View
                style={[
                  styles.paymentStatusBadge,
                  {
                    backgroundColor:
                      booking.paymentStatus === 'PAID'
                        ? 'rgba(48,209,88,0.16)'
                        : booking.paymentStatus === 'COD'
                        ? 'rgba(255,149,0,0.16)'
                        : 'rgba(255,214,10,0.16)',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.paymentStatusBadgeText,
                    {
                      color:
                        booking.paymentStatus === 'PAID'
                          ? '#30D158'
                          : booking.paymentStatus === 'COD'
                          ? '#FF9500'
                          : activeTheme.statusPendingText,
                    },
                  ]}
                >
                  {booking.paymentStatus}
                </Text>
              </View>
            </View>
          </View>

          {/* Schedule Date & Time Row */}
          <View style={styles.scheduleRow}>
            <MaterialCommunityIcons name="calendar-clock" size={14} color={activeTheme.textSecondary} />
            <Text style={[styles.scheduleDateText, { color: activeTheme.textSecondary }]} numberOfLines={1}>
              {booking.date || 'TBD'} {booking.time ? `• ${booking.time}` : ''}
            </Text>
          </View>
        </View>

        {/* Card Actions Row */}
        <View style={styles.distinctCardActionsRow}>
          <TouchableOpacity
            onPress={() => setQuickViewBooking(booking)}
            style={[styles.quickViewButtonNew, { borderColor: activeTheme.cardBorder }]}
            activeOpacity={0.7}
          >
            <MaterialCommunityIcons name="eye-outline" size={15} color={activeTheme.textSecondary} />
            <Text style={[styles.quickViewButtonTextNew, { color: activeTheme.textSecondary }]}>Details</Text>
          </TouchableOpacity>

          {isBusy ? (
            <ActivityIndicator size="small" color="#0084FF" style={{ marginLeft: 12 }} />
          ) : (
            <View style={styles.actionButtonsGroupNew}>
              {booking.status === 'pending' && (
                <>
                  {providerRole === 'staff' ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(245, 158, 11, 0.12)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6, gap: 5, borderWidth: 1, borderColor: '#F59E0B' }}>
                      <MaterialCommunityIcons name="lock-outline" size={13} color="#F59E0B" />
                      <Text style={{ fontSize: 11, fontWeight: '700', color: '#F59E0B' }}>Staff (Owner Accepts)</Text>
                    </View>
                  ) : (
                    <>
                      <TouchableOpacity
                        onPress={() => handleRejectBooking(booking)}
                        style={[styles.distinctActionBtn, styles.declineBtnNew]}
                        activeOpacity={0.8}
                      >
                        <MaterialCommunityIcons name="close" size={15} color="#FF453A" />
                        <Text style={[styles.distinctActionBtnText, { color: '#FF453A' }]}>Reject</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => handleAcceptBooking(booking)}
                        style={[styles.distinctActionBtn, styles.acceptBtnNew]}
                        activeOpacity={0.8}
                      >
                        <MaterialCommunityIcons name="check" size={15} color="#FFFFFF" />
                        <Text style={[styles.distinctActionBtnText, { color: '#FFFFFF' }]}>Accept</Text>
                      </TouchableOpacity>
                    </>
                  )}
                </>
              )}

              {booking.status === 'accepted' && (
                <>
                  <TouchableOpacity
                    onPress={() => handleRejectBooking(booking)}
                    style={[styles.distinctActionBtn, styles.declineBtnNew]}
                    activeOpacity={0.8}
                  >
                    <MaterialCommunityIcons name="close" size={15} color="#FF453A" />
                    <Text style={[styles.distinctActionBtnText, { color: '#FF453A' }]}>Decline</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => handleStartJob(booking)}
                    style={[styles.distinctActionBtn, styles.startJobBtnNew]}
                    activeOpacity={0.8}
                  >
                    <MaterialCommunityIcons name="play" size={15} color="#FFFFFF" />
                    <Text style={[styles.distinctActionBtnText, { color: '#FFFFFF' }]}>Start Job</Text>
                  </TouchableOpacity>
                </>
              )}

              {booking.status === 'in_progress' && (
                <>
                  <TouchableOpacity
                    onPress={() => handleCancelBooking(booking)}
                    style={[styles.distinctActionBtn, styles.declineBtnNew]}
                    activeOpacity={0.8}
                  >
                    <MaterialCommunityIcons name="close" size={15} color="#FF453A" />
                    <Text style={[styles.distinctActionBtnText, { color: '#FF453A' }]}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => handleCompleteJob(booking)}
                    style={[styles.distinctActionBtn, styles.completeBtnNew]}
                    activeOpacity={0.8}
                  >
                    <MaterialCommunityIcons name="check-all" size={15} color="#FFFFFF" />
                    <Text style={[styles.distinctActionBtnText, { color: '#FFFFFF' }]}>Complete</Text>
                  </TouchableOpacity>
                </>
              )}

              {booking.status === 'completed' && booking.paymentStatus !== 'PAID' && (
                <>
                  <TouchableOpacity
                    onPress={() => handleShowQrModal(booking)}
                    style={[styles.distinctActionBtn, { backgroundColor: '#0084FF', marginRight: 6 }]}
                    activeOpacity={0.8}
                  >
                    <MaterialCommunityIcons name="qrcode-scan" size={15} color="#FFFFFF" />
                    <Text style={[styles.distinctActionBtnText, { color: '#FFFFFF' }]}>Show QR</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => handleMarkBookingPaid(booking)}
                    style={[styles.distinctActionBtn, { backgroundColor: '#10B981', marginRight: 6 }]}
                    activeOpacity={0.8}
                  >
                    <MaterialCommunityIcons name="cash-check" size={15} color="#FFFFFF" />
                    <Text style={[styles.distinctActionBtnText, { color: '#FFFFFF' }]}>Mark Paid</Text>
                  </TouchableOpacity>
                </>
              )}

              {(booking.status === 'completed' || booking.status === 'rejected' || booking.status === 'cancelled') && (
                <View style={[styles.doneTagNew, { backgroundColor: activeTheme.tableHeaderBg }]}>
                  <MaterialCommunityIcons
                    name={booking.status === 'completed' ? 'check-decagram' : 'close-circle-outline'}
                    size={14}
                    color={booking.status === 'completed' ? '#30D158' : '#FF453A'}
                  />
                  <Text
                    style={[
                      styles.doneTagTextNew,
                      { color: booking.status === 'completed' ? '#30D158' : '#FF453A' },
                    ]}
                  >
                    {booking.status === 'completed' ? 'Fulfilled' : 'Closed'}
                  </Text>
                </View>
              )}
            </View>
          )}
        </View>
      </View>
    );
  };

  const renderIdVerificationRequiredBanner = (containerStyle?: any) => {
    if (providerRole === 'staff' || isProviderIdVerified) return null;
    return (
      <GlassCard
        theme={theme}
        style={[
          styles.webProfileCard,
          {
            borderColor: 'rgba(255, 149, 0, 0.45)',
            backgroundColor: theme === 'dark' ? 'rgba(255, 149, 0, 0.08)' : 'rgba(255, 149, 0, 0.06)',
          },
          containerStyle,
        ]}
        intensity={activeTheme.glassIntensity}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <View style={{ flex: 1, minWidth: 210 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <MaterialCommunityIcons name="shield-lock-outline" size={20} color="#FF9500" />
              <Text style={{ flex: 1, fontSize: 14, fontWeight: '700', color: activeTheme.textPrimary }}>
                ID Verification Required to Add Services
              </Text>
            </View>
            <Text style={{ fontSize: 12, color: activeTheme.textSecondary, marginTop: 4 }}>
              {idProofStatus === 'under_review'
                ? 'Your Government ID Proof is under admin review. Adding services unlocks once approved.'
                : idProofStatus === 'rejected'
                  ? 'Your ID verification was rejected. Resubmit your Government ID Proof to add services.'
                  : 'Complete your Provider ID Verification to unlock adding and offering services.'}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => setActiveSection('verification')}
            style={{
              backgroundColor: '#FF9500',
              paddingHorizontal: 14,
              paddingVertical: 9,
              borderRadius: 10,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <MaterialCommunityIcons name="card-account-details-outline" size={16} color="#FFFFFF" />
            <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>Verify ID</Text>
          </TouchableOpacity>
        </View>
      </GlassCard>
    );
  };

  // ─── SECTION 1: DASHBOARD (OVERVIEW) ─────────────────────────────────────────
  const renderDashboardOverview = () => {
    const savedLat = profileData?.latitude ? parseFloat(profileData.latitude) : undefined;
    const savedLng = profileData?.longitude ? parseFloat(profileData.longitude) : undefined;

    return (
      <View style={styles.dashboardView}>
        {renderIdVerificationRequiredBanner({ marginBottom: 14 })}
        {/* Stats Row */}
        <View style={isMobile ? styles.statsContainerMobile : styles.statsContainer}>
          <GlassCard theme={theme} style={[styles.statCard, isMobile ? styles.statCardMobile : null]} intensity={activeTheme.glassIntensity}>
            <View style={styles.statHeader}>
              <Text style={[styles.statTitle, isMobile && styles.statTitleMobile, { color: activeTheme.textSecondary }]} numberOfLines={1}>
                {isMobile ? 'SERVICES' : 'TOTAL SERVICES'}
              </Text>
              <MaterialCommunityIcons name="layers-outline" size={isMobile ? 14 : 20} color={activeTheme.iconColor} />
            </View>
            <Text style={[styles.statValue, isMobile && styles.statValueMobile, { color: activeTheme.textPrimary }]} numberOfLines={1}>
              {totalServices}
            </Text>
          </GlassCard>

          <GlassCard theme={theme} style={[styles.statCard, isMobile ? styles.statCardMobile : null]} intensity={activeTheme.glassIntensity}>
            <View style={styles.statHeader}>
              <Text style={[styles.statTitle, isMobile && styles.statTitleMobile, { color: activeTheme.textSecondary }]} numberOfLines={1}>
                BOOKINGS
              </Text>
              <MaterialCommunityIcons name="calendar-check-outline" size={isMobile ? 14 : 20} color="#30D158" />
            </View>
            <Text style={[styles.statValue, isMobile && styles.statValueMobile, { color: activeTheme.textPrimary }]} numberOfLines={1}>
              {totalBookings}
            </Text>
          </GlassCard>

          <GlassCard theme={theme} style={[styles.statCard, isMobile ? styles.statCardMobile : null]} intensity={activeTheme.glassIntensity}>
            <View style={styles.statHeader}>
              <Text style={[styles.statTitle, isMobile && styles.statTitleMobile, { color: activeTheme.textSecondary }]} numberOfLines={1}>
                {isMobile ? 'REVENUE' : 'TOTAL REVENUE'}
              </Text>
              <MaterialCommunityIcons name="currency-inr" size={isMobile ? 14 : 20} color="#30D158" />
            </View>
            <Text style={[styles.statValue, isMobile && styles.statValueMobile, { color: '#30D158' }]} numberOfLines={1}>
              {formatCurrency(totalRevenue)}
            </Text>
          </GlassCard>
        </View>

        {/* Greeting, Live Clock & Local Weather Hero Card */}
        <GreetingWeatherCard
          theme={theme}
          providerName={
            profileData?.full_name ||
            [providerUser?.first_name, providerUser?.last_name].filter(Boolean).join(' ') ||
            profileData?.company_name
          }
          latitude={liveGpsCoords?.latitude ?? savedLat}
          longitude={liveGpsCoords?.longitude ?? savedLng}
          addressHint={formAddress || profileData?.location_address}
          refreshTrigger={weatherRefreshNonce}
        />

        {/* Business Earnings & Cashflow Snapshot Strip (Matches Rapido / Partner Mockup) */}
        <GlassCard
          theme={theme}
          intensity={activeTheme.glassIntensity}
          style={[
            styles.earningsStripCard,
            {
              backgroundColor: theme === 'dark' ? 'rgba(15, 20, 28, 0.72)' : 'rgba(255, 255, 255, 0.85)',
              borderColor: activeTheme.cardBorder,
            },
          ]}
        >
          <View style={styles.earningsStripContent}>
            <View style={styles.earningsStripTextRow}>
              <Text style={[styles.earningsStripItemText, { color: activeTheme.textSecondary }]}>
                Today: <Text style={{ color: '#30D158', fontWeight: '800' }}>₹{todayEarnings.toFixed(0)}</Text>
              </Text>
              <Text style={[styles.earningsStripBullet, { color: activeTheme.textSecondary }]}>•</Text>
              <Text style={[styles.earningsStripItemText, { color: activeTheme.textSecondary }]}>
                Wallet: <Text style={{ color: activeTheme.textPrimary, fontWeight: '800' }}>₹{walletBalance.toFixed(0)}</Text>
              </Text>
              <Text style={[styles.earningsStripBullet, { color: activeTheme.textSecondary }]}>•</Text>
              <Text style={[styles.earningsStripItemText, { color: activeTheme.textSecondary }]}>
                Weekly Goal <Text style={{ color: '#0084FF', fontWeight: '800' }}>{weeklyGoalPercent}%</Text>
              </Text>
            </View>

            <TouchableOpacity
              onPress={() => setActiveSection('earnings')}
              style={styles.earningsAnalyseBtn}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Analyse Earnings"
            >
              <MaterialCommunityIcons name="chart-timeline-variant" size={14} color="#FFFFFF" style={{ marginRight: 4 }} />
              <Text style={styles.earningsAnalyseBtnText}>Analyse</Text>
            </TouchableOpacity>
          </View>
        </GlassCard>

        {/* Hero Featured Promo & Advertisement Carousel (Matches Rapido / Partner Mockup) */}
        <PromoBannerCarousel
          theme={theme}
          onActionPress={(action) => {
            if (action === 'wallet') {
              setActiveSection('wallet');
            } else if (action === 'services') {
              setActiveSection('services');
            } else if (action === 'boost') {
              showCustomAlert(
                '🚀 Boost Profile',
                'Your profile will rank #1 for all nearby customers in your service area for 7 days. Dedicated priority badge activated!',
                [
                  { text: 'Later', style: 'cancel' },
                  {
                    text: 'Activate ₹199',
                    style: 'default',
                    onPress: () => {
                      setLiveToast({
                        id: Date.now(),
                        title: '🚀 Profile Boost Active',
                        message: 'Your profile is now featured at #1 in your service area for 7 days.',
                        type: 'success',
                      });
                    },
                  },
                ]
              );
            } else {
              showCustomAlert(
                '🎁 Partner Offer',
                'Visit the partner portal or check notifications to claim this exclusive benefit.'
              );
            }
          }}
        />

        {/* Live GPS Broadcasting Card for In-Progress Jobs */}
        {activeInProgressJob && (
          <GlassCard
            theme={theme}
            style={[
              styles.liveGpsBroadcasterCard,
              { backgroundColor: 'rgba(48, 209, 88, 0.08)', borderColor: 'rgba(48, 209, 88, 0.35)' },
            ]}
            intensity={activeTheme.glassIntensity}
          >
            <View style={styles.liveGpsBroadcasterRow}>
              <View style={[styles.liveGpsPulseIcon, { backgroundColor: 'rgba(48, 209, 88, 0.2)' }]}>
                <MaterialCommunityIcons name="crosshairs-gps" size={22} color="#30D158" />
              </View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={[styles.liveGpsTitle, { color: activeTheme.textPrimary }]}>
                    Live GPS Broadcaster Active
                  </Text>
                  <View style={[styles.liveIndicatorBadge, { backgroundColor: 'rgba(48, 209, 88, 0.2)' }]}>
                    <View style={[styles.liveDot, { backgroundColor: '#30D158' }]} />
                    <Text style={[styles.liveIndicatorText, { color: '#30D158' }]}>STREAMING</Text>
                  </View>
                </View>
                <Text style={[styles.liveGpsSubtitle, { color: activeTheme.textSecondary }]}>
                  En route for #{activeInProgressJob.bookingNumber} ({activeInProgressJob.customerName || 'Customer'})
                </Text>
                <Text style={[styles.liveGpsCoordsText, { color: activeTheme.textSecondary }]}>
                  📍 {liveGpsCoords ? `${liveGpsCoords.latitude}, ${liveGpsCoords.longitude}` : `${mapLatitude}, ${mapLongitude}`}
                  {liveGpsLastSent ? ` • Sent ${liveGpsLastSent}` : ''}
                </Text>
              </View>
              <TouchableOpacity
                style={[styles.liveGpsPingBtn, isBroadcastingGps && { opacity: 0.6 }]}
                onPress={handleManualBroadcastLocation}
                disabled={isBroadcastingGps}
                activeOpacity={0.7}
              >
                {isBroadcastingGps ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <MaterialCommunityIcons name="send" size={14} color="#FFFFFF" />
                    <Text style={styles.liveGpsPingBtnText}>Broadcast</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </GlassCard>
        )}

        {/* Overview Footer: Proudly Made in India by S.S.R */}
        <ProudMadeInIndiaFooter theme={theme} />
      </View>
    );
  };

  // ─── SECTION 2: BOOKINGS MANAGER TAB ─────────────────────────────────────────
  const renderBookingsManager = () => {
    const isStaff = providerRole === 'staff';
    const accessibleBookings = bookings.filter((b) => {
      if (isStaff) {
        // Staff CANNOT get pending booking requests
        if (b.status === 'pending') return false;
        // Staff only sees bookings for their assigned services
        if (assignedServiceIds.length > 0 && b.service_id && !assignedServiceIds.includes(Number(b.service_id))) {
          return false;
        }
      }
      if (b.status === 'cancelled' || b.status === 'rejected') {
        const closedAt = b.updatedAt || b.completedAt || b.createdAt;
        if (!isBookingRecentlyCreatedIST(closedAt, 30)) {
          return false;
        }
      }
      return true;
    });

    const filteredBookings = accessibleBookings.filter((b) => {
      if (bookingFilter === 'all') return true;
      if (bookingFilter === 'cancelled') return b.status === 'cancelled' || b.status === 'rejected';
      return b.status === bookingFilter;
    });

    const filterChips: Array<{ key: typeof bookingFilter; label: string; count: number }> = [
      { key: 'all', label: 'All', count: accessibleBookings.length },
      ...(isStaff ? [] : [{ key: 'pending' as typeof bookingFilter, label: 'Pending', count: accessibleBookings.filter((b) => b.status === 'pending').length }]),
      { key: 'accepted', label: 'Accepted', count: accessibleBookings.filter((b) => b.status === 'accepted').length },
      { key: 'in_progress', label: 'In Progress', count: accessibleBookings.filter((b) => b.status === 'in_progress').length },
      { key: 'completed', label: 'Completed', count: accessibleBookings.filter((b) => b.status === 'completed').length },
      { key: 'cancelled', label: 'Closed/Rejected', count: accessibleBookings.filter((b) => b.status === 'cancelled' || b.status === 'rejected').length },
    ];

    return (
      <View style={styles.fullWidthSection}>
        <View style={[styles.sectionHeaderRow, isMobile && styles.sectionHeaderRowMobile]}>
          <Text style={[styles.sectionSubtitle, isMobile && styles.sectionSubtitleMobile, { color: activeTheme.textSecondary }]}>
            Live service bookings with instant Accept, Reject, Start, and Complete controls.
          </Text>
          <TouchableOpacity onPress={() => loadLiveData(true)} style={[styles.refreshIconButton, { backgroundColor: activeTheme.activeNavBg }]}>
            <MaterialCommunityIcons name="refresh" size={16} color={activeTheme.activeNavText} />
            <Text style={[styles.refreshIconText, { color: activeTheme.activeNavText }]}>Sync Live</Text>
          </TouchableOpacity>
        </View>

        {serviceChargeDue > 0 && (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: 'rgba(245, 158, 11, 0.12)',
              borderWidth: 1,
              borderColor: 'rgba(245, 158, 11, 0.35)',
              borderRadius: 12,
              padding: 12,
              marginBottom: 12,
            }}
          >
            <View style={{ flex: 1, marginRight: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 2 }}>
                <MaterialCommunityIcons name="alert-circle" size={16} color="#F59E0B" style={{ marginRight: 5 }} />
                <Text style={{ fontSize: 13, fontWeight: '700', color: '#F59E0B' }}>
                  Outstanding Service Charge: ₹{serviceChargeDue.toFixed(2)}
                </Text>
              </View>
              <Text style={{ fontSize: 11, color: activeTheme.textSecondary }}>
                You have collected offline cash. Clear dues to accept new bookings.
              </Text>
            </View>
            <TouchableOpacity
              style={{ backgroundColor: '#F59E0B', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 }}
              onPress={() => setShowPayDuesModal(true)}
              activeOpacity={0.8}
            >
              <Text style={{ color: '#000000', fontWeight: '800', fontSize: 12 }}>PAY NOW</Text>
            </TouchableOpacity>
          </View>
        )}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterChipsContainer} contentContainerStyle={{ paddingRight: 16 }}>
          {filterChips.map((chip) => {
            const isSelected = bookingFilter === chip.key;
            return (
              <TouchableOpacity
                key={chip.key}
                onPress={() => setBookingFilter(chip.key)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: isSelected ? '#0084FF' : activeTheme.tableHeaderBg,
                    borderColor: isSelected ? '#0084FF' : activeTheme.cardBorder,
                  },
                ]}
              >
                <Text style={[styles.filterChipText, { color: isSelected ? '#FFFFFF' : activeTheme.textPrimary }]}>
                  {chip.label}
                </Text>
                <View style={[styles.filterChipBadge, { backgroundColor: isSelected ? 'rgba(255,255,255,0.25)' : 'rgba(0,132,255,0.15)' }]}>
                  <Text style={[styles.filterChipBadgeText, { color: isSelected ? '#FFFFFF' : activeTheme.iconColor }]}>
                    {chip.count}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {bookingFilter === 'cancelled' && (
          <Text style={{ fontSize: 11, color: activeTheme.textSecondary, marginBottom: 10 }}>
            Closed & rejected orders are shown for 30 minutes and then auto-cleared.
          </Text>
        )}

        <View style={styles.bookingsList}>
          {filteredBookings.length === 0 ? (
            <GlassCard theme={theme} style={[styles.emptyCard, { borderColor: activeTheme.cardBorder }]} intensity={activeTheme.glassIntensity}>
              <MaterialCommunityIcons name="filter-remove-outline" size={42} color={activeTheme.textSecondary} />
              <Text style={[styles.emptyTableTitle, { color: activeTheme.textPrimary }]}>No Bookings Matching Filter</Text>
              <Text style={[styles.emptyTableSub, { color: activeTheme.textSecondary }]}>
                Switch filters above or pull down to check for updates.
              </Text>
            </GlassCard>
          ) : (
            filteredBookings.map((booking) => renderBookingCard(booking, false))
          )}
        </View>
      </View>
    );
  };

  // ─── SECTION 3: MY ACCOUNT / PROVIDER PROFILE TAB ────────────────────────────
  // (Identical logic matching Frontend/Service Provider pages/profile.php)
  const renderProviderAccountProfile = () => {
    const progress = profileData?.progress;
    const completionPercent = progress?.percentage ?? 100;
    const is100 = (progress?.is_100 ?? (completionPercent >= 100)) || completionPercent >= 100;
    const missingItems = progress?.missing ?? [];
    const bank = profileData?.bank_account;
    const branches = profileData?.branches || [];

    const displayName = profileData?.company_name || profileData?.full_name || providerUser?.first_name || 'Service Provider';
    const hasCompany = Boolean(profileData?.company_name && profileData.company_name.trim() !== '');
    const verStatus = (profileData?.verified_status || 'approved').toLowerCase();
    const accountActive = isOnDuty;

    const formatSinceDate = (dateStr?: string) => {
      if (!dateStr) return 'Oct 26';
      try {
        const d = new Date(dateStr);
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        return `${months[d.getMonth()]} ${String(d.getFullYear()).slice(-2)}`;
      } catch (e) {
        return 'Oct 26';
      }
    };

    return (
      <View style={styles.fullWidthSection}>
        {/* Profile Completion Status Card: Only shown when profile is incomplete (< 100%) */}
        {!is100 && (
          <GlassCard theme={theme} style={[styles.progressCard, { borderColor: '#FFD60A' }]} intensity={activeTheme.glassIntensity}>
            <View style={styles.progressHeaderRow}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <MaterialCommunityIcons
                    name="alert-decagram-outline"
                    size={20}
                    color="#FFD60A"
                  />
                  <Text style={[styles.progressTitleText, { color: activeTheme.textPrimary, marginLeft: 6 }]}>
                    Profile Completion: {completionPercent}%
                  </Text>
                </View>
                <Text style={[styles.progressSubText, { color: activeTheme.textSecondary }]}>
                  Profile must reach 100% and Government ID Proof must be Approved.
                </Text>
              </View>

              <View style={[styles.progressPillBadge, { backgroundColor: 'rgba(255,214,10,0.2)' }]}>
                <Text style={[styles.progressPillBadgeText, { color: activeTheme.statusPendingText }]}>
                  {completionPercent}% Done
                </Text>
              </View>
            </View>

            {/* Visual Progress Bar Track */}
            <View style={[styles.progressBarTrack, { backgroundColor: activeTheme.tableHeaderBg }]}>
              <View
                style={[
                  styles.progressBarFill,
                  {
                    width: `${completionPercent}%`,
                    backgroundColor: '#0084FF',
                  },
                ]}
              />
            </View>

            {/* Incomplete Missing Items Warning */}
            {missingItems.length > 0 && (
              <View style={styles.missingItemsBox}>
                <Text style={styles.missingItemsTitle}>Incomplete Pillars:</Text>
                {missingItems.map((item, idx) => (
                  <View key={idx} style={styles.missingItemRow}>
                    <MaterialCommunityIcons name="close-circle-outline" size={13} color="#FF453A" />
                    <Text style={styles.missingItemText}>{item}</Text>
                  </View>
                ))}
              </View>
            )}

            {/* 5 Pillars Grid (Phone, Email, Address, Government ID Proof, Live Camera Selfie) */}
            <View style={styles.pillarsGrid}>
              {/* Pillar 1: Phone (20%) */}
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => setPhoneModalVisible(true)}
                style={[styles.pillarBox, { backgroundColor: activeTheme.tableHeaderBg, borderColor: activeTheme.cardBorder }]}
              >
                <View style={styles.pillarHeaderRow}>
                  <MaterialCommunityIcons name="phone" size={16} color={progress?.pillars?.phone?.done ? '#30D158' : '#FF453A'} />
                  <Text style={[styles.pillarName, { color: activeTheme.textPrimary }]}>Phone (20%)</Text>
                </View>
                <View style={[styles.pillarBadge, { backgroundColor: progress?.pillars?.phone?.done ? 'rgba(48,209,88,0.15)' : 'rgba(255,69,58,0.15)' }]}>
                  <Text style={[styles.pillarBadgeText, { color: progress?.pillars?.phone?.done ? '#30D158' : '#FF453A' }]}>
                    {progress?.pillars?.phone?.badge || (progress?.pillars?.phone?.done ? 'Verified' : 'Missing')}
                  </Text>
                </View>
                <Text style={[styles.pillarVal, { color: activeTheme.textSecondary }]} numberOfLines={1}>
                  {progress?.pillars?.phone?.val || formPhone || 'Missing'}
                </Text>
              </TouchableOpacity>

              {/* Pillar 2: Email (20%) */}
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => setEmailModalVisible(true)}
                style={[styles.pillarBox, { backgroundColor: activeTheme.tableHeaderBg, borderColor: activeTheme.cardBorder }]}
              >
                <View style={styles.pillarHeaderRow}>
                  <MaterialCommunityIcons name="email" size={16} color={progress?.pillars?.email?.done ? '#30D158' : '#FF453A'} />
                  <Text style={[styles.pillarName, { color: activeTheme.textPrimary }]}>Email (20%)</Text>
                </View>
                <View style={[styles.pillarBadge, { backgroundColor: progress?.pillars?.email?.done ? 'rgba(48,209,88,0.15)' : 'rgba(255,69,58,0.15)' }]}>
                  <Text style={[styles.pillarBadgeText, { color: progress?.pillars?.email?.done ? '#30D158' : '#FF453A' }]}>
                    {progress?.pillars?.email?.badge || (progress?.pillars?.email?.done ? 'Verified' : 'Missing')}
                  </Text>
                </View>
                <Text style={[styles.pillarVal, { color: activeTheme.textSecondary }]} numberOfLines={1}>
                  {progress?.pillars?.email?.val || formEmail || 'Missing'}
                </Text>
              </TouchableOpacity>

              {/* Pillar 3: Address (20%) */}
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => setAddressModalVisible(true)}
                style={[styles.pillarBox, { backgroundColor: activeTheme.tableHeaderBg, borderColor: activeTheme.cardBorder }]}
              >
                <View style={styles.pillarHeaderRow}>
                  <MaterialCommunityIcons name="map-marker" size={16} color={progress?.pillars?.address?.done ? '#30D158' : '#FF453A'} />
                  <Text style={[styles.pillarName, { color: activeTheme.textPrimary }]}>Address (20%)</Text>
                </View>
                <View style={[styles.pillarBadge, { backgroundColor: progress?.pillars?.address?.done ? 'rgba(48,209,88,0.15)' : 'rgba(255,69,58,0.15)' }]}>
                  <Text style={[styles.pillarBadgeText, { color: progress?.pillars?.address?.done ? '#30D158' : '#FF453A' }]}>
                    {progress?.pillars?.address?.badge || (progress?.pillars?.address?.done ? 'Completed' : 'Missing')}
                  </Text>
                </View>
                <Text style={[styles.pillarVal, { color: activeTheme.textSecondary }]} numberOfLines={1}>
                  {formAddress || 'Missing'}
                </Text>
              </TouchableOpacity>

              {/* Pillar 4: ID Proof (20%) */}
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => setKycModalVisible(true)}
                style={[styles.pillarBox, { backgroundColor: activeTheme.tableHeaderBg, borderColor: activeTheme.cardBorder }]}
              >
                <View style={styles.pillarHeaderRow}>
                  <MaterialCommunityIcons
                    name="shield-account"
                    size={16}
                    color={
                      progress?.pillars?.id_proof?.done
                        ? '#30D158'
                        : progress?.pillars?.id_proof?.badge === 'Under Review'
                        ? '#FFD60A'
                        : '#FF453A'
                    }
                  />
                  <Text style={[styles.pillarName, { color: activeTheme.textPrimary }]}>Govt ID (20%)</Text>
                </View>
                <View
                  style={[
                    styles.pillarBadge,
                    {
                      backgroundColor: progress?.pillars?.id_proof?.done
                        ? 'rgba(48,209,88,0.15)'
                        : progress?.pillars?.id_proof?.badge === 'Under Review'
                        ? 'rgba(255,214,10,0.15)'
                        : 'rgba(255,69,58,0.15)',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.pillarBadgeText,
                      {
                        color: progress?.pillars?.id_proof?.done
                          ? '#30D158'
                          : progress?.pillars?.id_proof?.badge === 'Under Review'
                          ? activeTheme.statusPendingText
                          : '#FF453A',
                      },
                    ]}
                  >
                    {progress?.pillars?.id_proof?.badge || (progress?.pillars?.id_proof?.done ? 'Approved' : 'Missing')}
                  </Text>
                </View>
                <Text style={[styles.pillarVal, { color: activeTheme.textSecondary }]} numberOfLines={1}>
                  {progress?.pillars?.id_proof?.val || 'Aadhaar / PAN'}
                </Text>
              </TouchableOpacity>

              {/* Pillar 5: Real Camera Live Selfie (20%) */}
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => {
                  if (progress?.pillars?.selfie?.done) {
                    setSelfieModalVisible(true);
                  } else {
                    handleCaptureLiveSelfie();
                  }
                }}
                style={[
                  styles.pillarBox,
                  {
                    backgroundColor: activeTheme.tableHeaderBg,
                    borderColor: progress?.pillars?.selfie?.done ? 'rgba(48,209,88,0.4)' : '#00E5FF',
                    minWidth: '100%',
                    marginTop: 4,
                  },
                ]}
              >
                <View style={[styles.pillarHeaderRow, { justifyContent: 'space-between' }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <MaterialCommunityIcons
                      name="camera-account"
                      size={17}
                      color={progress?.pillars?.selfie?.done ? '#30D158' : '#00E5FF'}
                    />
                    <Text style={[styles.pillarName, { color: activeTheme.textPrimary, fontWeight: '700' }]}>
                      Real Camera Selfie (20%)
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.pillarBadge,
                      {
                        backgroundColor: progress?.pillars?.selfie?.done ? 'rgba(48,209,88,0.15)' : 'rgba(0,229,255,0.15)',
                        marginVertical: 0,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.pillarBadgeText,
                        { color: progress?.pillars?.selfie?.done ? '#30D158' : '#00E5FF', fontWeight: '800' },
                      ]}
                    >
                      {progress?.pillars?.selfie?.done ? 'Verified Face ✅' : 'Tap to Snap 📸'}
                    </Text>
                  </View>
                </View>
                <Text style={[styles.pillarVal, { color: activeTheme.textSecondary, marginTop: 4 }]} numberOfLines={1}>
                  {progress?.pillars?.selfie?.done
                    ? 'Native front camera verification photo recorded'
                    : 'Strictly live device camera (No gallery upload allowed)'}
                </Text>
              </TouchableOpacity>
            </View>
          </GlassCard>
        )}

        {/* 2. Provider Identity Card (Matches Web Left Card in profile.php) */}
        <GlassCard theme={theme} style={styles.webProfileCard} intensity={activeTheme.glassIntensity}>
          <View style={styles.webAvatarContainer}>
            {/* Top Rounded Profile Avatar with Pencil Icon Badge */}
            <TouchableOpacity
              style={styles.webAvatarOuter}
              onPress={promptAvatarSource}
              disabled={isUploadingAvatar}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Upload or change profile picture"
            >
              <View style={styles.webAvatarWrap}>
                <Image
                  key={profileData?.avatar_url || providerUser?.avatar_url || localAvatarUrl || 'account-avatar-img'}
                  source={{
                    uri:
                      profileData?.avatar_url ||
                      providerUser?.avatar_url ||
                      localAvatarUrl ||
                      `https://ui-avatars.com/api/?name=${encodeURIComponent(displayName)}&background=05c279&color=fff&size=160&bold=true`,
                  }}
                  style={styles.webAvatarImg}
                />
                {isUploadingAvatar && (
                  <View style={styles.avatarLoadingOverlay}>
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  </View>
                )}
              </View>
              {/* Pencil Icon Badge */}
              <View style={styles.avatarEditBadge}>
                <MaterialCommunityIcons name="pencil" size={16} color="#FFFFFF" />
              </View>
            </TouchableOpacity>

            <Text style={[styles.webAvatarName, { color: activeTheme.textPrimary }]}>
              {displayName}
            </Text>

            <View style={styles.webAvatarSubtitleRow}>
              <MaterialCommunityIcons
                name={hasCompany ? 'office-building' : 'account'}
                size={14}
                color={hasCompany ? '#05c279' : activeTheme.textSecondary}
              />
              <Text style={[styles.webAvatarSubtitleText, { color: hasCompany ? '#05c279' : activeTheme.textSecondary }]}>
                {hasCompany ? (profileData?.company_name || 'Company Provider') : 'Individual Provider'}
              </Text>
            </View>

            <View style={styles.webTypePill}>
              <MaterialCommunityIcons
                name={hasCompany ? 'office-building' : 'card-account-details-outline'}
                size={12}
                color={hasCompany ? '#0084FF' : '#8E8E93'}
              />
              <Text style={[styles.webTypePillText, { color: hasCompany ? '#0084FF' : '#8E8E93' }]}>
                {hasCompany ? 'Company Provider' : 'Individual Provider'}
              </Text>
            </View>

            {/* Divider */}
            <View style={[styles.webDivider, { backgroundColor: activeTheme.cardBorder }]} />

            {/* 3 Columns Stats Row (ID, STATUS, SINCE) */}
            <View style={styles.webStatsRow}>
              <View style={styles.webStatCol}>
                <Text style={styles.webStatValueGreen}>#{activeProviderId}</Text>
                <Text style={[styles.webStatLabel, { color: activeTheme.textSecondary }]}>ID</Text>
              </View>

              <View style={[styles.webStatDivider, { backgroundColor: activeTheme.cardBorder }]} />

              <View style={styles.webStatCol}>
                <View style={[styles.webStatusBadge, { backgroundColor: accountActive ? 'rgba(48,209,88,0.18)' : 'rgba(255,69,58,0.18)' }]}>
                  <Text style={[styles.webStatusBadgeText, { color: accountActive ? '#30D158' : '#FF453A' }]}>
                    {accountActive ? 'ONLINE' : 'OFFLINE'}
                  </Text>
                </View>
                <Text style={[styles.webStatLabel, { color: activeTheme.textSecondary }]}>STATUS</Text>
              </View>

              <View style={[styles.webStatDivider, { backgroundColor: activeTheme.cardBorder }]} />

              <View style={styles.webStatCol}>
                <Text style={[styles.webStatValueSince, { color: activeTheme.textPrimary }]}>
                  {formatSinceDate(profileData?.created_at)}
                </Text>
                <Text style={[styles.webStatLabel, { color: activeTheme.textSecondary }]}>SINCE</Text>
              </View>
            </View>

            {/* Check for App Updates Manual Sync */}
            <TouchableOpacity
              onPress={() => checkAndApplyUpdates(true)}
              disabled={isCheckingUpdate}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                marginTop: 16,
                paddingVertical: 8,
                paddingHorizontal: 16,
                borderRadius: 20,
                backgroundColor: activeTheme.tableHeaderBg,
                borderWidth: 1,
                borderColor: activeTheme.cardBorder,
              }}
              activeOpacity={0.7}
            >
              {isCheckingUpdate ? (
                <ActivityIndicator size="small" color="#05c279" style={{ marginRight: 6 }} />
              ) : (
                <MaterialCommunityIcons name="sync" size={14} color="#05c279" style={{ marginRight: 6 }} />
              )}
              <Text style={{ fontSize: 12, fontWeight: '600', color: activeTheme.textSecondary }}>
                {isCheckingUpdate ? 'Checking for updates...' : 'Check for App Updates (v1.0.1)'}
              </Text>
            </TouchableOpacity>
          </View>
        </GlassCard>

        {/* ─── 3. PRETTY PROFILE BOXES / CONTAINERS ───────────────────────── */}
        {/* On-click / On-edit container form opens smoothly with Save & Cancel */}

        {/* CONTAINER 1: PERSONAL DETAILS */}
        <GlassCard theme={theme} style={styles.prettyProfileBox} intensity={activeTheme.glassIntensity}>
          <View style={styles.prettyBoxHeader}>
            <View style={styles.prettyBoxTitleWrap}>
              <View style={[styles.prettyBoxIconWrap, { backgroundColor: 'rgba(0, 132, 255, 0.15)' }]}>
                <MaterialCommunityIcons name="account-outline" size={20} color="#0084FF" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.prettyBoxTitle, { color: activeTheme.textPrimary }]}>Personal Details</Text>
                <Text style={[styles.prettyBoxSubtitle, { color: activeTheme.textSecondary }]}>Name, Gender, DOB & Age</Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={() => toggleProfileSection('personal')}
              style={[
                styles.prettyBoxEditBtn,
                {
                  backgroundColor: openProfileSection === 'personal' ? 'rgba(255,69,58,0.12)' : 'rgba(5, 194, 121, 0.12)',
                  borderColor: openProfileSection === 'personal' ? '#FF453A' : '#05c279',
                },
              ]}
            >
              <MaterialCommunityIcons
                name={openProfileSection === 'personal' ? 'close' : 'pencil-outline'}
                size={13}
                color={openProfileSection === 'personal' ? '#FF453A' : '#05c279'}
              />
              <Text
                style={[
                  styles.prettyBoxEditBtnText,
                  { color: openProfileSection === 'personal' ? '#FF453A' : '#05c279' },
                ]}
              >
                {openProfileSection === 'personal' ? 'Close' : 'Edit'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Pretty Summary Box (Closed) */}
          {openProfileSection !== 'personal' ? (
            <View style={styles.prettySummaryContent}>
              <View style={styles.prettySummaryRow}>
                <Text style={[styles.prettySummaryLabel, { color: activeTheme.textSecondary }]}>Full Name</Text>
                <Text style={[styles.prettySummaryVal, { color: activeTheme.textPrimary }]}>{formFullName || 'Not provided'}</Text>
              </View>
              <View style={styles.prettySummaryRow}>
                <Text style={[styles.prettySummaryLabel, { color: activeTheme.textSecondary }]}>Gender</Text>
                <View style={[styles.prettyValueChip, { backgroundColor: activeTheme.tableHeaderBg }]}>
                  <MaterialCommunityIcons
                    name={formGender === 'Female' ? 'gender-female' : formGender === 'Male' ? 'gender-male' : 'account'}
                    size={13}
                    color="#05c279"
                  />
                  <Text style={[styles.prettyValueChipText, { color: activeTheme.textPrimary }]}>{formGender || 'Not set'}</Text>
                </View>
              </View>
              <View style={styles.prettySummaryRow}>
                <Text style={[styles.prettySummaryLabel, { color: activeTheme.textSecondary }]}>Date of Birth & Age</Text>
                <Text style={[styles.prettySummaryVal, { color: activeTheme.textPrimary }]}>
                  {formDob || 'Not set'} {formAge ? `• ${formAge} yrs` : ''}
                </Text>
              </View>
              <View style={styles.prettySummaryRow}>
                <Text style={[styles.prettySummaryLabel, { color: activeTheme.textSecondary }]}>Account Role</Text>
                <View style={[styles.prettyValueChip, { backgroundColor: providerRole === 'staff' ? 'rgba(245, 158, 11, 0.12)' : 'rgba(5, 194, 121, 0.12)' }]}>
                  <MaterialCommunityIcons name={providerRole === 'staff' ? 'badge-account-outline' : 'shield-crown-outline'} size={13} color={providerRole === 'staff' ? '#F59E0B' : '#05c279'} />
                  <Text style={[styles.prettyValueChipText, { color: providerRole === 'staff' ? '#F59E0B' : '#05c279' }]}>
                    {providerRole === 'staff' ? 'Staff Member' : 'Owner'}
                  </Text>
                </View>
              </View>
              {hasCompany && (
                <View style={styles.prettySummaryRow}>
                  <Text style={[styles.prettySummaryLabel, { color: activeTheme.textSecondary }]}>
                    {companyBadge === 'shop' ? 'Shop Name' : 'Company Name'}
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <MaterialCommunityIcons name={companyBadge === 'shop' ? 'store' : 'domain'} size={14} color="#05c279" />
                    <Text style={[styles.prettySummaryVal, { color: '#05c279' }]}>{formCompanyName || 'Registered'}</Text>
                  </View>
                </View>
              )}
            </View>
          ) : (
            /* Open Form View */
            <View style={styles.prettyFormWrap}>
              <View style={styles.webFormRow}>
                <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary }]}>Full Name:</Text>
                <TextInput
                  style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                  value={formFullName}
                  onChangeText={setFormFullName}
                  placeholder="Enter your name"
                  placeholderTextColor={activeTheme.textSecondary}
                />
              </View>

              <View style={styles.webFormRow}>
                <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary }]}>Gender:</Text>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                  {['Male', 'Female', 'Other'].map((g) => (
                    <TouchableOpacity
                      key={g}
                      onPress={() => setFormGender(g)}
                      style={[
                        styles.genderPillBtn,
                        {
                          backgroundColor: formGender === g ? '#05c279' : activeTheme.tableHeaderBg,
                          borderColor: formGender === g ? '#05c279' : activeTheme.cardBorder,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.genderPillBtnText,
                          { color: formGender === g ? '#FFFFFF' : activeTheme.textPrimary },
                        ]}
                      >
                        {g}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={[styles.webFormRow, { flex: 1.4 }]}>
                  <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary }]}>Date of Birth:</Text>
                  <TouchableOpacity
                    activeOpacity={0.75}
                    onPress={() => openDobCalendar('profile')}
                    style={[
                      styles.webFormInput,
                      {
                        borderColor: activeTheme.cardBorder,
                        backgroundColor: activeTheme.tableHeaderBg,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      },
                    ]}
                  >
                    <Text style={{ color: formDob ? activeTheme.textPrimary : activeTheme.textSecondary, fontSize: 13 }}>
                      {formDob || 'Select Date of Birth'}
                    </Text>
                    <MaterialCommunityIcons name="calendar-month-outline" size={18} color="#0084FF" />
                  </TouchableOpacity>
                </View>
                <View style={[styles.webFormRow, { flex: 0.8 }]}>
                  <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary }]}>Age:</Text>
                  <TextInput
                    style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                    value={formAge}
                    onChangeText={(txt) => setFormAge(txt.replace(/[^0-9]/g, ''))}
                    keyboardType="number-pad"
                    maxLength={3}
                    placeholder="Age"
                    placeholderTextColor={activeTheme.textSecondary}
                  />
                </View>
              </View>

              {hasCompany && (
                <>
                  <View style={styles.webFormRow}>
                    <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary }]}>Business Type (Badge):</Text>
                    <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
                      <TouchableOpacity
                        onPress={() => setCompanyBadge('company')}
                        style={[
                          styles.genderPillBtn,
                          {
                            backgroundColor: companyBadge === 'company' ? '#05c279' : activeTheme.tableHeaderBg,
                            borderColor: companyBadge === 'company' ? '#05c279' : activeTheme.cardBorder,
                          },
                        ]}
                      >
                        <Text style={{ color: companyBadge === 'company' ? '#FFFFFF' : activeTheme.textPrimary, fontWeight: '700', fontSize: 12 }}>
                          🏢 Company
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => setCompanyBadge('shop')}
                        style={[
                          styles.genderPillBtn,
                          {
                            backgroundColor: companyBadge === 'shop' ? '#05c279' : activeTheme.tableHeaderBg,
                            borderColor: companyBadge === 'shop' ? '#05c279' : activeTheme.cardBorder,
                          },
                        ]}
                      >
                        <Text style={{ color: companyBadge === 'shop' ? '#FFFFFF' : activeTheme.textPrimary, fontWeight: '700', fontSize: 12 }}>
                          🏪 Shop
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                  <View style={styles.webFormRow}>
                    <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary }]}>
                      {companyBadge === 'shop' ? 'Shop Name:' : 'Company Name:'}
                    </Text>
                    <TextInput
                      style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                      value={formCompanyName}
                      onChangeText={setFormCompanyName}
                      placeholder={companyBadge === 'shop' ? "e.g. Apex Electrical & Tool Shop" : "e.g. Apex Electricals Pvt. Ltd."}
                      placeholderTextColor={activeTheme.textSecondary}
                    />
                  </View>
                </>
              )}

              <View style={styles.prettyFormActionRow}>
                <TouchableOpacity
                  onPress={handleSaveProfile}
                  disabled={isSavingProfile}
                  style={[styles.prettyFormSaveBtn, { backgroundColor: '#05c279' }]}
                >
                  {isSavingProfile ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <MaterialCommunityIcons name="check-bold" size={15} color="#FFFFFF" />
                      <Text style={styles.prettyFormSaveBtnText}>Save Changes</Text>
                    </>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={handleCancelProfileEdit}
                  style={[styles.prettyFormCancelBtn, { borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                >
                  <Text style={[styles.prettyFormCancelBtnText, { color: activeTheme.textSecondary }]}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </GlassCard>

        {/* CONTAINER 2: CONTACT INFORMATION */}
        <GlassCard theme={theme} style={styles.prettyProfileBox} intensity={activeTheme.glassIntensity}>
          <View style={styles.prettyBoxHeader}>
            <View style={styles.prettyBoxTitleWrap}>
              <View style={[styles.prettyBoxIconWrap, { backgroundColor: 'rgba(56, 189, 248, 0.15)' }]}>
                <MaterialCommunityIcons name="phone-in-talk-outline" size={20} color="#38BDF8" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.prettyBoxTitle, { color: activeTheme.textPrimary }]}>Contact Information</Text>
                <Text style={[styles.prettyBoxSubtitle, { color: activeTheme.textSecondary }]}>Phone, WhatsApp & Email</Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={() => toggleProfileSection('contact')}
              style={[
                styles.prettyBoxEditBtn,
                {
                  backgroundColor: openProfileSection === 'contact' ? 'rgba(255,69,58,0.12)' : 'rgba(5, 194, 121, 0.12)',
                  borderColor: openProfileSection === 'contact' ? '#FF453A' : '#05c279',
                },
              ]}
            >
              <MaterialCommunityIcons
                name={openProfileSection === 'contact' ? 'close' : 'pencil-outline'}
                size={13}
                color={openProfileSection === 'contact' ? '#FF453A' : '#05c279'}
              />
              <Text
                style={[
                  styles.prettyBoxEditBtnText,
                  { color: openProfileSection === 'contact' ? '#FF453A' : '#05c279' },
                ]}
              >
                {openProfileSection === 'contact' ? 'Close' : 'Edit'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Pretty Summary Box (Closed) */}
          {openProfileSection !== 'contact' ? (
            <View style={styles.prettySummaryContent}>
              <View style={styles.prettySummaryRow}>
                <Text style={[styles.prettySummaryLabel, { color: activeTheme.textSecondary }]}>Primary Phone</Text>
                <View style={styles.prettySummaryValWrap}>
                  <Text style={[styles.prettySummaryVal, { color: activeTheme.textPrimary }]} numberOfLines={1}>
                    {formPhone || 'Not set'}
                  </Text>
                  {formPhone ? <MaterialCommunityIcons name="check-circle" size={13} color="#05c279" /> : null}
                </View>
              </View>
              <View style={styles.prettySummaryRow}>
                <Text style={[styles.prettySummaryLabel, { color: activeTheme.textSecondary }]}>WhatsApp Number</Text>
                <View style={styles.prettySummaryValWrap}>
                  <MaterialCommunityIcons name="whatsapp" size={14} color="#25D366" />
                  <Text style={[styles.prettySummaryVal, { color: activeTheme.textPrimary }]} numberOfLines={1}>
                    {formWhatsapp || 'Not provided'}
                  </Text>
                </View>
              </View>
              <View style={styles.prettySummaryRow}>
                <Text style={[styles.prettySummaryLabel, { color: activeTheme.textSecondary }]}>Alternate Phone</Text>
                <Text style={[styles.prettySummaryVal, { color: activeTheme.textPrimary }]} numberOfLines={1}>
                  {formAltPhone || 'Not provided'}
                </Text>
              </View>
              <View style={styles.prettySummaryRow}>
                <Text style={[styles.prettySummaryLabel, { color: activeTheme.textSecondary }]}>Email Address</Text>
                <Text style={[styles.prettySummaryVal, { color: activeTheme.textPrimary }]} numberOfLines={1} ellipsizeMode="tail">
                  {formEmail || 'Not set'}
                </Text>
              </View>
            </View>
          ) : (
            /* Open Form View */
            <View style={styles.prettyFormWrap}>
              <View style={styles.webFormRow}>
                <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary }]}>Primary Phone Number:</Text>
                <TextInput
                  style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                  value={formPhone}
                  onChangeText={setFormPhone}
                  keyboardType="phone-pad"
                  placeholder="+91 XXXXX XXXXX"
                  placeholderTextColor={activeTheme.textSecondary}
                />
              </View>

              <View style={styles.webFormRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <MaterialCommunityIcons name="whatsapp" size={15} color="#25D366" style={{ marginRight: 4 }} />
                  <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary }]}>WhatsApp Number:</Text>
                </View>
                <TextInput
                  style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                  value={formWhatsapp}
                  onChangeText={setFormWhatsapp}
                  keyboardType="phone-pad"
                  placeholder="+91 XXXXX XXXXX"
                  placeholderTextColor={activeTheme.textSecondary}
                />
              </View>

              <View style={styles.webFormRow}>
                <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary }]}>Alternate Phone Number:</Text>
                <TextInput
                  style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                  value={formAltPhone}
                  onChangeText={setFormAltPhone}
                  keyboardType="phone-pad"
                  placeholder="+91 XXXXX XXXXX"
                  placeholderTextColor={activeTheme.textSecondary}
                />
              </View>

              <View style={styles.webFormRow}>
                <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary }]}>Email Address:</Text>
                <TextInput
                  style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                  value={formEmail}
                  onChangeText={setFormEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  placeholder="email@example.com"
                  placeholderTextColor={activeTheme.textSecondary}
                />
              </View>

              <View style={styles.prettyFormActionRow}>
                <TouchableOpacity
                  onPress={handleSaveProfile}
                  disabled={isSavingProfile}
                  style={[styles.prettyFormSaveBtn, { backgroundColor: '#05c279' }]}
                >
                  {isSavingProfile ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <MaterialCommunityIcons name="check-bold" size={15} color="#FFFFFF" />
                      <Text style={styles.prettyFormSaveBtnText}>Save Changes</Text>
                    </>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={handleCancelProfileEdit}
                  style={[styles.prettyFormCancelBtn, { borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                >
                  <Text style={[styles.prettyFormCancelBtnText, { color: activeTheme.textSecondary }]}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </GlassCard>

        {/* CONTAINER 3: LOCATION & SERVICE AREA */}
        <GlassCard theme={theme} style={styles.prettyProfileBox} intensity={activeTheme.glassIntensity}>
          <View style={styles.prettyBoxHeader}>
            <View style={styles.prettyBoxTitleWrap}>
              <View style={[styles.prettyBoxIconWrap, { backgroundColor: 'rgba(5, 194, 121, 0.15)' }]}>
                <MaterialCommunityIcons name="map-marker-radius" size={20} color="#05c279" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.prettyBoxTitle, { color: activeTheme.textPrimary }]}>Location & Service Area</Text>
                <Text style={[styles.prettyBoxSubtitle, { color: activeTheme.textSecondary }]}>Doorstep address, Range & Pin Map</Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={() => toggleProfileSection('location')}
              style={[
                styles.prettyBoxEditBtn,
                {
                  backgroundColor: openProfileSection === 'location' ? 'rgba(255,69,58,0.12)' : 'rgba(5, 194, 121, 0.12)',
                  borderColor: openProfileSection === 'location' ? '#FF453A' : '#05c279',
                },
              ]}
            >
              <MaterialCommunityIcons
                name={openProfileSection === 'location' ? 'close' : 'pencil-outline'}
                size={13}
                color={openProfileSection === 'location' ? '#FF453A' : '#05c279'}
              />
              <Text
                style={[
                  styles.prettyBoxEditBtnText,
                  { color: openProfileSection === 'location' ? '#FF453A' : '#05c279' },
                ]}
              >
                {openProfileSection === 'location' ? 'Close' : 'Edit'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Pretty Summary Box (Closed) */}
          {openProfileSection !== 'location' ? (
            <View style={styles.prettySummaryContent}>
              <View style={styles.prettySummaryRow}>
                <Text style={[styles.prettySummaryLabel, { color: activeTheme.textSecondary }]}>Doorstep Address</Text>
                <Text style={[styles.prettySummaryVal, { color: activeTheme.textPrimary }]} numberOfLines={2}>
                  {formAddress || 'Address not pinned yet'}
                </Text>
              </View>
              <View style={styles.prettySummaryRow}>
                <Text style={[styles.prettySummaryLabel, { color: activeTheme.textSecondary }]}>Landmark</Text>
                <Text style={[styles.prettySummaryVal, { color: activeTheme.textPrimary }]}>{formLandmark || 'None'}</Text>
              </View>
              <View style={styles.prettySummaryRow}>
                <Text style={[styles.prettySummaryLabel, { color: activeTheme.textSecondary }]}>City, State & PIN</Text>
                <Text style={[styles.prettySummaryVal, { color: activeTheme.textPrimary }]}>
                  {formCity ? `${formCity}, ` : ''}{formState ? `${formState} ` : ''}{formPincode ? `• ${formPincode}` : ''}
                </Text>
              </View>
              <View style={styles.prettySummaryRow}>
                <Text style={[styles.prettySummaryLabel, { color: activeTheme.textSecondary }]}>Service Range</Text>
                <View style={[styles.prettyValueChip, { backgroundColor: 'rgba(5, 194, 121, 0.12)' }]}>
                  <MaterialCommunityIcons name="radar" size={13} color="#05c279" />
                  <Text style={[styles.prettyValueChipText, { color: '#05c279' }]}>{formRangeKm || '10'} KM Radius</Text>
                </View>
              </View>
              <View style={styles.prettySummaryRow}>
                <Text style={[styles.prettySummaryLabel, { color: activeTheme.textSecondary }]}>Map Pinning</Text>
                <Text style={[styles.prettySummaryVal, { color: activeTheme.textSecondary, fontSize: 11 }]}>
                  📍 {mapLatitude.toFixed(4)}, {mapLongitude.toFixed(4)}
                </Text>
              </View>
            </View>
          ) : (
            /* Open Form View */
            <View style={styles.prettyFormWrap}>
              {/* Toggle Map Button */}
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary, marginBottom: 0 }]}>
                  Interactive Map Pinning:
                </Text>
                <TouchableOpacity
                  onPress={() => setShowProfileMap((prev) => !prev)}
                  style={[
                    styles.pinOnMapBtn,
                    { backgroundColor: showProfileMap ? '#FF453A' : '#05c279' },
                  ]}
                >
                  <MaterialCommunityIcons
                    name={showProfileMap ? 'eye-off-outline' : 'map-marker-radius'}
                    size={13}
                    color="#FFFFFF"
                  />
                  <Text style={styles.pinOnMapBtnText}>
                    {showProfileMap ? 'Hide Map' : 'Show Map'}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Inline Map Section (Toggled by Pin on Map button) */}
              {showProfileMap && (
                <View style={[styles.inlineMapContainer, { borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg, marginBottom: 14 }]}>
                  <View style={styles.mapActionRow}>
                    <TouchableOpacity
                      onPress={handleUseLiveLocation}
                      disabled={isLocating}
                      style={[styles.singlePinLocationBtn, isLocating && { opacity: 0.75 }]}
                      activeOpacity={0.8}
                    >
                      {isLocating ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <MaterialCommunityIcons name="crosshairs-gps" size={15} color="#FFFFFF" />
                      )}
                      <Text style={styles.singlePinLocationBtnText}>
                        {isLocating ? 'Locating Doorstep...' : 'Pin Current Location'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <View style={[styles.leafletMapCanvas, { borderColor: activeTheme.cardBorder }]}>
                    <Image
                      source={{ uri: getGoogleMapTileUrl(mapLatitude, mapLongitude, mapZoom, mapLayer) }}
                      style={StyleSheet.absoluteFill}
                      resizeMode="cover"
                    />

                    <View style={styles.leafletZoomControl}>
                      <TouchableOpacity onPress={handleZoomIn} style={styles.leafletZoomBtn} activeOpacity={0.8}>
                        <Text style={styles.leafletZoomText}>+</Text>
                      </TouchableOpacity>
                      <View style={styles.leafletZoomDivider} />
                      <TouchableOpacity onPress={handleZoomOut} style={styles.leafletZoomBtn} activeOpacity={0.8}>
                        <Text style={styles.leafletZoomText}>−</Text>
                      </TouchableOpacity>
                    </View>

                    <TouchableOpacity onPress={handleToggleLayer} style={styles.leafletLayerBtn} activeOpacity={0.8}>
                      <MaterialCommunityIcons
                        name={mapLayer === 'roadmap' ? 'layers-outline' : 'earth'}
                        size={18}
                        color="#1E293B"
                      />
                    </TouchableOpacity>

                    <View style={styles.leafletCenterPinContainer} pointerEvents="box-none">
                      {showMapPopup && (
                        <View style={styles.leafletPopupWrapper} pointerEvents="box-none">
                          <View style={styles.leafletPopupCard}>
                            <Text style={{ fontSize: 11, marginRight: 4 }}>📍</Text>
                            <Text style={styles.leafletPopupText} numberOfLines={2}>
                              {formAddress ? formAddress : `${mapLatitude.toFixed(5)}, ${mapLongitude.toFixed(5)}`}
                            </Text>
                            <TouchableOpacity
                              onPress={() => setShowMapPopup(false)}
                              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                              style={{ marginLeft: 6 }}
                            >
                              <MaterialCommunityIcons name="close" size={13} color="#94A3B8" />
                            </TouchableOpacity>
                          </View>
                          <View style={styles.leafletPopupBeak} />
                        </View>
                      )}

                      <View style={styles.leafletPinTouch}>
                        <MaterialCommunityIcons name="map-marker" size={38} color="#0084FF" />
                      </View>
                      <View style={styles.leafletPinShadow} />
                    </View>

                    <View style={styles.leafletNudgePad}>
                      <TouchableOpacity
                        onPress={() => handleNudgeCoords(0.0005, 0)}
                        style={styles.leafletNudgeBtn}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                      >
                        <MaterialCommunityIcons name="chevron-up" size={16} color="#FFFFFF" />
                      </TouchableOpacity>
                      <View style={{ flexDirection: 'row', gap: 16 }}>
                        <TouchableOpacity
                          onPress={() => handleNudgeCoords(0, -0.0005)}
                          style={styles.leafletNudgeBtn}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                        >
                          <MaterialCommunityIcons name="chevron-left" size={16} color="#FFFFFF" />
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => handleNudgeCoords(0, 0.0005)}
                          style={styles.leafletNudgeBtn}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                        >
                          <MaterialCommunityIcons name="chevron-right" size={16} color="#FFFFFF" />
                        </TouchableOpacity>
                      </View>
                      <TouchableOpacity
                        onPress={() => handleNudgeCoords(-0.0005, 0)}
                        style={styles.leafletNudgeBtn}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                      >
                        <MaterialCommunityIcons name="chevron-down" size={16} color="#FFFFFF" />
                      </TouchableOpacity>
                    </View>

                    <View style={styles.leafletBottomBar}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flex: 1 }}>
                        <MaterialCommunityIcons name="information" size={11} color="#94A3B8" />
                        <Text style={styles.leafletStatusText} numberOfLines={1}>Doorstep location pinned on map</Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={styles.leafletCoordsText}>
                          📍 {mapLatitude.toFixed(7)}, {mapLongitude.toFixed(7)}
                        </Text>
                        <Text style={styles.leafletWatermarkText}>Leaflet | © Google Maps</Text>
                      </View>
                    </View>
                  </View>

                  <View style={styles.mapFooterNote}>
                    <MaterialCommunityIcons name="pin" size={13} color="#05c279" />
                    <Text style={[styles.mapFooterNoteText, { color: activeTheme.textSecondary, flex: 1 }]}>
                      Drag the pin or use nudge arrows to fine-tune your exact doorstep location
                    </Text>
                    <TouchableOpacity onPress={handleSyncPinDetails} style={styles.syncPinBtn}>
                      <MaterialCommunityIcons name="sync" size={12} color="#05c279" />
                      <Text style={styles.syncPinBtnText}>Sync Address</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {/* Full Address */}
              <View style={styles.webFormRow}>
                <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary }]}>Full Address: <Text style={{ color: '#FF453A' }}>*</Text></Text>
                <TextInput
                  style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                  value={formAddress}
                  onChangeText={setFormAddress}
                  placeholder="Enter street address, area or building name..."
                  placeholderTextColor={activeTheme.textSecondary}
                />
              </View>

              {/* Landmark */}
              <View style={styles.webFormRow}>
                <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary }]}>Landmark: <Text style={{ color: '#FF453A' }}>*</Text></Text>
                <TextInput
                  style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                  value={formLandmark}
                  onChangeText={setFormLandmark}
                  placeholder="Enter nearby landmark..."
                  placeholderTextColor={activeTheme.textSecondary}
                />
              </View>

              {/* Pincode & Service Range */}
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={[styles.webFormRow, { flex: 1 }]}>
                  <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary }]}>Pincode: <Text style={{ color: '#FF453A' }}>*</Text></Text>
                  <TextInput
                    style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                    value={formPincode}
                    onChangeText={setFormPincode}
                    keyboardType="numeric"
                    placeholder="6-digit pincode"
                    placeholderTextColor={activeTheme.textSecondary}
                  />
                </View>

                <View style={[styles.webFormRow, { flex: 1 }]}>
                  <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary }]}>Service Range (KM):</Text>
                  <TextInput
                    style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                    value={formRangeKm}
                    onChangeText={setFormRangeKm}
                    keyboardType="numeric"
                    placeholder="e.g. 10"
                    placeholderTextColor={activeTheme.textSecondary}
                  />
                </View>
              </View>

              {/* Permanent Address */}
              <View style={styles.webFormRow}>
                <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary }]}>Permanent Home Address:</Text>
                <TextInput
                  style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                  value={formPermanentAddress}
                  onChangeText={setFormPermanentAddress}
                  placeholder="Permanent home or registered address..."
                  placeholderTextColor={activeTheme.textSecondary}
                />
              </View>

              {/* City, State & Country */}
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={[styles.webFormRow, { flex: 1 }]}>
                  <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary }]}>City:</Text>
                  <TextInput
                    style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                    value={formCity}
                    onChangeText={setFormCity}
                    placeholder="e.g. Kolkata"
                    placeholderTextColor={activeTheme.textSecondary}
                  />
                </View>
                <View style={[styles.webFormRow, { flex: 1 }]}>
                  <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary }]}>State:</Text>
                  <TextInput
                    style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                    value={formState}
                    onChangeText={setFormState}
                    placeholder="e.g. West Bengal"
                    placeholderTextColor={activeTheme.textSecondary}
                  />
                </View>
                <View style={[styles.webFormRow, { flex: 0.8 }]}>
                  <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary }]}>Country:</Text>
                  <TextInput
                    style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                    value={formCountry}
                    onChangeText={setFormCountry}
                    placeholder="India"
                    placeholderTextColor={activeTheme.textSecondary}
                  />
                </View>
              </View>

              <View style={styles.prettyFormActionRow}>
                <TouchableOpacity
                  onPress={handleSaveProfile}
                  disabled={isSavingProfile}
                  style={[styles.prettyFormSaveBtn, { backgroundColor: '#05c279' }]}
                >
                  {isSavingProfile ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <MaterialCommunityIcons name="check-bold" size={15} color="#FFFFFF" />
                      <Text style={styles.prettyFormSaveBtnText}>Save Changes</Text>
                    </>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={handleCancelProfileEdit}
                  style={[styles.prettyFormCancelBtn, { borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                >
                  <Text style={[styles.prettyFormCancelBtnText, { color: activeTheme.textSecondary }]}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </GlassCard>

        {/* CONTAINER 4: PROFESSIONAL & EXPERIENCE */}
        <GlassCard theme={theme} style={styles.prettyProfileBox} intensity={activeTheme.glassIntensity}>
          <View style={styles.prettyBoxHeader}>
            <View style={styles.prettyBoxTitleWrap}>
              <View style={[styles.prettyBoxIconWrap, { backgroundColor: 'rgba(168, 85, 247, 0.15)' }]}>
                <MaterialCommunityIcons name="briefcase-outline" size={20} color="#A855F7" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.prettyBoxTitle, { color: activeTheme.textPrimary }]}>Professional & Experience</Text>
                <Text style={[styles.prettyBoxSubtitle, { color: activeTheme.textSecondary }]}>Bio, Skills, Languages & Timings</Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={() => toggleProfileSection('professional')}
              style={[
                styles.prettyBoxEditBtn,
                {
                  backgroundColor: openProfileSection === 'professional' ? 'rgba(255,69,58,0.12)' : 'rgba(5, 194, 121, 0.12)',
                  borderColor: openProfileSection === 'professional' ? '#FF453A' : '#05c279',
                },
              ]}
            >
              <MaterialCommunityIcons
                name={openProfileSection === 'professional' ? 'close' : 'pencil-outline'}
                size={13}
                color={openProfileSection === 'professional' ? '#FF453A' : '#05c279'}
              />
              <Text
                style={[
                  styles.prettyBoxEditBtnText,
                  { color: openProfileSection === 'professional' ? '#FF453A' : '#05c279' },
                ]}
              >
                {openProfileSection === 'professional' ? 'Close' : 'Edit'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Pretty Summary Box (Closed) */}
          {openProfileSection !== 'professional' ? (
            <View style={styles.prettySummaryContent}>
              <View style={styles.prettySummaryRow}>
                <Text style={[styles.prettySummaryLabel, { color: activeTheme.textSecondary }]}>Experience</Text>
                <View style={[styles.prettyValueChip, { backgroundColor: 'rgba(168, 85, 247, 0.12)' }]}>
                  <MaterialCommunityIcons name="star-outline" size={13} color="#A855F7" />
                  <Text style={[styles.prettyValueChipText, { color: '#A855F7' }]}>{formExperience || '0'} Years Experience</Text>
                </View>
              </View>
              <View style={styles.prettySummaryRow}>
                <Text style={[styles.prettySummaryLabel, { color: activeTheme.textSecondary }]}>Languages</Text>
                <Text style={[styles.prettySummaryVal, { color: activeTheme.textPrimary }]}>{formLanguages || 'Not specified'}</Text>
              </View>
              <View style={styles.prettySummaryRow}>
                <Text style={[styles.prettySummaryLabel, { color: activeTheme.textSecondary }]}>Work Type</Text>
                <Text style={[styles.prettySummaryVal, { color: activeTheme.textPrimary }]}>{formWorkType || 'Flexible / On-demand'}</Text>
              </View>
              <View style={styles.prettySummaryRow}>
                <Text style={[styles.prettySummaryLabel, { color: activeTheme.textSecondary }]}>Working Hours</Text>
                <Text style={[styles.prettySummaryVal, { color: activeTheme.textPrimary }]}>{formWorkingHours || 'Not specified'}</Text>
              </View>
              <View style={styles.prettySummaryRow}>
                <Text style={[styles.prettySummaryLabel, { color: activeTheme.textSecondary }]}>Available From</Text>
                <Text style={[styles.prettySummaryVal, { color: activeTheme.textPrimary }]}>{formAvailableFrom || 'Immediate'}</Text>
              </View>
              {formAboutMe ? (
                <View style={{ marginTop: 4, padding: 8, borderRadius: 8, backgroundColor: activeTheme.tableHeaderBg }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: activeTheme.textSecondary, marginBottom: 2 }}>About Me / Bio:</Text>
                  <Text style={{ fontSize: 12, color: activeTheme.textPrimary, lineHeight: 16 }} numberOfLines={2}>{formAboutMe}</Text>
                </View>
              ) : null}
            </View>
          ) : (
            /* Open Form View */
            <View style={styles.prettyFormWrap}>
              <View style={styles.webFormRow}>
                <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary }]}>About Me / Bio:</Text>
                <TextInput
                  style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg, minHeight: 70, textAlignVertical: 'top' }]}
                  value={formAboutMe}
                  onChangeText={setFormAboutMe}
                  multiline={true}
                  numberOfLines={3}
                  placeholder="Describe your expertise, specialty, and background..."
                  placeholderTextColor={activeTheme.textSecondary}
                />
              </View>

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={[styles.webFormRow, { flex: 0.9 }]}>
                  <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary }]}>Experience (Years):</Text>
                  <TextInput
                    style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                    value={formExperience}
                    onChangeText={setFormExperience}
                    keyboardType="numeric"
                    placeholder="e.g. 5"
                    placeholderTextColor={activeTheme.textSecondary}
                  />
                </View>
                <View style={[styles.webFormRow, { flex: 1.5 }]}>
                  <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary }]}>Languages Spoken:</Text>
                  <TextInput
                    style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                    value={formLanguages}
                    onChangeText={setFormLanguages}
                    placeholder="e.g. Hindi, English, Bengali"
                    placeholderTextColor={activeTheme.textSecondary}
                  />
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={[styles.webFormRow, { flex: 1 }]}>
                  <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary }]}>Preferred Work Type:</Text>
                  <TextInput
                    style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                    value={formWorkType}
                    onChangeText={setFormWorkType}
                    placeholder="e.g. Full-time / On-demand"
                    placeholderTextColor={activeTheme.textSecondary}
                  />
                </View>
                <View style={[styles.webFormRow, { flex: 1 }]}>
                  <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary }]}>Working Hours / Shift:</Text>
                  <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                    {[
                      { label: '☀️ Day', value: 'Day (06:00 AM - 06:00 PM)', color: '#FFD60A' },
                      { label: '🌙 Night', value: 'Night (06:00 PM - 06:00 AM)', color: '#A78BFA' },
                      { label: '🕒 24 Hours', value: '24 Hours (Day & Night)', color: '#30D158' },
                    ].map((sh) => {
                      const active = formWorkingHours === sh.value;
                      return (
                        <TouchableOpacity
                          key={sh.value}
                          onPress={() => setFormWorkingHours(sh.value)}
                          style={{
                            paddingHorizontal: 10,
                            paddingVertical: 6,
                            borderRadius: 8,
                            borderWidth: 1,
                            borderColor: active ? sh.color : activeTheme.cardBorder,
                            backgroundColor: active ? `${sh.color}22` : activeTheme.tableHeaderBg,
                          }}
                        >
                          <Text style={{ fontSize: 11, fontWeight: '700', color: active ? sh.color : activeTheme.textSecondary }}>
                            {sh.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                  <TextInput
                    style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                    value={formWorkingHours}
                    onChangeText={setFormWorkingHours}
                    placeholder="e.g. 24 Hours (Day & Night)"
                    placeholderTextColor={activeTheme.textSecondary}
                  />
                </View>
              </View>

              <View style={styles.webFormRow}>
                <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary }]}>Available From:</Text>
                <TextInput
                  style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                  value={formAvailableFrom}
                  onChangeText={setFormAvailableFrom}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={activeTheme.textSecondary}
                />
              </View>

              <View style={styles.webFormRow}>
                <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary }]}>Service Description:</Text>
                <TextInput
                  style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg, minHeight: 60, textAlignVertical: 'top' }]}
                  value={formServiceDesc}
                  onChangeText={setFormServiceDesc}
                  multiline={true}
                  numberOfLines={2}
                  placeholder="Detailed description of services offered..."
                  placeholderTextColor={activeTheme.textSecondary}
                />
              </View>

              <View style={styles.prettyFormActionRow}>
                <TouchableOpacity
                  onPress={handleSaveProfile}
                  disabled={isSavingProfile}
                  style={[styles.prettyFormSaveBtn, { backgroundColor: '#05c279' }]}
                >
                  {isSavingProfile ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <MaterialCommunityIcons name="check-bold" size={15} color="#FFFFFF" />
                      <Text style={styles.prettyFormSaveBtnText}>Save Changes</Text>
                    </>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={handleCancelProfileEdit}
                  style={[styles.prettyFormCancelBtn, { borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                >
                  <Text style={[styles.prettyFormCancelBtnText, { color: activeTheme.textSecondary }]}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </GlassCard>

        {/* CONTAINER 5: RATES & SALARY EXPECTATIONS */}
        <GlassCard theme={theme} style={styles.prettyProfileBox} intensity={activeTheme.glassIntensity}>
          <View style={styles.prettyBoxHeader}>
            <View style={styles.prettyBoxTitleWrap}>
              <View style={[styles.prettyBoxIconWrap, { backgroundColor: 'rgba(245, 158, 11, 0.15)' }]}>
                <MaterialCommunityIcons name="currency-inr" size={20} color="#F59E0B" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.prettyBoxTitle, { color: activeTheme.textPrimary }]}>Rates & Salary Expectations</Text>
                <Text style={[styles.prettyBoxSubtitle, { color: activeTheme.textSecondary }]}>Hourly, Daily, Monthly Rates</Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={() => toggleProfileSection('rates')}
              style={[
                styles.prettyBoxEditBtn,
                {
                  backgroundColor: openProfileSection === 'rates' ? 'rgba(255,69,58,0.12)' : 'rgba(5, 194, 121, 0.12)',
                  borderColor: openProfileSection === 'rates' ? '#FF453A' : '#05c279',
                },
              ]}
            >
              <MaterialCommunityIcons
                name={openProfileSection === 'rates' ? 'close' : 'pencil-outline'}
                size={13}
                color={openProfileSection === 'rates' ? '#FF453A' : '#05c279'}
              />
              <Text
                style={[
                  styles.prettyBoxEditBtnText,
                  { color: openProfileSection === 'rates' ? '#FF453A' : '#05c279' },
                ]}
              >
                {openProfileSection === 'rates' ? 'Close' : 'Edit'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Pretty Summary Box (Closed) */}
          {openProfileSection !== 'rates' ? (
            <View style={styles.prettySummaryContent}>
              <View style={styles.ratesSummaryGrid}>
                <View style={[styles.ratesSummaryCard, { backgroundColor: activeTheme.tableHeaderBg, borderColor: activeTheme.cardBorder }]}>
                  <Text style={[styles.ratesSummaryCardLabel, { color: activeTheme.textSecondary }]}>Hourly Rate</Text>
                  <Text style={styles.ratesSummaryCardVal}>₹{formHourlyRate || '0'}<Text style={{ fontSize: 11, fontWeight: '600', color: activeTheme.textSecondary }}> / hr</Text></Text>
                </View>

                <View style={[styles.ratesSummaryCard, { backgroundColor: activeTheme.tableHeaderBg, borderColor: activeTheme.cardBorder }]}>
                  <Text style={[styles.ratesSummaryCardLabel, { color: activeTheme.textSecondary }]}>Daily Rate</Text>
                  <Text style={styles.ratesSummaryCardVal}>₹{formDailyRate || '0'}<Text style={{ fontSize: 11, fontWeight: '600', color: activeTheme.textSecondary }}> / day</Text></Text>
                </View>

                <View style={[styles.ratesSummaryCard, { backgroundColor: activeTheme.tableHeaderBg, borderColor: activeTheme.cardBorder }]}>
                  <Text style={[styles.ratesSummaryCardLabel, { color: activeTheme.textSecondary }]}>Monthly Rate</Text>
                  <Text style={styles.ratesSummaryCardVal}>₹{formMonthlyRate || '0'}<Text style={{ fontSize: 11, fontWeight: '600', color: activeTheme.textSecondary }}> / mo</Text></Text>
                </View>

                <View style={[styles.ratesSummaryCard, { backgroundColor: activeTheme.tableHeaderBg, borderColor: activeTheme.cardBorder }]}>
                  <Text style={[styles.ratesSummaryCardLabel, { color: activeTheme.textSecondary }]}>Expected Salary</Text>
                  <Text style={styles.ratesSummaryCardVal}>₹{formExpectedSalary || '0'}<Text style={{ fontSize: 11, fontWeight: '600', color: activeTheme.textSecondary }}> / mo</Text></Text>
                </View>
              </View>
            </View>
          ) : (
            /* Open Form View */
            <View style={styles.prettyFormWrap}>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={[styles.webFormRow, { flex: 1 }]}>
                  <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary }]}>Hourly Rate (₹):</Text>
                  <TextInput
                    style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                    value={formHourlyRate}
                    onChangeText={setFormHourlyRate}
                    keyboardType="numeric"
                    placeholder="e.g. 299"
                    placeholderTextColor={activeTheme.textSecondary}
                  />
                </View>
                <View style={[styles.webFormRow, { flex: 1 }]}>
                  <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary }]}>Daily Rate (₹):</Text>
                  <TextInput
                    style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                    value={formDailyRate}
                    onChangeText={setFormDailyRate}
                    keyboardType="numeric"
                    placeholder="e.g. 1499"
                    placeholderTextColor={activeTheme.textSecondary}
                  />
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={[styles.webFormRow, { flex: 1 }]}>
                  <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary }]}>Monthly Rate (₹):</Text>
                  <TextInput
                    style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                    value={formMonthlyRate}
                    onChangeText={setFormMonthlyRate}
                    keyboardType="numeric"
                    placeholder="e.g. 25000"
                    placeholderTextColor={activeTheme.textSecondary}
                  />
                </View>
                <View style={[styles.webFormRow, { flex: 1 }]}>
                  <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary }]}>Expected Salary (₹):</Text>
                  <TextInput
                    style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                    value={formExpectedSalary}
                    onChangeText={setFormExpectedSalary}
                    keyboardType="numeric"
                    placeholder="e.g. 30000"
                    placeholderTextColor={activeTheme.textSecondary}
                  />
                </View>
              </View>

              <View style={styles.prettyFormActionRow}>
                <TouchableOpacity
                  onPress={handleSaveProfile}
                  disabled={isSavingProfile}
                  style={[styles.prettyFormSaveBtn, { backgroundColor: '#05c279' }]}
                >
                  {isSavingProfile ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <MaterialCommunityIcons name="check-bold" size={15} color="#FFFFFF" />
                      <Text style={styles.prettyFormSaveBtnText}>Save Changes</Text>
                    </>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={handleCancelProfileEdit}
                  style={[styles.prettyFormCancelBtn, { borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                >
                  <Text style={[styles.prettyFormCancelBtnText, { color: activeTheme.textSecondary }]}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </GlassCard>

        {/* CONTAINER 6: ACCOUNT & VERIFICATION STATUS */}
        <GlassCard theme={theme} style={styles.prettyProfileBox} intensity={activeTheme.glassIntensity}>
          <View style={styles.prettyBoxHeader}>
            <View style={styles.prettyBoxTitleWrap}>
              <View style={[styles.prettyBoxIconWrap, { backgroundColor: 'rgba(5, 194, 121, 0.15)' }]}>
                <MaterialCommunityIcons name="shield-check" size={20} color="#05c279" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.prettyBoxTitle, { color: activeTheme.textPrimary }]}>Account & Verification Status</Text>
                <Text style={[styles.prettyBoxSubtitle, { color: activeTheme.textSecondary }]}>Platform role and verification standing</Text>
              </View>
            </View>
          </View>

          <View style={[styles.prettySummaryContent, { paddingTop: 12 }]}>
            <View style={styles.webStatusTable}>
              <View style={styles.webStatusItemRow}>
                <Text style={[styles.webStatusItemLabel, { color: activeTheme.textPrimary }]}>Role:</Text>
                <View style={[styles.webBadgeGreenPill, { backgroundColor: 'rgba(5, 194, 121, 0.15)' }]}>
                  <Text style={[styles.webBadgeGreenPillText, { color: '#05c279' }]}>Service Provider</Text>
                </View>
              </View>

              <View style={styles.webStatusItemRow}>
                <Text style={[styles.webStatusItemLabel, { color: activeTheme.textPrimary }]}>Verified Status:</Text>
                <View
                  style={[
                    styles.webBadgeGreenPill,
                    {
                      backgroundColor:
                        verStatus === 'approved'
                          ? 'rgba(5, 194, 121, 0.15)'
                          : verStatus === 'under_review'
                          ? 'rgba(255, 214, 10, 0.15)'
                          : 'rgba(255, 69, 58, 0.15)',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.webBadgeGreenPillText,
                      {
                        color:
                          verStatus === 'approved'
                            ? '#05c279'
                            : verStatus === 'under_review'
                            ? activeTheme.statusPendingText
                            : '#FF453A',
                      },
                    ]}
                  >
                    {verStatus.toUpperCase()}
                  </Text>
                </View>
              </View>

              <View style={styles.webStatusItemRow}>
                <Text style={[styles.webStatusItemLabel, { color: activeTheme.textPrimary }]}>Account Status:</Text>
                <View style={[styles.webBadgeGreenPill, { backgroundColor: accountActive ? 'rgba(5, 194, 121, 0.15)' : 'rgba(255, 69, 58, 0.15)' }]}>
                  <Text style={[styles.webBadgeGreenPillText, { color: accountActive ? '#05c279' : '#FF453A' }]}>
                    {accountActive ? 'Online' : 'Offline'}
                  </Text>
                </View>
              </View>

              <View style={styles.webStatusItemRow}>
                <Text style={[styles.webStatusItemLabel, { color: activeTheme.textPrimary }]}>ID Verification:</Text>
                <View
                  style={[
                    styles.webBadgeGreenPill,
                    {
                      backgroundColor:
                        verStatus === 'approved'
                          ? 'rgba(5, 194, 121, 0.15)'
                          : verStatus === 'under_review'
                          ? 'rgba(255, 214, 10, 0.15)'
                          : 'rgba(255, 69, 58, 0.15)',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.webBadgeGreenPillText,
                      {
                        color:
                          verStatus === 'approved'
                            ? '#05c279'
                            : verStatus === 'under_review'
                            ? activeTheme.statusPendingText
                            : '#FF453A',
                      },
                    ]}
                  >
                    {verStatus.toUpperCase()}
                  </Text>
                </View>
              </View>
            </View>

            {/* Operating as Individual Provider Box */}
            {!hasCompany && (
              <View style={[styles.webIndividualBox, { backgroundColor: activeTheme.tableHeaderBg, borderColor: activeTheme.cardBorder, marginTop: 10 }]}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
                  <MaterialCommunityIcons name="account-circle-outline" size={26} color="#8E8E93" />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.webIndividualBoxTitle, { color: activeTheme.textPrimary }]}>
                      Operating as Individual Provider
                    </Text>
                    <Text style={[styles.webIndividualBoxSubtitle, { color: activeTheme.textSecondary }]}>
                      Want to unlock branch locations and staff management? Register as a Shop below or register a Company.
                    </Text>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  <TouchableOpacity
                    onPress={() => {
                      setCompanyModalBadge('shop');
                      setCompanyModalVisible(true);
                    }}
                    style={[styles.webRegisterCompanyBtn, { borderColor: '#05c279', backgroundColor: 'rgba(5, 194, 121, 0.1)' }]}
                  >
                    <MaterialCommunityIcons name="storefront-outline" size={14} color="#05c279" />
                    <Text style={styles.webRegisterCompanyBtnText}>Register as Shop</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => {
                      setCompanyModalBadge('company');
                      setCompanyModalVisible(true);
                    }}
                    style={[styles.webRegisterCompanyBtn, { borderColor: '#0084FF' }]}
                  >
                    <MaterialCommunityIcons name="office-building" size={14} color="#0084FF" />
                    <Text style={[styles.webRegisterCompanyBtnText, { color: '#0084FF' }]}>Register Company</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        </GlassCard>

        {/* CONTAINER 7: REGISTER AS A SHOP FORM */}
        <GlassCard theme={theme} style={styles.prettyProfileBox} intensity={activeTheme.glassIntensity}>
          <View style={styles.prettyBoxHeader}>
            <View style={styles.prettyBoxTitleWrap}>
              <View style={[styles.prettyBoxIconWrap, { backgroundColor: 'rgba(5, 194, 121, 0.16)' }]}>
                <MaterialCommunityIcons
                  name={hasCompany && companyBadge === 'company' ? 'office-building' : 'storefront-outline'}
                  size={20}
                  color="#05c279"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.prettyBoxTitle, { color: activeTheme.textPrimary }]}>
                  {hasCompany && companyBadge === 'shop' ? 'Registered Shop Profile' : 'Register as a Shop'}
                </Text>
                <Text style={[styles.prettyBoxSubtitle, { color: activeTheme.textSecondary }]}>
                  {hasCompany
                    ? `${formCompanyName || 'Registered Business'} • ${companyBadge === 'shop' ? 'Verified Shop' : 'Company'}`
                    : 'Set up your shop storefront, contact, hours & unlock branches'}
                </Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={() => toggleProfileSection('shop')}
              style={[
                styles.prettyBoxEditBtn,
                {
                  backgroundColor: openProfileSection === 'shop' ? 'rgba(255,69,58,0.12)' : 'rgba(5, 194, 121, 0.12)',
                  borderColor: openProfileSection === 'shop' ? '#FF453A' : '#05c279',
                },
              ]}
            >
              <MaterialCommunityIcons
                name={openProfileSection === 'shop' ? 'close' : 'pencil-outline'}
                size={13}
                color={openProfileSection === 'shop' ? '#FF453A' : '#05c279'}
              />
              <Text
                style={[
                  styles.prettyBoxEditBtnText,
                  { color: openProfileSection === 'shop' ? '#FF453A' : '#05c279' },
                ]}
              >
                {openProfileSection === 'shop' ? 'Close' : (hasCompany ? 'Edit' : 'Register')}
              </Text>
            </TouchableOpacity>
          </View>

          {openProfileSection !== 'shop' ? (
            <View style={styles.prettySummaryContent}>
              <View style={styles.prettySummaryRow}>
                <Text style={[styles.prettySummaryLabel, { color: activeTheme.textSecondary }]}>Account Type</Text>
                <View
                  style={[
                    styles.prettyValueChip,
                    { backgroundColor: hasCompany ? 'rgba(5, 194, 121, 0.14)' : activeTheme.tableHeaderBg },
                  ]}
                >
                  <MaterialCommunityIcons
                    name={!hasCompany ? 'account-outline' : companyBadge === 'shop' ? 'storefront' : 'domain'}
                    size={13}
                    color={hasCompany ? '#05c279' : activeTheme.textSecondary}
                  />
                  <Text style={[styles.prettyValueChipText, { color: hasCompany ? '#05c279' : activeTheme.textPrimary }]}>
                    {!hasCompany ? 'Individual Provider' : companyBadge === 'shop' ? 'Shop' : 'Company'}
                  </Text>
                </View>
              </View>
              <View style={styles.prettySummaryRow}>
                <Text style={[styles.prettySummaryLabel, { color: activeTheme.textSecondary }]}>
                  {companyBadge === 'company' && hasCompany ? 'Business Name' : 'Shop Name'}
                </Text>
                <Text style={[styles.prettySummaryVal, { color: activeTheme.textPrimary }]} numberOfLines={1}>
                  {formCompanyName || 'Not registered yet'}
                </Text>
              </View>
              <View style={styles.prettySummaryRow}>
                <Text style={[styles.prettySummaryLabel, { color: activeTheme.textSecondary }]}>Shop Address</Text>
                <Text style={[styles.prettySummaryVal, { color: activeTheme.textPrimary }]} numberOfLines={1}>
                  {formAddress || 'Not set'}
                </Text>
              </View>
              <View style={styles.prettySummaryRow}>
                <Text style={[styles.prettySummaryLabel, { color: activeTheme.textSecondary }]}>Working Hours</Text>
                <Text style={[styles.prettySummaryVal, { color: activeTheme.textPrimary }]}>
                  {formWorkingHours || 'Not set'}
                </Text>
              </View>
            </View>
          ) : (
            <View style={styles.prettyFormWrap}>
              <View style={styles.webFormRow}>
                <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary }]}>Business Registration Type:</Text>
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
                  <TouchableOpacity
                    onPress={() => setShopFormBadge('shop')}
                    style={[
                      styles.genderPillBtn,
                      {
                        backgroundColor: shopFormBadge === 'shop' ? '#05c279' : activeTheme.tableHeaderBg,
                        borderColor: shopFormBadge === 'shop' ? '#05c279' : activeTheme.cardBorder,
                      },
                    ]}
                  >
                    <Text style={{ color: shopFormBadge === 'shop' ? '#FFFFFF' : activeTheme.textPrimary, fontWeight: '700', fontSize: 12 }}>
                      🏪 Shop
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => setShopFormBadge('company')}
                    style={[
                      styles.genderPillBtn,
                      {
                        backgroundColor: shopFormBadge === 'company' ? '#05c279' : activeTheme.tableHeaderBg,
                        borderColor: shopFormBadge === 'company' ? '#05c279' : activeTheme.cardBorder,
                      },
                    ]}
                  >
                    <Text style={{ color: shopFormBadge === 'company' ? '#FFFFFF' : activeTheme.textPrimary, fontWeight: '700', fontSize: 12 }}>
                      🏢 Company
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.webFormRow}>
                <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary }]}>
                  {shopFormBadge === 'shop' ? 'Shop Name:' : 'Company Name:'} <Text style={{ color: '#FF453A' }}>*</Text>
                </Text>
                <TextInput
                  style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                  value={shopFormName}
                  onChangeText={setShopFormName}
                  placeholder={shopFormBadge === 'shop' ? 'e.g. Apex Auto Detailing & Wash Shop' : 'e.g. Apex Detailing Hub Pvt Ltd'}
                  placeholderTextColor={activeTheme.textSecondary}
                />
              </View>

              <View style={styles.webFormRow}>
                <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary }]}>Shop Contact Number:</Text>
                <TextInput
                  style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                  value={shopFormPhone}
                  onChangeText={setShopFormPhone}
                  keyboardType="phone-pad"
                  placeholder="+91 XXXXX XXXXX"
                  placeholderTextColor={activeTheme.textSecondary}
                />
              </View>

              <View style={styles.webFormRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                  <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary, marginBottom: 0 }]}>Shop Address / Location:</Text>
                  <TouchableOpacity
                    onPress={handleLocateShopAddress}
                    disabled={isLocating}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: 'rgba(0, 132, 255, 0.12)' }}
                  >
                    {isLocating ? (
                      <ActivityIndicator size="small" color="#0084FF" />
                    ) : (
                      <MaterialCommunityIcons name="crosshairs-gps" size={13} color="#0084FF" />
                    )}
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#0084FF' }}>GPS Pin</Text>
                  </TouchableOpacity>
                </View>
                <TextInput
                  style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                  value={shopFormAddress}
                  onChangeText={setShopFormAddress}
                  placeholder="Shop number, street, market area..."
                  placeholderTextColor={activeTheme.textSecondary}
                />
              </View>

              <View style={styles.webFormRow}>
                <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary }]}>Shop Working Hours:</Text>
                <TextInput
                  style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                  value={shopFormHours}
                  onChangeText={setShopFormHours}
                  placeholder="e.g. 09:00 AM - 09:00 PM"
                  placeholderTextColor={activeTheme.textSecondary}
                />
              </View>

              <View style={styles.webFormRow}>
                <Text style={[styles.webFormLabel, { color: activeTheme.textPrimary }]}>Shop Specialty / Description:</Text>
                <TextInput
                  style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg, minHeight: 62, textAlignVertical: 'top' }]}
                  value={shopFormDesc}
                  onChangeText={setShopFormDesc}
                  multiline={true}
                  numberOfLines={2}
                  placeholder="Describe services offered at your shop..."
                  placeholderTextColor={activeTheme.textSecondary}
                />
              </View>

              <View style={styles.prettyFormActionRow}>
                <TouchableOpacity
                  onPress={handleRegisterShopForm}
                  disabled={isRegisteringShop}
                  style={[styles.prettyFormSaveBtn, { backgroundColor: '#05c279', opacity: isRegisteringShop ? 0.7 : 1 }]}
                >
                  {isRegisteringShop ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <MaterialCommunityIcons name="storefront-check" size={16} color="#FFFFFF" />
                      <Text style={styles.prettyFormSaveBtnText}>
                        {hasCompany
                          ? (shopFormBadge === 'shop' ? 'Save Shop Details' : 'Update Business')
                          : (shopFormBadge === 'shop' ? 'Register as a Shop' : 'Register Company')}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    handleCancelProfileEdit();
                  }}
                  style={[styles.prettyFormCancelBtn, { borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                >
                  <Text style={[styles.prettyFormCancelBtnText, { color: activeTheme.textSecondary }]}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </GlassCard>

        {/* 4. Branch Locations Card (Matches Web Branch Locations in profile.php) */}
        <GlassCard theme={theme} style={styles.webProfileCard} intensity={activeTheme.glassIntensity}>
          <View style={styles.webCardHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <MaterialCommunityIcons name="source-branch" size={18} color="#05c279" />
              <Text style={styles.webCardHeaderTitle}>Branch Locations</Text>
              <View style={styles.webBranchCountBadge}>
                <Text style={styles.webBranchCountBadgeText}>{branches.length}</Text>
              </View>
            </View>

            {hasCompany ? (
              <TouchableOpacity
                onPress={() => setBranchModalVisible(true)}
                style={[styles.webAddBranchBtn, { backgroundColor: '#05c279' }]}
              >
                <MaterialCommunityIcons name="plus" size={14} color="#FFFFFF" />
                <Text style={styles.webAddBranchBtnText}>Add Branch</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                onPress={() => setCompanyModalVisible(true)}
                style={[styles.webRegCompanyToBranchBtn, { borderColor: '#f6c23e' }]}
              >
                <MaterialCommunityIcons name="lock" size={12} color="#f6c23e" />
                <Text style={styles.webRegCompanyToBranchBtnText}>Register Company to Add Branches</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Yellow Alert Box when Company Not Registered */}
          {!hasCompany && (
            <View style={styles.webBranchLockAlert}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, flex: 1 }}>
                <MaterialCommunityIcons name="lock" size={24} color="#f6c23e" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.webBranchLockAlertTitle}>
                    Company Registration Required to Add Branches
                  </Text>
                  <Text style={styles.webBranchLockAlertDesc}>
                    Normal service providers do not have a company name and cannot add branches. You must register a company first to create and manage branch locations.
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => setCompanyModalVisible(true)}
                style={styles.webBranchLockAlertBtn}
              >
                <MaterialCommunityIcons name="office-building" size={14} color="#000000" />
                <Text style={styles.webBranchLockAlertBtnText}>Register Company Now</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Branches Table / List */}
          <View style={styles.webBranchTable}>
            <View style={[styles.webBranchTableHeaderRow, { backgroundColor: activeTheme.tableHeaderBg }]}>
              <Text style={[styles.webBranchTableTh, { width: 30, color: activeTheme.textSecondary }]}>#</Text>
              <Text style={[styles.webBranchTableTh, { flex: 2, color: activeTheme.textSecondary }]}>BRANCH NAME</Text>
              <Text style={[styles.webBranchTableTh, { flex: 3, color: activeTheme.textSecondary }]}>ADDRESS</Text>
              <Text style={[styles.webBranchTableTh, { flex: 2, color: activeTheme.textSecondary }]}>PHONE</Text>
            </View>

            {branches.length === 0 ? (
              <View style={styles.webBranchEmptyBox}>
                <MaterialCommunityIcons name="source-branch" size={24} color={activeTheme.textSecondary} />
                <Text style={[styles.webBranchEmptyText, { color: activeTheme.textSecondary }]}>
                  No branches added yet.
                </Text>
              </View>
            ) : (
              branches.map((b, idx) => (
                <View key={b.id || idx} style={[styles.webBranchTableRow, { borderColor: activeTheme.cardBorder }]}>
                  <Text style={[styles.webBranchTableCell, { width: 30, color: activeTheme.textPrimary }]}>{idx + 1}</Text>
                  <Text style={[styles.webBranchTableCell, { flex: 2, color: activeTheme.textPrimary, fontWeight: '700' }]}>{b.branch_name}</Text>
                  <Text style={[styles.webBranchTableCell, { flex: 3, color: activeTheme.textSecondary }]} numberOfLines={2}>{b.address}</Text>
                  <Text style={[styles.webBranchTableCell, { flex: 2, color: activeTheme.textSecondary }]}>{b.phone || 'N/A'}</Text>
                </View>
              ))
            )}
          </View>
        </GlassCard>

        {/* 5. Linked Payout Bank Account Card */}
        <GlassCard theme={theme} style={styles.webProfileCard} intensity={activeTheme.glassIntensity}>
          <View style={styles.webCardHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <MaterialCommunityIcons name="bank" size={18} color="#05c279" />
              <Text style={styles.webCardHeaderTitle}>Linked Payout Bank Account</Text>
            </View>
            <TouchableOpacity onPress={() => setBankModalVisible(true)} style={[styles.editBankBtn, { backgroundColor: activeTheme.tableHeaderBg }]}>
              <Text style={[styles.editBankBtnText, { color: '#05c279' }]}>{bank ? 'Edit Bank' : 'Add Bank'}</Text>
            </TouchableOpacity>
          </View>

          {bank ? (
            <View style={styles.bankDetailsBox}>
              <View style={styles.bankInfoRow}>
                <Text style={[styles.bankLabel, { color: activeTheme.textSecondary }]}>Account Holder:</Text>
                <Text style={[styles.bankValue, { color: activeTheme.textPrimary }]}>{bank.account_holder_name}</Text>
              </View>
              <View style={styles.bankInfoRow}>
                <Text style={[styles.bankLabel, { color: activeTheme.textSecondary }]}>Bank Name:</Text>
                <Text style={[styles.bankValue, { color: activeTheme.textPrimary }]}>{bank.bank_name}</Text>
              </View>
              <View style={styles.bankInfoRow}>
                <Text style={[styles.bankLabel, { color: activeTheme.textSecondary }]}>Account Number:</Text>
                <Text style={[styles.bankValue, { color: '#05c279', fontWeight: '800' }]}>{bank.masked_account_number || bank.account_number}</Text>
              </View>
              <View style={styles.bankInfoRow}>
                <Text style={[styles.bankLabel, { color: activeTheme.textSecondary }]}>IFSC Code:</Text>
                <Text style={[styles.bankValue, { color: activeTheme.textPrimary }]}>{bank.ifsc_code}</Text>
              </View>
              {bank.upi_id ? (
                <View style={styles.bankInfoRow}>
                  <Text style={[styles.bankLabel, { color: activeTheme.textSecondary }]}>UPI ID:</Text>
                  <Text style={[styles.bankValue, { color: activeTheme.textPrimary }]}>{bank.upi_id}</Text>
                </View>
              ) : null}
            </View>
          ) : (
            <View style={styles.noBankBox}>
              <Text style={[styles.noBankText, { color: activeTheme.textSecondary }]}>
                No bank account linked yet. Link your bank account to receive service payout settlements.
              </Text>
              <TouchableOpacity onPress={() => setBankModalVisible(true)} style={[styles.addBankBtn, { backgroundColor: '#05c279' }]}>
                <MaterialCommunityIcons name="plus" size={16} color="#FFFFFF" />
                <Text style={styles.addBankBtnText}>Link Bank Account</Text>
              </TouchableOpacity>
            </View>
          )}
        </GlassCard>

        {/* 6. Live Booking Ringtone & Sound Alert Card */}
        <GlassCard theme={theme} style={styles.webProfileCard} intensity={activeTheme.glassIntensity}>
          <View style={styles.webCardHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <MaterialCommunityIcons name="bell-ring-outline" size={18} color="#0084FF" />
              <Text style={styles.webCardHeaderTitle}>Live Booking Ringtone & Sound Alert</Text>
            </View>
            <TouchableOpacity
              onPress={() => setRingtoneSettingsModalVisible(true)}
              style={[styles.editBankBtn, { backgroundColor: 'rgba(0, 132, 255, 0.15)' }]}
            >
              <Text style={[styles.editBankBtnText, { color: '#0084FF' }]}>Change Ringtone</Text>
            </TouchableOpacity>
          </View>
          <View style={{ padding: 14 }}>
            <Text style={{ fontSize: 13, color: activeTheme.textSecondary, marginBottom: 12 }}>
              Customize your continuous ringtone and device sound for new incoming service bookings.
            </Text>
            <TouchableOpacity
              onPress={() => setRingtoneSettingsModalVisible(true)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: 12,
                borderRadius: 10,
                backgroundColor: activeTheme.tableHeaderBg,
                borderWidth: 1,
                borderColor: activeTheme.cardBorder,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <MaterialCommunityIcons name="music-note" size={20} color="#0084FF" />
                <View>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: activeTheme.textPrimary }}>
                    Configure Live Ringtone
                  </Text>
                  <Text style={{ fontSize: 11, color: activeTheme.textSecondary }}>
                    ServEasy Default or Custom Device Music
                  </Text>
                </View>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={18} color={activeTheme.textSecondary} />
            </TouchableOpacity>
          </View>
        </GlassCard>
      </View>
    );
  };

  // ─── Render My Wallet & Payouts Section ─────────────────────────────────────
  const renderWalletPayoutsSection = () => {
    const bank = profileData?.bank_account;

    return (
      <View style={styles.fullWidthSection}>
        <Text style={[styles.sectionSubtitle, isMobile && styles.sectionSubtitleMobile, { color: activeTheme.textSecondary, marginBottom: 16 }]}>
          Track your wallet balance, platform commission settlements, and linked bank account for payouts.
        </Text>

        {/* 3 Metric Cards: Wallet, Dues, Total Sales */}
        <View style={isMobile ? styles.statsContainerMobile : styles.statsContainer}>
          <GlassCard theme={theme} style={[styles.statCard, isMobile ? styles.statCardMobile : null]} intensity={activeTheme.glassIntensity}>
            <View style={styles.statHeader}>
              <Text style={[styles.statTitle, isMobile && styles.statTitleMobile, { color: activeTheme.textSecondary }]} numberOfLines={1}>
                WALLET BALANCE
              </Text>
              <MaterialCommunityIcons name="wallet-outline" size={isMobile ? 14 : 20} color="#30D158" />
            </View>
            <Text style={[styles.statValue, isMobile && styles.statValueMobile, { color: '#30D158' }]} numberOfLines={1}>
              ₹{walletBalance.toFixed(2)}
            </Text>
            <Text style={{ fontSize: 11, marginTop: 4, color: activeTheme.textSecondary }}>Available for payout</Text>
          </GlassCard>

          <GlassCard theme={theme} style={[styles.statCard, isMobile ? styles.statCardMobile : null]} intensity={activeTheme.glassIntensity}>
            <View style={styles.statHeader}>
              <Text style={[styles.statTitle, isMobile && styles.statTitleMobile, { color: activeTheme.textSecondary }]} numberOfLines={1}>
                SERVICE CHARGES
              </Text>
              <MaterialCommunityIcons name="cash-multiple" size={isMobile ? 14 : 20} color={serviceChargeDue > 0 ? '#FF453A' : '#30D158'} />
            </View>
            <Text style={[styles.statValue, isMobile && styles.statValueMobile, { color: serviceChargeDue > 0 ? '#FF453A' : '#30D158' }]} numberOfLines={1}>
              ₹{serviceChargeDue.toFixed(2)}
            </Text>
            <Text style={{ fontSize: 11, marginTop: 4, color: activeTheme.textSecondary }}>
              {serviceChargeDue > 0 ? 'Dues outstanding' : 'All dues clear'}
            </Text>
          </GlassCard>

          <GlassCard theme={theme} style={[styles.statCard, isMobile ? styles.statCardMobile : null]} intensity={activeTheme.glassIntensity}>
            <View style={styles.statHeader}>
              <Text style={[styles.statTitle, isMobile && styles.statTitleMobile, { color: activeTheme.textSecondary }]} numberOfLines={1}>
                TOTAL SALES
              </Text>
              <MaterialCommunityIcons name="currency-inr" size={isMobile ? 14 : 20} color="#0084FF" />
            </View>
            <Text style={[styles.statValue, isMobile && styles.statValueMobile, { color: '#0084FF' }]} numberOfLines={1}>
              ₹{typeof totalRevenue === 'number' ? totalRevenue.toFixed(2) : totalRevenue}
            </Text>
            <Text style={{ fontSize: 11, marginTop: 4, color: activeTheme.textSecondary }}>Gross completed orders</Text>
          </GlassCard>
        </View>

        {/* Outstanding Service Charge Warning Banner */}
        {serviceChargeDue > 0 && (
          <GlassCard
            theme={theme}
            style={[styles.webProfileCard, { borderColor: '#FF453A', backgroundColor: 'rgba(255, 69, 58, 0.08)', marginBottom: 16 }]}
            intensity={activeTheme.glassIntensity}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <View style={{ flex: 1, minWidth: 200 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                  <MaterialCommunityIcons name="alert-circle" size={18} color="#FF453A" />
                  <Text style={{ fontSize: 14, fontWeight: '700', color: activeTheme.textPrimary }}>
                    Outstanding Service Charge: ₹{serviceChargeDue.toFixed(2)}
                  </Text>
                </View>
                <Text style={{ fontSize: 12, color: activeTheme.textSecondary }}>
                  Clear your outstanding site commission dues to keep accepting new customer wash requests.
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowPayDuesModal(true)}
                style={{ backgroundColor: '#FF453A', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8, flexDirection: 'row', alignItems: 'center', gap: 6 }}
              >
                <MaterialCommunityIcons name="credit-card-outline" size={16} color="#FFFFFF" />
                <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>Pay Dues</Text>
              </TouchableOpacity>
            </View>
          </GlassCard>
        )}

        {/* Linked Payout Bank Details */}
        <GlassCard theme={theme} style={[styles.webProfileCard, { borderColor: activeTheme.cardBorder, marginBottom: 16 }]} intensity={activeTheme.glassIntensity}>
          <View style={styles.webCardHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <MaterialCommunityIcons name="bank" size={20} color={activeTheme.iconColor} />
              <Text style={[styles.webCardHeaderTitle, { color: activeTheme.textPrimary }]}>Linked Payout Bank Account</Text>
            </View>
            {bank ? (
              <TouchableOpacity
                onPress={() => setBankModalVisible(true)}
                style={[styles.editBankBtn, { backgroundColor: activeTheme.tableHeaderBg }]}
              >
                <MaterialCommunityIcons name="pencil-outline" size={13} color="#0084FF" />
                <Text style={styles.editBankBtnText}>Edit</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          {bank ? (
            <View style={styles.bankDetailsBox}>
              <View style={styles.bankInfoRow}>
                <Text style={[styles.bankLabel, { color: activeTheme.textSecondary }]}>Account Holder:</Text>
                <Text style={[styles.bankValue, { color: activeTheme.textPrimary }]}>{bank.account_holder_name || profileData?.full_name || 'N/A'}</Text>
              </View>
              <View style={styles.bankInfoRow}>
                <Text style={[styles.bankLabel, { color: activeTheme.textSecondary }]}>Bank Name:</Text>
                <Text style={[styles.bankValue, { color: activeTheme.textPrimary }]}>{bank.bank_name || 'N/A'}</Text>
              </View>
              <View style={styles.bankInfoRow}>
                <Text style={[styles.bankLabel, { color: activeTheme.textSecondary }]}>Account Number:</Text>
                <Text style={[styles.bankValue, { color: '#05c279', fontWeight: '800' }]}>{bank.masked_account_number || bank.account_number}</Text>
              </View>
              <View style={styles.bankInfoRow}>
                <Text style={[styles.bankLabel, { color: activeTheme.textSecondary }]}>IFSC Code:</Text>
                <Text style={[styles.bankValue, { color: activeTheme.textPrimary }]}>{bank.ifsc_code}</Text>
              </View>
              {bank.upi_id ? (
                <View style={styles.bankInfoRow}>
                  <Text style={[styles.bankLabel, { color: activeTheme.textSecondary }]}>UPI ID:</Text>
                  <Text style={[styles.bankValue, { color: activeTheme.textPrimary }]}>{bank.upi_id}</Text>
                </View>
              ) : null}
            </View>
          ) : (
            <View style={styles.noBankBox}>
              <Text style={[styles.noBankText, { color: activeTheme.textSecondary }]}>
                No bank account linked yet. Link your bank account to receive service payout settlements.
              </Text>
              <TouchableOpacity onPress={() => setBankModalVisible(true)} style={[styles.addBankBtn, { backgroundColor: '#05c279' }]}>
                <MaterialCommunityIcons name="plus" size={16} color="#FFFFFF" />
                <Text style={styles.addBankBtnText}>Link Bank Account</Text>
              </TouchableOpacity>
            </View>
          )}
        </GlassCard>

        {/* Platform Commission Fee Policy Card */}
        <GlassCard theme={theme} style={[styles.webProfileCard, { borderColor: activeTheme.cardBorder }]} intensity={activeTheme.glassIntensity}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <MaterialCommunityIcons name="information-outline" size={18} color="#0084FF" />
            <Text style={[styles.webCardHeaderTitle, { fontSize: 14, color: activeTheme.textPrimary }]}>Platform Service Charge Policy</Text>
          </View>
          <Text style={{ fontSize: 12, color: activeTheme.textSecondary, lineHeight: 18 }}>
            ServEasy applies a transparent 9% site platform fee on completed service bookings. When settled online, customer payments are transferred into your wallet minus the fee. For cash-on-delivery (COD) jobs, site charges are recorded under your Service Charge Dues balance.
          </Text>
        </GlassCard>
      </View>
    );
  };

  // ─── Render ID Verification & 5-Step Guided Wizard ────────────────────────
  const renderVerificationSection = () => {
    const progress = profileData?.progress;
    const is100 = (progress?.is_100 ?? (completionPercent >= 100)) || completionPercent >= 100;
    const verStatus = (progress?.id_status || profileData?.verified_status || 'not_submitted').toLowerCase();
    const hasSubmittedDocs = Boolean(progress?.ver_record?.id_front_image);
    const showStatusOverview =
      !wizForceEdit &&
      (verStatus === 'approved' ||
        verStatus === 'verified' ||
        (verStatus === 'under_review' && hasSubmittedDocs) ||
        (verStatus === 'pending' && hasSubmittedDocs));

    const wizardSteps: Array<{ num: 1 | 2 | 3 | 4 | 5 | 6; label: string; icon: string }> = [
      { num: 1, label: 'Personal', icon: 'account-outline' },
      { num: 2, label: 'Phone', icon: 'phone' },
      { num: 3, label: 'Email', icon: 'email' },
      { num: 4, label: 'Address', icon: 'map-marker' },
      { num: 5, label: 'ID Proof', icon: 'card-account-details' },
      { num: 6, label: 'Selfie & Submit', icon: 'camera-account' },
    ];

    const idTypeLabelMap: Record<string, string> = {
      aadhaar: 'Aadhaar Card',
      pan: 'PAN Card',
      voter_id: 'Voter ID',
      driving_license: 'Driving License',
      passport: 'Passport',
    };

    const statusBadgeColor =
      verStatus === 'approved' || verStatus === 'verified'
        ? '#30D158'
        : verStatus === 'rejected'
          ? '#FF453A'
          : '#FF9500';

    return (
      <View style={styles.fullWidthSection}>
        <Text style={[styles.sectionSubtitle, isMobile && styles.sectionSubtitleMobile, { color: activeTheme.textSecondary, marginBottom: 14 }]}>
          Complete all 6 verification steps below and submit everything in a single request for Admin approval.
        </Text>

        {/* Top Verification Status Card */}
        <GlassCard
          theme={theme}
          style={[styles.webProfileCard, { borderColor: is100 ? '#30D158' : statusBadgeColor, marginBottom: 16 }]}
          intensity={activeTheme.glassIntensity}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <MaterialCommunityIcons
                name={verStatus === 'approved' || verStatus === 'verified' ? 'shield-check' : 'shield-alert'}
                size={28}
                color={statusBadgeColor}
              />
              <View>
                <Text style={{ fontSize: 16, fontWeight: '700', color: activeTheme.textPrimary }}>
                  {verStatus === 'approved' || verStatus === 'verified'
                    ? 'ID Verified & Approved!'
                    : verStatus === 'under_review' || (verStatus === 'pending' && hasSubmittedDocs)
                      ? 'Verification Under Admin Review'
                      : verStatus === 'rejected'
                        ? 'Verification Rejected — Please Resubmit'
                        : `Verification ${completionPercent}% Complete`}
                </Text>
                <Text style={{ fontSize: 12, color: activeTheme.textSecondary }}>
                  Status:{' '}
                  <Text style={{ fontWeight: '700', color: statusBadgeColor, textTransform: 'uppercase' }}>
                    {verStatus.replace(/_/g, ' ')}
                  </Text>
                </Text>
              </View>
            </View>
            {showStatusOverview && verStatus !== 'approved' && verStatus !== 'verified' && (
              <TouchableOpacity
                onPress={() => {
                  setWizStep(1);
                  setWizForceEdit(true);
                }}
                style={{
                  backgroundColor: 'rgba(0, 132, 255, 0.14)',
                  borderColor: '#0084FF',
                  borderWidth: 1,
                  paddingHorizontal: 12,
                  paddingVertical: 7,
                  borderRadius: 10,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <MaterialCommunityIcons name="pencil-outline" size={14} color="#0084FF" />
                <Text style={{ color: '#0084FF', fontSize: 12, fontWeight: '700' }}>Edit & Resubmit</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Progress Bar Track */}
          <View style={[styles.progressBarTrack, { backgroundColor: activeTheme.tableHeaderBg, marginTop: 6 }]}>
            <View style={[styles.progressBarFill, { width: `${completionPercent}%`, backgroundColor: is100 ? '#30D158' : '#0084FF' }]} />
          </View>
        </GlassCard>

        {showStatusOverview ? (
          /* Read-Only Status View After Submission / Approval */
          <View style={styles.pillarsGrid}>
            {[
              { key: 'phone', label: '1. Phone (20%)', icon: 'phone', done: progress?.pillars?.phone?.done, badge: progress?.pillars?.phone?.done ? 'Verified' : 'Pending' },
              { key: 'email', label: '2. Email (20%)', icon: 'email', done: progress?.pillars?.email?.done, badge: progress?.pillars?.email?.done ? 'Verified' : 'Pending' },
              { key: 'address', label: '3. Address (20%)', icon: 'map-marker', done: progress?.pillars?.address?.done, badge: progress?.pillars?.address?.done ? 'Verified' : 'Pending' },
              { key: 'id_proof', label: '4. ID Proof (20%)', icon: 'card-account-details', done: progress?.pillars?.id_proof?.done, badge: progress?.pillars?.id_proof?.badge || 'Under Review' },
              { key: 'selfie', label: '5. Live Selfie (20%)', icon: 'camera-account', done: progress?.pillars?.selfie?.done, badge: progress?.pillars?.selfie?.badge || 'Captured' },
            ].map((item) => (
              <View
                key={item.key}
                style={[
                  styles.pillarBox,
                  {
                    backgroundColor: activeTheme.tableHeaderBg,
                    borderColor: item.done ? 'rgba(48,209,88,0.35)' : activeTheme.cardBorder,
                    minWidth: item.key === 'selfie' ? '100%' : undefined,
                  },
                ]}
              >
                <View style={styles.pillarHeaderRow}>
                  <MaterialCommunityIcons
                    name={item.icon as any}
                    size={16}
                    color={item.done ? '#30D158' : '#FF9500'}
                  />
                  <Text style={[styles.pillarName, { color: activeTheme.textPrimary }]}>{item.label}</Text>
                </View>
                <View
                  style={[
                    styles.pillarBadge,
                    { backgroundColor: item.done ? 'rgba(48,209,88,0.15)' : 'rgba(255,149,0,0.15)' },
                  ]}
                >
                  <Text style={[styles.pillarBadgeText, { color: item.done ? '#30D158' : '#FF9500' }]}>
                    {item.badge}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        ) : (
          /* Unified 5-Step Verification Wizard (1 Single Submit to Server) */
          <GlassCard
            theme={theme}
            style={[styles.webProfileCard, { borderColor: activeTheme.cardBorder }]}
            intensity={activeTheme.glassIntensity}
          >
            {/* Horizontal Step Indicator */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: activeTheme.cardBorder, marginBottom: 16 }}
            >
              {wizardSteps.map((s) => {
                const isActive = wizStep === s.num;
                const isCompleted = wizStep > s.num;
                return (
                  <TouchableOpacity
                    key={s.num}
                    activeOpacity={0.75}
                    onPress={() => {
                      if (s.num <= wizStep) setWizStep(s.num);
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                      paddingHorizontal: 11,
                      paddingVertical: 7,
                      borderRadius: 20,
                      backgroundColor: isActive
                        ? '#0084FF'
                        : isCompleted
                          ? 'rgba(48, 209, 88, 0.16)'
                          : activeTheme.tableHeaderBg,
                      borderWidth: 1,
                      borderColor: isActive
                        ? '#0084FF'
                        : isCompleted
                          ? 'rgba(48, 209, 88, 0.45)'
                          : activeTheme.cardBorder,
                    }}
                  >
                    <MaterialCommunityIcons
                      name={(isCompleted ? 'check-circle' : s.icon) as any}
                      size={15}
                      color={isActive ? '#FFFFFF' : isCompleted ? '#30D158' : activeTheme.textSecondary}
                    />
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: isActive || isCompleted ? '700' : '600',
                        color: isActive ? '#FFFFFF' : isCompleted ? '#30D158' : activeTheme.textSecondary,
                      }}
                    >
                      {s.num}. {s.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* STEP 1: PERSONAL INFORMATION */}
            {wizStep === 1 && (
              <View>
                <Text style={{ fontSize: 16, fontWeight: '800', color: activeTheme.textPrimary, marginBottom: 4 }}>
                  Step 1 of 6 · Personal Information
                </Text>
                <Text style={{ fontSize: 12, color: activeTheme.textSecondary, marginBottom: 14 }}>
                  Provide your legal personal details matching your Government ID. Saved locally until Step 6 submit.
                </Text>

                <Text style={{ fontSize: 13, fontWeight: '700', color: activeTheme.textPrimary, marginBottom: 6 }}>
                  Full Name *
                </Text>
                <TextInput
                  style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg, marginBottom: 12 }]}
                  value={wizFullName}
                  onChangeText={setWizFullName}
                  placeholder="Enter your full name"
                  placeholderTextColor={activeTheme.textSecondary}
                  autoCapitalize="words"
                  autoComplete="name"
                  textContentType="name"
                />

                <Text style={{ fontSize: 13, fontWeight: '700', color: activeTheme.textPrimary, marginBottom: 6 }}>
                  Gender *
                </Text>
                <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
                  {['Male', 'Female', 'Other'].map((g) => (
                    <TouchableOpacity
                      key={g}
                      onPress={() => setWizGender(g)}
                      style={[
                        styles.genderPillBtn,
                        {
                          backgroundColor: wizGender === g ? '#05c279' : activeTheme.tableHeaderBg,
                          borderColor: wizGender === g ? '#05c279' : activeTheme.cardBorder,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.genderPillBtnText,
                          { color: wizGender === g ? '#FFFFFF' : activeTheme.textPrimary },
                        ]}
                      >
                        {g}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
                  <View style={{ flex: 1.4 }}>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: activeTheme.textPrimary, marginBottom: 6 }}>
                      Date of Birth *
                    </Text>
                    <TouchableOpacity
                      activeOpacity={0.75}
                      onPress={() => openDobCalendar('wiz')}
                      style={[
                        styles.webFormInput,
                        {
                          borderColor: activeTheme.cardBorder,
                          backgroundColor: activeTheme.tableHeaderBg,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        },
                      ]}
                    >
                      <Text style={{ color: wizDob ? activeTheme.textPrimary : activeTheme.textSecondary, fontSize: 13 }}>
                        {wizDob || 'Select Date of Birth'}
                      </Text>
                      <MaterialCommunityIcons name="calendar-month-outline" size={18} color="#0084FF" />
                    </TouchableOpacity>
                  </View>
                  <View style={{ flex: 0.8 }}>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: activeTheme.textPrimary, marginBottom: 6 }}>
                      Age *
                    </Text>
                    <TextInput
                      style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                      value={wizAge}
                      onChangeText={(txt) => setWizAge(txt.replace(/[^0-9]/g, ''))}
                      keyboardType="number-pad"
                      maxLength={3}
                      placeholder="Age"
                      placeholderTextColor={activeTheme.textSecondary}
                    />
                  </View>
                </View>

                <Text style={{ fontSize: 13, fontWeight: '700', color: activeTheme.textPrimary, marginBottom: 6 }}>
                  WhatsApp Number (Optional)
                </Text>
                <TextInput
                  style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg, marginBottom: 8 }]}
                  value={wizWhatsapp}
                  onChangeText={(txt) => setWizWhatsapp(txt.replace(/[^0-9+]/g, ''))}
                  placeholder="Enter WhatsApp number"
                  placeholderTextColor={activeTheme.textSecondary}
                  keyboardType="phone-pad"
                  autoComplete="tel"
                  textContentType="telephoneNumber"
                  maxLength={15}
                />
              </View>
            )}

            {/* STEP 2: PHONE */}
            {wizStep === 2 && (
              <View>
                <Text style={{ fontSize: 16, fontWeight: '800', color: activeTheme.textPrimary, marginBottom: 4 }}>
                  Step 2 of 6 · Phone Number
                </Text>
                <Text style={{ fontSize: 12, color: activeTheme.textSecondary, marginBottom: 14 }}>
                  Confirm your primary mobile number and optional alternate contact. Saved locally until Step 6 submit.
                </Text>

                <Text style={{ fontSize: 13, fontWeight: '700', color: activeTheme.textPrimary, marginBottom: 6 }}>
                  Primary Phone Number *
                </Text>
                <TextInput
                  style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg, marginBottom: 12 }]}
                  value={wizPhone}
                  onChangeText={(txt) => setWizPhone(txt.replace(/[^0-9+]/g, ''))}
                  placeholder="Enter 10-digit mobile number"
                  placeholderTextColor={activeTheme.textSecondary}
                  keyboardType="phone-pad"
                  autoComplete="tel"
                  textContentType="telephoneNumber"
                  maxLength={15}
                />

                <Text style={{ fontSize: 13, fontWeight: '700', color: activeTheme.textPrimary, marginBottom: 6 }}>
                  Alternative Phone Number (Optional)
                </Text>
                <TextInput
                  style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg, marginBottom: 8 }]}
                  value={wizAltPhone}
                  onChangeText={(txt) => setWizAltPhone(txt.replace(/[^0-9+]/g, ''))}
                  placeholder="Enter backup contact number"
                  placeholderTextColor={activeTheme.textSecondary}
                  keyboardType="phone-pad"
                  autoComplete="tel"
                  textContentType="telephoneNumber"
                  maxLength={15}
                />
              </View>
            )}

            {/* STEP 3: EMAIL */}
            {wizStep === 3 && (
              <View>
                <Text style={{ fontSize: 16, fontWeight: '800', color: activeTheme.textPrimary, marginBottom: 4 }}>
                  Step 3 of 6 · Email Address
                </Text>
                <Text style={{ fontSize: 12, color: activeTheme.textSecondary, marginBottom: 14 }}>
                  Your verified email for booking statements, payout invoices, and admin updates.
                </Text>

                <Text style={{ fontSize: 13, fontWeight: '700', color: activeTheme.textPrimary, marginBottom: 6 }}>
                  Email Address *
                </Text>
                <TextInput
                  style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg, marginBottom: 8 }]}
                  value={wizEmail}
                  onChangeText={(txt) => setWizEmail(txt.trim())}
                  placeholder="you@example.com"
                  placeholderTextColor={activeTheme.textSecondary}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  textContentType="emailAddress"
                />
              </View>
            )}

            {/* STEP 4: ADDRESS */}
            {wizStep === 4 && (
              <View>
                <Text style={{ fontSize: 16, fontWeight: '800', color: activeTheme.textPrimary, marginBottom: 4 }}>
                  Step 4 of 6 · Address & Location
                </Text>
                <Text style={{ fontSize: 12, color: activeTheme.textSecondary, marginBottom: 14 }}>
                  Enter your workshop or base address, or tap GPS Auto-Detect (held locally until Step 6 submit).
                </Text>

                <Text style={{ fontSize: 13, fontWeight: '700', color: activeTheme.textPrimary, marginBottom: 6 }}>
                  Default / Workshop Address *
                </Text>
                <TextInput
                  style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg, minHeight: 56, marginBottom: 10 }]}
                  value={wizAddress}
                  onChangeText={setWizAddress}
                  placeholder="House/Shop No, Street, Area, City"
                  placeholderTextColor={activeTheme.textSecondary}
                  multiline
                />

                <Text style={{ fontSize: 13, fontWeight: '700', color: activeTheme.textPrimary, marginBottom: 6 }}>
                  Other / Secondary Address (Optional)
                </Text>
                <TextInput
                  style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg, marginBottom: 10 }]}
                  value={wizOtherAddress}
                  onChangeText={setWizOtherAddress}
                  placeholder="Optional branch or residential address"
                  placeholderTextColor={activeTheme.textSecondary}
                />

                <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: activeTheme.textPrimary, marginBottom: 4 }}>Landmark</Text>
                    <TextInput
                      style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                      value={wizLandmark}
                      onChangeText={setWizLandmark}
                      placeholder="Nearby landmark"
                      placeholderTextColor={activeTheme.textSecondary}
                    />
                  </View>
                  <View style={{ width: 110 }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: activeTheme.textPrimary, marginBottom: 4 }}>Pincode</Text>
                    <TextInput
                      style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                      value={wizPincode}
                      onChangeText={(txt) => setWizPincode(txt.replace(/[^0-9]/g, ''))}
                      placeholder="700052"
                      placeholderTextColor={activeTheme.textSecondary}
                      keyboardType="number-pad"
                      maxLength={6}
                      autoComplete="postal-code"
                      textContentType="postalCode"
                    />
                  </View>
                </View>

                <TouchableOpacity
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    paddingVertical: 11,
                    borderRadius: 12,
                    backgroundColor: activeTheme.tableHeaderBg,
                    borderWidth: 1,
                    borderColor: '#0084FF',
                    marginBottom: 8,
                  }}
                  onPress={handleDetectWizardLocation}
                  disabled={isDetectingWizLoc}
                >
                  {isDetectingWizLoc ? (
                    <ActivityIndicator size="small" color="#0084FF" />
                  ) : (
                    <>
                      <MaterialCommunityIcons name="crosshairs-gps" size={18} color="#0084FF" />
                      <Text style={{ fontSize: 13, fontWeight: '700', color: '#0084FF' }}>Auto-Detect Current GPS Location</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            )}

            {/* STEP 5: GOVERNMENT ID PROOF */}
            {wizStep === 5 && (
              <View>
                <Text style={{ fontSize: 16, fontWeight: '800', color: activeTheme.textPrimary, marginBottom: 4 }}>
                  Step 5 of 6 · Government ID Proof
                </Text>
                <Text style={{ fontSize: 12, color: activeTheme.textSecondary, marginBottom: 14 }}>
                  Select ID type, enter number, and attach photos. Photos upload together with all data on Step 6.
                </Text>

                <Text style={{ fontSize: 13, fontWeight: '700', color: activeTheme.textPrimary, marginBottom: 8 }}>
                  Select Document Type:
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                  {(
                    [
                      { id: 'aadhaar', label: 'Aadhaar Card' },
                      { id: 'pan', label: 'PAN Card' },
                      { id: 'voter_id', label: 'Voter ID' },
                      { id: 'driving_license', label: 'Driving License' },
                      { id: 'passport', label: 'Passport' },
                    ] as const
                  ).map((t) => {
                    const selected = wizIdType === t.id;
                    return (
                      <TouchableOpacity
                        key={t.id}
                        activeOpacity={0.75}
                        onPress={() => {
                          setWizIdType(t.id);
                          if (t.id === 'aadhaar') {
                            setWizIdNumber((prev) => prev.replace(/[^0-9]/g, '').slice(0, 12));
                          } else if (t.id === 'pan') {
                            setWizIdNumber((prev) => prev.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10));
                          }
                        }}
                        style={{
                          paddingHorizontal: 12,
                          paddingVertical: 7,
                          borderRadius: 20,
                          backgroundColor: selected ? '#05c279' : activeTheme.tableHeaderBg,
                          borderWidth: 1,
                          borderColor: selected ? '#05c279' : activeTheme.cardBorder,
                        }}
                      >
                        <Text style={{ fontSize: 12, fontWeight: selected ? '700' : '500', color: selected ? '#FFFFFF' : activeTheme.textPrimary }}>
                          {t.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={{ fontSize: 13, fontWeight: '700', color: activeTheme.textPrimary, marginBottom: 6 }}>
                  Document / Card Number *
                </Text>
                <TextInput
                  style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg, marginBottom: 12 }]}
                  value={wizIdNumber}
                  onChangeText={(txt) => {
                    if (wizIdType === 'aadhaar') {
                      setWizIdNumber(txt.replace(/[^0-9]/g, ''));
                    } else if (wizIdType === 'pan') {
                      setWizIdNumber(txt.toUpperCase().replace(/[^A-Z0-9]/g, ''));
                    } else {
                      setWizIdNumber(txt.toUpperCase().replace(/[^A-Z0-9-]/g, ''));
                    }
                  }}
                  placeholder={
                    wizIdType === 'aadhaar'
                      ? 'Enter 12-digit Aadhaar number'
                      : wizIdType === 'pan'
                        ? 'Enter 10-character PAN (e.g. ABCDE1234F)'
                        : 'Enter document number'
                  }
                  placeholderTextColor={activeTheme.textSecondary}
                  keyboardType={wizIdType === 'aadhaar' ? 'number-pad' : 'default'}
                  autoCapitalize={wizIdType === 'aadhaar' ? 'none' : 'characters'}
                  autoCorrect={false}
                  maxLength={wizIdType === 'aadhaar' ? 12 : wizIdType === 'pan' ? 10 : 20}
                />

                {/* Front Photo */}
                <View style={{ marginBottom: 12, padding: 12, borderRadius: 12, backgroundColor: activeTheme.tableHeaderBg, borderWidth: 1, borderColor: activeTheme.cardBorder }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: activeTheme.textPrimary }}>Document Front Photo *</Text>
                    {wizFrontImageUri && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <MaterialCommunityIcons name="check-circle" size={14} color="#30D158" />
                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#30D158' }}>Ready</Text>
                      </View>
                    )}
                  </View>
                  {wizFrontImageUri ? (
                    <View>
                      <View style={{ width: '100%', aspectRatio: 1, borderRadius: 12, overflow: 'hidden', backgroundColor: theme === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.04)', borderWidth: 1, borderColor: activeTheme.cardBorder }}>
                        <Image source={{ uri: wizFrontImageUri }} style={{ width: '100%', height: '100%', resizeMode: 'cover' }} />
                      </View>
                      <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
                        <TouchableOpacity
                          style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, backgroundColor: 'rgba(0,229,255,0.15)' }}
                          onPress={() => handlePickWizardDocImage('front', 'camera')}
                        >
                          <Text style={{ fontSize: 11, fontWeight: '700', color: '#00E5FF' }}>Retake Camera</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, backgroundColor: 'rgba(5,194,121,0.15)' }}
                          onPress={() => handlePickWizardDocImage('front', 'gallery')}
                        >
                          <Text style={{ fontSize: 11, fontWeight: '700', color: '#05c279' }}>Change Gallery</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ) : (
                    <View style={{ flexDirection: 'row', gap: 10 }}>
                      <TouchableOpacity
                        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 11, borderRadius: 10, backgroundColor: 'rgba(0,229,255,0.12)', borderWidth: 1, borderColor: 'rgba(0,229,255,0.3)' }}
                        onPress={() => handlePickWizardDocImage('front', 'camera')}
                      >
                        <MaterialCommunityIcons name="camera" size={17} color="#00E5FF" />
                        <Text style={{ fontSize: 12, fontWeight: '700', color: '#00E5FF' }}>Take Photo</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 11, borderRadius: 10, backgroundColor: 'rgba(5,194,121,0.12)', borderWidth: 1, borderColor: 'rgba(5,194,121,0.3)' }}
                        onPress={() => handlePickWizardDocImage('front', 'gallery')}
                      >
                        <MaterialCommunityIcons name="image" size={17} color="#05c279" />
                        <Text style={{ fontSize: 12, fontWeight: '700', color: '#05c279' }}>Gallery</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>

                {/* Back Photo */}
                <View style={{ marginBottom: 8, padding: 12, borderRadius: 12, backgroundColor: activeTheme.tableHeaderBg, borderWidth: 1, borderColor: activeTheme.cardBorder }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: activeTheme.textPrimary }}>Document Back Photo (Optional)</Text>
                    {wizBackImageUri && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <MaterialCommunityIcons name="check-circle" size={14} color="#30D158" />
                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#30D158' }}>Ready</Text>
                      </View>
                    )}
                  </View>
                  {wizBackImageUri ? (
                    <View>
                      <View style={{ width: '100%', aspectRatio: 1, borderRadius: 12, overflow: 'hidden', backgroundColor: theme === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.04)', borderWidth: 1, borderColor: activeTheme.cardBorder }}>
                        <Image source={{ uri: wizBackImageUri }} style={{ width: '100%', height: '100%', resizeMode: 'cover' }} />
                      </View>
                      <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
                        <TouchableOpacity
                          style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, backgroundColor: 'rgba(0,229,255,0.15)' }}
                          onPress={() => handlePickWizardDocImage('back', 'camera')}
                        >
                          <Text style={{ fontSize: 11, fontWeight: '700', color: '#00E5FF' }}>Retake Camera</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, backgroundColor: 'rgba(5,194,121,0.15)' }}
                          onPress={() => handlePickWizardDocImage('back', 'gallery')}
                        >
                          <Text style={{ fontSize: 11, fontWeight: '700', color: '#05c279' }}>Change Gallery</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ) : (
                    <View style={{ flexDirection: 'row', gap: 10 }}>
                      <TouchableOpacity
                        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 11, borderRadius: 10, backgroundColor: 'rgba(0,229,255,0.12)', borderWidth: 1, borderColor: 'rgba(0,229,255,0.3)' }}
                        onPress={() => handlePickWizardDocImage('back', 'camera')}
                      >
                        <MaterialCommunityIcons name="camera" size={17} color="#00E5FF" />
                        <Text style={{ fontSize: 12, fontWeight: '700', color: '#00E5FF' }}>Take Photo</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 11, borderRadius: 10, backgroundColor: 'rgba(5,194,121,0.12)', borderWidth: 1, borderColor: 'rgba(5,194,121,0.3)' }}
                        onPress={() => handlePickWizardDocImage('back', 'gallery')}
                      >
                        <MaterialCommunityIcons name="image" size={17} color="#05c279" />
                        <Text style={{ fontSize: 12, fontWeight: '700', color: '#05c279' }}>Gallery</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              </View>
            )}

            {/* STEP 6: LIVE CAMERA SELFIE + FINAL REVIEW & 1-REQUEST SUBMIT */}
            {wizStep === 6 && (
              <View>
                <Text style={{ fontSize: 16, fontWeight: '800', color: activeTheme.textPrimary, marginBottom: 4 }}>
                  Step 6 of 6 · Live Selfie & Final Submit
                </Text>
                <Text style={{ fontSize: 12, color: activeTheme.textSecondary, marginBottom: 14 }}>
                  Capture your live front-camera selfie, review all 6 steps below, and submit everything in one server request.
                </Text>

                {/* Live Selfie Capture Box */}
                <View style={{ alignItems: 'center', padding: 14, borderRadius: 14, backgroundColor: activeTheme.tableHeaderBg, borderWidth: 1, borderColor: wizSelfieImageUri ? 'rgba(48,209,88,0.45)' : '#00E5FF', marginBottom: 14 }}>
                  {wizSelfieImageUri ? (
                    <>
                      <View style={{ width: 96, height: 96, borderRadius: 48, borderWidth: 3, borderColor: '#30D158', overflow: 'hidden', marginBottom: 8 }}>
                        <Image source={{ uri: wizSelfieImageUri }} style={{ width: '100%', height: '100%' }} />
                      </View>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: '#30D158', marginBottom: 8 }}>
                        Live Selfie Ready ✅
                      </Text>
                    </>
                  ) : (
                    <View style={{ alignItems: 'center', marginBottom: 10 }}>
                      <MaterialCommunityIcons name="face-recognition" size={38} color="#00E5FF" style={{ marginBottom: 6 }} />
                      <Text style={{ fontSize: 13, fontWeight: '700', color: activeTheme.textPrimary }}>Live Camera Selfie Required *</Text>
                      <Text style={{ fontSize: 11, color: activeTheme.textSecondary, textAlign: 'center', marginTop: 2 }}>
                        Front camera only. Gallery uploads are disabled for fraud prevention.
                      </Text>
                    </View>
                  )}
                  <TouchableOpacity
                    onPress={handleCaptureWizardSelfie}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                      paddingHorizontal: 16,
                      paddingVertical: 10,
                      borderRadius: 10,
                      backgroundColor: wizSelfieImageUri ? 'rgba(0,132,255,0.14)' : '#00E5FF',
                    }}
                  >
                    <MaterialCommunityIcons name="camera-front-variant" size={17} color={wizSelfieImageUri ? '#0084FF' : '#0B1220'} />
                    <Text style={{ fontSize: 13, fontWeight: '700', color: wizSelfieImageUri ? '#0084FF' : '#0B1220' }}>
                      {wizSelfieImageUri ? 'Retake Live Selfie' : 'Capture Live Selfie 📸'}
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Review Summary of Steps 1-4 */}
                <View style={{ padding: 12, borderRadius: 12, backgroundColor: activeTheme.tableHeaderBg, borderWidth: 1, borderColor: activeTheme.cardBorder, marginBottom: 10 }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: activeTheme.textPrimary, marginBottom: 8 }}>
                    Review Summary (Single Atomic Submit)
                  </Text>
                  {[
                    { stepNum: 1 as const, title: 'Personal Info', val: `${wizFullName}${wizGender ? ` · ${wizGender}` : ''}${wizDob ? ` · ${wizDob}` : ''}` },
                    { stepNum: 2 as const, title: 'Phone', val: wizPhone },
                    { stepNum: 3 as const, title: 'Email', val: wizEmail },
                    { stepNum: 4 as const, title: 'Address', val: `${wizAddress}${wizPincode ? ` (${wizPincode})` : ''}` },
                    { stepNum: 5 as const, title: 'ID Proof', val: `${idTypeLabelMap[wizIdType] || wizIdType} · ${wizIdNumber}` },
                  ].map((row) => (
                    <View
                      key={row.stepNum}
                      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: activeTheme.cardBorder }}
                    >
                      <View style={{ flex: 1, paddingRight: 10 }}>
                        <Text style={{ fontSize: 11, fontWeight: '700', color: activeTheme.textSecondary }}>{row.title}</Text>
                        <Text style={{ fontSize: 12, fontWeight: '600', color: activeTheme.textPrimary }} numberOfLines={1}>
                          {row.val}
                        </Text>
                      </View>
                      <TouchableOpacity onPress={() => setWizStep(row.stepNum)}>
                        <Text style={{ fontSize: 12, fontWeight: '700', color: '#0084FF' }}>Edit</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
                    <MaterialCommunityIcons name="cloud-upload-outline" size={15} color="#05c279" />
                    <Text style={{ fontSize: 11, fontWeight: '600', color: '#05c279', flex: 1 }}>
                      All 6 steps upload & save to the database in ONE server request.
                    </Text>
                  </View>
                </View>
              </View>
            )}

            {/* Wizard Navigation Footer */}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              {wizStep > 1 && (
                <TouchableOpacity
                  onPress={() => setWizStep((prev) => (prev > 1 ? ((prev - 1) as 1 | 2 | 3 | 4 | 5 | 6) : 1))}
                  disabled={isSubmittingFullVerification}
                  style={{
                    flex: 1,
                    paddingVertical: 13,
                    borderRadius: 12,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: activeTheme.tableHeaderBg,
                    borderWidth: 1,
                    borderColor: activeTheme.cardBorder,
                  }}
                >
                  <Text style={{ fontSize: 14, fontWeight: '700', color: activeTheme.textPrimary }}>← Back</Text>
                </TouchableOpacity>
              )}

              {wizStep < 6 ? (
                <TouchableOpacity
                  onPress={handleWizardNext}
                  style={{
                    flex: 2,
                    paddingVertical: 13,
                    borderRadius: 12,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: '#0084FF',
                  }}
                >
                  <Text style={{ fontSize: 14, fontWeight: '700', color: '#FFFFFF' }}>Next Step →</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  onPress={handleSubmitFullVerification}
                  disabled={isSubmittingFullVerification}
                  style={{
                    flex: 2,
                    paddingVertical: 13,
                    borderRadius: 12,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: '#05c279',
                  }}
                >
                  {isSubmittingFullVerification ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={{ fontSize: 14, fontWeight: '800', color: '#FFFFFF' }}>Submit All for Verification ✅</Text>
                  )}
                </TouchableOpacity>
              )}
            </View>

            {wizForceEdit && (
              <TouchableOpacity
                onPress={() => setWizForceEdit(false)}
                style={{ alignItems: 'center', paddingTop: 12 }}
              >
                <Text style={{ fontSize: 12, fontWeight: '600', color: activeTheme.textSecondary }}>Cancel Edit</Text>
              </TouchableOpacity>
            )}
          </GlassCard>
        )}
      </View>
    );
  };

  // ─── Render Provider Benefits (Shown on Index/Home when Logged Out) ────────
  const renderProviderBenefits = () => {
    const savedLat = profileData?.latitude ? parseFloat(profileData.latitude) : undefined;
    const savedLng = profileData?.longitude ? parseFloat(profileData.longitude) : undefined;

    const steps = [
      { num: '1', title: 'Sign In via OTP', desc: 'Instant 1-minute email verification, no passwords to remember.' },
      { num: '2', title: 'Complete 4 Pillars', desc: 'Link your phone, verify address, and upload official ID proof.' },
      { num: '3', title: 'Start Earning', desc: 'Go live, accept vehicle detailing jobs, and receive instant payouts.' },
    ];

    return (
      <View style={styles.benefitsContainer}>
        {/* Greeting, Live Digital Clock & Local Weather Hero Card */}
        <GreetingWeatherCard
          theme={theme}
          latitude={liveGpsCoords?.latitude ?? savedLat}
          longitude={liveGpsCoords?.longitude ?? savedLng}
          addressHint={formAddress || profileData?.location_address}
          refreshTrigger={weatherRefreshNonce}
        />

        {/* Hero Featured Promo & Advertisement Carousel (Same Design & Colors as Login Carousel) */}
        <PromoBannerCarousel
          theme={theme}
          onActionPress={(action) => {
            if (action === 'boost') {
              setLiveToast({
                id: Date.now(),
                title: '🚀 Profile Boost #1',
                message: 'Sign in to boost your profile and rank #1 for local vehicle detailing leads.',
                type: 'info',
              });
            } else if (action === 'wallet') {
              setLiveToast({
                id: Date.now(),
                title: '👑 0% Platform Fee',
                message: 'Sign in to unlock zero platform fee and keep 100% of your earnings.',
                type: 'info',
              });
            } else if (action === 'share') {
              setLiveToast({
                id: Date.now(),
                title: '🎁 Exclusive Partner Deals',
                message: 'Sign in to claim toolkit discounts, spare part offers, and priority partner perks.',
                type: 'info',
              });
            } else {
              setLiveToast({
                id: Date.now(),
                title: '🔐 Partner Sign In Required',
                message: 'Sign in or join as a service partner to access this offer.',
                type: 'info',
              });
            }
            setAuthModalVisible(true);
          }}
        />

        {/* Benefits Section Header */}
        <View style={styles.benefitsSectionHeader}>
          <Text style={[styles.benefitsSectionTitle, { color: activeTheme.textPrimary }]}>
            Why Partner with ServEasy?
          </Text>
          <Text style={[styles.benefitsSectionSub, { color: activeTheme.textSecondary }]}>
            Everything you need to scale your vehicle care services seamlessly
          </Text>
        </View>

        {/* Why Partner with ServEasy Answers in Same Style Carousel */}
        <WhyPartnerCarousel
          theme={theme}
          onActionPress={(item) => {
            setLiveToast({
              id: Date.now(),
              title: item.title,
              message: `Sign in to access ${item.title.toLowerCase()} and boost your vehicle care business.`,
              type: 'info',
            });
            setAuthModalVisible(true);
          }}
        />

        {/* 3 Step "How it works" */}
        <GlassCard
          theme={theme}
          intensity={activeTheme.glassIntensity}
          style={[styles.stepsCard, { borderColor: activeTheme.cardBorder }]}
        >
          <Text style={[styles.stepsTitle, { color: activeTheme.textPrimary }]}>How to Get Started</Text>
          <View style={styles.stepsRow}>
            {steps.map((s, idx) => (
              <View key={idx} style={styles.stepItem}>
                <View style={styles.stepNumberBadge}>
                  <Text style={styles.stepNumberText}>{s.num}</Text>
                </View>
                <Text style={[styles.stepItemTitle, { color: activeTheme.textPrimary }]}>{s.title}</Text>
                <Text style={[styles.stepItemDesc, { color: activeTheme.textSecondary }]}>{s.desc}</Text>
              </View>
            ))}
          </View>
        </GlassCard>

        {/* Bottom CTA Card */}
        <GlassCard
          theme={theme}
          intensity={30}
          style={[
            styles.bottomCtaCard,
            {
              borderColor: '#0084FF',
              backgroundColor: theme === 'dark' ? 'rgba(0, 132, 255, 0.08)' : 'rgba(0, 132, 255, 0.06)',
            },
          ]}
        >
          <Text style={[styles.bottomCtaTitle, { color: activeTheme.textPrimary }]}>
            Ready to accept bookings today?
          </Text>
          <Text style={[styles.bottomCtaSubtitle, { color: activeTheme.textSecondary }]}>
            Sign in with your email to unlock your live dispatch dashboard.
          </Text>
          <TouchableOpacity
            onPress={() => setAuthModalVisible(true)}
            style={[styles.bottomCtaBtn, { backgroundColor: '#0084FF' }]}
          >
            <MaterialCommunityIcons name="login" size={18} color="#FFFFFF" />
            <Text style={styles.bottomCtaBtnText}>Sign In Now</Text>
          </TouchableOpacity>
        </GlassCard>

        {/* Proud Made In India Footer */}
        <ProudMadeInIndiaFooter theme={theme} />
      </View>
    );
  };

  // ─── Render Locked State (For Services, Bookings, Account when Logged Out) ──
  const renderLockedState = (tabTitle: string, tabDesc: string) => {
    return (
      <View style={styles.lockedContainer}>
        <GlassCard
          theme={theme}
          intensity={activeTheme.glassIntensity}
          style={[
            styles.lockedCard,
            {
              borderColor: activeTheme.cardBorder,
              backgroundColor: theme === 'dark' ? 'rgba(255, 255, 255, 0.03)' : 'rgba(255, 255, 255, 0.7)',
            },
          ]}
        >
          <View style={[styles.lockedIconCircle, { backgroundColor: 'rgba(0, 132, 255, 0.12)' }]}>
            <MaterialCommunityIcons name="lock-outline" size={40} color="#0084FF" />
          </View>
          <Text style={[styles.lockedTitle, { color: activeTheme.textPrimary }]}>
            {tabTitle} is Locked
          </Text>
          <Text style={[styles.lockedSubtitle, { color: activeTheme.textSecondary }]}>
            {tabDesc}
          </Text>

          <TouchableOpacity
            onPress={() => setAuthModalVisible(true)}
            style={[styles.lockedSignInBtn, { backgroundColor: '#0084FF' }]}
          >
            <MaterialCommunityIcons name="login" size={18} color="#FFFFFF" />
            <Text style={styles.lockedSignInBtnText}>Sign In as Service Provider</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setActiveSection('dashboard')}
            style={styles.lockedBackBtn}
          >
            <Text style={[styles.lockedBackBtnText, { color: activeTheme.iconColor }]}>
              ← View Partner Overview
            </Text>
          </TouchableOpacity>
        </GlassCard>
      </View>
    );
  };

  return (
    <KeyboardView style={styles.appContainer}>
        {/* Fullscreen Gradient Background */}
        <LinearGradient colors={activeTheme.gradientColors} style={StyleSheet.absoluteFill} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} />

        {/* Ambient Glass Blur Circles */}
        <View style={styles.ambientCirclesContainer}>
          <LinearGradient colors={activeTheme.circleGradient1} style={[styles.ambientCircle, styles.circleLeft]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} />
          <LinearGradient colors={activeTheme.circleGradient2} style={[styles.ambientCircle, styles.circleRight]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} />
        </View>

        <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
          <StatusBar barStyle={theme === 'dark' ? 'light-content' : 'dark-content'} {...({ translucent: true } as any)} backgroundColor="transparent" />

          {/* FLOATING REAL-TIME TOAST NOTIFICATION */}
          {liveToast && (
            <TouchableOpacity
              activeOpacity={0.9}
              onPress={() => {
                stopIncomingBookingAlert({ muteBookingId: liveToast.bookingId });
                if (liveToast.isLiveBooking) {
                  setBookingFilter('pending');
                  setActiveSection('bookings');
                } else if (liveToast.actionTab) {
                  setActiveSection(liveToast.actionTab);
                } else {
                  setActiveSection('bookings');
                }
                setLiveToast(null);
              }}
              style={styles.floatingToastWrap}
            >
              <GlassWrapper
                intensity={35}
                tint={theme === 'dark' ? 'dark' : 'light'}
                style={[
                  styles.floatingToastCard,
                  {
                    borderColor:
                      liveToast.isLiveBooking
                        ? '#30D158'
                        : liveToast.type === 'success'
                        ? '#30D158'
                        : liveToast.type === 'warning'
                        ? '#FF453A'
                        : '#0084FF',
                  },
                ]}
              >
                <View
                  style={[
                    styles.toastIconBox,
                    {
                      backgroundColor:
                        liveToast.isLiveBooking || liveToast.type === 'success'
                          ? 'rgba(48,209,88,0.2)'
                          : liveToast.type === 'warning'
                          ? 'rgba(255,69,58,0.2)'
                          : 'rgba(0,132,255,0.2)',
                    },
                  ]}
                >
                  <MaterialCommunityIcons
                    name={
                      liveToast.isLiveBooking || liveToast.type === 'success'
                        ? 'bell-ring'
                        : liveToast.type === 'warning'
                        ? 'alert-circle'
                        : 'information'
                    }
                    size={20}
                    color={
                      liveToast.isLiveBooking || liveToast.type === 'success'
                        ? '#30D158'
                        : liveToast.type === 'warning'
                        ? '#FF453A'
                        : '#0084FF'
                    }
                  />
                </View>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={[styles.toastTitle, { color: activeTheme.textPrimary }]}>
                    {liveToast.title}
                  </Text>
                  <Text style={[styles.toastMessage, { color: activeTheme.textSecondary }]} numberOfLines={2}>
                    {liveToast.message}
                  </Text>
                  {liveToast.isLiveBooking && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8, gap: 8 }}>
                      <TouchableOpacity
                        onPress={() => {
                          stopIncomingBookingAlert({ muteBookingId: liveToast.bookingId });
                          setBookingFilter('pending');
                          setActiveSection('bookings');
                          setLiveToast(null);
                        }}
                        style={{
                          backgroundColor: '#30D158',
                          paddingHorizontal: 12,
                          paddingVertical: 6,
                          borderRadius: 8,
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <MaterialCommunityIcons name="arrow-right-circle" size={14} color="#FFFFFF" />
                        <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '700' }}>View & Accept</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => {
                          stopIncomingBookingAlert({ muteBookingId: liveToast.bookingId });
                          setLiveToast(null);
                        }}
                        style={{
                          backgroundColor: theme === 'dark' ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.06)',
                          paddingHorizontal: 10,
                          paddingVertical: 6,
                          borderRadius: 8,
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <MaterialCommunityIcons name="volume-off" size={14} color={activeTheme.textSecondary} />
                        <Text style={{ color: activeTheme.textSecondary, fontSize: 11, fontWeight: '600' }}>Mute</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
                <TouchableOpacity
                  onPress={() => {
                    stopIncomingBookingAlert({ muteBookingId: liveToast.bookingId });
                    setLiveToast(null);
                  }}
                  style={styles.toastCloseBtn}
                >
                  <MaterialCommunityIcons name="close" size={16} color={activeTheme.textSecondary} />
                </TouchableOpacity>
              </GlassWrapper>
            </TouchableOpacity>
          )}

          {/* TOP BAR / HEADER */}
          <View style={[styles.headerContainer, { borderBottomWidth: 0, backgroundColor: 'transparent' }]}>
            <View style={[styles.headerLeft, { marginLeft: isMobile ? 0 : (sidebarExpanded ? 180 : 64) }]}>
              <TouchableOpacity
                onPress={() => setActiveSection('dashboard')}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel="Go to Overview"
              >
                <Image source={require('./assets/logo.png')} style={styles.headerLogoImage} />
              </TouchableOpacity>
            </View>

            <View style={styles.headerRight}>
              {/* Theme Toggle Button */}
              <TouchableOpacity
                onPress={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                style={[
                  styles.themeToggleButton,
                  isMobile && styles.themeToggleButtonMobile,
                  {
                    backgroundColor: activeTheme.activeNavBg,
                    borderColor: activeTheme.cardBorder,
                  },
                ]}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel={theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
              >
                <MaterialCommunityIcons
                  name={theme === 'dark' ? 'weather-sunny' : 'weather-night'}
                  size={isMobile ? 19 : 16}
                  color={activeTheme.iconColor}
                />
                {!isMobile && (
                  <Text style={[styles.themeToggleText, { color: activeTheme.activeNavText }]}>
                    {theme === 'dark' ? 'Light' : 'Dark'}
                  </Text>
                )}
              </TouchableOpacity>

              {/* Global Profile Button: Always links to My Account */}
              <TouchableOpacity
                onPress={() => setActiveSection('profile')}
                style={styles.profileBadge}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel="My Account"
              >
                {!isMobile && (
                  <View style={styles.profileBadgeTextContainer}>
                    <Text style={[styles.profileBadgeLabel, { color: activeTheme.textSecondary }]}>
                      {providerUser ? 'Service Provider' : 'My Account'}
                    </Text>
                    <Text style={[styles.profileBadgeName, { color: activeTheme.textPrimary }]}>
                      {profileData?.company_name || profileData?.full_name || providerUser?.first_name || 'My Account'}
                    </Text>
                  </View>
                )}
                {providerUser ? (
                  <Image
                    key={profileData?.avatar_url || providerUser?.avatar_url || localAvatarUrl || 'header-avatar-img'}
                    source={{
                      uri:
                        profileData?.avatar_url ||
                        providerUser?.avatar_url ||
                        localAvatarUrl ||
                        `https://ui-avatars.com/api/?name=${encodeURIComponent(
                          profileData?.company_name || profileData?.full_name || providerUser?.first_name || 'SP'
                        )}&background=0084FF&color=fff&size=100&bold=true`,
                    }}
                    style={styles.headerAvatar}
                  />
                ) : (
                  <View
                    style={[
                      styles.headerAvatar,
                      {
                        backgroundColor: activeTheme.activeNavBg,
                        borderColor: activeTheme.cardBorder,
                        justifyContent: 'center',
                        alignItems: 'center',
                      },
                    ]}
                  >
                    <MaterialCommunityIcons name="account" size={20} color={activeTheme.activeNavText} />
                  </View>
                )}
              </TouchableOpacity>

              {/* Hamburger Menu Button (AFTER User Icon on Mobile Header) */}
              <TouchableOpacity
                onPress={() => setRightSidebarVisible(true)}
                style={[
                  styles.headerHamburgerBtn,
                  {
                    backgroundColor: activeTheme.activeNavBg,
                    borderColor: activeTheme.cardBorder,
                  },
                ]}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel="Open Provider Navigation Menu"
              >
                <MaterialCommunityIcons name="menu" size={22} color={activeTheme.activeNavText} />
                {pendingCount > 0 && <View style={styles.hamburgerAlertDot} />}
              </TouchableOpacity>
            </View>
          </View>

          {/* MAIN CONTAINER */}
          <View style={[styles.mainLayout, isMobile && styles.mainLayoutMobile]}>
            {/* SIDEBAR NAVIGATION (Tablet / Desktop) */}
            {!isMobile && (
              <GlassWrapper
                intensity={activeTheme.glassIntensity}
                tint={theme === 'dark' ? 'dark' : 'light'}
                style={[
                  styles.sidebar,
                  { width: sidebarExpanded ? 180 : 64, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.navBg },
                ]}
              >
                <ScrollView contentContainerStyle={styles.sidebarContent}>
                  <TouchableOpacity
                    onPress={() => setActiveSection('dashboard')}
                    style={[styles.navItem, activeSection === 'dashboard' && { backgroundColor: activeTheme.activeNavBg }]}
                  >
                    <MaterialCommunityIcons
                      name="view-dashboard-outline"
                      size={22}
                      color={activeSection === 'dashboard' ? activeTheme.activeNavText : activeTheme.textSecondary}
                    />
                    {sidebarExpanded && (
                      <Text style={[styles.navText, { color: activeSection === 'dashboard' ? activeTheme.activeNavText : activeTheme.textSecondary }]}>
                        Overview
                      </Text>
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => setActiveSection('services')}
                    style={[styles.navItem, activeSection === 'services' && { backgroundColor: activeTheme.activeNavBg }]}
                  >
                    <MaterialCommunityIcons
                      name="briefcase-outline"
                      size={22}
                      color={activeSection === 'services' ? activeTheme.activeNavText : activeTheme.textSecondary}
                    />
                    {sidebarExpanded && (
                      <Text style={[styles.navText, { color: activeSection === 'services' ? activeTheme.activeNavText : activeTheme.textSecondary }]}>
                        Services
                      </Text>
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => setActiveSection('bookings')}
                    style={[styles.navItem, activeSection === 'bookings' && { backgroundColor: activeTheme.activeNavBg }]}
                  >
                    <MaterialCommunityIcons
                      name="calendar-check-outline"
                      size={22}
                      color={activeSection === 'bookings' ? activeTheme.activeNavText : activeTheme.textSecondary}
                    />
                    {sidebarExpanded && (
                      <Text style={[styles.navText, { color: activeSection === 'bookings' ? activeTheme.activeNavText : activeTheme.textSecondary }]}>
                        Bookings ({bookings.length})
                      </Text>
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => setActiveSection('wallet')}
                    style={[styles.navItem, activeSection === 'wallet' && { backgroundColor: activeTheme.activeNavBg }]}
                  >
                    <MaterialCommunityIcons
                      name="wallet-outline"
                      size={22}
                      color={activeSection === 'wallet' ? activeTheme.activeNavText : activeTheme.textSecondary}
                    />
                    {sidebarExpanded && (
                      <Text style={[styles.navText, { color: activeSection === 'wallet' ? activeTheme.activeNavText : activeTheme.textSecondary }]}>
                        Wallet
                      </Text>
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => setActiveSection('earnings')}
                    style={[styles.navItem, activeSection === 'earnings' && { backgroundColor: activeTheme.activeNavBg }]}
                  >
                    <MaterialCommunityIcons
                      name="chart-timeline-variant"
                      size={22}
                      color={activeSection === 'earnings' ? activeTheme.activeNavText : activeTheme.textSecondary}
                    />
                    {sidebarExpanded && (
                      <Text style={[styles.navText, { color: activeSection === 'earnings' ? activeTheme.activeNavText : activeTheme.textSecondary }]}>
                        Earnings
                      </Text>
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => setActiveSection('profile')}
                    style={[styles.navItem, activeSection === 'profile' && { backgroundColor: activeTheme.activeNavBg }]}
                  >
                    <MaterialCommunityIcons
                      name="account-outline"
                      size={22}
                      color={activeSection === 'profile' ? activeTheme.activeNavText : activeTheme.textSecondary}
                    />
                    {sidebarExpanded && (
                      <Text style={[styles.navText, { color: activeSection === 'profile' ? activeTheme.activeNavText : activeTheme.textSecondary }]}>
                        My Account
                      </Text>
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => setActiveSection('verification')}
                    style={[styles.navItem, activeSection === 'verification' && { backgroundColor: activeTheme.activeNavBg }]}
                  >
                    <MaterialCommunityIcons
                      name="shield-check-outline"
                      size={22}
                      color={activeSection === 'verification' ? activeTheme.activeNavText : activeTheme.textSecondary}
                    />
                    {sidebarExpanded && (
                      <Text style={[styles.navText, { color: activeSection === 'verification' ? activeTheme.activeNavText : activeTheme.textSecondary }]}>
                        Verification
                      </Text>
                    )}
                  </TouchableOpacity>
                </ScrollView>

                {/* Sidebar Collapse Toggle Button */}
                <TouchableOpacity
                  onPress={() => setSidebarExpanded(!sidebarExpanded)}
                  style={[styles.sidebarToggleBtn, { backgroundColor: activeTheme.activeNavBg }]}
                >
                  <MaterialCommunityIcons
                    name={sidebarExpanded ? 'chevron-left' : 'chevron-right'}
                    size={18}
                    color={activeTheme.iconColor}
                  />
                </TouchableOpacity>
              </GlassWrapper>
            )}

            {/* SCREEN VIEW SECTION */}
            <ScrollView
              style={styles.scrollContent}
              contentContainerStyle={styles.scrollContentContainer}
              keyboardShouldPersistTaps="handled"
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={() => loadLiveData(true)}
                  tintColor="#0084FF"
                  colors={['#0084FF']}
                />
              }
            >
              {activeSection === 'dashboard' && providerUser ? (
                <View style={styles.sectionHeaderRow}>
                  {/* Provider Online / Offline Toggle Button */}
                  <TouchableOpacity
                    onPress={handleDutyTogglePress}
                    activeOpacity={0.8}
                    accessibilityRole="switch"
                    accessibilityState={{ checked: isOnDuty }}
                    accessibilityLabel={isOnDuty ? 'Online, tap to go Offline' : 'Offline, tap to go Online'}
                    style={[
                      styles.dutyTogglePill,
                      {
                        backgroundColor: isOnDuty
                          ? 'rgba(48, 209, 88, 0.14)'
                          : (theme === 'dark' ? 'rgba(255, 69, 58, 0.12)' : 'rgba(239, 68, 68, 0.10)'),
                        borderColor: isOnDuty
                          ? 'rgba(48, 209, 88, 0.48)'
                          : (theme === 'dark' ? 'rgba(255, 69, 58, 0.38)' : 'rgba(239, 68, 68, 0.35)'),
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.dutyStatusDot,
                        { backgroundColor: isOnDuty ? '#30D158' : '#FF453A' },
                      ]}
                    />
                    <Text
                      style={[
                        styles.dutyToggleLabel,
                        { color: isOnDuty ? '#30D158' : '#FF453A' },
                      ]}
                    >
                      {isOnDuty ? 'Online' : 'Offline'}
                    </Text>
                    <View
                      style={[
                        styles.dutySwitchTrack,
                        {
                          backgroundColor: isOnDuty
                            ? '#30D158'
                            : (theme === 'dark' ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.16)'),
                          justifyContent: isOnDuty ? 'flex-end' : 'flex-start',
                        },
                      ]}
                    >
                      <View style={styles.dutySwitchThumb} />
                    </View>
                  </TouchableOpacity>

                  {/* Fast Sync Button */}
                  <TouchableOpacity
                    onPress={() => loadLiveData(true)}
                    style={[styles.syncButtonTop, { backgroundColor: activeTheme.tableHeaderBg, borderColor: activeTheme.cardBorder }]}
                    accessibilityRole="button"
                    accessibilityLabel="Sync Live Data"
                  >
                    <MaterialCommunityIcons name="sync" size={16} color={activeTheme.iconColor} />
                  </TouchableOpacity>
                </View>
              ) : !providerUser ? (
                <View style={styles.sectionHeaderRow}>
                  <View>
                    <Text style={[styles.sectionTitle, { color: activeTheme.textPrimary }]}>
                      {activeSection === 'dashboard' && 'Partner Overview'}
                      {activeSection === 'services' && 'My Services'}
                      {activeSection === 'bookings' && 'Live Bookings Manager'}
                      {activeSection === 'wallet' && 'My Wallet & Payouts'}
                      {activeSection === 'earnings' && 'Earnings Overview'}
                      {activeSection === 'alerts' && 'Alerts & Notifications'}
                      {activeSection === 'profile' && 'My Account & Profile'}
                      {activeSection === 'verification' && 'ID Verification'}
                    </Text>
                    <Text style={[styles.providerSubHeader, { color: activeTheme.textSecondary }]}>
                      Join the ServEasy Service Provider Network
                    </Text>
                  </View>

                  <TouchableOpacity
                    onPress={() => setAuthModalVisible(true)}
                    style={[styles.topHeaderSignInBtn, { backgroundColor: '#0084FF' }]}
                  >
                    <MaterialCommunityIcons name="login" size={14} color="#FFFFFF" />
                    <Text style={styles.topHeaderSignInBtnText}>Sign In</Text>
                  </TouchableOpacity>
                </View>
              ) : null}

              {/* SECTION: DASHBOARD */}
              {activeSection === 'dashboard' && (
                providerUser ? renderDashboardOverview() : renderProviderBenefits()
              )}

              {/* SECTION: SERVICES MANAGER */}
              {activeSection === 'services' && (
                providerUser ? (
                  <View style={styles.fullWidthSection}>
                    <View style={[styles.sectionHeaderRow, isMobile && styles.sectionHeaderRowMobile]}>
                      <Text style={[styles.sectionSubtitle, isMobile && styles.sectionSubtitleMobile, { color: activeTheme.textSecondary }]}>
                        {providerRole === 'staff'
                          ? 'Services assigned to you by your Company/Shop Owner.'
                          : 'Add, update and configure your offered services.'}
                      </Text>
                      {providerRole !== 'staff' && (
                        <TouchableOpacity
                          onPress={openAddServiceModal}
                          style={[
                            styles.sectionAddBtn,
                            {
                              backgroundColor: isProviderIdVerified
                                ? activeTheme.accentBtnBg
                                : theme === 'dark'
                                  ? 'rgba(255, 149, 0, 0.16)'
                                  : 'rgba(255, 149, 0, 0.14)',
                              borderWidth: isProviderIdVerified ? 0 : 1,
                              borderColor: isProviderIdVerified ? 'transparent' : 'rgba(255, 149, 0, 0.4)',
                            },
                          ]}
                        >
                          <MaterialCommunityIcons
                            name={isProviderIdVerified ? 'plus' : 'lock-outline'}
                            size={18}
                            color={isProviderIdVerified ? activeTheme.accentBtnText : '#FF9500'}
                          />
                          <Text
                            style={[
                              styles.sectionAddBtnText,
                              { color: isProviderIdVerified ? activeTheme.accentBtnText : '#FF9500' },
                            ]}
                          >
                            {isProviderIdVerified ? 'Add Service' : 'Verify ID to Add'}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>

                    {renderIdVerificationRequiredBanner({ marginTop: 12, marginBottom: 4 })}

                    {services.length === 0 ? (
                      <GlassCard
                        theme={theme}
                        style={[styles.emptyCard, { borderColor: activeTheme.cardBorder, marginTop: 16 }]}
                        intensity={activeTheme.glassIntensity}
                      >
                        <MaterialCommunityIcons
                          name={providerRole !== 'staff' && !isProviderIdVerified ? 'shield-alert-outline' : 'layers-outline'}
                          size={42}
                          color={providerRole !== 'staff' && !isProviderIdVerified ? '#FF9500' : activeTheme.textSecondary}
                        />
                        <Text style={[styles.emptyTableTitle, { color: activeTheme.textPrimary }]}>
                          {providerRole !== 'staff' && !isProviderIdVerified ? 'ID Verification Required' : 'No Services Registered'}
                        </Text>
                        <Text style={[styles.emptyTableSub, { color: activeTheme.textSecondary, textAlign: 'center' }]}>
                          {providerRole !== 'staff' && !isProviderIdVerified
                            ? 'Complete and verify your Provider ID in ID Verification before adding services.'
                            : 'You have not added any services to your profile yet.\nTap "+ Add Service" above to register your service offerings.'}
                        </Text>
                      </GlassCard>
                    ) : (
                      <View style={styles.servicesGrid}>
                        {services.map((item) => {
                          const appMeta = getServiceApprovalMeta(item.approvalStatus);
                          return (
                            <GlassCard
                              key={item.id}
                              theme={theme}
                              style={[styles.serviceDetailCard, isMobile && styles.serviceDetailCardMobile]}
                              intensity={activeTheme.glassIntensity}
                            >
                              <TouchableOpacity
                                activeOpacity={0.85}
                                onPress={() => setQuickViewService(item)}
                                style={{ flex: 1 }}
                              >
                                <View style={styles.serviceDetailHeader}>
                                  <View style={styles.serviceDetailIconContainer}>
                                    <MaterialCommunityIcons
                                      name={getServiceIcon(item.name, item.subcategory)}
                                      size={22}
                                      color={activeTheme.iconColor}
                                    />
                                  </View>
                                  <View style={[styles.serviceIdPill, { backgroundColor: activeTheme.tableHeaderBg }]}>
                                    <Text style={[styles.serviceDetailId, { color: activeTheme.textSecondary }]} numberOfLines={1}>
                                      {item.id}
                                    </Text>
                                  </View>
                                </View>

                                {/* Approval Status Badge */}
                                <View
                                  style={{
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    alignSelf: 'flex-start',
                                    backgroundColor: appMeta.bg,
                                    borderColor: appMeta.border,
                                    borderWidth: 1,
                                    borderRadius: 6,
                                    paddingHorizontal: 6,
                                    paddingVertical: 2,
                                    marginBottom: 6,
                                    gap: 4,
                                  }}
                                >
                                  <MaterialCommunityIcons name={appMeta.icon} size={11} color={appMeta.color} />
                                  <Text style={{ fontSize: 10, fontWeight: '800', color: appMeta.color }} numberOfLines={1}>
                                    {appMeta.label}
                                  </Text>
                                </View>

                                <Text style={[styles.serviceDetailName, { color: activeTheme.textPrimary }]} numberOfLines={1}>
                                  {item.name}
                                </Text>
                                <Text style={[styles.serviceDetailSub, { color: activeTheme.textSecondary }]} numberOfLines={1}>
                                  {item.subcategory}
                                </Text>

                                <View style={[styles.serviceDetailMetaRow, { borderTopColor: activeTheme.cardBorder }]}>
                                  <View style={{ flex: 1 }}>
                                    <Text style={styles.metaLabel}>RATE</Text>
                                    <Text style={[styles.metaValue, { color: '#30D158' }]} numberOfLines={1}>
                                      {item.rate}
                                    </Text>
                                  </View>
                                  <View style={{ alignItems: 'flex-end' }}>
                                    <Text style={styles.metaLabel}>DURATION</Text>
                                    <Text style={[styles.metaValue, { color: activeTheme.textPrimary }]} numberOfLines={1}>
                                      {item.duration}
                                    </Text>
                                  </View>
                                </View>
                              </TouchableOpacity>

                              {/* Quick View, Edit, and Delete Action Buttons */}
                              <View style={styles.serviceCardActionRow}>
                                <TouchableOpacity
                                  onPress={() => setQuickViewService(item)}
                                  style={[
                                    styles.serviceQuickViewBtn,
                                    { backgroundColor: activeTheme.activeNavBg, borderColor: activeTheme.cardBorder },
                                  ]}
                                >
                                  <MaterialCommunityIcons name="eye-outline" size={13} color={activeTheme.activeNavText} />
                                  <Text style={[styles.serviceQuickViewBtnText, { color: activeTheme.activeNavText }]}>
                                    View
                                  </Text>
                                </TouchableOpacity>

                                {providerRole !== 'staff' && (
                                  <>
                                    <TouchableOpacity
                                      onPress={() => handleOpenEditService(item)}
                                      style={styles.serviceCardEditBtnCompact}
                                    >
                                      <MaterialCommunityIcons name="pencil-outline" size={14} color="#0084FF" />
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                      onPress={() => handleDeleteService(item)}
                                      style={[
                                        styles.serviceCardEditBtnCompact,
                                        { backgroundColor: 'rgba(255, 69, 58, 0.12)', borderColor: 'rgba(255, 69, 58, 0.35)' },
                                      ]}
                                    >
                                      <MaterialCommunityIcons name="trash-can-outline" size={14} color="#FF453A" />
                                    </TouchableOpacity>
                                  </>
                                )}
                              </View>
                            </GlassCard>
                          );
                        })}
                      </View>
                    )}
                  </View>
                ) : (
                  renderLockedState('My Services', 'Sign in to configure your offered services, pricing, and availability.')
                )
              )}

              {/* SECTION: BOOKINGS MANAGER */}
              {activeSection === 'bookings' && (
                providerUser ? renderBookingsManager() : renderLockedState('Live Bookings Manager', 'Sign in to view, accept, and manage real-time customer bookings.')
              )}

              {/* SECTION: MY WALLET & PAYOUTS */}
              {activeSection === 'wallet' && (
                providerUser ? renderWalletPayoutsSection() : renderLockedState('My Wallet & Payouts', 'Sign in to access your earnings, wallet balance, and payout bank account.')
              )}

              {/* SECTION: EARNINGS ANALYTICS & OVERVIEW */}
              {activeSection === 'earnings' && (
                providerUser ? (
                  <EarningsAnalyseSection
                    theme={theme}
                    bookings={bookings}
                    walletBalance={walletBalance}
                    totalRevenue={totalRevenue}
                    onNavigateBack={() => setActiveSection('dashboard')}
                    onOpenWallet={() => setActiveSection('wallet')}
                  />
                ) : (
                  renderLockedState('Earnings Overview', 'Sign in to view your complete day, week, month, and annual earnings analytics.')
                )
              )}

              {/* SECTION: ALERTS & STORED NOTIFICATIONS */}
              {activeSection === 'alerts' && (
                providerUser ? (
                  <ProviderNotificationsSection
                    theme={theme}
                    providerId={activeProviderId}
                    bookings={bookings}
                    onNavigateToBooking={(bNum) => {
                      setBookingFilter('all');
                      setActiveSection('bookings');
                    }}
                    onNavigateToProfile={navigateToProfileSection}
                    onOpenRingtoneSettings={() => setRingtoneSettingsModalVisible(true)}
                    onNavigateBack={() => setActiveSection('dashboard')}
                  />
                ) : (
                  renderLockedState('Alerts & Notifications', 'Sign in to access your stored booking rings and dispatch notices.')
                )
              )}

              {/* SECTION: MY ACCOUNT & PROFILE */}
              {activeSection === 'profile' && (
                providerUser ? renderProviderAccountProfile() : renderLockedState('My Account & Profile', 'Sign in to access your 4-pillar verification, profile settings, and linked bank account.')
              )}

              {/* SECTION: ID VERIFICATION */}
              {activeSection === 'verification' && (
                providerUser ? renderVerificationSection() : renderLockedState('ID Verification', 'Sign in to check your 4-pillar verification progress.')
              )}
            </ScrollView>
          </View>

          {/* FLOATING BOTTOM NAVIGATION TAB BAR (Only shown on mobile phones when keyboard is hidden) */}
          {isMobile && !isKeyboardVisible && (
            <GlassWrapper
              intensity={activeTheme.glassIntensity}
              tint={theme === 'dark' ? 'dark' : 'light'}
              style={[styles.bottomNav, { borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.navBg }]}
            >
              <TouchableOpacity onPress={() => setActiveSection('dashboard')} style={styles.bottomNavItem}>
                <MaterialCommunityIcons
                  name="view-dashboard-outline"
                  size={20}
                  color={activeSection === 'dashboard' ? activeTheme.activeNavText : activeTheme.textSecondary}
                />
                <Text style={[styles.bottomNavText, { color: activeSection === 'dashboard' ? activeTheme.activeNavText : activeTheme.textSecondary }]}>
                  Overview
                </Text>
              </TouchableOpacity>

              <TouchableOpacity onPress={() => setActiveSection('services')} style={styles.bottomNavItem}>
                <MaterialCommunityIcons
                  name="briefcase-outline"
                  size={20}
                  color={activeSection === 'services' ? activeTheme.activeNavText : activeTheme.textSecondary}
                />
                <Text style={[styles.bottomNavText, { color: activeSection === 'services' ? activeTheme.activeNavText : activeTheme.textSecondary }]}>
                  Services
                </Text>
              </TouchableOpacity>

              <TouchableOpacity onPress={() => setActiveSection('bookings')} style={styles.bottomNavItem}>
                <View>
                  <MaterialCommunityIcons
                    name="calendar-check-outline"
                    size={20}
                    color={activeSection === 'bookings' ? activeTheme.activeNavText : activeTheme.textSecondary}
                  />
                  {pendingCount > 0 && (
                    <View style={styles.tabBadge}>
                      <Text style={styles.tabBadgeText}>{pendingCount}</Text>
                    </View>
                  )}
                </View>
                <Text style={[styles.bottomNavText, { color: activeSection === 'bookings' ? activeTheme.activeNavText : activeTheme.textSecondary }]}>
                  Bookings
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setActiveSection('alerts')}
                style={styles.bottomNavItem}
                accessibilityRole="button"
                accessibilityLabel="Alert & Ringtone Notifications"
              >
                <View>
                  <MaterialCommunityIcons
                    name="bell-ring-outline"
                    size={20}
                    color={activeSection === 'alerts' ? activeTheme.activeNavText : activeTheme.textSecondary}
                  />
                  {pendingCount > 0 && (
                    <View style={[styles.tabBadge, { backgroundColor: '#FF9500' }]}>
                      <Text style={styles.tabBadgeText}>{pendingCount}</Text>
                    </View>
                  )}
                </View>
                <Text style={[styles.bottomNavText, { color: activeSection === 'alerts' ? activeTheme.activeNavText : activeTheme.textSecondary }]}>
                  Alerts
                </Text>
              </TouchableOpacity>

              <TouchableOpacity onPress={() => setActiveSection('profile')} style={styles.bottomNavItem}>
                <MaterialCommunityIcons
                  name="account-outline"
                  size={20}
                  color={activeSection === 'profile' ? activeTheme.activeNavText : activeTheme.textSecondary}
                />
                <Text style={[styles.bottomNavText, { color: activeSection === 'profile' ? activeTheme.activeNavText : activeTheme.textSecondary }]}>
                  My Account
                </Text>
              </TouchableOpacity>
            </GlassWrapper>
          )}

        {/* RIGHT SIDEBAR DRAWER (PROVIDER PAGES & QUICK SHORTCUTS) */}
        <Modal
          animationType="none"
          transparent={true}
          visible={rightSidebarVisible}
          onRequestClose={closeRightDrawer}
        >
          <View style={styles.rightDrawerBackdrop}>
            {/* Tap outside to close backdrop */}
            <TouchableOpacity
              style={StyleSheet.absoluteFill}
              activeOpacity={1}
              onPress={closeRightDrawer}
            />

            {/* Sliding Drawer Container positioned strictly within safe area */}
            <Animated.View
              style={[
                styles.rightDrawerContainer,
                {
                  backgroundColor: theme === 'dark' ? '#14171C' : '#FFFFFF',
                  borderLeftColor: activeTheme.cardBorder,
                  transform: [{ translateX: drawerSlideAnim }],
                  top: insets.top,
                  bottom: insets.bottom,
                  right: insets.right,
                  borderTopRightRadius: insets.top > 0 ? 18 : 0,
                  borderBottomRightRadius: insets.bottom > 0 ? 18 : 0,
                },
              ]}
              onStartShouldSetResponder={() => true}
            >
              {/* Drawer Header with Provider Info & Close */}
              <View style={[styles.rightDrawerHeader, { borderBottomColor: activeTheme.cardBorder }]}>
                <TouchableOpacity
                  style={styles.drawerHeaderProfile}
                  onPress={() => {
                    closeRightDrawer();
                    setActiveSection('profile');
                  }}
                  activeOpacity={0.7}
                  accessibilityLabel="View profile"
                >
                  <View style={{ position: 'relative' }}>
                    {providerUser ? (
                      <Image
                        key={profileData?.avatar_url || providerUser?.avatar_url || localAvatarUrl || 'drawer-avatar-img'}
                        source={{
                          uri:
                            profileData?.avatar_url ||
                            providerUser?.avatar_url ||
                            localAvatarUrl ||
                            `https://ui-avatars.com/api/?name=${encodeURIComponent(
                              profileData?.company_name || profileData?.full_name || providerUser?.first_name || 'SP'
                            )}&background=0084FF&color=fff&size=100&bold=true`,
                        }}
                        style={styles.drawerAvatar}
                      />
                    ) : (
                      <View
                        style={[
                          styles.drawerAvatar,
                          {
                            backgroundColor: activeTheme.activeNavBg,
                            borderColor: activeTheme.cardBorder,
                            justifyContent: 'center',
                            alignItems: 'center',
                          },
                        ]}
                      >
                        <MaterialCommunityIcons name="account" size={24} color={activeTheme.activeNavText} />
                      </View>
                    )}
                  </View>
                  <View style={styles.drawerProfileInfo}>
                    <Text style={[styles.drawerProviderName, { color: activeTheme.textPrimary }]} numberOfLines={1}>
                      {profileData?.company_name || profileData?.full_name || providerUser?.first_name || 'ServEasy Provider'}
                    </Text>
                    <View style={styles.drawerBadgeRow}>
                      <View
                        style={[
                          styles.drawerBadgePill,
                          {
                            backgroundColor: providerUser
                              ? completionPercent >= 100
                                ? 'rgba(48, 209, 88, 0.15)'
                                : 'rgba(0, 132, 255, 0.15)'
                              : 'rgba(142, 142, 147, 0.15)',
                          },
                        ]}
                      >
                        <MaterialCommunityIcons
                          name={providerUser ? (completionPercent >= 100 ? 'shield-check' : 'shield-account') : 'account-question'}
                          size={12}
                          color={providerUser ? (completionPercent >= 100 ? '#30D158' : '#0084FF') : activeTheme.textSecondary}
                        />
                        <Text
                          style={[
                            styles.drawerBadgePillText,
                            {
                              color: providerUser
                                ? (completionPercent >= 100 ? '#30D158' : '#0084FF')
                                : activeTheme.textSecondary,
                            },
                          ]}
                        >
                          {providerUser
                            ? completionPercent >= 100
                              ? '100% Verified'
                              : `${completionPercent}% Complete`
                            : 'Guest'}
                        </Text>
                      </View>
                    </View>
                  </View>
                </TouchableOpacity>

                {/* Close Button */}
                <TouchableOpacity
                  onPress={closeRightDrawer}
                  style={[styles.drawerCloseBtn, { backgroundColor: activeTheme.activeNavBg }]}
                  accessibilityRole="button"
                  accessibilityLabel="Close Navigation"
                >
                  <MaterialCommunityIcons name="close" size={20} color={activeTheme.textPrimary} />
                </TouchableOpacity>
              </View>

              {/* KPI Ribbon (Services, Orders, Balance) */}
              {providerUser && (
                <View style={[styles.drawerQuickRibbon, { backgroundColor: activeTheme.tableHeaderBg, borderBottomColor: activeTheme.cardBorder }]}>
                  <View style={styles.drawerRibbonItem}>
                    <Text style={[styles.drawerRibbonVal, { color: '#0084FF' }]}>{services.length}</Text>
                    <Text style={[styles.drawerRibbonLabel, { color: activeTheme.textSecondary }]}>Services</Text>
                  </View>
                  <View style={[styles.drawerRibbonDivider, { backgroundColor: activeTheme.cardBorder }]} />
                  <View style={styles.drawerRibbonItem}>
                    <Text style={[styles.drawerRibbonVal, { color: '#30D158' }]}>{bookings.length}</Text>
                    <Text style={[styles.drawerRibbonLabel, { color: activeTheme.textSecondary }]}>Orders</Text>
                  </View>
                  <View style={[styles.drawerRibbonDivider, { backgroundColor: activeTheme.cardBorder }]} />
                  <View style={styles.drawerRibbonItem}>
                    <Text style={[styles.drawerRibbonVal, { color: '#FF9F0A' }]}>₹{walletBalance.toFixed(0)}</Text>
                    <Text style={[styles.drawerRibbonLabel, { color: activeTheme.textSecondary }]}>Wallet</Text>
                  </View>
                </View>
              )}

              {/* Drawer Scrollable Content */}
              <ScrollView
                style={styles.drawerScrollView}
                contentContainerStyle={styles.drawerScrollContent}
                showsVerticalScrollIndicator={false}
              >
                {/* Section Header: PROVIDER PAGES */}
                <Text style={[styles.drawerSectionHeader, { color: activeTheme.textSecondary }]}>
                  PROVIDER PAGES
                </Text>

                {/* 1. Dashboard Overview */}
                <TouchableOpacity
                  style={[
                    styles.drawerMenuItem,
                    activeSection === 'dashboard' && [styles.drawerMenuItemActive, { backgroundColor: activeTheme.activeNavBg }],
                  ]}
                  onPress={() => {
                    setActiveSection('dashboard');
                    closeRightDrawer();
                  }}
                >
                  <View
                    style={[
                      styles.drawerMenuIconBox,
                      {
                        backgroundColor: activeSection === 'dashboard' ? '#0084FF' : activeTheme.tableHeaderBg,
                      },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name="view-dashboard-outline"
                      size={20}
                      color={activeSection === 'dashboard' ? '#FFFFFF' : activeTheme.activeNavText}
                    />
                  </View>
                  <View style={styles.drawerMenuTextBox}>
                    <Text
                      style={[
                        styles.drawerMenuTitle,
                        {
                          color: activeSection === 'dashboard' ? '#0084FF' : activeTheme.textPrimary,
                          fontWeight: activeSection === 'dashboard' ? '700' : '600',
                        },
                      ]}
                    >
                      Dashboard Overview
                    </Text>
                    <Text style={[styles.drawerMenuSub, { color: activeTheme.textSecondary }]}>
                      KPIs, earnings & order stream
                    </Text>
                  </View>
                  <MaterialCommunityIcons
                    name="chevron-right"
                    size={18}
                    color={activeSection === 'dashboard' ? '#0084FF' : activeTheme.textSecondary}
                  />
                </TouchableOpacity>

                {/* 2. My Services */}
                <TouchableOpacity
                  style={[
                    styles.drawerMenuItem,
                    activeSection === 'services' && [styles.drawerMenuItemActive, { backgroundColor: activeTheme.activeNavBg }],
                  ]}
                  onPress={() => {
                    setActiveSection('services');
                    closeRightDrawer();
                  }}
                >
                  <View
                    style={[
                      styles.drawerMenuIconBox,
                      {
                        backgroundColor: activeSection === 'services' ? '#0084FF' : activeTheme.tableHeaderBg,
                      },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name="briefcase-outline"
                      size={20}
                      color={activeSection === 'services' ? '#FFFFFF' : activeTheme.activeNavText}
                    />
                  </View>
                  <View style={styles.drawerMenuTextBox}>
                    <Text
                      style={[
                        styles.drawerMenuTitle,
                        {
                          color: activeSection === 'services' ? '#0084FF' : activeTheme.textPrimary,
                          fontWeight: activeSection === 'services' ? '700' : '600',
                        },
                      ]}
                    >
                      My Services
                    </Text>
                    <Text style={[styles.drawerMenuSub, { color: activeTheme.textSecondary }]}>
                      Service catalog & pricing
                    </Text>
                  </View>
                  {services.length > 0 && (
                    <View style={[styles.drawerCountBadge, { backgroundColor: activeTheme.cardBorder }]}>
                      <Text style={[styles.drawerCountBadgeText, { color: activeTheme.textPrimary }]}>
                        {services.length}
                      </Text>
                    </View>
                  )}
                  <MaterialCommunityIcons
                    name="chevron-right"
                    size={18}
                    color={activeSection === 'services' ? '#0084FF' : activeTheme.textSecondary}
                  />
                </TouchableOpacity>

                {/* 3. Live Bookings Manager */}
                <TouchableOpacity
                  style={[
                    styles.drawerMenuItem,
                    activeSection === 'bookings' && [styles.drawerMenuItemActive, { backgroundColor: activeTheme.activeNavBg }],
                  ]}
                  onPress={() => {
                    setActiveSection('bookings');
                    closeRightDrawer();
                  }}
                >
                  <View
                    style={[
                      styles.drawerMenuIconBox,
                      {
                        backgroundColor: activeSection === 'bookings' ? '#0084FF' : activeTheme.tableHeaderBg,
                      },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name="calendar-check-outline"
                      size={20}
                      color={activeSection === 'bookings' ? '#FFFFFF' : activeTheme.activeNavText}
                    />
                  </View>
                  <View style={styles.drawerMenuTextBox}>
                    <Text
                      style={[
                        styles.drawerMenuTitle,
                        {
                          color: activeSection === 'bookings' ? '#0084FF' : activeTheme.textPrimary,
                          fontWeight: activeSection === 'bookings' ? '700' : '600',
                        },
                      ]}
                    >
                      Live Bookings
                    </Text>
                    <Text style={[styles.drawerMenuSub, { color: activeTheme.textSecondary }]}>
                      {pendingCount > 0 ? `${pendingCount} pending requests` : 'Accept, manage & dispatch'}
                    </Text>
                  </View>
                  {pendingCount > 0 ? (
                    <View style={[styles.drawerCountBadge, { backgroundColor: '#FF453A' }]}>
                      <Text style={[styles.drawerCountBadgeText, { color: '#FFFFFF' }]}>
                        {pendingCount}
                      </Text>
                    </View>
                  ) : (
                    bookings.length > 0 && (
                      <View style={[styles.drawerCountBadge, { backgroundColor: activeTheme.cardBorder }]}>
                        <Text style={[styles.drawerCountBadgeText, { color: activeTheme.textPrimary }]}>
                          {bookings.length}
                        </Text>
                      </View>
                    )
                  )}
                  <MaterialCommunityIcons
                    name="chevron-right"
                    size={18}
                    color={activeSection === 'bookings' ? '#0084FF' : activeTheme.textSecondary}
                  />
                </TouchableOpacity>

                {/* 4. My Wallet & Payouts */}
                <TouchableOpacity
                  style={[
                    styles.drawerMenuItem,
                    activeSection === 'wallet' && [styles.drawerMenuItemActive, { backgroundColor: activeTheme.activeNavBg }],
                  ]}
                  onPress={() => {
                    setActiveSection('wallet');
                    closeRightDrawer();
                  }}
                >
                  <View
                    style={[
                      styles.drawerMenuIconBox,
                      {
                        backgroundColor: activeSection === 'wallet' ? '#0084FF' : activeTheme.tableHeaderBg,
                      },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name="wallet-outline"
                      size={20}
                      color={activeSection === 'wallet' ? '#FFFFFF' : activeTheme.activeNavText}
                    />
                  </View>
                  <View style={styles.drawerMenuTextBox}>
                    <Text
                      style={[
                        styles.drawerMenuTitle,
                        {
                          color: activeSection === 'wallet' ? '#0084FF' : activeTheme.textPrimary,
                          fontWeight: activeSection === 'wallet' ? '700' : '600',
                        },
                      ]}
                    >
                      My Wallet & Payouts
                    </Text>
                    <Text style={[styles.drawerMenuSub, { color: activeTheme.textSecondary }]}>
                      ₹{walletBalance.toFixed(2)} available
                    </Text>
                  </View>
                  <MaterialCommunityIcons
                    name="chevron-right"
                    size={18}
                    color={activeSection === 'wallet' ? '#0084FF' : activeTheme.textSecondary}
                  />
                </TouchableOpacity>

                {/* 4b. Earnings Overview & Analytics */}
                <TouchableOpacity
                  style={[
                    styles.drawerMenuItem,
                    activeSection === 'earnings' && [styles.drawerMenuItemActive, { backgroundColor: activeTheme.activeNavBg }],
                  ]}
                  onPress={() => {
                    setActiveSection('earnings');
                    closeRightDrawer();
                  }}
                >
                  <View
                    style={[
                      styles.drawerMenuIconBox,
                      {
                        backgroundColor: activeSection === 'earnings' ? '#30D158' : activeTheme.tableHeaderBg,
                      },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name="chart-timeline-variant"
                      size={20}
                      color={activeSection === 'earnings' ? '#FFFFFF' : '#30D158'}
                    />
                  </View>
                  <View style={styles.drawerMenuTextBox}>
                    <Text
                      style={[
                        styles.drawerMenuTitle,
                        {
                          color: activeSection === 'earnings' ? '#30D158' : activeTheme.textPrimary,
                          fontWeight: activeSection === 'earnings' ? '700' : '600',
                        },
                      ]}
                    >
                      Earnings Overview
                    </Text>
                    <Text style={[styles.drawerMenuSub, { color: activeTheme.textSecondary }]}>
                      Day, week, month & year trends
                    </Text>
                  </View>
                  <MaterialCommunityIcons
                    name="chevron-right"
                    size={18}
                    color={activeSection === 'earnings' ? '#30D158' : activeTheme.textSecondary}
                  />
                </TouchableOpacity>

                {/* 4c. Alerts & Notifications */}
                <TouchableOpacity
                  style={[
                    styles.drawerMenuItem,
                    activeSection === 'alerts' && [styles.drawerMenuItemActive, { backgroundColor: activeTheme.activeNavBg }],
                  ]}
                  onPress={() => {
                    setActiveSection('alerts');
                    closeRightDrawer();
                  }}
                >
                  <View
                    style={[
                      styles.drawerMenuIconBox,
                      {
                        backgroundColor: activeSection === 'alerts' ? '#FF9500' : activeTheme.tableHeaderBg,
                      },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name="bell-ring-outline"
                      size={20}
                      color={activeSection === 'alerts' ? '#FFFFFF' : '#FF9500'}
                    />
                  </View>
                  <View style={styles.drawerMenuTextBox}>
                    <Text
                      style={[
                        styles.drawerMenuTitle,
                        {
                          color: activeSection === 'alerts' ? '#FF9500' : activeTheme.textPrimary,
                          fontWeight: activeSection === 'alerts' ? '700' : '600',
                        },
                      ]}
                    >
                      Alerts & Notifications
                    </Text>
                    <Text style={[styles.drawerMenuSub, { color: activeTheme.textSecondary }]}>
                      Stored bookings & sound alerts
                    </Text>
                  </View>
                  <MaterialCommunityIcons
                    name="chevron-right"
                    size={18}
                    color={activeSection === 'alerts' ? '#FF9500' : activeTheme.textSecondary}
                  />
                </TouchableOpacity>

                {/* 5. Provider Profile & Business */}
                <TouchableOpacity
                  style={[
                    styles.drawerMenuItem,
                    activeSection === 'profile' && [styles.drawerMenuItemActive, { backgroundColor: activeTheme.activeNavBg }],
                  ]}
                  onPress={() => {
                    setActiveSection('profile');
                    closeRightDrawer();
                  }}
                >
                  <View
                    style={[
                      styles.drawerMenuIconBox,
                      {
                        backgroundColor: activeSection === 'profile' ? '#0084FF' : activeTheme.tableHeaderBg,
                      },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name="account-outline"
                      size={20}
                      color={activeSection === 'profile' ? '#FFFFFF' : activeTheme.activeNavText}
                    />
                  </View>
                  <View style={styles.drawerMenuTextBox}>
                    <Text
                      style={[
                        styles.drawerMenuTitle,
                        {
                          color: activeSection === 'profile' ? '#0084FF' : activeTheme.textPrimary,
                          fontWeight: activeSection === 'profile' ? '700' : '600',
                        },
                      ]}
                    >
                      My Account & Profile
                    </Text>
                    <Text style={[styles.drawerMenuSub, { color: activeTheme.textSecondary }]}>
                      Contact, address & banking
                    </Text>
                  </View>
                  <MaterialCommunityIcons
                    name="chevron-right"
                    size={18}
                    color={activeSection === 'profile' ? '#0084FF' : activeTheme.textSecondary}
                  />
                </TouchableOpacity>

                {/* 6. ID Verification */}
                <TouchableOpacity
                  style={[
                    styles.drawerMenuItem,
                    activeSection === 'verification' && [styles.drawerMenuItemActive, { backgroundColor: activeTheme.activeNavBg }],
                  ]}
                  onPress={() => {
                    setActiveSection('verification');
                    closeRightDrawer();
                  }}
                >
                  <View
                    style={[
                      styles.drawerMenuIconBox,
                      {
                        backgroundColor: activeSection === 'verification' ? '#30D158' : activeTheme.tableHeaderBg,
                      },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name="shield-check-outline"
                      size={20}
                      color={activeSection === 'verification' ? '#FFFFFF' : (completionPercent >= 100 ? '#30D158' : activeTheme.activeNavText)}
                    />
                  </View>
                  <View style={styles.drawerMenuTextBox}>
                    <Text
                      style={[
                        styles.drawerMenuTitle,
                        {
                          color: activeSection === 'verification' ? '#30D158' : activeTheme.textPrimary,
                          fontWeight: activeSection === 'verification' ? '700' : '600',
                        },
                      ]}
                    >
                      ID Verification
                    </Text>
                    <Text style={[styles.drawerMenuSub, { color: activeTheme.textSecondary }]}>
                      {completionPercent >= 100 ? 'All 4 pillars verified' : `${completionPercent}% completed`}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.drawerCountBadge,
                      { backgroundColor: completionPercent >= 100 ? 'rgba(48, 209, 88, 0.2)' : 'rgba(0, 132, 255, 0.2)' },
                    ]}
                  >
                    <Text
                      style={[
                        styles.drawerCountBadgeText,
                        { color: completionPercent >= 100 ? '#30D158' : '#0084FF', fontWeight: '700' },
                      ]}
                    >
                      {completionPercent}%
                    </Text>
                  </View>
                  <MaterialCommunityIcons
                    name="chevron-right"
                    size={18}
                    color={activeSection === 'verification' ? '#30D158' : activeTheme.textSecondary}
                  />
                </TouchableOpacity>

                {/* Section Header: QUICK ACTIONS */}
                <Text style={[styles.drawerSectionHeader, { color: activeTheme.textSecondary, marginTop: 16 }]}>
                  QUICK ACTIONS & TOOLS
                </Text>

                {/* Quick Action: Pay Site Service Charges */}
                <TouchableOpacity
                  style={styles.drawerActionItem}
                  onPress={() => {
                    closeRightDrawer();
                    setShowPayDuesModal(true);
                  }}
                >
                  <View style={[styles.drawerActionIconBox, { backgroundColor: serviceChargeDue > 0 ? 'rgba(255, 69, 58, 0.15)' : 'rgba(48, 209, 88, 0.15)' }]}>
                    <MaterialCommunityIcons
                      name="credit-card-outline"
                      size={18}
                      color={serviceChargeDue > 0 ? '#FF453A' : '#30D158'}
                    />
                  </View>
                  <View style={styles.drawerMenuTextBox}>
                    <Text style={[styles.drawerMenuTitle, { color: activeTheme.textPrimary }]}>
                      Pay Service Charges
                    </Text>
                    <Text style={[styles.drawerMenuSub, { color: serviceChargeDue > 0 ? '#FF453A' : activeTheme.textSecondary }]}>
                      {serviceChargeDue > 0 ? `₹${serviceChargeDue.toFixed(2)} due now` : 'All fees fully settled'}
                    </Text>
                  </View>
                  <MaterialCommunityIcons name="arrow-top-right" size={16} color={activeTheme.textSecondary} />
                </TouchableOpacity>

                {/* Quick Action: Add New Service */}
                <TouchableOpacity
                  style={styles.drawerActionItem}
                  onPress={() => {
                    closeRightDrawer();
                    openAddServiceModal();
                  }}
                >
                  <View style={[styles.drawerActionIconBox, { backgroundColor: 'rgba(0, 132, 255, 0.15)' }]}>
                    <MaterialCommunityIcons name="plus-circle-outline" size={18} color="#0084FF" />
                  </View>
                  <View style={styles.drawerMenuTextBox}>
                    <Text style={[styles.drawerMenuTitle, { color: activeTheme.textPrimary }]}>
                      Add New Service
                    </Text>
                    <Text style={[styles.drawerMenuSub, { color: isProviderIdVerified ? activeTheme.textSecondary : '#FF9500' }]}>
                      {isProviderIdVerified ? 'Expand your service offerings' : 'ID verification required first'}
                    </Text>
                  </View>
                  <MaterialCommunityIcons name="arrow-top-right" size={16} color={activeTheme.textSecondary} />
                </TouchableOpacity>

                {/* Quick Action: Sync Live Data */}
                <TouchableOpacity
                  style={styles.drawerActionItem}
                  onPress={() => {
                    closeRightDrawer();
                    loadLiveData(true);
                  }}
                >
                  <View style={[styles.drawerActionIconBox, { backgroundColor: activeTheme.tableHeaderBg }]}>
                    <MaterialCommunityIcons name="sync" size={18} color={activeTheme.iconColor} />
                  </View>
                  <View style={styles.drawerMenuTextBox}>
                    <Text style={[styles.drawerMenuTitle, { color: activeTheme.textPrimary }]}>
                      Sync Live Data
                    </Text>
                    <Text style={[styles.drawerMenuSub, { color: activeTheme.textSecondary }]}>
                      Fetch latest bookings & charges
                    </Text>
                  </View>
                  <MaterialCommunityIcons name="refresh" size={16} color={activeTheme.textSecondary} />
                </TouchableOpacity>

                {/* Quick Action: Live Booking Ringtone */}
                <TouchableOpacity
                  style={styles.drawerActionItem}
                  onPress={() => {
                    closeRightDrawer();
                    setRingtoneSettingsModalVisible(true);
                  }}
                >
                  <View style={[styles.drawerActionIconBox, { backgroundColor: 'rgba(0, 132, 255, 0.15)' }]}>
                    <MaterialCommunityIcons name="bell-ring-outline" size={18} color="#0084FF" />
                  </View>
                  <View style={styles.drawerMenuTextBox}>
                    <Text style={[styles.drawerMenuTitle, { color: activeTheme.textPrimary }]}>
                      Live Booking Ringtone
                    </Text>
                    <Text style={[styles.drawerMenuSub, { color: activeTheme.textSecondary }]}>
                      Default ringtone & custom music
                    </Text>
                  </View>
                  <MaterialCommunityIcons name="chevron-right" size={16} color={activeTheme.textSecondary} />
                </TouchableOpacity>

                {/* Quick Action: Toggle Dark/Light Theme */}
                <TouchableOpacity
                  style={styles.drawerActionItem}
                  onPress={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                >
                  <View style={[styles.drawerActionIconBox, { backgroundColor: activeTheme.tableHeaderBg }]}>
                    <MaterialCommunityIcons
                      name={theme === 'dark' ? 'weather-sunny' : 'weather-night'}
                      size={18}
                      color={theme === 'dark' ? '#FFD60A' : '#0084FF'}
                    />
                  </View>
                  <View style={styles.drawerMenuTextBox}>
                    <Text style={[styles.drawerMenuTitle, { color: activeTheme.textPrimary }]}>
                      {theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
                    </Text>
                    <Text style={[styles.drawerMenuSub, { color: activeTheme.textSecondary }]}>
                      Currently {theme.toUpperCase()} mode
                    </Text>
                  </View>
                  <MaterialCommunityIcons name="theme-light-dark" size={16} color={activeTheme.textSecondary} />
                </TouchableOpacity>
              </ScrollView>

              {/* Drawer Footer */}
              <View style={[styles.drawerFooter, { borderTopColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}>
                {providerUser ? (
                  <TouchableOpacity
                    style={[styles.drawerLogoutBtn, { borderColor: '#FF453A33' }]}
                    onPress={() => {
                      closeRightDrawer();
                      handleLogout();
                    }}
                  >
                    <MaterialCommunityIcons name="logout" size={18} color="#FF453A" />
                    <Text style={styles.drawerLogoutBtnText}>Log Out</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    style={styles.drawerSignInBtn}
                    onPress={() => {
                      closeRightDrawer();
                      setAuthModalVisible(true);
                    }}
                  >
                    <MaterialCommunityIcons name="login" size={18} color="#FFFFFF" />
                    <Text style={styles.drawerSignInBtnText}>Sign In to Provider Portal</Text>
                  </TouchableOpacity>
                )}
              </View>
            </Animated.View>
          </View>
        </Modal>
        
        {/* MODAL: PAY SITE SERVICE CHARGE DUES */}
        <Modal
          animationType="fade"
          transparent={true}
          visible={showPayDuesModal}
          onRequestClose={() => {
            if (!isPayingDues) setShowPayDuesModal(false);
          }}
        >
          <View style={styles.modalOverlay}>
            <GlassWrapper
              intensity={activeTheme.glassIntensity}
              tint={theme}
              style={[
                styles.modalContent,
                {
                  backgroundColor: theme === 'dark' ? 'rgba(25, 27, 30, 0.95)' : 'rgba(255, 255, 255, 0.98)',
                  borderColor: activeTheme.cardBorder,
                  maxWidth: 400,
                  width: '92%',
                },
              ]}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <View>
                  <Text style={[styles.modalTitle, { color: '#F59E0B', marginBottom: 2 }]}>Pay Site Service Charge</Text>
                  <Text style={{ fontSize: 12, color: activeTheme.textSecondary }}>
                    Platform Commission Clearance
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => {
                    if (!isPayingDues) setShowPayDuesModal(false);
                  }}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <MaterialCommunityIcons name="close" size={22} color={activeTheme.textSecondary} />
                </TouchableOpacity>
              </View>

              <View style={{ paddingVertical: 14 }}>
                <View
                  style={{
                    backgroundColor: 'rgba(245, 158, 11, 0.1)',
                    padding: 14,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: 'rgba(245, 158, 11, 0.3)',
                    marginBottom: 14,
                  }}
                >
                  <Text style={{ fontSize: 12, color: '#F59E0B', fontWeight: '600' }}>Outstanding Dues</Text>
                  <Text style={{ fontSize: 28, fontWeight: '800', color: '#F59E0B', marginTop: 4 }}>
                    ₹{serviceChargeDue.toFixed(2)}
                  </Text>
                  <Text style={{ fontSize: 11, color: activeTheme.textSecondary, marginTop: 4 }}>
                    Clearing this charge immediately allows you to accept new service bookings.
                  </Text>
                </View>

                {/* Option 1: Pay from Wallet */}
                <TouchableOpacity
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    padding: 12,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: walletBalance >= serviceChargeDue ? '#0084FF' : activeTheme.cardBorder,
                    backgroundColor: walletBalance >= serviceChargeDue ? 'rgba(0, 132, 255, 0.08)' : activeTheme.tableHeaderBg,
                    marginBottom: 10,
                    opacity: walletBalance >= serviceChargeDue ? 1 : 0.6,
                  }}
                  disabled={walletBalance < serviceChargeDue || isPayingDues}
                  onPress={() => handlePayServiceCharge('wallet')}
                >
                  <MaterialCommunityIcons name="wallet-outline" size={22} color={walletBalance >= serviceChargeDue ? '#0084FF' : activeTheme.textSecondary} style={{ marginRight: 10 }} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: activeTheme.textPrimary }}>
                      Pay from Wallet Balance
                    </Text>
                    <Text style={{ fontSize: 11, color: walletBalance >= serviceChargeDue ? '#30D158' : '#FF453A' }}>
                      Available: ₹{walletBalance.toFixed(2)} {walletBalance < serviceChargeDue ? '(Insufficient)' : ''}
                    </Text>
                  </View>
                  {walletBalance >= serviceChargeDue && (
                    <MaterialCommunityIcons name="chevron-right" size={20} color="#0084FF" />
                  )}
                </TouchableOpacity>

                {/* Option 2: Pay Online */}
                <TouchableOpacity
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    padding: 12,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: '#10B981',
                    backgroundColor: 'rgba(16, 185, 129, 0.08)',
                  }}
                  disabled={isPayingDues}
                  onPress={() => handlePayServiceCharge('online')}
                >
                  <MaterialCommunityIcons name="credit-card-outline" size={22} color="#10B981" style={{ marginRight: 10 }} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: activeTheme.textPrimary }}>
                      Pay Online (UPI / Card / NetBanking)
                    </Text>
                    <Text style={{ fontSize: 11, color: activeTheme.textSecondary }}>
                      Instant clearance via payment gateway
                    </Text>
                  </View>
                  <MaterialCommunityIcons name="chevron-right" size={20} color="#10B981" />
                </TouchableOpacity>
              </View>

              {isPayingDues && (
                <View style={{ alignItems: 'center', paddingVertical: 10 }}>
                  <ActivityIndicator size="small" color="#F59E0B" />
                  <Text style={{ fontSize: 12, color: activeTheme.textSecondary, marginTop: 4 }}>
                    Processing clearance...
                  </Text>
                </View>
              )}
            </GlassWrapper>
          </View>
        </Modal>

      </SafeAreaView>

        {/* MODAL 1: PROVIDER OTP AUTH MODAL */}
        <ProviderAuthModal
          visible={authModalVisible}
          onClose={() => setAuthModalVisible(false)}
          theme={theme}
          activeTheme={activeTheme}
          onLoginSuccess={(user) => {
            hasShownWelcomeToastRef.current = true;
            setProviderUser(user);
            setActiveSection('dashboard');
            loadLiveData(true, user.id);
            const fullName = [user.first_name, user.last_name].filter(Boolean).join(' ').trim() || 'Service Provider';
            const welcomeKey = `@serveasy_welcome_toast_last_shown_v1_${user.id}`;
            (async () => {
              try {
                const lastShownRaw = await AsyncStorage.getItem(welcomeKey);
                const lastShownMs = lastShownRaw ? Number(lastShownRaw) : 0;
                const canShowWelcome =
                  !Number.isFinite(lastShownMs) || lastShownMs <= 0 || Date.now() - lastShownMs >= WELCOME_TOAST_COOLDOWN_MS;
                if (canShowWelcome) {
                  await AsyncStorage.setItem(welcomeKey, String(Date.now()));
                }
                setLiveToast({
                  id: Date.now(),
                  title: canShowWelcome ? `👋 Welcome Again, ${fullName}!` : '✅ Signed In',
                  message: `Logged in successfully as ${fullName}.`,
                  type: 'success',
                  actionTab: 'dashboard',
                });
              } catch (_) {}
            })();
          }}
        />

        {/* MODAL: PRETTY LOGOUT CONFIRMATION MODAL */}
        <Modal
          animationType="fade"
          transparent={true}
          visible={logoutModalVisible}
          onRequestClose={() => setLogoutModalVisible(false)}
        >
          <View style={styles.logoutModalOverlay}>
            <TouchableOpacity
              activeOpacity={1}
              style={styles.logoutModalBackdrop}
              onPress={() => setLogoutModalVisible(false)}
            />
            <GlassCard
              theme={theme}
              intensity={45}
              style={[
                styles.logoutModalCard,
                {
                  backgroundColor: theme === 'dark' ? 'rgba(18, 20, 24, 0.96)' : 'rgba(255, 255, 255, 0.98)',
                  borderColor: activeTheme.cardBorder,
                },
              ]}
            >
              <View style={styles.logoutModalIconWrap}>
                <MaterialCommunityIcons name="logout" size={28} color="#FF453A" />
              </View>

              <Text style={[styles.logoutModalTitle, { color: activeTheme.textPrimary }]}>
                Log Out?
              </Text>

              <Text style={[styles.logoutModalSubtitle, { color: activeTheme.textSecondary }]}>
                Are you sure you want to log out from Provider Portal? You can sign back in anytime with your registered email.
              </Text>

              <View style={styles.logoutModalActions}>
                <TouchableOpacity
                  onPress={() => setLogoutModalVisible(false)}
                  style={[
                    styles.logoutModalCancelBtn,
                    {
                      backgroundColor: activeTheme.tableHeaderBg,
                      borderColor: activeTheme.cardBorder,
                    },
                  ]}
                >
                  <Text style={[styles.logoutModalCancelText, { color: activeTheme.textPrimary }]}>
                    Cancel
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={confirmLogout}
                  style={styles.logoutModalConfirmBtn}
                >
                  <MaterialCommunityIcons name="logout" size={16} color="#FFFFFF" />
                  <Text style={styles.logoutModalConfirmText}>Log Out</Text>
                </TouchableOpacity>
              </View>
            </GlassCard>
          </View>
        </Modal>

        {/* MODAL 2: LINKED BANK ACCOUNT MODAL */}
        <Modal
          animationType="slide"
          transparent={true}
          visible={bankModalVisible}
          onRequestClose={() => setBankModalVisible(false)}
        >
          <KeyboardView style={styles.modalOverlay}>
            <GlassWrapper
              intensity={30}
              tint={theme === 'dark' ? 'dark' : 'light'}
              style={[
                styles.modalContent,
                {
                  backgroundColor: theme === 'dark' ? 'rgba(20, 22, 26, 0.95)' : 'rgba(255, 255, 255, 0.96)',
                  borderColor: activeTheme.cardBorder,
                },
              ]}
            >
              <Text style={[styles.modalTitle, { color: activeTheme.textPrimary }]}>Payout Bank Account</Text>

              <ScrollView style={{ maxHeight: SCREEN_HEIGHT * 0.55 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                <View style={styles.formGroup}>
                  <Text style={[styles.modalInputLabel, { color: activeTheme.textSecondary }]}>Account Holder Name</Text>
                  <TextInput
                    style={[styles.modalInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder }]}
                    value={bankHolderName}
                    onChangeText={setBankHolderName}
                    placeholder="Full Name as per Bank"
                    placeholderTextColor={activeTheme.textSecondary}
                  />
                </View>

                <View style={styles.formGroup}>
                  <Text style={[styles.modalInputLabel, { color: activeTheme.textSecondary }]}>Bank Name</Text>
                  <TextInput
                    style={[styles.modalInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder }]}
                    value={bankName}
                    onChangeText={setBankName}
                    placeholder="e.g. State Bank of India, HDFC"
                    placeholderTextColor={activeTheme.textSecondary}
                  />
                </View>

                <View style={styles.formGroup}>
                  <Text style={[styles.modalInputLabel, { color: activeTheme.textSecondary }]}>Account Number</Text>
                  <TextInput
                    style={[styles.modalInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder }]}
                    value={bankAccountNumber}
                    onChangeText={setBankAccountNumber}
                    keyboardType="number-pad"
                    placeholder="e.g. 012345678901"
                    placeholderTextColor={activeTheme.textSecondary}
                  />
                </View>

                <View style={styles.formGroup}>
                  <Text style={[styles.modalInputLabel, { color: activeTheme.textSecondary }]}>IFSC Code</Text>
                  <TextInput
                    style={[styles.modalInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder }]}
                    value={bankIfsc}
                    onChangeText={(val) => setBankIfsc(val.toUpperCase())}
                    autoCapitalize="characters"
                    placeholder="e.g. SBIN0001234"
                    placeholderTextColor={activeTheme.textSecondary}
                  />
                </View>

                <View style={styles.formGroup}>
                  <Text style={[styles.modalInputLabel, { color: activeTheme.textSecondary }]}>UPI ID (Optional)</Text>
                  <TextInput
                    style={[styles.modalInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder }]}
                    value={bankUpi}
                    onChangeText={setBankUpi}
                    autoCapitalize="none"
                    placeholder="e.g. provider@upi"
                    placeholderTextColor={activeTheme.textSecondary}
                  />
                </View>
              </ScrollView>

              <View style={styles.modalActions}>
                <TouchableOpacity
                  onPress={handleSaveBankAccount}
                  disabled={isSavingBank}
                  style={[styles.modalBtn, styles.modalSubmitBtn, { backgroundColor: '#30D158' }]}
                >
                  {isSavingBank ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={[styles.modalBtnText, { color: '#FFFFFF' }]}>Save Bank Account</Text>
                  )}
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setBankModalVisible(false)} style={[styles.modalBtn, styles.modalCancelBtn]}>
                  <Text style={[styles.modalBtnText, { color: activeTheme.textSecondary }]}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </GlassWrapper>
          </KeyboardView>
        </Modal>

        {/* MODAL 3: QUICK VIEW BOOKING DETAILS */}
        <Modal
          animationType="slide"
          transparent={true}
          visible={quickViewBooking !== null}
          onRequestClose={() => setQuickViewBooking(null)}
        >
          <View style={styles.modalOverlay}>
            <GlassWrapper
              intensity={30}
              tint={theme === 'dark' ? 'dark' : 'light'}
              style={[
                styles.quickViewModalContent,
                {
                  backgroundColor: theme === 'dark' ? 'rgba(20, 22, 26, 0.95)' : 'rgba(255, 255, 255, 0.96)',
                  borderColor: activeTheme.cardBorder,
                },
              ]}
            >
              {quickViewBooking && (
                <>
                  <View style={styles.modalHeaderRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.modalSubHeader, { color: activeTheme.textSecondary }]}>
                        BOOKING DETAILS
                      </Text>
                      <Text style={[styles.modalTitleText, { color: activeTheme.textPrimary }]}>
                        {quickViewBooking.bookingNumber}
                      </Text>
                    </View>

                    <TouchableOpacity
                      onPress={() => setQuickViewBooking(null)}
                      style={[styles.modalCloseCircle, { backgroundColor: activeTheme.tableHeaderBg }]}
                    >
                      <MaterialCommunityIcons name="close" size={20} color={activeTheme.textPrimary} />
                    </TouchableOpacity>
                  </View>

                  <ScrollView style={styles.modalScrollBody} showsVerticalScrollIndicator={false}>
                    <View style={[styles.modalStatusBanner, { backgroundColor: activeTheme.tableHeaderBg }]}>
                      <View>
                        <Text style={[styles.modalSectionLabel, { color: activeTheme.textSecondary }]}>STATUS</Text>
                        <View style={[styles.bookingStatusBadge, { backgroundColor: getStatusBadgeStyle(quickViewBooking.status).bg, marginTop: 4 }]}>
                          <Text style={[styles.bookingStatusText, { color: getStatusBadgeStyle(quickViewBooking.status).text }]}>
                            {getStatusBadgeStyle(quickViewBooking.status).label}
                          </Text>
                        </View>
                      </View>

                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={[styles.modalSectionLabel, { color: activeTheme.textSecondary }]}>TOTAL AMOUNT</Text>
                        <Text style={[styles.modalPriceText, { color: '#30D158' }]}>
                          {formatCurrency(quickViewBooking.price)}
                        </Text>
                        <Text style={[styles.modalPayMode, { color: activeTheme.textSecondary }]}>
                          {quickViewBooking.paymentMethod} • {quickViewBooking.paymentStatus}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.modalSectionBox}>
                      <Text style={[styles.modalSectionTitle, { color: activeTheme.textPrimary }]}>
                        Customer Information
                      </Text>
                      <View style={styles.infoRow}>
                        <MaterialCommunityIcons name="account" size={16} color={activeTheme.iconColor} />
                        <Text style={[styles.infoRowText, { color: activeTheme.textPrimary }]}>
                          {quickViewBooking.customerName}
                        </Text>
                      </View>
                      {quickViewBooking.customerPhone && (
                        <View style={styles.infoRow}>
                          <MaterialCommunityIcons name="phone" size={16} color="#30D158" />
                          <Text style={[styles.infoRowText, { color: activeTheme.textPrimary }]}>
                            {quickViewBooking.customerPhone}
                          </Text>
                        </View>
                      )}
                      <View style={styles.infoRow}>
                        <MaterialCommunityIcons name="map-marker" size={16} color="#FF453A" />
                        <Text style={[styles.infoRowText, { color: activeTheme.textPrimary }]}>
                          {quickViewBooking.address}
                          {quickViewBooking.landmark ? ` (Landmark: ${quickViewBooking.landmark})` : ''}
                          {quickViewBooking.pincode ? ` - ${quickViewBooking.pincode}` : ''}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={[styles.openExternalMapBtn, { marginTop: 8, alignSelf: 'flex-start' }]}
                        onPress={() => {
                          if (quickViewBooking.latitude && quickViewBooking.longitude) {
                            const url = `https://www.google.com/maps/dir/?api=1&destination=${quickViewBooking.latitude},${quickViewBooking.longitude}`;
                            Linking.openURL(url).catch(() => Alert.alert('Error', 'Unable to open Google Maps app.'));
                          } else {
                            const query = encodeURIComponent(`${quickViewBooking.address} ${quickViewBooking.pincode || ''}`.trim());
                            const url = `https://www.google.com/maps/search/?api=1&query=${query}`;
                            Linking.openURL(url).catch(() => Alert.alert('Error', 'Unable to open Google Maps app.'));
                          }
                        }}
                      >
                        <MaterialCommunityIcons name={quickViewBooking.latitude ? "navigation" : "google-maps"} size={14} color="#FFFFFF" />
                        <Text style={styles.openExternalMapBtnText}>
                          {quickViewBooking.latitude ? "Navigate to Customer" : "Search in Google Maps"}
                        </Text>
                      </TouchableOpacity>
                    </View>

                    <View style={styles.modalSectionBox}>
                      <Text style={[styles.modalSectionTitle, { color: activeTheme.textPrimary }]}>
                        Service & Vehicle Details
                      </Text>
                      <View style={styles.infoRow}>
                        <MaterialCommunityIcons name="car-wash" size={16} color={activeTheme.iconColor} />
                        <Text style={[styles.infoRowText, { color: activeTheme.textPrimary }]}>
                          Service: <Text style={{ fontWeight: '700' }}>{quickViewBooking.serviceName}</Text>
                        </Text>
                      </View>
                      <View style={styles.infoRow}>
                        <MaterialCommunityIcons name="calendar-clock" size={16} color={activeTheme.iconColor} />
                        <Text style={[styles.infoRowText, { color: activeTheme.textPrimary }]}>
                          Schedule: <Text style={{ fontWeight: '700' }}>{quickViewBooking.date} at {quickViewBooking.time || 'Flexible'}</Text>
                        </Text>
                      </View>
                      {(quickViewBooking.vehicleBrand || quickViewBooking.vehicleModel || quickViewBooking.vehicleRegNo) && (
                        <View style={styles.infoRow}>
                          <MaterialCommunityIcons name="car-info" size={16} color={activeTheme.iconColor} />
                          <Text style={[styles.infoRowText, { color: activeTheme.textPrimary }]}>
                            Vehicle: {[quickViewBooking.vehicleBrand, quickViewBooking.vehicleModel, quickViewBooking.vehicleRegNo].filter(Boolean).join(' • ')}
                          </Text>
                        </View>
                      )}
                      {quickViewBooking.issueCategory && (
                        <View style={styles.infoRow}>
                          <MaterialCommunityIcons name={quickViewBooking.isBreakdown ? 'alert-circle' : 'car-wrench'} size={16} color={quickViewBooking.isBreakdown ? '#FF453A' : '#FF9F0A'} />
                          <Text style={[styles.infoRowText, { color: quickViewBooking.isBreakdown ? '#FF453A' : '#FF9F0A', fontWeight: '700' }]}>
                            Issue: {quickViewBooking.issueCategory}{quickViewBooking.isBreakdown ? ' (Breakdown / Stranded)' : ''}
                          </Text>
                        </View>
                      )}
                      {(quickViewBooking.partSource || quickViewBooking.partName) && (
                        <View style={styles.infoRow}>
                          <MaterialCommunityIcons name="cog-outline" size={16} color="#30D158" />
                          <Text style={[styles.infoRowText, { color: '#30D158', fontWeight: '700' }]}>
                            {quickViewBooking.partSource === 'customer_owned' ? 'Own Part (Replace Only)' : 'Buy Part + Replace'}
                            {quickViewBooking.partName ? ` • ${quickViewBooking.partName}` : ''}
                          </Text>
                        </View>
                      )}
                      {quickViewBooking.vehicleImageUrl && (
                        <View style={{ marginTop: 8 }}>
                          <Text style={{ fontSize: 12, color: activeTheme.textSecondary, marginBottom: 6, fontWeight: '600' }}>
                            Customer Vehicle Photo
                          </Text>
                          <Image
                            source={{ uri: quickViewBooking.vehicleImageUrl }}
                            style={{ width: '100%', height: 170, borderRadius: 12, borderWidth: 1, borderColor: activeTheme.cardBorder, backgroundColor: 'rgba(0,0,0,0.2)' }}
                            resizeMode="cover"
                          />
                        </View>
                      )}
                      {quickViewBooking.notes && (
                        <View style={[styles.infoRow, { alignItems: 'flex-start' }]}>
                          <MaterialCommunityIcons name="note-text-outline" size={16} color={activeTheme.textSecondary} style={{ marginTop: 2 }} />
                          <Text style={[styles.infoRowText, { color: activeTheme.textSecondary, fontStyle: 'italic' }]}>
                            "{quickViewBooking.notes}"
                          </Text>
                        </View>
                      )}
                    </View>
                  </ScrollView>

                  <View style={[styles.modalActionsFooter, { borderTopColor: activeTheme.cardBorder }]}>
                    {quickViewBooking.status === 'pending' && (
                      <View style={styles.modalActionButtonsWrap}>
                        {providerRole === 'staff' ? (
                          <View style={{ flex: 1, padding: 10, borderRadius: 8, backgroundColor: 'rgba(245, 158, 11, 0.12)', alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 6, borderWidth: 1, borderColor: '#F59E0B' }}>
                            <MaterialCommunityIcons name="lock-outline" size={15} color="#F59E0B" />
                            <Text style={{ fontSize: 12, fontWeight: '700', color: '#F59E0B' }}>Staff Account: Only Owner Accepts Bookings</Text>
                          </View>
                        ) : (
                          <>
                            <TouchableOpacity
                              onPress={() => {
                                const b = quickViewBooking;
                                setQuickViewBooking(null);
                                handleRejectBooking(b);
                              }}
                              style={[styles.modalActionBtn, styles.declineBtn]}
                            >
                              <MaterialCommunityIcons name="close" size={16} color="#FF453A" />
                              <Text style={[styles.actionBtnText, { color: '#FF453A' }]}>Reject</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              onPress={() => {
                                const b = quickViewBooking;
                                handleAcceptBooking(b);
                              }}
                              style={[styles.modalActionBtn, styles.acceptBtn]}
                            >
                              <MaterialCommunityIcons name="check" size={16} color="#FFFFFF" />
                              <Text style={[styles.actionBtnText, { color: '#FFFFFF' }]}>Accept Booking</Text>
                            </TouchableOpacity>
                          </>
                        )}
                      </View>
                    )}

                    {quickViewBooking.status === 'accepted' && (
                      <View style={styles.modalActionButtonsWrap}>
                        <TouchableOpacity
                          onPress={() => {
                            const b = quickViewBooking;
                            setQuickViewBooking(null);
                            handleRejectBooking(b);
                          }}
                          style={[styles.modalActionBtn, styles.declineBtn]}
                        >
                          <MaterialCommunityIcons name="close" size={16} color="#FF453A" />
                          <Text style={[styles.actionBtnText, { color: '#FF453A' }]}>Decline</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => {
                            const b = quickViewBooking;
                            handleStartJob(b);
                          }}
                          style={[styles.modalActionBtn, styles.startJobBtn]}
                        >
                          <MaterialCommunityIcons name="play" size={18} color="#FFFFFF" />
                          <Text style={[styles.actionBtnText, { color: '#FFFFFF' }]}>Start Job</Text>
                        </TouchableOpacity>
                      </View>
                    )}

                    {quickViewBooking.status === 'in_progress' && (
                      <View style={styles.modalActionButtonsWrap}>
                        <TouchableOpacity
                          onPress={() => {
                            const b = quickViewBooking;
                            setQuickViewBooking(null);
                            handleCancelBooking(b);
                          }}
                          style={[styles.modalActionBtn, styles.declineBtn]}
                        >
                          <MaterialCommunityIcons name="close" size={16} color="#FF453A" />
                          <Text style={[styles.actionBtnText, { color: '#FF453A' }]}>Cancel Job</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => {
                            const b = quickViewBooking;
                            handleCompleteJob(b);
                          }}
                          style={[styles.modalActionBtn, styles.completeBtn]}
                        >
                          <MaterialCommunityIcons name="check-all" size={18} color="#FFFFFF" />
                          <Text style={[styles.actionBtnText, { color: '#FFFFFF' }]}>Complete</Text>
                        </TouchableOpacity>
                      </View>
                    )}

                    {quickViewBooking.status === 'completed' && quickViewBooking.paymentStatus !== 'PAID' && (
                      <View style={{ flexDirection: 'row', gap: 10, marginBottom: 10 }}>
                        <TouchableOpacity
                          onPress={() => {
                            const b = quickViewBooking;
                            setQuickViewBooking(null);
                            handleShowQrModal(b);
                          }}
                          style={[styles.modalActionBtn, { backgroundColor: '#0084FF', flex: 1 }]}
                        >
                          <MaterialCommunityIcons name="qrcode-scan" size={16} color="#FFFFFF" />
                          <Text style={[styles.actionBtnText, { color: '#FFFFFF' }]}>Show QR</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => {
                            const b = quickViewBooking;
                            handleMarkBookingPaid(b);
                          }}
                          style={[styles.modalActionBtn, { backgroundColor: '#10B981', flex: 1.2 }]}
                        >
                          <MaterialCommunityIcons name="cash-check" size={16} color="#FFFFFF" />
                          <Text style={[styles.actionBtnText, { color: '#FFFFFF' }]}>Mark Paid</Text>
                        </TouchableOpacity>
                      </View>
                    )}

                    {(quickViewBooking.status === 'completed' || quickViewBooking.status === 'rejected' || quickViewBooking.status === 'cancelled') && (
                      <TouchableOpacity
                        onPress={() => setQuickViewBooking(null)}
                        style={[styles.modalFullBtn, { backgroundColor: activeTheme.tableHeaderBg }]}
                      >
                        <Text style={[styles.actionBtnText, { color: activeTheme.textPrimary }]}>Close</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </>
              )}
            </GlassWrapper>
          </View>
        </Modal>

        {/* MODAL: COLLECT PAYMENT VIA DYNAMIC UPI QR CODE */}
        <Modal
          animationType="fade"
          transparent={true}
          visible={qrModalBooking !== null}
          onRequestClose={() => setQrModalBooking(null)}
        >
          <View style={styles.modalOverlay}>
            <GlassWrapper
              intensity={35}
              tint={theme === 'dark' ? 'dark' : 'light'}
              style={[
                styles.quickViewModalContent,
                {
                  backgroundColor: theme === 'dark' ? 'rgba(20, 22, 26, 0.96)' : 'rgba(255, 255, 255, 0.98)',
                  borderColor: activeTheme.cardBorder,
                  maxWidth: 380,
                  alignItems: 'center',
                },
              ]}
            >
              {qrModalBooking && (() => {
                const amt = qrModalBooking.price || 0;
                const bNum = qrModalBooking.bookingNumber;
                const upiStr = `upi://pay?pa=serveasy@upi&pn=ServEasy%20Marketplace&am=${amt.toFixed(2)}&tr=${encodeURIComponent(bNum)}&tn=Booking%20Payment%20${encodeURIComponent(bNum)}&cu=INR`;
                const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(upiStr)}`;

                return (
                  <>
                    <View style={[styles.modalHeaderRow, { width: '100%', marginBottom: 12 }]}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                        <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(0, 132, 255, 0.12)', alignItems: 'center', justifyContent: 'center' }}>
                          <MaterialCommunityIcons name="qrcode-scan" size={20} color="#0084FF" />
                        </View>
                        <View>
                          <Text style={[styles.modalTitleText, { fontSize: 16, color: activeTheme.textPrimary }]}>Payment QR Code</Text>
                          <Text style={[styles.modalSubHeader, { fontSize: 11, color: activeTheme.textSecondary }]}>Ref: #{bNum}</Text>
                        </View>
                      </View>
                      <TouchableOpacity
                        onPress={() => setQrModalBooking(null)}
                        style={[styles.modalCloseCircle, { backgroundColor: activeTheme.tableHeaderBg }]}
                      >
                        <MaterialCommunityIcons name="close" size={18} color={activeTheme.textPrimary} />
                      </TouchableOpacity>
                    </View>

                    <Text style={{ fontSize: 12, color: activeTheme.textSecondary, marginBottom: 8, textAlign: 'center' }}>
                      Customer can scan using Google Pay, PhonePe, Paytm, or BHIM UPI
                    </Text>

                    <View style={{ padding: 12, backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: activeTheme.cardBorder, marginBottom: 14 }}>
                      <Image
                        source={{ uri: qrUrl }}
                        style={{ width: 200, height: 200, borderRadius: 8 }}
                        resizeMode="contain"
                      />
                    </View>

                    <View style={{ alignItems: 'center', marginBottom: 16 }}>
                      <Text style={{ fontSize: 11, color: activeTheme.textSecondary, fontWeight: '700', textTransform: 'uppercase' }}>Amount to Collect</Text>
                      <Text style={{ fontSize: 26, fontWeight: '900', color: '#10B981', marginTop: 2 }}>₹{amt.toFixed(2)}</Text>
                      <Text style={{ fontSize: 12, color: activeTheme.textSecondary, marginTop: 4 }}>Customer: {qrModalBooking.customerName || 'Verified User'}</Text>
                    </View>

                    <View style={{ flexDirection: 'row', gap: 10, width: '100%' }}>
                      <TouchableOpacity
                        onPress={() => setQrModalBooking(null)}
                        style={[styles.modalActionBtn, { backgroundColor: activeTheme.tableHeaderBg, flex: 1 }]}
                      >
                        <Text style={[styles.actionBtnText, { color: activeTheme.textSecondary }]}>Close</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => {
                          const b = qrModalBooking;
                          setQrModalBooking(null);
                          handleMarkBookingPaid(b);
                        }}
                        style={[styles.modalActionBtn, { backgroundColor: '#10B981', flex: 1.6 }]}
                      >
                        <MaterialCommunityIcons name="cash-check" size={16} color="#FFFFFF" />
                        <Text style={[styles.actionBtnText, { color: '#FFFFFF' }]}>Confirm Paid</Text>
                      </TouchableOpacity>
                    </View>
                  </>
                );
              })()}
            </GlassWrapper>
          </View>
        </Modal>

        {/* MODAL: QUICK VIEW SERVICE DETAILS */}
        <Modal
          animationType="slide"
          transparent={true}
          visible={quickViewService !== null}
          onRequestClose={() => setQuickViewService(null)}
        >
          <View style={styles.modalOverlay}>
            <GlassWrapper
              intensity={30}
              tint={theme === 'dark' ? 'dark' : 'light'}
              style={[
                styles.quickViewModalContent,
                {
                  backgroundColor: theme === 'dark' ? 'rgba(20, 22, 26, 0.95)' : 'rgba(255, 255, 255, 0.96)',
                  borderColor: activeTheme.cardBorder,
                },
              ]}
            >
              {quickViewService && (
                <>
                  <View style={styles.modalHeaderRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.modalSubHeader, { color: activeTheme.textSecondary }]}>
                        SERVICE DETAILS
                      </Text>
                      <Text style={[styles.modalTitleText, { color: activeTheme.textPrimary }]}>
                        {quickViewService.name}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => setQuickViewService(null)}
                      style={[styles.modalCloseCircle, { backgroundColor: activeTheme.tableHeaderBg }]}
                    >
                      <MaterialCommunityIcons name="close" size={20} color={activeTheme.textPrimary} />
                    </TouchableOpacity>
                  </View>

                  <ScrollView style={styles.modalScrollBody} showsVerticalScrollIndicator={false}>
                    <View style={[styles.modalStatusBanner, { backgroundColor: activeTheme.tableHeaderBg }]}>
                      <View>
                        <Text style={[styles.modalSectionLabel, { color: activeTheme.textSecondary }]}>SERVICE CATEGORY</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4, gap: 6 }}>
                          <MaterialCommunityIcons
                            name={getServiceIcon(quickViewService.name, quickViewService.subcategory)}
                            size={18}
                            color="#0084FF"
                          />
                          <Text style={{ color: activeTheme.textPrimary, fontWeight: '700', fontSize: 13 }}>
                            {quickViewService.subcategory}
                          </Text>
                        </View>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={[styles.modalSectionLabel, { color: activeTheme.textSecondary }]}>ADMIN APPROVAL</Text>
                        {(() => {
                          const qMeta = getServiceApprovalMeta(quickViewService.approvalStatus);
                          return (
                            <View style={[styles.bookingStatusBadge, { backgroundColor: qMeta.bg, borderColor: qMeta.border, borderWidth: 1, marginTop: 4 }]}>
                              <Text style={[styles.bookingStatusText, { color: qMeta.color }]}>
                                {qMeta.label.toUpperCase()}
                              </Text>
                            </View>
                          );
                        })()}
                      </View>
                    </View>

                    <View style={styles.modalSectionBox}>
                      <Text style={[styles.modalSectionTitle, { color: activeTheme.textPrimary }]}>Pricing & Duration</Text>
                      <View style={[styles.modalDetailRow, { borderBottomColor: activeTheme.cardBorder, borderBottomWidth: 1, paddingBottom: 10, marginBottom: 10 }]}>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.modalSectionLabel, { color: activeTheme.textSecondary }]}>STANDARD RATE</Text>
                          <Text style={{ fontSize: 22, fontWeight: '900', color: '#30D158', marginTop: 2 }}>
                            {quickViewService.rate}
                          </Text>
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={[styles.modalSectionLabel, { color: activeTheme.textSecondary }]}>ESTIMATED DURATION</Text>
                          <Text style={{ fontSize: 14, fontWeight: '700', color: activeTheme.textPrimary, marginTop: 4 }}>
                            {quickViewService.duration}
                          </Text>
                        </View>
                      </View>
                      <View style={styles.infoRow}>
                        <MaterialCommunityIcons name="identifier" size={16} color={activeTheme.iconColor} />
                        <Text style={[styles.infoRowText, { color: activeTheme.textPrimary }]}>
                          Service Code: <Text style={{ fontWeight: '700' }}>{quickViewService.id}</Text>
                        </Text>
                      </View>
                      <View style={styles.infoRow}>
                        <MaterialCommunityIcons name="check-decagram-outline" size={16} color="#30D158" />
                        <Text style={[styles.infoRowText, { color: activeTheme.textPrimary }]}>
                          State: <Text style={{ fontWeight: '700', color: quickViewService.isActive ? '#30D158' : '#FF453A' }}>
                            {quickViewService.isActive ? 'Available for Customer Bookings' : 'Paused / Inactive'}
                          </Text>
                        </Text>
                      </View>
                      <View style={styles.infoRow}>
                        <MaterialCommunityIcons
                          name={
                            quickViewService.serviceMode === 'online'
                              ? 'wifi'
                              : quickViewService.serviceMode === 'both'
                                ? 'map-marker-check-outline'
                                : quickViewService.serviceMode === 'doorstep'
                                  ? 'home-map-marker'
                                  : quickViewService.serviceMode === 'service_center'
                                    ? 'garage-open'
                                    : 'map-marker-radius-outline'
                          }
                          size={16}
                          color={quickViewService.serviceMode === 'doorstep' || quickViewService.serviceMode === 'both' ? '#30D158' : '#0084FF'}
                        />
                        <Text style={[styles.infoRowText, { color: activeTheme.textPrimary }]}>
                          Mode: <Text style={{ fontWeight: '700' }}>{formatServiceModeLabel(quickViewService.serviceMode)}</Text> • Range: <Text style={{ fontWeight: '700', color: '#05C279' }}>{quickViewService.serviceRangeKm || 10} km</Text>
                        </Text>
                      </View>
                      {quickViewService.vehicleTypes && quickViewService.vehicleTypes.length > 0 && (
                        <View style={styles.infoRow}>
                          <MaterialCommunityIcons name="car-multiple" size={16} color="#30D158" />
                          <Text style={[styles.infoRowText, { color: activeTheme.textPrimary }]}>
                            Vehicles: <Text style={{ fontWeight: '700' }}>{quickViewService.vehicleTypes.map((v) => v === 'Luxury' ? 'Luxury Car' : v).join(', ')}</Text>
                          </Text>
                        </View>
                      )}
                    </View>

                    {quickViewService.description ? (
                      <View style={styles.modalSectionBox}>
                        <Text style={[styles.modalSectionTitle, { color: activeTheme.textPrimary }]}>Description</Text>
                        <Text style={{ fontSize: 13, lineHeight: 19, color: activeTheme.textSecondary }}>
                          {quickViewService.description}
                        </Text>
                      </View>
                    ) : null}

                    {quickViewService.worksList && quickViewService.worksList.length > 0 ? (
                      <View style={styles.modalSectionBox}>
                        <Text style={[styles.modalSectionTitle, { color: activeTheme.textPrimary }]}>Works List / Inclusions</Text>
                        {quickViewService.worksList.map((workItem, idx) => (
                          <View key={idx} style={[styles.infoRow, { marginBottom: 4 }]}>
                            <MaterialCommunityIcons name="check-circle" size={15} color="#05C279" />
                            <Text style={[styles.infoRowText, { color: activeTheme.textPrimary }]}>{workItem}</Text>
                          </View>
                        ))}
                      </View>
                    ) : null}

                    {quickViewService.addons && quickViewService.addons.length > 0 ? (
                      <View style={styles.modalSectionBox}>
                        <Text style={[styles.modalSectionTitle, { color: activeTheme.textPrimary }]}>Additional Small Services</Text>
                        {quickViewService.addons.map((addon, idx) => (
                          <View key={idx} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 }}>
                            <Text style={{ fontSize: 13, color: activeTheme.textPrimary }}>{addon.name}</Text>
                            <Text style={{ fontSize: 13, fontWeight: '700', color: '#05C279' }}>+₹{Number(addon.price || 0).toFixed(2)}</Text>
                          </View>
                        ))}
                      </View>
                    ) : null}

                    {quickViewService.primaryImage ? (
                      <View style={styles.modalSectionBox}>
                        <Text style={[styles.modalSectionTitle, { color: activeTheme.textPrimary }]}>Service Image</Text>
                        <Image
                          source={{ uri: quickViewService.primaryImage }}
                          style={{ width: '100%', height: 150, borderRadius: 10, backgroundColor: '#1F2937' }}
                          resizeMode="cover"
                        />
                      </View>
                    ) : null}
                  </ScrollView>

                  <View style={[styles.modalActionsFooter, { borderTopColor: activeTheme.cardBorder, flexDirection: 'row', gap: 8 }]}>
                    {providerRole !== 'staff' && (
                      <>
                        <TouchableOpacity
                          onPress={() => {
                            const item = quickViewService;
                            setQuickViewService(null);
                            handleOpenEditService(item);
                          }}
                          style={[styles.modalFullBtn, { flex: 1.2, backgroundColor: '#0084FF' }]}
                        >
                          <MaterialCommunityIcons name="pencil-outline" size={15} color="#FFFFFF" />
                          <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13, marginLeft: 6 }}>Edit</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => {
                            const item = quickViewService;
                            setQuickViewService(null);
                            handleDeleteService(item);
                          }}
                          style={[styles.modalFullBtn, { flex: 1, backgroundColor: 'rgba(255, 69, 58, 0.15)', borderColor: '#FF453A', borderWidth: 1 }]}
                        >
                          <MaterialCommunityIcons name="trash-can-outline" size={15} color="#FF453A" />
                          <Text style={{ color: '#FF453A', fontWeight: '700', fontSize: 13, marginLeft: 6 }}>Delete</Text>
                        </TouchableOpacity>
                      </>
                    )}
                    <TouchableOpacity
                      onPress={() => setQuickViewService(null)}
                      style={[styles.modalFullBtn, { flex: 0.8, backgroundColor: activeTheme.tableHeaderBg }]}
                    >
                      <Text style={{ color: activeTheme.textPrimary, fontWeight: '700', fontSize: 13 }}>Close</Text>
                    </TouchableOpacity>
                  </View>
                </>
              )}
            </GlassWrapper>
          </View>
        </Modal>

        {/* MODAL: EDIT SERVICE */}
        <Modal
          animationType="fade"
          transparent={true}
          visible={editingService !== null}
          onRequestClose={() => setEditingService(null)}
        >
          <KeyboardView style={styles.modalOverlay}>
            <GlassWrapper
              intensity={25}
              tint="dark"
              style={[
                styles.modalContent,
                {
                  backgroundColor: theme === 'dark' ? 'rgba(25, 27, 30, 0.96)' : 'rgba(255, 255, 255, 0.97)',
                  borderColor: activeTheme.cardBorder,
                  maxHeight: SCREEN_HEIGHT * 0.85,
                },
              ]}
            >
              <View style={styles.modalHeaderRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.modalSubHeader, { color: activeTheme.textSecondary }]}>
                    EDIT SERVICE {editingService?.id}
                  </Text>
                  <Text style={[styles.modalTitleText, { color: activeTheme.textPrimary }]}>
                    Edit Service Details
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setEditingService(null)}
                  style={[styles.modalCloseCircle, { backgroundColor: activeTheme.tableHeaderBg }]}
                >
                  <MaterialCommunityIcons name="close" size={20} color={activeTheme.textPrimary} />
                </TouchableOpacity>
              </View>

              <ScrollView style={styles.modalScrollBody} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" nestedScrollEnabled={true}>
                <View style={styles.modalForm}>
                  {renderServiceFormFields({
                    mode: 'edit',
                    draft: editServiceDraft,
                    setDraft: setEditServiceDraft,
                    subDropdownOpen: editSubDropdownOpen,
                    onToggleSubDropdown: () => setEditSubDropdownOpen((prev) => !prev),
                    onCloseSubDropdown: () => setEditSubDropdownOpen(false),
                    modeDropdownOpen: editModeDropdownOpen,
                    onToggleModeDropdown: () => setEditModeDropdownOpen((prev) => !prev),
                    onCloseModeDropdown: () => setEditModeDropdownOpen(false),
                  })}

                  {/* Status Toggle: Active vs Paused (Disabled until Admin approves) */}
                  <Text style={[styles.modalInputLabel, { color: activeTheme.textSecondary, marginTop: 4 }]}>Service Status</Text>
                  {(editingService?.approvalStatus || 'pending').toLowerCase() !== 'approved' ? (
                    <View style={{ padding: 10, borderRadius: 8, backgroundColor: 'rgba(255, 193, 7, 0.12)', borderWidth: 1, borderColor: 'rgba(255, 193, 7, 0.35)', marginBottom: 14 }}>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: '#F59E0B' }}>
                        {((editingService?.approvalStatus || '').toLowerCase() === 'rejected')
                          ? 'Service was rejected by Admin and cannot go live.'
                          : 'Waiting for Admin approval before this service can be made Active.'}
                      </Text>
                    </View>
                  ) : (
                    <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
                      <TouchableOpacity
                        onPress={() => setEditServiceIsActive(true)}
                        style={{
                          flex: 1,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'center',
                          paddingVertical: 8,
                          borderRadius: 8,
                          backgroundColor: editServiceIsActive ? 'rgba(48, 209, 88, 0.15)' : activeTheme.tableHeaderBg,
                          borderWidth: 1,
                          borderColor: editServiceIsActive ? '#30D158' : activeTheme.cardBorder,
                          gap: 6,
                        }}
                      >
                        <MaterialCommunityIcons
                          name="check-circle"
                          size={15}
                          color={editServiceIsActive ? '#30D158' : activeTheme.textSecondary}
                        />
                        <Text style={{ fontSize: 12, fontWeight: '700', color: editServiceIsActive ? '#30D158' : activeTheme.textSecondary }}>
                          Active
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => setEditServiceIsActive(false)}
                        style={{
                          flex: 1,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'center',
                          paddingVertical: 8,
                          borderRadius: 8,
                          backgroundColor: !editServiceIsActive ? 'rgba(255, 69, 58, 0.15)' : activeTheme.tableHeaderBg,
                          borderWidth: 1,
                          borderColor: !editServiceIsActive ? '#FF453A' : activeTheme.cardBorder,
                          gap: 6,
                        }}
                      >
                        <MaterialCommunityIcons
                          name="pause-circle"
                          size={15}
                          color={!editServiceIsActive ? '#FF453A' : activeTheme.textSecondary}
                        />
                        <Text style={{ fontSize: 12, fontWeight: '700', color: !editServiceIsActive ? '#FF453A' : activeTheme.textSecondary }}>
                          Paused
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              </ScrollView>

              <View style={[styles.modalActions, { marginTop: 10 }]}>
                <TouchableOpacity
                  onPress={handleSaveEditService}
                  disabled={isSavingService}
                  style={[styles.modalBtn, styles.modalSubmitBtn, { backgroundColor: '#0084FF', opacity: isSavingService ? 0.7 : 1 }]}
                >
                  <Text style={[styles.modalBtnText, { color: '#FFFFFF' }]}>{isSavingService ? 'Saving...' : 'Save Changes'}</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    if (editingService) {
                      const targetItem = editingService;
                      setEditingService(null);
                      handleDeleteService(targetItem);
                    }
                  }}
                  style={[styles.modalBtn, { backgroundColor: 'rgba(255, 69, 58, 0.15)', borderColor: '#FF453A', borderWidth: 1 }]}
                >
                  <MaterialCommunityIcons name="trash-can-outline" size={15} color="#FF453A" />
                  <Text style={[styles.modalBtnText, { color: '#FF453A', marginLeft: 4 }]}>Delete</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setEditingService(null)}
                  style={[styles.modalBtn, styles.modalCancelBtn]}
                >
                  <Text style={[styles.modalBtnText, { color: activeTheme.textSecondary }]}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </GlassWrapper>
          </KeyboardView>
        </Modal>

        {/* MODAL 4: ADD SERVICE */}
        <Modal
          animationType="fade"
          transparent={true}
          visible={addServiceModalVisible}
          onRequestClose={() => {
            setAddSubDropdownOpen(false);
            setAddModeDropdownOpen(false);
            setAddServiceModalVisible(false);
          }}
        >
          <KeyboardView style={styles.modalOverlay}>
            <GlassWrapper
              intensity={25}
              tint="dark"
              style={[
                styles.modalContent,
                {
                  backgroundColor: theme === 'dark' ? 'rgba(25, 27, 30, 0.9)' : 'rgba(255, 255, 255, 0.95)',
                  borderColor: activeTheme.cardBorder,
                  maxHeight: SCREEN_HEIGHT * 0.88,
                },
              ]}
            >
              <Text style={[styles.modalTitle, { color: activeTheme.textPrimary }]}>Add New Service</Text>

              <ScrollView style={styles.modalScrollBody} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" nestedScrollEnabled={true}>
                <View style={styles.modalForm}>
                  {renderServiceFormFields({
                    mode: 'add',
                    draft: addServiceDraft,
                    setDraft: setAddServiceDraft,
                    subDropdownOpen: addSubDropdownOpen,
                    onToggleSubDropdown: () => setAddSubDropdownOpen((prev) => !prev),
                    onCloseSubDropdown: () => setAddSubDropdownOpen(false),
                    modeDropdownOpen: addModeDropdownOpen,
                    onToggleModeDropdown: () => setAddModeDropdownOpen((prev) => !prev),
                    onCloseModeDropdown: () => setAddModeDropdownOpen(false),
                  })}

                  <View style={styles.modalActions}>
                    <TouchableOpacity
                      onPress={handleAddService}
                      disabled={isSavingService}
                      style={[styles.modalBtn, styles.modalSubmitBtn, { backgroundColor: activeTheme.accentBtnBg, opacity: isSavingService ? 0.7 : 1 }]}
                    >
                      <Text style={[styles.modalBtnText, { color: activeTheme.accentBtnText }]}>
                        {isSavingService ? 'Saving...' : 'Create Service'}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => {
                        setAddSubDropdownOpen(false);
                        setAddModeDropdownOpen(false);
                        setAddServiceModalVisible(false);
                      }}
                      style={[styles.modalBtn, styles.modalCancelBtn]}
                    >
                      <Text style={[styles.modalBtnText, { color: activeTheme.textSecondary }]}>Cancel</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </ScrollView>
            </GlassWrapper>
          </KeyboardView>
        </Modal>

        {/* MODAL 5: REGISTER COMPANY */}
        <Modal
          animationType="fade"
          transparent={true}
          visible={companyModalVisible}
          onRequestClose={() => setCompanyModalVisible(false)}
        >
          <KeyboardView style={styles.modalOverlay}>
            <GlassWrapper
              intensity={25}
              tint="dark"
              style={[
                styles.modalContent,
                {
                  backgroundColor: theme === 'dark' ? 'rgba(25, 27, 30, 0.95)' : 'rgba(255, 255, 255, 0.98)',
                  borderColor: activeTheme.cardBorder,
                },
              ]}
            >
              <View style={styles.modalTitleRow}>
                <MaterialCommunityIcons
                  name={companyModalBadge === 'shop' ? 'storefront-outline' : 'office-building'}
                  size={20}
                  color="#05c279"
                />
                <Text style={[styles.modalTitle, { color: activeTheme.textPrimary, marginLeft: 8 }]}>
                  {companyModalBadge === 'shop' ? 'Register as a Shop' : 'Register Company Name'}
                </Text>
              </View>
              <Text style={[styles.modalSubDesc, { color: activeTheme.textSecondary, marginBottom: 14 }]}>
                {companyModalBadge === 'shop'
                  ? 'Registering a shop converts your account to a Shop Owner and unlocks multi-branch and staff management.'
                  : 'Registering a company name converts your account to a Company Provider and unlocks multi-branch management.'}
              </Text>

              <ScrollView style={styles.modalScrollBody} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" bounces={false}>
              <View style={styles.modalForm}>
                <Text style={[styles.modalInputLabel, { color: activeTheme.textSecondary }]}>Business Type</Text>
                <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
                  <TouchableOpacity
                    onPress={() => setCompanyModalBadge('shop')}
                    style={[
                      styles.genderPillBtn,
                      {
                        flex: 1,
                        alignItems: 'center',
                        backgroundColor: companyModalBadge === 'shop' ? '#05c279' : activeTheme.tableHeaderBg,
                        borderColor: companyModalBadge === 'shop' ? '#05c279' : activeTheme.cardBorder,
                      },
                    ]}
                  >
                    <Text style={{ color: companyModalBadge === 'shop' ? '#FFFFFF' : activeTheme.textPrimary, fontWeight: '700', fontSize: 12 }}>
                      🏪 Shop
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => setCompanyModalBadge('company')}
                    style={[
                      styles.genderPillBtn,
                      {
                        flex: 1,
                        alignItems: 'center',
                        backgroundColor: companyModalBadge === 'company' ? '#05c279' : activeTheme.tableHeaderBg,
                        borderColor: companyModalBadge === 'company' ? '#05c279' : activeTheme.cardBorder,
                      },
                    ]}
                  >
                    <Text style={{ color: companyModalBadge === 'company' ? '#FFFFFF' : activeTheme.textPrimary, fontWeight: '700', fontSize: 12 }}>
                      🏢 Company
                    </Text>
                  </TouchableOpacity>
                </View>

                <Text style={[styles.modalInputLabel, { color: activeTheme.textSecondary }]}>
                  {companyModalBadge === 'shop' ? 'Shop Name *' : 'Company / Business Name *'}
                </Text>
                <TextInput
                  style={[styles.modalInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder }]}
                  placeholder={companyModalBadge === 'shop' ? 'e.g. Apex Auto Detailing Shop' : 'e.g. Apex Detailing Hub Pvt Ltd'}
                  placeholderTextColor={activeTheme.textSecondary}
                  value={newCompanyName}
                  onChangeText={setNewCompanyName}
                />

                <View style={styles.modalActions}>
                  <TouchableOpacity
                    onPress={handleRegisterCompany}
                    disabled={isRegisteringCompany}
                    style={[styles.modalBtn, styles.modalSubmitBtn, { backgroundColor: '#05c279' }]}
                  >
                    {isRegisteringCompany ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text style={[styles.modalBtnText, { color: '#FFFFFF' }]}>
                        {companyModalBadge === 'shop' ? 'Register Shop' : 'Register Company'}
                      </Text>
                    )}
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => setCompanyModalVisible(false)}
                    style={[styles.modalBtn, styles.modalCancelBtn]}
                  >
                    <Text style={[styles.modalBtnText, { color: activeTheme.textSecondary }]}>Cancel</Text>
                  </TouchableOpacity>
                </View>
              </View>
              </ScrollView>
            </GlassWrapper>
          </KeyboardView>
        </Modal>

        {/* MODAL 6: ADD BRANCH */}
        <Modal
          animationType="fade"
          transparent={true}
          visible={branchModalVisible}
          onRequestClose={() => setBranchModalVisible(false)}
        >
          <KeyboardView style={styles.modalOverlay}>
            <GlassWrapper
              intensity={25}
              tint="dark"
              style={[
                styles.modalContent,
                {
                  backgroundColor: theme === 'dark' ? 'rgba(25, 27, 30, 0.95)' : 'rgba(255, 255, 255, 0.98)',
                  borderColor: activeTheme.cardBorder,
                },
              ]}
            >
              <View style={styles.modalTitleRow}>
                <MaterialCommunityIcons name="source-branch" size={20} color="#05c279" />
                <Text style={[styles.modalTitle, { color: activeTheme.textPrimary, marginLeft: 8 }]}>
                  Add Branch Location
                </Text>
              </View>

              <ScrollView style={{ maxHeight: 380 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                <View style={styles.modalForm}>
                  <Text style={[styles.modalInputLabel, { color: activeTheme.textSecondary }]}>Branch Name *</Text>
                  <TextInput
                    style={[styles.modalInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder }]}
                    placeholder="e.g. Salt Lake Sector V Branch"
                    placeholderTextColor={activeTheme.textSecondary}
                    value={newBranchName}
                    onChangeText={setNewBranchName}
                  />

                  <Text style={[styles.modalInputLabel, { color: activeTheme.textSecondary }]}>Branch Phone</Text>
                  <TextInput
                    style={[styles.modalInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder }]}
                    placeholder="+91 XXXXX XXXXX"
                    keyboardType="phone-pad"
                    placeholderTextColor={activeTheme.textSecondary}
                    value={newBranchPhone}
                    onChangeText={setNewBranchPhone}
                  />

                  <TouchableOpacity
                    onPress={handlePinBranchLocation}
                    disabled={isLocatingBranch}
                    style={[styles.singlePinLocationBtn, { marginVertical: 8, paddingVertical: 8 }]}
                    activeOpacity={0.8}
                  >
                    {isLocatingBranch ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <MaterialCommunityIcons name="crosshairs-gps" size={14} color="#FFFFFF" />
                    )}
                    <Text style={[styles.singlePinLocationBtnText, { fontSize: 12 }]}>
                      {isLocatingBranch ? 'Locating Branch...' : 'Pin Current Branch Location'}
                    </Text>
                  </TouchableOpacity>

                  <Text style={[styles.modalInputLabel, { color: activeTheme.textSecondary }]}>Branch Address *</Text>
                  <TextInput
                    style={[styles.modalInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder }]}
                    placeholder="Full street address..."
                    placeholderTextColor={activeTheme.textSecondary}
                    value={newBranchAddress}
                    onChangeText={setNewBranchAddress}
                  />

                  <Text style={[styles.modalInputLabel, { color: activeTheme.textSecondary }]}>Landmark</Text>
                  <TextInput
                    style={[styles.modalInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder }]}
                    placeholder="Nearby landmark..."
                    placeholderTextColor={activeTheme.textSecondary}
                    value={newBranchLandmark}
                    onChangeText={setNewBranchLandmark}
                  />

                  <Text style={[styles.modalInputLabel, { color: activeTheme.textSecondary }]}>Pincode</Text>
                  <TextInput
                    style={[styles.modalInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder }]}
                    placeholder="6-digit pincode"
                    keyboardType="numeric"
                    placeholderTextColor={activeTheme.textSecondary}
                    value={newBranchPincode}
                    onChangeText={setNewBranchPincode}
                  />
                </View>
              </ScrollView>

              <View style={styles.modalActions}>
                <TouchableOpacity
                  onPress={handleAddBranch}
                  disabled={isAddingBranch}
                  style={[styles.modalBtn, styles.modalSubmitBtn, { backgroundColor: '#05c279' }]}
                >
                  {isAddingBranch ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={[styles.modalBtnText, { color: '#FFFFFF' }]}>Add Branch</Text>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setBranchModalVisible(false)}
                  style={[styles.modalBtn, styles.modalCancelBtn]}
                >
                  <Text style={[styles.modalBtnText, { color: activeTheme.textSecondary }]}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </GlassWrapper>
          </KeyboardView>
        </Modal>

        {/* ─── STYLISH CUSTOM ALERT / CONFIRMATION MODAL ─── */}
        <Modal
          animationType="fade"
          transparent={true}
          visible={customAlert !== null}
          onRequestClose={() => setCustomAlert(null)}
        >
          <View style={styles.alertModalOverlay}>
            <GlassWrapper
              intensity={35}
              tint={theme === 'dark' ? 'dark' : 'light'}
              style={[
                styles.stylishAlertCard,
                {
                  backgroundColor: theme === 'dark' ? 'rgba(18, 20, 26, 0.96)' : 'rgba(255, 255, 255, 0.98)',
                  borderColor: activeTheme.cardBorder,
                },
              ]}
            >
              {customAlert && (
                <View style={styles.stylishAlertBody}>
                  {/* Glowing Top Icon Container */}
                  <View
                    style={[
                      styles.stylishAlertIconWrap,
                      {
                        backgroundColor:
                          customAlert.type === 'start'
                            ? 'rgba(0, 132, 255, 0.14)'
                            : customAlert.type === 'success'
                            ? 'rgba(48, 209, 88, 0.14)'
                            : customAlert.type === 'danger'
                            ? 'rgba(255, 69, 58, 0.14)'
                            : customAlert.type === 'warning'
                            ? 'rgba(255, 149, 0, 0.14)'
                            : 'rgba(0, 132, 255, 0.12)',
                        borderColor:
                          customAlert.type === 'start'
                            ? 'rgba(0, 132, 255, 0.35)'
                            : customAlert.type === 'success'
                            ? 'rgba(48, 209, 88, 0.35)'
                            : customAlert.type === 'danger'
                            ? 'rgba(255, 69, 58, 0.35)'
                            : customAlert.type === 'warning'
                            ? 'rgba(255, 149, 0, 0.35)'
                            : 'rgba(0, 132, 255, 0.3)',
                      },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name={customAlert.icon as any}
                      size={28}
                      color={customAlert.iconColor}
                    />
                  </View>

                  {/* Title */}
                  <Text style={[styles.stylishAlertTitle, { color: activeTheme.textPrimary }]}>
                    {customAlert.title}
                  </Text>

                  {/* Message */}
                  {customAlert.message ? (
                    <Text style={[styles.stylishAlertMessage, { color: activeTheme.textSecondary }]}>
                      {customAlert.message}
                    </Text>
                  ) : null}

                  {/* Actions */}
                  <View
                    style={[
                      styles.stylishAlertActionsRow,
                      customAlert.buttons.length === 1 && { justifyContent: 'center' },
                    ]}
                  >
                    {customAlert.buttons.map((btn, idx) => {
                      const isCancel = btn.style === 'cancel' || btn.text?.toLowerCase() === 'cancel';
                      const isDestructive =
                        btn.style === 'destructive' ||
                        btn.text?.toLowerCase().includes('delete') ||
                        btn.text?.toLowerCase().includes('decline') ||
                        btn.text?.toLowerCase().includes('reject');
                      const isPrimary = !isCancel && !isDestructive;

                      return (
                        <TouchableOpacity
                          key={idx}
                          activeOpacity={0.8}
                          onPress={() => {
                            const action = btn.onPress;
                            setCustomAlert(null);
                            if (action) {
                              action();
                            }
                          }}
                          style={[
                            styles.stylishAlertBtn,
                            isCancel && [
                              styles.stylishAlertCancelBtn,
                              {
                                backgroundColor: activeTheme.tableHeaderBg,
                                borderColor: activeTheme.cardBorder,
                              },
                            ],
                            isDestructive && [
                              styles.stylishAlertDestructiveBtn,
                              { backgroundColor: '#FF453A' },
                            ],
                            isPrimary && [
                              styles.stylishAlertPrimaryBtn,
                              {
                                backgroundColor:
                                  customAlert.type === 'success'
                                    ? '#30D158'
                                    : customAlert.type === 'start'
                                    ? '#0084FF'
                                    : '#0084FF',
                              },
                            ],
                            customAlert.buttons.length === 1 && { flex: 1, maxWidth: '100%' },
                          ]}
                        >
                          {isDestructive && (
                            <MaterialCommunityIcons
                              name="trash-can-outline"
                              size={16}
                              color="#FFFFFF"
                              style={{ marginRight: 6 }}
                            />
                          )}
                          {customAlert.type === 'start' && !isCancel && (
                            <MaterialCommunityIcons
                              name="play"
                              size={16}
                              color="#FFFFFF"
                              style={{ marginRight: 6 }}
                            />
                          )}
                          {customAlert.type === 'success' && !isCancel && (
                            <MaterialCommunityIcons
                              name="check"
                              size={16}
                              color="#FFFFFF"
                              style={{ marginRight: 6 }}
                            />
                          )}
                          <Text
                            style={[
                              styles.stylishAlertBtnText,
                              isCancel && { color: activeTheme.textSecondary },
                              (isDestructive || isPrimary) && { color: '#FFFFFF', fontWeight: '800' },
                            ]}
                          >
                            {btn.text}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}
            </GlassWrapper>
          </View>
        </Modal>

        {/* LIVE BOOKING RINGTONE & NOTIFICATION SETTINGS MODAL */}
        <RingtoneSettingsModal
          visible={ringtoneSettingsModalVisible}
          onClose={() => setRingtoneSettingsModalVisible(false)}
          theme={theme}
        />

        {/* BOTTOM SLIDE SHEET: CONFIRM GO OFF DUTY */}
        <Modal
          animationType="none"
          transparent={true}
          statusBarTranslucent={true}
          visible={offDutySheetVisible}
          onRequestClose={() => closeOffDutySheet()}
        >
          <View style={styles.bottomSheetRoot}>
            <Animated.View
              style={[
                styles.bottomSheetBackdrop,
                { opacity: offDutyBackdropAnim },
              ]}
            >
              <TouchableOpacity
                style={StyleSheet.absoluteFill}
                activeOpacity={1}
                onPress={() => closeOffDutySheet()}
              />
            </Animated.View>

            <Animated.View
              style={[
                styles.bottomSheetCard,
                {
                  backgroundColor: theme === 'dark' ? '#13161E' : '#FFFFFF',
                  borderColor: theme === 'dark' ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.10)',
                  paddingBottom: Math.max(insets.bottom, 16) + 12,
                  transform: [{ translateY: offDutySheetAnim }],
                },
              ]}
            >
              <View
                style={[
                  styles.bottomSheetHandle,
                  { backgroundColor: theme === 'dark' ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.18)' },
                ]}
              />

              <View style={styles.offDutyIconBadge}>
                <MaterialCommunityIcons name="power-standby" size={28} color="#FF453A" />
              </View>

              <Text style={[styles.offDutySheetTitle, { color: activeTheme.textPrimary }]}>
                Go Offline?
              </Text>

              <Text style={[styles.offDutySheetBody, { color: activeTheme.textSecondary }]}>
                Are you sure you want to go offline? You won’t receive live booking ringtones or instant job alerts while offline.
              </Text>

              {activeInProgressJob && (
                <View
                  style={[
                    styles.offDutyWarningPill,
                    {
                      backgroundColor: 'rgba(245, 158, 11, 0.12)',
                      borderColor: 'rgba(245, 158, 11, 0.35)',
                    },
                  ]}
                >
                  <MaterialCommunityIcons name="alert-circle-outline" size={16} color="#F59E0B" />
                  <Text style={styles.offDutyWarningText}>
                    Active job #{activeInProgressJob.bookingNumber} is still in progress.
                  </Text>
                </View>
              )}

              <View style={styles.offDutyActionsRow}>
                <TouchableOpacity
                  onPress={() => closeOffDutySheet()}
                  activeOpacity={0.8}
                  style={[
                    styles.offDutyStayBtn,
                    {
                      backgroundColor: activeTheme.tableHeaderBg,
                      borderColor: activeTheme.cardBorder,
                    },
                  ]}
                >
                  <Text style={[styles.offDutyStayBtnText, { color: activeTheme.textPrimary }]}>
                    Stay Online
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={confirmGoOffDuty}
                  activeOpacity={0.85}
                  style={styles.offDutyConfirmBtn}
                >
                  <MaterialCommunityIcons name="power" size={17} color="#FFFFFF" />
                  <Text style={styles.offDutyConfirmBtnText}>Yes, Go Offline</Text>
                </TouchableOpacity>
              </View>
            </Animated.View>
          </View>
        </Modal>

        {/* Modern & Gorgeous Avatar Picker Bottom Sheet */}
        <Modal
          animationType="slide"
          transparent={true}
          statusBarTranslucent={true}
          visible={avatarPickerModalVisible}
          onRequestClose={() => setAvatarPickerModalVisible(false)}
        >
          <View style={styles.bottomSheetRoot}>
            <TouchableOpacity
              style={styles.bottomSheetBackdrop}
              activeOpacity={1}
              onPress={() => setAvatarPickerModalVisible(false)}
            />

            <View
              style={[
                styles.bottomSheetCard,
                {
                  backgroundColor: theme === 'dark' ? '#11141C' : '#FFFFFF',
                  borderColor: theme === 'dark' ? 'rgba(255, 255, 255, 0.12)' : 'rgba(15, 23, 42, 0.08)',
                  paddingBottom: Math.max(insets.bottom, 16) + 16,
                  width: '100%',
                },
              ]}
            >
              {/* Drag Handle Indicator */}
              <View
                style={[
                  styles.bottomSheetHandle,
                  { backgroundColor: theme === 'dark' ? 'rgba(255, 255, 255, 0.25)' : 'rgba(15, 23, 42, 0.2)' },
                ]}
              />

              {/* Header Icon & Title */}
              <View
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 28,
                  backgroundColor: theme === 'dark' ? 'rgba(5, 194, 121, 0.15)' : 'rgba(5, 194, 121, 0.12)',
                  borderWidth: 1,
                  borderColor: 'rgba(5, 194, 121, 0.35)',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: 12,
                }}
              >
                <MaterialCommunityIcons name="camera-iris" size={28} color="#05c279" />
              </View>

              <Text style={{ fontSize: 20, fontWeight: '800', color: activeTheme.textPrimary, marginBottom: 6, textAlign: 'center' }}>
                Profile Photo
              </Text>
              <Text style={{ fontSize: 13, color: activeTheme.textSecondary, textAlign: 'center', marginBottom: 22, paddingHorizontal: 16 }}>
                Choose an option to update your profile photo. ScalePixel will optimize it automatically in the background.
              </Text>

              {/* Action 1: Take Photo */}
              <TouchableOpacity
                style={{
                  width: '100%',
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingVertical: 14,
                  paddingHorizontal: 16,
                  borderRadius: 16,
                  backgroundColor: theme === 'dark' ? 'rgba(255, 255, 255, 0.05)' : 'rgba(15, 23, 42, 0.04)',
                  borderWidth: 1,
                  borderColor: theme === 'dark' ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.06)',
                  marginBottom: 10,
                }}
                activeOpacity={0.7}
                onPress={() => {
                  setAvatarPickerModalVisible(false);
                  setTimeout(() => handlePickAndUploadAvatar('camera'), 200);
                }}
              >
                <View
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    backgroundColor: 'rgba(0, 229, 255, 0.12)',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginRight: 14,
                  }}
                >
                  <MaterialCommunityIcons name="camera" size={22} color="#00E5FF" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 15, fontWeight: '700', color: activeTheme.textPrimary, marginBottom: 2 }}>
                    Take Photo
                  </Text>
                  <Text style={{ fontSize: 12, color: activeTheme.textSecondary }}>
                    Capture a new picture with camera
                  </Text>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={22} color={activeTheme.textSecondary} />
              </TouchableOpacity>

              {/* Action 2: Choose from Gallery */}
              <TouchableOpacity
                style={{
                  width: '100%',
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingVertical: 14,
                  paddingHorizontal: 16,
                  borderRadius: 16,
                  backgroundColor: theme === 'dark' ? 'rgba(255, 255, 255, 0.05)' : 'rgba(15, 23, 42, 0.04)',
                  borderWidth: 1,
                  borderColor: theme === 'dark' ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.06)',
                  marginBottom: 16,
                }}
                activeOpacity={0.7}
                onPress={() => {
                  setAvatarPickerModalVisible(false);
                  setTimeout(() => handlePickAndUploadAvatar('gallery'), 200);
                }}
              >
                <View
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    backgroundColor: 'rgba(5, 194, 121, 0.14)',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginRight: 14,
                  }}
                >
                  <MaterialCommunityIcons name="image-multiple" size={22} color="#05c279" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 15, fontWeight: '700', color: activeTheme.textPrimary, marginBottom: 2 }}>
                    Choose from Gallery
                  </Text>
                  <Text style={{ fontSize: 12, color: activeTheme.textSecondary }}>
                    Select an existing photo from gallery
                  </Text>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={22} color={activeTheme.textSecondary} />
              </TouchableOpacity>

              {/* Cancel Button */}
              <TouchableOpacity
                style={{
                  width: '100%',
                  paddingVertical: 14,
                  borderRadius: 14,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: theme === 'dark' ? 'rgba(255, 255, 255, 0.06)' : 'rgba(15, 23, 42, 0.06)',
                }}
                activeOpacity={0.7}
                onPress={() => setAvatarPickerModalVisible(false)}
              >
                <Text style={{ fontSize: 14, fontWeight: '700', color: activeTheme.textPrimary }}>
                  Cancel
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* ─── 1. Phone Verification Modal ────────────────────────────────────── */}
        <Modal
          animationType="slide"
          transparent={true}
          statusBarTranslucent={true}
          visible={phoneModalVisible}
          onRequestClose={() => setPhoneModalVisible(false)}
        >
          <KeyboardView style={styles.bottomSheetRoot}>
            <TouchableOpacity
              style={styles.bottomSheetBackdrop}
              activeOpacity={1}
              onPress={() => setPhoneModalVisible(false)}
            />
            <View
              style={[
                styles.bottomSheetCard,
                {
                  backgroundColor: theme === 'dark' ? '#11141C' : '#FFFFFF',
                  borderColor: theme === 'dark' ? 'rgba(255, 255, 255, 0.12)' : 'rgba(15, 23, 42, 0.08)',
                  paddingBottom: Math.max(insets.bottom, 16) + 16,
                  maxHeight: SCREEN_HEIGHT * 0.85,
                  width: '100%',
                },
              ]}
            >
              <View style={[styles.bottomSheetHandle, { backgroundColor: theme === 'dark' ? 'rgba(255, 255, 255, 0.25)' : 'rgba(15, 23, 42, 0.2)' }]} />
              <ScrollView showsVerticalScrollIndicator={false} style={{ width: '100%' }} keyboardShouldPersistTaps="handled">
                <View style={{ alignItems: 'center', marginBottom: 16 }}>
                  <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(48,209,88,0.15)', borderWidth: 1, borderColor: '#30D158', alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}>
                    <MaterialCommunityIcons name="phone-check" size={26} color="#30D158" />
                  </View>
                  <Text style={{ fontSize: 19, fontWeight: '800', color: activeTheme.textPrimary, textAlign: 'center' }}>
                    Phone Verification (20%)
                  </Text>
                  <Text style={{ fontSize: 12, color: activeTheme.textSecondary, textAlign: 'center', marginTop: 4 }}>
                    Manage your primary contact and alternative emergency number.
                  </Text>
                </View>

                {/* Primary Phone Input */}
                <View style={{ marginBottom: 14 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: activeTheme.textPrimary }}>
                      Primary Phone Number:
                    </Text>
                    <View style={{ backgroundColor: 'rgba(48,209,88,0.15)', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 }}>
                      <Text style={{ fontSize: 11, fontWeight: '700', color: '#30D158' }}>Default Account</Text>
                    </View>
                  </View>
                  <TextInput
                    style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                    value={formPhone}
                    onChangeText={setFormPhone}
                    placeholder="e.g. 9876543210"
                    placeholderTextColor={activeTheme.textSecondary}
                    keyboardType="phone-pad"
                  />
                  <Text style={{ fontSize: 11, color: activeTheme.textSecondary, marginTop: 4 }}>
                    Used for login, instant customer bookings, and emergency alerts.
                  </Text>
                </View>

                {/* Alternative Phone Input */}
                <View style={{ marginBottom: 20 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: activeTheme.textPrimary }}>
                      Alternative Phone Number:
                    </Text>
                    <View style={{ backgroundColor: 'rgba(0,132,255,0.15)', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 }}>
                      <Text style={{ fontSize: 11, fontWeight: '700', color: '#0084FF' }}>Secondary Contact</Text>
                    </View>
                  </View>
                  <TextInput
                    style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                    value={formAltPhone}
                    onChangeText={setFormAltPhone}
                    placeholder="Enter secondary contact number"
                    placeholderTextColor={activeTheme.textSecondary}
                    keyboardType="phone-pad"
                  />
                  <Text style={{ fontSize: 11, color: activeTheme.textSecondary, marginTop: 4 }}>
                    Stored in provider profile for backup customer communications.
                  </Text>
                </View>

                {/* Action Buttons */}
                <TouchableOpacity
                  style={{ width: '100%', paddingVertical: 14, borderRadius: 14, backgroundColor: '#05c279', alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}
                  activeOpacity={0.8}
                  onPress={async () => {
                    await handleSaveProfile();
                    setPhoneModalVisible(false);
                  }}
                  disabled={isSavingProfile}
                >
                  {isSavingProfile ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={{ fontSize: 15, fontWeight: '700', color: '#FFFFFF' }}>Save Phone Details</Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={{ width: '100%', paddingVertical: 12, borderRadius: 14, backgroundColor: theme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.06)', alignItems: 'center' }}
                  activeOpacity={0.7}
                  onPress={() => setPhoneModalVisible(false)}
                >
                  <Text style={{ fontSize: 14, fontWeight: '700', color: activeTheme.textPrimary }}>Close</Text>
                </TouchableOpacity>
              </ScrollView>
            </View>
          </KeyboardView>
        </Modal>

        {/* ─── 2. Email Verification Modal ────────────────────────────────────── */}
        <Modal
          animationType="slide"
          transparent={true}
          statusBarTranslucent={true}
          visible={emailModalVisible}
          onRequestClose={() => setEmailModalVisible(false)}
        >
          <View style={styles.bottomSheetRoot}>
            <TouchableOpacity
              style={styles.bottomSheetBackdrop}
              activeOpacity={1}
              onPress={() => setEmailModalVisible(false)}
            />
            <View
              style={[
                styles.bottomSheetCard,
                {
                  backgroundColor: theme === 'dark' ? '#11141C' : '#FFFFFF',
                  borderColor: theme === 'dark' ? 'rgba(255, 255, 255, 0.12)' : 'rgba(15, 23, 42, 0.08)',
                  paddingBottom: Math.max(insets.bottom, 16) + 16,
                  width: '100%',
                },
              ]}
            >
              <View style={[styles.bottomSheetHandle, { backgroundColor: theme === 'dark' ? 'rgba(255, 255, 255, 0.25)' : 'rgba(15, 23, 42, 0.2)' }]} />
              <View style={{ alignItems: 'center', marginBottom: 16 }}>
                <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(0,132,255,0.15)', borderWidth: 1, borderColor: '#0084FF', alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}>
                  <MaterialCommunityIcons name="email-check-outline" size={26} color="#0084FF" />
                </View>
                <Text style={{ fontSize: 19, fontWeight: '800', color: activeTheme.textPrimary, textAlign: 'center' }}>
                  Email Verification (20%)
                </Text>
                <Text style={{ fontSize: 12, color: activeTheme.textSecondary, textAlign: 'center', marginTop: 4 }}>
                  Verified email for official receipts, bookings, and statements.
                </Text>
              </View>

              <View style={{ width: '100%', padding: 14, borderRadius: 14, backgroundColor: activeTheme.tableHeaderBg, borderWidth: 1, borderColor: activeTheme.cardBorder, marginBottom: 16 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                  <Text style={{ fontSize: 12, color: activeTheme.textSecondary }}>Registered Address</Text>
                  <View style={{ backgroundColor: 'rgba(48,209,88,0.15)', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 }}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#30D158' }}>OTP Verified ✅</Text>
                  </View>
                </View>
                <Text style={{ fontSize: 15, fontWeight: '700', color: activeTheme.textPrimary }}>
                  {formEmail || 'No Email Registered'}
                </Text>
              </View>

              <Text style={{ fontSize: 12, color: activeTheme.textSecondary, textAlign: 'center', marginBottom: 20, paddingHorizontal: 10, lineHeight: 18 }}>
                Every service completion report, weekly earnings payout invoice, and admin compliance notice is delivered to this address.
              </Text>

              <TouchableOpacity
                style={{ width: '100%', paddingVertical: 14, borderRadius: 14, backgroundColor: '#05c279', alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}
                activeOpacity={0.8}
                onPress={() => setEmailModalVisible(false)}
              >
                <Text style={{ fontSize: 15, fontWeight: '700', color: '#FFFFFF' }}>Understood</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* ─── 3. Address & Map Pinning Modal ─────────────────────────────────── */}
        <Modal
          animationType="slide"
          transparent={true}
          statusBarTranslucent={true}
          visible={addressModalVisible}
          onRequestClose={() => setAddressModalVisible(false)}
        >
          <KeyboardView style={styles.bottomSheetRoot}>
            <TouchableOpacity
              style={styles.bottomSheetBackdrop}
              activeOpacity={1}
              onPress={() => setAddressModalVisible(false)}
            />
            <View
              style={[
                styles.bottomSheetCard,
                {
                  backgroundColor: theme === 'dark' ? '#11141C' : '#FFFFFF',
                  borderColor: theme === 'dark' ? 'rgba(255, 255, 255, 0.12)' : 'rgba(15, 23, 42, 0.08)',
                  paddingBottom: Math.max(insets.bottom, 16) + 16,
                  maxHeight: SCREEN_HEIGHT * 0.85,
                  width: '100%',
                },
              ]}
            >
              <View style={[styles.bottomSheetHandle, { backgroundColor: theme === 'dark' ? 'rgba(255, 255, 255, 0.25)' : 'rgba(15, 23, 42, 0.2)' }]} />
              <ScrollView showsVerticalScrollIndicator={false} style={{ width: '100%' }} keyboardShouldPersistTaps="handled">
                <View style={{ alignItems: 'center', marginBottom: 16 }}>
                  <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(255,149,0,0.15)', borderWidth: 1, borderColor: '#FF9500', alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}>
                    <MaterialCommunityIcons name="map-marker-radius" size={26} color="#FF9500" />
                  </View>
                  <Text style={{ fontSize: 19, fontWeight: '800', color: activeTheme.textPrimary, textAlign: 'center' }}>
                    Address Details (20%)
                  </Text>
                  <Text style={{ fontSize: 12, color: activeTheme.textSecondary, textAlign: 'center', marginTop: 4 }}>
                    Define your default workshop base and secondary service locations.
                  </Text>
                </View>

                {/* Default Address */}
                <View style={{ marginBottom: 12 }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: activeTheme.textPrimary, marginBottom: 4 }}>
                    Default / Workshop Address:
                  </Text>
                  <TextInput
                    style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg, minHeight: 46 }]}
                    value={formAddress}
                    onChangeText={setFormAddress}
                    placeholder="Enter default workshop or doorstep base address"
                    placeholderTextColor={activeTheme.textSecondary}
                    multiline
                  />
                </View>

                {/* Other Address */}
                <View style={{ marginBottom: 12 }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: activeTheme.textPrimary, marginBottom: 4 }}>
                    Other / Branch Address:
                  </Text>
                  <TextInput
                    style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg, minHeight: 46 }]}
                    value={formOtherAddress}
                    onChangeText={setFormOtherAddress}
                    placeholder="Enter secondary facility or residential address"
                    placeholderTextColor={activeTheme.textSecondary}
                    multiline
                  />
                </View>

                {/* Landmark & Pincode */}
                <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: activeTheme.textPrimary, marginBottom: 4 }}>
                      Landmark:
                    </Text>
                    <TextInput
                      style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                      value={formLandmark}
                      onChangeText={setFormLandmark}
                      placeholder="Nearby landmark"
                      placeholderTextColor={activeTheme.textSecondary}
                    />
                  </View>
                  <View style={{ width: 110 }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: activeTheme.textPrimary, marginBottom: 4 }}>
                      Pincode:
                    </Text>
                    <TextInput
                      style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                      value={formPincode}
                      onChangeText={setFormPincode}
                      placeholder="e.g. 700052"
                      placeholderTextColor={activeTheme.textSecondary}
                      keyboardType="number-pad"
                    />
                  </View>
                </View>

                {/* Live GPS Pin button */}
                <TouchableOpacity
                  style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12, borderRadius: 12, backgroundColor: activeTheme.tableHeaderBg, borderWidth: 1, borderColor: '#0084FF', marginBottom: 16 }}
                  activeOpacity={0.8}
                  onPress={handleUseLiveLocation}
                  disabled={isLocating}
                >
                  {isLocating ? (
                    <ActivityIndicator size="small" color="#0084FF" />
                  ) : (
                    <>
                      <MaterialCommunityIcons name="crosshairs-gps" size={18} color="#0084FF" />
                      <Text style={{ fontSize: 13, fontWeight: '700', color: '#0084FF' }}>Auto-Detect Current GPS Location</Text>
                    </>
                  )}
                </TouchableOpacity>

                {/* Save button */}
                <TouchableOpacity
                  style={{ width: '100%', paddingVertical: 14, borderRadius: 14, backgroundColor: '#05c279', alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}
                  activeOpacity={0.8}
                  onPress={async () => {
                    await handleSaveProfile();
                    setAddressModalVisible(false);
                  }}
                  disabled={isSavingProfile}
                >
                  {isSavingProfile ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={{ fontSize: 15, fontWeight: '700', color: '#FFFFFF' }}>Save Address Details</Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={{ width: '100%', paddingVertical: 12, borderRadius: 14, backgroundColor: theme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.06)', alignItems: 'center' }}
                  activeOpacity={0.7}
                  onPress={() => setAddressModalVisible(false)}
                >
                  <Text style={{ fontSize: 14, fontWeight: '700', color: activeTheme.textPrimary }}>Close</Text>
                </TouchableOpacity>
              </ScrollView>
            </View>
          </KeyboardView>
        </Modal>

        {/* ─── Premium ID Approval Required Modal (Pretty Gate for Going Online) ─── */}
        <IdApprovalModal
          visible={idApprovalModalVisible}
          onClose={() => setIdApprovalModalVisible(false)}
          status={profileData?.progress?.id_status || profileData?.verified_status || 'pending'}
          onOpenVerification={() => {
            setIdApprovalModalVisible(false);
            setWizStep(1);
            setActiveSection('verification');
          }}
          theme={theme}
        />

        {/* ─── 4. Government ID Proof Submission Modal ────────────────────────── */}
        <Modal
          animationType="slide"
          transparent={true}
          statusBarTranslucent={true}
          visible={kycModalVisible}
          onRequestClose={() => setKycModalVisible(false)}
        >
          <KeyboardView style={styles.bottomSheetRoot}>
            <TouchableOpacity
              style={styles.bottomSheetBackdrop}
              activeOpacity={1}
              onPress={() => setKycModalVisible(false)}
            />
            <View
              style={[
                styles.bottomSheetCard,
                {
                  backgroundColor: theme === 'dark' ? '#11141C' : '#FFFFFF',
                  borderColor: theme === 'dark' ? 'rgba(255, 255, 255, 0.12)' : 'rgba(15, 23, 42, 0.08)',
                  paddingBottom: Math.max(insets.bottom, 16) + 16,
                  maxHeight: SCREEN_HEIGHT * 0.9,
                  width: '100%',
                },
              ]}
            >
              <View style={[styles.bottomSheetHandle, { backgroundColor: theme === 'dark' ? 'rgba(255, 255, 255, 0.25)' : 'rgba(15, 23, 42, 0.2)' }]} />
              <ScrollView showsVerticalScrollIndicator={false} style={{ width: '100%' }} keyboardShouldPersistTaps="handled">
                <View style={{ alignItems: 'center', marginBottom: 14 }}>
                  <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(255,214,10,0.15)', borderWidth: 1, borderColor: '#FFD60A', alignItems: 'center', justifyContent: 'center', marginBottom: 8 }}>
                    <MaterialCommunityIcons name="shield-account" size={26} color="#FFD60A" />
                  </View>
                  <Text style={{ fontSize: 19, fontWeight: '800', color: activeTheme.textPrimary, textAlign: 'center' }}>
                    Government ID Verification (20%)
                  </Text>
                  <Text style={{ fontSize: 12, color: activeTheme.textSecondary, textAlign: 'center', marginTop: 4 }}>
                    Submit clear photos of your official identity proof for admin approval.
                  </Text>
                </View>

                {/* ID Type Selector Chips */}
                <Text style={{ fontSize: 13, fontWeight: '700', color: activeTheme.textPrimary, marginBottom: 8 }}>
                  Select Document Type:
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
                  {[
                    { id: 'aadhaar', label: 'Aadhaar Card' },
                    { id: 'pan', label: 'PAN Card' },
                    { id: 'voter_id', label: 'Voter ID' },
                    { id: 'driving_license', label: 'Driving License' },
                    { id: 'passport', label: 'Passport' },
                  ].map((t) => {
                    const isSelected = kycIdType === t.id;
                    return (
                      <TouchableOpacity
                        key={t.id}
                        activeOpacity={0.7}
                        onPress={() => setKycIdType(t.id as any)}
                        style={{
                          paddingHorizontal: 12,
                          paddingVertical: 7,
                          borderRadius: 20,
                          backgroundColor: isSelected ? '#05c279' : activeTheme.tableHeaderBg,
                          borderWidth: 1,
                          borderColor: isSelected ? '#05c279' : activeTheme.cardBorder,
                        }}
                      >
                        <Text style={{ fontSize: 12, fontWeight: isSelected ? '700' : '500', color: isSelected ? '#FFFFFF' : activeTheme.textPrimary }}>
                          {t.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* ID Document Number */}
                <View style={{ marginBottom: 14 }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: activeTheme.textPrimary, marginBottom: 6 }}>
                    Document / Card Number:
                  </Text>
                  <TextInput
                    style={[styles.webFormInput, { color: activeTheme.textPrimary, borderColor: activeTheme.cardBorder, backgroundColor: activeTheme.tableHeaderBg }]}
                    value={kycIdNumber}
                    onChangeText={setKycIdNumber}
                    placeholder="Enter document number (e.g. 12-digit Aadhaar / PAN)"
                    placeholderTextColor={activeTheme.textSecondary}
                    autoCapitalize="characters"
                  />
                </View>

                {/* Document Front Photo */}
                <View style={{ marginBottom: 14, padding: 12, borderRadius: 14, backgroundColor: activeTheme.tableHeaderBg, borderWidth: 1, borderColor: activeTheme.cardBorder }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: activeTheme.textPrimary }}>
                      Document Front Photo *
                    </Text>
                    {kycFrontImage && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <MaterialCommunityIcons name="check-circle" size={14} color="#30D158" />
                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#30D158' }}>Uploaded</Text>
                      </View>
                    )}
                  </View>
                  {kycFrontImage ? (
                    <View style={{ alignItems: 'center', marginVertical: 6 }}>
                      <View style={{ width: '100%', aspectRatio: 1, borderRadius: 12, overflow: 'hidden', backgroundColor: theme === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.04)', borderWidth: 1, borderColor: activeTheme.cardBorder }}>
                        <Image source={{ uri: kycFrontImage }} style={{ width: '100%', height: '100%', resizeMode: 'cover' }} />
                      </View>
                      <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
                        <TouchableOpacity
                          style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, backgroundColor: 'rgba(0,229,255,0.15)' }}
                          onPress={() => handlePickKycDocImage('front', 'camera')}
                        >
                          <Text style={{ fontSize: 11, fontWeight: '700', color: '#00E5FF' }}>Retake Camera</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, backgroundColor: 'rgba(5,194,121,0.15)' }}
                          onPress={() => handlePickKycDocImage('front', 'gallery')}
                        >
                          <Text style={{ fontSize: 11, fontWeight: '700', color: '#05c279' }}>Change Gallery</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ) : (
                    <View style={{ flexDirection: 'row', gap: 10 }}>
                      <TouchableOpacity
                        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, borderRadius: 10, backgroundColor: 'rgba(0,229,255,0.12)', borderWidth: 1, borderColor: 'rgba(0,229,255,0.3)' }}
                        onPress={() => handlePickKycDocImage('front', 'camera')}
                        disabled={isUploadingKycFront}
                      >
                        {isUploadingKycFront ? (
                          <ActivityIndicator size="small" color="#00E5FF" />
                        ) : (
                          <>
                            <MaterialCommunityIcons name="camera" size={17} color="#00E5FF" />
                            <Text style={{ fontSize: 12, fontWeight: '700', color: '#00E5FF' }}>Take Photo</Text>
                          </>
                        )}
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, borderRadius: 10, backgroundColor: 'rgba(5,194,121,0.12)', borderWidth: 1, borderColor: 'rgba(5,194,121,0.3)' }}
                        onPress={() => handlePickKycDocImage('front', 'gallery')}
                        disabled={isUploadingKycFront}
                      >
                        <MaterialCommunityIcons name="image" size={17} color="#05c279" />
                        <Text style={{ fontSize: 12, fontWeight: '700', color: '#05c279' }}>Gallery</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>

                {/* Document Back Photo */}
                <View style={{ marginBottom: 18, padding: 12, borderRadius: 14, backgroundColor: activeTheme.tableHeaderBg, borderWidth: 1, borderColor: activeTheme.cardBorder }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: activeTheme.textPrimary }}>
                      Document Back Photo (Optional)
                    </Text>
                    {kycBackImage && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <MaterialCommunityIcons name="check-circle" size={14} color="#30D158" />
                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#30D158' }}>Uploaded</Text>
                      </View>
                    )}
                  </View>
                  {kycBackImage ? (
                    <View style={{ alignItems: 'center', marginVertical: 6 }}>
                      <View style={{ width: '100%', aspectRatio: 1, borderRadius: 12, overflow: 'hidden', backgroundColor: theme === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.04)', borderWidth: 1, borderColor: activeTheme.cardBorder }}>
                        <Image source={{ uri: kycBackImage }} style={{ width: '100%', height: '100%', resizeMode: 'cover' }} />
                      </View>
                      <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
                        <TouchableOpacity
                          style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, backgroundColor: 'rgba(0,229,255,0.15)' }}
                          onPress={() => handlePickKycDocImage('back', 'camera')}
                        >
                          <Text style={{ fontSize: 11, fontWeight: '700', color: '#00E5FF' }}>Retake Camera</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, backgroundColor: 'rgba(5,194,121,0.15)' }}
                          onPress={() => handlePickKycDocImage('back', 'gallery')}
                        >
                          <Text style={{ fontSize: 11, fontWeight: '700', color: '#05c279' }}>Change Gallery</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ) : (
                    <View style={{ flexDirection: 'row', gap: 10 }}>
                      <TouchableOpacity
                        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, borderRadius: 10, backgroundColor: 'rgba(0,229,255,0.12)', borderWidth: 1, borderColor: 'rgba(0,229,255,0.3)' }}
                        onPress={() => handlePickKycDocImage('back', 'camera')}
                        disabled={isUploadingKycBack}
                      >
                        {isUploadingKycBack ? (
                          <ActivityIndicator size="small" color="#00E5FF" />
                        ) : (
                          <>
                            <MaterialCommunityIcons name="camera" size={17} color="#00E5FF" />
                            <Text style={{ fontSize: 12, fontWeight: '700', color: '#00E5FF' }}>Take Photo</Text>
                          </>
                        )}
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, borderRadius: 10, backgroundColor: 'rgba(5,194,121,0.12)', borderWidth: 1, borderColor: 'rgba(5,194,121,0.3)' }}
                        onPress={() => handlePickKycDocImage('back', 'gallery')}
                        disabled={isUploadingKycBack}
                      >
                        <MaterialCommunityIcons name="image" size={17} color="#05c279" />
                        <Text style={{ fontSize: 12, fontWeight: '700', color: '#05c279' }}>Gallery</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>

                {/* Submit Button */}
                <TouchableOpacity
                  style={{ width: '100%', paddingVertical: 14, borderRadius: 14, backgroundColor: '#05c279', alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}
                  activeOpacity={0.8}
                  onPress={handleSubmitKycDocument}
                  disabled={isSubmittingKyc}
                >
                  {isSubmittingKyc ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={{ fontSize: 15, fontWeight: '700', color: '#FFFFFF' }}>Submit Government ID Proof</Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={{ width: '100%', paddingVertical: 12, borderRadius: 14, backgroundColor: theme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.06)', alignItems: 'center' }}
                  activeOpacity={0.7}
                  onPress={() => setKycModalVisible(false)}
                >
                  <Text style={{ fontSize: 14, fontWeight: '700', color: activeTheme.textPrimary }}>Close</Text>
                </TouchableOpacity>
              </ScrollView>
            </View>
          </KeyboardView>
        </Modal>

        {/* ─── 5. Real Camera Live Selfie Verification Modal ──────────────────── */}
        <Modal
          animationType="slide"
          transparent={true}
          statusBarTranslucent={true}
          visible={selfieModalVisible}
          onRequestClose={() => setSelfieModalVisible(false)}
        >
          <View style={styles.bottomSheetRoot}>
            <TouchableOpacity
              style={styles.bottomSheetBackdrop}
              activeOpacity={1}
              onPress={() => setSelfieModalVisible(false)}
            />
            <View
              style={[
                styles.bottomSheetCard,
                {
                  backgroundColor: theme === 'dark' ? '#11141C' : '#FFFFFF',
                  borderColor: theme === 'dark' ? 'rgba(255, 255, 255, 0.12)' : 'rgba(15, 23, 42, 0.08)',
                  paddingBottom: Math.max(insets.bottom, 16) + 16,
                  width: '100%',
                },
              ]}
            >
              <View style={[styles.bottomSheetHandle, { backgroundColor: theme === 'dark' ? 'rgba(255, 255, 255, 0.25)' : 'rgba(15, 23, 42, 0.2)' }]} />
              <View style={{ alignItems: 'center', marginBottom: 14 }}>
                <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: 'rgba(0,229,255,0.15)', borderWidth: 1, borderColor: '#00E5FF', alignItems: 'center', justifyContent: 'center', marginBottom: 8 }}>
                  <MaterialCommunityIcons name="face-recognition" size={28} color="#00E5FF" />
                </View>
                <Text style={{ fontSize: 19, fontWeight: '800', color: activeTheme.textPrimary, textAlign: 'center' }}>
                  Live Camera Selfie (20%)
                </Text>
                <Text style={{ fontSize: 12, color: activeTheme.textSecondary, textAlign: 'center', marginTop: 4, paddingHorizontal: 12 }}>
                  Anti-fraud protection: Strictly requires real native device camera. Gallery uploads are blocked.
                </Text>
              </View>

              {/* Selfie Preview or Capture Prompt */}
              {localAvatarUrl || profileData?.avatar_url ? (
                <View style={{ alignItems: 'center', marginVertical: 10 }}>
                  <View style={{ width: 110, height: 110, borderRadius: 55, borderWidth: 3, borderColor: '#30D158', overflow: 'hidden', marginBottom: 8 }}>
                    <Image source={{ uri: localAvatarUrl || profileData?.avatar_url || '' }} style={{ width: '100%', height: '100%' }} />
                  </View>
                  <View style={{ backgroundColor: 'rgba(48,209,88,0.15)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, marginBottom: 8 }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#30D158' }}>Live Face Verified ✅</Text>
                  </View>
                </View>
              ) : (
                <View style={{ padding: 14, borderRadius: 14, backgroundColor: activeTheme.tableHeaderBg, borderWidth: 1, borderColor: activeTheme.cardBorder, marginBottom: 14 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <MaterialCommunityIcons name="shield-check" size={16} color="#00E5FF" />
                    <Text style={{ fontSize: 13, fontWeight: '700', color: activeTheme.textPrimary }}>Anti-Spoofing Security Rules:</Text>
                  </View>
                  <Text style={{ fontSize: 11, color: activeTheme.textSecondary, lineHeight: 17 }}>
                    • Face must be centered and clearly visible{'\n'}
                    • No sunglasses, dark masks, or hats{'\n'}
                    • Photo is captured instantly using real native front camera
                  </Text>
                </View>
              )}

              {/* Retake / Snap Button */}
              <TouchableOpacity
                style={{ width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: 14, backgroundColor: '#05c279', marginBottom: 10 }}
                activeOpacity={0.8}
                onPress={async () => {
                  setSelfieModalVisible(false);
                  setTimeout(() => handleCaptureLiveSelfie(), 200);
                }}
                disabled={isCapturingSelfie}
              >
                {isCapturingSelfie ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <MaterialCommunityIcons name="camera" size={18} color="#FFFFFF" />
                    <Text style={{ fontSize: 15, fontWeight: '700', color: '#FFFFFF' }}>
                      {localAvatarUrl || profileData?.avatar_url ? 'Retake Live Selfie' : 'Snap Live Selfie Now'}
                    </Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={{ width: '100%', paddingVertical: 12, borderRadius: 14, backgroundColor: theme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.06)', alignItems: 'center' }}
                activeOpacity={0.7}
                onPress={() => setSelfieModalVisible(false)}
              >
                <Text style={{ fontSize: 14, fontWeight: '700', color: activeTheme.textPrimary }}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* ─── Calendar Date of Birth Picker Modal ─────────────────────────── */}
        <Modal
          animationType="fade"
          transparent={true}
          statusBarTranslucent={true}
          visible={dobCalendarTarget !== null}
          onRequestClose={() => setDobCalendarTarget(null)}
        >
          <View style={styles.bottomSheetRoot}>
            <TouchableOpacity
              style={styles.bottomSheetBackdrop}
              activeOpacity={1}
              onPress={() => setDobCalendarTarget(null)}
            />
            <View
              style={[
                styles.bottomSheetCard,
                {
                  backgroundColor: theme === 'dark' ? '#11141C' : '#FFFFFF',
                  borderColor: theme === 'dark' ? 'rgba(255, 255, 255, 0.12)' : 'rgba(15, 23, 42, 0.08)',
                  paddingBottom: Math.max(insets.bottom, 16) + 16,
                  width: '100%',
                },
              ]}
            >
              <View style={[styles.bottomSheetHandle, { backgroundColor: theme === 'dark' ? 'rgba(255, 255, 255, 0.25)' : 'rgba(15, 23, 42, 0.2)' }]} />

              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <MaterialCommunityIcons name="calendar-month-outline" size={20} color="#0084FF" />
                  <Text style={{ fontSize: 16, fontWeight: '800', color: activeTheme.textPrimary }}>
                    Select Date of Birth
                  </Text>
                </View>
                <TouchableOpacity onPress={() => setDobCalendarTarget(null)}>
                  <MaterialCommunityIcons name="close" size={22} color={activeTheme.textSecondary} />
                </TouchableOpacity>
              </View>

              {/* Month / Year Bar */}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                <TouchableOpacity
                  onPress={() => {
                    if (dobCalMonth === 0) {
                      setDobCalMonth(11);
                      setDobCalYear((y) => Math.max(1940, y - 1));
                    } else {
                      setDobCalMonth((m) => m - 1);
                    }
                  }}
                  style={{ padding: 8, borderRadius: 10, backgroundColor: activeTheme.tableHeaderBg }}
                >
                  <MaterialCommunityIcons name="chevron-left" size={20} color={activeTheme.textPrimary} />
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setDobYearPickerOpen((prev) => !prev)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, backgroundColor: activeTheme.tableHeaderBg, borderWidth: 1, borderColor: activeTheme.cardBorder }}
                >
                  <Text style={{ fontSize: 14, fontWeight: '700', color: activeTheme.textPrimary }}>
                    {['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][dobCalMonth]} {dobCalYear}
                  </Text>
                  <MaterialCommunityIcons name={dobYearPickerOpen ? 'chevron-up' : 'chevron-down'} size={16} color="#0084FF" />
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    const maxYear = new Date().getFullYear();
                    if (dobCalMonth === 11) {
                      setDobCalMonth(0);
                      setDobCalYear((y) => Math.min(maxYear, y + 1));
                    } else {
                      setDobCalMonth((m) => m + 1);
                    }
                  }}
                  style={{ padding: 8, borderRadius: 10, backgroundColor: activeTheme.tableHeaderBg }}
                >
                  <MaterialCommunityIcons name="chevron-right" size={20} color={activeTheme.textPrimary} />
                </TouchableOpacity>
              </View>

              {dobYearPickerOpen ? (
                <ScrollView style={{ maxHeight: 240 }} contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 8 }}>
                  {Array.from({ length: new Date().getFullYear() - 1939 }, (_, i) => new Date().getFullYear() - i).map((yr) => {
                    const isSel = yr === dobCalYear;
                    return (
                      <TouchableOpacity
                        key={yr}
                        onPress={() => {
                          setDobCalYear(yr);
                          setDobYearPickerOpen(false);
                        }}
                        style={{
                          width: '22%',
                          paddingVertical: 9,
                          borderRadius: 10,
                          alignItems: 'center',
                          backgroundColor: isSel ? '#05c279' : activeTheme.tableHeaderBg,
                          borderWidth: 1,
                          borderColor: isSel ? '#05c279' : activeTheme.cardBorder,
                        }}
                      >
                        <Text style={{ fontSize: 13, fontWeight: '700', color: isSel ? '#FFFFFF' : activeTheme.textPrimary }}>{yr}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              ) : (
                <View>
                  <View style={{ flexDirection: 'row', marginBottom: 6 }}>
                    {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
                      <Text key={d} style={{ flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '700', color: activeTheme.textSecondary }}>
                        {d}
                      </Text>
                    ))}
                  </View>
                  {(() => {
                    const firstDay = new Date(dobCalYear, dobCalMonth, 1).getDay();
                    const daysInMonth = new Date(dobCalYear, dobCalMonth + 1, 0).getDate();
                    const cells: Array<number | null> = [
                      ...Array.from({ length: firstDay }, () => null),
                      ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
                    ];
                    while (cells.length % 7 !== 0) cells.push(null);
                    const rows: Array<Array<number | null>> = [];
                    for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
                    const activeDobStr = dobCalendarTarget === 'wiz' ? wizDob : formDob;
                    const today = new Date();
                    today.setHours(23, 59, 59, 999);

                    return rows.map((row, rIdx) => (
                      <View key={rIdx} style={{ flexDirection: 'row', marginBottom: 4 }}>
                        {row.map((day, cIdx) => {
                          if (!day) return <View key={cIdx} style={{ flex: 1, height: 38 }} />;
                          const iso = `${dobCalYear}-${String(dobCalMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                          const cellDate = new Date(dobCalYear, dobCalMonth, day);
                          const isFuture = cellDate > today;
                          const isSelected = activeDobStr === iso;
                          return (
                            <TouchableOpacity
                              key={cIdx}
                              disabled={isFuture}
                              onPress={() => {
                                const ageVal = computeAgeFromDob(iso);
                                if (dobCalendarTarget === 'wiz') {
                                  setWizDob(iso);
                                  if (ageVal) setWizAge(ageVal);
                                } else {
                                  setFormDob(iso);
                                  if (ageVal) setFormAge(ageVal);
                                }
                                setDobCalendarTarget(null);
                              }}
                              style={{
                                flex: 1,
                                height: 38,
                                borderRadius: 10,
                                alignItems: 'center',
                                justifyContent: 'center',
                                backgroundColor: isSelected ? '#05c279' : 'transparent',
                                opacity: isFuture ? 0.25 : 1,
                              }}
                            >
                              <Text style={{ fontSize: 13, fontWeight: isSelected ? '800' : '600', color: isSelected ? '#FFFFFF' : activeTheme.textPrimary }}>
                                {day}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    ));
                  })()}
                </View>
              )}
            </View>
          </View>
        </Modal>
      </KeyboardView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ProviderAppContent />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  appContainer: {
    flex: 1,
  },
  ambientCirclesContainer: {
    ...(StyleSheet.absoluteFill as any),
    overflow: 'hidden',
  },
  ambientCircle: {
    position: 'absolute',
    width: SCREEN_WIDTH * 0.9,
    height: SCREEN_WIDTH * 0.9,
    borderRadius: (SCREEN_WIDTH * 0.9) / 2,
    opacity: 0.85,
  },
  circleLeft: {
    top: -SCREEN_HEIGHT * 0.05,
    left: -SCREEN_WIDTH * 0.25,
  },
  circleRight: {
    bottom: -SCREEN_HEIGHT * 0.05,
    right: -SCREEN_WIDTH * 0.25,
  },
  safeArea: {
    flex: 1,
  },
  headerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerLogoImage: {
    width: 140,
    height: 35,
    resizeMode: 'contain',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  themeToggleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 19,
    borderWidth: 1,
    marginRight: 12,
  },
  themeToggleButtonMobile: {
    width: 38,
    height: 38,
    paddingHorizontal: 0,
    borderRadius: 19,
    marginRight: 10,
  },
  themeToggleText: {
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 6,
  },
  profileBadge: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  profileBadgeTextContainer: {
    marginRight: 10,
    alignItems: 'flex-end',
  },
  profileBadgeLabel: {
    fontSize: 10,
    fontWeight: '500',
  },
  profileBadgeName: {
    fontSize: 13,
    fontWeight: '700',
  },
  headerAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.4)',
  },
  mainLayout: {
    flex: 1,
    flexDirection: 'row',
  },
  mainLayoutMobile: {
    flexDirection: 'column',
  },
  sidebar: {
    height: '100%',
    borderRightWidth: 1,
    paddingTop: 16,
    justifyContent: 'space-between',
  },
  sidebarContent: {
    paddingHorizontal: 10,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    marginBottom: 8,
  },
  navText: {
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 12,
  },
  sidebarToggleBtn: {
    alignSelf: 'center',
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  scrollContent: {
    flex: 1,
    padding: 16,
  },
  scrollContentContainer: {
    flexGrow: 1,
    paddingBottom: isMobile ? 150 : 50,
  },
  sectionTitle: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  providerSubHeader: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
    marginBottom: 16,
  },
  syncButtonTop: {
    padding: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  dashboardView: {
    width: '100%',
    flex: 1,
  },
  statsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    marginBottom: 20,
  },
  statCard: {
    flex: 1,
    minWidth: 140,
    padding: 16,
    marginRight: 10,
    marginBottom: 10,
  },
  statCardMobile: {
    flex: 1,
    minWidth: 0,
    padding: 12,
    marginRight: 0,
    marginBottom: 0,
  },
  statsContainerMobile: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 16,
    width: '100%',
  },
  statTitleMobile: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  statHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  statTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    flexShrink: 1,
    marginRight: 4,
  },
  statValue: {
    fontSize: 20,
    fontWeight: '800',
  },
  statValueMobile: {
    fontSize: 15,
    fontWeight: '800',
  },
  liveIndicatorBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(48,209,88,0.15)',
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 8,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#30D158',
    marginRight: 4,
  },
  liveIndicatorText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#30D158',
    letterSpacing: 0.5,
  },
  splitContentLayout: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  splitContentLayoutMobile: {
    flexDirection: 'column',
  },
  liveGpsBroadcasterCard: {
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 16,
    width: '100%',
  },
  liveGpsBroadcasterRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  liveGpsPulseIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveGpsTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  liveGpsSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  liveGpsCoordsText: {
    fontSize: 11,
    marginTop: 3,
    fontWeight: '600',
  },
  liveGpsPingBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#30D158',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  liveGpsPingBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  dashboardFullWidthCard: {
    width: '100%',
    padding: 16,
    marginBottom: 16,
  },
  dashboardTableCard: {
    flex: 1.5,
    minWidth: 320,
    padding: 16,
    marginRight: 12,
    marginBottom: 16,
  },
  dashboardTableCardMobile: {
    marginRight: 0,
    width: '100%',
  },
  tableHeaderSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  tableCardTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  tableCardSub: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 2,
  },
  viewAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  viewAllBtnText: {
    fontSize: 11,
    fontWeight: '700',
    marginRight: 4,
  },
  addServiceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  addServiceBtnText: {
    fontSize: 12,
    fontWeight: '700',
    marginLeft: 4,
  },
  tableHead: {
    flexDirection: 'row',
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 8,
    marginBottom: 8,
  },
  thText: {
    fontSize: 11,
    fontWeight: '700',
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
  },
  tdText: {
    fontSize: 12,
    fontWeight: '500',
  },
  tableRowSub: {
    fontSize: 10,
    marginTop: 1,
  },
  boldText: {
    fontWeight: '700',
  },
  emptyTable: {
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 16,
  },
  emptyTableTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginTop: 10,
  },
  emptyTableSub: {
    fontSize: 12,
    textAlign: 'center',
    marginTop: 4,
    maxWidth: 260,
  },
  loadingContainer: {
    paddingVertical: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 12,
  },
  colId: {
    width: 45,
  },
  colName: {
    width: 140,
  },
  colRate: {
    width: 70,
    textAlign: 'right',
    paddingRight: 8,
  },
  colDuration: {
    width: 70,
  },
  colAction: {
    width: 50,
    alignItems: 'flex-end',
  },
  rowActionContainer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  tableActionDeleteBtn: {
    padding: 4,
  },
  dashboardProfileCard: {
    flex: 1,
    minWidth: 260,
    padding: 16,
    marginBottom: 16,
  },
  dashboardProfileCardMobile: {
    width: '100%',
  },
  profileCardTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  fullWidthSection: {
    width: '100%',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
    flexWrap: 'wrap',
  },
  sectionHeaderRowMobile: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  sectionSubtitle: {
    fontSize: 13,
    fontWeight: '500',
    marginBottom: 6,
    maxWidth: '85%',
  },
  sectionSubtitleMobile: {
    maxWidth: '100%',
    marginBottom: 10,
  },
  refreshIconButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 10,
    alignSelf: 'flex-start',
  },
  refreshIconText: {
    fontSize: 11,
    fontWeight: '700',
    marginLeft: 4,
  },
  sectionAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
    alignSelf: 'flex-start',
  },
  sectionAddBtnText: {
    fontSize: 12,
    fontWeight: '700',
    marginLeft: 6,
  },
  servicesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  serviceDetailCard: {
    width: '48.5%',
    padding: 12,
    marginBottom: 10,
  },
  serviceDetailCardMobile: {
    width: '48.5%',
    padding: 10,
    marginBottom: 10,
  },
  serviceDetailHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  serviceDetailIconContainer: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  serviceIdPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    maxWidth: 70,
  },
  serviceDetailId: {
    fontSize: 10,
    fontWeight: '700',
  },
  serviceDetailName: {
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 2,
  },
  serviceDetailSub: {
    fontSize: 11,
    fontWeight: '500',
    marginBottom: 8,
  },
  serviceDetailMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
    marginBottom: 8,
  },
  metaLabel: {
    fontSize: 8,
    fontWeight: '700',
    color: '#8E8E93',
  },
  metaValue: {
    fontSize: 12,
    fontWeight: '800',
    marginTop: 1,
  },
  serviceCardActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  serviceQuickViewBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 5,
    paddingHorizontal: 6,
    borderRadius: 6,
    borderWidth: 1,
    gap: 4,
  },
  serviceQuickViewBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  serviceCardEditBtnCompact: {
    paddingVertical: 5,
    paddingHorizontal: 7,
    borderRadius: 6,
    borderWidth: 1,
    backgroundColor: 'rgba(0, 132, 255, 0.12)',
    borderColor: 'rgba(0, 132, 255, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  serviceCardDeleteBtnCompact: {
    paddingVertical: 5,
    paddingHorizontal: 7,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 69, 58, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  serviceCardDeleteBtn: {
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 8,
    backgroundColor: 'rgba(255, 69, 58, 0.1)',
  },
  serviceCardDeleteBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FF453A',
  },
  filterChipsContainer: {
    marginBottom: 14,
    flexDirection: 'row',
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
    marginRight: 8,
  },
  filterChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  filterChipBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 10,
    marginLeft: 6,
  },
  filterChipBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  bookingsList: {
    width: '100%',
  },
  emptyCard: {
    padding: 32,
    alignItems: 'center',
    borderRadius: 16,
  },
  // Distinct Individual Booking Card Styles
  distinctBookingCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 14,
    overflow: 'hidden',
    position: 'relative',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.22,
        shadowRadius: 6,
      },
      android: {
        elevation: 4,
      },
    }),
  },
  cardStatusAccentBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 3,
  },
  bookingCardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    marginTop: 2,
  },
  bookingCardIdGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    gap: 6,
  },
  bookingIdPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    gap: 4,
  },
  bookingIdPillText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  locationTypePillNew: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    gap: 3,
  },
  locationTypePillTextNew: {
    fontSize: 10,
    fontWeight: '700',
  },
  bookingStatusBadgeNew: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: 8,
    gap: 5,
  },
  statusDotSmall: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  bookingStatusTextNew: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  customerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  customerAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customerNameTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  customerSubText: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 1,
  },
  serviceInsetBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    marginBottom: 12,
  },
  servicePriceHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  serviceNameBold: {
    fontSize: 13,
    fontWeight: '700',
    marginLeft: 6,
  },
  priceHighlightText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#30D158',
    marginRight: 6,
  },
  paymentStatusBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  paymentStatusBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  scheduleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  scheduleDateText: {
    fontSize: 11,
    fontWeight: '600',
  },
  distinctCardActionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  quickViewButtonNew: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    paddingHorizontal: 11,
    borderRadius: 10,
    borderWidth: 1,
    gap: 4,
  },
  quickViewButtonTextNew: {
    fontSize: 12,
    fontWeight: '700',
  },
  actionButtonsGroupNew: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  distinctActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 10,
    gap: 5,
  },
  distinctActionBtnText: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  acceptBtnNew: {
    backgroundColor: '#30D158',
  },
  declineBtnNew: {
    backgroundColor: 'rgba(255, 69, 58, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 69, 58, 0.3)',
  },
  startJobBtnNew: {
    backgroundColor: '#0084FF',
  },
  completeBtnNew: {
    backgroundColor: '#30D158',
  },
  doneTagNew: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 8,
    gap: 4,
  },
  doneTagTextNew: {
    fontSize: 11,
    fontWeight: '700',
  },
  bookingCard: {
    padding: 14,
    marginBottom: 12,
  },
  dashboardBookingItem: {
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  bookingHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  bookingId: {
    fontSize: 11,
    fontWeight: '700',
  },
  locationTypePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    marginLeft: 6,
  },
  locationTypePillText: {
    fontSize: 9,
    fontWeight: '700',
    marginLeft: 2,
  },
  bookingName: {
    fontSize: 15,
    fontWeight: '800',
  },
  bookingStatusBadge: {
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  bookingStatusText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  bookingDetails: {
    flexDirection: isMobile ? 'column' : 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderBottomWidth: 0,
    marginBottom: 8,
  },
  detailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
    marginBottom: isMobile ? 4 : 0,
  },
  detailText: {
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 5,
    flexShrink: 1,
  },
  payStatusChip: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    marginLeft: 6,
  },
  payStatusChipText: {
    fontSize: 9,
    fontWeight: '800',
  },
  bookingActionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 4,
  },
  quickViewButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  quickViewButtonText: {
    fontSize: 11,
    fontWeight: '600',
    marginLeft: 3,
  },
  actionButtonsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    marginLeft: 8,
  },
  acceptBtn: {
    backgroundColor: '#30D158',
  },
  declineBtn: {
    backgroundColor: 'rgba(255, 69, 58, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 69, 58, 0.3)',
  },
  startJobBtn: {
    backgroundColor: '#0084FF',
  },
  completeBtn: {
    backgroundColor: '#30D158',
  },
  actionBtnText: {
    fontSize: 11,
    fontWeight: '700',
    marginLeft: 4,
  },
  doneTag: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  doneTagText: {
    fontSize: 10,
    fontWeight: '700',
    marginLeft: 4,
  },

  // ─── PROFILE / MY ACCOUNT STYLES ─────────────────────────────────────────────
  progressCard: {
    padding: 16,
    borderRadius: 18,
    borderWidth: 1.5,
    marginBottom: 16,
  },
  progressHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  progressTitleText: {
    fontSize: 15,
    fontWeight: '800',
  },
  progressSubText: {
    fontSize: 11,
    marginTop: 2,
    maxWidth: 260,
  },
  progressPillBadge: {
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 10,
  },
  progressPillBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  progressBarTrack: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 12,
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 4,
  },
  missingItemsBox: {
    backgroundColor: 'rgba(255,69,58,0.12)',
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,69,58,0.25)',
  },
  missingItemsTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FF453A',
    marginBottom: 4,
  },
  missingItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  missingItemText: {
    fontSize: 11,
    color: '#FFFFFF',
    marginLeft: 4,
  },
  pillarsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
  },
  pillarBox: {
    flex: 1,
    minWidth: '47%',
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  pillarHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  pillarName: {
    fontSize: 11,
    fontWeight: '700',
    marginLeft: 4,
  },
  pillarBadge: {
    alignSelf: 'flex-start',
    paddingVertical: 1,
    paddingHorizontal: 6,
    borderRadius: 6,
    marginBottom: 4,
  },
  pillarBadgeText: {
    fontSize: 9,
    fontWeight: '800',
  },
  pillarVal: {
    fontSize: 10,
    fontWeight: '500',
  },
  profileEditCard: {
    padding: 20,
    borderRadius: 18,
    marginBottom: 16,
  },
  profileEditHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  profileEditHeaderMobile: {
    flexDirection: 'column',
    alignItems: 'center',
  },
  profileAvatarLargeWrap: {
    position: 'relative',
  },
  profileEditAvatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.4)',
  },
  onlineDot: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: '#08090C',
  },
  profileEditAvatarInfo: {
    marginLeft: 16,
    flex: 1,
  },
  profileEditAvatarInfoMobile: {
    marginLeft: 0,
    marginTop: 12,
    alignItems: 'center',
  },
  profileEditTitleName: {
    fontSize: 18,
    fontWeight: '800',
  },
  badgeTagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
    marginBottom: 6,
  },
  typePillBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 8,
  },
  typePillBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    marginLeft: 3,
  },
  memberSinceText: {
    fontSize: 10,
    fontWeight: '600',
  },
  sectionHeading: {
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 12,
    letterSpacing: 0.3,
  },
  formContainer: {
    width: '100%',
  },
  formGroup: {
    marginBottom: 12,
  },
  formLabel: {
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 4,
    letterSpacing: 0.3,
  },
  formInput: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13,
    fontWeight: '600',
  },
  submitProfileBtn: {
    height: 44,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  submitProfileBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  bankCard: {
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: 16,
  },
  bankHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  editBankBtn: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: 'rgba(0,132,255,0.15)',
  },
  editBankBtnText: {
    color: '#0084FF',
    fontSize: 11,
    fontWeight: '700',
  },
  bankDetailsBox: {
    gap: 6,
  },
  bankInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 3,
  },
  bankLabel: {
    fontSize: 11,
    fontWeight: '500',
  },
  bankValue: {
    fontSize: 12,
    fontWeight: '700',
  },
  noBankBox: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  noBankText: {
    fontSize: 11,
    textAlign: 'center',
    marginBottom: 10,
    maxWidth: 260,
  },
  addBankBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  addBankBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    marginLeft: 4,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,69,58,0.4)',
    backgroundColor: 'rgba(255,69,58,0.1)',
    marginBottom: 24,
  },
  logoutBtnText: {
    color: '#FF453A',
    fontSize: 13,
    fontWeight: '800',
    marginLeft: 6,
  },

  // Floating Toast
  floatingToastWrap: {
    position: 'absolute',
    top: 50,
    left: 14,
    right: 14,
    zIndex: 9999,
    elevation: 10,
  },
  floatingToastCard: {
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 8,
  },
  toastIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  toastTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  toastMessage: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 1,
  },
  toastCloseBtn: {
    padding: 4,
  },

  // Modals
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  alertModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  stylishAlertCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 24,
    borderWidth: 1.5,
    padding: 22,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.45,
    shadowRadius: 24,
    elevation: 12,
  },
  stylishAlertBody: {
    width: '100%',
    alignItems: 'center',
  },
  stylishAlertIconWrap: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  stylishAlertTitle: {
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 8,
    letterSpacing: 0.2,
  },
  stylishAlertMessage: {
    fontSize: 13.5,
    fontWeight: '500',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
    paddingHorizontal: 6,
  },
  stylishAlertActionsRow: {
    flexDirection: 'row',
    width: '100%',
    gap: 10,
    justifyContent: 'space-between',
  },
  stylishAlertBtn: {
    flex: 1,
    height: 44,
    borderRadius: 14,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  stylishAlertCancelBtn: {
    borderWidth: 1,
  },
  stylishAlertPrimaryBtn: {
    shadowColor: '#0084FF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
  },
  stylishAlertDestructiveBtn: {
    shadowColor: '#FF453A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
  },
  stylishAlertBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  modalContent: {
    width: '90%',
    maxWidth: 400,
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    overflow: 'hidden',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 16,
    textAlign: 'center',
  },
  modalForm: {
    width: '100%',
  },
  modalInputLabel: {
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 4,
  },
  modalInput: {
    height: 42,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 12,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  modalBtn: {
    flex: 1,
    height: 40,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 4,
  },
  modalSubmitBtn: {
    backgroundColor: '#0084FF',
  },
  modalCancelBtn: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  modalBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  quickViewModalContent: {
    width: '92%',
    maxWidth: 440,
    maxHeight: '85%',
    borderRadius: 22,
    borderWidth: 1,
    padding: 18,
    overflow: 'hidden',
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  modalSubHeader: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  modalTitleText: {
    fontSize: 18,
    fontWeight: '800',
  },
  modalCloseCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalScrollBody: {
    maxHeight: SCREEN_HEIGHT * 0.5,
    marginBottom: 12,
  },
  modalStatusBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    marginBottom: 12,
  },
  modalDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalSectionLabel: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  modalPriceText: {
    fontSize: 18,
    fontWeight: '800',
    marginTop: 2,
  },
  modalPayMode: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 1,
  },
  modalSectionBox: {
    marginBottom: 12,
    padding: 10,
    borderRadius: 10,
  },
  modalSectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 8,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  infoRowText: {
    fontSize: 12,
    fontWeight: '500',
    marginLeft: 8,
    flex: 1,
  },
  modalActionsFooter: {
    borderTopWidth: 1,
    paddingTop: 12,
  },
  modalActionButtonsWrap: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  modalActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 42,
    borderRadius: 10,
    marginHorizontal: 4,
  },
  modalFullBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 42,
    borderRadius: 10,
    width: '100%',
  },
  bottomNav: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    right: 12,
    height: 60,
    borderRadius: 20,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 8,
  },
  bottomNavItem: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    height: '100%',
  },
  bottomNavText: {
    fontSize: 9,
    fontWeight: '700',
    marginTop: 3,
  },
  tabBadge: {
    position: 'absolute',
    top: -4,
    right: -8,
    backgroundColor: '#FF3B30',
    borderRadius: 8,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  tabBadgeText: {
    color: '#FFFFFF',
    fontSize: 8,
    fontWeight: '800',
  },

  // Header Sign In Buttons
  headerSignInPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 20,
    gap: 5,
  },
  headerSignInPillText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  topHeaderSignInBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 10,
    gap: 4,
  },
  topHeaderSignInBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },

  // Benefits View (Logged Out on Index/Home)
  benefitsContainer: {
    paddingBottom: 24,
  },
  benefitsHeroCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 18,
    marginBottom: 20,
  },
  benefitsHeroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255, 214, 10, 0.12)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    marginBottom: 10,
    gap: 5,
  },
  benefitsHeroBadgeText: {
    color: '#FFD60A',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  benefitsHeroTitle: {
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 8,
  },
  benefitsHeroSubtitle: {
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 16,
  },
  benefitsHeroCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    gap: 8,
  },
  benefitsHeroCtaBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  benefitsSectionHeader: {
    marginBottom: 14,
    paddingHorizontal: 4,
  },
  benefitsSectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 4,
  },
  benefitsSectionSub: {
    fontSize: 11,
    fontWeight: '500',
  },
  benefitsGrid: {
    gap: 12,
    marginBottom: 20,
  },
  benefitCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  benefitIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  benefitCardTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 4,
  },
  benefitCardDesc: {
    fontSize: 11,
    lineHeight: 16,
  },
  stepsCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 20,
  },
  stepsTitle: {
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 14,
  },
  stepsRow: {
    gap: 12,
  },
  stepItem: {
    flexDirection: 'column',
    position: 'relative',
    paddingLeft: 34,
  },
  stepNumberBadge: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#0084FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumberText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  stepItemTitle: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 2,
  },
  stepItemDesc: {
    fontSize: 11,
    lineHeight: 16,
  },
  bottomCtaCard: {
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 18,
    alignItems: 'center',
    textAlign: 'center',
  },
  bottomCtaTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 4,
    textAlign: 'center',
  },
  bottomCtaSubtitle: {
    fontSize: 11,
    textAlign: 'center',
    marginBottom: 14,
  },
  bottomCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 22,
    borderRadius: 10,
    gap: 6,
  },
  bottomCtaBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },

  // Locked State
  lockedContainer: {
    paddingVertical: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockedCard: {
    width: '100%',
    maxWidth: 440,
    borderRadius: 18,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    textAlign: 'center',
  },
  lockedIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  lockedTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 8,
    textAlign: 'center',
  },
  lockedSubtitle: {
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    marginBottom: 22,
    paddingHorizontal: 8,
  },
  lockedSignInBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    gap: 8,
    width: '100%',
    marginBottom: 12,
  },
  lockedSignInBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  lockedBackBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  lockedBackBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },

  // Pretty Logout Modal Styles
  logoutModalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
  },
  logoutModalBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  logoutModalCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 20,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.35,
    shadowRadius: 18,
    elevation: 12,
  },
  logoutModalIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(255, 69, 58, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 69, 58, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  logoutModalTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 8,
    textAlign: 'center',
  },
  logoutModalSubtitle: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginBottom: 20,
    paddingHorizontal: 8,
  },
  logoutModalActions: {
    flexDirection: 'row',
    width: '100%',
    gap: 12,
  },
  logoutModalCancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutModalCancelText: {
    fontSize: 13,
    fontWeight: '700',
  },
  logoutModalConfirmBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#FF453A',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    shadowColor: '#FF453A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 4,
  },
  logoutModalConfirmText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  // Web Profile Parity Styles
  completeBannerCard: {
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 16,
    marginBottom: 16,
  },
  completeBannerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  completeBannerIconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  completeBannerTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 4,
  },
  completeBannerDesc: {
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 8,
  },
  completeBannerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#05c279',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    alignSelf: 'flex-start',
    gap: 6,
  },
  completeBannerBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  webProfileCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 16,
  },
  webAvatarContainer: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  webAvatarOuter: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  webAvatarWrap: {
    width: 90,
    height: 90,
    borderRadius: 45,
    overflow: 'hidden',
    borderWidth: 3,
    borderColor: '#05c279',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(5, 194, 121, 0.1)',
  },
  avatarEditBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    backgroundColor: '#05c279',
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
  },
  avatarLoadingOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 45,
  },
  changePhotoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(5, 194, 121, 0.12)',
    marginBottom: 10,
  },
  changePhotoBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#05c279',
  },
  drawerAvatarEditBadge: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    backgroundColor: '#05c279',
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  formAvatarUploadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(5, 194, 121, 0.25)',
    backgroundColor: 'rgba(5, 194, 121, 0.05)',
  },
  formAvatarThumb: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 2,
    borderColor: '#05c279',
  },
  formUploadPhotoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#05c279',
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginBottom: 4,
  },
  formUploadPhotoBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  formAvatarHint: {
    fontSize: 11,
    lineHeight: 14,
  },
  webAvatarImg: {
    width: '100%',
    height: '100%',
  },
  webAvatarName: {
    fontSize: 19,
    fontWeight: '800',
    marginBottom: 4,
    textAlign: 'center',
  },
  webAvatarSubtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  webAvatarSubtitleText: {
    fontSize: 13,
    fontWeight: '600',
  },
  webTypePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    marginBottom: 14,
  },
  webTypePillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  webDivider: {
    width: '100%',
    height: 1,
    marginBottom: 14,
  },
  webStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    width: '100%',
    paddingVertical: 4,
  },
  webStatCol: {
    alignItems: 'center',
    flex: 1,
  },
  webStatValueGreen: {
    color: '#05c279',
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 2,
  },
  webStatLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  webStatDivider: {
    width: 1,
    height: 26,
  },
  webStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    marginBottom: 2,
  },
  webStatusBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  webStatValueSince: {
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 2,
  },
  webCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  webCardHeaderTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  saveProfileBtnTop: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 6,
  },
  saveProfileBtnTopText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  prettyProfileBox: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 14,
  },
  prettyBoxHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  prettyBoxTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  prettyBoxIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  prettyBoxTitle: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  prettyBoxSubtitle: {
    fontSize: 11,
    marginTop: 1,
  },
  prettyBoxEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    gap: 4,
  },
  prettyBoxEditBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  prettySummaryContent: {
    paddingTop: 10,
    gap: 7,
  },
  prettySummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 3.5,
    gap: 10,
  },
  prettySummaryLabel: {
    fontSize: 12,
    fontWeight: '600',
    flexShrink: 0,
  },
  prettySummaryVal: {
    fontSize: 12.5,
    fontWeight: '700',
    textAlign: 'right',
  },
  prettySummaryValWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    flexShrink: 1,
    flexWrap: 'nowrap',
    gap: 5,
  },
  prettyValueChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    gap: 4,
  },
  prettyValueChipText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  prettySummaryHint: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.05)',
    gap: 4,
  },
  prettySummaryHintText: {
    fontSize: 11,
    fontWeight: '600',
  },
  prettyFormWrap: {
    paddingTop: 14,
  },
  prettyFormActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  prettyFormSaveBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    borderRadius: 10,
    gap: 6,
  },
  prettyFormSaveBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  prettyFormCancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prettyFormCancelBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  ratesSummaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingTop: 6,
  },
  ratesSummaryCard: {
    width: '48%',
    flexGrow: 1,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  ratesSummaryCardLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    marginBottom: 2,
  },
  ratesSummaryCardVal: {
    fontSize: 14,
    fontWeight: '800',
    color: '#05c279',
  },
  regBadgePill: {
    backgroundColor: 'rgba(5, 194, 121, 0.15)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    marginLeft: 8,
  },
  regBadgePillText: {
    color: '#05c279',
    fontSize: 10,
    fontWeight: '700',
  },
  genderPillBtn: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  genderPillBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  webFormRow: {
    marginBottom: 12,
  },
  webFormLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
  },
  webFormInput: {
    height: 42,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 13,
  },
  webSubheaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    marginBottom: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
  },
  webSubheaderTitle: {
    color: '#05c279',
    fontSize: 13,
    fontWeight: '800',
    marginLeft: 6,
  },
  pinOnMapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    gap: 4,
  },
  pinOnMapBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  webStatusSectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    marginLeft: 6,
    letterSpacing: 0.5,
  },
  webStatusTable: {
    marginBottom: 16,
    borderRadius: 10,
    overflow: 'hidden',
  },
  webStatusItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.05)',
  },
  webStatusItemLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  webBadgeGreenPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  webBadgeGreenPillText: {
    fontSize: 11,
    fontWeight: '800',
  },
  webIndividualBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
    gap: 12,
  },
  webIndividualBoxTitle: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 2,
  },
  webIndividualBoxSubtitle: {
    fontSize: 11,
    lineHeight: 16,
  },
  webRegisterCompanyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 7,
    paddingHorizontal: 12,
    gap: 6,
    alignSelf: 'flex-start',
  },
  webRegisterCompanyBtnText: {
    color: '#05c279',
    fontSize: 12,
    fontWeight: '700',
  },
  webSaveProfileBtnBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 44,
    borderRadius: 10,
    gap: 6,
    marginTop: 8,
  },
  webSaveProfileBtnBottomText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  webBranchCountBadge: {
    backgroundColor: 'rgba(0, 132, 255, 0.2)',
    paddingHorizontal: 7,
    paddingVertical: 1,
    borderRadius: 10,
  },
  webBranchCountBadgeText: {
    color: '#0084FF',
    fontSize: 11,
    fontWeight: '700',
  },
  webAddBranchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 4,
  },
  webAddBranchBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  webRegCompanyToBranchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    gap: 4,
  },
  webRegCompanyToBranchBtnText: {
    color: '#f6c23e',
    fontSize: 11,
    fontWeight: '600',
  },
  webBranchLockAlert: {
    backgroundColor: 'rgba(246, 194, 62, 0.12)',
    borderWidth: 1,
    borderColor: '#f6c23e',
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
    gap: 10,
  },
  webBranchLockAlertTitle: {
    color: '#f6c23e',
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 2,
  },
  webBranchLockAlertDesc: {
    color: '#dcdcdc',
    fontSize: 11,
    lineHeight: 16,
  },
  webBranchLockAlertBtn: {
    backgroundColor: '#f6c23e',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    alignSelf: 'flex-start',
    gap: 6,
  },
  webBranchLockAlertBtnText: {
    color: '#000000',
    fontSize: 11,
    fontWeight: '800',
  },
  webBranchTable: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    overflow: 'hidden',
  },
  webBranchTableHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  webBranchTableTh: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  webBranchEmptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
    gap: 6,
  },
  webBranchEmptyText: {
    fontSize: 12,
    fontStyle: 'italic',
  },
  webBranchTableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderTopWidth: 1,
  },
  webBranchTableCell: {
    fontSize: 11,
  },
  modalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  modalSubDesc: {
    fontSize: 12,
    lineHeight: 18,
  },
  // Inline Profile Map Styles
  inlineMapContainer: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    marginBottom: 16,
    overflow: 'hidden',
  },
  mapActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    gap: 8,
  },
  singlePinLocationBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#05c279',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    gap: 8,
    shadowColor: '#05c279',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  singlePinLocationBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  mapDoorstepBadge: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    right: 80,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    zIndex: 15,
  },
  mapDoorstepText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '600',
    flex: 1,
  },
  syncPinBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: 'rgba(5, 194, 121, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(5, 194, 121, 0.3)',
  },
  syncPinBtnText: {
    color: '#05c279',
    fontSize: 10,
    fontWeight: '700',
  },
  liveLocationBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#05c279',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 5,
  },
  liveLocationBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  openExternalMapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0084FF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 5,
  },
  openExternalMapBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  mapViewport: {
    height: 220,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  leafletMapCanvas: {
    height: 260,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    backgroundColor: '#E2E8F0',
  },
  leafletZoomControl: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 6,
    zIndex: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 4,
    overflow: 'hidden',
  },
  leafletZoomBtn: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  leafletZoomDivider: {
    height: 1,
    backgroundColor: '#E2E8F0',
  },
  leafletZoomText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#334155',
  },
  leafletLayerBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 32,
    height: 32,
    backgroundColor: '#FFFFFF',
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 4,
  },
  leafletCenterPinContainer: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  leafletPopupWrapper: {
    alignItems: 'center',
    marginBottom: -4,
    zIndex: 25,
  },
  leafletPopupCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    maxWidth: 240,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 6,
  },
  leafletPopupText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1E293B',
    flexShrink: 1,
  },
  leafletPopupBeak: {
    width: 0,
    height: 0,
    backgroundColor: 'transparent',
    borderStyle: 'solid',
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderBottomWidth: 0,
    borderTopWidth: 7,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: '#FFFFFF',
    marginTop: -1,
  },
  leafletPinTouch: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  leafletPinShadow: {
    width: 14,
    height: 4,
    borderRadius: 7,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    marginTop: -4,
  },
  leafletNudgePad: {
    position: 'absolute',
    bottom: 28,
    right: 10,
    backgroundColor: 'rgba(15, 23, 42, 0.82)',
    padding: 4,
    borderRadius: 8,
    alignItems: 'center',
    gap: 3,
    zIndex: 20,
  },
  leafletNudgeBtn: {
    width: 26,
    height: 26,
    borderRadius: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  leafletBottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 22,
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    zIndex: 15,
  },
  leafletStatusText: {
    color: '#94A3B8',
    fontSize: 9,
    fontWeight: '600',
  },
  leafletCoordsText: {
    color: '#38BDF8',
    fontSize: 9,
    fontWeight: '700',
  },
  leafletWatermarkText: {
    color: '#64748B',
    fontSize: 8,
    fontWeight: '500',
  },
  mapRoadH: {
    position: 'absolute',
    top: '48%',
    left: 0,
    right: 0,
    height: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  mapRoadV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: '46%',
    width: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  mapRoadDiag: {
    position: 'absolute',
    top: 20,
    left: -40,
    width: 320,
    height: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    transform: [{ rotate: '35deg' }],
  },
  mapGreenPark: {
    position: 'absolute',
    top: 15,
    right: 20,
    width: 65,
    height: 55,
    borderRadius: 10,
    backgroundColor: 'rgba(5, 194, 121, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(5, 194, 121, 0.3)',
  },
  mapCenterPinWrapper: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  mapPinPulseRing: {
    position: 'absolute',
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255, 59, 48, 0.22)',
    borderWidth: 1.5,
    borderColor: '#FF3B30',
  },
  mapPinShadow: {
    width: 12,
    height: 4,
    borderRadius: 6,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    marginTop: -4,
  },
  mapCoordinatesBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    zIndex: 15,
  },
  mapCoordinatesText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  mapNudgePad: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    padding: 6,
    borderRadius: 10,
    alignItems: 'center',
    gap: 4,
    zIndex: 15,
  },
  mapNudgeBtn: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapFooterNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginTop: 8,
  },
  mapFooterNoteText: {
    fontSize: 11,
    textAlign: 'center',
  },

  // Hamburger Menu on Header Styles
  headerHamburgerBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
    borderWidth: 1,
    position: 'relative',
  },
  hamburgerAlertDot: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FF453A',
  },

  // Right Sidebar Drawer Styles
  rightDrawerBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
  },
  rightDrawerContainer: {
    position: 'absolute',
    width: Math.min(340, SCREEN_WIDTH * 0.86),
    borderLeftWidth: 1,
    borderTopLeftRadius: 20,
    borderBottomLeftRadius: 20,
    display: 'flex',
    flexDirection: 'column',
    shadowColor: '#000',
    shadowOffset: { width: -4, height: 0 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 20,
  },
  rightDrawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  drawerHeaderProfile: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  drawerAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(0, 132, 255, 0.4)',
  },
  drawerProfileInfo: {
    marginLeft: 10,
    flex: 1,
  },
  drawerProviderName: {
    fontSize: 15,
    fontWeight: '700',
  },
  drawerBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 3,
  },
  drawerBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
  },
  drawerBadgePillText: {
    fontSize: 10,
    fontWeight: '700',
  },
  drawerCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerQuickRibbon: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  drawerRibbonItem: {
    alignItems: 'center',
    flex: 1,
  },
  drawerRibbonVal: {
    fontSize: 15,
    fontWeight: '800',
  },
  drawerRibbonLabel: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 1,
  },
  drawerRibbonDivider: {
    width: 1,
    height: 22,
  },
  drawerScrollView: {
    flex: 1,
  },
  drawerScrollContent: {
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  drawerSectionHeader: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 8,
    marginLeft: 4,
  },
  drawerMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 12,
    marginBottom: 4,
  },
  drawerMenuItemActive: {
    borderRadius: 12,
  },
  drawerMenuIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  drawerMenuTextBox: {
    flex: 1,
  },
  drawerMenuTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  drawerMenuSub: {
    fontSize: 11,
    fontWeight: '400',
    marginTop: 1,
  },
  drawerCountBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
    marginRight: 6,
  },
  drawerCountBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  drawerActionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 10,
    marginBottom: 3,
  },
  drawerActionIconBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  drawerFooter: {
    padding: 14,
    borderTopWidth: 1,
  },
  drawerLogoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    backgroundColor: 'rgba(255, 69, 58, 0.08)',
  },
  drawerLogoutBtnText: {
    color: '#FF453A',
    fontSize: 13,
    fontWeight: '700',
  },
  drawerSignInBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#0084FF',
  },
  drawerSignInBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  dutyTogglePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    paddingLeft: 12,
    paddingRight: 8,
    borderRadius: 999,
    borderWidth: 1,
    gap: 8,
  },
  dutyStatusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dutyToggleLabel: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  dutySwitchTrack: {
    width: 38,
    height: 22,
    borderRadius: 11,
    padding: 3,
    flexDirection: 'row',
    alignItems: 'center',
  },
  dutySwitchThumb: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
  },
  bottomSheetRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  bottomSheetBackdrop: {
    ...(StyleSheet.absoluteFill as any),
    backgroundColor: 'rgba(0, 0, 0, 0.62)',
  },
  bottomSheetCard: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    paddingTop: 12,
    paddingHorizontal: 22,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 20,
  },
  bottomSheetHandle: {
    width: 42,
    height: 4,
    borderRadius: 2,
    marginBottom: 18,
  },
  offDutyIconBadge: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: 'rgba(255, 69, 58, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 69, 58, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  offDutySheetTitle: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: 0.2,
    marginBottom: 8,
    textAlign: 'center',
  },
  offDutySheetBody: {
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 18,
    paddingHorizontal: 6,
  },
  offDutyWarningPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 18,
    width: '100%',
  },
  offDutyWarningText: {
    color: '#F59E0B',
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  offDutyActionsRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  offDutyStayBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  offDutyStayBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  offDutyConfirmBtn: {
    flex: 1.15,
    flexDirection: 'row',
    gap: 7,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: '#FF453A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  offDutyConfirmBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  earningsStripCard: {
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 16,
    borderWidth: 1,
  },
  earningsStripContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  earningsStripTextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    flex: 1,
    marginRight: 10,
  },
  earningsStripItemText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  earningsStripBullet: {
    marginHorizontal: 6,
    fontSize: 12,
  },
  earningsAnalyseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#30D158',
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 999,
    shadowColor: '#30D158',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 4,
    elevation: 3,
  },
  earningsAnalyseBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
});
