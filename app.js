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
  document.body.style.overflow = modalOpen || wishlistOpen ? 'hidden' : '';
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
  if (!top) return;
  closeModal(top);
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
  } else if (role === 'customer') {
    profile.phone = row.phone || meta.phone || '';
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
      national_id: meta.nationalId || null,
      tin: meta.tin || null,
      bank_account: meta.bankAccount || null,
      photo: meta.photo || null,
      region: meta.region || null,
      lat: Number.isFinite(lat) ? lat : null,
      lng: Number.isFinite(lng) ? lng : null,
      vendor_type: meta.vendorType || null,
      role: 'vendor'
    };
  }
  return {
    id: user.id,
    email,
    name,
    phone: meta.phone || '',
    national_id: meta.nationalId || null,
    tin: meta.tin || null,
    payment_account: meta.paymentAccount || null,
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
    } else {
      // The account no longer exists, so only clear the local token. A global
      // sign-out would call /auth/v1/logout with a dead JWT and return 403.
      await _supabase.auth.signOut({ scope: 'local' });
      clearSession();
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
    customer: { href: '/customer', label: 'My Account' }
  };

  if (currentUser) {
    const destination = dashboard[currentUser.role] || dashboard.customer;
    if (authBtn) authBtn.style.display = 'none';
    if (vendorBtn) vendorBtn.style.display = 'none';
    if (userMenu) userMenu.style.display = 'flex';
    if (userNameEl) userNameEl.textContent = (currentUser.name || 'Account').split(' ')[0];
    const dashBtn = document.getElementById('userDashboardBtn');
    if (dashBtn) dashBtn.textContent = destination.label;
    if (footerDashboardItem && footerDashboardLink) {
      footerDashboardLink.textContent = destination.label;
      footerDashboardLink.href = destination.href;
      footerDashboardItem.hidden = false;
    }
    if (mobileAuthBtn) {
      mobileAuthBtn.textContent = 'My Account';
      mobileAuthBtn.onclick = openAccountDashboard;
      mobileAuthBtn.style.display = 'flex';
    }
    if (mobileVendorBtn) mobileVendorBtn.style.display = 'none';
    if (mobileSignOutBtn) mobileSignOutBtn.style.display = 'flex';
  } else {
    if (authBtn) authBtn.style.removeProperty('display');
    if (vendorBtn) vendorBtn.style.removeProperty('display');
    if (userMenu) userMenu.style.display = 'none';
    if (footerDashboardItem) footerDashboardItem.hidden = true;
    if (mobileAuthBtn) {
      mobileAuthBtn.textContent = 'Sign In';
      mobileAuthBtn.onclick = () => openAuthModal();
      mobileAuthBtn.style.display = 'flex';
    }
    if (mobileVendorBtn) mobileVendorBtn.style.display = 'flex';
    if (mobileSignOutBtn) mobileSignOutBtn.style.display = 'none';
  }
}

function openAccountDashboard() {
  if (!currentUser) { openAuthModal('signin'); return; }
  if (currentUser.suspended) { showToast('This account is suspended. Please contact support.', 'danger'); return; }
  const destination = currentUser.role === 'admin'
    ? '/admin'
    : currentUser.role === 'vendor'
      ? '/vendor'
      : '/customer';
  window.location.href = destination;
}

async function signOutUser() {
  try {
    if (typeof _supabase !== 'undefined') await _supabase.auth.signOut();
  } catch (err) {
    console.warn('Sign out failed:', err);
  }
  sessionStorage.removeItem('sb_session');
  clearSession();
  closeMobileMenu();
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
  document.getElementById('roleCustomer').classList.add('selected');
  selectedAuthRole = 'customer';
  document.getElementById('roleNextBtn').disabled = false;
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
  selectedAuthRole = role;
  document.getElementById('roleCustomer').classList.toggle('selected', role === 'customer');
  document.getElementById('roleVendor').classList.toggle('selected', role === 'vendor');
  document.getElementById('roleNextBtn').disabled = false;
}

function nextAuthStep() {
  if (authStep === 1) {
    if (!selectedAuthRole) return;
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

  if (tab === 'signin') {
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

function openVendorRegistration() {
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
  Array.from(input.files).forEach(file => {
    if (!file.type.startsWith('image/') && file.type !== 'application/pdf') {
      showToast('Only images and PDFs allowed', 'danger');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('File must be under 5MB', 'danger');
      return;
    }
    const item = document.createElement('div');
    item.className = 'file-preview-item';
    if (file.type.startsWith('image/')) {
      const url = URL.createObjectURL(file);
      item.innerHTML = `<img src="${url}" alt="${esc(file.name)}"><button onclick="this.parentElement.remove();">&times;</button>`;
    } else {
      item.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;height:100%;color:var(--slate-500)"><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg></div><small>${esc(file.name)}</small><button onclick="this.parentElement.remove();">&times;</button>`;
    }
    preview.appendChild(item);
  });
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

function saveLocation() {
  const region = document.getElementById('locationRegionSelect').value;
  if (!region) {
    showToast('Please select a region', 'warning');
    return;
  }
  currentLocation = region;
  try { localStorage.setItem(LOCATION_KEY, region); } catch { }
  const headerLocation = document.getElementById('location-text');
  if (headerLocation) headerLocation.textContent = region;
  const mobileLocation = document.getElementById('mobileLocationName');
  if (mobileLocation) mobileLocation.textContent = region;
  const filterLocation = document.getElementById('filterLocation');
  if (filterLocation) filterLocation.value = region;
  closeModal('locationModal');
  activeFilters = {...activeFilters, location: region};
  setProductFilters(activeFilters, {scroll: false});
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
  const button = document.getElementById('wishlistBtn');
  if (button) button.setAttribute('aria-label', `Wishlist, ${count} saved item${count === 1 ? '' : 's'}`);
  const footer = document.getElementById('wishlistFooter');
  if (footer) footer.hidden = count === 0;
  const itemCount = document.getElementById('wishlistItemCount');
  if (itemCount) itemCount.textContent = String(count);
  const plural = document.getElementById('wishlistItemPlural');
  if (plural) plural.textContent = count === 1 ? '' : 's';
}

function toggleWishlist(productId, trigger) {
  const id = String(productId);
  const product = allProducts.find(item => String(item.id) === id);
  const wasSaved = isWishlisted(id);
  wishlist = wasSaved ? wishlist.filter(item => item !== id) : [...wishlist, id];
  saveWishlist();
  renderWishlistDrawer();
  if (trigger) {
    trigger.classList.toggle('is-saved', !wasSaved);
    trigger.setAttribute('aria-pressed', String(!wasSaved));
    trigger.setAttribute('aria-label', `${wasSaved ? 'Save' : 'Remove'} ${product?.name || 'product'} ${wasSaved ? 'to' : 'from'} wishlist`);
  }
  showToast(wasSaved ? 'Removed from wishlist' : 'Saved to wishlist', wasSaved ? 'info' : 'success');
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
  requestAnimationFrame(() => {
    overlay.classList.add('is-open');
    overlay.querySelector('.modal-close')?.focus({preventScroll: true});
  });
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
  updateCalculator();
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
  if (label) label.textContent = categoriesOpen ? 'Hide categories' : 'Browse categories';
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
    openAccountDashboard();
    renderProducts();
    renderCategoryChips();
    initPush();
  } catch (e) { showToast(e.message || 'An error occurred', 'danger'); } finally { hideLoading(); }
}

async function handleCustomerRegister(e) {
  e.preventDefault();
  const form = e.target;
  const email = form.email.value.trim().toLowerCase();
  const password = form.password.value;
  const name = form.name.value.trim();
  const phone = form.phone.value.trim();
  if (!email || !password || !name || !phone) { showToast('Please fill in all fields', 'danger'); return; }
  if (!form.agreeTerms?.checked) { showToast('You must agree to the Terms & Conditions', 'danger'); return; }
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
            nationalId: form.nationalId?.value?.trim() || null,
            tin: form.tin?.value?.trim() || null,
            paymentAccount: form.paymentAccount?.value?.trim() || null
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
    document.querySelectorAll('[id^=reg][id$=Preview]').forEach(img => img.style.display = 'none');
    showToast('Welcome, ' + currentUser.name.split(' ')[0] + '!');
    openCustomerDashboard();
    renderProducts();
    renderCategoryChips();
    initPush();
  } catch (e) { showToast(e.message || 'An error occurred', 'danger'); } finally { hideLoading(); }
}

async function handleVendorRegister(e) {
  e.preventDefault();
  const form = e.target;
  const email = form.email.value.trim().toLowerCase();
  const password = form.password.value;
  const name = form.fullName.value.trim();
  const phone = form.phone.value.trim();
  if (!email || !password || !name || !phone) { showToast('Please fill in all fields', 'danger'); return; }
  const agreeEl = form.agreeTerms;
  if (!agreeEl || !agreeEl.checked) { showToast('You must agree to the Terms & Conditions', 'danger'); return; }
  const storeName = form.storeName.value.trim() || name;
  showLoading('Creating account...');
  try {
    if (demoMode) {
      if (findDemoUser(email)) { showToast('Email already registered', 'danger'); return; }
      const hashedPw = await hashPasswordV2(password);
      const user = { email, password: await hashPasswordV2(password), name, role: 'vendor', storeName, phone, createdAt: new Date().toISOString() };
      addDemoUser(user);
      currentUser = { name: storeName, email, role: 'vendor', vendorEmail: email };
    } else {
      const { data: authData, error: authError } = await _supabase.auth.signUp({
        email, password,
        options: {
          data: {
            name, role: 'vendor', storeName, phone,
            vendorType: selectedVendorType || null,
            brela: form.brela?.value?.trim() || null,
            licence: form.licence?.value?.trim() || null,
            nationalId: form.vendorNationalId?.value?.trim() || null,
            tin: form.vendorTin?.value?.trim() || null,
            bankAccount: form.vendorBank?.value?.trim() || null,
            photo: vendorUploadedImage || null,
            region: form.region?.value?.trim() || null,
            lat: form.vendorLat?.value ? parseFloat(form.vendorLat.value) || null : null,
            lng: form.vendorLng?.value ? parseFloat(form.vendorLng.value) || null : null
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
    document.querySelectorAll('[id^=reg][id$=Preview]').forEach(img => img.style.display = 'none');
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

// ============ BUILD CALCULATOR ============
const CALC_FALLBACK_RATES = {
  cement: {rate: 18500, rateUnit: 'bag', source: 'Market benchmark'},
  sand: {rate: 45000, rateUnit: 'tonne', source: 'Market benchmark'},
  aggregate: {rate: 60000, rateUnit: 'tonne', source: 'Market benchmark'},
  steel: {rate: 3000, rateUnit: 'kg', source: 'Market benchmark'},
  blocks: {rate: 3200, rateUnit: 'piece', source: 'Market benchmark'}
};

const CALC_ITEM_META = {
  cement: {label: 'Cement', icon: 'C', shop: 'cement', qtyUnit: 'bags'},
  sand: {label: 'Sand', icon: 'S', shop: 'sand', qtyUnit: 't'},
  aggregate: {label: 'Aggregate', icon: 'A', shop: 'stone', qtyUnit: 't'},
  steel: {label: 'Reinforcement steel', icon: 'R', shop: 'rebar', qtyUnit: 'kg'},
  blocks: {label: 'Concrete blocks', icon: 'B', shop: 'blocks', qtyUnit: 'pcs'}
};

let calcProject = 'slab';
let calcUpdateTimer = null;

function calcReadNumber(id) {
  const input = document.getElementById(id);
  if (!input) return NaN;
  return Number(input.value);
}

function calcWasteFactor() {
  const waste = Number(document.getElementById('calcWaste')?.value || 0);
  return 1 + (Number.isFinite(waste) ? waste : 0) / 100;
}

function calcWastePercent() {
  return Math.round((calcWasteFactor() - 1) * 100);
}

function calcFormatNumber(value, decimals = 1) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '0';
  return new Intl.NumberFormat('en-TZ', {maximumFractionDigits: decimals}).format(number);
}

function calcLiveRate(kind) {
  if (!Array.isArray(allProducts) || !allProducts.length) return null;
  const products = allProducts.filter(product => {
    const price = Number(product.price);
    const stock = product.stock;
    return Number.isFinite(price) && price > 0 && (stock === undefined || stock === null || Number(stock) > 0);
  });
  const unitOf = product => String(product.unit || '').toLowerCase();
  const priceOf = product => Number(product.price);
  let best = null;

  const consider = (product, rate, rateUnit) => {
    if (!Number.isFinite(rate) || rate <= 0) return;
    if (!best || rate < best.rate) {
      best = {
        rate,
        rateUnit,
        source: String(product.vendor || product.brand || 'Live listing').trim()
      };
    }
  };

  if (kind === 'cement') {
    products
      .filter(product => String(product.category || '').toLowerCase() === 'cement' && /bag/.test(unitOf(product)))
      .forEach(product => consider(product, priceOf(product), 'bag'));
  } else if (kind === 'blocks') {
    products
      .filter(product => /block|brick/i.test(product.name || '') && /piece|pc|unit/i.test(unitOf(product)))
      .forEach(product => consider(product, priceOf(product), 'piece'));
  } else if (kind === 'steel') {
    products
      .filter(product => /rebar|reinforcement|steel rod|steel bar/i.test(product.name || '') && !/pipe|sheet|mesh/i.test(product.name || ''))
      .forEach(product => {
        const unit = unitOf(product);
        if (/kg/.test(unit)) {
          consider(product, priceOf(product), 'kg');
        } else if (/ton/.test(unit)) {
          consider(product, priceOf(product) / 1000, 'kg');
        } else if (/piece|bar|length|unit/.test(unit)) {
          const diameter = Number(String(product.name || '').match(/(\d+(?:\.\d+)?)\s*mm/i)?.[1]) || 12;
          const kgPerBar = (diameter * diameter / 162) * 12;
          consider(product, priceOf(product) / kgPerBar, 'kg');
        }
      });
  } else if (kind === 'sand') {
    products
      .filter(product => /sand/i.test(product.name || ''))
      .forEach(product => {
        const unit = unitOf(product);
        if (/ton/.test(unit)) consider(product, priceOf(product), 'tonne');
        else if (/m3|m³|cubic/.test(unit)) consider(product, priceOf(product) / 1.6, 'tonne');
        else if (/bag/.test(unit)) consider(product, priceOf(product) * 20, 'tonne');
      });
  } else if (kind === 'aggregate') {
    products
      .filter(product => /aggregate|gravel|crushed|ballast/i.test(product.name || ''))
      .forEach(product => {
        const unit = unitOf(product);
        if (/ton/.test(unit)) consider(product, priceOf(product), 'tonne');
        else if (/m3|m³|cubic/.test(unit)) consider(product, priceOf(product) / 1.5, 'tonne');
        else if (/bag/.test(unit)) consider(product, priceOf(product) * 20, 'tonne');
      });
  }

  return best;
}

function calcRates() {
  const rates = {};
  Object.keys(CALC_FALLBACK_RATES).forEach(kind => {
    const live = calcLiveRate(kind);
    rates[kind] = live ? {...live, live: true} : {...CALC_FALLBACK_RATES[kind], live: false};
  });
  return rates;
}

function calcItem(key, quantity, rates) {
  const meta = CALC_ITEM_META[key];
  return {
    key,
    label: meta.label,
    icon: meta.icon,
    shop: meta.shop,
    qtyUnit: meta.qtyUnit,
    quantity,
    rate: rates[key].rate,
    rateUnit: rates[key].rateUnit,
    live: rates[key].live,
    source: rates[key].source
  };
}

function calcConcrete() {
  const length = calcReadNumber('calcSlabLength');
  const width = calcReadNumber('calcSlabWidth');
  const thickness = calcReadNumber('calcSlabThickness');
  if (![length, width, thickness].every(value => Number.isFinite(value) && value > 0)) return null;

  const mix = document.getElementById('calcSlabMix')?.value || '1:2:4';
  const ratio = mix === '1:1.5:3' ? [1, 1.5, 3] : [1, 2, 4];
  const ratioSum = ratio.reduce((sum, value) => sum + value, 0);
  const waste = calcWasteFactor();
  const wetVolume = length * width * (thickness / 100);
  const dryVolume = wetVolume * 1.54;
  const rates = calcRates();

  const cementBags = Math.ceil((dryVolume * ratio[0] / ratioSum) * 1440 / 50 * waste);
  const sandTonnes = Math.ceil((dryVolume * ratio[1] / ratioSum) * 1.6 * waste * 10) / 10;
  const aggregateTonnes = Math.ceil((dryVolume * ratio[2] / ratioSum) * 1.5 * waste * 10) / 10;
  const steelKg = document.getElementById('calcSlabSteel')?.checked
    ? Math.ceil(wetVolume * 80 * waste)
    : 0;

  const items = [
    calcItem('cement', cementBags, rates),
    calcItem('sand', sandTonnes, rates),
    calcItem('aggregate', aggregateTonnes, rates)
  ];
  if (steelKg > 0) items.push(calcItem('steel', steelKg, rates));

  return {
    title: 'Concrete slab estimate',
    summary: `${calcFormatNumber(length)}m × ${calcFormatNumber(width)}m × ${calcFormatNumber(thickness)}cm · ${mix === '1:1.5:3' ? 'C25' : 'C20'} mix`,
    items
  };
}

function calcWall() {
  const length = calcReadNumber('calcWallLength');
  const height = calcReadNumber('calcWallHeight');
  if (![length, height].every(value => Number.isFinite(value) && value > 0)) return null;

  const blockValue = document.getElementById('calcWallBlock')?.value || '400x200x200';
  const [blockLength, blockHeight, blockWidth] = blockValue.split('x').map(Number);
  const withPlaster = Boolean(document.getElementById('calcWallPlaster')?.checked);
  const waste = calcWasteFactor();
  const rates = calcRates();
  const wallArea = length * height;
  const blockArea = ((blockLength + 10) / 1000) * ((blockHeight + 10) / 1000);
  const blocks = Math.ceil(wallArea / blockArea * waste);

  const wallMortarWet = wallArea * (blockWidth / 1000) * 0.06;
  const plasterWet = withPlaster ? wallArea * 2 * 0.015 : 0;
  const wallMortarDry = wallMortarWet * 1.33;
  const plasterDry = plasterWet * 1.33;
  const cementVolume = wallMortarDry * (1 / 6) + plasterDry * (1 / 5);
  const sandVolume = wallMortarDry * (5 / 6) + plasterDry * (4 / 5);
  const cementBags = Math.ceil(cementVolume * 1440 / 50 * waste);
  const sandTonnes = Math.ceil(sandVolume * 1.6 * waste * 10) / 10;

  return {
    title: 'Block wall estimate',
    summary: `${calcFormatNumber(length)}m × ${calcFormatNumber(height)}m wall · ${blockWidth === 150 ? '4 inch' : '6 inch'} blocks${withPlaster ? ' · plaster both sides' : ''}`,
    items: [
      calcItem('blocks', blocks, rates),
      calcItem('cement', cementBags, rates),
      calcItem('sand', sandTonnes, rates)
    ]
  };
}

function calcPlaster() {
  const area = calcReadNumber('calcPlasterArea');
  const thickness = calcReadNumber('calcPlasterThickness');
  if (![area, thickness].every(value => Number.isFinite(value) && value > 0)) return null;

  const mix = document.getElementById('calcPlasterMix')?.value || '1:4';
  const ratio = mix === '1:6' ? [1, 6] : [1, 4];
  const ratioSum = ratio.reduce((sum, value) => sum + value, 0);
  const waste = calcWasteFactor();
  const rates = calcRates();
  const wetVolume = area * (thickness / 1000);
  const dryVolume = wetVolume * 1.33;
  const cementBags = Math.ceil((dryVolume * ratio[0] / ratioSum) * 1440 / 50 * waste);
  const sandTonnes = Math.ceil((dryVolume * ratio[1] / ratioSum) * 1.6 * waste * 10) / 10;

  return {
    title: 'Plaster estimate',
    summary: `${calcFormatNumber(area)}m² · ${calcFormatNumber(thickness)}mm thick · ${mix} mix`,
    items: [
      calcItem('cement', cementBags, rates),
      calcItem('sand', sandTonnes, rates)
    ]
  };
}

function calcEmptyHtml(message) {
  return `<div class="calc-result-empty">
      <span class="calc-result-empty-icon" aria-hidden="true"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="8" y1="11" x2="8" y2="11"/><line x1="12" y1="11" x2="12" y2="11"/><line x1="16" y1="11" x2="16" y2="11"/><line x1="8" y1="15" x2="8" y2="15"/><line x1="12" y1="15" x2="12" y2="15"/><line x1="16" y1="15" x2="16" y2="15"/><line x1="8" y1="19" x2="12" y2="19"/></svg></span>
      <h3>Your estimate appears here</h3>
      <p>${esc(message)}</p>
    </div>`;
}

function renderCalculator() {
  const target = document.getElementById('calcResult');
  if (!target) return;

  const result = calcProject === 'slab'
    ? calcConcrete()
    : calcProject === 'wall'
      ? calcWall()
      : calcPlaster();

  if (!result) {
    target.innerHTML = calcEmptyHtml('Enter valid dimensions to see your estimate.');
    return;
  }

  const liveCount = result.items.filter(item => item.live).length;
  const total = result.items.reduce((sum, item) => sum + item.quantity * item.rate, 0);
  const liveNote = liveCount
    ? `${liveCount} of ${result.items.length} rates from live listings`
    : 'Typical market rates';

  target.innerHTML = `
    <div class="calc-result-head">
      <div>
        <p class="calc-result-kicker">Your estimate</p>
        <h3>${esc(result.title)}</h3>
        <p>${esc(result.summary)}</p>
      </div>
      <span class="calc-rate-pill">${liveCount ? `${liveCount} live rate${liveCount === 1 ? '' : 's'}` : 'Benchmark rates'}</span>
    </div>
    <div class="calc-total">
      <span>Estimated material cost</span>
      <strong>${formatPrice(Math.round(total / 1000) * 1000)}</strong>
      <small>${esc(liveNote)} · delivery and labour excluded</small>
    </div>
    <ul class="calc-breakdown">
      ${result.items.map(item => `
        <li data-calc-key="${esc(item.key)}">
          <div class="calc-item-main">
            <span class="calc-item-icon" aria-hidden="true">${esc(item.icon)}</span>
            <div>
              <strong>${esc(item.label)}</strong>
              <small>${formatPrice(Math.round(item.rate))}/${esc(item.rateUnit)} · ${esc(item.source)}</small>
            </div>
          </div>
          <div class="calc-item-side">
            <strong>${calcFormatNumber(item.quantity)} ${esc(item.qtyUnit)}</strong>
            <button type="button" class="calc-shop" onclick="shopCalculatorMaterial('${esc(item.shop)}')" aria-label="Shop ${esc(item.label)} on JengaNasi">Shop</button>
          </div>
        </li>`).join('')}
    </ul>
    <p class="calc-assumption">Includes a ${calcWastePercent()}% waste allowance. Quantities use standard mix ratios; confirm with your site engineer before ordering.</p>`;
}

function updateCalculator() {
  const form = document.getElementById('calculatorForm');
  if (!form) return;
  const active = form.querySelector(`[data-calc-fields="${calcProject}"]`);
  if (!active) return;
  const invalid = [...active.querySelectorAll('input, select')].some(control => !control.checkValidity());
  if (invalid) {
    const target = document.getElementById('calcResult');
    if (target) target.innerHTML = calcEmptyHtml('Enter valid dimensions to see your estimate.');
    return;
  }
  renderCalculator();
}

function setCalculatorProject(project) {
  if (!['slab', 'wall', 'plaster'].includes(project)) return;
  calcProject = project;
  document.querySelectorAll('[data-calc-project]').forEach(button => {
    const active = button.dataset.calcProject === project;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  document.querySelectorAll('[data-calc-fields]').forEach(group => {
    const active = group.dataset.calcFields === project;
    group.hidden = !active;
    group.querySelectorAll('input, select').forEach(control => {
      control.disabled = !active;
    });
  });
  updateCalculator();
}

function shopCalculatorMaterial(term) {
  if (!term) return;
  setProductFilters({search: term}, {scroll: true});
}

function initCalculator() {
  const form = document.getElementById('calculatorForm');
  if (!form || form.dataset.calcReady === '1') return;
  form.dataset.calcReady = '1';

  form.querySelectorAll('[data-calc-project]').forEach(button => {
    button.addEventListener('click', () => setCalculatorProject(button.dataset.calcProject));
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    const active = form.querySelector(`[data-calc-fields="${calcProject}"]`);
    const invalid = active && [...active.querySelectorAll('input')].some(input => !input.checkValidity());
    if (invalid) {
      const target = document.getElementById('calcResult');
      if (target) target.innerHTML = calcEmptyHtml('Enter valid dimensions to see your estimate.');
      form.reportValidity();
      return;
    }
    updateCalculator();
    if (window.innerWidth <= 980) {
      document.getElementById('calcResult')?.scrollIntoView({behavior: 'smooth', block: 'nearest'});
    }
  });

  form.addEventListener('change', () => {
    clearTimeout(calcUpdateTimer);
    calcUpdateTimer = setTimeout(updateCalculator, 80);
  });

  setCalculatorProject('slab');
}

// ============ DASHBOARD NAVIGATION ============
// The admin, vendor, and customer dashboards are dedicated pages. The main
// storefront only links to them; access is re-verified on each page.
function initialsFor(name) {
  return String(name || '?').trim().split(/\s+/).slice(0, 2)
    .map(part => part.charAt(0)).join('').toUpperCase() || '?';
}

function openCustomerDashboard() {
  window.location.href = '/customer';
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
  setCategoryPanel(true);

  try {
    const savedLocation = localStorage.getItem(LOCATION_KEY);
    if (savedLocation) currentLocation = savedLocation;
  } catch { }

  const headerLocation = document.getElementById('location-text');
  if (headerLocation) headerLocation.textContent = currentLocation;
  const mobileLocation = document.getElementById('mobileLocationName');
  if (mobileLocation) mobileLocation.textContent = currentLocation;
  const headerSearch = document.getElementById('headerSearch');
  if (headerSearch) headerSearch.value = parseProductFilters().search;

  loadSession();
  updateAuthUI();
  restoreSession();

  document.addEventListener('click', (event) => {
    if (!categoriesOpen) return;
    if (event.target.closest('#categories')) return;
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

  initCalculator();
  applyProductFilters();
  loadProducts();
  populateRegionSelects();

  window.addEventListener('hashchange', () => {
    applyProductFilters();
    handleSupplierHash();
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