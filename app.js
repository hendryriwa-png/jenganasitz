// ============ CONFIGURATION ============
const SUPABASE_URL = 'https://wpspoxilxzdjbjdzzici.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Indwc3BveGlseHpkamJqZHp6aWNpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODk0NzkxNTEsImV4cCI6MjEwNTA1NTE1MX0.2GMLPDw_tTEZIob_LjZ040FHcgJMr9r0HmVWwztrBis';
const _supabase = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const REGIONS = [
  'Arusha', 'Dar es Salaam', 'Dodoma', 'Geita', 'Iringa', 'Kagera', 'Katavi',
  'Kigoma', 'Kilimanjaro', 'Lindi', 'Manyara', 'Mara', 'Mbeya', 'Morogoro',
  'Mtwara', 'Mwanza', 'Njombe', 'Pemba North', 'Pemba South', 'Pwani',
  'Rukwa', 'Ruvuma', 'Shinyanga', 'Simiyu', 'Singida', 'Songwe', 'Tabora',
  'Tanga', 'Zanzibar Central/South', 'Zanzibar North', 'Zanzibar Urban/West'
];

const CATEGORIES = [
  {id: 'cement', name: 'Cement & Concrete', icon: '🏗️', count: 156},
  {id: 'steel', name: 'Steel & Rebar', icon: '⚙️', count: 203},
  {id: 'roofing', name: 'Roofing Sheets', icon: '🏠', count: 189},
  {id: 'tiles', name: 'Tiles & Flooring', icon: '🟦', count: 234},
  {id: 'paint', name: 'Paint & Finishes', icon: '🎨', count: 167},
  {id: 'plumbing', name: 'Plumbing & Pipes', icon: '🔧', count: 198},
  {id: 'electrical', name: 'Electrical', icon: '⚡', count: 145},
  {id: 'tools', name: 'Tools & Equipment', icon: '🛠️', count: 212},
  {id: 'timber', name: 'Timber & Lumber', icon: '🌲', count: 87},
  {id: 'aggregates', name: 'Sand & Aggregates', icon: '🏖️', count: 134},
  {id: 'sanitary', name: 'Sanitary Ware', icon: '🚿', count: 156},
  {id: 'hardware', name: 'Hardware & Fasteners', icon: '🔩', count: 289}
];

function categoryLabel(categoryId) {
  const category = CATEGORIES.find(item => item.id === String(categoryId || '').toLowerCase());
  return category ? category.name : (categoryId || 'Materials');
}

const VENDOR_TYPES = [
  {key: 'retail', label: 'Retail Seller', icon: '🏪', desc: 'Sell directly to consumers at your store', features: ['Direct sales', 'Walk-in customers', 'Local delivery']},
  {key: 'wholesale', label: 'Wholesaler', icon: '🏭', desc: 'Bulk sales to other businesses', features: ['Bulk pricing', 'B2B focus', 'Volume discounts']},
  {key: 'company', label: 'Company/Enterprise', icon: '🏢', desc: 'Registered company with multiple branches', features: ['Multi-location', 'Corporate clients', 'Contract supply']},
  {key: 'agent', label: 'Agent/Supplier', icon: '🤝', desc: 'Supply products on behalf of manufacturers', features: ['Commission-based', 'Regional coverage', 'Logistics support']},
  {key: 'manufacturing', label: 'Manufacturing', icon: '⚙️', desc: 'Produce your own construction materials', features: ['Custom production', 'Quality control', 'Direct pricing']}
];

// ============ STATE ============
let currentUser = null;
let authStep = 1;
let selectedAuthRole = null;
let selectedVendorType = null;
let currentLocation = 'Dar es Salaam';
let cart = [];
let allProducts = [];
let allVendors = [];
let currentSort = 'featured';
let activeFilters = {search: '', category: '', vendor: '', location: '', min: '', max: '', verified: false};
let demoMode = false;
let supabaseAvailable = true;
let regDocData = {};
let vendorUploadedImage = null;
let vendorsExpanded = false;
let categoriesOpen = false;
let activeSupplier = null;
let supplierReturnHash = null;
let lastSupplierTrigger = null;
const PRODUCT_PAGE_SIZE = 12;
let productLimit = PRODUCT_PAGE_SIZE;
let wishlist = [];
let recentlyViewed = [];
let lastWishlistTrigger = null;
const WISHLIST_KEY = 'jenganasi_wishlist';
const RECENT_KEY = 'jenganasi_recent';
let paymentMethods = [];
let paymentMethodsLoaded = false;
let paymentMethodsPromise = null;
let lastCheckoutPayment = '';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SITE_SETTINGS_DEFAULTS = Object.freeze({
  site_name: 'JengaNasi',
  tagline: 'Build smarter. Buy better.',
  support_email: 'info@jenganasi.co.tz',
  support_phone: '+255 684 595 822',
  default_location: 'Dar es Salaam',
  announcement_active: false,
  announcement_text: '',
  customer_registration_enabled: true,
  vendor_registration_enabled: true
});
let siteSettings = {...SITE_SETTINGS_DEFAULTS};
let siteSettingsLoaded = false;
let storefrontRealtimeChannel = null;
let wishlistRealtimeChannel = null;
let wishlistRealtimeCustomerId = '';
let wishlistRefreshTimer = null;
let settingsRefreshTimer = null;
let storefrontRefreshTimer = null;
let storefrontRefreshPromise = null;
let storefrontRefreshQueued = false;
let accountOrders = [];
let accountVendorNames = {};
let accountOrdersLoaded = false;
let accountOrdersLoading = false;
let accountOrdersPromise = null;
let accountOrdersError = '';
let accountActiveTab = 'orders';
let accountDrawerOpen = false;
let lastAccountTrigger = null;
let accountProfileDirty = false;
let accountProfileSaveBusy = false;
let accountRecheckTimer = null;
let accountRecheckInFlight = false;
let accountRecheckQueued = false;

// ============ UTILITY FUNCTIONS ============
function formatPrice(amount) {
  return new Intl.NumberFormat('sw-TZ', {style: 'currency', currency: 'TZS', minimumFractionDigits: 0}).format(amount);
}

function formatTZS(amount) {
  return formatPrice(amount);
}

const ESC_MAP = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'};

function esc(str) {
  return String(str == null ? '' : str).replace(/[&<>"']/g, c => ESC_MAP[c]);
}

const INLINE_IMAGE_PATTERN = /^data:image\/(?:png|jpe?g|webp|gif);base64,[a-z0-9+/=\s]+$/i;

function safeUrl(str) {
  if (!str) return '';
  const raw = String(str).trim();
  if (INLINE_IMAGE_PATTERN.test(raw)) return raw;
  try {
    const url = new URL(raw, location.origin);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
  } catch (e) {
    return '';
  }
}

function escUrl(str) {
  return encodeURIComponent(str);
}

async function hashPassword(password) {
  const encoder = new TextEncoder();
  const data = encoder.encode(password);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function hashPasswordV2(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const encoder = new TextEncoder();
  const data = encoder.encode(password);
  const hashBuffer = await crypto.subtle.digest('SHA-256', new Uint8Array([...salt, ...data]));
  const hash = Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
  return 'v2$' + Array.from(salt).map(b => b.toString(16).padStart(2, '0')).join('') + '$' + hash;
}

async function checkPwMatch(stored, raw) {
  if (stored.startsWith('v2$')) {
    const parts = stored.split('$');
    if (parts.length !== 3) return false;
    const salt = new Uint8Array(parts[1].match(/.{2}/g).map(b => parseInt(b, 16)));
    const encoder = new TextEncoder();
    const data = encoder.encode(raw);
    const hashBuffer = await crypto.subtle.digest('SHA-256', new Uint8Array([...salt, ...data]));
    const hash = Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
    return hash === parts[2];
  }
  const legacy = await hashPassword(raw);
  return stored === legacy || stored === raw;
}

const DEMO_USERS_KEY = 'jenganasi_demo_users';
function getDemoUsers() {
  try { return JSON.parse(localStorage.getItem(DEMO_USERS_KEY) || '[]'); } catch { return []; }
}

function findDemoUser(email) {
  return getDemoUsers().find(u => u.email.toLowerCase() === email.toLowerCase());
}

function addDemoUser(user) {
  const users = getDemoUsers();
  users.push(user);
  localStorage.setItem(DEMO_USERS_KEY, JSON.stringify(users));
  return user;
}

function sbUpdate(table, filter, data) {
  return _supabase.from(table).update(data).match(filter);
}

function sbInsert(table, data) {
  return _supabase.from(table).insert(data);
}

function registrationField(form, name) {
  if (!form || !form.elements) return null;
  return form.elements.namedItem(name) || null;
}

function registrationValue(form, name, { trim = true } = {}) {
  const field = registrationField(form, name);
  const raw = field && 'value' in field ? String(field.value || '') : '';
  return trim ? raw.trim() : raw;
}

function ccKeys(obj) {
  const result = {};
  for (const key in obj) {
    result[key.toLowerCase().replace(/_/g, '')] = obj[key];
  }
  return result;
}

async function signInWithOAuth(provider) {
  if (!['google'].includes(provider)) { showToast('Invalid provider', 'danger'); return; }
  if (demoMode) { showToast('OAuth not available in demo mode. Use email/password.', 'danger'); return; }
  showLoading('Redirecting to ' + provider + '...');
  try {
    const redirectTo = window.location.origin + window.location.pathname;
    const { error } = await _supabase.auth.signInWithOAuth({ provider, options: { redirectTo, skipBrowserRedirect: false } });
    if (error) throw error;
  } catch (err) {
    showToast('Failed to start ' + provider + ' sign-in: ' + err.message, 'danger');
    hideLoading();
  }
}

function openInfoModal(page) {
  const content = {
    terms: '<h3>Terms & Conditions</h3><p>By using JengaNasi, you agree to our terms of service. All transactions are governed by Tanzanian law. Vendors must provide accurate product information and fulfill orders promptly. Customers must provide accurate delivery information.</p>',
    privacy: '<h3>Privacy Policy</h3><p>We respect your privacy. Personal information is used only for order processing and service improvement. We never sell your data to third parties. You can request data deletion at any time.</p>',
    fees: '<h3>Site Fee Structure</h3><p>JengaNasi charges a 10% commission on all vendor sales. This covers platform maintenance, payment processing, and customer support. No hidden fees - you only pay when you sell.</p>'
  };
  document.getElementById('infoTitle').textContent = page.charAt(0).toUpperCase() + page.slice(1);
  document.getElementById('infoContent').innerHTML = content[page] || '<p>Content not available</p>';
  openModal('infoModal');
}

function showToast(message, type = 'info', duration = 4000) {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.innerHTML = `<span>${esc(message)}</span><button onclick="this.parentElement.remove()" style="margin-left:auto;background:none;border:none;color:inherit;font-size:1.25rem;line-height:1">&times;</button>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.animation = 'slideIn 300ms var(--ease) reverse';
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

function syncBodyScrollLock() {
  const modalOpen = Boolean(document.querySelector('.modal-overlay.active'));
  const wishlist = document.getElementById('wishlistOverlay');
  const wishlistOpen = Boolean(wishlist && !wishlist.hidden);
  const account = document.getElementById('accountOverlay');
  const accountOpen = accountDrawerOpen || Boolean(account && !account.hidden);
  document.body.style.overflow = modalOpen || wishlistOpen || accountOpen ? 'hidden' : '';
}

// Modal stacking is tracked explicitly instead of relying on computed
// z-index values, which can be stale in throttled/headless rendering.
const modalStack = [];

function syncModalStack() {
  modalStack.forEach((id, index) => {
    const modal = document.getElementById(id);
    if (modal) modal.style.zIndex = String(1000 + index);
  });
}

function removeFromModalStack(id) {
  const index = modalStack.indexOf(id);
  if (index !== -1) modalStack.splice(index, 1);
  syncModalStack();
}

function topModalId() {
  for (let index = modalStack.length - 1; index >= 0; index--) {
    const modal = document.getElementById(modalStack[index]);
    if (modal && modal.classList.contains('active')) return modal.id;
    modalStack.splice(index, 1);
  }
  return null;
}

function openModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  const existing = modalStack.indexOf(id);
  if (existing !== -1) modalStack.splice(existing, 1);
  modalStack.push(id);
  syncModalStack();
  modal.classList.add('active');
  syncBodyScrollLock();
  if (id === 'authModal') resetAuthFlow();
  if (id === 'locationModal') populateRegionSelects();
}

function closeModal(id) {
  if (id === 'supplierModal') {
    closeSupplierStorefront();
    return;
  }
  const modal = document.getElementById(id);
  if (!modal) return;
  modal.classList.remove('active');
  modal.style.removeProperty('z-index');
  removeFromModalStack(id);
  syncBodyScrollLock();
}

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const top = topModalId();
  if (top) {
    closeModal(top);
    return;
  }
  if (isAccountDrawerOpen()) {
    closeAccountDrawer();
    return;
  }
  const wishlistOverlay = document.getElementById('wishlistOverlay');
  if (wishlistOverlay && !wishlistOverlay.hidden) closeWishlist();
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab' || !isAccountDrawerOpen()) return;
  const overlay = document.getElementById('accountOverlay');
  if (!overlay) return;
  const focusable = Array.from(overlay.querySelectorAll(
    'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])'
  )).filter(el => !el.hidden && el.getClientRects().length > 0);
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (!overlay.contains(document.activeElement)) {
    e.preventDefault();
    first.focus();
    return;
  }
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
});

document.addEventListener('click', (e) => {
  if (e.target.classList.contains('modal-overlay')) {
    closeModal(e.target.id);
  }
});

function showLoading(message = 'Loading...') {
  let overlay = document.getElementById('loadingOverlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'loadingOverlay';
    overlay.className = 'loading-overlay';
    overlay.innerHTML = '<div class="loading-spinner"></div><p id="loadingText"></p>';
    document.body.appendChild(overlay);
  }
  document.getElementById('loadingText').textContent = message;
  overlay.classList.add('active');
}

function hideLoading() {
  const overlay = document.getElementById('loadingOverlay');
  if (overlay) overlay.classList.remove('active');
}

// ============ SITE SETTINGS ============
const ANNOUNCEMENT_DISMISS_KEY = 'jenganasi_announcement_dismissed';

function toBool(value, fallback = false) {
  if (value === true || value === false) return value;
  if (value == null) return fallback;
  const raw = String(value).trim().toLowerCase();
  if (['true', '1', 'yes', 'on'].includes(raw)) return true;
  if (['false', '0', 'no', 'off', ''].includes(raw)) return false;
  return fallback;
}

function normalizeSiteSettings(row) {
  const record = row && typeof row === 'object' ? row : {};
  const text = (value, fallback) => {
    const next = value == null ? '' : String(value).trim();
    return next || fallback;
  };
  return {
    site_name: text(record.site_name, SITE_SETTINGS_DEFAULTS.site_name),
    tagline: record.tagline == null ? SITE_SETTINGS_DEFAULTS.tagline : String(record.tagline),
    support_email: text(record.support_email, SITE_SETTINGS_DEFAULTS.support_email),
    support_phone: text(record.support_phone, SITE_SETTINGS_DEFAULTS.support_phone),
    default_location: text(record.default_location, SITE_SETTINGS_DEFAULTS.default_location),
    announcement_active: toBool(record.announcement_active, false),
    announcement_text: record.announcement_text == null ? '' : String(record.announcement_text),
    customer_registration_enabled: toBool(record.customer_registration_enabled, true),
    vendor_registration_enabled: toBool(record.vendor_registration_enabled, true)
  };
}

function customerRegistrationEnabled() {
  return toBool(siteSettings.customer_registration_enabled, true);
}

function vendorRegistrationEnabled() {
  return toBool(siteSettings.vendor_registration_enabled, true);
}

async function refreshSiteSettings({silent = true} = {}) {
  try {
    const {data, error} = await _supabase
      .from('site_settings')
      .select('id,site_name,tagline,support_email,support_phone,default_location,announcement_active,announcement_text,customer_registration_enabled,vendor_registration_enabled')
      .eq('id', 1)
      .maybeSingle();
    if (error) throw error;
    siteSettings = normalizeSiteSettings(data);
    siteSettingsLoaded = true;
  } catch (error) {
    if (!siteSettingsLoaded) siteSettings = normalizeSiteSettings(null);
    if (!silent) console.warn('Site settings could not be loaded:', error?.message || error);
    return siteSettings;
  }
  applySiteSettings();
  return siteSettings;
}

function applySiteSettings() {
  const siteName = String(siteSettings.site_name || SITE_SETTINGS_DEFAULTS.site_name).trim() || SITE_SETTINGS_DEFAULTS.site_name;
  const tagline = String(siteSettings.tagline == null ? '' : siteSettings.tagline).trim() || SITE_SETTINGS_DEFAULTS.tagline;
  const supportEmail = String(siteSettings.support_email || SITE_SETTINGS_DEFAULTS.support_email).trim() || SITE_SETTINGS_DEFAULTS.support_email;
  const supportPhone = String(siteSettings.support_phone || SITE_SETTINGS_DEFAULTS.support_phone).trim() || SITE_SETTINGS_DEFAULTS.support_phone;
  const defaultLocation = String(siteSettings.default_location || SITE_SETTINGS_DEFAULTS.default_location).trim() || SITE_SETTINGS_DEFAULTS.default_location;

  document.querySelectorAll('[data-site-logo]').forEach(el => {
    const split = Math.min(5, siteName.length);
    const first = siteName.slice(0, split);
    const rest = siteName.slice(split);
    el.innerHTML = rest ? `${esc(first)}<span class="logo-accent">${esc(rest)}</span>` : esc(first);
  });
  const title = document.querySelector('title');
  if (title) title.textContent = `${siteName} Tanzania — Construction Materials Marketplace`;
  const footerSiteName = document.getElementById('footerSiteName');
  if (footerSiteName) footerSiteName.textContent = siteName;
  const footerTagline = document.getElementById('footerTagline');
  if (footerTagline) footerTagline.textContent = tagline;

  const footerEmail = document.getElementById('footerSupportEmail');
  const footerEmailUs = document.getElementById('footerEmailUs');
  const suspendedEmail = document.getElementById('accountSuspendedEmail');
  [footerEmail, footerEmailUs, suspendedEmail].forEach(el => {
    if (el) el.href = `mailto:${supportEmail}`;
  });
  if (footerEmail) footerEmail.textContent = supportEmail;

  const footerPhone = document.getElementById('footerSupportPhone');
  if (footerPhone) {
    footerPhone.textContent = supportPhone;
    const dial = supportPhone.replace(/[^\d+]/g, '');
    if (dial) footerPhone.href = `tel:${dial}`;
  }
  const footerLocation = document.getElementById('footerSupportLocation');
  if (footerLocation) footerLocation.textContent = `${defaultLocation}, Tanzania`;

  renderAnnouncement();
  applyRegistrationAvailability();
  applyDefaultLocationIfNeeded();
}

function renderAnnouncement() {
  const banner = document.getElementById('siteAnnouncement');
  const textEl = document.getElementById('siteAnnouncementText');
  if (!banner || !textEl) return;
  const text = String(siteSettings.announcement_text || '').trim();
  if (!siteSettings.announcement_active || !text) {
    banner.hidden = true;
    textEl.textContent = '';
    return;
  }
  let dismissed = '';
  try { dismissed = localStorage.getItem(ANNOUNCEMENT_DISMISS_KEY) || ''; } catch { }
  textEl.textContent = text;
  banner.hidden = dismissed === text;
}

function dismissAnnouncement() {
  const text = String(siteSettings.announcement_text || '').trim();
  try { if (text) localStorage.setItem(ANNOUNCEMENT_DISMISS_KEY, text); } catch { }
  const banner = document.getElementById('siteAnnouncement');
  if (banner) banner.hidden = true;
}

function applyRegistrationAvailability() {
  const customerEnabled = customerRegistrationEnabled();
  const vendorEnabled = vendorRegistrationEnabled();
  document.querySelectorAll('[data-customer-registration-entry]').forEach(el => { el.hidden = !customerEnabled; });
  document.querySelectorAll('[data-vendor-registration-entry]').forEach(el => { el.hidden = !vendorEnabled; });
  syncAuthRoleOptions();
}

// ============ SESSION MANAGEMENT ============
function saveSession(user) {
  currentUser = user;
  try { sessionStorage.setItem('jenganasi_user', JSON.stringify(user)); } catch { }
}

function loadSession() {
  try {
    const stored = sessionStorage.getItem('jenganasi_user');
    if (stored) {
      currentUser = JSON.parse(stored);
      updateAuthUI();
    }
  } catch { }
}

function clearSession() {
  sessionStorage.removeItem('jenganasi_user');
  currentUser = null;
  updateAuthUI();
}

// Drop a dead session without calling the logout endpoint. Sending a
// deleted/expired JWT to /auth/v1/logout returns 403, which surfaces as a
// failed request in the console. Removing the stored token locally is enough:
// the next sign-in creates a fresh session.
function discardLocalSession() {
  try { _supabase.auth.stopAutoRefresh?.(); } catch { }
  try {
    if (typeof _supabase.auth._removeSession === 'function') {
      Promise.resolve(_supabase.auth._removeSession()).catch(() => {});
    }
  } catch { }
  try {
    const keys = [];
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (key && /^sb-.*-auth-token(\.\d+)?$/.test(key)) keys.push(key);
    }
    keys.forEach(key => localStorage.removeItem(key));
  } catch { }
  clearSession();
}

async function fetchProfileRow(table, userId) {
  const { data, error } = await _supabase.from(table).select('*').eq('id', userId).maybeSingle();
  if (error) {
    if (error.code !== 'PGRST116') console.warn(`Profile lookup failed (${table}):`, error.message);
    return null;
  }
  return data;
}

function profileFromRow(role, row, user) {
  const meta = user?.user_metadata || {};
  const profile = {
    id: user?.id || row.id,
    email: row.email || user?.email || '',
    name: row.name || meta.name || (user?.email ? user.email.split('@')[0] : 'Account'),
    role,
    verified: row.verified !== false,
    suspended: Boolean(row.suspended),
    joinedAt: row.joined_at || null,
    persisted: Boolean(row.id)
  };
  if (role === 'vendor') {
    profile.vendorEmail = row.email || user?.email || '';
    profile.storeName = row.store_name || meta.storeName || profile.name;
    profile.phone = row.phone || meta.phone || '';
    profile.region = row.region || meta.region || '';
    profile.vendorType = row.vendor_type || meta.vendorType || '';
    profile.brela = row.brela || meta.brela || '';
    profile.licence = row.licence || meta.licence || '';
    profile.businessLicense = row.business_license || meta.businessLicense || profile.licence;
    profile.nationalId = row.national_id || meta.nationalId || '';
    profile.tin = row.tin || meta.tin || '';
    profile.bankAccount = row.bank_account || meta.bankAccount || '';
    profile.nationalIdImage = row.national_id_image || '';
    profile.businessLicenseImage = row.business_license_image || '';
    profile.brelaImage = row.brela_image || '';
    profile.tinImage = row.tin_image || '';
    profile.documents = {
      nationalId: profile.nationalIdImage,
      businessLicense: profile.businessLicenseImage,
      brela: profile.brelaImage,
      tin: profile.tinImage
    };
  } else if (role === 'customer') {
    profile.phone = row.phone || meta.phone || '';
    profile.deliveryRegion = row.delivery_region || meta.deliveryRegion || '';
    profile.nationalId = row.national_id || meta.nationalId || '';
    profile.tin = row.tin || meta.tin || '';
    profile.paymentAccount = row.payment_account || meta.paymentAccount || '';
    profile.nationalIdImage = row.national_id_image || '';
    profile.tinImage = row.tin_image || '';
    profile.documents = {
      nationalId: profile.nationalIdImage,
      tin: profile.tinImage
    };
  } else if (role === 'admin') {
    profile.adminRole = row.role === 'sub_admin' ? 'sub_admin' : 'main_admin';
    profile.isMainAdmin = profile.adminRole === 'main_admin';
  }
  return profile;
}

function profilePayloadFor(user, role) {
  const meta = user.user_metadata || {};
  const email = user.email || '';
  const name = (meta.name || email.split('@')[0] || 'Account').trim();
  if (role === 'vendor') {
    const lat = Number(meta.lat);
    const lng = Number(meta.lng);
    return {
      id: user.id,
      email,
      name,
      phone: meta.phone || null,
      store_name: meta.storeName || name,
      brela: meta.brela || null,
      licence: meta.licence || null,
      business_license: meta.businessLicense || meta.licence || null,
      national_id: meta.nationalId || null,
      tin: meta.tin || null,
      bank_account: meta.bankAccount || null,
      photo: meta.photo || null,
      region: meta.region || '',
      lat: Number.isFinite(lat) ? lat : null,
      lng: Number.isFinite(lng) ? lng : null,
      vendor_type: meta.vendorType || '',
      role: 'vendor'
    };
  }
  return {
    id: user.id,
    email,
    name,
    phone: meta.phone || '',
    delivery_region: meta.deliveryRegion || null,
    national_id: meta.nationalId || '',
    tin: meta.tin || '',
    payment_account: meta.paymentAccount || '',
    role: 'customer'
  };
}

async function createProfileIfMissing(user, role) {
  const table = role === 'vendor' ? 'vendors' : 'customers';
  const { error } = await _supabase.from(table).insert(profilePayloadFor(user, role));
  if (error && error.code !== '23505') {
    console.warn(`Could not create ${table} profile:`, error.message);
    return null;
  }
  return fetchProfileRow(table, user.id);
}

const REGISTRATION_DOCUMENT_COLUMNS = {
  vendor: {
    nationalIdFile: 'national_id_image',
    businessLicenceFile: 'business_license_image',
    brelaFile: 'brela_image',
    tinFile: 'tin_image'
  },
  customer: {
    nationalIdFile: 'national_id_image'
  }
};

function registrationDocumentExtension(file) {
  const byType = {
    'application/pdf': 'pdf',
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif'
  };
  if (byType[file.type]) return byType[file.type];
  const extension = String(file.name || '').split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5);
  return extension || 'bin';
}

async function uploadRegistrationDocuments(role, userId) {
  if (!userId || typeof File === 'undefined') return {};
  const allowed = REGISTRATION_DOCUMENT_COLUMNS[role] || {};
  const files = Object.entries(regDocData).filter(([, file]) => file instanceof File);
  if (!files.length) return {};

  const updates = {};
  for (const [inputName, file] of files) {
    const column = allowed[inputName];
    if (!column) continue;
    const path = `${userId}/documents/${inputName}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${registrationDocumentExtension(file)}`;
    const { error } = await _supabase.storage
      .from('user-documents')
      .upload(path, file, {
        contentType: file.type || 'application/octet-stream',
        cacheControl: '3600',
        upsert: false
      });
    if (error) {
      console.warn(`Document upload failed (${inputName}):`, error.message);
      continue;
    }
    updates[column] = path;
  }

  if (!Object.keys(updates).length) return {};

  const table = role === 'vendor' ? 'vendors' : 'customers';
  const { error } = await _supabase.from(table).update(updates).eq('id', userId);
  if (error) {
    console.warn('Document paths could not be saved:', error.message);
    return {};
  }
  return updates;
}

function applyDocumentPaths(profile, paths) {
  if (!profile || !paths) return profile;
  profile.nationalIdImage = paths.national_id_image || profile.nationalIdImage || '';
  profile.businessLicenseImage = paths.business_license_image || profile.businessLicenseImage || '';
  profile.brelaImage = paths.brela_image || profile.brelaImage || '';
  profile.tinImage = paths.tin_image || profile.tinImage || '';
  profile.documents = {
    nationalId: profile.nationalIdImage || '',
    businessLicense: profile.businessLicenseImage || '',
    brela: profile.brelaImage || '',
    tin: profile.tinImage || ''
  };
  return profile;
}

async function resolveUserProfile(user, { createIfMissing = true } = {}) {
  if (!user) return null;

  const admin = await fetchProfileRow('admins', user.id);
  if (admin || user.app_metadata?.role === 'admin') {
    return profileFromRow('admin', admin || { email: user.email, name: user.user_metadata?.name }, user);
  }

  const vendor = await fetchProfileRow('vendors', user.id);
  if (vendor) return profileFromRow('vendor', vendor, user);

  const customer = await fetchProfileRow('customers', user.id);
  if (customer) return profileFromRow('customer', customer, user);

  if (!createIfMissing) return null;
  const role = user.user_metadata?.role === 'vendor' ? 'vendor' : 'customer';
  const created = await createProfileIfMissing(user, role);
  return profileFromRow(role, created || { email: user.email }, user);
}

function isSignedInCustomer() {
  return Boolean(currentUser && currentUser.role === 'customer' && currentUser.id && currentUser.persisted !== false);
}

async function restoreSession() {
  try {
    const { data, error } = await _supabase.auth.getSession();
    if (error) throw error;
    if (!data?.session) { clearSession(); return; }
    // Do not create profile rows while restoring an old session: the account
    // may have been deleted, and a cached JWT would otherwise resurrect an
    // orphaned profile. Missing profiles are created on the next sign-in.
    const profile = await resolveUserProfile(data.session.user, { createIfMissing: false });
    if (profile) {
      saveSession(profile);
      updateAuthUI();
      if (profile.role === 'customer') syncCustomerAccountState();
    } else {
      // The account no longer exists, so only clear the local token. A global
      // sign-out would call /auth/v1/logout with a dead JWT and return 403.
      discardLocalSession();
    }
  } catch (e) {
    console.warn('Session restore failed:', e.message);
  }
}

function friendlyAuthError(error) {
  const message = error?.message || '';
  if (/Invalid login credentials/i.test(message)) return 'Invalid email or password. Please try again.';
  if (/Email not confirmed/i.test(message)) return 'Please confirm your email address before signing in.';
  if (/User already registered/i.test(message)) return 'An account with this email already exists. Sign in instead.';
  if (/Password should be at least/i.test(message)) return 'Password must be at least 8 characters.';
  if (/rate limit|too many requests/i.test(message)) return 'Too many attempts. Please wait a minute and try again.';
  return message || 'Something went wrong. Please try again.';
}

function updateAuthUI() {
  const authBtn = document.getElementById('authBtn');
  const vendorBtn = document.getElementById('vendorBtn');
  const userMenu = document.getElementById('userMenu');
  const userNameEl = document.getElementById('userName');
  const mobileAuthBtn = document.getElementById('mobileAuthBtn');
  const mobileVendorBtn = document.getElementById('mobileVendorBtn');
  const mobileSignOutBtn = document.getElementById('mobileSignOutBtn');
  const footerDashboardItem = document.getElementById('footerDashboardItem');
  const footerDashboardLink = document.getElementById('footerDashboardLink');

  const dashboard = {
    admin: { href: '/admin', label: 'Admin Console' },
    vendor: { href: '/vendor', label: 'Vendor Dashboard' },
    customer: { href: '/#account', label: 'My Account' }
  };
  const customerLinks = document.querySelectorAll('[data-customer-account-link]');
  const mobileAccountLinks = document.getElementById('mobileAccountLinks');
  const userDashboardBtn = document.getElementById('userDashboardBtn');
  const isCustomer = Boolean(currentUser && currentUser.role === 'customer');

  if (currentUser) {
    const destination = dashboard[currentUser.role] || dashboard.customer;
    if (authBtn) authBtn.style.display = 'none';
    if (vendorBtn) vendorBtn.style.display = 'none';
    if (userMenu) userMenu.style.display = 'flex';
    if (userNameEl) userNameEl.textContent = (currentUser.name || 'Account').split(' ')[0];
    const dashBtn = document.getElementById('userDashboardBtn');
    if (dashBtn) {
      dashBtn.hidden = isCustomer;
      dashBtn.textContent = destination.label;
    }
    customerLinks.forEach(link => { link.hidden = !isCustomer; });
    if (mobileAccountLinks) mobileAccountLinks.hidden = !isCustomer;
    if (userDashboardBtn && !isCustomer) userDashboardBtn.textContent = destination.label;
    if (footerDashboardItem && footerDashboardLink) {
      footerDashboardLink.textContent = destination.label;
      footerDashboardLink.href = destination.href;
      footerDashboardItem.hidden = false;
    }
    if (mobileAuthBtn) {
      mobileAuthBtn.textContent = 'My Account';
      mobileAuthBtn.onclick = function () { openAccountDashboard(); };
      mobileAuthBtn.style.display = 'flex';
    }
    if (mobileVendorBtn) mobileVendorBtn.style.display = 'none';
    if (mobileSignOutBtn) mobileSignOutBtn.style.display = 'flex';
  } else {
    if (authBtn) authBtn.style.removeProperty('display');
    if (vendorBtn) vendorBtn.style.removeProperty('display');
    if (userMenu) userMenu.style.display = 'none';
    if (footerDashboardItem) footerDashboardItem.hidden = true;
    customerLinks.forEach(link => { link.hidden = true; });
    if (mobileAccountLinks) mobileAccountLinks.hidden = true;
    if (userDashboardBtn) userDashboardBtn.hidden = false;
    if (mobileAuthBtn) {
      mobileAuthBtn.textContent = 'Sign In';
      mobileAuthBtn.onclick = function () { openAuthModal(); };
      mobileAuthBtn.style.display = 'flex';
    }
    if (mobileVendorBtn) mobileVendorBtn.style.display = 'flex';
    if (mobileSignOutBtn) mobileSignOutBtn.style.display = 'none';
  }
}

function closeUserMenu() {
  const userMenu = document.getElementById('userMenu');
  const btn = document.getElementById('userMenuBtn');
  if (userMenu) userMenu.classList.remove('open');
  if (btn) btn.setAttribute('aria-expanded', 'false');
}

function openAccountDashboard(tab) {
  if (!currentUser) { openAuthModal('signin'); return; }
  closeUserMenu();
  if (currentUser.role === 'admin') { window.location.href = '/admin'; return; }
  if (currentUser.role === 'vendor') { window.location.href = '/vendor'; return; }
  if (tab === 'dashboard') tab = 'orders';
  openAccountDrawer(tab || 'orders');
}

async function signOutUser() {
  try {
    if (typeof _supabase !== 'undefined') await _supabase.auth.signOut();
  } catch (err) {
    console.warn('Sign out failed:', err);
  }
  sessionStorage.removeItem('sb_session');
  closeAccountDrawer({silent: true});
  unsubscribeWishlistRealtime();
  resetAccountState();
  clearSession();
  closeMobileMenu();
  closeUserMenu();
  showToast('Signed out', 'info');
}

function getLastSection() {
  return sessionStorage.getItem('lastSection') || 'home';
}

function navigateToSection(section) {
  const el = document.getElementById(section);
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    history.pushState(null, '', '#' + section);
  }
}

// ============ AUTH FLOW ============
function resetAuthFlow() {
  authStep = 1;
  selectedAuthRole = null;
  selectedVendorType = null;
  regDocData = {};
  vendorUploadedImage = null;
  ['customerForm', 'vendorForm'].forEach(id => {
    const form = document.getElementById(id);
    if (form) form.reset();
  });
  document.querySelectorAll('.file-preview').forEach(preview => { preview.innerHTML = ''; });
  updateAuthStepsUI();
  // Only reset the step containers. The customer/vendor/sign-in forms are
  // nested inside these containers and share the .auth-step class, so hiding
  // every .auth-step would also hide the form that is about to be shown.
  ['authStep1', 'authStep2', 'authStep2Vendor', 'authStep3', 'signinForm'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  });
  document.getElementById('customerForm').style.display = 'block';
  document.getElementById('vendorForm').style.display = 'block';
  document.getElementById('authStep1').style.display = 'block';
  document.querySelectorAll('.role-card').forEach(c => c.classList.remove('selected'));
  selectedAuthRole = null;
  syncAuthRoleOptions();
}

function syncAuthRoleOptions() {
  const customerEnabled = customerRegistrationEnabled();
  const vendorEnabled = vendorRegistrationEnabled();
  const customerCard = document.getElementById('roleCustomer');
  const vendorCard = document.getElementById('roleVendor');
  if (customerCard) {
    customerCard.hidden = !customerEnabled;
    customerCard.disabled = !customerEnabled;
  }
  if (vendorCard) {
    vendorCard.hidden = !vendorEnabled;
    vendorCard.disabled = !vendorEnabled;
  }
  if (selectedAuthRole === 'customer' && !customerEnabled) selectedAuthRole = null;
  if (selectedAuthRole === 'vendor' && !vendorEnabled) selectedAuthRole = null;
  if (!selectedAuthRole) {
    if (customerEnabled) selectedAuthRole = 'customer';
    else if (vendorEnabled) selectedAuthRole = 'vendor';
  }
  if (customerCard) customerCard.classList.toggle('selected', selectedAuthRole === 'customer');
  if (vendorCard) vendorCard.classList.toggle('selected', selectedAuthRole === 'vendor');
  const next = document.getElementById('roleNextBtn');
  if (next) next.disabled = !selectedAuthRole;
}

function updateAuthStepsUI() {
  document.querySelectorAll('.step').forEach((step, i) => {
    step.classList.toggle('active', i + 1 === authStep);
    step.classList.toggle('completed', i + 1 < authStep);
  });
  document.querySelectorAll('.step-line').forEach((line, i) => {
    line.classList.toggle('completed', i + 1 < authStep);
  });
}

function selectAuthRole(role) {
  if (role === 'customer' && !customerRegistrationEnabled()) return;
  if (role === 'vendor' && !vendorRegistrationEnabled()) return;
  selectedAuthRole = role;
  document.getElementById('roleCustomer')?.classList.toggle('selected', role === 'customer');
  document.getElementById('roleVendor')?.classList.toggle('selected', role === 'vendor');
  const next = document.getElementById('roleNextBtn');
  if (next) next.disabled = false;
}

function nextAuthStep() {
  if (authStep === 1) {
    if (selectedAuthRole === 'customer' && !customerRegistrationEnabled()) selectedAuthRole = null;
    if (selectedAuthRole === 'vendor' && !vendorRegistrationEnabled()) selectedAuthRole = null;
    if (!selectedAuthRole) {
      syncAuthRoleOptions();
      if (!selectedAuthRole) {
        showToast('New account registration is temporarily closed. Please contact support.', 'warning', 6000);
        return;
      }
    }
    authStep = 2;
    document.getElementById('authStep1').style.display = 'none';
    if (selectedAuthRole === 'customer') {
      document.getElementById('authStep2').style.display = 'block';
    } else {
      document.getElementById('authStep2Vendor').style.display = 'block';
      renderVendorCategories();
    }
  } else if (authStep === 2) {
    if (selectedAuthRole === 'vendor') {
      if (!selectedVendorType) return;
      authStep = 3;
      document.getElementById('authStep2Vendor').style.display = 'none';
      document.getElementById('authStep3').style.display = 'block';
    } else {
      // Customer form submits directly
      document.getElementById('customerForm').requestSubmit();
    }
  }
  updateAuthStepsUI();
}

function prevAuthStep() {
  if (authStep === 2) {
    authStep = 1;
    document.getElementById('authStep2').style.display = 'none';
    document.getElementById('authStep2Vendor').style.display = 'none';
    document.getElementById('authStep1').style.display = 'block';
  } else if (authStep === 3) {
    authStep = 2;
    document.getElementById('authStep3').style.display = 'none';
    document.getElementById('authStep2Vendor').style.display = 'block';
  }
  updateAuthStepsUI();
}

function renderVendorCategories() {
  const grid = document.getElementById('vendorCategoryGrid');
  if (!grid) return;
  grid.innerHTML = VENDOR_TYPES.map(vt => `
    <button type="button" class="vtype-card${selectedVendorType === vt.key ? ' selected' : ''}" onclick="selectVendorType('${vt.key}')" data-type="${vt.key}">
      <div class="vtype-icon">${vt.icon}</div>
      <h4>${vt.label}</h4>
      <p>${vt.desc}</p>
      <ul class="vtype-features">${vt.features.map(f => `<li><span class="vr-ok">✓</span>${f}</li>`).join('')}</ul>
    </button>
  `).join('');
}

function selectVendorType(key) {
  selectedVendorType = key;
  document.querySelectorAll('.vtype-card').forEach(c => c.classList.toggle('selected', c.dataset.type === key));
  document.getElementById('vendorCategoryNextBtn').disabled = false;
}

// ============ AUTH TABS ============
function switchAuthTab(tab) {
  const signinForm = document.getElementById('signinForm');
  const authStep1 = document.getElementById('authStep1');
  const authStep2 = document.getElementById('authStep2');
  const authStep2Vendor = document.getElementById('authStep2Vendor');
  const authStep3 = document.getElementById('authStep3');

  const registrationOpen = customerRegistrationEnabled() || vendorRegistrationEnabled();
  if (tab === 'signin' || !registrationOpen) {
    if (tab !== 'signin' && !registrationOpen) {
      showToast('New account registration is temporarily closed. Please sign in or contact support.', 'warning', 6000);
    }
    if (signinForm) signinForm.style.display = 'block';
    if (authStep1) authStep1.style.display = 'none';
    if (authStep2) authStep2.style.display = 'none';
    if (authStep2Vendor) authStep2Vendor.style.display = 'none';
    if (authStep3) authStep3.style.display = 'none';
  } else {
    if (signinForm) signinForm.style.display = 'none';
    if (authStep1) authStep1.style.display = 'block';
    if (authStep2) authStep2.style.display = 'none';
    if (authStep2Vendor) authStep2Vendor.style.display = 'none';
    if (authStep3) authStep3.style.display = 'none';
    resetAuthFlow();
  }
}

// ============ MODAL HELPERS ============
function openAuthModal(tab = 'signin') {
  openModal('authModal');
  switchAuthTab(tab);
}

function openCustomerRegistration() {
  if (!customerRegistrationEnabled()) {
    showToast('New customer registration is temporarily closed. Please sign in or contact support.', 'warning', 6000);
    return;
  }
  openAuthModal('register');
  selectAuthRole('customer');
}

function openVendorRegistration() {
  if (!vendorRegistrationEnabled()) {
    showToast('New supplier registration is temporarily closed. Please contact support for help.', 'warning', 6000);
    return;
  }
  openAuthModal('register');
  selectAuthRole('vendor');
  nextAuthStep();
}

function openLocationModal() {
  openModal('locationModal');
}

// ============ PASSWORD STRENGTH ============
function updatePasswordStrength(input, fillId, textId) {
  const val = input.value;
  const fill = document.getElementById(fillId);
  const text = document.getElementById(textId);
  if (!fill || !text) return;

  let strength = 0;
  if (val.length >= 8) strength++;
  if (/[A-Z]/.test(val)) strength++;
  if (/[a-z]/.test(val)) strength++;
  if (/[0-9]/.test(val)) strength++;
  if (/[^A-Za-z0-9]/.test(val)) strength++;

  const pct = (strength / 5) * 100;
  fill.style.width = pct + '%';

  const colors = ['var(--danger)', 'var(--danger)', 'var(--amber)', 'var(--success)', 'var(--success-dark)'];
  const texts = ['Very weak', 'Weak', 'Fair', 'Strong', 'Very strong'];
  fill.style.background = colors[strength] || 'var(--danger)';
  text.textContent = texts[strength] || 'Very weak';
}

document.addEventListener('input', (e) => {
  if (e.target.id === 'custPw') updatePasswordStrength(e.target, 'custPwFill', 'custPwText');
  if (e.target.id === 'vendPw') updatePasswordStrength(e.target, 'vendPwFill', 'vendPwText');
  if (e.target.id === 'resetPassword') updatePasswordStrength(e.target, 'resetPwFill', 'resetPwText');
});

// ============ FILE PREVIEW ============
function handleFilePreview(input, previewId) {
  const preview = document.getElementById(previewId);
  if (!preview) return;
  preview.innerHTML = '';
  const file = input.files && input.files[0];
  if (!file) {
    delete regDocData[input.name];
    return;
  }
  if (!file.type.startsWith('image/') && file.type !== 'application/pdf') {
    input.value = '';
    delete regDocData[input.name];
    showToast('Only images and PDFs allowed', 'danger');
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    input.value = '';
    delete regDocData[input.name];
    showToast('File must be under 5MB', 'danger');
    return;
  }

  regDocData[input.name] = file;

  const item = document.createElement('div');
  item.className = 'file-preview-item';

  if (file.type.startsWith('image/')) {
    const url = URL.createObjectURL(file);
    const image = document.createElement('img');
    image.src = url;
    image.alt = file.name;
    image.onload = () => URL.revokeObjectURL(url);
    item.appendChild(image);
  } else {
    const placeholder = document.createElement('div');
    placeholder.className = 'file-preview-pdf';
    placeholder.innerHTML = '<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>';
    item.appendChild(placeholder);
    const label = document.createElement('small');
    label.textContent = file.name;
    item.appendChild(label);
  }

  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'file-preview-remove';
  remove.setAttribute('aria-label', `Remove ${file.name}`);
  remove.innerHTML = '&times;';
  remove.addEventListener('click', () => {
    input.value = '';
    delete regDocData[input.name];
    item.remove();
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  item.appendChild(remove);
  preview.appendChild(item);
}

// ============ REGION SELECTS ============
function populateRegionSelects() {
  const selects = document.querySelectorAll('#locationRegionSelect, #vendRegion');
  selects.forEach(select => {
    const current = select.value;
    select.innerHTML = '<option value="">Select region</option>' + REGIONS.map(r => `<option value="${r}"${r === current ? ' selected' : ''}>${r}</option>`).join('');
  });
}

// ============ LOCATION ============
function useMyLocation() {
  if (!navigator.geolocation) {
    showToast('Geolocation not supported', 'danger');
    return;
  }
  showToast('Getting your location...', 'info');
  navigator.geolocation.getCurrentPosition(
    pos => {
      const {latitude, longitude} = pos.coords;
      showToast('Location found! Finding nearest region...', 'success');
      setTimeout(() => {
        document.getElementById('locationRegionSelect').value = currentLocation;
        showToast('Location set to ' + currentLocation, 'success');
      }, 1000);
    },
    err => {
      showToast('Could not get location. Please select manually.', 'warning');
    }
  );
}

function readStoredLocation() {
  try { return String(localStorage.getItem(LOCATION_KEY) || '').trim(); } catch { return ''; }
}

function ensureSelectOption(select, value) {
  if (!select || !value) return;
  if (!Array.from(select.options).some(option => option.value === value)) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = value;
    select.appendChild(option);
  }
}

function updateLocationDisplays() {
  const headerLocation = document.getElementById('location-text');
  if (headerLocation) headerLocation.textContent = currentLocation;
  const mobileLocation = document.getElementById('mobileLocationName');
  if (mobileLocation) mobileLocation.textContent = currentLocation;
  const modalSelect = document.getElementById('locationRegionSelect');
  if (modalSelect) {
    ensureSelectOption(modalSelect, currentLocation);
    if (modalSelect.options.length > 1) modalSelect.value = currentLocation;
  }
  const filterLocation = document.getElementById('filterLocation');
  if (filterLocation) {
    ensureSelectOption(filterLocation, currentLocation);
    if (activeFilters.location) filterLocation.value = activeFilters.location;
  }
  const accountSelect = document.getElementById('accountLocationSelect');
  if (accountSelect) {
    ensureSelectOption(accountSelect, currentLocation);
    accountSelect.value = currentLocation;
  }
}

function applyDeliveryLocation(region, {persist = true, filter = false} = {}) {
  const next = String(region || '').trim();
  if (!next) return false;
  currentLocation = next;
  if (persist) {
    try { localStorage.setItem(LOCATION_KEY, next); } catch { }
  }
  updateLocationDisplays();
  if (filter) {
    activeFilters = {...activeFilters, location: next};
    setProductFilters(activeFilters, {scroll: false});
  }
  return true;
}

function applyDefaultLocationIfNeeded() {
  if (readStoredLocation()) {
    updateLocationDisplays();
    return;
  }
  const accountRegion = currentUser && currentUser.role === 'customer' ? String(currentUser.deliveryRegion || '').trim() : '';
  if (accountRegion) {
    updateLocationDisplays();
    return;
  }
  const fallback = String(siteSettings.default_location || SITE_SETTINGS_DEFAULTS.default_location).trim();
  if (!fallback) return;
  applyDeliveryLocation(fallback, {persist: false, filter: false});
}

function syncAccountLocationPanel() {
  const select = document.getElementById('accountLocationSelect');
  if (!select) return;
  const desired = String(currentUser?.deliveryRegion || currentLocation || siteSettings.default_location || SITE_SETTINGS_DEFAULTS.default_location).trim();
  if (select.dataset.regionsReady !== '1') {
    select.innerHTML = '<option value="">Select region</option>' + REGIONS.map(region => `<option value="${esc(region)}">${esc(region)}</option>`).join('');
    select.dataset.regionsReady = '1';
  }
  ensureSelectOption(select, desired);
  select.value = desired;
  const button = document.getElementById('accountLocationSaveBtn');
  if (button) button.disabled = Boolean(currentUser?.suspended);
}

async function persistCustomerLocation(region) {
  const next = String(region || '').trim();
  if (!next || !isSignedInCustomer()) return false;
  if (currentUser.suspended) return false;
  const customerId = currentUser.id;
  try {
    const {data, error} = await _supabase
      .from('customers')
      .update({delivery_region: next})
      .eq('id', customerId)
      .select('id,delivery_region')
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new Error('Your delivery location could not be saved.');
    if (currentUser && currentUser.id === customerId) {
      currentUser = {...currentUser, deliveryRegion: data.delivery_region || next};
      saveSession(currentUser);
    }
    return true;
  } catch (error) {
    console.warn('Location could not be saved to your account:', error?.message || error);
    return false;
  }
}

function syncLocationWithAccount() {
  if (!currentUser || currentUser.role !== 'customer') {
    updateLocationDisplays();
    return;
  }
  const accountRegion = String(currentUser.deliveryRegion || '').trim();
  if (accountRegion) {
    applyDeliveryLocation(accountRegion, {persist: true, filter: false});
  } else {
    const stored = readStoredLocation();
    const fallback = stored || String(siteSettings.default_location || SITE_SETTINGS_DEFAULTS.default_location).trim();
    if (fallback) applyDeliveryLocation(fallback, {persist: false, filter: false});
    else updateLocationDisplays();
  }
  syncAccountLocationPanel();
}

async function saveAccountLocation(event) {
  if (event) event.preventDefault();
  if (!isSignedInCustomer()) {
    showToast('Please sign in to save a delivery location.', 'warning');
    return;
  }
  if (currentUser.suspended) {
    showToast('Your account is suspended. Contact support to restore your account.', 'danger');
    return;
  }
  const select = document.getElementById('accountLocationSelect');
  const region = select ? String(select.value || '').trim() : '';
  if (!region) {
    showToast('Please choose a delivery region.', 'warning');
    select?.focus();
    return;
  }
  const button = document.getElementById('accountLocationSaveBtn');
  if (button) button.disabled = true;
  showLoading('Saving your location...');
  try {
    const saved = await persistCustomerLocation(region);
    if (!saved) throw new Error('Your delivery location could not be saved. Please try again.');
    applyDeliveryLocation(region, {persist: true, filter: true});
    showToast(`Delivery location saved to ${region}.`, 'success');
  } catch (error) {
    showToast(error?.message || 'Could not save your location.', 'danger');
  } finally {
    hideLoading();
    if (button) button.disabled = Boolean(currentUser?.suspended);
  }
}

function saveLocation() {
  const select = document.getElementById('locationRegionSelect');
  const region = select ? String(select.value || '').trim() : '';
  if (!region) {
    showToast('Please select a region', 'warning');
    return;
  }
  applyDeliveryLocation(region, {persist: true, filter: true});
  closeModal('locationModal');
  persistCustomerLocation(region);
  showToast(`Delivery location set to ${region}. Showing suppliers there.`, 'success');
}

// ============ CART ============
function addToCart(product, quantity = 1) {
  const stock = Number(product.stock);
  const maxQuantity = Number.isFinite(stock) && stock > 0 ? stock : 9999;
  const existing = cart.find(item => String(item.id) === String(product.id));
  const current = existing ? existing.quantity : 0;
  const next = Math.min(maxQuantity, current + Math.max(1, Number(quantity) || 1));

  if (existing) {
    if (next === existing.quantity) {
      showToast(`Only ${stock} of ${product.name} available.`, 'warning');
      return;
    }
    existing.quantity = next;
  } else {
    if (next <= 0) {
      showToast('This product is out of stock.', 'warning');
      return;
    }
    cart.push({...product, quantity: next});
  }
  updateCartUI();
  showToast(`${product.name} added to cart`, 'success');
  openCart();
}

function removeFromCart(productId) {
  cart = cart.filter(item => item.id !== productId);
  updateCartUI();
}

function updateCartQuantity(productId, quantity) {
  const item = cart.find(item => String(item.id) === String(productId));
  if (item) {
    const stock = Number(item.stock);
    const maxQuantity = Number.isFinite(stock) && stock > 0 ? stock : 9999;
    item.quantity = Math.min(maxQuantity, Math.max(1, Number(quantity) || 1));
    updateCartUI();
  }
}

function updateCartUI() {
  const count = cart.reduce((sum, item) => sum + item.quantity, 0);
  const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const countEl = document.getElementById('cartCount');
  countEl.textContent = count;
  const bottomCountEl = document.getElementById('bottomCartCount');
  if (bottomCountEl) bottomCountEl.textContent = count;
  const cartBtn = document.getElementById('cartBtn');
  if (cartBtn) cartBtn.setAttribute('aria-label', `Shopping cart, ${count} item${count === 1 ? '' : 's'}`);
  document.getElementById('cartTotalAmount').textContent = formatPrice(total);

  const empty = document.getElementById('cartEmpty');
  const items = document.getElementById('cartItems');
  const footer = document.getElementById('cartFooter');

  if (cart.length === 0) {
    empty.style.display = 'block';
    items.style.display = 'none';
    items.innerHTML = '';
    footer.style.display = 'none';
  } else {
    empty.style.display = 'none';
    items.style.display = 'block';
    footer.style.display = 'block';
    items.innerHTML = cart.map(item => `
      <div class="cart-item">
        <img src="${safeUrl(item.image) || 'assets/product-placeholder.svg'}" alt="${esc(item.name)}" width="60" height="60">
        <div class="cart-item-info">
          <h4>${esc(item.name)}</h4>
          <p class="cart-item-vendor">${esc(item.vendor)}</p>
          <p class="cart-item-price">${formatPrice(item.price)} × ${item.quantity}</p>
        </div>
        <div class="cart-item-qty">
          <button type="button" data-cart-decrease="${esc(item.id)}" aria-label="Decrease quantity of ${esc(item.name)}">&minus;</button>
          <span>${esc(item.quantity)}</span>
          <button type="button" data-cart-increase="${esc(item.id)}" aria-label="Increase quantity of ${esc(item.name)}">+</button>
        </div>
        <button type="button" class="cart-item-remove" data-cart-remove="${esc(item.id)}" aria-label="Remove ${esc(item.name)} from cart">&times;</button>
      </div>
    `).join('');
  }
}

function openCart() {
  const dropdown = document.getElementById('cartDropdown');
  const trigger = document.getElementById('cartBtn');
  dropdown.classList.add('open');
  if (trigger) trigger.setAttribute('aria-expanded', 'true');
}

function closeCart() {
  const dropdown = document.getElementById('cartDropdown');
  const trigger = document.getElementById('cartBtn');
  dropdown.classList.remove('open');
  if (trigger) trigger.setAttribute('aria-expanded', 'false');
}

function toggleCart() {
  const dropdown = document.getElementById('cartDropdown');
  const trigger = document.getElementById('cartBtn');
  const isOpen = dropdown.classList.toggle('open');
  if (trigger) trigger.setAttribute('aria-expanded', String(isOpen));
}

document.addEventListener('click', (e) => {
  if (!e.target.closest('#cartDropdown')) {
    closeCart();
  }
  if (!e.target.closest('#userMenu')) {
    document.getElementById('userMenu')?.classList.remove('open');
    document.getElementById('userMenuBtn')?.setAttribute('aria-expanded', 'false');
  }

  const cartAction = e.target.closest('[data-cart-increase], [data-cart-decrease], [data-cart-remove]');
  if (cartAction) {
    const id = cartAction.dataset.cartIncrease ?? cartAction.dataset.cartDecrease ?? cartAction.dataset.cartRemove;
    const item = cart.find(entry => String(entry.id) === String(id));
    if (item) {
      if (cartAction.dataset.cartIncrease != null) updateCartQuantity(item.id, item.quantity + 1);
      else if (cartAction.dataset.cartDecrease != null) updateCartQuantity(item.id, item.quantity - 1);
      else removeFromCart(item.id);
    }
    return;
  }

  const wishlistToggle = e.target.closest('[data-wishlist-toggle]');
  if (wishlistToggle) {
    e.stopPropagation();
    toggleWishlist(wishlistToggle.dataset.wishlistToggle, wishlistToggle);
    return;
  }

  const wishlistRemove = e.target.closest('[data-wishlist-remove]');
  if (wishlistRemove) {
    e.stopPropagation();
    toggleWishlist(wishlistRemove.dataset.wishlistRemove);
    return;
  }

  const wishlistAdd = e.target.closest('[data-wishlist-add]');
  if (wishlistAdd) {
    e.stopPropagation();
    if (wishlistAdd.closest('#accountOverlay')) closeAccountDrawer({silent: true});
    closeWishlist();
    addToCartById(wishlistAdd.dataset.wishlistAdd);
    return;
  }

  const compareButton = e.target.closest('[data-compare]');
  if (compareButton) {
    e.stopPropagation();
    openCompareFor(compareButton.dataset.compare);
    return;
  }

  const addButton = e.target.closest('[data-add-to-cart]');
  if (addButton) {
    e.stopPropagation();
    addToCartById(addButton.dataset.addToCart);
    return;
  }
});

// ============ CHECKOUT ============
function fallbackPaymentMethods() {
  return [{
    method: 'cash_on_delivery',
    label: 'Cash on delivery',
    instructions: 'Pay the vendor in cash when your order is delivered.',
    collects_to_platform: false,
    sort_order: 0
  }];
}

async function loadPaymentMethods(force = false) {
  if (!_supabase) return checkoutPaymentMethods();
  if (paymentMethodsPromise && !force) return paymentMethodsPromise;
  paymentMethodsPromise = (async () => {
    try {
      const {data, error} = await _supabase
        .from('payment_accounts')
        .select('method,label,account_name,account_number,instructions,collects_to_platform,sort_order')
        .eq('active', true)
        .order('sort_order', {ascending: true});
      if (error) throw error;
      paymentMethods = (Array.isArray(data) ? data : [])
        .filter(item => item && item.method)
        .sort((a, b) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0));
      paymentMethodsLoaded = true;
      return paymentMethods;
    } catch (error) {
      console.warn('Payment methods could not be loaded:', error?.message || error);
      return paymentMethods;
    } finally {
      paymentMethodsPromise = null;
    }
  })();
  return paymentMethodsPromise;
}

function checkoutPaymentMethods() {
  return paymentMethodsLoaded ? paymentMethods : fallbackPaymentMethods();
}

function paymentMethodDescription(method) {
  if (!method) return '';
  return method.collects_to_platform
    ? 'Pay JengaNasi now. The vendor is paid after delivery.'
    : 'Pay the vendor when your order arrives.';
}

function paymentDetailHtml(method) {
  if (!method) {
    return '<div class="payment-instructions is-empty"><strong>No payment methods available</strong><p>Please contact JengaNasi support before placing this order.</p></div>';
  }

  if (!method.collects_to_platform) {
    return `<div class="payment-instructions">
      <strong>${esc(method.label || 'Cash on delivery')}</strong>
      <p>${esc(method.instructions || 'Pay the vendor in cash when your order is delivered.')}</p>
    </div>`;
  }

  const rows = [];
  if (method.account_name) rows.push(`<div><span>Account name</span><strong>${esc(method.account_name)}</strong></div>`);
  if (method.account_number) rows.push(`<div><span>Account number</span><strong class="mono">${esc(method.account_number)}</strong></div>`);
  const configured = rows.length === 2;

  return `<div class="payment-instructions">
    <strong>Pay to ${esc(method.label || 'JengaNasi')}</strong>
    ${configured ? `<div class="payment-account">${rows.join('')}</div>` : '<p class="payment-warning">This method is still being configured. Please choose another method or contact support.</p>'}
    <p>${esc(method.instructions || 'Send the order total, then submit the transaction reference after checkout. JengaNasi verifies the payment before the vendor delivers.')}</p>
  </div>`;
}

function updatePaymentDetail(methodName) {
  const method = checkoutPaymentMethods().find(item => item.method === methodName);
  lastCheckoutPayment = method ? method.method : '';
  const detail = document.getElementById('paymentMethodDetail');
  if (detail) detail.innerHTML = paymentDetailHtml(method);
}

async function openCheckout() {
  if (USE_DEMO_PRODUCTS) {
    showToast('This is a demo catalogue. Checkout is disabled — browse the live catalogue to place an order.', 'info', 6000);
    return;
  }
  if (cart.length === 0) {
    showToast('Your cart is empty', 'warning');
    return;
  }
  if (!currentUser) {
    closeCart();
    openAuthModal('signin');
    showToast('Please sign in to checkout', 'info');
    return;
  }
  if (currentUser.suspended) {
    closeCart();
    showToast('Your account is suspended. You cannot place new orders. Please contact support.', 'danger', 6000);
    return;
  }
  closeCart();
  openModal('checkoutModal');
  const content = document.getElementById('checkoutContent');
  if (content) {
    content.innerHTML = '<div class="checkout-loading" role="status" aria-live="polite"><span class="checkout-spinner" aria-hidden="true"></span><p>Loading payment options…</p></div>';
  }
  await loadPaymentMethods(true);
  renderCheckout();
}

function cartVendorGroups() {
  const groups = new Map();
  cart.forEach(item => {
    const key = item.vendorEmail || item.vendor || 'verified-vendor';
    if (!groups.has(key)) {
      groups.set(key, {vendor: item.vendor || 'Verified vendor', items: []});
    }
    groups.get(key).items.push(item);
  });
  return [...groups.values()];
}

function renderCheckout() {
  const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const itemCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const groups = cartVendorGroups();
  const content = document.getElementById('checkoutContent');
  if (!content) return;

  if (cart.length === 0) {
    content.innerHTML = `
      <div class="checkout-success">
        <div class="checkout-success-icon">🛒</div>
        <h3>Your cart is empty</h3>
        <p>Add materials from the catalogue to start an order.</p>
        <button class="btn btn-primary" onclick="closeModal('checkoutModal');scrollToProducts()">Browse products</button>
      </div>`;
    return;
  }

  const regionOptions = REGIONS.map(region => `<option value="${esc(region)}"${region === currentLocation ? ' selected' : ''}>${esc(region)}</option>`).join('');
  const phone = currentUser?.phone || '';
  const methods = checkoutPaymentMethods();
  const selected = methods.find(method => method.method === lastCheckoutPayment)
    || methods.find(method => method.method === 'cash_on_delivery')
    || methods[0]
    || null;
  lastCheckoutPayment = selected ? selected.method : '';
  const noMethods = methods.length === 0;

  content.innerHTML = `
    <form id="checkoutForm" onsubmit="placeOrder(event)" novalidate>
      <div class="auth-head">
        <h3>Review your order</h3>
        <p>${itemCount} item${itemCount === 1 ? '' : 's'} from ${groups.length} vendor${groups.length === 1 ? '' : 's'}</p>
      </div>
      <div class="checkout-vendors">
        ${groups.map(group => `
          <div class="checkout-vendor-group">
            <div class="checkout-vendor-name">🏪 ${esc(group.vendor)}</div>
            ${group.items.map(item => `
              <div class="cart-item">
                <img src="${safeUrl(item.image) || 'assets/product-placeholder.svg'}" alt="${esc(item.name)}" width="48" height="48">
                <div class="cart-item-info">
                  <h4>${esc(item.name)}</h4>
                  <p class="cart-item-price">${formatPrice(item.price)} × ${esc(item.quantity)} ${esc(item.unit || '')}</p>
                </div>
              </div>`).join('')}
          </div>`).join('')}
      </div>
      <div class="cart-total"><span>Order subtotal</span><span class="cart-total-amount">${formatPrice(total)}</span></div>
      <p class="checkout-note">Delivery is arranged directly with each vendor after you order. Online payments go to JengaNasi, and the vendor is paid after delivery.</p>

      <div class="input-group">
        <label for="checkoutAddress">Delivery address</label>
        <textarea id="checkoutAddress" name="address" rows="3" required maxlength="500"
          placeholder="Street, plot number, landmark, and area">${esc(currentUser?.address || '')}</textarea>
      </div>
      <div class="input-row">
        <div class="input-group">
          <label for="checkoutRegion">Region</label>
          <select id="checkoutRegion" name="region" required>${regionOptions}</select>
        </div>
        <div class="input-group">
          <label for="checkoutPhone">Phone for delivery</label>
          <input id="checkoutPhone" name="phone" type="tel" value="${esc(phone)}"
            placeholder="+255 7XX XXX XXX" required autocomplete="tel" maxlength="20">
        </div>
      </div>
      <div class="input-group">
        <label id="checkoutPaymentLabel">Payment method</label>
        ${noMethods
          ? '<p class="payment-warning">No payment methods are available right now. Please contact JengaNasi support before ordering.</p>'
          : `<div class="payment-options" role="radiogroup" aria-labelledby="checkoutPaymentLabel">
              ${methods.map(method => `
                <label class="payment-option">
                  <input type="radio" name="payment" value="${esc(method.method)}"${method.method === selected.method ? ' checked' : ''}>
                  <span class="payment-option-copy">
                    <strong>${esc(method.label || method.method)}</strong>
                    <small>${esc(paymentMethodDescription(method))}</small>
                  </span>
                </label>`).join('')}
            </div>`}
        <div id="paymentMethodDetail" class="payment-method-detail">${paymentDetailHtml(selected)}</div>
      </div>
      <button type="submit" class="btn btn-primary btn-lg btn-block" id="placeOrderBtn"${noMethods ? ' disabled' : ''}>Place order · ${formatPrice(total)}</button>
      <p class="checkout-fineprint">By placing this order you agree to the <a href="legal.html#terms" target="_blank" rel="noopener">terms of sale</a>.</p>
    </form>`;

  const form = document.getElementById('checkoutForm');
  if (form) {
    form.addEventListener('change', event => {
      if (event.target && event.target.name === 'payment') {
        updatePaymentDetail(event.target.value);
      }
    });
  }
}

function friendlyOrderError(error) {
  const message = String(error?.message || error || '');
  const cleaned = message.replace(/^(place_marketplace_order|submit_order_payment):\s*/i, '');
  return cleaned || 'We could not place your order. Please try again.';
}

async function placeOrder(event) {
  if (event) event.preventDefault();
  if (!currentUser) {
    closeModal('checkoutModal');
    openAuthModal('signin');
    showToast('Please sign in to place your order', 'info');
    return;
  }
  if (currentUser.suspended) {
    closeModal('checkoutModal');
    showToast('Your account is suspended. You cannot place orders. Please contact support.', 'danger', 6000);
    return;
  }
  if (USE_DEMO_PRODUCTS) {
    showToast('Checkout is disabled in demo mode. Browse the live catalogue to place an order.', 'info', 6000);
    return;
  }

  const form = document.getElementById('checkoutForm');
  if (!form) return;

  const fieldValue = name => {
    const field = form.elements.namedItem(name);
    return field ? String(field.value || '') : '';
  };
  const address = fieldValue('address').trim();
  const phone = fieldValue('phone').trim();
  const region = fieldValue('region').trim();
  const payment = fieldValue('payment') || 'cash_on_delivery';
  const method = checkoutPaymentMethods().find(item => item.method === payment);
  const digits = phone.replace(/[^\d+]/g, '');

  if (!method) {
    showToast('Choose a payment method before placing your order.', 'warning');
    return;
  }
  if (method.collects_to_platform && (!method.account_name || !method.account_number)) {
    showToast('This payment method is still being configured. Please choose another method.', 'warning');
    return;
  }
  if (address.length < 8) {
    showToast('Please enter a full delivery address.', 'warning');
    form.elements.namedItem('address')?.focus();
    return;
  }
  if (!/^(?:\+?255|0)\d{9}$/.test(digits)) {
    showToast('Enter a valid Tanzanian phone number, for example +255 754 123 456.', 'warning');
    form.elements.namedItem('phone')?.focus();
    return;
  }
  if (cart.length === 0) {
    showToast('Your cart is empty.', 'warning');
    return;
  }

  const items = cart.map(item => ({product_id: String(item.id), quantity: Number(item.quantity)}));
  const itemCount = cart.reduce((sum, item) => sum + Number(item.quantity || 0), 0);

  showLoading('Placing your order...');
  try {
    const {data, error} = await _supabase.rpc('place_marketplace_order', {
      p_items: items,
      p_address: address,
      p_phone: phone,
      p_region: region,
      p_payment_method: payment
    });
    if (error) throw error;
    if (!data || !data.group_id) throw new Error('No order confirmation was received.');

    cart = [];
    updateCartUI();
    closeCart();
    renderCheckoutConfirmation(data, phone, itemCount);
    await loadProducts();
  } catch (error) {
    showToast(friendlyOrderError(error), 'danger', 7000);
  } finally {
    hideLoading();
  }
}

function renderCheckoutConfirmation(data, phone, itemCount = 0) {
  const content = document.getElementById('checkoutContent');
  if (!content) return;
  const vendorCount = Number(data.vendor_count) || 1;
  const total = Number(data.total) || 0;
  const payment = data.payment && typeof data.payment === 'object' ? data.payment : {};
  const collects = payment.collects_to_platform === true || payment.collects_to_platform === 'true';
  const methodLabel = payment.label || String(payment.method || 'cash_on_delivery').replace(/_/g, ' ');
  const accountName = payment.account_name || '';
  const accountNumber = payment.account_number || '';
  const instructions = payment.instructions || '';
  const reference = payment.reference || data.group_id;

  const paymentBlock = collects ? `
      <section class="checkout-payment-card" aria-labelledby="checkoutPaymentHeading">
        <h4 id="checkoutPaymentHeading">Complete your payment</h4>
        <div class="checkout-payment-amount"><span>Amount to pay</span><strong>${formatPrice(total)}</strong></div>
        <div class="checkout-payment-rows">
          <div><span>Method</span><strong>${esc(methodLabel)}</strong></div>
          ${accountName ? `<div><span>Account name</span><strong>${esc(accountName)}</strong></div>` : ''}
          ${accountNumber ? `<div><span>Account number</span><strong class="mono">${esc(accountNumber)}</strong></div>` : ''}
          <div><span>Order reference</span><strong class="mono">${esc(reference)}</strong></div>
        </div>
        <p class="checkout-payment-hint">${esc(instructions || 'Send the exact amount, then submit the transaction reference below. JengaNasi verifies the payment before the vendor delivers.')}</p>
        <form id="paymentProofForm" data-group-id="${esc(data.group_id)}" novalidate>
          <div class="input-group">
            <label for="paymentReference">Transaction reference</label>
            <input id="paymentReference" name="reference" type="text" required minlength="4" maxlength="80" autocomplete="off" placeholder="e.g. MPESA 8N7K2L4Q">
          </div>
          <div class="input-row">
            <div class="input-group">
              <label for="paymentPayerPhone">Phone used to pay <span class="label-hint">(optional)</span></label>
              <input id="paymentPayerPhone" name="payerPhone" type="tel" maxlength="40" autocomplete="tel" value="${esc(phone)}">
            </div>
            <div class="input-group">
              <label for="paymentNote">Note <span class="label-hint">(optional)</span></label>
              <input id="paymentNote" name="note" type="text" maxlength="300" placeholder="Anything we should know">
            </div>
          </div>
          <button type="submit" class="btn btn-primary btn-block">Submit payment reference</button>
        </form>
        <p class="checkout-fineprint">The vendor is paid after delivery. You can also submit this reference later from My orders.</p>
      </section>` : `
      <div class="checkout-success-summary">
        <div><span>Payment</span><strong>${esc(methodLabel)}</strong></div>
        <div><span>Due on delivery</span><strong>${formatPrice(total)}</strong></div>
      </div>
      <p>Pay the vendor when your order arrives. Keep order #${esc(data.group_id)} handy for any questions.</p>`;

  content.innerHTML = `
    <div class="checkout-success">
      <div class="checkout-success-icon">✓</div>
      <h3>Order placed</h3>
      <p class="checkout-order-number">Order #${esc(data.group_id)}</p>
      <div class="checkout-success-summary">
        <div><span>Vendors</span><strong>${vendorCount}</strong></div>
        <div><span>Items</span><strong>${itemCount || '—'}</strong></div>
        <div><span>Total</span><strong>${formatPrice(total)}</strong></div>
      </div>
      ${paymentBlock}
      <div class="checkout-success-actions">
        <button class="btn btn-primary" onclick="closeModal('checkoutModal');openCustomerDashboard()">View my orders</button>
        <button class="btn btn-outline" onclick="closeModal('checkoutModal');scrollToProducts()">Continue shopping</button>
      </div>
    </div>`;

  const proofForm = document.getElementById('paymentProofForm');
  if (proofForm) proofForm.addEventListener('submit', submitPaymentProof);
}

async function submitPaymentProof(event) {
  event.preventDefault();
  const form = event.currentTarget || event.target;
  if (!form) return;
  if (currentUser?.suspended) {
    showToast('Your account is suspended. Payment references cannot be submitted right now.', 'danger', 6000);
    return;
  }
  const groupId = String(form.dataset.groupId || '').trim();
  const referenceField = form.elements.namedItem('reference');
  const reference = String(referenceField?.value || '').trim();
  const payerPhone = String(form.elements.namedItem('payerPhone')?.value || '').trim();
  const note = String(form.elements.namedItem('note')?.value || '').trim();

  if (!groupId) {
    showToast('This order reference is missing. Please refresh My orders.', 'danger');
    return;
  }
  if (reference.length < 4) {
    showToast('Enter the transaction reference from your payment.', 'warning');
    referenceField?.focus();
    return;
  }

  const button = form.querySelector('button[type="submit"]');
  if (button) button.disabled = true;
  showLoading('Submitting your payment reference...');
  try {
    const {data, error} = await _supabase.rpc('submit_order_payment', {
      p_group_id: groupId,
      p_reference: reference,
      p_payer_phone: payerPhone,
      p_note: note
    });
    if (error) throw error;

    const content = document.getElementById('checkoutContent');
    if (content) {
      content.innerHTML = `
        <div class="checkout-success">
          <div class="checkout-success-icon">✓</div>
          <h3>Payment reference received</h3>
          <p class="checkout-order-number">Order #${esc(groupId)}</p>
          <p>We will verify your payment and update the order. You can follow the status in My orders.</p>
          <div class="checkout-success-actions">
            <button class="btn btn-primary" onclick="closeModal('checkoutModal');openCustomerDashboard()">View my orders</button>
            <button class="btn btn-outline" onclick="closeModal('checkoutModal');scrollToProducts()">Continue shopping</button>
          </div>
        </div>`;
    }
    showToast('Payment reference submitted. We will verify it shortly.', 'success');
  } catch (error) {
    console.error('Payment reference submission failed:', error);
    showToast(friendlyOrderError(error), 'danger', 7000);
  } finally {
    hideLoading();
    if (button) button.disabled = false;
  }
}

// ============ SHOPPING HELPERS ============
const LOCATION_KEY = 'jenganasi_location';

function readStoredList(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function saveStoredList(key, list) {
  try { localStorage.setItem(key, JSON.stringify(list)); } catch { }
}

function loadWishlist() {
  wishlist = readStoredList(WISHLIST_KEY).map(String);
  updateWishlistUI();
}

function saveWishlist() {
  saveStoredList(WISHLIST_KEY, wishlist);
  updateWishlistUI();
}

function isWishlisted(productId) {
  return wishlist.includes(String(productId));
}

function updateWishlistUI() {
  const count = wishlist.length;
  const countEl = document.getElementById('wishlistCount');
  if (countEl) countEl.textContent = String(count);
  const mobileCount = document.getElementById('mobileWishlistCount');
  if (mobileCount) mobileCount.textContent = String(count);
  const accountCount = document.getElementById('accountWishlistCount');
  if (accountCount) accountCount.textContent = String(count);
  const button = document.getElementById('wishlistBtn');
  if (button) button.setAttribute('aria-label', `Wishlist, ${count} saved item${count === 1 ? '' : 's'}`);
  const footer = document.getElementById('wishlistFooter');
  if (footer) footer.hidden = count === 0;
  const itemCount = document.getElementById('wishlistItemCount');
  if (itemCount) itemCount.textContent = String(count);
  const plural = document.getElementById('wishlistItemPlural');
  if (plural) plural.textContent = count === 1 ? '' : 's';
  if (accountDrawerOpen && accountActiveTab === 'wishlist') renderAccountWishlist();
}

function toggleWishlist(productId, trigger) {
  const id = String(productId);
  const product = allProducts.find(item => String(item.id) === id);
  const wasSaved = isWishlisted(id);
  wishlist = wasSaved ? wishlist.filter(item => item !== id) : [...wishlist, id];
  saveWishlist();
  renderWishlistDrawer();
  renderAccountWishlist();
  persistWishlistToggle(id, !wasSaved);
  if (trigger) {
    trigger.classList.toggle('is-saved', !wasSaved);
    trigger.setAttribute('aria-pressed', String(!wasSaved));
    trigger.setAttribute('aria-label', `${wasSaved ? 'Save' : 'Remove'} ${product?.name || 'product'} ${wasSaved ? 'to' : 'from'} wishlist`);
  }
  showToast(wasSaved ? 'Removed from wishlist' : 'Saved to wishlist', wasSaved ? 'info' : 'success');
}

async function persistWishlistToggle(productId, added) {
  if (!isSignedInCustomer()) return;
  const id = String(productId);
  if (!UUID_PATTERN.test(id)) return;
  const customerId = currentUser.id;
  try {
    let error = null;
    if (added) {
      ({error} = await _supabase.from('wishlists').insert({customer_id: customerId, product_id: id}));
      if (error && error.code === '23505') error = null;
    } else {
      ({error} = await _supabase.from('wishlists').delete().eq('customer_id', customerId).eq('product_id', id));
    }
    if (error) throw error;
  } catch (error) {
    console.warn('Wishlist update failed:', error?.message || error);
    if (!isSignedInCustomer() || currentUser.id !== customerId) return;
    if (added) wishlist = wishlist.filter(item => item !== id);
    else if (!wishlist.includes(id)) wishlist = [...wishlist, id];
    saveStoredList(WISHLIST_KEY, wishlist);
    updateWishlistUI();
    renderWishlistDrawer();
    renderAccountWishlist();
    showToast('Could not update your saved items. Please try again.', 'danger');
  }
}

async function syncWishlistWithAccount() {
  if (!isSignedInCustomer()) return;
  const customerId = currentUser.id;
  const localIds = new Set(wishlist.map(String));
  try {
    const {data, error} = await _supabase
      .from('wishlists')
      .select('product_id')
      .eq('customer_id', customerId);
    if (error) throw error;
    if (!isSignedInCustomer() || currentUser.id !== customerId) return;
    const remoteIds = new Set((data || []).map(row => String(row.product_id)));
    const toUpload = [...localIds].filter(id => UUID_PATTERN.test(id) && !remoteIds.has(id));
    for (const id of toUpload) {
      const {error: insertError} = await _supabase
        .from('wishlists')
        .insert({customer_id: customerId, product_id: id});
      if (!insertError || insertError.code === '23505') remoteIds.add(id);
    }
    wishlist = [...remoteIds];
    saveStoredList(WISHLIST_KEY, wishlist);
    updateWishlistUI();
    renderWishlistDrawer();
    renderAccountWishlist();
  } catch (error) {
    console.warn('Wishlist sync failed:', error?.message || error);
  }
  if (isSignedInCustomer() && currentUser.id === customerId) subscribeWishlistRealtime();
}

function subscribeWishlistRealtime() {
  if (!isSignedInCustomer()) return;
  const customerId = currentUser.id;
  if (wishlistRealtimeChannel && wishlistRealtimeCustomerId === customerId) return;
  unsubscribeWishlistRealtime();
  try {
    const unique = Math.random().toString(36).slice(2, 8);
    const channel = _supabase
      .channel(`wishlist-sync-${customerId.slice(0, 8)}-${unique}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'wishlists',
        filter: `customer_id=eq.${customerId}`
      }, () => scheduleWishlistRefresh())
      .subscribe(status => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.warn('Wishlist realtime status:', status);
        }
      });
    wishlistRealtimeChannel = channel;
    wishlistRealtimeCustomerId = customerId;
  } catch (error) {
    console.warn('Wishlist realtime subscription failed:', error?.message || error);
  }
}

function unsubscribeWishlistRealtime() {
  if (wishlistRefreshTimer) {
    clearTimeout(wishlistRefreshTimer);
    wishlistRefreshTimer = null;
  }
  wishlistRealtimeCustomerId = '';
  if (!wishlistRealtimeChannel) return;
  try { _supabase.removeChannel(wishlistRealtimeChannel); } catch { }
  wishlistRealtimeChannel = null;
}

function scheduleWishlistRefresh(delay = 200) {
  if (wishlistRefreshTimer) clearTimeout(wishlistRefreshTimer);
  wishlistRefreshTimer = setTimeout(() => {
    wishlistRefreshTimer = null;
    syncWishlistFromRemote().catch(error => console.warn('Wishlist refresh failed:', error?.message || error));
  }, delay);
}

async function syncWishlistFromRemote() {
  if (!isSignedInCustomer()) return;
  const customerId = currentUser.id;
  try {
    const {data, error} = await _supabase
      .from('wishlists')
      .select('product_id')
      .eq('customer_id', customerId);
    if (error) throw error;
    if (!isSignedInCustomer() || currentUser.id !== customerId) return;
    wishlist = (data || []).map(row => String(row.product_id));
    saveStoredList(WISHLIST_KEY, wishlist);
    updateWishlistUI();
    renderWishlistDrawer();
    renderAccountWishlist();
  } catch (error) {
    console.warn('Wishlist refresh failed:', error?.message || error);
  }
}

function renderAccountWishlist() {
  const container = document.getElementById('accountWishlist');
  const countEl = document.getElementById('accountWishlistCount');
  if (countEl) countEl.textContent = String(wishlist.length);
  if (!container) return;
  const items = wishlist
    .map(id => allProducts.find(product => String(product.id) === String(id)))
    .filter(Boolean);
  if (!items.length) {
    container.innerHTML = accountEmptyHtml('♡', 'No saved materials yet', 'Tap the heart on any product to keep it here for later.', '<button type="button" class="btn btn-primary btn-sm" onclick="closeAccountDrawer();scrollToProducts()">Browse materials</button>');
    return;
  }
  container.innerHTML = `<div class="account-wishlist-list">${items.map(product => {
    const stock = Number(product.stock || 0);
    return `<article class="wishlist-item account-wishlist-item">
      <img src="${productImage(product)}" alt="${esc(product.name)}" width="64" height="64" loading="lazy"
        onerror="this.onerror=null;this.src='assets/product-placeholder.svg'">
      <div class="wishlist-item-info">
        <span class="wishlist-item-brand">${esc(productBrand(product))}</span>
        <h3>${esc(product.name)}</h3>
        <p>${formatPrice(product.price)} <span>/${esc(product.unit || 'unit')}</span></p>
        <span class="wishlist-item-vendor">${esc(product.vendor || 'Verified supplier')}</span>
      </div>
      <div class="wishlist-item-actions">
        <button type="button" class="btn btn-primary btn-sm" data-wishlist-add="${esc(product.id)}" ${stock <= 0 ? 'disabled' : ''}>
          ${stock <= 0 ? 'Out of stock' : 'Add to cart'}
        </button>
        <button type="button" class="wishlist-remove" data-wishlist-remove="${esc(product.id)}" aria-label="Remove ${esc(product.name)} from wishlist">Remove</button>
      </div>
    </article>`;
  }).join('')}</div>`;
}

function renderWishlistDrawer() {
  const container = document.getElementById('wishlistItems');
  if (!container) return;
  const items = wishlist
    .map(id => allProducts.find(product => String(product.id) === String(id)))
    .filter(Boolean);

  if (items.length === 0) {
    container.innerHTML = `
      <div class="drawer-empty">
        <span class="drawer-empty-icon" aria-hidden="true">
          <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
        </span>
        <h3>Your wishlist is empty</h3>
        <p>Tap the heart on any material to save it here for later.</p>
        <button type="button" class="btn btn-primary" onclick="closeWishlist();scrollToProducts()">Browse materials</button>
      </div>`;
    updateWishlistUI();
    return;
  }

  container.innerHTML = items.map(product => {
    const stock = Number(product.stock || 0);
    return `
      <article class="wishlist-item">
        <img src="${productImage(product)}" alt="${esc(product.name)}" width="72" height="72" loading="lazy"
          onerror="this.onerror=null;this.src='assets/product-placeholder.svg'">
        <div class="wishlist-item-info">
          <span class="wishlist-item-brand">${esc(productBrand(product))}</span>
          <h3>${esc(product.name)}</h3>
          <p>${formatPrice(product.price)} <span>/${esc(product.unit || 'unit')}</span></p>
          <span class="wishlist-item-vendor">${esc(product.vendor || 'Verified supplier')}</span>
        </div>
        <div class="wishlist-item-actions">
          <button type="button" class="btn btn-primary btn-sm" data-wishlist-add="${esc(product.id)}" ${stock <= 0 ? 'disabled' : ''}>
            ${stock <= 0 ? 'Out of stock' : 'Add to cart'}
          </button>
          <button type="button" class="wishlist-remove" data-wishlist-remove="${esc(product.id)}" aria-label="Remove ${esc(product.name)} from wishlist">
            Remove
          </button>
        </div>
      </article>`;
  }).join('');

  updateWishlistUI();
}

function openWishlist() {
  const overlay = document.getElementById('wishlistOverlay');
  if (!overlay) return;
  lastWishlistTrigger = document.activeElement;
  closeMobileMenu();
  renderWishlistDrawer();
  overlay.hidden = false;
  syncBodyScrollLock();
  // Force a reflow so the opening transition runs, then mark open
  // synchronously (rAF is paused in background/headless tabs).
  void overlay.offsetWidth;
  overlay.classList.add('is-open');
  overlay.querySelector('.modal-close')?.focus({preventScroll: true});
}

function closeWishlist() {
  const overlay = document.getElementById('wishlistOverlay');
  if (!overlay || overlay.hidden) return;
  overlay.classList.remove('is-open');
  setTimeout(() => {
    overlay.hidden = true;
    syncBodyScrollLock();
  }, 220);
  syncBodyScrollLock();
  if (lastWishlistTrigger && typeof lastWishlistTrigger.focus === 'function') {
    lastWishlistTrigger.focus({preventScroll: true});
  }
}

function addAllWishlistToCart() {
  let added = 0;
  wishlist.forEach(id => {
    const product = allProducts.find(item => String(item.id) === String(id));
    if (!product || Number(product.stock) <= 0) return;
    const existing = cart.find(item => String(item.id) === String(product.id));
    const stock = Number(product.stock);
    const maxQuantity = Number.isFinite(stock) && stock > 0 ? stock : 9999;
    if (existing) {
      existing.quantity = Math.min(maxQuantity, existing.quantity + 1);
    } else {
      cart.push({...product, quantity: 1});
    }
    added += 1;
  });
  if (!added) {
    showToast('No in-stock wishlist items to add.', 'warning');
    return;
  }
  updateCartUI();
  closeWishlist();
  openCart();
  showToast(`${added} wishlist item${added === 1 ? '' : 's'} added to cart`, 'success');
}

// ============ ACCOUNT DRAWER, ORDERS & CUSTOMER SYNC ============
const ACCOUNT_TABS = ['orders', 'profile', 'wishlist', 'deliveries', 'location'];

function lowerText(value) {
  return String(value || '').trim().toLowerCase();
}

function accountAsArray(value) {
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string') return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function accountAsObject(value) {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

function accountItemCount(order) {
  return accountAsArray(order && order.items).reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
}

function accountStatusTone(status) {
  const raw = lowerText(status);
  if (['delivered', 'completed', 'paid', 'approved', 'active', 'verified', 'settled'].includes(raw)) return 'success';
  if (['cancelled', 'canceled', 'rejected', 'failed', 'suspended'].includes(raw)) return 'danger';
  if (['processing', 'confirmed', 'shipped', 'in_progress', 'info', 'submitted'].includes(raw)) return 'info';
  if (['pending', 'draft', 'warning', 'unpaid'].includes(raw)) return 'warning';
  return 'neutral';
}

function accountStatusPill(status, label) {
  const raw = lowerText(status) || 'pending';
  const text = label || raw.replace(/_/g, ' ');
  return `<span class="status-pill is-${accountStatusTone(raw)}">${esc(text)}</span>`;
}

function accountPaymentStatusLabel(status) {
  const labels = {
    pending: 'Payment pending',
    submitted: 'Awaiting verification',
    paid: 'Paid',
    rejected: 'Payment rejected',
    refunded: 'Refunded'
  };
  const raw = lowerText(status) || 'pending';
  return labels[raw] || raw.replace(/_/g, ' ');
}

function accountPaymentStatusPill(status) {
  const raw = lowerText(status) || 'pending';
  return `<span class="status-pill is-${accountStatusTone(raw)}">${esc(accountPaymentStatusLabel(raw))}</span>`;
}

function accountPaymentLabel(method) {
  const labels = {
    cash_on_delivery: 'Cash on delivery',
    mpesa_on_delivery: 'M-Pesa on delivery',
    mpesa: 'M-Pesa',
    tigopesa: 'Mixx by Yas (Tigo Pesa)',
    airtel: 'Airtel Money',
    halopesa: 'HaloPesa',
    bank_transfer: 'Bank transfer'
  };
  const raw = lowerText(method);
  return labels[raw] || (raw ? raw.replace(/_/g, ' ') : 'Cash on delivery');
}

function accountPaymentCollects(order) {
  const payment = order && order.payment;
  if (!payment || typeof payment !== 'object') return false;
  return payment.collects_to_platform === true || payment.collects_to_platform === 'true';
}

function accountFormatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleDateString('en-GB', {day: '2-digit', month: 'short', year: 'numeric'});
}

function accountFormatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
}

function accountVendorLabel(email) {
  const key = lowerText(email);
  if (key && accountVendorNames[key]) return accountVendorNames[key];
  const raw = String(email || '').split('@')[0];
  if (!raw) return 'Verified vendor';
  return raw.replace(/[._-]+/g, ' ').replace(/\b\w/g, character => character.toUpperCase());
}

function groupAccountOrders(orders) {
  const groups = new Map();
  (Array.isArray(orders) ? orders : []).forEach(order => {
    const key = String(order.group_id || order.id || '');
    if (!key) return;
    if (!groups.has(key)) groups.set(key, {key, orders: []});
    groups.get(key).orders.push(order);
  });

  return Array.from(groups.values()).map(group => {
    const shipments = group.orders.slice().sort((a, b) => new Date(a.date || 0) - new Date(b.date || 0));
    const statuses = shipments.map(order => lowerText(order.status));
    const delivered = statuses.filter(status => status === 'delivered').length;
    const cancelled = statuses.filter(status => status === 'cancelled' || status === 'canceled').length;
    const open = statuses.some(status => !['delivered', 'cancelled', 'canceled'].includes(status));
    const itemCount = shipments.reduce((sum, order) => sum + accountItemCount(order), 0);
    const total = shipments.reduce((sum, order) => sum + (Number(order.total) || 0), 0);
    const latest = shipments.reduce((value, order) => {
      const time = new Date(order.date || 0).getTime();
      return Number.isFinite(time) && time > value ? time : value;
    }, 0);

    let status = 'pending';
    let label = 'Pending';
    if (cancelled === shipments.length) {
      status = 'cancelled';
      label = 'Cancelled';
    } else if (delivered === shipments.length) {
      status = 'delivered';
      label = 'Delivered';
    } else if (delivered > 0) {
      status = 'delivered';
      label = `${delivered} of ${shipments.length} delivered`;
    } else if (statuses.includes('processing')) {
      status = 'processing';
      label = 'Processing';
    } else if (statuses.includes('confirmed')) {
      status = 'confirmed';
      label = 'Confirmed';
    } else if (statuses.includes('shipped')) {
      status = 'shipped';
      label = 'Shipped';
    }

    const first = shipments[0] || {};
    const payment = accountAsObject(first.payment);
    const paymentStatus = lowerText(payment.status) || 'pending';
    const collects = accountPaymentCollects(first);

    return {
      key: group.key,
      orders: shipments,
      total,
      date: latest ? new Date(latest).toISOString() : null,
      itemCount,
      vendorCount: shipments.length,
      status,
      label,
      open,
      payment,
      paymentStatus,
      collects,
      paymentDue: collects && ['pending', 'rejected'].includes(paymentStatus)
    };
  }).sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
}

function accountEmptyHtml(icon, title, message, actionHtml = '') {
  return `<div class="account-empty">
    <span class="account-empty-icon" aria-hidden="true">${esc(icon)}</span>
    <h4>${esc(title)}</h4>
    <p>${esc(message)}</p>
    ${actionHtml}
  </div>`;
}

function accountPaymentHtml(group) {
  const payment = group.payment || {};
  const methodLabel = accountPaymentLabel(payment.method);
  const status = group.paymentStatus;
  const firstOrder = group.orders[0] || {};
  const delivery = accountAsObject(firstOrder.delivery);
  const statusPill = accountPaymentStatusPill(status);
  const suspended = Boolean(currentUser && currentUser.suspended);
  const canSubmitStatus = status === 'pending' || status === 'rejected';

  if (!group.collects) {
    return `<section class="order-payment">
      <div class="order-payment-head">
        <strong>Payment on delivery</strong>
        ${statusPill}
      </div>
      <p>Pay ${esc(methodLabel)} when your order arrives. The vendor collects the cash and settles the JengaNasi commission separately.</p>
    </section>`;
  }

  let statusCopy = '';
  if (status === 'submitted') {
    statusCopy = `<p>Reference <strong class="mono">${esc(payment.customer_reference || 'submitted')}</strong> was submitted ${esc(accountFormatDateTime(payment.submitted_at))}. JengaNasi is verifying it now.</p>`;
  } else if (status === 'rejected') {
    statusCopy = `<p>Your previous payment reference was not verified${payment.verification_note ? `: ${esc(payment.verification_note)}` : '.'} Please resubmit a valid transaction reference.</p>`;
  } else if (status === 'paid') {
    statusCopy = `<p>Payment verified${payment.verified_at ? ` on ${esc(accountFormatDateTime(payment.verified_at))}` : ''}. The vendor is paid after delivery.</p>`;
  } else {
    statusCopy = `<p>Send <strong>${formatPrice(group.total)}</strong> to the ${esc(methodLabel)} account below, then submit the transaction reference.</p>`;
  }

  const rows = [];
  if (payment.account_name) rows.push(`<div><span>Account name</span><strong>${esc(payment.account_name)}</strong></div>`);
  if (payment.account_number) rows.push(`<div><span>Account number</span><strong class="mono">${esc(payment.account_number)}</strong></div>`);
  const canSubmit = canSubmitStatus && !suspended;
  const accountHtml = rows.length
    ? `<div class="payment-account">${rows.join('')}</div>`
    : canSubmit
      ? '<p class="payment-warning">Account details are missing from this order. Please contact JengaNasi support before paying.</p>'
      : '';

  return `<section class="order-payment">
    <div class="order-payment-head">
      <strong>${esc(methodLabel)}</strong>
      ${statusPill}
    </div>
    ${statusCopy}
    ${accountHtml}
    ${payment.instructions ? `<p class="order-payment-hint">${esc(payment.instructions)}</p>` : ''}
    ${suspended && canSubmitStatus ? '<p class="payment-warning">Your account is suspended. Payment references cannot be submitted right now.</p>' : ''}
    ${canSubmit ? `<form class="payment-proof-form" data-group-id="${esc(group.key)}" novalidate>
      <div class="order-payment-fields">
        <label class="field">
          <span>Transaction reference</span>
          <input name="reference" type="text" required minlength="4" maxlength="80" autocomplete="off" placeholder="e.g. MPESA 8N7K2L4Q">
        </label>
        <label class="field">
          <span>Phone used to pay <span class="label-hint">(optional)</span></span>
          <input name="payerPhone" type="tel" maxlength="40" autocomplete="tel" value="${esc(delivery.phone || '')}">
        </label>
      </div>
      <label class="field">
        <span>Note <span class="label-hint">(optional)</span></span>
        <input name="note" type="text" maxlength="300" placeholder="Anything we should know">
      </label>
      <div class="form-actions">
        <button type="submit" class="btn btn-primary btn-sm">Submit payment reference</button>
      </div>
    </form>` : ''}
  </section>`;
}

function accountOrderCardHtml(group) {
  const first = group.orders[0] || {};
  const delivery = accountAsObject(first.delivery);
  const tone = accountStatusTone(group.status);
  const supportEmail = String(siteSettings.support_email || SITE_SETTINGS_DEFAULTS.support_email);

  return `<details class="order-card" data-group="${esc(group.key)}">
    <summary>
      <div class="order-summary-main">
        <span class="order-number">#${esc(group.key)}</span>
        <span class="order-date">${esc(accountFormatDate(group.date))}</span>
      </div>
      <div class="order-summary-mid">
        <strong>${group.vendorCount} ${group.vendorCount === 1 ? 'shipment' : 'shipments'} · ${group.itemCount} ${group.itemCount === 1 ? 'item' : 'items'}</strong>
        <span>${esc(group.orders.map(order => accountVendorLabel(order.vendor_email)).join(' · '))}</span>
      </div>
      <div class="order-summary-side">
        <span class="status-pill is-${tone}">${esc(group.label)}</span>
        <span class="order-total">${formatPrice(group.total)}</span>
        <span class="order-chevron" aria-hidden="true">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>
        </span>
      </div>
    </summary>
    <div class="order-card-body">
      ${group.orders.map(order => {
        const items = accountAsArray(order.items);
        return `<section class="shipment">
          <div class="shipment-head">
            <strong>${esc(accountVendorLabel(order.vendor_email))}</strong>
            ${accountStatusPill(order.status)}
          </div>
          <div class="shipment-items">
            ${items.length ? items.map(item => {
              const quantity = Number(item.quantity) || 0;
              const lineTotal = Number(item.line_total) || (Number(item.price) || 0) * quantity;
              return `<div class="shipment-item">
                <span>${esc(item.name || 'Product')} · ${quantity} × ${formatPrice(Number(item.price) || 0)} / ${esc(item.unit || 'unit')}</span>
                <span>${formatPrice(lineTotal)}</span>
              </div>`;
            }).join('') : '<div class="shipment-item"><span>No line items recorded.</span></div>'}
          </div>
          <div class="shipment-total"><span>Shipment total</span><strong>${formatPrice(order.total)}</strong></div>
        </section>`;
      }).join('')}

      <div class="order-delivery">
        <h4>Delivery</h4>
        <p>${esc(delivery.address || 'Delivery address not recorded')}${delivery.region ? `, ${esc(delivery.region)}` : ''}</p>
        <p>${esc(delivery.phone || 'Phone not recorded')}</p>
      </div>

      ${accountPaymentHtml(group)}

      <div class="order-actions">
        <a class="btn btn-outline btn-sm" href="mailto:${esc(supportEmail)}?subject=${encodeURIComponent('Order ' + group.key)}">Ask about this order</a>
      </div>
    </div>
  </details>`;
}

function renderAccountStatus() {
  const titleEl = document.getElementById('accountDrawerTitle');
  const summaryEl = document.getElementById('accountDrawerSummary');
  const notice = document.getElementById('accountSuspendedNotice');
  const suspendedEmail = document.getElementById('accountSuspendedEmail');
  const supportEmail = String(siteSettings.support_email || SITE_SETTINGS_DEFAULTS.support_email);
  const name = currentUser?.name || 'Account';
  const email = currentUser?.email || '';
  const suspended = Boolean(currentUser?.suspended);
  if (titleEl) titleEl.textContent = name;
  if (summaryEl) summaryEl.textContent = email ? `${email}${suspended ? ' · Suspended' : ''}` : (suspended ? 'Account suspended' : '');
  if (notice) notice.hidden = !suspended;
  if (suspendedEmail) {
    suspendedEmail.href = `mailto:${supportEmail}?subject=${encodeURIComponent('Account access')}`;
    suspendedEmail.textContent = 'Contact support';
  }
  const profileBtn = document.getElementById('accountProfileSaveBtn');
  if (profileBtn) profileBtn.disabled = suspended || accountProfileSaveBusy;
  ['accountProfileName', 'accountProfilePhone'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.disabled = suspended;
  });
  const locationBtn = document.getElementById('accountLocationSaveBtn');
  if (locationBtn) locationBtn.disabled = suspended;
  const locationSelect = document.getElementById('accountLocationSelect');
  if (locationSelect) locationSelect.disabled = suspended;
}

function setAccountProfileDirty(dirty) {
  accountProfileDirty = Boolean(dirty);
  const hint = document.getElementById('accountProfileDirtyHint');
  if (hint) hint.hidden = !accountProfileDirty;
}

function populateAccountProfile({force = false} = {}) {
  const nameInput = document.getElementById('accountProfileName');
  const phoneInput = document.getElementById('accountProfilePhone');
  const emailInput = document.getElementById('accountProfileEmail');
  const user = currentUser || {};
  if (emailInput) emailInput.value = user.email || '';
  if (force || !accountProfileDirty) {
    if (nameInput) nameInput.value = user.name || '';
    if (phoneInput) phoneInput.value = user.phone || '';
    setAccountProfileDirty(false);
  }
}

function handleAccountProfileInput() {
  const nameInput = document.getElementById('accountProfileName');
  const phoneInput = document.getElementById('accountProfilePhone');
  const user = currentUser || {};
  const changed = Boolean(
    (nameInput && nameInput.value.trim() !== String(user.name || '').trim()) ||
    (phoneInput && phoneInput.value.trim() !== String(user.phone || '').trim())
  );
  setAccountProfileDirty(changed);
}

async function saveAccountProfile(event) {
  if (event) event.preventDefault();
  if (!isSignedInCustomer()) {
    showToast('Please sign in to update your contact details.', 'warning');
    return;
  }
  if (currentUser.suspended) {
    showToast('Your account is suspended. Contact support to restore your account.', 'danger', 6000);
    return;
  }
  if (accountProfileSaveBusy) return;
  const nameInput = document.getElementById('accountProfileName');
  const phoneInput = document.getElementById('accountProfilePhone');
  const name = String(nameInput?.value || '').trim();
  const phone = String(phoneInput?.value || '').trim();
  if (!name) {
    showToast('Enter your full name.', 'warning');
    nameInput?.focus();
    return;
  }
  if (name.length > 120) {
    showToast('Full name must be 120 characters or fewer.', 'warning');
    nameInput?.focus();
    return;
  }
  if (phone && !/^(?:\+?255|0)\d{9}$/.test(phone.replace(/[^\d+]/g, ''))) {
    showToast('Enter a valid Tanzanian phone number, for example +255 754 123 456.', 'warning');
    phoneInput?.focus();
    return;
  }
  const customerId = currentUser.id;
  accountProfileSaveBusy = true;
  const button = document.getElementById('accountProfileSaveBtn');
  if (button) button.disabled = true;
  showLoading('Saving your details...');
  try {
    const {data, error} = await _supabase
      .from('customers')
      .update({name, phone})
      .eq('id', customerId)
      .select('id,name,phone')
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new Error('Your customer profile could not be updated.');
    if (!currentUser || currentUser.id !== customerId) return;
    currentUser = {...currentUser, name: data.name || name, phone: data.phone || ''};
    saveSession(currentUser);
    updateAuthUI();
    populateAccountProfile({force: true});
    renderAccountStatus();
    showToast('Contact details saved.', 'success');
  } catch (error) {
    console.warn('Customer profile update failed:', error?.message || error);
    showToast('Could not save your details: ' + (error?.message || 'Unknown error'), 'danger');
  } finally {
    accountProfileSaveBusy = false;
    hideLoading();
    if (button) button.disabled = Boolean(currentUser?.suspended);
  }
}

async function submitAccountPaymentReference(event, form) {
  if (event) event.preventDefault();
  if (!form) return;
  if (!isSignedInCustomer()) {
    showToast('Please sign in to submit a payment reference.', 'warning');
    return;
  }
  if (currentUser.suspended) {
    showToast('Your account is suspended. Payment references cannot be submitted right now.', 'danger', 6000);
    return;
  }
  const groupId = String(form.dataset.groupId || '').trim();
  const referenceField = form.elements.namedItem('reference');
  const reference = String(referenceField?.value || '').trim();
  const payerPhone = String(form.elements.namedItem('payerPhone')?.value || '').trim();
  const note = String(form.elements.namedItem('note')?.value || '').trim();
  if (!groupId) {
    showToast('This order reference is missing. Please refresh My orders.', 'danger');
    return;
  }
  if (reference.length < 4) {
    showToast('Enter the transaction reference from your payment.', 'warning');
    referenceField?.focus();
    return;
  }
  const button = form.querySelector('button[type="submit"]');
  if (button) button.disabled = true;
  showLoading('Submitting your payment reference...');
  try {
    const {error} = await _supabase.rpc('submit_order_payment', {
      p_group_id: groupId,
      p_reference: reference,
      p_payer_phone: payerPhone,
      p_note: note
    });
    if (error) throw error;
    showToast('Payment reference submitted. We will verify it shortly.', 'success');
    await loadAccountOrders({force: true, silent: true});
  } catch (error) {
    console.warn('Payment reference submission failed:', error?.message || error);
    showToast('Could not submit the reference: ' + (error?.message || 'Unknown error'), 'danger');
  } finally {
    hideLoading();
    if (button && button.isConnected) button.disabled = false;
  }
}

function renderAccountOrders() {
  const container = document.getElementById('accountOrders');
  const summary = document.getElementById('accountOrderSummary');
  if (!container) return;
  if (!isSignedInCustomer()) {
    if (summary) summary.textContent = 'Sign in to see your orders.';
    container.innerHTML = accountEmptyHtml('🔐', 'Sign in required', 'Your orders appear here once you are signed in.');
    return;
  }
  if (!accountOrdersLoaded) {
    if (accountOrdersError) {
      if (summary) summary.textContent = 'Orders unavailable';
      container.innerHTML = accountEmptyHtml('⚠️', 'Could not load your orders', accountOrdersError, '<button type="button" class="btn btn-primary btn-sm" data-account-action="refresh-orders">Try again</button>');
    } else {
      if (summary) summary.textContent = 'Loading your orders…';
      container.innerHTML = '<div class="account-loading" role="status"><span class="checkout-spinner" aria-hidden="true"></span><p>Loading your orders…</p></div>';
    }
    return;
  }
  const groups = groupAccountOrders(accountOrders);
  if (summary) {
    summary.textContent = groups.length
      ? `${groups.length} order${groups.length === 1 ? '' : 's'} · ${accountOrders.length} shipment${accountOrders.length === 1 ? '' : 's'}`
      : 'You have not placed an order yet.';
  }
  if (!groups.length) {
    container.innerHTML = accountEmptyHtml('📦', 'No orders yet', 'When you check out, every vendor shipment shows up here with its delivery details.', '<button type="button" class="btn btn-primary btn-sm" onclick="closeAccountDrawer();scrollToProducts()">Browse materials</button>');
    return;
  }

  const openGroups = new Set();
  const drafts = new Map();
  container.querySelectorAll('.order-card[open]').forEach(card => {
    if (card.dataset.group) openGroups.add(card.dataset.group);
  });
  container.querySelectorAll('.payment-proof-form').forEach(form => {
    const groupId = form.dataset.groupId;
    if (!groupId) return;
    const draft = {};
    ['reference', 'payerPhone', 'note'].forEach(name => {
      const field = form.elements.namedItem(name);
      if (field) draft[name] = field.value;
    });
    drafts.set(groupId, draft);
  });

  container.innerHTML = `<div class="order-list">${groups.map(accountOrderCardHtml).join('')}</div>`;

  container.querySelectorAll('.order-card').forEach(card => {
    if (card.dataset.group && openGroups.has(card.dataset.group)) card.open = true;
  });
  container.querySelectorAll('.payment-proof-form').forEach(form => {
    const draft = drafts.get(form.dataset.groupId);
    if (!draft) return;
    ['reference', 'payerPhone', 'note'].forEach(name => {
      const field = form.elements.namedItem(name);
      if (field && draft[name] != null) field.value = draft[name];
    });
  });
}

function renderAccountDeliveries() {
  const container = document.getElementById('accountDeliveries');
  if (!container) return;
  if (!isSignedInCustomer()) {
    container.innerHTML = accountEmptyHtml('🔐', 'Sign in required', 'Your delivery details appear here once you are signed in.');
    return;
  }
  if (!accountOrdersLoaded) {
    container.innerHTML = accountOrdersError
      ? accountEmptyHtml('⚠️', 'Deliveries unavailable', accountOrdersError)
      : '<div class="account-loading" role="status"><span class="checkout-spinner" aria-hidden="true"></span><p>Loading your deliveries…</p></div>';
    return;
  }
  const groups = groupAccountOrders(accountOrders);
  if (!groups.length) {
    container.innerHTML = accountEmptyHtml('🚚', 'No deliveries yet', 'Delivery addresses from your orders will be shown here.');
    return;
  }
  container.innerHTML = groups.map(group => {
    const first = group.orders[0] || {};
    const delivery = accountAsObject(first.delivery);
    const recipient = typeof first.customer === 'string'
      ? first.customer
      : (first.customer && first.customer.name) || currentUser?.name || '';
    return `<article class="delivery-card">
      <div class="delivery-card-head">
        <div class="delivery-card-title">
          <strong>Order #${esc(group.key)}</strong>
          <span>${esc(accountFormatDate(group.date))}</span>
        </div>
        <span class="status-pill is-${accountStatusTone(group.status)}">${esc(group.label)}</span>
      </div>
      <dl class="delivery-details">
        ${recipient ? `<div><dt>Recipient</dt><dd>${esc(recipient)}</dd></div>` : ''}
        <div><dt>Address</dt><dd>${esc(delivery.address || 'Delivery address not recorded')}${delivery.region ? `, ${esc(delivery.region)}` : ''}</dd></div>
        <div><dt>Phone</dt><dd>${esc(delivery.phone || 'Phone not recorded')}</dd></div>
      </dl>
      <ul class="delivery-shipments">
        ${group.orders.map(order => `<li><span>${esc(accountVendorLabel(order.vendor_email))}</span>${accountStatusPill(order.status)}</li>`).join('')}
      </ul>
    </article>`;
  }).join('');
}

async function loadAccountOrders({force = false, silent = false} = {}) {
  if (!isSignedInCustomer()) return;
  if (accountOrdersPromise) {
    if (!force) return accountOrdersPromise;
    try { await accountOrdersPromise; } catch { }
  }
  if (accountOrdersLoaded && !force) {
    renderAccountOrders();
    renderAccountDeliveries();
    return;
  }
  if (!isSignedInCustomer()) return;
  const customerId = currentUser.id;
  const email = currentUser.email || '';
  accountOrdersLoading = true;
  accountOrdersError = '';
  if (!accountOrdersLoaded) {
    renderAccountOrders();
    renderAccountDeliveries();
  }

  const run = (async () => {
    try {
      const orderSelect = 'id,group_id,vendor_count,customer,items,total,status,delivery,payment,date,vendor_email,customer_email';
      const requests = [
        _supabase.from('orders').select(orderSelect)
          .eq('customer_id', customerId)
          .order('date', {ascending: false})
          .limit(200)
      ];
      if (email) {
        requests.push(_supabase.from('orders').select(orderSelect)
          .eq('customer_email', email)
          .order('date', {ascending: false})
          .limit(200));
      }
      requests.push(_supabase.from('products')
        .select('vendor_email,vendor')
        .eq('status', 'active')
        .eq('deleted', false)
        .limit(1000));

      const results = await Promise.all(requests);
      if (!isSignedInCustomer() || currentUser.id !== customerId) return;

      const orderResults = email ? results.slice(0, 2) : results.slice(0, 1);
      const productsResult = results[results.length - 1];
      if (orderResults.every(result => result.error)) {
        throw new Error(orderResults[0].error.message || 'Your orders could not be loaded.');
      }
      if (orderResults.some(result => result.error)) {
        showToast('Some order history could not be loaded. Showing what is available.', 'warning');
      }

      const merged = new Map();
      orderResults.forEach(result => {
        (result.data || []).forEach(order => merged.set(String(order.id), order));
      });
      accountOrders = Array.from(merged.values())
        .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));

      accountVendorNames = {};
      if (!productsResult.error) {
        (productsResult.data || []).forEach(product => {
          const key = lowerText(product.vendor_email);
          if (key && product.vendor) accountVendorNames[key] = product.vendor;
        });
      }

      accountOrdersLoaded = true;
      accountOrdersError = '';
      renderAccountOrders();
      renderAccountDeliveries();
    } catch (error) {
      if (!isSignedInCustomer() || currentUser.id !== customerId) return;
      accountOrdersError = error?.message || 'Your orders could not be loaded.';
      console.warn('Account orders load failed:', accountOrdersError);
      if (!accountOrdersLoaded) {
        renderAccountOrders();
        const deliveries = document.getElementById('accountDeliveries');
        if (deliveries) deliveries.innerHTML = accountEmptyHtml('⚠️', 'Orders unavailable', 'We could not load your deliveries right now.');
      }
      if (!silent) showToast('Could not load your orders. Please try again.', 'danger');
    } finally {
      accountOrdersLoading = false;
      accountOrdersPromise = null;
    }
  })();
  accountOrdersPromise = run;
  return run;
}

function isAccountDrawerOpen() {
  const overlay = document.getElementById('accountOverlay');
  return Boolean(accountDrawerOpen && overlay && !overlay.hidden);
}

function switchAccountTab(tab, {focusTab = false} = {}) {
  const nextTab = ACCOUNT_TABS.includes(tab) ? tab : 'orders';
  accountActiveTab = nextTab;
  const overlay = document.getElementById('accountOverlay');
  if (!overlay) return;
  overlay.querySelectorAll('[data-account-tab-button]').forEach(button => {
    const active = button.dataset.accountTabButton === nextTab;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-selected', String(active));
    button.tabIndex = active ? 0 : -1;
    if (active && focusTab) button.focus({preventScroll: true});
  });
  overlay.querySelectorAll('[data-account-panel]').forEach(panel => {
    panel.hidden = panel.dataset.accountPanel !== nextTab;
  });
  if (nextTab === 'orders') renderAccountOrders();
  else if (nextTab === 'deliveries') renderAccountDeliveries();
  else if (nextTab === 'wishlist') renderAccountWishlist();
  else if (nextTab === 'profile') {
    if (!accountProfileDirty) populateAccountProfile();
    renderAccountStatus();
  } else if (nextTab === 'location') {
    syncAccountLocationPanel();
  }
}

function openAccountDrawer(tab = 'orders') {
  if (!currentUser) { openAuthModal('signin'); return; }
  if (currentUser.role === 'admin') { window.location.href = '/admin'; return; }
  if (currentUser.role === 'vendor') { window.location.href = '/vendor'; return; }
  const overlay = document.getElementById('accountOverlay');
  if (!overlay) return;
  const nextTab = ACCOUNT_TABS.includes(tab) ? tab : 'orders';
  if (!accountDrawerOpen || overlay.hidden) {
    const active = document.activeElement;
    lastAccountTrigger = active && active !== document.body && !overlay.contains(active) ? active : null;
  }
  closeMobileMenu();
  closeUserMenu();
  closeCart();
  accountDrawerOpen = true;
  overlay.hidden = false;
  overlay.classList.add('is-open');
  syncBodyScrollLock();
  renderAccountStatus();
  populateAccountProfile({force: !accountProfileDirty});
  syncAccountLocationPanel();
  switchAccountTab(nextTab);
  const activeTab = overlay.querySelector(`[data-account-tab-button="${nextTab}"]`);
  const focusTarget = activeTab || overlay.querySelector('.modal-close');
  if (focusTarget) focusTarget.focus({preventScroll: true});

  if (!isSignedInCustomer()) {
    renderAccountOrders();
    renderAccountDeliveries();
  } else if (!accountOrdersLoaded) {
    loadAccountOrders({silent: false});
  } else if (!accountOrdersLoading) {
    loadAccountOrders({force: true, silent: true});
  }
}

function closeAccountDrawer({silent = false} = {}) {
  const overlay = document.getElementById('accountOverlay');
  const wasOpen = accountDrawerOpen || Boolean(overlay && !overlay.hidden);
  if (overlay) {
    overlay.classList.remove('is-open');
    overlay.hidden = true;
  }
  accountDrawerOpen = false;
  syncBodyScrollLock();
  if (wasOpen && /^#account/.test(location.hash || '')) {
    try { history.replaceState(null, '', location.pathname + location.search); } catch { }
  }
  if (wasOpen && !silent && lastAccountTrigger && lastAccountTrigger.isConnected && typeof lastAccountTrigger.focus === 'function') {
    lastAccountTrigger.focus({preventScroll: true});
  }
  lastAccountTrigger = null;
}

function resetAccountState() {
  if (accountRecheckTimer) {
    clearTimeout(accountRecheckTimer);
    accountRecheckTimer = null;
  }
  accountRecheckQueued = false;
  accountOrders = [];
  accountVendorNames = {};
  accountOrdersLoaded = false;
  accountOrdersLoading = false;
  accountOrdersPromise = null;
  accountOrdersError = '';
  accountActiveTab = 'orders';
  accountProfileDirty = false;
  accountProfileSaveBusy = false;
  closeAccountDrawer({silent: true});
  unsubscribeWishlistRealtime();
  ['accountProfileName', 'accountProfilePhone', 'accountProfileEmail'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  const hint = document.getElementById('accountProfileDirtyHint');
  if (hint) hint.hidden = true;
  const notice = document.getElementById('accountSuspendedNotice');
  if (notice) notice.hidden = true;
  wishlist = readStoredList(WISHLIST_KEY).map(String);
  updateWishlistUI();
  renderWishlistDrawer();
  renderAccountWishlist();
}

async function syncCustomerAccountState() {
  if (!isSignedInCustomer()) return;
  const customerId = currentUser.id;
  accountOrders = [];
  accountOrdersLoaded = false;
  accountOrdersError = '';
  accountOrdersLoading = false;
  accountOrdersPromise = null;
  renderAccountStatus();
  populateAccountProfile({force: true});
  syncLocationWithAccount();
  if (accountDrawerOpen) {
    renderAccountOrders();
    renderAccountDeliveries();
  }
  await syncWishlistWithAccount();
  if (!isSignedInCustomer() || currentUser.id !== customerId) return;
  if (accountDrawerOpen) renderAccountWishlist();
}

function bindAccountEvents() {
  const overlay = document.getElementById('accountOverlay');
  if (overlay) {
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) {
        closeAccountDrawer();
        return;
      }
      const tabButton = event.target.closest('[data-account-tab-button]');
      if (tabButton && overlay.contains(tabButton)) {
        switchAccountTab(tabButton.dataset.accountTabButton);
        return;
      }
      const action = event.target.closest('[data-account-action]');
      if (action && overlay.contains(action)) {
        if (action.dataset.accountAction === 'refresh-orders') {
          loadAccountOrders({force: true, silent: false});
        }
      }
    });
    overlay.addEventListener('keydown', (event) => {
      if (!event.target.closest || !event.target.closest('#accountTabs')) return;
      if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const index = ACCOUNT_TABS.indexOf(accountActiveTab);
      let nextIndex = index;
      if (event.key === 'ArrowRight') nextIndex = (index + 1) % ACCOUNT_TABS.length;
      else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + ACCOUNT_TABS.length) % ACCOUNT_TABS.length;
      else if (event.key === 'Home') nextIndex = 0;
      else if (event.key === 'End') nextIndex = ACCOUNT_TABS.length - 1;
      switchAccountTab(ACCOUNT_TABS[nextIndex], {focusTab: true});
    });
  }
  const profileForm = document.getElementById('accountProfileForm');
  if (profileForm) {
    profileForm.addEventListener('submit', saveAccountProfile);
    profileForm.addEventListener('input', handleAccountProfileInput);
  }
  const locationForm = document.getElementById('accountLocationForm');
  if (locationForm) locationForm.addEventListener('submit', saveAccountLocation);

  document.addEventListener('submit', (event) => {
    const form = event.target;
    if (form && form.classList && form.classList.contains('payment-proof-form')) {
      submitAccountPaymentReference(event, form);
    }
  });

  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a[href="/#account"], a[href="#account"], a[href="/customer"]');
    if (!link) return;
    if (isSignedInCustomer()) {
      event.preventDefault();
      openAccountDashboard('orders');
    }
  });
}

function handleAccountDeepLink() {
  const hash = location.hash || '';
  if (!/^#account(?=$|\/|\?)/.test(hash)) return;
  const match = hash.match(/^#account\/(orders|profile|wishlist|deliveries|location)/);
  const tab = match ? match[1] : 'orders';
  if (isSignedInCustomer()) {
    openAccountDrawer(tab);
  } else if (!currentUser) {
    openAuthModal('signin');
  }
}

// ============ REALTIME SITE SYNC ============
function scheduleSettingsRefresh(delay = 180) {
  if (settingsRefreshTimer) clearTimeout(settingsRefreshTimer);
  settingsRefreshTimer = setTimeout(() => {
    settingsRefreshTimer = null;
    refreshSiteSettings({silent: true}).catch(error => console.warn('Site settings refresh failed:', error?.message || error));
  }, delay);
}

function scheduleStorefrontRefresh(delay = 300) {
  if (storefrontRefreshTimer) clearTimeout(storefrontRefreshTimer);
  storefrontRefreshTimer = setTimeout(() => {
    storefrontRefreshTimer = null;
    refreshStorefrontFromSync().catch(error => console.warn('Storefront refresh failed:', error?.message || error));
  }, delay);
}

async function refreshStorefrontFromSync() {
  if (storefrontRefreshPromise) {
    storefrontRefreshQueued = true;
    return storefrontRefreshPromise;
  }
  storefrontRefreshPromise = (async () => {
    try {
      await loadProducts();
      loadPaymentMethods(true).catch(() => {});
      if (accountDrawerOpen && isSignedInCustomer()) {
        await loadAccountOrders({force: true, silent: true});
      }
    } finally {
      storefrontRefreshPromise = null;
      if (storefrontRefreshQueued) {
        storefrontRefreshQueued = false;
        scheduleStorefrontRefresh(150);
      }
    }
  })();
  return storefrontRefreshPromise;
}

function initStorefrontRealtime() {
  if (storefrontRealtimeChannel) return;
  if (typeof _supabase?.channel !== 'function') return;
  try {
    const unique = Math.random().toString(36).slice(2, 8);
    const channel = _supabase.channel(`storefront-sync-${unique}`);
    channel
      .on('postgres_changes', {event: '*', schema: 'public', table: 'site_sync', filter: 'id=eq.1'}, () => {
        scheduleSettingsRefresh();
        scheduleStorefrontRefresh();
        scheduleAccountRecheck();
      })
      .on('postgres_changes', {event: '*', schema: 'public', table: 'site_settings', filter: 'id=eq.1'}, () => {
        scheduleSettingsRefresh();
      })
      .subscribe(status => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.warn('Storefront realtime channel status:', status);
        }
      });
    storefrontRealtimeChannel = channel;
  } catch (error) {
    console.warn('Storefront realtime subscription failed:', error?.message || error);
  }
}

function scheduleAccountRecheck(delay = 250) {
  if (accountRecheckTimer) clearTimeout(accountRecheckTimer);
  accountRecheckTimer = setTimeout(() => {
    accountRecheckTimer = null;
    checkAccountStatus().catch(error => console.warn('Account re-check failed:', error?.message || error));
  }, delay);
}

async function checkAccountStatus() {
  if (!currentUser || demoMode) return;
  if (accountRecheckInFlight) {
    accountRecheckQueued = true;
    return;
  }
  accountRecheckInFlight = true;
  const activeId = currentUser.id;
  const previous = currentUser;
  try {
    const {data: sessionData, error: sessionError} = await _supabase.auth.getSession();
    if (sessionError) throw sessionError;
    const authUser = sessionData?.session?.user;
    if (!currentUser || currentUser.id !== activeId) return;
    if (!authUser || authUser.id !== activeId) {
      await handleAccountUnavailable('expired');
      return;
    }
    const profile = await resolveUserProfile(authUser, {createIfMissing: false});
    if (!currentUser || currentUser.id !== activeId) return;
    if (!profile) {
      await handleAccountUnavailable('deleted');
      return;
    }
    if (profile.role !== previous.role) {
      currentUser = profile;
      saveSession(currentUser);
      updateAuthUI();
      unsubscribeWishlistRealtime();
      accountOrders = [];
      accountOrdersLoaded = false;
      closeAccountDrawer({silent: true});
      showToast('Your account access has changed. Please sign in again if needed.', 'info', 6000);
      if (profile.role === 'admin') window.location.href = '/admin';
      else if (profile.role === 'vendor') window.location.href = '/vendor';
      return;
    }
    if (profile.suspended) {
      const wasSuspended = Boolean(previous.suspended);
      currentUser = {...previous, ...profile, suspended: true};
      saveSession(currentUser);
      if (accountDrawerOpen) {
        renderAccountStatus();
        if (accountOrdersLoaded) {
          renderAccountOrders();
          renderAccountDeliveries();
        }
      }
      if (!wasSuspended) {
        closeModal('checkoutModal');
        showToast('Your account has been suspended. Please contact support.', 'danger', 7000);
      }
      return;
    }
    if (previous.suspended) {
      currentUser = {...previous, ...profile, suspended: false};
      saveSession(currentUser);
      updateAuthUI();
      if (accountDrawerOpen) {
        renderAccountStatus();
        populateAccountProfile({force: !accountProfileDirty});
        if (accountOrdersLoaded) renderAccountOrders();
      }
      showToast('Your account has been restored. Welcome back!', 'success');
      return;
    }
    if (profile.name !== previous.name || profile.phone !== previous.phone || profile.deliveryRegion !== previous.deliveryRegion) {
      currentUser = {...previous, ...profile};
      saveSession(currentUser);
      updateAuthUI();
      if (accountDrawerOpen) {
        renderAccountStatus();
        populateAccountProfile({force: !accountProfileDirty});
      }
      syncLocationWithAccount();
    }
  } catch (error) {
    console.warn('Account re-check failed:', error?.message || error);
  } finally {
    accountRecheckInFlight = false;
    if (accountRecheckQueued) {
      accountRecheckQueued = false;
      scheduleAccountRecheck(120);
    }
  }
}

async function handleAccountUnavailable(reason = 'deleted') {
  closeModal('checkoutModal');
  closeAccountDrawer({silent: true});
  unsubscribeWishlistRealtime();
  discardLocalSession();
  resetAccountState();
  if (reason === 'deleted') {
    showToast('This account is no longer available. Please contact support if you need help.', 'danger', 7000);
  } else if (reason === 'expired') {
    showToast('Your session has ended. Please sign in again.', 'info', 6000);
  }
}

function productBrand(product) {
  return String(product?.brand || product?.brand_name || product?.vendor || 'JengaNasi').trim();
}

function vendorForProduct(product) {
  const vendorName = String(product?.vendor || '').trim().toLowerCase();
  const vendorEmail = String(product?.vendorEmail || '').trim().toLowerCase();
  return allVendors.find(vendor =>
    (vendorEmail && String(vendor.email || '').toLowerCase() === vendorEmail) ||
    String(vendor.store_name || '').trim().toLowerCase() === vendorName
  );
}

function isProductVerified(product) {
  if (typeof product?.verified === 'boolean') return product.verified;
  const vendor = vendorForProduct(product);
  if (vendor) return vendor.verified !== false;
  return false;
}

function productFamilyKey(product) {
  return String(product?.name || '')
    .toLowerCase()
    .replace(/\b\d+([.,]\d+)?\s*(kg|g|mm|cm|m|m2|m²|m3|m³|inch|in|ft|litre|liter|l|bag|bags|piece|pieces|sheet|sheets|bucket|buckets|meter|metre|roll|rolls|pack|packs)\b/g, ' ')
    .replace(/\b\d+([.,]\d+)?\b/g, ' ')
    .replace(/\b(portland|opc|ppc|grade|size|type|new|premium|heavy|duty)\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function renderCompare(productId) {
  const content = document.getElementById('compareContent');
  if (!content) return;
  const product = allProducts.find(item => String(item.id) === String(productId));
  if (!product) {
    showToast('This product is no longer available.', 'warning');
    return;
  }

  const family = productFamilyKey(product);
  const price = Number(product.price || 0);

  const candidates = allProducts
    .filter(item => String(item.id) !== String(product.id))
    .filter(item => String(item.vendor || '').toLowerCase() !== String(product.vendor || '').toLowerCase())
    .map(item => ({
      product: item,
      exact: family && productFamilyKey(item) === family,
      sameCategory: String(item.category || '') === String(product.category || '')
    }))
    .filter(item => item.exact || item.sameCategory)
    .sort((a, b) =>
      Number(b.exact) - Number(a.exact) ||
      Math.abs(Number(a.product.price || 0) - price) - Math.abs(Number(b.product.price || 0) - price)
    );

  const byVendor = new Map();
  candidates.forEach(candidate => {
    const key = String(candidate.product.vendor || '').toLowerCase();
    const existing = byVendor.get(key);
    if (!existing || (candidate.exact && !existing.exact)) byVendor.set(key, candidate);
  });

  const offers = [
    {product, exact: true, sameCategory: true, isCurrent: true},
    ...Array.from(byVendor.values()).slice(0, 5)
  ].sort((a, b) => Number(a.product.price || 0) - Number(b.product.price || 0));

  const bestPrice = Math.min(...offers.map(offer => Number(offer.product.price || 0)));
  const title = document.getElementById('compareTitle');
  if (title) title.textContent = `Compare ${categoryLabel(product.category)} prices`;

  content.innerHTML = `
    <div class="compare-summary">
      <div class="compare-summary-media">
        <img src="${productImage(product)}" alt="${esc(product.name)}" width="132" height="132"
          onerror="this.onerror=null;this.src='assets/product-placeholder.svg'">
      </div>
      <div>
        <span class="modal-kicker">${esc(categoryLabel(product.category))}</span>
        <h3>${esc(product.name)}</h3>
        <p>${offers.length} supplier${offers.length === 1 ? '' : 's'} compared · prices in TZS per ${esc(product.unit || 'unit')}</p>
      </div>
    </div>

    <div class="compare-offers" role="list" aria-label="Supplier price comparison">
      ${offers.map(offer => {
        const item = offer.product;
        const verified = isProductVerified(item);
        const stock = Number(item.stock || 0);
        const rating = Number(item.rating || 0);
        const isBest = Number(item.price || 0) === bestPrice;
        return `
          <div class="compare-offer${isBest ? ' is-best' : ''}" role="listitem">
            <div class="compare-offer-main">
              <div class="compare-offer-vendor">
                <strong>${esc(item.vendor || 'Verified supplier')}</strong>
                <span class="verified-pill ${verified ? 'is-verified' : ''}">${verified ? '✓ Verified' : 'Supplier'}</span>
                <span class="compare-offer-location">📍 ${esc(item.vendorRegion || 'Tanzania')}</span>
              </div>
              <div class="compare-offer-price">
                <strong>${formatPrice(item.price)}</strong>
                <span>/${esc(item.unit || 'unit')}</span>
                ${isBest ? '<span class="best-price-badge">Best price</span>' : ''}
              </div>
            </div>
            <div class="compare-offer-meta">
              <span>${rating > 0 ? `★ ${rating.toFixed(1)}` : 'New supplier'}</span>
              <span>${stock > 0 ? `${stock} in stock` : 'Out of stock'}</span>
              <span>${offer.exact ? 'Same material' : 'Similar material'}</span>
              ${offer.isCurrent ? '<span class="compare-current">Viewing now</span>' : ''}
            </div>
            <div class="compare-offer-actions">
              <button type="button" class="btn btn-primary btn-sm" data-add-to-cart="${esc(item.id)}" ${stock <= 0 ? 'disabled' : ''}>
                ${stock <= 0 ? 'Out of stock' : 'Add to cart'}
              </button>
              <button type="button" class="btn btn-ghost btn-sm" onclick="viewProduct('${esc(item.id)}')">View details</button>
            </div>
          </div>`;
      }).join('')}
    </div>

    <p class="compare-note">
      Prices and stock are supplied by each vendor and confirmed at checkout. Delivery is arranged directly with your chosen supplier.
    </p>`;
}

function openCompareFor(productId) {
  closeModal('productModal');
  renderCompare(productId);
  openModal('compareModal');
}

function trackRecentlyViewed(productId) {
  const id = String(productId);
  recentlyViewed = [id, ...recentlyViewed.filter(item => item !== id)].slice(0, 8);
  saveStoredList(RECENT_KEY, recentlyViewed);
  renderRecentlyViewed();
}

function loadRecentlyViewed() {
  recentlyViewed = readStoredList(RECENT_KEY).map(String).slice(0, 8);
  renderRecentlyViewed();
}

function renderRecentlyViewed() {
  const section = document.getElementById('recently-viewed');
  const rail = document.getElementById('recentRail');
  if (!section || !rail) return;

  const items = recentlyViewed
    .map(id => allProducts.find(product => String(product.id) === String(id)))
    .filter(Boolean);

  section.hidden = items.length === 0;
  if (items.length === 0) {
    rail.innerHTML = '';
    return;
  }

  rail.innerHTML = items.map(product => {
    const rating = Number(product.rating || 0);
    return `
      <article class="recent-card" data-product-id="${esc(product.id)}" onclick="viewProduct(this.dataset.productId)">
        <div class="recent-card-media">
          <img src="${productImage(product)}" alt="${esc(product.name)}" loading="lazy" width="180" height="140"
            onerror="this.onerror=null;this.src='assets/product-placeholder.svg'">
        </div>
        <div class="recent-card-body">
          <span class="product-brand">${esc(productBrand(product))}</span>
          <h3>${esc(product.name)}</h3>
          <p class="recent-card-price">${formatPrice(product.price)} <span>/${esc(product.unit || 'unit')}</span></p>
          <p class="recent-card-meta">${esc(product.vendor || 'Verified supplier')} · ${rating > 0 ? `★ ${rating.toFixed(1)}` : 'New'}</p>
        </div>
      </article>`;
  }).join('');
}

function clearRecentlyViewed() {
  recentlyViewed = [];
  saveStoredList(RECENT_KEY, []);
  renderRecentlyViewed();
  showToast('Recently viewed history cleared', 'info');
}

function populateFilterLocations() {
  const select = document.getElementById('filterLocation');
  if (!select) return;
  const current = select.value;
  select.innerHTML = '<option value="">All Tanzania</option>' + REGIONS.map(region =>
    `<option value="${esc(region)}"${region === current ? ' selected' : ''}>${esc(region)}</option>`
  ).join('');
}

function syncFilterControls() {
  const search = document.getElementById('catalogSearch');
  if (search && search.value !== activeFilters.search) search.value = activeFilters.search;
  const location = document.getElementById('filterLocation');
  if (location) location.value = activeFilters.location || '';
  const min = document.getElementById('filterMin');
  if (min) min.value = activeFilters.min || '';
  const max = document.getElementById('filterMax');
  if (max) max.value = activeFilters.max || '';
  const verified = document.getElementById('filterVerified');
  if (verified) verified.checked = Boolean(activeFilters.verified);
  const sort = document.getElementById('sortSelect');
  if (sort) sort.value = currentSort;
  updateFilterCount();
}

function activeFilterEntries() {
  const entries = [];
  if (activeFilters.search) entries.push({key: 'search', label: `Search: “${activeFilters.search}”`});
  if (activeFilters.category) entries.push({key: 'category', label: categoryLabel(activeFilters.category)});
  if (activeFilters.vendor) entries.push({key: 'vendor', label: activeFilters.vendor});
  if (activeFilters.location) entries.push({key: 'location', label: `Location: ${activeFilters.location}`});
  if (activeFilters.min || activeFilters.max) {
    const min = activeFilters.min ? formatPrice(activeFilters.min) : 'Any';
    const max = activeFilters.max ? formatPrice(activeFilters.max) : 'Any';
    entries.push({key: 'price', label: `Price: ${min} – ${max}`});
  }
  if (activeFilters.verified) entries.push({key: 'verified', label: 'Verified suppliers'});
  return entries;
}

function updateFilterCount() {
  const entries = activeFilterEntries();
  const count = document.getElementById('filterCount');
  if (count) {
    count.hidden = entries.length === 0;
    count.textContent = String(entries.length);
  }
  const chips = document.getElementById('activeFilterChips');
  const clearAll = document.getElementById('clearAllFilters');
  if (clearAll) clearAll.hidden = entries.length === 0;
  if (!chips) return;
  chips.hidden = entries.length === 0;
  chips.innerHTML = entries.map(entry => `
    <button type="button" class="active-filter-chip" onclick="removeActiveFilter('${entry.key}')">
      ${esc(entry.label)}
      <span aria-hidden="true">×</span>
      <span class="sr-only">Remove filter</span>
    </button>`).join('');
}

function removeActiveFilter(key) {
  const next = {...activeFilters};
  if (key === 'price') {
    next.min = '';
    next.max = '';
  } else if (key === 'verified') {
    next.verified = false;
  } else if (key in next) {
    next[key] = '';
  }
  setProductFilters(next, {scroll: false});
}

function applyFiltersFromControls(options = {}) {
  const searchInput = document.getElementById('catalogSearch');
  const location = document.getElementById('filterLocation');
  const min = document.getElementById('filterMin');
  const max = document.getElementById('filterMax');
  const verified = document.getElementById('filterVerified');
  setProductFilters({
    ...activeFilters,
    search: (searchInput?.value || '').trim(),
    location: location?.value || '',
    min: min?.value || '',
    max: max?.value || '',
    verified: Boolean(verified?.checked)
  }, options);
}

function toggleCatalogFilters(force) {
  const panel = document.getElementById('catalogFilters');
  const button = document.getElementById('filterToggle');
  if (!panel || !button) return;
  const open = force === undefined ? !panel.classList.contains('is-open') : Boolean(force);
  panel.classList.toggle('is-open', open);
  button.setAttribute('aria-expanded', String(open));
}

function focusCatalogSearch(event) {
  if (event) event.preventDefault();
  closeMobileMenu();
  const search = document.getElementById('catalogSearch');
  const section = document.getElementById('products');
  if (!section) return;
  section.scrollIntoView({behavior: 'smooth', block: 'start'});
  setTimeout(() => search?.focus({preventScroll: true}), 380);
}

function openCategoriesSection(event) {
  if (event) event.preventDefault();
  closeMobileMenu();
  setCategoryPanel(true);
  const section = document.getElementById('categories');
  if (section) section.scrollIntoView({behavior: 'smooth', block: 'start'});
  history.pushState(null, '', '#categories');
}

// ============ PRODUCTS & VENDORS ============
const USE_DEMO_PRODUCTS = new URLSearchParams(location.search).get('demo') === '1';

async function loadProducts() {
  if (USE_DEMO_PRODUCTS) {
    loadMockProducts();
    return;
  }
  try {
    const [productsResult, vendorsResult] = await Promise.all([
      _supabase.from('products').select('*').eq('status', 'active').eq('deleted', false).limit(100),
      _supabase.from('public_vendors').select('*').order('joined_at', {ascending: true}).limit(50)
    ]);

    if (productsResult.error) console.warn('Products query failed:', productsResult.error.message);
    if (vendorsResult.error) console.warn('Vendors query failed:', vendorsResult.error.message);

    allProducts = productsResult.error ? [] : (productsResult.data || []);
    allVendors = vendorsResult.error ? [] : (vendorsResult.data || []);

    if (allProducts.length === 0 && USE_DEMO_PRODUCTS) {
      loadMockProducts();
      return;
    }

    hydrateVendors();
    renderStorefront();
  } catch (error) {
    console.error('Load storefront error:', error);
    allProducts = [];
    allVendors = [];
    renderStorefront();
  }
}

function hydrateVendors() {
  const byName = new Map();
  allVendors.forEach(vendor => {
    byName.set(String(vendor.store_name || '').toLowerCase(), vendor);
  });

  allProducts.forEach(product => {
    const vendor = byName.get(String(product.vendor || '').toLowerCase());
    product.vendorRegion = vendor?.region || product.vendorRegion || 'Tanzania';
  });

  allVendors = allVendors.map(vendor => {
    const vendorProducts = allProducts.filter(product =>
      String(product.vendor || '').toLowerCase() === String(vendor.store_name || '').toLowerCase()
    );
    const average = vendorProducts.length
      ? vendorProducts.reduce((sum, product) => sum + Number(product.rating || 0), 0) / vendorProducts.length
      : Number(vendor.rating || 0);
    return {
      ...vendor,
      store_rating: Number.isFinite(Number(vendor.rating)) ? Number(vendor.rating) : null,
      product_count: vendorProducts.length || Number(vendor.product_count || 0),
      rating: average ? Number(average.toFixed(2)) : null
    };
  });
}

function renderStorefront() {
  renderProducts();
  renderCategories();
  renderVendors();
  updateHeroStats();
  updateTrustLogos();
  renderWishlistDrawer();
  renderRecentlyViewed();
  updateWishlistUI();
  handleSupplierHash();
}

function setStatValue(id, value) {
  const element = document.getElementById(id);
  if (element) element.textContent = value === null || value === undefined || value === '' ? '—' : String(value);
}

function updateHeroStats() {
  const vendorCount = allVendors.length;
  const productCount = allProducts.length;
  const categories = new Set(allProducts.map(product => product.category).filter(Boolean));
  const regions = new Set(allVendors.map(vendor => vendor.region).filter(Boolean));

  setStatValue('statVendors', vendorCount || null);
  setStatValue('statProducts', productCount || null);
  setStatValue('statCategories', categories.size || CATEGORIES.length);
  setStatValue('statRegions', regions.size || null);

  const note = document.getElementById('heroLiveNote');
  if (note) {
    const parts = [];
    if (productCount) parts.push(`${productCount} material${productCount === 1 ? '' : 's'}`);
    if (vendorCount) parts.push(`${vendorCount} verified supplier${vendorCount === 1 ? '' : 's'}`);
    if (regions.size) parts.push(`${regions.size} region${regions.size === 1 ? '' : 's'}`);
    note.textContent = parts.length
      ? `Live prices · ${parts.join(' · ')}`
      : 'Live prices from verified suppliers across Tanzania';
  }
}

function updateTrustLogos() {
  const block = document.getElementById('heroTrust');
  const logos = document.getElementById('heroTrustLogos');
  if (!block || !logos) return;

  const featured = allVendors.slice(0, 5);
  if (featured.length < 3) {
    block.style.display = 'none';
    logos.innerHTML = '';
    return;
  }

  block.style.display = '';
  logos.innerHTML = featured.map(vendor => `<span class="trust-logo">${esc(vendor.store_name)}</span>`).join('');
}

function loadMockProducts() {
  allProducts = [
    {id: 'demo-1', name: 'Portland Cement 50kg', brand: 'Twiga', category: 'cement', price: 18500, unit: 'bag', stock: 500, vendor: 'Simba Cement', vendorEmail: 'demo@simba.co.tz', vendorRegion: 'Dar es Salaam', rating: 4.8, reviews: 234, image: 'assets/cement.svg'},
    {id: 'demo-2', name: 'TMT Steel Rebar 12mm', brand: 'TMT', category: 'steel', price: 32000, unit: 'piece', stock: 200, vendor: 'Africa Steel', vendorEmail: 'demo@africasteel.co.tz', vendorRegion: 'Dar es Salaam', rating: 4.9, reviews: 189, image: 'https://images.unsplash.com/photo-1530863506128-dc9eb5c3e0fc?w=400&q=80'},
    {id: 'demo-3', name: 'Ceramic Floor Tiles 60x60', brand: 'TileCity', category: 'tiles', price: 28000, unit: 'm²', stock: 1000, vendor: 'Tile Master', vendorEmail: 'demo@tilemaster.co.tz', vendorRegion: 'Arusha', rating: 4.7, reviews: 156, image: 'https://images.unsplash.com/photo-1523350165414-082d792c4bcc?w=400&q=80'},
    {id: 'demo-4', name: 'Corrugated Iron Sheets 3m', brand: 'Maisha', category: 'roofing', price: 38000, unit: 'sheet', stock: 300, vendor: 'RoofTech', vendorEmail: 'demo@rooftech.co.tz', vendorRegion: 'Mwanza', rating: 4.6, reviews: 98, image: 'https://images.unsplash.com/photo-1673645652350-6a4c31c1c78f?w=400&q=80'},
    {id: 'demo-5', name: 'Weather Guard Paint 20L', brand: 'Crown', category: 'paint', price: 245000, unit: 'bucket', stock: 150, vendor: 'ColorWorld', vendorEmail: 'demo@colorworld.co.tz', vendorRegion: 'Dar es Salaam', rating: 4.8, reviews: 201, image: 'https://images.unsplash.com/photo-1542238060-646c7ed65622?w=400&q=80'},
    {id: 'demo-6', name: 'PVC Pipes 4 inch', brand: 'Astral', category: 'plumbing', price: 28000, unit: 'piece', stock: 400, vendor: 'PipeLine', vendorEmail: 'demo@pipeline.co.tz', vendorRegion: 'Mbeya', rating: 4.5, reviews: 87, image: 'assets/pipes.svg'},
    {id: 'demo-7', name: 'Concrete Blocks 6 inch', brand: 'Simba', category: 'cement', price: 3200, unit: 'piece', stock: 2000, vendor: 'Simba Cement', vendorEmail: 'demo@simba.co.tz', vendorRegion: 'Dar es Salaam', rating: 4.7, reviews: 145, image: 'assets/cement.svg'},
    {id: 'demo-8', name: 'Stainless Steel Pipes 2 inch', brand: 'TMT', category: 'steel', price: 28000, unit: 'meter', stock: 500, vendor: 'Africa Steel', vendorEmail: 'demo@africasteel.co.tz', vendorRegion: 'Dar es Salaam', rating: 4.8, reviews: 92, image: 'assets/pipes.svg'},
    {id: 'demo-9', name: 'Porcelain Wall Tiles 30x60', brand: 'TileCity', category: 'tiles', price: 24000, unit: 'm²', stock: 800, vendor: 'Tile Master', vendorEmail: 'demo@tilemaster.co.tz', vendorRegion: 'Arusha', rating: 4.6, reviews: 78, image: 'https://images.unsplash.com/photo-1551893478-d726eaf0442c?w=400&q=80'},
    {id: 'demo-10', name: 'Clay Roof Tiles Red', brand: 'Maisha', category: 'roofing', price: 2200, unit: 'piece', stock: 1500, vendor: 'RoofTech', vendorEmail: 'demo@rooftech.co.tz', vendorRegion: 'Mwanza', rating: 4.5, reviews: 67, image: 'https://images.unsplash.com/photo-1518736346281-76873166a64a?w=400&q=80'},
    {id: 'demo-11', name: 'Acrylic Emulsion Paint 10L', brand: 'Crown', category: 'paint', price: 68000, unit: 'bucket', stock: 300, vendor: 'ColorWorld', vendorEmail: 'demo@colorworld.co.tz', vendorRegion: 'Dar es Salaam', rating: 4.7, reviews: 112, image: 'https://images.unsplash.com/photo-1525909002-1b05e0c869d8?w=400&q=80'},
    {id: 'demo-12', name: 'HDPE Pipes 63mm', brand: 'Astral', category: 'plumbing', price: 9500, unit: 'meter', stock: 1000, vendor: 'PipeLine', vendorEmail: 'demo@pipeline.co.tz', vendorRegion: 'Mbeya', rating: 4.6, reviews: 54, image: 'https://images.unsplash.com/photo-1729169927271-7826d8aae360?w=400&q=80'},
    {id: 'demo-13', name: 'Portland Cement 50kg', brand: 'Twiga', category: 'cement', price: 19200, unit: 'bag', stock: 420, vendor: 'Twiga Cement', vendorEmail: 'demo@twiga.co.tz', vendorRegion: 'Dar es Salaam', rating: 4.6, reviews: 118, image: 'https://images.unsplash.com/photo-1773394089934-3e29f2a3d6a9?w=400&q=75&auto=format&fit=crop'},
    {id: 'demo-14', name: 'Portland Cement 50kg', brand: 'Dangote', category: 'cement', price: 17800, unit: 'bag', stock: 650, vendor: 'Dangote Cement', vendorEmail: 'demo@dangote.co.tz', vendorRegion: 'Dar es Salaam', rating: 4.4, reviews: 76, image: 'assets/cement.svg'},
    {id: 'demo-15', name: 'TMT Steel Rebar 12mm', brand: 'Steel Point', category: 'steel', price: 30500, unit: 'piece', stock: 180, vendor: 'Steel Point', vendorEmail: 'demo@steelpoint.co.tz', vendorRegion: 'Arusha', rating: 4.7, reviews: 61, image: 'https://images.unsplash.com/photo-1530863506128-dc9eb5c3e0fc?w=400&q=80'},
    {id: 'demo-16', name: 'Ceramic Floor Tiles 60x60', brand: 'TileCity', category: 'tiles', price: 26500, unit: 'm²', stock: 700, vendor: 'Arusha Tiles', vendorEmail: 'demo@arushatiles.co.tz', vendorRegion: 'Arusha', rating: 4.5, reviews: 44, image: 'https://images.unsplash.com/photo-1523350165414-082d792c4bcc?w=400&q=80'}
  ];
  allVendors = [
    {id: 'demo-v1', store_name: 'Simba Cement', region: 'Dar es Salaam', rating: 4.8, product_count: 2, photo: 'assets/cement.svg'},
    {id: 'demo-v2', store_name: 'Africa Steel', region: 'Dar es Salaam', rating: 4.9, product_count: 2, photo: 'https://images.unsplash.com/photo-1530863506128-dc9eb5c3e0fc?w=200&q=70'},
    {id: 'demo-v3', store_name: 'Tile Master', region: 'Arusha', rating: 4.7, product_count: 2, photo: 'https://images.unsplash.com/photo-1523350165414-082d792c4bcc?w=200&q=70'},
    {id: 'demo-v4', store_name: 'RoofTech', region: 'Mwanza', rating: 4.6, product_count: 2, photo: 'https://images.unsplash.com/photo-1673645652350-6a4c31c1c78f?w=200&q=70'},
    {id: 'demo-v5', store_name: 'ColorWorld', region: 'Dar es Salaam', rating: 4.8, product_count: 2, photo: 'https://images.unsplash.com/photo-1542238060-646c7ed65622?w=200&q=70'},
    {id: 'demo-v6', store_name: 'PipeLine', region: 'Mbeya', rating: 4.5, product_count: 2, photo: 'assets/pipes.svg'},
    {id: 'demo-v7', store_name: 'Twiga Cement', region: 'Dar es Salaam', rating: 4.6, product_count: 1, photo: 'assets/cement.svg'},
    {id: 'demo-v8', store_name: 'Dangote Cement', region: 'Dar es Salaam', rating: 4.4, product_count: 1, photo: 'assets/cement.svg'},
    {id: 'demo-v9', store_name: 'Steel Point', region: 'Arusha', rating: 4.7, product_count: 1, photo: 'https://images.unsplash.com/photo-1530863506128-dc9eb5c3e0fc?w=200&q=70'},
    {id: 'demo-v10', store_name: 'Arusha Tiles', region: 'Arusha', rating: 4.5, product_count: 1, photo: 'https://images.unsplash.com/photo-1523350165414-082d792c4bcc?w=200&q=70'}
  ];
  hydrateVendors();
  renderStorefront();
}

function productImage(product) {
  return safeUrl(product && product.image) || 'assets/product-placeholder.svg';
}

function renderProducts() {
  const grid = document.getElementById('productsGrid');
  if (!grid) return;
  let filtered = [...allProducts];
  const query = activeFilters.search.toLowerCase();
  const minPrice = activeFilters.min === '' ? null : Number(activeFilters.min);
  const maxPrice = activeFilters.max === '' ? null : Number(activeFilters.max);

  if (activeFilters.category) {
    filtered = filtered.filter(p => String(p.category || '').toLowerCase() === activeFilters.category);
  }
  if (activeFilters.vendor) {
    filtered = filtered.filter(p => String(p.vendor || '').toLowerCase() === activeFilters.vendor.toLowerCase());
  }
  if (activeFilters.location) {
    filtered = filtered.filter(p => String(p.vendorRegion || '').toLowerCase() === activeFilters.location.toLowerCase());
  }
  if (Number.isFinite(minPrice)) {
    filtered = filtered.filter(p => Number(p.price) >= minPrice);
  }
  if (Number.isFinite(maxPrice)) {
    filtered = filtered.filter(p => Number(p.price) <= maxPrice);
  }
  if (activeFilters.verified) {
    filtered = filtered.filter(isProductVerified);
  }
  if (query) {
    filtered = filtered.filter(p => [p.name, productBrand(p), p.vendor, categoryLabel(p.category), p.category, p.vendorRegion, p.description]
      .some(value => String(value || '').toLowerCase().includes(query)));
  }

  switch (currentSort) {
    case 'price-asc': filtered.sort((a, b) => Number(a.price) - Number(b.price)); break;
    case 'price-desc': filtered.sort((a, b) => Number(b.price) - Number(a.price)); break;
    case 'rating': filtered.sort((a, b) => Number(b.rating) - Number(a.rating) || Number(b.reviews || 0) - Number(a.reviews || 0)); break;
    case 'newest': filtered.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0)); break;
    default:
      filtered.sort((a, b) => Number(b.rating || 0) - Number(a.rating || 0) || Number(b.reviews || 0) - Number(a.reviews || 0));
  }

  updateProductsHeader(filtered.length);
  updateFilterCount();

  if (filtered.length === 0) {
    updateLoadMoreControls(0, 0);
    const filtersActive = activeFilterEntries().length > 0;
    const label = activeFilters.search
      ? `“${esc(activeFilters.search)}”`
      : activeFilters.vendor
        ? esc(activeFilters.vendor)
        : activeFilters.location
          ? esc(activeFilters.location)
          : 'these filters';
    grid.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">${filtersActive ? '🔍' : '🏗️'}</div>
        <h3>${filtersActive ? 'No materials match these filters' : 'No products listed yet'}</h3>
        <p>${filtersActive
          ? `We couldn't find anything for ${label}. Try a wider price range or another location.`
          : 'Verified suppliers are onboarding. Check back soon, or register your business and be the first.'}</p>
        ${filtersActive
          ? '<button class="btn btn-primary" onclick="clearProductFilters(event)">Clear all filters</button>'
          : '<button class="btn btn-primary" onclick="openVendorRegistration()">Become a Supplier</button>'}
      </div>`;
    return;
  }

  const visibleProducts = filtered.slice(0, productLimit);
  grid.innerHTML = visibleProducts.map(p => productCardHtml(p)).join('');

  updateLoadMoreControls(visibleProducts.length, filtered.length);
}

function productCardHtml(p, options = {}) {
  const rating = Number(p.rating || 0);
  const reviews = Number(p.reviews || 0);
  const stock = Number(p.stock || 0);
  const verified = isProductVerified(p);
  const saved = isWishlisted(p.id);
  const stockClass = stock <= 0 ? 'is-out' : stock <= 10 ? 'is-low' : 'is-in';
  const stockLabel = stock <= 0 ? 'Out of stock' : stock <= 10 ? `Only ${stock} left` : 'In stock';
  const vendorIcon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9 4.5 3h15L21 9"/><path d="M3 9v11h18V9"/><path d="M9 20v-6h6v6"/></svg>';
  const vendorMarkup = options.lockVendor
    ? `<span class="product-vendor is-static" title="${esc(p.vendor)}">${vendorIcon}${esc(p.vendor)}</span>`
    : `<button type="button" class="product-vendor" data-vendor-name="${esc(p.vendor)}"
            onclick="event.stopPropagation();viewVendorByName(this.dataset.vendorName)">
            ${vendorIcon}
            ${esc(p.vendor)}
          </button>`;
  return `
    <article class="product-card${stock <= 0 ? ' is-out-of-stock' : ''}" data-product-id="${esc(p.id)}" onclick="if (!event.target.closest('button, a')) viewProduct(this.dataset.productId)">
      <div class="product-media">
        <img src="${productImage(p)}" alt="${esc(p.name)}" loading="lazy" width="400" height="300"
             onerror="this.onerror=null;this.src='assets/product-placeholder.svg'">
        <div class="product-flags">
          ${p.badge ? `<span class="product-flag">${esc(p.badge)}</span>` : ''}
          ${stock <= 0 ? '<span class="product-flag is-muted">Out of stock</span>' : ''}
        </div>
        <button type="button" class="wishlist-toggle${saved ? ' is-saved' : ''}" data-wishlist-toggle="${esc(p.id)}"
          aria-pressed="${saved}" aria-label="${saved ? 'Remove' : 'Save'} ${esc(p.name)} ${saved ? 'from' : 'to'} wishlist">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="${saved ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
        </button>
      </div>
      <div class="product-body">
        <div class="product-topline">
          <span class="product-brand">${esc(productBrand(p))}</span>
          <span class="product-category-label">${esc(categoryLabel(p.category))}</span>
        </div>
        <h3 class="product-name">${esc(p.name)}</h3>
        <div class="product-rating-row">
          <span class="product-rating">${rating > 0 ? `★ ${rating.toFixed(1)}` : '☆ New'}</span>
          <span class="product-reviews">(${reviews} review${reviews === 1 ? '' : 's'})</span>
          <span class="stock-pill ${stockClass}">${stockLabel}</span>
        </div>
        <div class="product-price-row">
          <span class="product-price">${formatPrice(p.price)}</span>
          <span class="product-unit">/${esc(p.unit || 'unit')}</span>
        </div>
        <div class="product-supplier-row">
          ${vendorMarkup}
          <span class="verified-pill ${verified ? 'is-verified' : ''}">${verified ? '✓ Verified' : 'Supplier'}</span>
        </div>
        <div class="product-location-row">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
          ${esc(p.vendorRegion || 'Tanzania')}
        </div>
        <div class="product-actions">
          <button type="button" class="btn btn-primary btn-sm product-add" data-add-to-cart="${esc(p.id)}" ${stock <= 0 ? 'disabled' : ''}>
            ${stock <= 0 ? 'Out of stock' : 'Add to Cart'}
          </button>
          <button type="button" class="product-compare" data-compare="${esc(p.id)}" aria-label="Compare prices for ${esc(p.name)}">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3 4 7l4 4"/><path d="M4 7h16"/><path d="m16 21 4-4-4-4"/><path d="M20 17H4"/></svg>
            Compare
          </button>
        </div>
      </div>
    </article>`;
}

function updateLoadMoreControls(shown, total) {
  const wrap = document.getElementById('loadMoreWrap');
  const btn = document.getElementById('loadMoreBtn');
  const meta = document.getElementById('loadMoreMeta');
  if (!wrap || !btn) return;

  const remaining = Math.max(0, total - shown);
  wrap.hidden = remaining <= 0;
  if (remaining <= 0) return;

  if (meta) meta.textContent = `Showing ${shown} of ${total} products`;
  btn.textContent = `Load ${Math.min(PRODUCT_PAGE_SIZE, remaining)} more product${remaining === 1 ? '' : 's'}`;
}

function loadMoreProducts() {
  productLimit += PRODUCT_PAGE_SIZE;
  renderProducts();
  if (loadMoreVisible()) {
    document.getElementById('loadMoreBtn')?.focus({preventScroll: true});
  }
}

function loadMoreVisible() {
  const wrap = document.getElementById('loadMoreWrap');
  return Boolean(wrap && !wrap.hidden);
}

function renderCategories() {
  const grid = document.getElementById('categoriesGrid');
  if (!grid) return;

  const counts = new Map();
  allProducts.forEach(p => {
    const key = String(p.category || '').toLowerCase();
    counts.set(key, (counts.get(key) || 0) + 1);
  });

  grid.innerHTML = CATEGORIES.map(c => {
    const count = counts.get(c.id) || 0;
    const selected = activeFilters.category === c.id;
    return `
      <button type="button" class="card category-card${selected ? ' selected' : ''}" aria-pressed="${selected}" onclick="filterByCategory('${c.id}')">
        <div class="category-icon">${c.icon}</div>
        <h3>${esc(c.name)}</h3>
        ${allProducts.length ? `<span class="badge badge-info">${count} product${count === 1 ? '' : 's'}</span>` : ''}
      </button>`;
  }).join('');
}

function renderVendors() {
  const carousel = document.getElementById('vendorsCarousel');
  if (!carousel) return;

  const toggle = document.getElementById('vendorsToggle');
  const vendors = [...allVendors].sort((a, b) =>
    Number(b.rating || 0) - Number(a.rating || 0) ||
    Number(b.product_count || 0) - Number(a.product_count || 0) ||
    String(a.store_name || '').localeCompare(String(b.store_name || ''))
  );

  if (vendors.length === 0) {
    carousel.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">🏪</div>
        <h3>Verified vendors are onboarding</h3>
        <p>New stores are being reviewed before they go live. Register your business to join the marketplace.</p>
        <button class="btn btn-primary" onclick="openVendorRegistration()">Become a Vendor</button>
      </div>`;
    if (toggle) toggle.style.display = 'none';
    return;
  }

  const visible = vendorsExpanded ? vendors : vendors.slice(0, 6);
  carousel.innerHTML = visible.map(v => {
    const rating = Number(v.rating || 0);
    const products = Number(v.product_count || 0);
    const photo = safeUrl(v.photo);
    return `
      <article class="card vendor-card">
        <div class="vendor-header">
          <div class="vendor-avatar">
            ${photo
              ? `<img src="${photo}" alt="${esc(v.store_name)}" loading="lazy" width="56" height="56">`
              : `<span aria-hidden="true">${esc(initialsFor(v.store_name))}</span>`}
          </div>
          <div>
            <h3>${esc(v.store_name)}</h3>
            <div class="vendor-meta">
              <span class="vendor-location">📍 ${esc(v.region || 'Tanzania')}</span>
              <span class="badge badge-success">${products} product${products === 1 ? '' : 's'}</span>
            </div>
          </div>
        </div>
        <div class="vendor-stats">
          <div class="stat"><span class="stat-value">${rating > 0 ? `★ ${rating.toFixed(1)}` : 'New'}</span><span class="stat-label">Rating</span></div>
          <div class="stat"><span class="stat-value">${products}</span><span class="stat-label">Products</span></div>
          <div class="stat"><span class="stat-value">✓</span><span class="stat-label">Verified</span></div>
        </div>
        <button class="btn btn-primary btn-sm btn-block" ${products === 0 ? 'disabled' : ''}
          onclick="viewVendor('${esc(v.id)}')">${products === 0 ? 'No products yet' : 'Visit store'}</button>
      </article>`;
  }).join('');

  if (toggle) {
    if (vendors.length > 6) {
      toggle.style.display = '';
      toggle.textContent = vendorsExpanded ? 'Show fewer vendors' : `View all ${vendors.length} vendors`;
    } else {
      toggle.style.display = 'none';
    }
  }
}

function toggleVendorList() {
  vendorsExpanded = !vendorsExpanded;
  renderVendors();
}

function parseProductFilters() {
  const empty = {search: '', category: '', vendor: '', location: '', min: '', max: '', verified: false, sort: ''};
  const hash = location.hash.replace(/^#/, '');
  if (!hash.startsWith('products')) return empty;
  const params = new URLSearchParams(hash.split('?')[1] || '');
  return {
    search: (params.get('search') || '').trim(),
    category: (params.get('category') || '').trim(),
    vendor: (params.get('vendor') || '').trim(),
    location: (params.get('location') || '').trim(),
    min: (params.get('min') || '').trim(),
    max: (params.get('max') || '').trim(),
    verified: params.get('verified') === '1',
    sort: (params.get('sort') || '').trim()
  };
}

function applyProductFilters() {
  productLimit = PRODUCT_PAGE_SIZE;
  const parsed = parseProductFilters();
  currentSort = parsed.sort || 'featured';
  activeFilters = {
    search: parsed.search,
    category: parsed.category,
    vendor: parsed.vendor,
    location: parsed.location,
    min: parsed.min,
    max: parsed.max,
    verified: parsed.verified
  };
  syncFilterControls();
  renderProducts();
  renderCategories();
}

function setProductFilters(filters, options = {}) {
  const params = new URLSearchParams();
  if (filters.search) params.set('search', filters.search);
  if (filters.category) params.set('category', filters.category);
  if (filters.vendor) params.set('vendor', filters.vendor);
  if (filters.location) params.set('location', filters.location);
  if (filters.min !== undefined && filters.min !== '') params.set('min', filters.min);
  if (filters.max !== undefined && filters.max !== '') params.set('max', filters.max);
  if (filters.verified) params.set('verified', '1');
  const sort = filters.sort || currentSort;
  if (sort && sort !== 'featured') params.set('sort', sort);
  const hash = '#products' + (params.toString() ? '?' + params.toString() : '');

  history.pushState(null, '', hash);
  applyProductFilters();

  if (options.scroll !== false) {
    const section = document.getElementById('products');
    if (section) section.scrollIntoView({behavior: 'smooth', block: 'start'});
  }
}

function setCategoryPanel(open) {
  const grid = document.getElementById('categoriesGrid');
  const toggle = document.getElementById('categoryToggle');
  if (!grid || !toggle) return;
  categoriesOpen = Boolean(open);
  grid.hidden = !categoriesOpen;
  toggle.setAttribute('aria-expanded', String(categoriesOpen));
  const label = toggle.querySelector('.category-toggle-label');
  if (label) label.textContent = categoriesOpen ? 'Hide categories' : 'Show categories';
}

function toggleCategories() {
  setCategoryPanel(!categoriesOpen);
}

function filterByCategory(categoryId) {
  setCategoryPanel(true);
  setProductFilters({category: categoryId, sort: currentSort});
}

function clearProductFilters(event) {
  if (event) event.preventDefault();
  history.pushState(null, '', '#products');
  applyProductFilters();
  const section = document.getElementById('products');
  if (section) section.scrollIntoView({behavior: 'smooth', block: 'start'});
}

function updateProductsHeader(count) {
  const subtitle = document.getElementById('productsSubtitle');
  if (!subtitle) return;

  const bits = [];
  if (activeFilters.category) bits.push(`in ${categoryLabel(activeFilters.category)}`);
  if (activeFilters.location) bits.push(`in ${activeFilters.location}`);
  if (activeFilters.vendor) bits.push(`from ${activeFilters.vendor}`);
  if (activeFilters.search) bits.push(`matching “${activeFilters.search}”`);
  if (activeFilters.verified) bits.push('from verified suppliers');
  if (activeFilters.min || activeFilters.max) {
    const min = activeFilters.min ? formatPrice(activeFilters.min) : 'any price';
    const max = activeFilters.max ? formatPrice(activeFilters.max) : 'any price';
    bits.push(`priced ${min} – ${max}`);
  }

  const countText = `${count} material${count === 1 ? '' : 's'}`;
  subtitle.textContent = bits.length
    ? `${countText} ${bits.join(' · ')}`
    : 'Compare prices from verified suppliers across Tanzania';
}

function addToCartById(productId) {
  const product = allProducts.find(p => String(p.id) === String(productId));
  if (!product) return;
  if (Number(product.stock) <= 0) {
    showToast('This product is out of stock.', 'warning');
    return;
  }
  addToCart(product);
}

function viewProduct(productId) {
  const product = allProducts.find(p => String(p.id) === String(productId));
  if (!product) {
    showToast('This product is no longer available.', 'warning');
    return;
  }

  const content = document.getElementById('productContent');
  if (!content) return;

  closeModal('compareModal');
  trackRecentlyViewed(product.id);

  const rating = Number(product.rating || 0);
  const reviews = Number(product.reviews || 0);
  const stock = Number(product.stock || 0);
  const maxQuantity = Math.max(1, Math.min(stock, 999));
  const saved = isWishlisted(product.id);
  const verified = isProductVerified(product);
  const description = product.description || `Quality ${categoryLabel(product.category).toLowerCase()} supplied by a verified JengaNasi vendor.`;
  const related = allProducts
    .filter(item => String(item.id) !== String(product.id) && String(item.category || '') === String(product.category || ''))
    .sort((a, b) =>
      Number(String(b.vendor || '').toLowerCase() !== String(product.vendor || '').toLowerCase()) -
      Number(String(a.vendor || '').toLowerCase() !== String(product.vendor || '').toLowerCase()) ||
      Number(b.rating || 0) - Number(a.rating || 0)
    )
    .slice(0, 4);

  const relatedHtml = related.length ? `
    <div class="product-related">
      <div class="product-related-head">
        <h4>Related materials</h4>
        <button type="button" class="btn btn-ghost btn-sm" onclick="closeModal('productModal');setProductFilters({category:'${esc(product.category)}'})">View all ${esc(categoryLabel(product.category))}</button>
      </div>
      <div class="related-grid">
        ${related.map(item => `
          <article class="related-card" onclick="viewProduct('${esc(item.id)}')">
            <img src="${productImage(item)}" alt="${esc(item.name)}" width="160" height="120" loading="lazy"
              onerror="this.onerror=null;this.src='assets/product-placeholder.svg'">
            <div class="related-card-body">
              <span class="product-brand">${esc(productBrand(item))}</span>
              <h5>${esc(item.name)}</h5>
              <p>${formatPrice(item.price)} <span>/${esc(item.unit || 'unit')}</span></p>
              <span class="related-vendor">${esc(item.vendor || 'Verified supplier')}</span>
            </div>
          </article>`).join('')}
      </div>
    </div>` : '';

  content.innerHTML = `
    <div class="product-detail">
      <div class="product-detail-image">
        <img src="${productImage(product)}" alt="${esc(product.name)}"
          onerror="this.onerror=null;this.src='assets/product-placeholder.svg'">
        ${product.badge ? `<span class="product-badge">${esc(product.badge)}</span>` : ''}
        <button type="button" class="wishlist-toggle detail-wishlist${saved ? ' is-saved' : ''}" data-wishlist-toggle="${esc(product.id)}"
          aria-pressed="${saved}" aria-label="${saved ? 'Remove' : 'Save'} ${esc(product.name)} ${saved ? 'from' : 'to'} wishlist">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="${saved ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
        </button>
      </div>
      <div class="product-detail-info">
        <div class="product-detail-tags">
          <span class="badge badge-info">${esc(categoryLabel(product.category))}</span>
          <span class="verified-pill ${verified ? 'is-verified' : ''}">${verified ? '✓ Verified supplier' : 'Supplier'}</span>
        </div>
        <span class="product-brand product-detail-brand">${esc(productBrand(product))}</span>
        <h3>${esc(product.name)}</h3>
        <div class="product-rating">
          <span class="rating">${rating > 0 ? `★ ${rating.toFixed(1)}` : 'New'}</span>
          <span class="reviews">${reviews} review${reviews === 1 ? '' : 's'}</span>
        </div>
        <div class="product-detail-price">${formatPrice(product.price)} <span>/ ${esc(product.unit || 'unit')}</span></div>
        <p class="product-detail-stock ${stock <= 10 ? 'low' : ''}">${stock > 0 ? `${stock} in stock${stock <= 10 ? ' — low stock' : ''}` : 'Currently out of stock'}</p>
        <p class="product-detail-description">${esc(description)}</p>
        <button type="button" class="product-detail-vendor" onclick="viewVendorByName(this.dataset.vendorName)" data-vendor-name="${esc(product.vendor)}">
          <span class="product-detail-vendor-label">Sold by</span>
          <strong>${esc(product.vendor)}</strong>
          <span>📍 ${esc(product.vendorRegion || 'Tanzania')}</span>
        </button>
        <div class="product-detail-buy">
          <div class="quantity-control">
            <label for="detailQty">Qty</label>
            <input id="detailQty" type="number" min="1" max="${maxQuantity}" value="1" ${stock <= 0 ? 'disabled' : ''}>
          </div>
          <button class="btn btn-primary btn-lg" ${stock <= 0 ? 'disabled' : ''} onclick="addProductFromDetail('${esc(product.id)}')">
            ${stock <= 0 ? 'Out of stock' : 'Add to Cart'}
          </button>
          <button type="button" class="btn btn-outline btn-lg" data-compare="${esc(product.id)}">Compare prices</button>
        </div>
        <p class="product-detail-note">Delivery is arranged with the vendor after checkout. Prices are confirmed by the supplier.</p>
      </div>
    </div>
    ${relatedHtml}`;

  openModal('productModal');
}

function addProductFromDetail(productId) {
  const product = allProducts.find(p => String(p.id) === String(productId));
  if (!product) return;
  const quantityInput = document.getElementById('detailQty');
  const requested = Math.max(1, parseInt(quantityInput?.value, 10) || 1);
  const stock = Number(product.stock || 0);
  if (stock <= 0) {
    showToast('This product is out of stock.', 'warning');
    return;
  }
  addToCart(product, Math.min(requested, stock));
  closeModal('productModal');
}

const SUPPLIER_TYPE_LABELS = {
  retail: 'Retail seller',
  wholesale: 'Wholesaler',
  agent: 'Agent / supplier',
  manufacturing: 'Manufacturer',
  company: 'Company'
};

function supplierTypeLabel(type) {
  return SUPPLIER_TYPE_LABELS[String(type || '').toLowerCase()] || 'Supplier';
}

function supplierMemberSince(vendor) {
  const joined = vendor?.joined_at ? new Date(vendor.joined_at) : null;
  if (!joined || Number.isNaN(joined.getTime())) return 'New on JengaNasi';
  return `Member since ${joined.toLocaleDateString('en-TZ', {month: 'short', year: 'numeric'})}`;
}

function findSupplier(name) {
  const key = String(name || '').trim().toLowerCase();
  if (!key) return null;
  const vendor = allVendors.find(item => String(item.store_name || '').trim().toLowerCase() === key);
  if (vendor) return vendor;
  const products = allProducts.filter(product => String(product.vendor || '').trim().toLowerCase() === key);
  if (!products.length) return null;
  const ratings = products.map(product => Number(product.rating || 0)).filter(value => value > 0);
  return {
    id: `vendor-${key}`,
    store_name: products[0].vendor,
    region: products[0].vendorRegion || 'Tanzania',
    verified: products.some(isProductVerified),
    product_count: products.length,
    store_rating: ratings.length ? ratings.reduce((sum, value) => sum + value, 0) / ratings.length : null,
    rating: ratings.length ? ratings.reduce((sum, value) => sum + value, 0) / ratings.length : null,
    reviews: products.reduce((sum, product) => sum + Number(product.reviews || 0), 0)
  };
}

function supplierProducts(vendor) {
  const key = String(vendor?.store_name || '').trim().toLowerCase();
  return allProducts
    .filter(product => String(product.vendor || '').trim().toLowerCase() === key)
    .sort((a, b) =>
      Number(b.rating || 0) - Number(a.rating || 0) ||
      Number(b.reviews || 0) - Number(a.reviews || 0) ||
      String(a.name || '').localeCompare(String(b.name || ''))
    );
}

function supplierStoreUrl(name) {
  return `${location.origin}${location.pathname}${location.search}#supplier=${encodeURIComponent(name)}`;
}

function openSupplierStorefront(name, options = {}) {
  const vendor = findSupplier(name);
  if (!vendor) {
    showToast('This supplier is not available.', 'warning');
    return;
  }

  const supplierHash = `#supplier=${encodeURIComponent(vendor.store_name)}`;
  const onSupplierHash = location.hash.startsWith('#supplier=');
  if (!options.fromHash && location.hash !== supplierHash) {
    if (!onSupplierHash) supplierReturnHash = location.hash || '#products';
    if (!supplierReturnHash) supplierReturnHash = '#products';
    try { history.pushState(null, '', supplierHash); } catch { }
  } else if (options.fromHash && !supplierReturnHash) {
    supplierReturnHash = '#products';
  }

  activeSupplier = vendor;
  lastSupplierTrigger = document.activeElement;
  renderSupplierStorefront(vendor);
  openModal('supplierModal');
  requestAnimationFrame(() => {
    document.querySelector('#supplierModal .modal-close')?.focus({preventScroll: true});
  });
}

function closeSupplierStorefront(options = {}) {
  const modal = document.getElementById('supplierModal');
  if (!modal || !modal.classList.contains('active')) return;
  modal.classList.remove('active');
  modal.style.removeProperty('z-index');
  removeFromModalStack('supplierModal');
  activeSupplier = null;

  if (!options.fromHash) {
    const target = supplierReturnHash || '#products';
    supplierReturnHash = null;
    try { history.replaceState(null, '', target); } catch { }
  }

  syncBodyScrollLock();
  if (lastSupplierTrigger && document.contains(lastSupplierTrigger)) {
    lastSupplierTrigger.focus({preventScroll: true});
  }
  lastSupplierTrigger = null;
}

function handleSupplierHash() {
  const match = location.hash.match(/^#supplier=(.+)$/);
  if (match) {
    let name = match[1];
    try { name = decodeURIComponent(name); } catch { }
    if (!activeSupplier || String(activeSupplier.store_name) !== name) {
      openSupplierStorefront(name, {fromHash: true});
    }
    return;
  }
  if (activeSupplier) closeSupplierStorefront({fromHash: true});
}

function renderSupplierStorefront(vendor) {
  const content = document.getElementById('supplierContent');
  if (!content) return;

  const products = supplierProducts(vendor);
  const verified = vendor.verified !== false;
  const photo = safeUrl(vendor.photo);
  const hasStoreRating = vendor.store_rating !== null && vendor.store_rating !== undefined;
  const rating = hasStoreRating ? Number(vendor.store_rating) : Number(vendor.rating || 0);
  const hasStoreReviews = vendor.reviews !== null && vendor.reviews !== undefined;
  const reviews = hasStoreReviews
    ? Number(vendor.reviews)
    : products.reduce((sum, product) => sum + Number(product.reviews || 0), 0);
  const productCount = products.length;
  const type = supplierTypeLabel(vendor.vendor_type);
  const memberSince = supplierMemberSince(vendor);
  const avatar = photo
    ? `<img src="${esc(photo)}" alt="${esc(vendor.store_name)}" width="78" height="78" loading="lazy">`
    : `<span aria-hidden="true">${esc(initialsFor(vendor.store_name))}</span>`;
  const cards = products.length
    ? products.map(product => productCardHtml(product, {lockVendor: true})).join('')
    : `<div class="empty-state supplier-empty">
        <div class="empty-state-icon">🏗️</div>
        <h3>No products listed yet</h3>
        <p>This supplier is preparing their catalogue. Check back soon or browse other verified suppliers.</p>
      </div>`;

  content.innerHTML = `
    <div class="supplier-hero">
      <div class="supplier-banner" aria-hidden="true"></div>
      <div class="supplier-hero-body">
        <div class="supplier-avatar">${avatar}</div>
        <div class="supplier-identity">
          <div class="supplier-name-row">
            <h2 id="supplierName">${esc(vendor.store_name)}</h2>
            <span class="verified-pill ${verified ? 'is-verified' : ''}">${verified ? '✓ Verified supplier' : 'Supplier'}</span>
          </div>
          <p class="supplier-meta">
            <span class="supplier-type">${esc(type)}</span>
            <span aria-hidden="true">·</span>
            <span>📍 ${esc(vendor.region || 'Tanzania')}</span>
            <span aria-hidden="true">·</span>
            <span>${esc(memberSince)}</span>
          </p>
        </div>
        <button type="button" class="btn btn-outline btn-sm supplier-share" onclick="shareSupplierStorefront()"
          aria-label="Share ${esc(vendor.store_name)} storefront">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
          Share store
        </button>
      </div>
      <dl class="supplier-stats">
        <div class="supplier-stat"><dt>Rating</dt><dd>${rating > 0 ? `★ ${rating.toFixed(1)}` : 'New'}</dd></div>
        <div class="supplier-stat"><dt>Reviews</dt><dd>${reviews.toLocaleString('en-TZ')}</dd></div>
        <div class="supplier-stat"><dt>Products</dt><dd>${productCount}</dd></div>
      </dl>
    </div>
    <div class="supplier-products-wrap">
      <div class="supplier-products-head">
        <div>
          <h3>Products from this supplier</h3>
          <p>${productCount} material${productCount === 1 ? '' : 's'} ready to order · Compare prices and stock before you buy.</p>
        </div>
        ${products.length ? '<button type="button" class="btn btn-ghost btn-sm" onclick="shopAllSupplierProducts()">Shop all products</button>' : ''}
      </div>
      <div class="supplier-products-grid">${cards}</div>
      <p class="supplier-note">JengaNasi verifies supplier details before stores go live. Delivery and final pricing are arranged directly with the supplier after checkout.</p>
    </div>`;
}

async function shareSupplierStorefront() {
  if (!activeSupplier) return;
  const name = activeSupplier.store_name;
  const url = supplierStoreUrl(name);
  const shareData = {
    title: `${name} on JengaNasi`,
    text: `Shop construction materials from ${name} on JengaNasi.`,
    url
  };

  if (typeof navigator.share === 'function') {
    try {
      await navigator.share(shareData);
      showToast('Store link shared', 'success');
      return;
    } catch (error) {
      if (error && error.name === 'AbortError') return;
    }
  }

  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(url);
      showToast('Store link copied to clipboard', 'success');
      return;
    }
  } catch { }

  showToast(`Copy this store link: ${url}`, 'info', 8000);
}

function shopAllSupplierProducts() {
  if (!activeSupplier) return;
  const name = activeSupplier.store_name;
  closeSupplierStorefront({fromHash: true});
  supplierReturnHash = null;
  setProductFilters({vendor: name});
}

function viewVendor(vendorId) {
  const vendor = allVendors.find(item => String(item.id) === String(vendorId));
  if (!vendor) {
    showToast('This vendor is not available.', 'warning');
    return;
  }
  openSupplierStorefront(vendor.store_name);
}

function viewVendorByName(vendorName) {
  if (!vendorName) return;
  closeModal('productModal');
  openSupplierStorefront(vendorName);
}

function scrollToProducts() {
  closeCart();
  navigateToSection('products');
}

// ============ AUTH HANDLERS ============
async function handleSignIn(e) {
  e.preventDefault();
  const form = e.target;
  const email = form.email.value.trim().toLowerCase();
  const password = form.password.value;
  if (!email || !password) { showToast('Please fill in all fields', 'danger'); return; }
  showLoading('Signing in...');
  try {
    const { data, error } = await _supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(friendlyAuthError(error));

    const user = data.user;
    if (!user) throw new Error('Sign in failed. Please try again.');

    const profile = await resolveUserProfile(user, { createIfMissing: true });
    if (!profile) throw new Error('We could not load your account profile. Please contact support.');

    currentUser = profile;
    closeModal('authModal');
    saveSession(currentUser);
    updateAuthUI();
    form.reset();
    showToast('Welcome back, ' + (currentUser.name || 'there').split(' ')[0] + '!');
    if (currentUser.role === 'customer') {
      await syncCustomerAccountState();
      if (/^#account(?=$|\/|\?)/.test(location.hash)) handleAccountDeepLink();
    } else {
      openAccountDashboard();
    }
    renderProducts();
    renderCategoryChips();
    initPush();
  } catch (e) { showToast(e.message || 'An error occurred', 'danger'); } finally { hideLoading(); }
}

async function handleCustomerRegister(e) {
  e.preventDefault();
  if (!customerRegistrationEnabled()) {
    showToast('New customer registration is temporarily closed. Please sign in or contact support.', 'warning', 6000);
    return;
  }
  const form = e.target;
  const email = registrationValue(form, 'email').toLowerCase();
  const password = registrationValue(form, 'password', { trim: false });
  const name = registrationValue(form, 'name');
  const phone = registrationValue(form, 'phone');
  if (!email || !password || !name || !phone) { showToast('Please fill in all fields', 'danger'); return; }
  if (!registrationField(form, 'agreeTerms')?.checked) { showToast('You must agree to the Terms & Conditions', 'danger'); return; }
  showLoading('Creating account...');
  try {
    if (demoMode) {
      if (findDemoUser(email)) { showToast('Email already registered', 'danger'); return; }
      const hashedPw = await hashPasswordV2(password);
      const user = { email, password: hashedPw, name, role: 'customer', phone, createdAt: new Date().toISOString() };
      addDemoUser(user);
      currentUser = { name, email, role: 'customer' };
    } else {
      const { data: authData, error: authError } = await _supabase.auth.signUp({
        email, password,
        options: {
          data: {
            name, role: 'customer', phone,
            nationalId: registrationValue(form, 'nationalId') || null,
            tin: registrationValue(form, 'tin') || null,
            paymentAccount: registrationValue(form, 'paymentAccount') || null
          }
        }
      });
      if (authError) throw new Error(friendlyAuthError(authError));
      if (!authData.session) {
        closeModal('authModal');
        openModal('authModal');
        switchAuthTab('signin');
        showToast('Account created. Check your email to confirm, then sign in.', 'success', 8000);
        return;
      }
      const profile = await resolveUserProfile(authData.user, { createIfMissing: true });
      if (!profile || !profile.persisted) {
        throw new Error('Your account was created, but your profile could not be saved. Please contact support.');
      }
      const uploaded = await uploadRegistrationDocuments('customer', authData.user.id);
      applyDocumentPaths(profile, uploaded);
      if (Object.keys(regDocData).length && !Object.keys(uploaded).length) {
        showToast('Your account was created, but the document could not be uploaded. You can add it later.', 'warning', 7000);
      }
      currentUser = profile;
    }
    closeModal('authModal');
    saveSession(currentUser);
    updateAuthUI();
    form.reset();
    regDocData = {};
    vendorUploadedImage = null;
    resetVendorTypePicker();
    resetCustomerTypePicker();
    document.querySelectorAll('.file-preview').forEach(preview => { preview.innerHTML = ''; });
    showToast('Welcome, ' + currentUser.name.split(' ')[0] + '!');
    if (currentUser && currentUser.role === 'customer') {
      await syncCustomerAccountState();
      if (/^#account(?=$|\/|\?)/.test(location.hash)) handleAccountDeepLink();
    } else {
      openAccountDashboard('orders');
    }
    renderProducts();
    renderCategoryChips();
    initPush();
  } catch (e) { showToast(e.message || 'An error occurred', 'danger'); } finally { hideLoading(); }
}

async function handleVendorRegister(e) {
  e.preventDefault();
  if (!vendorRegistrationEnabled()) {
    showToast('New supplier registration is temporarily closed. Please contact support for help.', 'warning', 6000);
    return;
  }
  const form = e.target;
  const email = registrationValue(form, 'email').toLowerCase();
  const password = registrationValue(form, 'password', { trim: false });
  const name = registrationValue(form, 'fullName');
  const phone = registrationValue(form, 'phone');
  if (!email || !password || !name || !phone) { showToast('Please fill in all fields', 'danger'); return; }
  const agreeEl = registrationField(form, 'agreeTerms');
  if (!agreeEl || !agreeEl.checked) { showToast('You must agree to the Terms & Conditions', 'danger'); return; }
  const storeName = registrationValue(form, 'storeName') || name;
  showLoading('Creating account...');
  try {
    if (demoMode) {
      if (findDemoUser(email)) { showToast('Email already registered', 'danger'); return; }
      const hashedPw = await hashPasswordV2(password);
      const user = { email, password: hashedPw, name, role: 'vendor', storeName, phone, createdAt: new Date().toISOString() };
      addDemoUser(user);
      currentUser = { name: storeName, email, role: 'vendor', vendorEmail: email };
    } else {
      const { data: authData, error: authError } = await _supabase.auth.signUp({
        email, password,
        options: {
          data: {
            name, role: 'vendor', storeName, phone,
            vendorType: selectedVendorType || null,
            brela: registrationValue(form, 'brela') || null,
            licence: registrationValue(form, 'licence') || null,
            businessLicense: registrationValue(form, 'licence') || null,
            nationalId: registrationValue(form, 'nationalId') || null,
            tin: registrationValue(form, 'tin') || null,
            bankAccount: registrationValue(form, 'bankAccount') || null,
            photo: vendorUploadedImage || null,
            region: registrationValue(form, 'region') || null,
            lat: registrationValue(form, 'vendorLat') ? parseFloat(registrationValue(form, 'vendorLat')) || null : null,
            lng: registrationValue(form, 'vendorLng') ? parseFloat(registrationValue(form, 'vendorLng')) || null : null
          }
        }
      });
      if (authError) throw new Error(friendlyAuthError(authError));
      if (!authData.session) {
        closeModal('authModal');
        openModal('authModal');
        switchAuthTab('signin');
        showToast('Vendor account created. Check your email to confirm, then sign in.', 'success', 8000);
        return;
      }
      const profile = await resolveUserProfile(authData.user, { createIfMissing: true });
      if (!profile || !profile.persisted) {
        throw new Error('Your account was created, but your vendor profile could not be saved. Please contact support.');
      }
      const uploaded = await uploadRegistrationDocuments('vendor', authData.user.id);
      applyDocumentPaths(profile, uploaded);
      if (Object.keys(regDocData).length && !Object.keys(uploaded).length) {
        showToast('Your vendor account was created, but the documents could not be uploaded. You can add them later.', 'warning', 7000);
      }
      currentUser = profile;
    }
    closeModal('authModal');
    saveSession(currentUser);
    updateAuthUI();
    form.reset();
    regDocData = {};
    vendorUploadedImage = null;
    resetVendorTypePicker();
    resetCustomerTypePicker();
    document.querySelectorAll('.file-preview').forEach(preview => { preview.innerHTML = ''; });
    showToast('Welcome, ' + currentUser.name.split(' ')[0] + '!');
    openVendorDashboard();
    renderProducts();
    renderCategoryChips();
    initPush();
  } catch (e) { showToast(e.message || 'An error occurred', 'danger'); } finally { hideLoading(); }
}

async function handleForgotPassword(e) {
  e.preventDefault();
  const form = e.target;
  const email = form.email.value.trim().toLowerCase();
  if (!email) { showToast('Please enter your email', 'danger'); return; }
  showLoading('Sending reset link...');
  try {
    const { error } = await _supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + window.location.pathname + '#reset-password' });
    if (error) throw error;
    showToast('If this email exists, a password reset link has been sent.', 'success');
    closeModal('forgotPasswordModal');
  } catch (err) {
    showToast('Failed to send reset link: ' + err.message, 'danger');
  } finally { hideLoading(); }
}

async function handleResetPassword(e) {
  e.preventDefault();
  const form = e.target;
  const password = form.password.value;
  const confirm = form.confirm.value;
  if (!password || !confirm) { showToast('Please fill in all fields', 'danger'); return; }
  if (password !== confirm) { showToast('Passwords do not match', 'danger'); return; }
  if (password.length < 8) { showToast('Password must be at least 8 characters', 'danger'); return; }
  showLoading('Updating password...');
  try {
    const { error } = await _supabase.auth.updateUser({ password: password });
    if (error) throw error;
    showToast('Password updated successfully! Please sign in with your new password.', 'success');
    closeModal('resetPasswordModal');
    openModal('authModal');
    switchAuthTab('signin');
  } catch (err) {
    showToast('Failed to update password: ' + err.message, 'danger');
  } finally { hideLoading(); }
}

function resetVendorTypePicker() {
  selectedVendorType = null;
  document.querySelectorAll('.vtype-card').forEach(c => c.classList.remove('selected'));
  const btn = document.getElementById('vendorCategoryNextBtn');
  if (btn) btn.disabled = true;
}

function resetCustomerTypePicker() {
  // placeholder for symmetry
}

function renderCategoryChips() {
  // placeholder
}

function initPush() {
  // placeholder
}

// ============ DASHBOARD NAVIGATION ============
// The admin, vendor, and customer dashboards are dedicated pages. The main
// storefront only links to them; access is re-verified on each page.
function initialsFor(name) {
  return String(name || '?').trim().split(/\s+/).slice(0, 2)
    .map(part => part.charAt(0)).join('').toUpperCase() || '?';
}

function openCustomerDashboard() {
  openAccountDashboard('orders');
}

function openVendorDashboard() {
  window.location.href = '/vendor';
}

function openAdminDashboard() {
  window.location.href = '/admin';
}

// ============ SEARCH & SORT ============
function applySearchTerm(term, options = {}) {
  const search = String(term || '').trim();
  setProductFilters({...activeFilters, search}, {scroll: options.scroll !== false});
}

document.getElementById('headerSearchForm')?.addEventListener('submit', (event) => {
  event.preventDefault();
  const term = document.getElementById('headerSearch')?.value || '';
  applySearchTerm(term);
});

document.getElementById('catalogSearchForm')?.addEventListener('submit', (event) => {
  event.preventDefault();
  const term = document.getElementById('catalogSearch')?.value || '';
  applySearchTerm(term, {scroll: false});
});

document.getElementById('mobileSearchForm')?.addEventListener('submit', (event) => {
  event.preventDefault();
  const term = document.getElementById('mobileSearch')?.value || '';
  closeMobileMenu();
  applySearchTerm(term);
});

document.getElementById('sortSelect')?.addEventListener('change', (event) => {
  currentSort = event.target.value;
  productLimit = PRODUCT_PAGE_SIZE;
  setProductFilters({...activeFilters, sort: currentSort}, {scroll: false});
});

document.getElementById('filterToggle')?.addEventListener('click', () => toggleCatalogFilters());

document.getElementById('filterApply')?.addEventListener('click', () => {
  applyFiltersFromControls({scroll: false});
  toggleCatalogFilters(false);
});

document.getElementById('filterClear')?.addEventListener('click', () => {
  const search = document.getElementById('catalogSearch');
  if (search) search.value = '';
  history.pushState(null, '', '#products');
  applyProductFilters();
  toggleCatalogFilters(false);
});

document.getElementById('filterLocation')?.addEventListener('change', () => {
  applyFiltersFromControls({scroll: false});
});

document.getElementById('filterVerified')?.addEventListener('change', () => {
  applyFiltersFromControls({scroll: false});
});

['filterMin', 'filterMax'].forEach(id => {
  document.getElementById(id)?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      applyFiltersFromControls({scroll: false});
    }
  });
});

// ============ MOBILE MENU ============
function closeMobileMenu() {
  const navLinks = document.getElementById('navLinks');
  const btn = document.getElementById('mobileMenuBtn');
  if (!navLinks) return;
  navLinks.classList.remove('open');
  if (btn) btn.setAttribute('aria-expanded', 'false');
  document.body.classList.remove('menu-open');
}

document.getElementById('mobileMenuBtn')?.addEventListener('click', () => {
  const navLinks = document.getElementById('navLinks');
  const btn = document.getElementById('mobileMenuBtn');
  if (!navLinks) return;
  const header = document.getElementById('header');
  // The panel is absolutely anchored to the sticky header (top: 100%), so it
  // follows the header across scroll states and visible announcement bars.
  // Only cap its height to the space currently visible below the header.
  const headerHeight = header ? header.offsetHeight : 60;
  const headerTop = header ? Math.max(0, Math.round(header.getBoundingClientRect().top)) : 0;
  const headerBottom = Math.max(0, headerHeight + headerTop);
  navLinks.style.maxHeight = `calc(100dvh - ${headerBottom}px)`;
  const isOpen = navLinks.classList.toggle('open');
  btn.setAttribute('aria-expanded', String(isOpen));
  document.body.classList.toggle('menu-open', isOpen);
});

document.querySelectorAll('#navLinks a, #navLinks button').forEach(el => {
  el.addEventListener('click', closeMobileMenu);
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeMobileMenu();
});

window.addEventListener('resize', () => {
  if (window.innerWidth > 900) closeMobileMenu();
});

// ============ ACCOUNT MENU ============
document.getElementById('userMenuBtn')?.addEventListener('click', (e) => {
  e.stopPropagation();
  const menu = document.getElementById('userMenu');
  const btn = document.getElementById('userMenuBtn');
  const isOpen = menu.classList.toggle('open');
  btn.setAttribute('aria-expanded', String(isOpen));
});

// ============ HEADER SCROLL ============
window.addEventListener('scroll', () => {
  const header = document.getElementById('header');
  if (window.scrollY > 20) header.classList.add('scrolled');
  else header.classList.remove('scrolled');
});

// ============ SMOOTH SCROLL ============
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
  anchor.addEventListener('click', function(e) {
    if (e.defaultPrevented) return;
    const href = this.getAttribute('href');
    if (!href || href === '#') return;

    // Strip ?search= / ?category= before using the hash as a selector.
    const selector = href.split('?')[0];
    let target = null;
    try { target = document.querySelector(selector); } catch (err) { target = null; }

    if (target) {
      e.preventDefault();
      target.scrollIntoView({behavior: 'smooth', block: 'start'});
      history.pushState(null, '', href);
    }
  });
});

// ============ INIT ============
document.addEventListener('DOMContentLoaded', () => {
  loadWishlist();
  loadRecentlyViewed();
  populateFilterLocations();
  setCategoryPanel(false);

  const storedLocation = readStoredLocation();
  if (storedLocation) currentLocation = storedLocation;
  updateLocationDisplays();

  const headerSearch = document.getElementById('headerSearch');
  if (headerSearch) headerSearch.value = parseProductFilters().search;

  loadSession();
  updateAuthUI();
  bindAccountEvents();
  applySiteSettings();
  refreshSiteSettings({silent: true});
  initStorefrontRealtime();
  restoreSession().then(handleAccountDeepLink);

  document.addEventListener('click', (event) => {
    if (!categoriesOpen) return;
    if (event.target.closest('#categories')) return;
    if (event.target.closest('#categoryToggle')) return;
    setCategoryPanel(false);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !categoriesOpen) return;
    setCategoryPanel(false);
    document.getElementById('categoryToggle')?.focus();
  });

  _supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT' && currentUser) {
      clearSession();
    }
  });

  applyProductFilters();
  loadProducts();
  populateRegionSelects();

  window.addEventListener('hashchange', () => {
    applyProductFilters();
    handleSupplierHash();
    handleAccountDeepLink();
  });

  document.getElementById('locationBtn')?.addEventListener('click', () => openModal('locationModal'));

  document.getElementById('cartBtn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleCart();
  });

  const recentSection = document.getElementById('recently-viewed');
  if (recentSection) recentSection.hidden = true;
});

// ============ PWA ============
// The service worker only handles same-origin static assets and a branded
// offline fallback; live catalogue and account data always use the network.
function registerJengaNasiServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return;
  navigator.serviceWorker.register('/sw.js', {scope: '/', updateViaCache: 'none'})
    .catch(error => console.warn('Service worker registration failed:', error.message));
}

if (document.readyState === 'complete') {
  registerJengaNasiServiceWorker();
} else {
  window.addEventListener('load', registerJengaNasiServiceWorker);
}