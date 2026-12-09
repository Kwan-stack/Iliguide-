import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, BadgeCheck, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Compass, Filter, Heart, MapPin, Menu, Search, ShieldCheck, Ticket as TicketIcon, UserRound, X } from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import { clearPasswordRecoveryUser, getPasswordRecoveryUserId, rememberPasswordRecoveryUser, supabase, supabaseConfigured } from './lib/supabase';
import { calculateBookingTotal, createHold, db, invokeFunction, loadAssignments, loadProfile, loadSites, loadSlots, loadTravelerProfiles, money, timeLabel, type Booking, type CreatedHold, type Profile, type Site, type Slot, type StaffAssignment, type Ticket as IssuedTicket, type TravelerProfile } from './lib/iliguide';
import { type Party } from './lib/pendingReservation';
import { emptyVisitorInformation, pwdVisitorInformationComplete, resizeVisitorInformation, visitorInformationComplete, visitorInformationPayload, type VisitorInformation } from './lib/visitorInformation';
import { bookingContactError } from './lib/bookingValidation';
import { buildAuthRedirectUrl } from './lib/authRedirect';
import { useSilentLoad } from './lib/useSilentLoad';
import { AuthDialog, type AuthMode } from './components/AuthDialog';
import { VisitorNotificationButton } from './components/VisitorNotificationButton';
import { deactivatePushSubscription, PushNotificationControl } from './components/PushNotificationControl';
import { StaffWorkspaceShell } from './components/StaffWorkspaceShell';
import { DisplayPreferencesMenu } from './components/DisplayPreferencesMenu';
import { useDisplayPreferences } from './components/DisplayPreferencesContext';
import { DetailSkeleton, PageSkeleton, SiteCardsSkeleton } from './components/LoadingSkeleton';
import { DestinationDetailShowcase } from './components/DestinationDetailShowcase';
import './components/DestinationMap.css';
import './components/VisitorGuide.css';
import { gatekeeperPath, isGatekeeperPath, parseGatekeeperRoute, type GatekeeperPage } from './lib/gatekeeperRoutes';
import { staffPageForRole, type AppPage } from './lib/actorRoutes';
import { announcementIdFromPath, authSuccessPath, canShowVisitorAuthModal, destinationSlugFromPath, isAnnouncementPath, isAuthPath, isKnownAppPath, isPasswordRecoveryRequest, isWorkspacePath, pageFromPath, passwordRecoveryTarget, staffLoginUrl, staffPortalPath, staffReturnPath, visitorAuthDismissPath, visitorLoginUrl, visitorReturnPath, visitorRoutePaths, STAFF_LOGIN_PATH, VISITOR_LOGIN_PATH } from './lib/appRoutes';
import { resolveSafeHomePath, safeNavigateBack } from './lib/safeNavigation';
import { buildDestinationShowcase, MIMBALOT_LOCAL_PHOTO_PATH } from './lib/mimbalotContent';
import { readCachedSites, saveCachedTicket, writeCachedSites } from './lib/offlineCache';
import { formatWeakNetworkError, withNetworkTimeout } from './lib/networkSafety';
const VisitorPages = lazy(() => import('./components/VisitorPages').then((module) => ({ default: module.VisitorPages })));
const StaffPages = lazy(() => import('./components/StaffPages').then((module) => ({ default: module.StaffPages })));
const DestinationLocator = lazy(() => import('./components/DestinationLocator'));
const OccupancyPanel = lazy(() => import('./components/OccupancyPanel'));
const DestinationMap = lazy(() => import('./components/DestinationMap'));
const VisitorBookingFlow = lazy(() => import('./components/VisitorBookingFlow').then((module) => ({ default: module.VisitorBookingFlow })));
const VisitorManualPaymentPage = lazy(() => import('./components/VisitorPaymentPages').then((module) => ({ default: module.VisitorManualPaymentPage })));
const BookingConfirmationPage = lazy(() => import('./components/VisitorPaymentPages').then((module) => ({ default: module.BookingConfirmationPage })));
const DestinationReviews = lazy(() => import('./components/ReviewPages').then((module) => ({ default: module.DestinationReviews })));
const VisitorPlanningHub = lazy(() => import('./components/VisitorPlanningHub').then((module) => ({ default: module.VisitorPlanningHub })));
const VisitorAnnouncementPages = lazy(() => import('./components/VisitorAnnouncementPages'));
import type { ManualPaymentSettings } from './components/VisitorBookingFlow';

type Page = AppPage;
type StaffPage = Extract<Page, GatekeeperPage | 'Activity' | 'Slots and closures' | 'Schedule & Operations' | 'Staff and accounts' | 'Sites and staff' | 'Payment verification' | 'Payment settings' | 'Feedback & Reviews' | 'Destination updates'>;
const todayPh = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const timePh = () => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Manila', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
const destinationPhotos: Record<string, { src: string; author: string; source: string; license: string; licenseUrl: string }> = {
  'tinago-falls': { src: '/falls/tinago-waterfall.webp', author: 'Muel04', source: 'https://commons.wikimedia.org/wiki/File:Tinago_falls_in_Iligan_City.jpg', license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/' },
  'timoga-cold-springs': { src: '/falls/timoga-spring-pool.webp', author: 'EcoVibe', source: 'https://commons.wikimedia.org/wiki/File:Mimars_Timoga_Spring_Pool_a_Natural_Spring.jpg', license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/' },
  'mimbalot-falls': { src: MIMBALOT_LOCAL_PHOTO_PATH, author: 'KishonShrill', source: 'https://commons.wikimedia.org/wiki/File:Iligan-city-mimbalot-falls-center-bottom.jpg', license: 'CC BY 4.0', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/' },
  'sikyop-agri-tourism-adventure': { src: '/falls/sikyop-underground-river.webp', author: 'Ada Marie Bahian / DOST Media Officer', source: 'https://pia.gov.ph/features/sikyop-agricultural-cooperative-growing-empowerment-in-the-highlands-of-rogongon/', license: 'PIA public-domain notice', licenseUrl: 'https://pia.gov.ph/features/sikyop-agricultural-cooperative-growing-empowerment-in-the-highlands-of-rogongon/' },
  'maria-cristina-falls': { src: '/falls/maria-cristina-falls.webp', author: 'Rolly Magpayo', source: 'https://commons.wikimedia.org/wiki/File:Maria_Cristina_Falls_Agus_River.jpg', license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/' },
  'maria-christina-falls': { src: '/falls/maria-cristina-falls.webp', author: 'Rolly Magpayo', source: 'https://commons.wikimedia.org/wiki/File:Maria_Cristina_Falls_Agus_River.jpg', license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/' },
};
const destinationPhoto = (slug: string) => destinationPhotos[slug];
const isPasswordRecoveryUrl = () => isPasswordRecoveryRequest(window.location.search, window.location.hash)
  || Boolean(getPasswordRecoveryUserId());
const cleanRecoveryCallbackUrl = () => {
  const url = new URL(window.location.href);
  const hash = new URLSearchParams(url.hash.slice(1));
  let changed = false;
  for (const key of ['code', 'token_hash', 'type', 'error', 'error_code', 'error_description']) {
    if (url.searchParams.has(key)) { url.searchParams.delete(key); changed = true; }
    if (hash.has(key)) { hash.delete(key); changed = true; }
  }
  for (const key of ['access_token', 'refresh_token', 'expires_in', 'expires_at', 'token_type']) {
    if (hash.has(key)) { hash.delete(key); changed = true; }
  }
  if (changed) {
    url.hash = hash.toString() ? `#${hash}` : '';
    window.history.replaceState(window.history.state, '', url.toString());
  }
};
const heroSlides = [
  { src: '/carousel/carousel1.webp', name: 'Tinago Falls', alt: 'Tinago Falls flowing through a forested gorge' },
  { src: '/carousel/carousel2.webp', name: 'Timoga Cold Spring', alt: 'Clear spring water at Timoga Cold Spring' },
  { src: '/carousel/carousel3.webp', name: 'Mimbalot Falls', alt: 'Mimbalot Falls surrounded by tropical greenery' },
  { src: '/carousel/carousel4.webp', name: 'Sikyop Agri-Tourism Adventure', alt: 'An underground cave attraction in Sikyop' },
] as const;
const savedSitesKey = (userId: string | null) => 'iliguide.saved-sites.' + (userId || 'guest');
const readSavedSiteIds = (userId: string | null): string[] => {
  try {
    const saved = JSON.parse(localStorage.getItem(savedSitesKey(userId)) || '[]');
    return Array.isArray(saved) ? [...new Set(saved.filter((id): id is string =>
      typeof id === 'string' && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id))) ] : [];
  } catch { return []; }
};
const isStaffPage = (page: Page): page is StaffPage => ['Overview', 'Reservations', 'Visitor Management', 'Scan and exit', 'Walk-in registration', 'Visitor Logbook', 'Capacity map', 'Duty details', 'Reports', 'Activity', 'Slots and closures', 'Schedule & Operations', 'Staff and accounts', 'Sites and staff', 'Duty roster', 'Payment verification', 'Payment settings', 'Feedback & Reviews', 'Destination updates', 'Change password'].includes(page);

export default function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const staffPasswordReset = location.pathname === STAFF_LOGIN_PATH && new URLSearchParams(location.search).get('mode') === 'reset';
  const [user, setUser] = useState<User | null>(null);
  const authUserId = useRef<string | null>(null);
  const [savedSiteIds, setSavedSiteIds] = useState<string[]>(() => readSavedSiteIds(null));
  const [profile, setProfile] = useState<Profile | null>(null);
  const [visitorAvatarUrl, setVisitorAvatarUrl] = useState('');
  const [travelers, setTravelers] = useState<TravelerProfile[]>([]);
  const [assignments, setAssignments] = useState<StaffAssignment[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [sitesLoaded, setSitesLoaded] = useState(false);
  const [page, setPage] = useState<Page>(() => pageFromPath(location.pathname));
  const [siteId, setSiteId] = useState('');
  const [date, setDate] = useState(todayPh());
  const [bookingAvailability, setBookingAvailability] = useState({ siteId: '', date: '', allowed: false, reason: 'Checking availability…' });
  const [slots, setSlots] = useState<Slot[]>([]);
  const [selectedSlotId, setSelectedSlotId] = useState('');
  const [preferredSlotStart, setPreferredSlotStart] = useState<string | null>(null);
  const [bookingStep, setBookingStep] = useState(0);
  const [paymentSettings, setPaymentSettings] = useState<ManualPaymentSettings | null>(null);
  const [party, setParty] = useState<Party>({ adults: 1, children: 0, pwd: 0 });
  const [paymentMethod, setPaymentMethod] = useState<'online' | 'onsite'>('online');
  const [paymentApplication, setPaymentApplication] = useState<'gcash' | 'maya'>('gcash');
  const [visitorInformation, setVisitorInformation] = useState<VisitorInformation[]>(() => emptyVisitorInformation(1));
  const [visitor, setVisitor] = useState({ name: '', email: '', phone: '' });
  const [search, setSearch] = useState('');
  const [destinationQuery, setDestinationQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [authMode, setAuthMode] = useState<AuthMode>(() => isPasswordRecoveryUrl() ? 'reset' : null);
  const [passwordRecovery, setPasswordRecovery] = useState(isPasswordRecoveryUrl);
  const [passwordRecoveryError, setPasswordRecoveryError] = useState(() => {
    const query = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.slice(1));
    return isPasswordRecoveryRequest(window.location.search, window.location.hash)
      && (query.has('error') || query.has('error_code') || query.has('error_description') || hash.has('error') || hash.has('error_code') || hash.has('error_description'))
      ? 'This password reset link is invalid or has expired. Please request a new link to continue.' : '';
  });
  const [mobileNav, setMobileNav] = useState(false);
  const [toast, setToast] = useState('');
  const [dataError, setDataError] = useState('');
  const [busy, setBusy] = useState(false);
  const reserveLockRef = useRef(false);
  const [accountReady, setAccountReady] = useState(false);
  const [activeBooking, setActiveBooking] = useState<Booking | null>(null);
  const [activeTicket, setActiveTicket] = useState<IssuedTicket | null>(null);
  const [activeGuestCode, setActiveGuestCode] = useState('');

  useEffect(() => {
    try { Object.keys(localStorage).filter((key) => key.startsWith('iliguide.access.')).forEach((key) => localStorage.removeItem(key)); } catch { /* storage may be unavailable */ }
    try { localStorage.removeItem('iliguide.pending-reservation'); localStorage.removeItem('iliguide.pending-visitor-information'); } catch { /* storage may be unavailable */ }
  }, []);

  const staffRole = user && profile?.account_status === 'active' && profile.role !== 'visitor' ? profile.role : null;
  const role: Profile['role'] = profile?.account_status === 'active' ? profile.role : 'visitor';
  useEffect(() => {
    if (!supabaseConfigured || role !== 'visitor' || !user || !profile?.avatar_path) { setVisitorAvatarUrl(''); return; }
    let active = true;
    void db().storage.from('visitor-avatars').createSignedUrl(profile.avatar_path, 3600)
      .then(({ data }) => { if (active) setVisitorAvatarUrl(data?.signedUrl ?? ''); })
      .catch(() => { if (active) setVisitorAvatarUrl(''); });
    return () => { active = false; };
  }, [profile?.avatar_path, role, user?.id]);
  const activeSite = sites.find((site) => site.id === siteId) ?? null;
  const updateBookingAvailability = useCallback((nextSiteId: string, nextDate: string, allowed: boolean, reason: string) => {
    setBookingAvailability((current) => current.siteId === nextSiteId && current.date === nextDate && current.allowed === allowed && current.reason === reason
      ? current : { siteId: nextSiteId, date: nextDate, allowed, reason });
  }, []);
  const slotScope = `${activeSite?.id ?? 'no-site'}:${date}`;
  const previousSlotScope = useRef(slotScope);
  const [slotsLoading, finishSlotsLoading] = useSilentLoad(slotScope);
  const gatekeeperAssignments = assignments.filter((assignment) => assignment.staff_role === 'gatekeeper' && assignment.is_active);
  const assignedGatekeeperSite = gatekeeperAssignments.length === 1
    ? sites.find((site) => site.id === gatekeeperAssignments[0].site_id) ?? null : null;
  const toastTimerRef = useRef<number | null>(null);
  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setToast('');
    }, 4000);
  }, []);
  const markRecoverySession = useCallback((userId: string) => {
    rememberPasswordRecoveryUser(userId);
    setPasswordRecovery(true);
    setPasswordRecoveryError('');
    setAuthMode('reset');
    cleanRecoveryCallbackUrl();
    navigate(`${window.location.pathname}${window.location.search}${window.location.hash}`, { replace: true });
  }, [navigate]);
  const finishVisitorPasswordReset = async () => {
    if (!supabase) return;
    notify('Password updated. Sign in with your new password.');
    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) { notify('Password updated. Sign out, then sign in with your new password.'); return; }
    } catch {
      notify('Password updated. Sign out, then sign in with your new password.');
      return;
    }
    clearPasswordRecoveryUser();
    setPasswordRecovery(false);
    setPasswordRecoveryError('');
    setAuthMode('login');
    navigate(VISITOR_LOGIN_PATH, { replace: true });
  };
  useEffect(() => () => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
  }, []);
  const go = useCallback((next: Page, scheduleTab?: 'duty' | 'hours' | 'capacity') => {
    const allowed = staffPageForRole(role, next);
    if (allowed === 'Account' && !user) {
      setPage('Visitor login');
      navigate(visitorLoginUrl('/account'));
      setMobileNav(false);
      return;
    }
    setPage(allowed);
    if (role === 'gatekeeper') {
      if (assignedGatekeeperSite) navigate(gatekeeperPath(assignedGatekeeperSite.slug, allowed as GatekeeperPage));
    } else if (role === 'site_admin' || role === 'tourism_office') {
      const route = staffPortalPath(role, allowed);
      navigate(route + (allowed === 'Schedule & Operations' && role === 'tourism_office' && scheduleTab ? `?tab=${scheduleTab}` : ''));
    } else if (allowed === 'Destination') {
      const slug = activeSite?.slug;
      navigate(slug ? `/destinations/${encodeURIComponent(slug)}` : '/');
    } else if (allowed === 'Booking') {
      const slug = activeSite?.slug;
      navigate(slug ? `/destinations/${encodeURIComponent(slug)}/book` : '/destinations');
    } else navigate(visitorRoutePaths[allowed] ?? '/');
    setMobileNav(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeSite?.slug, assignedGatekeeperSite, navigate, role, user]);

  useEffect(() => {
    setVisitorInformation((current) => resizeVisitorInformation(current, party.adults + party.children));
  }, [party.adults, party.children]);

  useEffect(() => {
    if (previousSlotScope.current !== slotScope) { setSlots([]); setSelectedSlotId(''); }
    previousSlotScope.current = slotScope;
  }, [slotScope]);

  const reloadSites = useCallback(async (nextRole: Profile['role'] = 'visitor', nextAssignments: StaffAssignment[] = []) => {
    if (!supabaseConfigured) { setSites([]); setSitesLoaded(true); return; }
    const cacheScope = nextRole === 'visitor' ? 'visitor' : `staff-${nextRole}`;
    const cached = typeof window !== 'undefined' ? readCachedSites(cacheScope, window.localStorage) : null;
    if (cached && cached.sites.length > 0) {
      setSites((current) => (current.length ? current : cached.sites));
      setSitesLoaded(true);
      const cachedPermitted = nextRole === 'visitor' ? cached.sites : cached.sites.filter((site) =>
        nextRole === 'tourism_office' || nextAssignments.some((assignment) => assignment.site_id === site.id),
      );
      setSiteId((current) => cachedPermitted.some((site) => site.id === current) ? current : cachedPermitted[0]?.id ?? '');
    }
    try {
      const rows = await withNetworkTimeout(loadSites(nextRole !== 'visitor'), 14000, 'Loading destinations');
      let scopedRows = rows;
      if (nextRole === 'tourism_office') {
        const { data: organization, error } = await db().from('management_organizations').select('id').eq('authority', 'tourism_office').maybeSingle();
        if (error) throw error;
        scopedRows = rows.filter((site) => site.management_organization_id === organization?.id);
      }
      setSites(scopedRows);
      setSitesLoaded(true);
      setDataError('');
      if (typeof window !== 'undefined') {
        writeCachedSites(cacheScope, scopedRows, window.localStorage);
      }
      const permitted = nextRole === 'visitor' ? scopedRows : scopedRows.filter((site) =>
        nextRole === 'tourism_office' || nextAssignments.some((assignment) => assignment.site_id === site.id),
      );
      setSiteId((current) => permitted.some((site) => site.id === current) ? current : permitted[0]?.id ?? '');
    } catch (error) {
      setSitesLoaded(true);
      setDataError(
        cached && cached.sites.length > 0
          ? formatWeakNetworkError(error, 'Showing saved destination details while connection recovers.')
          : formatWeakNetworkError(error, 'Could not load destinations.'),
      );
    }
  }, []);

  const applyUser = useCallback(async (nextUser: User | null) => {
    authUserId.current = nextUser?.id ?? null;
    setAccountReady(false);
    setUser(nextUser);
    if (nextUser) setPage((current) => current === 'Landing' ? 'Discover' : current);
    if (!nextUser) {
      setProfile(null);
      setAssignments([]);
      setTravelers([]);
      setVisitor({ name: '', email: '', phone: '' });
      setActiveBooking(null);
      setActiveTicket(null);
      setActiveGuestCode('');
      setAccountReady(true);
      return;
    }
    try {
      const nextProfile = await loadProfile(nextUser.id);
      setProfile(nextProfile);
      if (nextProfile?.account_status === 'active' && nextProfile.role !== 'visitor') {
        void invokeFunction<{ accepted: number }>('accept-staff-invitation', {}).catch((error) => {
          console.warn('Could not update staff invitation status', error);
        });
      }
      setVisitor({
        name: nextProfile?.full_name || String(nextUser.user_metadata?.full_name ?? ''),
        email: nextUser.email ?? '',
        phone: nextProfile?.phone ?? String(nextUser.user_metadata?.phone ?? ''),
      });
      const nextAssignments = nextProfile && nextProfile.role !== 'visitor'
        ? await loadAssignments(nextUser.id) : [];
      const nextTravelers = nextProfile?.role === 'visitor' ? await loadTravelerProfiles(nextUser.id) : [];
      setAssignments(nextAssignments);
      setTravelers(nextTravelers);
      await reloadSites(nextProfile?.account_status === 'active' ? nextProfile.role : 'visitor', nextAssignments);
    } catch (error) {
      setDataError(error instanceof Error ? error.message : 'Could not load the account.');
    } finally {
      setAccountReady(true);
    }
  }, [reloadSites]);

  useEffect(() => {
    const auth = supabase;
    if (!auth) { setAccountReady(true); return; }
    let active = true;
    void auth.auth.getSession().then(({ data, error }) => {
      if (error) throw error;
      if (!active) return;
      authUserId.current = data.session?.user.id ?? null;
      void applyUser(data.session?.user ?? null);
      const url = new URL(window.location.href);
      const hash = new URLSearchParams(url.hash.slice(1));
      const recoveryCallback = isPasswordRecoveryRequest(url.search, url.hash);
      const callbackError = url.searchParams.get('error_description') || url.searchParams.get('error')
        || hash.get('error_description') || hash.get('error');
      let changed = false;
      for (const key of ['error', 'error_code', 'error_description']) {
        if (url.searchParams.has(key)) { url.searchParams.delete(key); changed = true; }
        if (hash.has(key)) { hash.delete(key); changed = true; }
      }
      if (changed) {
        url.hash = hash.toString() ? '#' + hash.toString() : '';
        window.history.replaceState(window.history.state, '', url.toString());
      }
      if (callbackError && recoveryCallback) {
        setPasswordRecovery(true);
        setPasswordRecoveryError('This password reset link is invalid or has expired. Please request a new link to continue.');
        setAuthMode('reset');
      } else if (callbackError) { setAuthMode('login'); notify('This authentication link is invalid or has expired.'); }
    }).catch(() => {
      if (active) {
        setAccountReady(true);
        setAuthMode('login');
        notify('Could not restore the sign-in session. Please log in again.');
      }
    });
    const { data: { subscription } } = auth.auth.onAuthStateChange((event, session) => {
      if (active && ['SIGNED_IN', 'SIGNED_OUT', 'USER_UPDATED', 'PASSWORD_RECOVERY'].includes(event)) {
        authUserId.current = session?.user.id ?? null;
        setAccountReady(false);
        if (event === 'SIGNED_IN' && !getPasswordRecoveryUserId() && !isPasswordRecoveryRequest(window.location.search, window.location.hash)) setAuthMode(null);
        if (event === 'PASSWORD_RECOVERY' && session?.user.id) {
          markRecoverySession(session.user.id);
        }
        if (event === 'SIGNED_OUT') { clearPasswordRecoveryUser(); setPasswordRecovery(false); }
        window.setTimeout(() => { if (active) void applyUser(session?.user ?? null); }, 0);
      }
    });
    const syncSession = () => {
      if (document.visibilityState !== 'visible') return;
      void auth.auth.getSession().then(({ data, error }) => {
        const nextUser = data.session?.user ?? null;
        if (!active || error || (nextUser?.id ?? null) === authUserId.current) return;
        authUserId.current = nextUser?.id ?? null;
        if (nextUser && !getPasswordRecoveryUserId() && !isPasswordRecoveryRequest(window.location.search, window.location.hash)) setAuthMode(null);
        void applyUser(nextUser);
      }).catch(() => {});
    };
    window.addEventListener('focus', syncSession);
    document.addEventListener('visibilitychange', syncSession);
    return () => {
      active = false;
      subscription.unsubscribe();
      window.removeEventListener('focus', syncSession);
      document.removeEventListener('visibilitychange', syncSession);
    };
  }, [applyUser, markRecoverySession, notify]);

  useEffect(() => { void reloadSites(role, assignments); }, [role, assignments, reloadSites]);

  useEffect(() => {
    if (!accountReady) return;
    if (passwordRecovery) {
      const recoveryRole = profile?.role ?? (location.pathname === STAFF_LOGIN_PATH ? 'gatekeeper' : 'visitor');
      const resetPath = passwordRecoveryTarget(recoveryRole, location.search, location.hash);
      setAuthMode((current) => current === 'forgot' ? current : 'reset');
      setPage(recoveryRole === 'visitor' ? 'Visitor login' : 'Staff login');
      if (`${location.pathname}${location.search}${location.hash}` !== resetPath) navigate(resetPath, { replace: true });
      return;
    }
    if (staffPasswordReset) { setPage('Staff login'); return; }
    const path = location.pathname;
    const workspacePath = isWorkspacePath(path);
    const gatekeeperPathRequested = isGatekeeperPath(path);
    if (!user) {
      if (workspacePath || gatekeeperPathRequested) {
        setPage('Staff login');
        setAuthMode('login');
        if (path !== STAFF_LOGIN_PATH) navigate(staffLoginUrl(path), { replace: true });
      } else {
        if (!isKnownAppPath(path)) {
          setPage('Landing');
          navigate('/', { replace: true });
          return;
        }
        const routePage = pageFromPath(path);
        if (['Booking', 'Payment', 'Booking confirmation'].includes(routePage)) {
          setPage('Visitor login'); setAuthMode((current) => current ?? 'login');
          navigate(visitorLoginUrl(path), { replace: true });
          return;
        }
        if (path === VISITOR_LOGIN_PATH) {
          const nextPath = visitorAuthDismissPath(new URLSearchParams(location.search).get('next'));
          setPage(pageFromPath(nextPath));
          setAuthMode((current) => current ?? 'login');
          const slug = destinationSlugFromPath(nextPath);
          const destination = sites.find((site) => site.slug === slug);
          if (destination) setSiteId(destination.id);
          return;
        }
        setPage(routePage);
        if (routePage === 'Staff login') setAuthMode((current) => current ?? 'login');
        if (routePage === 'Destination' || routePage === 'Booking') {
          const slug = destinationSlugFromPath(path);
          const destination = sites.find((site) => site.slug === slug);
          if (destination) setSiteId(destination.id);
          else if (sitesLoaded) { setPage('Discover'); navigate('/', { replace: true }); }
        }
      }
      return;
    }

    if (role === 'visitor') {
      if (workspacePath || gatekeeperPathRequested || path === STAFF_LOGIN_PATH) {
        setPage('Staff login');
        if (path !== STAFF_LOGIN_PATH) navigate(staffLoginUrl(path), { replace: true });
        return;
      }
      if (!isKnownAppPath(path)) {
        setPage('Discover');
        navigate('/', { replace: true });
        return;
      }
      if (path === VISITOR_LOGIN_PATH) {
        const nextPath = visitorReturnPath(new URLSearchParams(location.search).get('next'));
        const nextPage = pageFromPath(nextPath);
        setPage(nextPage === 'Landing' ? 'Discover' : nextPage);
        const slug = destinationSlugFromPath(nextPath);
        const destination = sites.find((site) => site.slug === slug);
        if (destination) setSiteId(destination.id);
        navigate(nextPath, { replace: true });
        return;
      }
      const routePage = pageFromPath(path);
      setPage(routePage === 'Landing' ? 'Discover' : routePage);
      if (routePage === 'Destination' || routePage === 'Booking') {
        const slug = destinationSlugFromPath(path);
        const destination = sites.find((site) => site.slug === slug);
        if (destination) setSiteId(destination.id);
        else if (sitesLoaded) { setPage('Discover'); navigate('/', { replace: true }); }
      }
      return;
    }

    if (role === 'gatekeeper') {
      if (workspacePath || gatekeeperAssignments.length !== 1 || !assignedGatekeeperSite) {
        setSiteId('');
        setPage('Overview');
        if (path !== '/gatekeeper/access') navigate('/gatekeeper/access', { replace: true });
        return;
      }
      const requestedPath = isAuthPath(path) ? staffReturnPath(new URLSearchParams(location.search).get('next')) : path;
      const route = parseGatekeeperRoute(requestedPath);
      if (!route || route.siteSlug !== assignedGatekeeperSite.slug) {
        setSiteId(assignedGatekeeperSite.id);
        setPage('Overview');
        navigate(gatekeeperPath(assignedGatekeeperSite.slug, 'Overview'), { replace: true });
        return;
      }
      const nextPage = staffPageForRole(role, route.page) as GatekeeperPage;
      setSiteId(assignedGatekeeperSite.id);
      setPage(nextPage);
      if (nextPage !== route.page) navigate(gatekeeperPath(assignedGatekeeperSite.slug, nextPage), { replace: true });
      return;
    }

    const requestedPath = isAuthPath(path) ? staffReturnPath(new URLSearchParams(location.search).get('next')) || staffPortalPath(role, 'Overview') : path;
    if (!isWorkspacePath(requestedPath)) {
      setPage('Overview');
      navigate(staffPortalPath(role, 'Overview'), { replace: true });
      return;
    }
    const requestedPage = pageFromPath(requestedPath);
    const nextPage = staffPageForRole(role, requestedPage);
    setPage(nextPage);
    const legacyTab = role === 'tourism_office' && requestedPage === 'Slots and closures' ? 'hours'
      : role === 'tourism_office' && requestedPage === 'Duty roster' ? 'duty' : '';
    const canonicalPath = staffPortalPath(role, nextPage);
    const nextPath = path === canonicalPath ? path : canonicalPath + (legacyTab ? `?tab=${legacyTab}` : '');
    if (nextPath !== path) navigate(nextPath, { replace: true });
  }, [accountReady, assignedGatekeeperSite, gatekeeperAssignments.length, location.hash, location.pathname, location.search, navigate, notify, passwordRecovery, profile, role, sites, sitesLoaded, staffPasswordReset, user]);

  useEffect(() => {
    const slug = destinationSlugFromPath(location.pathname);
    if (!slug || !sites.length) return;
    const destination = sites.find((site) => site.slug === slug);
    if (destination) setSiteId(destination.id);
  }, [location.pathname, sites]);

  /* Protected staff routes use their own sign-in entry point. */
  useEffect(() => {
    if (!user && (isWorkspacePath(location.pathname) || isGatekeeperPath(location.pathname) || isAuthPath(location.pathname))) {
      setAuthMode((current) => current ?? 'login');
    }
  }, [location.pathname, user]);

  useEffect(() => {
    if (!mobileNav) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileNav(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileNav]);

  useEffect(() => {
    if (!user) { setSavedSiteIds(readSavedSiteIds(null)); return; }
    let active = true;
    const localIds = [...new Set([...readSavedSiteIds(user.id), ...readSavedSiteIds(null)])];
    void (async () => {
      const { data, error } = await db().from('visitor_saved_sites').select('site_id').eq('user_id', user.id);
      if (error) throw error;
      const validLocalIds = localIds.length
        ? await db().from('tourism_sites').select('id').in('id', localIds).then(({ data: rows, error: siteError }) => {
            if (siteError) throw siteError;
            return (rows ?? []).map((row) => row.id as string);
          })
        : [];
      if (validLocalIds.length) {
        const { error: saveError } = await db().from('visitor_saved_sites').upsert(
          validLocalIds.map((site_id) => ({ user_id: user.id, site_id })),
          { onConflict: 'user_id,site_id', ignoreDuplicates: true },
        );
        if (saveError) throw saveError;
      }
      const merged = [...new Set([...(data ?? []).map((row) => row.site_id as string), ...validLocalIds])];
      if (!active) return;
      setSavedSiteIds(merged);
      try {
        localStorage.setItem(savedSitesKey(user.id), JSON.stringify(merged));
        localStorage.removeItem(savedSitesKey(null));
      } catch { /* storage may be unavailable */ }
    })().catch((error) => {
      if (active) { setSavedSiteIds(localIds); notify(error instanceof Error ? error.message : 'Saved places could not sync.'); }
    });
    return () => { active = false; };
  }, [user?.id]);

  const toggleSavedSite = async (siteId: string) => {
    const saved = savedSiteIds.includes(siteId);
    if (user) {
      const result = saved
        ? await db().from('visitor_saved_sites').delete().eq('user_id', user.id).eq('site_id', siteId)
        : await db().from('visitor_saved_sites').upsert({ user_id: user.id, site_id: siteId }, { onConflict: 'user_id,site_id', ignoreDuplicates: true });
      if (result.error) { notify(result.error.message); return; }
    }
    const next = saved ? savedSiteIds.filter((id) => id !== siteId) : [...savedSiteIds, siteId];
    setSavedSiteIds(next);
    try { localStorage.setItem(savedSitesKey(user?.id ?? null), JSON.stringify(next)); } catch { /* storage may be unavailable */ }
  };

  useEffect(() => {
    if (!activeSite || (page !== 'Destination' && page !== 'Booking')) {
      if (!activeSite) { setSlots([]); finishSlotsLoading(); }
      return;
    }
    if (!supabaseConfigured) { setSlots([]); finishSlotsLoading(); return; }
    let active = true;
    const refresh = () => void loadSlots(activeSite.id, date, date)
      .then((rows) => { if (active) setSlots(rows); })
      .catch((error) => { if (active) setDataError(error instanceof Error ? error.message : 'Could not load available times.'); })
      .finally(() => { if (active) finishSlotsLoading(); });
    refresh();
    const timer = window.setInterval(refresh, 15000);
    return () => { active = false; window.clearInterval(timer); };
  }, [activeSite?.id, date, finishSlotsLoading, page]);

  const permittedSites = useMemo(() => role === 'visitor' || role === 'tourism_office'
    ? sites
    : role === 'gatekeeper' && assignments.filter((assignment) => assignment.staff_role === 'gatekeeper' && assignment.is_active).length !== 1
      ? [] : sites.filter((site) => assignments.some((assignment) => assignment.site_id === site.id)), [assignments, role, sites]);
  const categories = useMemo(() => ['All', ...new Set(sites.map((site) => site.category))], [sites]);
  const visibleSites = useMemo(() => permittedSites.filter((site) =>
    (category === 'All' || site.category === category) &&
    (site.name + ' ' + site.address + ' ' + site.category).toLowerCase().includes(search.toLowerCase()),
  ), [category, permittedSites, search]);
  const destinationSites = useMemo(() => permittedSites.filter((site) => category === 'All' || site.category === category), [category, permittedSites]);
  const today = todayPh();
  const availableSlots = (slotsLoading ? [] : slots).filter((slot) => slot.status === 'open' && slot.remaining_capacity >= party.adults + party.children
    && (slot.slot_date > today || (slot.slot_date === today && slot.ends_at.slice(0, 5) > timePh())));
  const preferredSlot = preferredSlotStart ? availableSlots.find((slot) => slot.starts_at.slice(0, 5) === preferredSlotStart) : null;
  const selectedSlot = availableSlots.find((slot) => slot.slot_id === selectedSlotId)?.slot_id ?? preferredSlot?.slot_id ?? [...availableSlots].sort((a, b) => b.remaining_capacity - a.remaining_capacity)[0]?.slot_id ?? '';
  const bookingTotal = activeSite ? calculateBookingTotal(activeSite.adult_fee, activeSite.child_fee, activeSite.pwd_discount_percent, party.adults, party.children, party.pwd) : 0;

  useEffect(() => {
    if (page !== 'Booking' || !user || !supabaseConfigured || !activeSite) return;
    let active = true;
    setPaymentSettings(null);
    void Promise.all([
      db().from('tourism_payment_settings').select('demo_mode,payment_window_minutes').eq('id', true).maybeSingle(),
      db().from('site_demo_payment_settings').select('gcash_enabled,gcash_account_name,gcash_account_identifier,maya_enabled,maya_account_name,maya_account_identifier,onsite_instructions').eq('site_id', activeSite.id).maybeSingle(),
    ]).then(([globalResult, siteResult]) => {
      if (!active) return;
      if (globalResult.error || siteResult.error) notify(globalResult.error?.message ?? siteResult.error?.message ?? 'Could not load payment settings.');
      else if (globalResult.data && siteResult.data) {
        const demoAccountName = `${activeSite.name} Demo Account`;
        const next = { ...globalResult.data, ...siteResult.data } as ManualPaymentSettings;
        if (next.gcash_account_name === 'Illiguide Demo Tourism Office') next.gcash_account_name = demoAccountName;
        if (next.maya_account_name === 'Illiguide Demo Tourism Office') next.maya_account_name = demoAccountName;
        setPaymentSettings(next);
      } else setPaymentSettings(null);
    });
    return () => { active = false; };
  }, [activeSite?.id, notify, page, user?.id]);

  const openSite = (site: Site, preservePlan = false, preferredStart?: string) => {
    setSiteId(site.id);
    setSelectedSlotId(''); setBookingStep(0);
    setPreferredSlotStart(preferredStart ?? null);
    if (!preservePlan) { setParty({ adults: 1, children: 0, pwd: 0 }); setVisitorInformation(emptyVisitorInformation(1)); }
    setPage('Destination');
    navigate(`/destinations/${encodeURIComponent(site.slug)}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const reserve = async () => {
    if (reserveLockRef.current) return;
    if (!supabaseConfigured || !supabase) { notify('Add the Supabase project URL and publishable key to .env.local first.'); return; }
    if (!user) { navigate(visitorLoginUrl(location.pathname)); return; }
    if (profile?.account_status !== 'active' || profile.role !== 'visitor') { notify('Only active visitor accounts can make a reservation.'); return; }
    if (!activeSite || !selectedSlot) { notify('No booking capacity is available for this date.'); return; }
    if (!activeSite.fee_information_confirmed) { notify('Reservations are unavailable until this destination confirms its current fees.'); return; }
    if (!visitorInformationComplete(visitorInformation, activeSite.slug)) { notify('Complete visitor information for everyone in the reservation.'); return; }
    const pwdEnabled = activeSite.pwd_discount_percent > 0 && (activeSite.adult_fee > 0 || activeSite.child_fee > 0);
    const pwdCount = pwdEnabled ? party.pwd : 0;
    if (!pwdVisitorInformationComplete(visitorInformation, pwdCount, pwdEnabled)) { notify('Match PWD claims to the selected count. Add a category and valid ID photo for each claim, or remove that visitor’s discount claim.'); return; }
    if (party.adults < 1 || party.adults + party.children > activeSite.max_per_booking || pwdCount > party.adults + party.children) {
      notify('Check the visitor count for this destination.'); return;
    }
    if (!accountReady) { notify('Checking your account details. Try again in a moment.'); return; }
    const bookingContact = {
      name: visitor.name.trim() || visitorInformation[0]?.fullName.trim() || profile?.full_name?.trim() || '',
      email: visitor.email.trim() || user.email?.trim() || '',
      phone: visitor.phone.trim() || profile?.phone?.trim() || '',
    };
    const contactError = bookingContactError(bookingContact.name, bookingContact.email, bookingContact.phone);
    if (contactError) { notify(contactError); return; }
    reserveLockRef.current = true;
    setBusy(true);
    let createdHold: CreatedHold | null = null;
    let confirmed = false;
    const uploadedPwdPaths: string[] = [];
    try {
      const hold: CreatedHold = await withNetworkTimeout(createHold({
        slotId: selectedSlot,
        name: bookingContact.name,
        adults: party.adults,
        children: party.children,
        pwdCount,
        email: bookingContact.email,
        phone: bookingContact.phone,
        visitors: visitorInformationPayload(visitorInformation, activeSite.slug),
      }), 18000, 'Creating your reservation hold');
      createdHold = hold;
      if (pwdCount > 0) {
        const pwdRecords: Array<{ sequence_number: number; disability_category: string; image_path: string }> = [];
        for (const [index, person] of visitorInformation.entries()) {
          if (!person.isPwd || !person.pwdIdPhoto) continue;
          setVisitorInformation((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, pwdIdUploading: true } : row));
          const extension = person.pwdIdPhoto.type === 'image/jpeg' ? 'jpg' : person.pwdIdPhoto.type === 'image/png' ? 'png' : 'webp';
          const path = `${user.id}/${hold.booking_id}/${index + 1}.${extension}`;
          uploadedPwdPaths.push(path);
          const { error: uploadError } = await db().storage.from('pwd-id-documents').upload(path, person.pwdIdPhoto, { contentType: person.pwdIdPhoto.type, upsert: false });
          if (uploadError) throw uploadError;
          setVisitorInformation((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, pwdIdUploading: false } : row));
          pwdRecords.push({ sequence_number: index + 1, disability_category: person.disabilityCategory, image_path: path });
        }
        const { error: submitError } = await db().rpc('submit_pwd_verifications', { p_booking_id: hold.booking_id, p_records: pwdRecords });
        if (submitError) throw submitError;
      }
      const token = hold.guest_access_token ?? '';
      setActiveGuestCode(token);
      if (hold.total_amount <= 0) {
        const { error } = await db().rpc('confirm_reservation_without_payment', { p_booking_id: hold.booking_id });
        if (error) throw error;
        confirmed = true;
      } else if (paymentMethod === 'onsite') {
        const { error } = await db().rpc('confirm_onsite_booking', { p_booking_id: hold.booking_id });
        if (error) throw error;
        confirmed = true;
      } else {
        const { error: paymentError } = await db().rpc('begin_manual_payment', {
          p_booking_id: hold.booking_id, p_payment_application: paymentApplication,
        });
        if (paymentError) throw paymentError;
        setPage('Payment');
        navigate(`/payment/${encodeURIComponent(hold.booking_reference)}`);
        return;
      }
      setVisitorInformation(emptyVisitorInformation(party.adults + party.children));
      if (bookingContact.email && hold.total_amount <= 0) void invokeFunction('send-booking-email', {
        booking_reference: hold.booking_reference, event: 'confirmed',
      }).catch(() => notify('Reservation confirmed, but the confirmation email could not be sent.'));
      const { data, error: lookupError } = await db().rpc('lookup_booking', {
        p_booking_reference: hold.booking_reference,
        p_guest_access_token: token || null,
      });
      if (lookupError) throw lookupError;
      const booking = ((data ?? []) as Booking[])[0];
      if (!booking) throw new Error('Reservation confirmed, but booking details could not be loaded.');
      setActiveBooking(booking);
      setPage('Booking confirmation');
      navigate(`/booking-confirmation/${encodeURIComponent(hold.booking_reference)}`);
      notify(hold.total_amount <= 0 ? 'Free reservation confirmed.' : 'Booking registered. Pay at the destination.');
    } catch (error) {
      setVisitorInformation((current) => current.map((row) => ({ ...row, pwdIdUploading: false })));
      if (createdHold && !confirmed) {
        try { if (uploadedPwdPaths.length) await db().storage.from('pwd-id-documents').remove(uploadedPwdPaths); } catch { /* Best effort rollback; private retention policy cleans up failed uploads. */ }
        try { await db().rpc('cancel_pwd_booking_hold', { p_booking_id: createdHold.booking_id }); } catch { /* The hold still expires automatically. */ }
      }
      const message = formatWeakNetworkError(error, 'Could not create the booking hold.');
      if (confirmed) { setActiveBooking(null); go('Bookings'); }
      notify(message + (createdHold && !confirmed ? ' The reservation hold expires in ten minutes.' : ''));
    } finally { reserveLockRef.current = false; setBusy(false); }
  };

  const signOut = async () => {
    if (!supabase) return;
    try {
      if (user) await deactivatePushSubscription(user.id).catch(() => undefined);
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      setAuthMode(null);
      setPage(role === 'visitor' ? 'Discover' : 'Staff login');
      navigate(role === 'visitor' ? '/' : STAFF_LOGIN_PATH, { replace: true });
      notify('You are signed out.');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not sign out. Try again.');
    }
  };
  const makeTicket = async (booking: Booking, token = activeGuestCode) => {
    setBusy(true);
    try {
      const ticket = await withNetworkTimeout(
        invokeFunction<{ token: string; booking: Booking }>('ticket', {
          booking_reference: booking.booking_reference,
          guest_access_token: token || null,
        }),
        14000,
        'Loading your QR ticket',
      );
      const issued = ticket as unknown as IssuedTicket;
      const mergedBooking = { ...booking, ...ticket.booking };
      setActiveTicket(issued);
      setActiveBooking(mergedBooking);
      if (typeof window !== 'undefined' && user?.id) {
        saveCachedTicket(user.id, mergedBooking, issued, window.localStorage);
      }
      go('Tickets');
    } catch (error) { notify(formatWeakNetworkError(error, 'Could not issue the ticket.')); }
    finally { setBusy(false); }
  };

  const nav = role === 'visitor'
    ? [['Discover', 'Discover'], ['Destinations', 'Destinations'], ['Destination map', 'Destination map'], ['How it works', 'How it works'], ['My bookings', 'Bookings']] as const
    : [];
  const staffLoginRoute = location.pathname === STAFF_LOGIN_PATH;
  const visitorLoginRoute = location.pathname === VISITOR_LOGIN_PATH;
  const visitorRecoveryPage = passwordRecovery && !staffLoginRoute && !staffRole;
  const authPage = staffLoginRoute || passwordRecovery;
  const authNext = new URLSearchParams(location.search).get('next');
  const authReturnTo = buildAuthRedirectUrl(`${location.pathname}${location.search}`);
  const visitorAuthModalOpen = canShowVisitorAuthModal(location.pathname) && !staffRole && !passwordRecovery
    && (authMode !== null || (!user && visitorLoginRoute));

  if (!accountReady && !user && (isWorkspacePath(location.pathname) || isGatekeeperPath(location.pathname))) {
    return <div className="office-app-loading" role="status" aria-live="polite">
      <span className="office-app-spinner" aria-hidden="true"/><b>Checking office access</b>
      <p>Verifying the current session before opening staff pages.</p>
    </div>;
  }

  if (user && !accountReady && !passwordRecovery) return <div className="office-app-loading" role="status" aria-live="polite">
    <span className="office-app-spinner" aria-hidden="true"/><b>Opening your Iliguide workspace</b>
    <p>Checking your account role and access before loading its pages.</p>
  </div>;

  if (user && accountReady && !profile && !passwordRecovery) return <div className="office-app-account-error" role="alert">
    <span className="office-app-mark"><img src="/iliguide-logo.svg" alt=""/></span>
    <h1>Account access could not be loaded</h1>
    <p>Your session is active, but Iliguide could not confirm the account role. Retry the profile lookup or sign out before continuing.</p>
    <div className="office-app-account-actions"><button className="btn btn-outline" onClick={() => void applyUser(user)}>Retry account check</button>
      <button className="btn btn-primary" onClick={() => void signOut()}>Sign out</button></div>
  </div>;

  if (user && staffRole && !staffPasswordReset && !passwordRecovery) {
    const staffPage = isStaffPage(page) ? page : 'Overview';
    const staffHomePath = staffRole === 'gatekeeper' && assignedGatekeeperSite
      ? gatekeeperPath(assignedGatekeeperSite.slug, 'Overview') : staffPortalPath(staffRole, 'Overview');
    return <StaffWorkspaceShell role={staffRole} homePath={staffHomePath} userId={user.id} siteSlug={staffRole === 'gatekeeper' ? assignedGatekeeperSite?.slug : undefined} siteId={staffRole === 'gatekeeper' ? assignedGatekeeperSite?.id : undefined} dataError={dataError}
      onRetry={() => { setDataError(''); void reloadSites(role, assignments); }} toast={toast}
      onSignOut={() => { void signOut(); }}>
      <Suspense fallback={<PageSkeleton label="Loading staff workspace" />}>
        <StaffPages page={staffPage} role={staffRole} sites={permittedSites} siteId={siteId} setSiteId={setSiteId}
          assignments={assignments} notify={notify} busy={busy} setBusy={setBusy}
          refresh={() => { void reloadSites(role, assignments); }} go={go} user={user}/>
      </Suspense>
    </StaffWorkspaceShell>;
  }

  return <div className={page === 'Landing' ? 'app-shell landing-shell' : authPage ? 'app-shell auth-shell' : 'app-shell'}>
    <header className={`${page === 'Landing' ? 'topbar landing-topbar' : authPage ? 'topbar auth-topbar' : 'topbar'}${!authPage && role === 'visitor' ? ' visitor-topbar' : ''}`}>
      {!authPage && role === 'visitor' && <button type="button" className="mobile-menu icon-btn" onClick={() => setMobileNav(!mobileNav)} aria-expanded={mobileNav} aria-label={mobileNav ? 'Close navigation' : 'Open navigation'}>{mobileNav ? <X/> : <Menu/>}</button>}
      <Link className="brand" to={passwordRecovery ? staffRole ? STAFF_LOGIN_PATH : VISITOR_LOGIN_PATH : authPage ? STAFF_LOGIN_PATH : '/'} onClick={authPage ? undefined : (event) => { event.preventDefault(); go('Discover'); }}>
        <span className="brand-mark"><img src="/iliguide-logo.svg" alt=""/></span><span>Iliguide</span>
      </Link>
      {!authPage && role === 'visitor' && <nav className={mobileNav ? 'main-nav open' : 'main-nav'}>{nav.map(([label, target]) =>
        <button key={label} aria-current={page === target ? 'page' : undefined} onClick={() => { go(target as Page); setMobileNav(false); }}>{label}</button>)}</nav>
      }
      <div className="header-actions">
        <DisplayPreferencesMenu variant="visitor" />
        {authPage
        ? passwordRecovery ? null : <Link className="link-btn" to="/">Explore Iligan</Link>
        : role === 'visitor'
        ? user
          ? <><VisitorNotificationButton key={user.id} userId={user.id} configured={supabaseConfigured} notify={notify} onOpenBookings={(bookingId) => { setActiveBooking(null); setActiveTicket(null); setActiveGuestCode(''); setPage('Bookings'); navigate(bookingId ? `/bookings?booking=${encodeURIComponent(bookingId)}` : '/bookings'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}/><PushNotificationControl key={`push-${user.id}`} userId={user.id}/><button className={page === 'Account' ? 'profile-nav-btn active' : 'profile-nav-btn'} aria-label="Open profile" title="Profile" aria-current={page === 'Account' ? 'page' : undefined} onClick={() => go('Account')}><span className="profile-nav-icon">{visitorAvatarUrl ? <img src={visitorAvatarUrl} alt=""/> : <UserRound size={18}/>}</span></button></>
          : <><button className="link-btn" onClick={() => setAuthMode('signup')}>Sign up</button><Link className="btn btn-primary btn-sm header-auth-login" to={visitorLoginUrl(page === 'Discover' ? '/discover' : location.pathname)}>Log in</Link></>
        : <><span className="role-pill"><span className="status-dot"/>{role.replace('_', ' ')}</span><button className="link-btn" onClick={signOut}>Log out</button></>}
      </div>
    </header>
    {dataError && <div className="connection-banner" role="status"><ShieldCheck size={16}/><span>{dataError}</span><button onClick={() => { setDataError(''); void reloadSites(role, assignments); }}>Retry</button></div>}
    {!supabaseConfigured && <div className="connection-banner"><ShieldCheck size={16}/><span>Add Supabase URL and publishable key to connect live data.</span></div>}

    <main>{authPage
      ? visitorRecoveryPage
        ? <AuthDialog mode={authMode ?? 'reset'} audience="visitor" presentation="page"
            onClose={() => {
              clearPasswordRecoveryUser();
              setPasswordRecovery(false);
              setPasswordRecoveryError('');
              setAuthMode(null);
              safeNavigateBack(navigate, resolveSafeHomePath(user ? profile?.role : null, assignedGatekeeperSite?.slug, '/discover'));
            }}
            onSuccess={() => {
              clearPasswordRecoveryUser();
              setPasswordRecovery(false);
              setPasswordRecoveryError('');
              setAuthMode('login');
              navigate(VISITOR_LOGIN_PATH, { replace: true });
            }}
            onMode={setAuthMode} initialVisitor={visitor} redirectTo={authReturnTo}
            recoveryTokenHash={new URLSearchParams(location.search).get('token_hash')}
            recoverySessionUserId={getPasswordRecoveryUserId()} initialRecoveryError={passwordRecoveryError}
            onRecoverySession={markRecoverySession} onResetComplete={finishVisitorPasswordReset}/>
      : user && !staffPasswordReset && !passwordRecovery
        ? <section className="auth-page auth-page-staff"><section className="auth-page-card" aria-labelledby="staff-access-title">
            <button type="button" className="modal-close auth-page-close" aria-label="Close" onClick={() => safeNavigateBack(navigate, resolveSafeHomePath(profile?.role ?? null, assignedGatekeeperSite?.slug, '/'))}><X size={18}/></button>
            <span className="eyebrow"><span className="eyebrow-line"/> ILIGUIDE STAFF ACCESS</span>
            <h2 id="staff-access-title">This account has no office access.</h2>
            <p>{profile?.account_status === 'active' ? 'Sign out and use an account assigned by the Tourism Office.' : 'Staff access is inactive. Contact the Tourism Office to confirm your account.'}</p>
            <button className="btn btn-primary btn-wide" onClick={() => void signOut()}>Sign out and switch account <ArrowRight size={16}/></button>
          </section></section>
        : <AuthDialog mode={authMode ?? (staffPasswordReset ? 'reset' : 'login')} audience="staff" presentation="page"
            onClose={() => {
              clearPasswordRecoveryUser();
              setPasswordRecovery(false);
              setPasswordRecoveryError('');
              setAuthMode(null);
              safeNavigateBack(navigate, resolveSafeHomePath(user ? profile?.role : null, assignedGatekeeperSite?.slug, '/'));
            }}
            onSuccess={() => {
              clearPasswordRecoveryUser();
              setPasswordRecovery(false);
              setPasswordRecoveryError('');
              setAuthMode(null);
              navigate(staffRole === 'gatekeeper' && assignedGatekeeperSite
                ? gatekeeperPath(assignedGatekeeperSite.slug, 'Overview')
                : authSuccessPath('staff', authNext), { replace: true });
            }}
            onMode={setAuthMode} initialVisitor={visitor} redirectTo={authReturnTo}
            recoveryTokenHash={new URLSearchParams(location.search).get('token_hash')}
            recoverySessionUserId={getPasswordRecoveryUserId()} initialRecoveryError={passwordRecoveryError}
            onRecoverySession={markRecoverySession}/>
      : isAnnouncementPath(location.pathname) ? <Suspense fallback={<PageSkeleton label="Loading destination updates" />}><VisitorAnnouncementPages announcementId={announcementIdFromPath(location.pathname)} sites={sites} sitesLoaded={sitesLoaded}/></Suspense>
      : <Suspense fallback={<PageSkeleton label="Loading page" />}>
      {page === 'Landing' && <LandingPage onExplore={() => go('Discover')}/>}
      {page === 'Discover' && role !== 'gatekeeper' && <HomePage
        sites={visibleSites} sitesLoaded={sitesLoaded} destinationOptions={permittedSites} allCount={sites.length} categories={categories} category={category}
        setCategory={setCategory} destinationQuery={destinationQuery} setDestinationQuery={setDestinationQuery} search={search} setSearch={setSearch} visitDate={date} setVisitDate={setDate} openSite={openSite}
        user={user} visitorActive={profile?.role === 'visitor' && profile.account_status === 'active'} configured={supabaseConfigured} ticketBusy={busy}
        onGo={go} onLogin={(returnTo) => navigate(visitorLoginUrl(returnTo))}
        onRateReview={() => {
          if (profile?.role !== 'visitor' || profile.account_status !== 'active') {
            setPage('Visitor login'); navigate(visitorLoginUrl('/bookings?view=reviews'));
          } else { setPage('Bookings'); navigate('/bookings?view=reviews'); }
          setMobileNav(false); window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onTicket={(booking) => void makeTicket(booking, '')}
        savedSiteIds={savedSiteIds} onToggleSavedSite={toggleSavedSite}
      />}
      {page === 'Destinations' && role !== 'gatekeeper' && <DestinationsPage
        sites={destinationSites} sitesLoaded={sitesLoaded} allCount={permittedSites.length} categories={categories} category={category}
        setCategory={setCategory} destinationQuery={destinationQuery} setDestinationQuery={setDestinationQuery} openSite={openSite} savedSiteIds={savedSiteIds} onToggleSavedSite={toggleSavedSite}
      />}
      {page === 'Destination map' && role !== 'gatekeeper' && <DestinationLocator sites={sites} openSite={openSite} bookSite={(site, preferredStart) => openSite(site, true, preferredStart)} visitDate={date} setVisitDate={setDate} visitorCount={party.adults + party.children} setVisitorCount={(count) => setParty((current) => { const children = Math.min(current.children, count - 1); return { ...current, adults: count - children, children, pwd: Math.min(current.pwd, count) }; })}/>}
      {page === 'Destination' && !activeSite && (!sitesLoaded
        ? <DetailSkeleton />
        : <section className="content-page section-wrap"><div className="empty-card" role="status"><Compass size={28}/><h3>Destination unavailable</h3><p>This destination is not currently available.</p><button className="btn btn-outline" onClick={() => go('Discover')}>Browse destinations</button></div></section>)}
      {page === 'Destination' && activeSite && <section className="details-page section-wrap">
        <button className="back-link" onClick={() => go('Discover')}>← All destinations</button>
        <div className="details-layout"><div>
          <DestinationDetailShowcase site={activeSite} visitDate={date} fallbackPhoto={destinationPhoto(activeSite.slug)}/>
          <div className="detail-copy"><h3>About this place</h3><p>{activeSite.description || 'The destination manager has not added a description yet.'}</p>
            <p><MapPin size={14}/> {activeSite.address || 'Location details not provided'}</p>
            <Suspense fallback={<div className="destination-map-placeholder" role="status">Loading interactive map…</div>}><DestinationMap site={activeSite}/></Suspense>
            {activeSite.fee_information_confirmed
              ? <div className="fee-table"><div><b>VISITOR</b><b>ADMISSION</b><b>FEE</b></div><div><span>Adult</span><span>Standard admission</span><b>{money(activeSite.adult_fee)}</b></div><div><span>Child</span><span>Child admission</span><b>{money(activeSite.child_fee)}</b></div>{activeSite.pwd_discount_percent > 0 && <div><span>PWD</span><span>{activeSite.pwd_discount_percent}% discount</span><b>{money(activeSite.adult_fee * (1 - activeSite.pwd_discount_percent / 100))}</b></div>}</div>
              : <p className="empty-inline">Admission fee information has not been confirmed by destination management.</p>}
            <div className="destination-hours"><h3>Operating hours</h3>{activeSite.operating_hours.filter((hours) => !hours.is_closed && hours.opens_at && hours.closes_at).length
              ? activeSite.operating_hours.filter((hours) => !hours.is_closed && hours.opens_at && hours.closes_at).sort((a, b) => a.weekday - b.weekday).map((hours) => <span key={hours.weekday}>{['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][hours.weekday]} · {timeLabel(hours.opens_at!)}–{timeLabel(hours.closes_at!)}</span>)
              : <p>Operating hours have not been published.</p>}
              {activeSite.closures.filter((closure) => date >= closure.starts_on && date <= closure.ends_on).map((closure) => <p className="closure-notice" key={`${closure.starts_on}-${closure.reason}`}>{closure.reason} · {closure.starts_on}{closure.ends_on !== closure.starts_on ? ` to ${closure.ends_on}` : ''}</p>)}</div>
          </div>
        </div><aside className="booking-card"><span className="eyebrow"><span className="eyebrow-line"/> VISIT INFORMATION</span><h3>Plan your visit</h3>
          <OccupancyPanel site={activeSite} sites={sites} onOpen={openSite} onBook={(site) => openSite(site, true)} onBookingAvailabilityChange={updateBookingAvailability} visitDate={date} setVisitDate={setDate} visitorCount={party.adults + party.children}/><p className="price-intro">Starting at <b>{money(activeSite.adult_fee)}</b> / adult</p>
          {!activeSite.fee_information_confirmed && <p className="empty-inline">Reservations unavailable until fees are confirmed.</p>}
          {!user && <p>Sign in with an active visitor account to book.</p>}
          {user && profile?.role !== 'visitor' && <p>Staff accounts reserve through their office workspace.</p>}
          {user && profile?.role === 'visitor' && profile.account_status !== 'active' && <p>Only active visitor accounts can book.</p>}
          {activeSite.fee_information_confirmed && (!user || profile?.role === 'visitor' && profile.account_status === 'active') && <button className={'btn btn-primary btn-wide' + (!bookingAvailability.allowed || bookingAvailability.siteId !== activeSite.id || bookingAvailability.date !== date ? ' occupancy-booking-disabled' : '')} disabled={!bookingAvailability.allowed || bookingAvailability.siteId !== activeSite.id || bookingAvailability.date !== date} title={!bookingAvailability.allowed ? bookingAvailability.reason : undefined} onClick={() => { if (user) go('Booking'); else navigate(visitorLoginUrl(`/destinations/${activeSite.slug}/book`)); }}>{bookingAvailability.allowed ? 'Book Now' : bookingAvailability.reason || 'Checking availability…'} {bookingAvailability.allowed && <ArrowRight size={16}/>}</button>}
        </aside></div>
        {supabaseConfigured && <DestinationReviews siteId={activeSite.id} isVisitor={profile?.role === 'visitor' && profile.account_status === 'active'} notify={notify}/>}
      </section>}
      {page === 'Booking' && !activeSite && <section className="content-page section-wrap"><div className="empty-card" role="status"><h3>{sitesLoaded ? 'Destination unavailable' : 'Loading destination details'}</h3><p>Booking requires an active published destination.</p></div></section>}
      {page === 'Booking' && activeSite && role === 'visitor' && profile?.account_status === 'active' && activeSite.fee_information_confirmed && <Suspense fallback={<PageSkeleton label="Loading booking steps" />}><VisitorBookingFlow
        site={activeSite} step={bookingStep} setStep={setBookingStep} date={date} setDate={setDate} slots={availableSlots} slotsLoading={slotsLoading} selectedSlot={selectedSlot} setSelectedSlot={setSelectedSlotId}
        party={party} setParty={setParty} visitors={visitorInformation} setVisitors={setVisitorInformation}
        paymentMethod={paymentMethod} setPaymentMethod={setPaymentMethod}
        paymentApplication={paymentApplication} setPaymentApplication={setPaymentApplication} paymentSettings={paymentSettings} amount={bookingTotal} busy={busy}
        onSubmit={() => void reserve()} onBackToDestination={() => go('Destination')} notify={notify} today={todayPh()}/></Suspense>}
      {page === 'Booking' && activeSite && (!user || profile?.account_status !== 'active' || profile.role !== 'visitor') && <section className="content-page section-wrap"><div className="empty-card"><h3>Visitor account required</h3><p>Sign in to reserve this destination.</p><button className="btn btn-primary" onClick={() => navigate(visitorLoginUrl(`/destinations/${activeSite.slug}/book`))}>Sign in <ArrowRight size={15}/></button></div></section>}
      {page === 'Payment' && <Suspense fallback={<PageSkeleton label="Loading payment" />}><VisitorManualPaymentPage reference={decodeURIComponent(location.pathname.split('/').pop() ?? '')} notify={notify} onBack={() => go('Bookings')} onConfirmed={() => { const reference = decodeURIComponent(location.pathname.split('/').pop() ?? ''); navigate(`/booking-confirmation/${encodeURIComponent(reference)}`); setPage('Booking confirmation'); }}/></Suspense>}
      {page === 'Booking confirmation' && <Suspense fallback={<PageSkeleton label="Loading confirmation" />}><BookingConfirmationPage reference={decodeURIComponent(location.pathname.split('/').pop() ?? '')} onBookings={() => go('Bookings')}/></Suspense>}
      {page === 'How it works' && <HowPage onGo={go} visitorActive={Boolean(user)}/>}
      {(page === 'Bookings' || page === 'Tickets' || page === 'Account') && <VisitorPages key={user?.id ?? 'visitor'}
        page={page} reviewOnly={page === 'Bookings' && new URLSearchParams(location.search).get('view') === 'reviews'} user={user} profile={profile} booking={activeBooking} ticket={activeTicket} guestAccessToken={activeGuestCode}
        onTicket={(booking, code) => void makeTicket(booking, code)} notify={notify} reloadUser={() => { if (user) void applyUser(user); }}
        go={go} onSignOut={signOut} configured={supabaseConfigured} sites={sites} savedSiteIds={savedSiteIds} travelers={travelers}
        onToggleSavedSite={toggleSavedSite} onOpenSite={openSite} onLogin={() => navigate(visitorLoginUrl(location.pathname))}
        onPayment={(reference) => { setPage('Payment'); navigate(`/payment/${encodeURIComponent(reference)}`); }}
        onConfirmation={(reference) => { setPage('Booking confirmation'); navigate(`/booking-confirmation/${encodeURIComponent(reference)}`); }}
        onPasswordReset={() => setAuthMode('forgot')}
        onBrowseAlternatives={() => go('Destination map')}
      />}
    </Suspense>}</main>
    {page !== 'Landing' && !authPage && role === 'visitor' && <MobileTabs page={page} go={go}/>}
    {page !== 'Landing' && !authPage && role === 'visitor' && <footer className="footer"><div className="section-wrap footer-inner"><><div className="footer-brand"><span>Iliguide</span></div>
      <div className="footer-col"><b>Explore</b><button onClick={() => go('Destinations')}>Destinations</button><button onClick={() => go('How it works')}>How it works</button><button onClick={() => go('Bookings')}>My bookings</button></div>
      <div className="footer-col"><b>Your account</b>{user ? <><button onClick={() => go('Account')}>My account</button><button onClick={() => go('Bookings')}>My bookings</button></> : <><Link to={visitorLoginUrl()}>Log in</Link><button onClick={() => setAuthMode('signup')}>Create account</button></>}<span>Private visitor details</span></div>
      <div className="footer-col"><b>Destination teams</b><Link to={STAFF_LOGIN_PATH}>Office sign in</Link><span>Live capacity and attendance</span><span>Recorded operational changes</span></div>
      <div className="footer-bottom"><span>© {new Date().getFullYear()} Iliguide · Iligan City</span><span>Local destinations, managed live</span></div></></div></footer>}
    {toast && <div className="toast" role="status"><Check size={16}/>{toast}</div>}
    {visitorAuthModalOpen && <AuthDialog mode={authMode ?? 'login'} onClose={() => {
      setAuthMode(null);
      setPasswordRecovery(false);
      if (visitorLoginRoute) {
        navigate(user ? authSuccessPath('visitor', authNext) : visitorAuthDismissPath(authNext), { replace: true });
      }
    }} onSuccess={() => {
      setAuthMode(null);
      setPasswordRecovery(false);
      if (visitorLoginRoute) navigate(authSuccessPath('visitor', authNext), { replace: true });
    }} onMode={setAuthMode}
      audience="visitor" presentation="dialog"
      initialVisitor={visitor}
      redirectTo={authReturnTo}/>
    }
  </div>;
}

function LandingPage({ onExplore }: { onExplore: () => void }) {
  const { dataSaver } = useDisplayPreferences();
  return <section className="landing-page">
    {!dataSaver && <img className="landing-photo" src="/tropical-waterfall-lagoon.webp" alt="Tropical waterfall lagoon with a bamboo raft" decoding="async"/>}
    <div className="landing-shade"/>
    <div className="landing-copy">
      <span className="eyebrow"><span className="eyebrow-line"/> ILIGAN CITY · ILIGUIDE</span>
      <h1>Explore the city of<br/><em>majestic waterfalls.</em></h1>
      <p>Discover Iligan’s waterfalls and cold springs, review destination details, and plan your visit.</p>
      <button className="btn btn-primary landing-explore" onClick={onExplore}>Explore now <ArrowRight size={17}/></button>
    </div>
  </section>;
}

function HomePage({ sites, sitesLoaded, destinationOptions, allCount, categories, category, setCategory, destinationQuery, setDestinationQuery, search, setSearch, visitDate, setVisitDate, openSite, user, visitorActive, configured, ticketBusy, onGo, onLogin, onRateReview, onTicket, savedSiteIds, onToggleSavedSite }: {
  sites: Site[]; sitesLoaded: boolean; destinationOptions: Site[]; allCount: number; categories: string[]; category: string;
  destinationQuery: string; setDestinationQuery: (value: string) => void;
  setCategory: (value: string) => void; search: string; setSearch: (value: string) => void;
  visitDate: string; setVisitDate: (value: string) => void;
  openSite: (site: Site) => void; user: User | null; visitorActive: boolean; configured: boolean; ticketBusy: boolean;
  onGo: (page: Page) => void; onLogin: (returnTo: string) => void; onRateReview: () => void; onTicket: (booking: Booking) => void;
  savedSiteIds: string[]; onToggleSavedSite: (siteId: string) => void;
}) {
  const filteredSites = sites.filter((site) => (site.name + ' ' + site.address + ' ' + site.category).toLowerCase().includes(destinationQuery.trim().toLowerCase()));
  return <>
    <section className="hero"><HeroSlideshow/><div className="hero-copy"><span className="eyebrow"><span className="eyebrow-line"/> YOUR NEXT GREAT ESCAPE</span>
      <h1>City of Majestic<br/><em>Waterfalls.</em></h1>
      <p>Chase waterfalls, cool off in crystal springs, and find the quieter side of Iligan. Explore destinations and plan a visit.</p>
      <div className="search-panel"><label className="search-field"><MapPin size={17}/><span><small>DESTINATION</small><select aria-label="Destination" value={search} onChange={(event) => setSearch(event.target.value)}><option value="">All destinations</option>{destinationOptions.map((site) => <option key={site.id} value={site.name}>{site.name}</option>)}</select></span><ChevronDown size={15}/></label>
        <label className="search-field date-field"><CalendarDays size={17}/><span><small>WHEN</small><input type="date" min={todayPh()} value={visitDate} onChange={(event) => setVisitDate(event.target.value)}/></span></label>
        <button className="btn btn-primary" onClick={() => { const destination = destinationOptions.find((site) => site.name === search); if (destination) openSite(destination); else document.getElementById('destinations')?.scrollIntoView({ behavior: 'smooth' }); }}><Search size={17}/> Search destination</button></div>
      <div className="hero-note"><div className="avatar-stack"><span>✦</span><span>✦</span><span>✦</span></div><span><b>{allCount} destinations listed</b><br/>Published by Iligan destination teams.</span></div>
    </div></section>
      <div className="trust-strip"><div className="trust-strip-inner"><span><ShieldCheck size={18}/> Capacity-checked reservations</span><span><BadgeCheck size={18}/> Admission fees published by each site</span><span><TicketIcon size={18}/> QR tickets after confirmation</span><span className="strip-location"><MapPin size={16}/> Iligan City, Philippines</span></div></div>
    <VisitorPlanningHub sites={destinationOptions} user={user} visitorActive={visitorActive} configured={configured} ticketBusy={ticketBusy} onRateReview={onRateReview}
      onGo={onGo} onLogin={onLogin} onTicket={onTicket}>
    <section className="destinations-section visitor-home-destinations" id="destinations"><div className="section-heading"><div><span className="eyebrow"><span className="eyebrow-line"/> THE GOOD STUFF</span><h2>Places worth<br className="mobile-only"/> <em>getting lost in.</em></h2></div><Link className="text-link" to="/destinations" aria-label={'View all ' + allCount + ' published destinations'} onClick={() => setCategory('All')}>{allCount} published destinations <ArrowRight size={17}/></Link></div>
      <div className="dest-toolbar"><p>Explore destinations published by the Tourism Office.</p><div className="dest-filter-controls"><label className="destination-search"><Search size={15}/><input value={destinationQuery} onChange={(event) => setDestinationQuery(event.target.value)} placeholder="Search destinations" aria-label="Search destinations"/></label><label className="destination-category-filter"><Filter size={15}/><select value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Filter destinations by category">{categories.map((item) => <option key={item} value={item}>{item}</option>)}</select></label></div></div>
      {!sitesLoaded && !filteredSites.length ? <SiteCardsSkeleton count={4} />
        : <div className="site-grid">{filteredSites.map((site, index) => <SiteCard key={site.id} site={site} index={index} visitDate={visitDate} onOpen={() => openSite(site)} isSaved={savedSiteIds.includes(site.id)} onToggleSaved={() => onToggleSavedSite(site.id)}/>)}</div>}
      {sitesLoaded && !filteredSites.length && <div className="empty-state"><Compass size={32}/><h3>No destinations listed yet</h3><p>{allCount === 0 ? 'When a Tourism Office administrator publishes a destination, it will appear here.' : 'No places match this search. Try a different name or category.'}</p></div>}
    </section>
    </VisitorPlanningHub>
  </>;
}

function DestinationsPage({ sites, sitesLoaded, allCount, categories, category, setCategory, destinationQuery, setDestinationQuery, openSite, savedSiteIds, onToggleSavedSite }: {
  sites: Site[]; sitesLoaded: boolean; allCount: number; categories: string[]; category: string; setCategory: (value: string) => void;
  destinationQuery: string; setDestinationQuery: (value: string) => void;
  openSite: (site: Site) => void; savedSiteIds: string[]; onToggleSavedSite: (siteId: string) => void;
}) {
  const filteredSites = sites.filter((site) => (site.name + ' ' + site.address + ' ' + site.category).toLowerCase().includes(destinationQuery.trim().toLowerCase()));
  const today = todayPh();
  return <section className="destinations-section destination-list-page section-wrap">
    <div className="section-heading"><div><span className="eyebrow"><span className="eyebrow-line"/> ILIGAN CITY · PLACES TO EXPLORE</span><h1>Explore <em>destinations.</em></h1></div><span className="text-link">{allCount} published destinations</span></div>
    <div className="dest-toolbar"><p>Browse destinations published by Iligan destination teams.</p><div className="dest-filter-controls"><label className="destination-search"><Search size={15}/><input value={destinationQuery} onChange={(event) => setDestinationQuery(event.target.value)} placeholder="Search destinations" aria-label="Search destinations"/></label><label className="destination-category-filter"><Filter size={15}/><select value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Filter destinations by category">{categories.map((item) => <option key={item} value={item}>{item}</option>)}</select></label></div></div>
    {!sitesLoaded && !filteredSites.length ? <SiteCardsSkeleton count={4} />
      : <div className="site-grid">{filteredSites.map((site, index) => <SiteCard key={site.id} site={site} index={index} visitDate={today} onOpen={() => openSite(site)} isSaved={savedSiteIds.includes(site.id)} onToggleSaved={() => onToggleSavedSite(site.id)}/>)}</div>}
    {sitesLoaded && !filteredSites.length && <div className="empty-state"><Compass size={32}/><h3>No destinations listed yet</h3><p>{allCount === 0 ? 'When a Tourism Office administrator publishes a destination, it will appear here.' : destinationQuery ? 'No destinations match this search. Try a different name or category.' : 'No places in this category. Try another category.'}</p></div>}
  </section>;
}

function HeroSlideshow() {
  const { dataSaver } = useDisplayPreferences();
  const [activeSlide, setActiveSlide] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const paused = hovered || focused || dataSaver;
  const slide = heroSlides[activeSlide];

  useEffect(() => {
    if (dataSaver) return;
    const nextImage = new Image();
    nextImage.src = heroSlides[(activeSlide + 1) % heroSlides.length].src;
  }, [activeSlide, dataSaver]);

  useEffect(() => {
    if (paused || (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    const timer = window.setInterval(() => setActiveSlide((index) => (index + 1) % heroSlides.length), 6500);
    return () => window.clearInterval(timer);
  }, [paused]);

  const moveSlide = (offset: number) => setActiveSlide((index) => (index + offset + heroSlides.length) % heroSlides.length);

  return <div className="hero-image" role="region" aria-roledescription="carousel" aria-label="Iligan City destinations" onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} onFocusCapture={() => setFocused(true)} onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false); }}>
    {dataSaver
      ? <img key={slide.src} className={`hero-slide-image hero-slide-image--${activeSlide + 1} active`} src={slide.src} alt={slide.alt} loading="eager" decoding="async"/>
      : heroSlides.map((item, index) => <img key={item.src} className={`hero-slide-image hero-slide-image--${index + 1}${activeSlide === index ? ' active' : ''}`} src={item.src} alt={activeSlide === index ? item.alt : ''} aria-hidden={activeSlide !== index} loading={activeSlide === index ? 'eager' : 'lazy'} decoding="async" {...({ fetchpriority: activeSlide === index ? 'high' : 'low' } as Record<string, string>)}/>)}
    <div className="image-shade"/><div className="hero-image-label"><span className="live-dot"/> ILIGAN CITY</div>
    <div className="image-caption"><span>{slide.name}</span><i/><span>NORTHERN MINDANAO</span></div>
    <div className="hero-slider-controls" aria-label="Choose a featured destination">
      <button className="hero-slide-arrow" type="button" aria-label="Previous destination" onClick={() => moveSlide(-1)}><ChevronLeft size={16}/></button>
      {heroSlides.map((item, index) => <button key={item.src} className={'hero-slide-dot' + (activeSlide === index ? ' active' : '')} type="button" aria-label={'Show ' + item.name} aria-pressed={activeSlide === index} onClick={() => setActiveSlide(index)}/>) }
      <button className="hero-slide-arrow" type="button" aria-label="Next destination" onClick={() => moveSlide(1)}><ChevronRight size={16}/></button>
    </div>
  </div>;
}

function SiteCard({ site, index, visitDate, onOpen, isSaved, onToggleSaved }: { site: Site; index: number; visitDate: string; onOpen: () => void; isSaved: boolean; onToggleSaved: () => void }) {
  const { dataSaver } = useDisplayPreferences();
  const image = site.images.find((item) => item.image_role === 'cover') ?? site.images[0];
  const fallbackPhoto = !image ? destinationPhoto(site.slug) : undefined;
  const showcase = buildDestinationShowcase(site, null, visitDate);
  const chipToneClass = showcase.availabilityTone === 'closed'
    ? 'site-photo-chip--closed'
    : showcase.availabilityTone === 'open'
      ? 'site-photo-chip--open'
      : '';
  return <article className={`site-card card-${index % 4}${showcase.isFeaturedWaterfall ? ' site-card--featured' : ''}`}>
    <button type="button" className="site-photo" onClick={onOpen} aria-label={'View ' + site.name}>
      {dataSaver ? (
        <span className="data-saver-placeholder data-saver-placeholder--card">
          <Compass size={26} aria-hidden="true" />
          <b>{site.name}</b>
          <small>Data Saver · Tap for details &amp; photos</small>
        </span>
      ) : image ? (
        <img src={image.public_url} alt={image.alt_text || site.name} loading="lazy" decoding="async" />
      ) : fallbackPhoto ? (
        <img src={fallbackPhoto.src} alt={site.name} loading="lazy" decoding="async" />
      ) : (
        <span className="site-photo-empty"><Compass size={27}/></span>
      )}
      {!dataSaver && <span className="site-photo-scrim" aria-hidden="true" />}
      <span className="photo-index">{String(index + 1).padStart(2, '0')} <i/> ILIGAN</span>
      <span className="site-photo-overlay">
        <span className="site-photo-badges">
          <span className={`site-photo-chip ${chipToneClass}`}>{showcase.availabilityLabel}</span>
          <span className="site-photo-chip">{site.category}</span>
        </span>
      </span>
    </button>
    <button type="button" className={isSaved ? 'site-save-btn saved' : 'site-save-btn'} aria-label={isSaved ? 'Remove ' + site.name + ' from saved places' : 'Save ' + site.name} aria-pressed={isSaved} onClick={onToggleSaved}><Heart size={17} fill={isSaved ? 'currentColor' : 'none'}/></button>
    <div className="site-card-info">{!dataSaver && fallbackPhoto && <PhotoCredit slug={site.slug}/>}<div className="site-meta"><span>{site.category}</span><span>{site.status.replace('_', ' ')}</span></div>
      <button type="button" className="site-title" onClick={onOpen}>{site.name}<ArrowRight size={17}/></button>
      <div className="site-loc"><MapPin size={13}/>{showcase.locationTag}</div>
      <p className="site-card-tagline">{showcase.tagline}</p>
      <div className="card-bottom"><span>{site.fee_information_confirmed ? <>From <b>{money(site.adult_fee)}</b> <small>/ adult</small></> : 'Fees not published'}</span><button type="button" onClick={onOpen}>See details <ArrowRight size={14}/></button></div></div>
  </article>;
}

function PhotoCredit({ slug }: { slug: string }) {
  const photo = destinationPhoto(slug);
  if (!photo) return null;
  return <small className="destination-photo-credit">Photo: <a href={photo.source} target="_blank" rel="noopener noreferrer">{photo.author}</a> · <a href={photo.licenseUrl} target="_blank" rel="noopener noreferrer">{photo.license}</a></small>;
}

const visitorGuideTasks: Array<{ id: string; title: string; text: string; target: Page; action: string; icon: typeof Compass; account?: boolean }> = [
  { id: 'destinations', title: 'Explore destinations', text: 'Browse places, fees, operating hours, and visitor information.', target: 'Destinations', action: 'Open destinations', icon: Compass },
  { id: 'map', title: 'Check the capacity map', text: 'Compare recorded occupancy and planned-date availability.', target: 'Destination map', action: 'Open map', icon: MapPin },
  { id: 'booking', title: 'Try the booking flow', text: 'Choose a destination and visit date to review available booking steps.', target: 'Destinations', action: 'Browse and book', icon: CalendarDays },
  { id: 'bookings', title: 'Find your reservations', text: 'Review visit dates, booking status, and payment details.', target: 'Bookings', action: 'Open bookings', icon: CalendarDays, account: true },
  { id: 'tickets', title: 'Open your QR tickets', text: 'Find confirmed tickets to present at the destination gate.', target: 'Tickets', action: 'Open tickets', icon: TicketIcon, account: true },
  { id: 'account', title: 'Review your account', text: 'Check your visitor profile and notification preferences.', target: 'Account', action: 'Open account', icon: UserRound, account: true },
];
const visitorGuideProgressKey = 'iliguide:visitor-guide:v1';

function HowPage({ onGo, visitorActive }: { onGo: (page: Page) => void; visitorActive: boolean }) {
  const [completed, setCompleted] = useState<string[]>(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(visitorGuideProgressKey) || '[]');
      return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string' && visitorGuideTasks.some((task) => task.id === id)) : [];
    } catch { return []; }
  });
  const toggleTask = (id: string) => setCompleted((current) => {
    const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
    try { localStorage.setItem(visitorGuideProgressKey, JSON.stringify(next)); } catch { /* browser storage may be unavailable */ }
    return next;
  });
  const resetGuide = () => { setCompleted([]); try { localStorage.removeItem(visitorGuideProgressKey); } catch { /* browser storage may be unavailable */ } };
  return <section className="content-page section-wrap visitor-guide-page"><span className="eyebrow"><span className="eyebrow-line"/> VISITOR DASHBOARD GUIDE</span>
    <h1>Explore at <em>your pace.</em></h1><p className="page-intro">Open a section, return here, then mark the task done. Progress saves on this device.</p>
    <section className="visitor-guide-progress" aria-label={`${completed.length} of ${visitorGuideTasks.length} guide tasks completed`}>
      <div><b>Your guide</b><span>{completed.length} of {visitorGuideTasks.length} completed</span></div>
      <progress value={completed.length} max={visitorGuideTasks.length}>{completed.length}/{visitorGuideTasks.length}</progress>
      {completed.length > 0 && <button type="button" className="link-btn" onClick={resetGuide}>Start over</button>}
    </section>
    <div className="visitor-guide-grid">{visitorGuideTasks.map((task, index) => {
      const Icon = task.icon;
      const done = completed.includes(task.id);
      return <article className={done ? 'visitor-guide-task is-complete' : 'visitor-guide-task'} key={task.id}>
        <div className="visitor-guide-task-icon"><Icon size={19}/></div><div className="visitor-guide-task-copy"><small>STEP {String(index + 1).padStart(2, '0')}</small><h2>{task.title}</h2><p>{task.text}</p>{task.account && !visitorActive && <span className="visitor-guide-account-note">Sign in to see personal information.</span>}
          <div className="visitor-guide-task-actions"><button type="button" className="btn btn-outline" onClick={() => onGo(task.target)}>{task.action}<ArrowRight size={14}/></button><label><input type="checkbox" checked={done} onChange={() => toggleTask(task.id)}/> Done</label></div>
        </div>
      </article>;
    })}</div>
    <div className="config-note"><ShieldCheck size={16}/>{visitorActive ? 'Your bookings and tickets stay linked to your visitor account.' : 'Bookings, tickets, and account details require sign-in.'}</div>
  </section>;
}

function MobileTabs({ page, go }: { page: Page; go: (page: Page) => void }) {
  const items: Array<[string, Page]> = [['Discover', 'Discover'], ['Bookings', 'Bookings'], ['Tickets', 'Tickets'], ['Account', 'Account']];
  return <nav className="mobile-tabs" aria-label="Mobile navigation">{items.map(([label, target]) =>
    <button className={page === target ? 'active' : ''} key={target} onClick={() => go(target)}><span>
      {label === 'Bookings' ? <CalendarDays size={18}/> : label === 'Tickets' || label === 'Walk-in' ? <TicketIcon size={18}/>
        : label === 'Account' || label === 'Today' ? <ShieldCheck size={18}/> : label === 'Scan' ? <Search size={18}/>
          : <Compass size={18}/>}
    </span>{label}</button>)}</nav>;
}
