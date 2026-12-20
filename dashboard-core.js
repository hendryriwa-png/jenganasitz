/* ============================================================
   JengaNasi Dashboard Core
   Shared Supabase session handling, role guard, shell controls,
   and rendering helpers for the admin, vendor, and customer
   dashboard pages.
   ============================================================ */

(function (global) {
  'use strict';

  const SUPABASE_URL = 'https://wpspoxilxzdjbjdzzici.supabase.co';
  const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Indwc3BveGlseHpkamJqZHp6aWNpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODk0NzkxNTEsImV4cCI6MjEwNTA1NTE1MX0.2GMLPDw_tTEZIob_LjZ040FHcgJMr9r0HmVWwztrBis';
  const CACHE_KEY = 'jenganasi_user';

  const DEFAULT_SETTINGS = {
    site_name: 'JengaNasi',
    tagline: 'Build smarter. Buy better.',
    support_email: 'info@jenganasi.co.tz',
    support_phone: '+255 684 595 822',
    default_location: 'Dar es Salaam',
    announcement_active: false,
    announcement_text: '',
    customer_registration_enabled: true,
    vendor_registration_enabled: true
  };

  const ROLE_META = {
    admin: {
      label: 'Administrator',
      roleLabel: 'Admin',
      workspace: 'Admin workspace',
      title: 'Admin Console',
      audience: 'administrator',
      destination: 'the admin console',
      gateTitle: 'Run the marketplace with confidence.',
      gateText: 'Verify vendors, monitor orders, and keep Tanzania\'s construction marketplace moving.',
      points: ['Verify new vendor stores', 'Monitor orders across every vendor', 'Keep the catalogue accurate']
    },
    vendor: {
      label: 'Vendor',
      roleLabel: 'Vendor',
      workspace: 'Vendor workspace',
      title: 'Vendor Dashboard',
      audience: 'vendor',
      destination: 'your vendor dashboard',
      gateTitle: 'Grow your store, one order at a time.',
      gateText: 'Manage your catalogue, confirm incoming orders, and keep your storefront details current.',
      points: ['Manage your product catalogue', 'Confirm and fulfil customer orders', 'Update your public store profile']
    },
    customer: {
      label: 'Customer',
      roleLabel: 'Customer',
      workspace: 'Customer account',
      title: 'My Account',
      audience: 'customer',
      destination: 'your account',
      gateTitle: 'Everything you ordered, in one place.',
      gateText: 'Track your orders, review delivery details, and keep your contact information up to date.',
      points: ['Track every order and shipment', 'Review delivery and payment details', 'Keep your contact details current']
    }
  };

  const REGIONS = [
    'Arusha', 'Dar es Salaam', 'Dodoma', 'Geita', 'Iringa', 'Kagera', 'Katavi',
    'Kigoma', 'Kilimanjaro', 'Lindi', 'Manyara', 'Mara', 'Mbeya', 'Morogoro',
    'Mtwara', 'Mwanza', 'Njombe', 'Pemba North', 'Pemba South', 'Pwani',
    'Rukwa', 'Ruvuma', 'Shinyanga', 'Simiyu', 'Singida', 'Songwe', 'Tabora',
    'Tanga', 'Zanzibar Central/South', 'Zanzibar North', 'Zanzibar Urban/West'
  ];

  const CATEGORIES = [
    { id: 'cement', name: 'Cement & Concrete' },
    { id: 'steel', name: 'Steel & Rebar' },
    { id: 'roofing', name: 'Roofing Sheets' },
    { id: 'tiles', name: 'Tiles & Flooring' },
    { id: 'paint', name: 'Paint & Finishes' },
    { id: 'plumbing', name: 'Plumbing & Pipes' },
    { id: 'electrical', name: 'Electrical' },
    { id: 'tools', name: 'Tools & Equipment' },
    { id: 'timber', name: 'Timber & Lumber' },
    { id: 'aggregates', name: 'Sand & Aggregates' },
    { id: 'sanitary', name: 'Sanitary Ware' },
    { id: 'hardware', name: 'Hardware & Fasteners' }
  ];

  const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

  const ICONS = {
    users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    vendors: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9l1.5-4.5h15L21 9"/><path d="M4 9v11h16V9"/><path d="M9 20v-6h6v6"/><path d="M3 9h18"/></svg>',
    products: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><path d="M3.3 7 12 12l8.7-5"/><path d="M12 22V12"/></svg>',
    orders: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
    revenue: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6 12h.01M18 12h.01"/></svg>',
    money: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    store: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9l1.5-4.5h15L21 9"/><path d="M4 9v11h16V9"/><path d="M9 20v-6h6v6"/><path d="M3 9h18"/></svg>',
    user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
    box: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><path d="M3.3 7 12 12l8.7-5"/><path d="M12 22V12"/></svg>',
    cart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>',
    truck: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="1" y="3" width="15" height="13"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
    shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>',
    settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>',
    logout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>'
  };

  const client = global.supabase
    ? global.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;

  const state = {
    role: null,
    user: null,
    ready: false,
    booted: false,
    onReady: null,
    onSync: null,
    gateStatus: null,
    lastFocused: null
  };

  const $ = (selector, root) => (root || document).querySelector(selector);
  const $$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, character => ESC_MAP[character]);
  }

  const INLINE_IMAGE = /^data:image\/(?:png|jpe?g|webp|gif);base64,[a-z0-9+/=\s]+$/i;

  function isInlineImage(value) {
    return INLINE_IMAGE.test(String(value || '').trim());
  }

  function safeUrl(value) {
    if (!value) return '';
    const raw = String(value).trim();
    if (isInlineImage(raw)) return raw;
    try {
      const url = new URL(raw, location.origin);
      return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
    } catch (error) {
      return '';
    }
  }

  function dataUrlToBlob(dataUrl) {
    const parts = String(dataUrl || '').split(',');
    const mime = (parts[0].match(/data:([^;]+)/) || [])[1] || 'image/jpeg';
    const binary = atob(parts[1] || '');
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return new Blob([bytes], { type: mime });
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('This image could not be read. Try another file.'));
      reader.readAsDataURL(file);
    });
  }

  function loadImageElement(source) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.decoding = 'async';
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('This image could not be read. Try another file.'));
      image.src = source;
    });
  }

  // Decode without URL.createObjectURL so uploads keep working even when a
  // content-security policy (or an old cached one) blocks blob: images.
  async function decodeImage(file) {
    if (typeof createImageBitmap === 'function') {
      try {
        return await createImageBitmap(file);
      } catch (error) {
        // Fall through to the data URL reader.
      }
    }
    const dataUrl = await readFileAsDataUrl(file);
    if (!dataUrl) throw new Error('This image could not be read. Try another file.');
    return loadImageElement(dataUrl);
  }

  async function compressImage(file, options) {
    const settings = Object.assign({
      maxWidth: 1200,
      maxHeight: 1200,
      quality: 0.76,
      maxBytes: 15 * 1024 * 1024,
      maxChars: 480000
    }, options || {});

    if (!file || !/^image\//i.test(String(file.type || ''))) {
      throw new Error('Choose an image file (JPG, PNG, WebP, or GIF).');
    }
    if (file.size > settings.maxBytes) {
      throw new Error('That image is too large. Choose a file under 15 MB.');
    }

    const source = await decodeImage(file);
    try {
      const width = source.naturalWidth || source.width;
      const height = source.naturalHeight || source.height;
      if (!width || !height) throw new Error('This image could not be read.');

      let targetWidth = Math.max(1, Math.round(width * Math.min(1, settings.maxWidth / width, settings.maxHeight / height)));
      let targetHeight = Math.max(1, Math.round(height * Math.min(1, settings.maxWidth / width, settings.maxHeight / height)));
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Image processing is not available in this browser.');

      let dataUrl = '';
      let quality = settings.quality;

      // Shrink dimensions as well as quality when a tight size cap is
      // requested (for example the inline avatar fallback).
      for (let attempt = 0; attempt < 8; attempt += 1) {
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, targetWidth, targetHeight);
        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = 'high';
        context.drawImage(source, 0, 0, targetWidth, targetHeight);

        quality = settings.quality;
        dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > settings.maxChars && quality > 0.5) {
          quality -= 0.08;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        if (dataUrl.length <= settings.maxChars || targetWidth <= 48 || targetHeight <= 48) break;
        targetWidth = Math.max(48, Math.round(targetWidth * 0.78));
        targetHeight = Math.max(48, Math.round(targetHeight * 0.78));
      }

      // Guarantee the inline ceiling even for very detailed photos: some
      // catalogue tables still index the image column, so an oversized
      // fallback would fail the whole save.
      if (dataUrl.length > settings.maxChars) {
        targetWidth = 48;
        targetHeight = 48;
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, targetWidth, targetHeight);
        context.drawImage(source, 0, 0, targetWidth, targetHeight);
        dataUrl = canvas.toDataURL('image/jpeg', 0.32);
      }

      return {
        dataUrl,
        width: targetWidth,
        height: targetHeight,
        bytes: Math.round(Math.max(0, dataUrl.length - 23) * 0.75),
        name: file.name || 'image.jpg'
      };
    } finally {
      if (source && typeof source.close === 'function') source.close();
    }
  }

  const UPLOAD_RETRY_MS = 5 * 60 * 1000;
  const INLINE_FALLBACK = {
    avatars: { width: 128, quality: 0.42, chars: 2200 },
    products: { width: 192, quality: 0.45, chars: 2200 },
    stores: { width: 192, quality: 0.6, chars: 14000 },
    site: { width: 192, quality: 0.45, chars: 2200 },
    media: { width: 160, quality: 0.45, chars: 2200 }
  };
  const uploadAvailability = { server: null, storage: null, retryAt: 0 };

  function resetUploadAvailabilityIfNeeded() {
    if (uploadAvailability.retryAt && Date.now() >= uploadAvailability.retryAt) {
      uploadAvailability.server = null;
      uploadAvailability.storage = null;
      uploadAvailability.retryAt = 0;
    }
  }

  function markUploadUnavailable(kind) {
    uploadAvailability[kind] = false;
    if (uploadAvailability.server === false && uploadAvailability.storage === false) {
      uploadAvailability.retryAt = Date.now() + UPLOAD_RETRY_MS;
    }
  }

  function uploadRejection(message) {
    const error = new Error(message || 'The image could not be uploaded.');
    error.uploadRejected = true;
    return error;
  }

  async function uploadImage(file, options) {
    const settings = Object.assign({
      folder: 'media',
      maxWidth: 1200,
      maxHeight: 1200,
      quality: 0.76
    }, options || {});

    const compressed = await compressImage(file, settings);
    const folder = String(settings.folder || 'media').replace(/[^a-z0-9-]/gi, '').slice(0, 40) || 'media';
    const fallback = INLINE_FALLBACK[folder] || INLINE_FALLBACK.media;
    let publicUrl = compressed.dataUrl;
    let storagePath = '';
    let stored = false;

    resetUploadAvailabilityIfNeeded();

    if (client) {
      let session = null;
      try {
        const { data } = await client.auth.getSession();
        session = data && data.session ? data.session : null;
      } catch (error) {
        session = null;
      }

      const userId = (state.user && state.user.id) || (session && session.user && session.user.id) || '';
      const token = session && session.access_token;

      if (userId) {
        // 1. Direct Supabase Storage is preferred. The bucket is public for
        //    reads, and the policies scope writes to the user's own folder.
        if (uploadAvailability.storage !== false) {
          try {
            const path = `${userId}/${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 9)}.jpg`;
            const { error } = await client.storage
              .from('site-media')
              .upload(path, dataUrlToBlob(compressed.dataUrl), {
                contentType: 'image/jpeg',
                cacheControl: '31536000',
                upsert: false
              });
            if (error) throw error;
            const { data } = client.storage.from('site-media').getPublicUrl(path);
            if (!data || !data.publicUrl) throw new Error('The image URL could not be created.');
            publicUrl = data.publicUrl;
            storagePath = path;
            stored = true;
            uploadAvailability.storage = true;
          } catch (error) {
            markUploadUnavailable('storage');
          }
        }

        // 2. The server endpoint is the fallback when Storage policies are
        //    not available yet. The service key stays on the server.
        if (!stored && token && uploadAvailability.server !== false) {
          try {
            const response = await fetch('/api/upload', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`
              },
              body: JSON.stringify({ image: compressed.dataUrl, folder })
            });
            if (response.ok) {
              const payload = await response.json();
              if (payload && payload.url) {
                publicUrl = payload.url;
                storagePath = payload.path || '';
                stored = true;
                uploadAvailability.server = true;
              }
            } else if (response.status === 400 || response.status === 413) {
              let message = 'The image could not be uploaded.';
              try {
                const payload = await response.json();
                if (payload && payload.error) message = payload.error;
              } catch (error) {
                // Keep the generic message.
              }
              throw uploadRejection(message);
            } else if (response.status === 404 || response.status === 503) {
              markUploadUnavailable('server');
            } else if (response.status === 401) {
              // The endpoint exists; the session simply needs to be refreshed.
              uploadAvailability.server = true;
            }
          } catch (error) {
            if (error && error.uploadRejected) throw error;
            markUploadUnavailable('server');
          }
        }
      }
    }

    // 3. Inline fallback. It keeps uploads working on day one and is sized
    //    per folder so catalogue rows and auth metadata stay reasonable.
    if (!stored) {
      try {
        const compact = await compressImage(file, {
          maxWidth: Number(settings.fallbackMaxWidth) || fallback.width,
          maxHeight: Number(settings.fallbackMaxHeight) || Number(settings.fallbackMaxWidth) || fallback.width,
          quality: Number(settings.fallbackQuality) || fallback.quality,
          maxChars: Number(settings.fallbackMaxChars) || fallback.chars
        });
        publicUrl = compact.dataUrl;
      } catch (error) {
        // The already-compressed image is still a valid fallback.
      }
    }

    return {
      url: publicUrl,
      path: storagePath,
      inline: !stored,
      width: compressed.width,
      height: compressed.height,
      bytes: compressed.bytes,
      name: compressed.name
    };
  }

  async function deleteUploadedImage(path) {
    if (!client || !state.user || !path) return false;
    if (!String(path).startsWith(`${state.user.id}/`)) return false;
    try {
      const { error } = await client.storage.from('site-media').remove([path]);
      return !error;
    } catch (error) {
      return false;
    }
  }

  function formatPrice(amount) {
    return new Intl.NumberFormat('sw-TZ', {
      style: 'currency',
      currency: 'TZS',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(Number(amount) || 0);
  }

  function compactMoney(amount) {
    const value = Number(amount) || 0;
    if (Math.abs(value) >= 1000000000) return 'TZS ' + (value / 1000000000).toFixed(1) + 'B';
    if (Math.abs(value) >= 1000000) return 'TZS ' + (value / 1000000).toFixed(1) + 'M';
    if (Math.abs(value) >= 1000) return 'TZS ' + (value / 1000).toFixed(1) + 'K';
    return formatPrice(value);
  }

  function formatDate(value) {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? '—'
      : date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function formatDateTime(value) {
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

  function initials(value) {
    const parts = String(value || '?').trim().split(/\s+/).filter(Boolean).slice(0, 2);
    return parts.map(part => part.charAt(0)).join('').toUpperCase() || '?';
  }

  function plural(count, singular, pluralForm) {
    return Number(count) === 1 ? singular : (pluralForm || singular + 's');
  }

  function categoryLabel(categoryId) {
    const category = CATEGORIES.find(item => item.id === String(categoryId || '').toLowerCase());
    return category ? category.name : (categoryId || 'Materials');
  }

  function vendorTypeLabel(value) {
    const labels = {
      retail: 'Retail seller',
      wholesale: 'Wholesaler',
      company: 'Company / enterprise',
      agent: 'Agent / supplier',
      manufacturing: 'Manufacturing'
    };
    return labels[String(value || '').toLowerCase()] || 'Verified vendor';
  }

  function statusTone(status) {
    const raw = String(status || '').toLowerCase();
    if (['delivered', 'completed', 'paid', 'approved', 'active', 'verified', 'settled'].includes(raw)) return 'success';
    if (['cancelled', 'canceled', 'rejected', 'failed', 'suspended'].includes(raw)) return 'danger';
    if (['processing', 'confirmed', 'shipped', 'in_progress', 'info', 'submitted'].includes(raw)) return 'info';
    if (['pending', 'draft', 'warning', 'unpaid'].includes(raw)) return 'warning';
    return 'neutral';
  }

  function statusPill(status, label) {
    const raw = String(status || 'pending').toLowerCase();
    const text = label || raw.replace(/_/g, ' ');
    return `<span class="status-pill is-${statusTone(raw)}">${esc(text)}</span>`;
  }

  function icon(name) {
    return ICONS[name] || ICONS.box;
  }

  function statCard(options) {
    const tone = options.tone ? ` tone-${options.tone}` : '';
    return `<article class="stat-card${tone}">
      <div class="stat-icon" aria-hidden="true">${icon(options.icon || 'box')}</div>
      <div class="stat-copy">
        <span class="stat-label">${esc(options.label || '')}</span>
        <strong class="stat-value">${esc(options.value == null ? '—' : String(options.value))}</strong>
        ${options.note ? `<span class="stat-note">${esc(options.note)}</span>` : ''}
      </div>
    </article>`;
  }

  function emptyState(iconName, title, text, actionHtml) {
    return `<div class="empty-state">
      <div class="empty-state-icon" aria-hidden="true">${icon(iconName || 'box')}</div>
      <h3>${esc(title || 'Nothing here yet')}</h3>
      ${text ? `<p>${esc(text)}</p>` : ''}
      ${actionHtml || ''}
    </div>`;
  }

  function panelLoading(text) {
    return `<div class="panel-loading"><span class="spinner" aria-hidden="true"></span><span>${esc(text || 'Loading…')}</span></div>`;
  }

  function orderCustomerName(customer) {
    if (!customer) return '';
    if (typeof customer === 'string') return customer;
    return customer.name || customer.email || '';
  }

  function asArray(value) {
    if (Array.isArray(value)) return value;
    if (typeof value === 'string') {
      try {
        const parsed = JSON.parse(value);
        return Array.isArray(parsed) ? parsed : [];
      } catch (error) {
        return [];
      }
    }
    return [];
  }

  function orderItemCount(order) {
    return asArray(order && order.items).reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  }

  function paymentLabel(method) {
    const labels = {
      cash_on_delivery: 'Cash on delivery',
      mpesa_on_delivery: 'M-Pesa on delivery',
      mpesa: 'M-Pesa',
      tigopesa: 'Mixx by Yas (Tigo Pesa)',
      airtel: 'Airtel Money',
      halopesa: 'HaloPesa',
      bank_transfer: 'Bank transfer'
    };
    const raw = String(method || '').toLowerCase();
    return labels[raw] || (raw ? raw.replace(/_/g, ' ') : 'Cash on delivery');
  }

  function paymentStatusLabel(status) {
    const labels = {
      pending: 'Payment pending',
      submitted: 'Awaiting verification',
      paid: 'Paid',
      rejected: 'Payment rejected',
      refunded: 'Refunded'
    };
    const raw = String(status || 'pending').toLowerCase();
    return labels[raw] || raw.replace(/_/g, ' ');
  }

  function paymentStatusPill(status) {
    const raw = String(status || 'pending').toLowerCase();
    return `<span class="status-pill is-${statusTone(raw)}">${esc(paymentStatusLabel(raw))}</span>`;
  }

  function payoutStatusPill(status) {
    const labels = {
      unpaid: 'Payout due',
      paid: 'Paid out',
      direct: 'Collected directly'
    };
    const raw = String(status || 'unpaid').toLowerCase();
    return `<span class="status-pill is-${statusTone(raw)}">${esc(labels[raw] || raw.replace(/_/g, ' '))}</span>`;
  }

  function paymentCollectsToPlatform(order) {
    const payment = order && order.payment;
    if (!payment || typeof payment !== 'object') return false;
    return payment.collects_to_platform === true || payment.collects_to_platform === 'true';
  }

  function orderPayoutStatus(order) {
    const payout = order && order.payout;
    if (!payout || typeof payout !== 'object') return 'unpaid';
    return String(payout.status || 'unpaid').toLowerCase();
  }

  function debounce(fn, delay) {
    let timer;
    return function debounced(...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), delay == null ? 160 : delay);
    };
  }

  function withTimeout(promise, milliseconds, message) {
    let timer;
    const timeout = new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error(message || 'The request timed out. Please try again.')), milliseconds || 20000);
    });
    return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
  }

  function friendlyAuthError(error) {
    const message = error && error.message ? error.message : '';
    if (/Invalid login credentials/i.test(message)) return 'Invalid email or password. Please try again.';
    if (/Email not confirmed/i.test(message)) return 'Please confirm your email address before signing in.';
    if (/Password should be at least/i.test(message)) return 'Password must be at least 8 characters.';
    if (/rate limit|too many requests/i.test(message)) return 'Too many attempts. Please wait a minute and try again.';
    if (/Failed to fetch|NetworkError|Load failed/i.test(message)) return 'We could not reach the server. Check your connection and try again.';
    return message || 'Something went wrong. Please try again.';
  }

  /* ---------- Cached session (display only; access is always re-verified) ---------- */

  function saveCachedUser(profile) {
    try {
      sessionStorage.setItem(CACHE_KEY, JSON.stringify(profile));
    } catch (error) {
      /* sessionStorage can be unavailable in strict privacy modes */
    }
  }

  function clearCachedUser() {
    try {
      sessionStorage.removeItem(CACHE_KEY);
    } catch (error) {
      /* ignore */
    }
  }

  /* ---------- Supabase profile resolution ---------- */

  async function fetchProfileRow(table, userId) {
    const { data, error } = await client.from(table).select('*').eq('id', userId).maybeSingle();
    if (error) {
      if (error.code !== 'PGRST116') {
        console.warn(`Profile lookup failed (${table}):`, error.message);
        throw error;
      }
      return null;
    }
    return data || null;
  }

  function profileFromRow(role, row, user) {
    const record = row || {};
    const metadata = (user && user.user_metadata) || {};
    const profile = {
      id: (user && user.id) || record.id,
      email: record.email || (user && user.email) || '',
      name: record.name || metadata.name || ((user && user.email) ? user.email.split('@')[0] : 'Account'),
      role,
      verified: record.verified !== false,
      suspended: Boolean(record.suspended),
      joinedAt: record.joined_at || record.created_at || null,
      avatar: metadata.avatar || record.avatar || '',
      persisted: Boolean(record.id)
    };
    if (role === 'vendor') {
      profile.vendorEmail = record.email || (user && user.email) || '';
      profile.storeName = record.store_name || metadata.storeName || profile.name;
      profile.phone = record.phone || metadata.phone || '';
      profile.region = record.region || metadata.region || '';
      profile.vendorType = record.vendor_type || metadata.vendorType || '';
      profile.photo = record.photo || metadata.photo || '';
      profile.avatar = profile.avatar || profile.photo;
      profile.commissionRate = Number(record.commission_rate) || 0;
      profile.brela = record.brela || metadata.brela || '';
      profile.licence = record.licence || metadata.licence || '';
      profile.businessLicense = record.business_license || metadata.businessLicense || profile.licence;
      profile.nationalId = record.national_id || metadata.nationalId || '';
      profile.tin = record.tin || metadata.tin || '';
      profile.bankAccount = record.bank_account || metadata.bankAccount || '';
      profile.payoutMethod = record.payout_method || '';
      profile.payoutAccountName = record.payout_account_name || '';
      profile.payoutAccountNumber = record.payout_account_number || '';
      profile.payoutBank = record.payout_bank || '';
      profile.nationalIdImage = record.national_id_image || '';
      profile.businessLicenseImage = record.business_license_image || '';
      profile.brelaImage = record.brela_image || '';
      profile.tinImage = record.tin_image || '';
      profile.documents = {
        nationalId: profile.nationalIdImage,
        businessLicense: profile.businessLicenseImage,
        brela: profile.brelaImage,
        tin: profile.tinImage
      };
    } else if (role === 'customer') {
      profile.phone = record.phone || metadata.phone || '';
      profile.deliveryRegion = record.delivery_region || metadata.deliveryRegion || '';
      profile.nationalId = record.national_id || metadata.nationalId || '';
      profile.tin = record.tin || metadata.tin || '';
      profile.paymentAccount = record.payment_account || metadata.paymentAccount || '';
      profile.nationalIdImage = record.national_id_image || '';
      profile.tinImage = record.tin_image || '';
      profile.documents = {
        nationalId: profile.nationalIdImage,
        tin: profile.tinImage
      };
    } else if (role === 'admin') {
      profile.adminRole = record.role === 'sub_admin' ? 'sub_admin' : 'main_admin';
      profile.isMainAdmin = profile.adminRole === 'main_admin';
    }
    return profile;
  }

  async function resolveProfile(user) {
    if (!user) return null;
    const [admin, vendor, customer] = await Promise.all([
      fetchProfileRow('admins', user.id),
      fetchProfileRow('vendors', user.id),
      fetchProfileRow('customers', user.id)
    ]);

    if (admin || (user.app_metadata && user.app_metadata.role === 'admin')) {
      return profileFromRow('admin', admin || { email: user.email, name: user.user_metadata && user.user_metadata.name }, user);
    }
    if (vendor) return profileFromRow('vendor', vendor, user);
    if (customer) return profileFromRow('customer', customer, user);
    return null;
  }

  /* ---------- UI feedback ---------- */

  function toast(message, type) {
    let container = document.getElementById('toastContainer');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toastContainer';
      container.className = 'toast-container';
      container.setAttribute('aria-live', 'polite');
      container.setAttribute('aria-atomic', 'true');
      document.body.appendChild(container);
    }
    const tone = ['success', 'danger', 'warning'].includes(type) ? type : 'info';
    const element = document.createElement('div');
    element.className = `toast is-${tone}`;
    element.setAttribute('role', 'status');
    element.innerHTML = `<span>${esc(message)}</span><button type="button" aria-label="Dismiss notification">&times;</button>`;
    const dismiss = () => {
      element.style.opacity = '0';
      element.style.transform = 'translateY(6px)';
      setTimeout(() => element.remove(), 180);
    };
    element.querySelector('button').addEventListener('click', dismiss);
    container.appendChild(element);
    setTimeout(dismiss, 4800);
  }

  function showLoading(message) {
    let overlay = document.getElementById('dashboardLoading');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'dashboardLoading';
      overlay.className = 'loading-overlay';
      overlay.setAttribute('role', 'status');
      overlay.setAttribute('aria-live', 'polite');
      overlay.innerHTML = '<div class="loading-card"><span class="spinner" aria-hidden="true"></span><span id="dashboardLoadingText"></span></div>';
      document.body.appendChild(overlay);
    }
    const text = document.getElementById('dashboardLoadingText');
    if (text) text.textContent = message || 'Loading…';
    overlay.classList.add('open');
  }

  function hideLoading() {
    const overlay = document.getElementById('dashboardLoading');
    if (overlay) overlay.classList.remove('open');
  }

  /* ---------- Modal controls ---------- */

  function getFocusable(container) {
    return $$('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', container)
      .filter(element => element.offsetParent !== null);
  }

  function openModal(id) {
    const overlay = typeof id === 'string' ? document.getElementById(id) : id;
    if (!overlay) return;
    state.lastFocused = document.activeElement;
    overlay.classList.add('open');
    overlay.setAttribute('aria-hidden', 'false');
    document.body.classList.add('modal-open');
    const focusable = getFocusable(overlay);
    setTimeout(() => {
      if (focusable[0]) focusable[0].focus();
      else overlay.focus();
    }, 30);
  }

  function closeModal(id) {
    let overlay = null;
    if (id) {
      overlay = typeof id === 'string' ? document.getElementById(id) : id;
    } else {
      const open = $$('.modal-overlay.open');
      overlay = open[open.length - 1] || null;
    }
    if (!overlay) return;
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
    unlockScrollIfIdle();
    if (state.lastFocused && typeof state.lastFocused.focus === 'function') {
      state.lastFocused.focus();
      state.lastFocused = null;
    }
  }

  function closeSidebar() {
    const sidebar = document.getElementById('sidebar');
    const backdrop = document.getElementById('sidebarBackdrop');
    const toggle = $('[data-action="toggle-sidebar"]');
    if (sidebar) sidebar.classList.remove('open');
    if (backdrop) backdrop.hidden = true;
    if (toggle) toggle.setAttribute('aria-expanded', 'false');
    unlockScrollIfIdle();
  }

  // A modal or the mobile sidebar can leave the page scroll-locked if it is
  // removed by a view change or a failed request. This restores scrolling
  // whenever nothing is actually open.
  function unlockScrollIfIdle() {
    if (!$$('.modal-overlay.open').length) document.body.classList.remove('modal-open');
    const sidebar = document.getElementById('sidebar');
    if (!sidebar || !sidebar.classList.contains('open')) {
      document.body.classList.remove('sidebar-locked');
    }
  }

  function openSidebar() {
    const sidebar = document.getElementById('sidebar');
    const backdrop = document.getElementById('sidebarBackdrop');
    const toggle = $('[data-action="toggle-sidebar"]');
    if (!sidebar) return;
    sidebar.classList.add('open');
    if (backdrop) backdrop.hidden = false;
    if (toggle) toggle.setAttribute('aria-expanded', 'true');
    document.body.classList.add('sidebar-locked');
    const first = getFocusable(sidebar)[0];
    if (first) setTimeout(() => first.focus(), 40);
  }

  /* ---------- Shell / view routing ---------- */

  function initShell() {
    const meta = ROLE_META[state.role];
    $$('[data-workspace-label]').forEach(element => { element.textContent = meta.workspace; });
    $$('[data-role-label]').forEach(element => { element.textContent = meta.title; });
    $$('[data-role-name]').forEach(element => { element.textContent = meta.label; });
    $$('[data-current-year]').forEach(element => { element.textContent = String(new Date().getFullYear()); });

    const today = document.getElementById('todayLabel');
    if (today) {
      today.textContent = new Date().toLocaleDateString('en-GB', {
        weekday: 'short', day: 'numeric', month: 'short'
      });
    }

    const panels = $$('[data-view-panel]');
    if (!panels.length) return;

    function showView(name, options) {
      const requested = String(name || 'overview').split('?')[0];
      let target = panels.find(panel => panel.dataset.viewPanel === requested);
      // Views whose navigation entry is hidden for the current role (for
      // example admin-only Settings for sub-administrators) cannot be shown.
      if (target) {
        const targetNav = $(`.nav-item[data-view="${target.dataset.viewPanel}"]`);
        if (targetNav && targetNav.hidden) target = null;
      }
      if (!target) target = panels[0];
      const viewName = target.dataset.viewPanel;
      if (requested !== viewName && location.hash === `#${requested}` && global.history && typeof global.history.replaceState === 'function') {
        try { global.history.replaceState(null, '', `#${viewName}`); } catch (error) { /* ignore */ }
      }
      panels.forEach(panel => panel.classList.toggle('active', panel === target));
      $$('.nav-item[data-view]').forEach(link => {
        const active = link.dataset.view === viewName;
        link.classList.toggle('active', active);
        if (active) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      });
      const nav = $(`.nav-item[data-view="${viewName}"]`);
      const title = (nav && nav.dataset.title) || (viewName.charAt(0).toUpperCase() + viewName.slice(1));
      $$('[data-page-title]').forEach(element => { element.textContent = title; });
      document.title = `${title} · JengaNasi ${meta.title}`;
      if (!options || options.scroll !== false) window.scrollTo(0, 0);
      closeSidebar();
    }

    $$('.nav-item[data-view]').forEach(link => {
      link.addEventListener('click', event => {
        event.preventDefault();
        const view = link.dataset.view;
        if (location.hash === `#${view}`) showView(view);
        else location.hash = view;
      });
    });

    const initialHash = location.hash.replace('#', '');
    showView(initialHash || 'overview', { scroll: false });

    window.addEventListener('hashchange', () => {
      showView(location.hash.replace('#', '') || 'overview');
    });

    global.JN.showView = showView;
  }

  function applyIdentity(profile) {
    if (!profile) return;
    const meta = ROLE_META[profile.role] || ROLE_META.customer;
    const roleLabel = profile.role === 'admin'
      ? (profile.adminRole === 'sub_admin' ? 'Sub-administrator' : 'Main administrator')
      : meta.label;
    const displayName = profile.role === 'vendor' ? (profile.storeName || profile.name) : profile.name;
    const firstName = String(displayName || 'there').trim().split(/\s+/)[0] || 'there';
    const avatarText = initials(displayName);

    $$('[data-user-name]').forEach(element => { element.textContent = displayName || 'Account'; });
    $$('[data-user-first-name]').forEach(element => { element.textContent = firstName; });
    $$('[data-user-email]').forEach(element => { element.textContent = profile.email || ''; });
    $$('[data-user-role]').forEach(element => { element.textContent = roleLabel; });
    $$('[data-user-initials]').forEach(element => {
      const avatarUrl = safeUrl(profile.avatar);
      element.innerHTML = '';
      if (avatarUrl) {
        const image = document.createElement('img');
        image.src = avatarUrl;
        image.alt = '';
        image.loading = 'lazy';
        image.decoding = 'async';
        element.appendChild(image);
        element.classList.add('has-photo');
      } else {
        element.textContent = avatarText;
        element.classList.remove('has-photo');
      }
    });
    $$('[data-user-phone]').forEach(element => { element.textContent = profile.phone || 'Not added'; });
    $$('[data-user-joined]').forEach(element => { element.textContent = formatDate(profile.joinedAt); });
    $$('[data-user-store]').forEach(element => { element.textContent = profile.storeName || profile.name || ''; });

    if (profile.role === 'vendor') {
      $$('[data-vendor-status]').forEach(element => {
        element.innerHTML = statusPill(profile.verified ? 'verified' : 'pending', profile.verified ? 'Verified store' : 'Pending verification');
      });
    }

    $$('[data-daypart]').forEach(element => {
      const hour = new Date().getHours();
      element.textContent = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
    });
  }

  function updateCachedUser(patch) {
    if (!state.user) return state.user;
    state.user = Object.assign({}, state.user, patch);
    saveCachedUser(state.user);
    applyIdentity(state.user);
    return state.user;
  }

  /* ---------- Site-wide settings + realtime sync ---------- */

  function normalizeSiteSettings(row) {
    const record = row && typeof row === 'object' ? row : {};
    const text = (value, fallback) => {
      const next = value == null ? '' : String(value).trim();
      return next || fallback;
    };
    return {
      site_name: text(record.site_name, DEFAULT_SETTINGS.site_name),
      tagline: record.tagline == null ? DEFAULT_SETTINGS.tagline : String(record.tagline),
      support_email: text(record.support_email, DEFAULT_SETTINGS.support_email),
      support_phone: text(record.support_phone, DEFAULT_SETTINGS.support_phone),
      default_location: text(record.default_location, DEFAULT_SETTINGS.default_location),
      announcement_active: record.announcement_active === true || record.announcement_active === 'true',
      announcement_text: record.announcement_text == null ? '' : String(record.announcement_text),
      customer_registration_enabled: !(record.customer_registration_enabled === false || record.customer_registration_enabled === 'false'),
      vendor_registration_enabled: !(record.vendor_registration_enabled === false || record.vendor_registration_enabled === 'false'),
      updated_at: record.updated_at || null,
      updated_by: record.updated_by || null
    };
  }

  async function fetchSiteSettings() {
    if (!client) return normalizeSiteSettings(null);
    try {
      const { data, error } = await client
        .from('site_settings')
        .select('id,site_name,tagline,support_email,support_phone,default_location,announcement_active,announcement_text,customer_registration_enabled,vendor_registration_enabled,updated_at,updated_by')
        .eq('id', 1)
        .maybeSingle();
      if (error) throw error;
      return normalizeSiteSettings(data);
    } catch (error) {
      console.warn('Site settings could not be loaded:', error && error.message ? error.message : error);
      return normalizeSiteSettings(null);
    }
  }

  function subscribePostgresChanges(channelPrefix, specs, onChange) {
    if (!client) return function noop() {};
    try {
      const unique = Math.random().toString(36).slice(2, 10);
      let channel = client.channel(`${channelPrefix}-${unique}`);
      (Array.isArray(specs) ? specs : [specs]).forEach(spec => {
        channel = channel.on('postgres_changes', spec, payload => {
          try {
            onChange(payload);
          } catch (error) {
            console.warn('Realtime handler failed:', error);
          }
        });
      });
      channel.subscribe(status => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.warn(`Realtime channel ${channelPrefix} status: ${status}`);
        }
      });
      return function unsubscribe() {
        try {
          client.removeChannel(channel);
        } catch (error) {
          /* ignore */
        }
      };
    } catch (error) {
      console.warn('Realtime subscription failed:', error && error.message ? error.message : error);
      return function noop() {};
    }
  }

  function subscribeSiteSync(handler, delay) {
    if (typeof handler !== 'function') return function noop() {};
    const emit = debounce(() => {
      Promise.resolve()
        .then(handler)
        .catch(error => console.warn('Site sync handler failed:', error));
    }, delay == null ? 220 : delay);
    return subscribePostgresChanges('jn-site-sync', {
      event: '*', schema: 'public', table: 'site_sync'
    }, emit);
  }

  function subscribeSiteSettings(handler, delay) {
    if (typeof handler !== 'function') return function noop() {};
    const emit = debounce(() => {
      Promise.resolve()
        .then(handler)
        .catch(error => console.warn('Site settings handler failed:', error));
    }, delay == null ? 160 : delay);
    return subscribePostgresChanges('jn-site-settings', {
      event: '*', schema: 'public', table: 'site_settings'
    }, emit);
  }

  function subscribeWishlists(customerId, handler, delay) {
    if (!customerId || typeof handler !== 'function') return function noop() {};
    const emit = debounce(() => {
      Promise.resolve()
        .then(handler)
        .catch(error => console.warn('Wishlist handler failed:', error));
    }, delay == null ? 180 : delay);
    return subscribePostgresChanges('jn-wishlists', {
      event: '*',
      schema: 'public',
      table: 'wishlists',
      filter: `customer_id=eq.${customerId}`
    }, emit);
  }

  let accountRecheckTimer = null;
  let accountRecheckRunning = false;

  function scheduleAccountRecheck(delay) {
    if (accountRecheckTimer) clearTimeout(accountRecheckTimer);
    accountRecheckTimer = setTimeout(() => {
      accountRecheckTimer = null;
      recheckAccount().catch(error => {
        console.warn('Account re-check failed:', error && error.message ? error.message : error);
      });
    }, delay == null ? 180 : delay);
  }

  async function recheckAccount() {
    if (!client || accountRecheckRunning) return;
    accountRecheckRunning = true;
    try {
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      const session = data && data.session;
      if (!session || !session.user) return;

      const profile = await resolveProfile(session.user);
      if (!profile) {
        if (state.ready || state.gateStatus) {
          state.ready = false;
          state.user = null;
          state.gateStatus = 'missing';
          clearCachedUser();
          showSignIn('This account is no longer available. Contact support if you need help.');
        }
        return;
      }

      saveCachedUser(profile);
      if (profile.suspended) {
        if (state.ready || state.gateStatus !== 'suspended') {
          state.ready = false;
          state.user = profile;
          state.gateStatus = 'suspended';
          renderSuspended(profile);
        }
        return;
      }
      if (profile.role !== state.role) {
        state.ready = false;
        state.user = profile;
        state.gateStatus = 'denied';
        renderAccessDenied(profile);
        return;
      }

      if (!state.ready) {
        // The dashboard was blocked (suspended/denied) and access has been restored.
        if (state.gateStatus === 'suspended' || state.gateStatus === 'denied' || state.gateStatus === 'missing') {
          window.location.reload();
        }
        return;
      }

      state.user = profile;
      applyIdentity(profile);
      if (typeof state.onSync === 'function') {
        await Promise.resolve(state.onSync(profile));
      }
    } finally {
      accountRecheckRunning = false;
    }
  }

  /* ---------- Auth gate ---------- */

  function brandLogo() {
    return `<svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h9v5H3zM3 16h9v2H3zM16 6h5v2h-5zM16 13h5v5h-5z"/><rect x="3" y="3" width="18" height="18" rx="3"/></svg>`;
  }

  function gateShell(cardHtml) {
    const meta = ROLE_META[state.role] || ROLE_META.customer;
    const points = meta.points.map(point => `<li>${icon('check')}<span>${esc(point)}</span></li>`).join('');
    return `<main class="gate-wrap" id="gateMain" tabindex="-1">
      <section class="gate-brand">
        <a class="gate-logo" href="/" aria-label="JengaNasi home">
          ${brandLogo()}
          <span>Jenga<span>Nasi</span></span>
        </a>
        <div class="gate-brand-copy">
          <span class="gate-kicker">JengaNasi workspace</span>
          <h1>${esc(meta.gateTitle)}</h1>
          <p>${esc(meta.gateText)}</p>
          <ul class="gate-points">${points}</ul>
        </div>
        <div class="gate-brand-foot">
          <span>Dar es Salaam · Tanzania</span>
          <span>&copy; ${new Date().getFullYear()} JengaNasi</span>
        </div>
      </section>
      <section class="gate-panel">${cardHtml}</section>
    </main>`;
  }

  function setGateRoot(html) {
    const root = document.getElementById('gateRoot');
    const shell = document.getElementById('appShell');
    if (shell) shell.hidden = true;
    const skip = document.querySelector('.skip-link');
    if (skip) skip.setAttribute('href', '#gateMain');
    if (!root) return;
    root.hidden = false;
    root.innerHTML = html;
  }

  function renderSplash() {
    setGateRoot(`<div class="boot-splash" role="status" aria-live="polite">
      <span class="boot-mark">${brandLogo()}</span>
      <span class="spinner" aria-hidden="true"></span>
      <p>Opening your workspace…</p>
    </div>`);
  }

  function showSignIn(notice) {
    const meta = ROLE_META[state.role];
    setGateRoot(gateShell(`<div class="gate-card">
      <div class="gate-card-head">
        <span class="gate-kicker">Secure sign-in</span>
        <h2>Welcome back</h2>
        <p>Sign in with your ${esc(meta.audience)} account to open ${esc(meta.destination)}.</p>
      </div>
      ${notice ? `<div class="gate-notice">${esc(notice)}</div>` : ''}
      <div class="gate-error" id="gateError" role="alert" hidden></div>
      <form class="gate-form" id="gateSignInForm" novalidate>
        <div class="field">
          <label for="gateEmail">Email address</label>
          <input id="gateEmail" name="email" type="email" autocomplete="username" inputmode="email" placeholder="you@example.com" required>
        </div>
        <div class="field">
          <label for="gatePassword">Password</label>
          <div class="password-wrap">
            <input id="gatePassword" name="password" type="password" autocomplete="current-password" placeholder="Your password" required>
            <button type="button" class="pw-toggle" id="gatePwToggle" aria-label="Show password">Show</button>
          </div>
        </div>
        <button type="submit" class="btn btn-primary btn-lg btn-block" id="gateSubmit">Sign in</button>
      </form>
      <div class="gate-links">
        <a href="/">Back to marketplace</a>
        <a href="mailto:info@jenganasi.co.tz">Need help?</a>
      </div>
    </div>`));

    const form = document.getElementById('gateSignInForm');
    if (form) form.addEventListener('submit', handleGateSignIn);
    const password = document.getElementById('gatePassword');
    const toggle = document.getElementById('gatePwToggle');
    if (password && toggle) {
      toggle.addEventListener('click', () => {
        const show = password.type === 'password';
        password.type = show ? 'text' : 'password';
        toggle.textContent = show ? 'Hide' : 'Show';
        toggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      });
    }
    const email = document.getElementById('gateEmail');
    if (email) setTimeout(() => email.focus(), 60);
  }

  function gateError(message) {
    const error = document.getElementById('gateError');
    if (!error) return;
    error.textContent = message;
    error.hidden = false;
  }

  function setGateBusy(busy) {
    const button = document.getElementById('gateSubmit');
    if (!button) return;
    button.disabled = busy;
    button.innerHTML = busy
      ? '<span class="spinner spinner-sm" aria-hidden="true"></span> Signing in…'
      : 'Sign in';
  }

  async function handleGateSignIn(event) {
    event.preventDefault();
    if (!client) {
      gateError('The secure client could not be loaded. Please refresh the page.');
      return;
    }
    const form = event.currentTarget;
    const email = String(form.elements.email.value || '').trim().toLowerCase();
    const password = String(form.elements.password.value || '');
    const error = document.getElementById('gateError');
    if (error) error.hidden = true;
    if (!email || !password) {
      gateError('Enter your email address and password.');
      return;
    }

    setGateBusy(true);
    try {
      const { data, error: signInError } = await withTimeout(
        client.auth.signInWithPassword({ email, password }),
        25000,
        'Sign-in is taking too long. Please try again.'
      );
      if (signInError) throw signInError;
      const profile = await withTimeout(resolveProfile(data.user), 25000, 'Your profile took too long to load. Please try again.');
      if (!profile) {
        renderNoProfile(data.user);
        return;
      }
      saveCachedUser(profile);
      if (profile.suspended) {
        renderSuspended(profile);
        return;
      }
      if (profile.role !== state.role) {
        renderAccessDenied(profile);
        return;
      }
      enterDashboard(profile);
    } catch (errorObject) {
      gateError(friendlyAuthError(errorObject));
    } finally {
      setGateBusy(false);
    }
  }

  function gateAccount(profile) {
    const displayName = profile.role === 'vendor' ? (profile.storeName || profile.name) : profile.name;
    return `<div class="gate-account">
      <span class="avatar avatar-lg">${esc(initials(displayName))}</span>
      <div class="gate-account-copy">
        <strong>${esc(displayName || 'Account')}</strong>
        <span>${esc(profile.email || '')}</span>
      </div>
      <span class="gate-role">${esc((ROLE_META[profile.role] || ROLE_META.customer).roleLabel)}</span>
    </div>`;
  }

  function renderAccessDenied(profile) {
    state.gateStatus = 'denied';
    const expected = ROLE_META[state.role];
    const actual = ROLE_META[profile.role] || ROLE_META.customer;
    setGateRoot(gateShell(`<div class="gate-card">
      <div class="gate-card-head">
        <span class="gate-kicker">Account mismatch</span>
        <h2>This is the ${esc(expected.audience)} workspace</h2>
        <p>You are signed in as a ${esc(actual.label.toLowerCase())}. Sign out and sign in with a ${esc(expected.audience)} account to open this workspace.</p>
      </div>
      ${gateAccount(profile)}
      <div class="gate-actions">
        <button type="button" class="btn btn-primary btn-lg" data-action="switch-account">Sign out &amp; try another account</button>
        <a class="btn btn-outline" href="/">Back to marketplace</a>
      </div>
    </div>`));
  }

  function renderSuspended(profile) {
    state.gateStatus = 'suspended';
    setGateRoot(gateShell(`<div class="gate-card">
      <div class="gate-card-head">
        <span class="gate-kicker">Account suspended</span>
        <h2>Access is paused</h2>
        <p>This account cannot open the dashboard right now. Contact JengaNasi support so we can review it.</p>
      </div>
      ${gateAccount(profile)}
      <div class="gate-actions">
        <a class="btn btn-primary" href="mailto:info@jenganasi.co.tz?subject=Account%20review">Contact support</a>
        <button type="button" class="btn btn-outline" data-action="signout">Sign out</button>
      </div>
      <a class="gate-back" href="/">Back to marketplace</a>
    </div>`));
  }

  function renderNoProfile(user) {
    state.gateStatus = 'missing';
    const metadata = (user && user.user_metadata) || {};
    const name = metadata.name || (user && user.email ? user.email.split('@')[0] : 'Account');
    setGateRoot(gateShell(`<div class="gate-card">
      <div class="gate-card-head">
        <span class="gate-kicker">Profile not found</span>
        <h2>Finish setting up your account</h2>
        <p>Your sign-in worked, but no marketplace profile is linked to it yet. Sign in on the main marketplace to finish account setup, then come back.</p>
      </div>
      <div class="gate-account">
        <span class="avatar avatar-lg">${esc(initials(name))}</span>
        <div class="gate-account-copy">
          <strong>${esc(name)}</strong>
          <span>${esc((user && user.email) || '')}</span>
        </div>
      </div>
      <div class="gate-actions">
        <a class="btn btn-primary" href="/">Go to the marketplace</a>
        <button type="button" class="btn btn-outline" data-action="switch-account">Sign out &amp; try another account</button>
      </div>
      <a class="gate-back" href="mailto:info@jenganasi.co.tz">Need help? Contact support</a>
    </div>`));
  }

  function showFatal(message) {
    setGateRoot(gateShell(`<div class="gate-card">
      <div class="gate-card-head">
        <span class="gate-kicker">Connection problem</span>
        <h2>We could not open this page</h2>
        <p>${esc(message || 'Please check your connection and try again.')}</p>
      </div>
      <div class="gate-actions">
        <button type="button" class="btn btn-primary" data-action="reload">Try again</button>
        <a class="btn btn-outline" href="/">Back to marketplace</a>
      </div>
      <a class="gate-back" href="mailto:info@jenganasi.co.tz">Need help? Contact support</a>
    </div>`));
  }

  function enterDashboard(profile) {
    state.user = profile;
    state.ready = true;
    state.gateStatus = null;
    saveCachedUser(profile);
    applyIdentity(profile);
    const root = document.getElementById('gateRoot');
    const shell = document.getElementById('appShell');
    if (root) {
      root.hidden = true;
      root.innerHTML = '';
    }
    if (shell) shell.hidden = false;
    const skip = document.querySelector('.skip-link');
    if (skip) skip.setAttribute('href', '#dashboardMain');
    const callback = state.onReady;
    if (typeof callback === 'function') {
      Promise.resolve(callback(profile)).catch(error => {
        console.error('Dashboard initialisation failed:', error);
        toast('Some dashboard data could not be loaded. Refresh to try again.', 'danger');
      });
    }
  }

  async function checkSession() {
    if (!client) {
      showFatal('The secure client could not be loaded. Refresh the page to try again.');
      return;
    }
    try {
      const { data, error } = await withTimeout(
        client.auth.getSession(),
        20000,
        'Session check timed out. Please refresh the page.'
      );
      if (error) throw error;
      const session = data && data.session;
      if (!session) {
        showSignIn();
        return;
      }
      const profile = await withTimeout(
        resolveProfile(session.user),
        25000,
        'Your profile took too long to load. Please refresh the page.'
      );
      if (!profile) {
        renderNoProfile(session.user);
        return;
      }
      saveCachedUser(profile);
      if (profile.suspended) {
        renderSuspended(profile);
        return;
      }
      if (profile.role !== state.role) {
        renderAccessDenied(profile);
        return;
      }
      enterDashboard(profile);
    } catch (error) {
      showFatal(error && error.message ? error.message : 'Please check your connection and try again.');
    }
  }

  async function signOutAndGo(destination) {
    try {
      if (client) await client.auth.signOut();
    } catch (error) {
      console.warn('Sign out failed:', error);
    }
    clearCachedUser();
    state.ready = false;
    state.user = null;
    window.location.href = destination || '/';
  }

  /* ---------- Global event wiring ---------- */

  function bindGlobalEvents() {
    if (state.booted) return;
    state.booted = true;

    document.addEventListener('click', event => {
      const actionElement = event.target.closest('[data-action]');
      if (!actionElement) return;
      const action = actionElement.dataset.action;
      if (action === 'toggle-sidebar') {
        const sidebar = document.getElementById('sidebar');
        if (sidebar && sidebar.classList.contains('open')) closeSidebar();
        else openSidebar();
      } else if (action === 'close-sidebar') {
        closeSidebar();
      } else if (action === 'signout') {
        signOutAndGo('/');
      } else if (action === 'switch-account') {
        signOutAndGo(window.location.pathname);
      } else if (action === 'reload') {
        window.location.reload();
      } else if (action === 'open-modal') {
        openModal(actionElement.dataset.modalTarget);
      } else if (action === 'close-modal') {
        const overlay = actionElement.closest('.modal-overlay');
        if (overlay) closeModal(overlay);
        else closeModal();
      }
    });

    document.addEventListener('click', event => {
      if (event.target.classList && event.target.classList.contains('modal-overlay')) {
        closeModal(event.target);
      }
    });

    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        const openModals = $$('.modal-overlay.open');
        if (openModals.length) {
          closeModal(openModals[openModals.length - 1]);
          return;
        }
        closeSidebar();
      }
      if (event.key === 'Tab') {
        const openModals = $$('.modal-overlay.open');
        if (!openModals.length) return;
        const modal = openModals[openModals.length - 1];
        const focusable = getFocusable(modal);
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    });

    global.addEventListener('resize', () => {
      if (global.innerWidth > 1024) closeSidebar();
      unlockScrollIfIdle();
    });

    global.addEventListener('pageshow', unlockScrollIfIdle);

    if (client) {
      client.auth.onAuthStateChange(event => {
        if (event === 'SIGNED_OUT' && state.ready) {
          state.ready = false;
          state.user = null;
          clearCachedUser();
          showSignIn('You have been signed out.');
        }
      });
    }
  }

  function boot(options) {
    const settings = options || {};
    state.role = settings.role || (document.body && document.body.dataset.dashboardRole);
    state.onReady = settings.onReady || null;
    state.onSync = settings.onSync || null;
    if (!ROLE_META[state.role]) {
      console.error('Unknown dashboard role:', state.role);
      showFatal('This dashboard is not configured correctly.');
      return;
    }
    renderSplash();
    initShell();
    bindGlobalEvents();
    unlockScrollIfIdle();
    subscribeSiteSync(scheduleAccountRecheck, 200);
    checkSession();
  }

  global.JN = {
    boot,
    client,
    supabase: client,
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
    state,
    roleMeta: ROLE_META,
    regions: REGIONS,
    categories: CATEGORIES,
    esc,
    safeUrl,
    isInlineImage,
    compressImage,
    uploadImage,
    deleteUploadedImage,
    formatPrice,
    compactMoney,
    formatDate,
    formatDateTime,
    initials,
    plural,
    categoryLabel,
    vendorTypeLabel,
    statusTone,
    statusPill,
    icon,
    statCard,
    emptyState,
    panelLoading,
    orderCustomerName,
    orderItemCount,
    asArray,
    paymentLabel,
    paymentStatusLabel,
    paymentStatusPill,
    payoutStatusPill,
    paymentCollectsToPlatform,
    orderPayoutStatus,
    debounce,
    withTimeout,
    friendlyAuthError,
    DEFAULT_SETTINGS,
    normalizeSiteSettings,
    fetchSiteSettings,
    subscribePostgresChanges,
    subscribeSiteSync,
    subscribeSiteSettings,
    subscribeWishlists,
    scheduleAccountRecheck,
    recheckAccount,
    toast,
    showLoading,
    hideLoading,
    openModal,
    closeModal,
    closeSidebar,
    signOutAndGo,
    updateCachedUser,
    refreshIdentity: applyIdentity,
    user: () => state.user
  };
})(window);
