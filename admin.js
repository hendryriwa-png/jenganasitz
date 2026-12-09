/* ============================================================
   JengaNasi Admin Console page logic
   ============================================================ */

(function () {
  'use strict';

  const JN = window.JN;
  const state = {
    customers: [],
    vendors: [],
    products: [],
    orders: [],
    paymentAccounts: [],
    bound: false,
    loaded: false
  };

  // The optional server endpoint needs SUPABASE_SERVICE_ROLE_KEY in the
  // deployment. The database policies are authoritative, so the web app uses
  // them directly. Set this to true if the server endpoint is configured and
  // you want its extra audit trail.
  const ADMIN_API_ENABLED = false;
  let adminEndpointAvailable = null;

  JN.boot({ role: 'admin', onReady: init });

  async function init() {
    fillCategoryFilter();
    bindEvents();
    await loadData();
  }

  function $(selector) {
    return document.querySelector(selector);
  }

  function lower(value) {
    return String(value || '').trim().toLowerCase();
  }

  function fillCategoryFilter() {
    const select = document.getElementById('productCategoryFilter');
    if (!select || select.options.length > 1) return;
    select.insertAdjacentHTML('beforeend', JN.categories
      .map(category => `<option value="${JN.esc(category.id)}">${JN.esc(category.name)}</option>`)
      .join(''));
  }

  function bindEvents() {
    if (state.bound) return;
    state.bound = true;

    document.addEventListener('click', event => {
      const element = event.target.closest('[data-action]');
      if (!element) return;
      const action = element.dataset.action;

      if (action === 'refresh-admin') {
        loadData();
      } else if (action === 'verify-vendor') {
        setVendorVerified(element.dataset.id, element.dataset.verified !== 'true');
      } else if (action === 'toggle-vendor-suspend') {
        setVendorSuspended(element.dataset.id, element.dataset.suspended !== 'true');
      } else if (action === 'toggle-customer-suspend') {
        setCustomerSuspended(element.dataset.id, element.dataset.suspended !== 'true');
      } else if (action === 'toggle-product-archive') {
        setProductArchived(element.dataset.id, element.dataset.archived !== 'true');
      } else if (action === 'update-order-status') {
        const select = document.getElementById('adminOrderStatusSelect');
        setOrderStatus(element.dataset.id, select ? select.value : '');
      } else if (action === 'view-order') {
        showOrderDetail(element.dataset.id);
      } else if (action === 'review-payment') {
        reviewPayment(element.dataset.group, element.dataset.approve === 'true');
      } else if (action === 'payout-vendor') {
        recordVendorPayout(element.dataset.email);
      } else if (action === 'settle-cod-commission') {
        settleCodCommission(element.dataset.email);
      } else if (action === 'save-commission') {
        const input = document.getElementById(element.dataset.input);
        saveCommissionRate(element.dataset.id, input ? input.value : '');
      } else if (action === 'filter-vendor-products') {
        const search = document.getElementById('productSearch');
        if (search) search.value = element.dataset.email || '';
        renderProducts();
        if (location.hash !== '#products') location.hash = 'products';
      }
    });

    const vendorSearch = document.getElementById('vendorSearch');
    const vendorStatus = document.getElementById('vendorStatusFilter');
    const customerSearch = document.getElementById('customerSearch');
    const productSearch = document.getElementById('productSearch');
    const productCategory = document.getElementById('productCategoryFilter');
    const productStatus = document.getElementById('productStatusFilter');
    const orderSearch = document.getElementById('orderSearch');
    const orderStatus = document.getElementById('orderStatusFilter');

    if (vendorSearch) vendorSearch.addEventListener('input', JN.debounce(renderVendors));
    if (vendorStatus) vendorStatus.addEventListener('change', renderVendors);
    if (customerSearch) customerSearch.addEventListener('input', JN.debounce(renderCustomers));
    if (productSearch) productSearch.addEventListener('input', JN.debounce(renderProducts));
    if (productCategory) productCategory.addEventListener('change', renderProducts);
    if (productStatus) productStatus.addEventListener('change', renderProducts);
    if (orderSearch) orderSearch.addEventListener('input', JN.debounce(renderOrders));
    if (orderStatus) orderStatus.addEventListener('change', renderOrders);

    document.addEventListener('submit', event => {
      const form = event.target.closest('.payment-account-form');
      if (!form) return;
      savePaymentAccount(event, form);
    });
  }

  async function loadData(options) {
    const silent = Boolean(options && options.silent);
    if (!silent) JN.showLoading('Loading marketplace data…');

    try {
      const results = await JN.withTimeout(Promise.all([
        JN.client.from('customers')
          .select('id,name,email,phone,verified,suspended,joined_at')
          .order('joined_at', { ascending: false })
          .limit(300),
        JN.client.from('vendors')
          .select('id,name,store_name,email,phone,region,photo,vendor_type,verified,suspended,joined_at,commission_rate,payout_method,payout_account_name,payout_account_number,payout_bank')
          .order('joined_at', { ascending: false })
          .limit(300),
        JN.client.from('products')
          .select('id,name,category,price,unit,stock,max_stock,status,deleted,image,vendor,vendor_email,rating,reviews,created_at')
          .order('created_at', { ascending: false })
          .limit(500),
        JN.client.from('orders')
          .select('id,group_id,vendor_count,customer,items,total,status,delivery,payment,date,vendor_email,customer_id,customer_email,commission_rate,commission_amount,vendor_payable,payout,commission_settled')
          .order('date', { ascending: false })
          .limit(300),
        JN.client.from('payment_accounts')
          .select('id,method,label,account_name,account_number,instructions,active,collects_to_platform,sort_order,updated_at')
          .order('sort_order', { ascending: true })
      ]), 30000, 'Loading the admin console took too long. Please try again.');

      const failures = results.filter(result => result.error);
      if (failures.length === results.length) {
        throw new Error(failures[0].error.message || 'The marketplace data could not be loaded.');
      }
      if (failures.length) {
        JN.toast('Some marketplace data could not be loaded. Showing what is available.', 'warning');
      }

      state.customers = results[0].error ? [] : (results[0].data || []);
      state.vendors = results[1].error ? [] : (results[1].data || []);
      state.products = results[2].error ? [] : (results[2].data || []);
      state.orders = results[3].error ? [] : (results[3].data || []);
      state.paymentAccounts = results[4].error ? [] : (results[4].data || []);
      state.loaded = true;

      renderAll();
    } catch (error) {
      console.error('Admin dashboard load failed:', error);
      renderLoadError(error.message || 'The marketplace data could not be loaded.');
      JN.toast('Could not load the admin console. Please try again.', 'danger');
    } finally {
      if (!silent) JN.hideLoading();
    }
  }

  function activeProducts() {
    return state.products.filter(product => product.status === 'active' && !product.deleted);
  }

  function openOrders() {
    return state.orders.filter(order => ['pending', 'confirmed', 'processing'].includes(lower(order.status)));
  }

  function vendorNameFor(email) {
    const vendor = state.vendors.find(item => lower(item.email) === lower(email));
    if (vendor) return vendor.store_name || vendor.name || vendor.email;
    return prettifyEmail(email);
  }

  function prettifyEmail(email) {
    const raw = String(email || '').split('@')[0];
    if (!raw) return 'Verified vendor';
    return raw.replace(/[._-]+/g, ' ').replace(/\b\w/g, character => character.toUpperCase());
  }

  function renderAll() {
    renderStats();
    renderVerificationQueue();
    renderStatusBreakdown();
    renderRecentOrders();
    renderTopVendors();
    renderCategoryMix();
    renderVendors();
    renderCustomers();
    renderProducts();
    renderOrders();
    renderPayments();
    updateNavCounts();
  }

  function updateNavCounts() {
    const pending = state.vendors.filter(vendor => !vendor.verified && !vendor.suspended).length;
    const open = openOrders().length;
    const reviews = awaitingPaymentGroups().length;

    document.querySelectorAll('[data-count="pending-vendors"]').forEach(element => {
      element.textContent = String(pending);
      element.hidden = pending === 0;
    });
    document.querySelectorAll('[data-count="open-orders"]').forEach(element => {
      element.textContent = String(open);
      element.hidden = open === 0;
    });
    document.querySelectorAll('[data-count="payment-review"]').forEach(element => {
      element.textContent = String(reviews);
      element.hidden = reviews === 0;
    });

    const heroCount = document.getElementById('heroPendingCount');
    const heroLabel = document.getElementById('heroPendingLabel');
    if (heroCount) heroCount.textContent = String(pending);
    if (heroLabel) {
      heroLabel.textContent = pending === 0
        ? 'all vendor stores reviewed'
        : `${JN.plural(pending, 'vendor needs', 'vendors need')} review`;
    }
  }

  function renderStats() {
    const target = document.getElementById('adminStats');
    if (!target) return;

    const verifiedVendors = state.vendors.filter(vendor => vendor.verified && !vendor.suspended);
    const pendingVendors = state.vendors.filter(vendor => !vendor.verified && !vendor.suspended);
    const suspendedVendors = state.vendors.filter(vendor => vendor.suspended);
    const active = activeProducts();
    const draft = state.products.filter(product => product.status === 'draft' && !product.deleted);
    const categories = new Set(active.map(product => product.category).filter(Boolean));
    const pendingOrderRows = openOrders();
    const customerSuspended = state.customers.filter(customer => customer.suspended).length;
    const nonCancelled = state.orders.filter(order => lower(order.status) !== 'cancelled');
    const gmv = nonCancelled.reduce((sum, order) => sum + (Number(order.total) || 0), 0);
    const average = nonCancelled.length ? gmv / nonCancelled.length : 0;

    target.innerHTML = [
      JN.statCard({
        icon: 'users',
        label: 'Customers',
        value: state.customers.length,
        note: customerSuspended
          ? `${state.customers.length - customerSuspended} active · ${customerSuspended} suspended`
          : 'Registered buyer accounts',
        tone: 'primary'
      }),
      JN.statCard({
        icon: 'vendors',
        label: 'Vendors',
        value: state.vendors.length,
        note: `${verifiedVendors.length} verified · ${pendingVendors.length} pending${suspendedVendors.length ? ` · ${suspendedVendors.length} suspended` : ''}`,
        tone: 'success'
      }),
      JN.statCard({
        icon: 'products',
        label: 'Active products',
        value: active.length,
        note: `${draft.length} drafts · ${categories.size} categories live`,
        tone: 'info'
      }),
      JN.statCard({
        icon: 'orders',
        label: 'Orders',
        value: state.orders.length,
        note: `${pendingOrderRows.length} open · ${state.orders.length - pendingOrderRows.length} closed`,
        tone: 'warning'
      }),
      JN.statCard({
        icon: 'revenue',
        label: 'Order value',
        value: JN.compactMoney(gmv),
        note: `Average ${JN.formatPrice(average)} per vendor order`,
        tone: 'success'
      })
    ].join('');
  }

  function renderVerificationQueue() {
    const target = document.getElementById('verificationQueue');
    if (!target) return;

    const pending = state.vendors
      .filter(vendor => !vendor.verified && !vendor.suspended)
      .sort((a, b) => new Date(a.joined_at || 0) - new Date(b.joined_at || 0))
      .slice(0, 6);

    if (!pending.length) {
      target.innerHTML = JN.emptyState('check', 'All caught up', 'Every vendor store in the queue has been reviewed.');
      return;
    }

    target.innerHTML = `<div class="queue-list">${pending.map(vendor => {
      const name = vendor.store_name || vendor.name || 'Vendor store';
      return `<div class="queue-item">
        <span class="queue-avatar" aria-hidden="true">${JN.esc(JN.initials(name))}</span>
        <div class="queue-copy">
          <strong>${JN.esc(name)}</strong>
          <span>${JN.esc(vendor.region || 'Region not set')} · joined ${JN.esc(JN.formatDate(vendor.joined_at))}</span>
          <span>${JN.esc(vendor.email || '')}</span>
        </div>
        <div class="queue-actions">
          <button type="button" class="btn btn-primary btn-sm" data-action="verify-vendor" data-id="${JN.esc(vendor.id)}" data-verified="false">Verify</button>
        </div>
      </div>`;
    }).join('')}</div>`;
  }

  function renderStatusBreakdown() {
    const target = document.getElementById('statusBreakdown');
    if (!target) return;

    if (!state.orders.length) {
      target.innerHTML = JN.emptyState('orders', 'No orders yet', 'Order status will appear here after the first checkout.');
      return;
    }

    const statuses = ['pending', 'confirmed', 'processing', 'delivered', 'cancelled'];
    const labels = {
      pending: 'Pending',
      confirmed: 'Confirmed',
      processing: 'Processing',
      delivered: 'Delivered',
      cancelled: 'Cancelled'
    };
    const total = state.orders.length;
    target.innerHTML = `<div class="meter-list">${statuses.map(status => {
      const count = state.orders.filter(order => lower(order.status) === status).length;
      const percent = total ? Math.round((count / total) * 100) : 0;
      const tone = JN.statusTone(status);
      return `<div class="meter-row">
        <div class="meter-top"><span>${labels[status]}</span><strong>${count}</strong></div>
        <div class="meter-track"><span class="meter-fill is-${tone}" style="width:${count ? Math.max(percent, 3) : 0}%"></span></div>
      </div>`;
    }).join('')}</div>
    <p class="field-hint mt-sm">${total} order ${total === 1 ? 'row' : 'rows'} in the last 300 records.</p>`;
  }

  function ordersTableHtml(orders, options) {
    const settings = options || {};
    if (!orders.length) {
      return JN.emptyState('orders', settings.emptyTitle || 'No orders found', settings.emptyText || 'Orders will appear here as customers check out.');
    }

    return `<table class="data-table">
      <caption class="sr-only">Marketplace orders</caption>
      <thead><tr>
        <th scope="col">Order</th>
        <th scope="col">Customer</th>
        <th scope="col">Vendor</th>
        <th scope="col">Total</th>
        <th scope="col">Status</th>
        <th scope="col">Date</th>
        <th scope="col" class="is-right">Action</th>
      </tr></thead>
      <tbody>${orders.map(order => `<tr>
        <td><span class="mono">#${JN.esc(order.group_id || String(order.id || '').slice(0, 8))}</span></td>
        <td>
          <strong>${JN.esc(JN.orderCustomerName(order.customer) || 'Customer')}</strong>
          <span class="table-sub">${JN.esc(order.customer_email || '')}</span>
        </td>
        <td>${JN.esc(vendorNameFor(order.vendor_email))}</td>
        <td class="table-money">${JN.formatPrice(order.total)}</td>
        <td>${JN.statusPill(order.status)}</td>
        <td>${JN.esc(JN.formatDate(order.date))}</td>
        <td class="is-right"><button type="button" class="btn btn-outline btn-sm" data-action="view-order" data-id="${JN.esc(order.id)}">View</button></td>
      </tr>`).join('')}</tbody>
    </table>`;
  }

  function renderRecentOrders() {
    const target = document.getElementById('recentOrders');
    if (!target) return;
    target.innerHTML = ordersTableHtml(state.orders.slice(0, 6), {
      emptyTitle: 'No orders yet',
      emptyText: 'The latest customer orders will appear here.'
    });
  }

  function renderTopVendors() {
    const target = document.getElementById('topVendors');
    if (!target) return;

    const totals = new Map();
    state.orders.forEach(order => {
      if (lower(order.status) === 'cancelled') return;
      const key = lower(order.vendor_email);
      if (!key) return;
      const current = totals.get(key) || { email: order.vendor_email, total: 0, orders: 0 };
      current.total += Number(order.total) || 0;
      current.orders += 1;
      totals.set(key, current);
    });

    const ranked = Array.from(totals.values()).sort((a, b) => b.total - a.total).slice(0, 5);
    if (!ranked.length) {
      target.innerHTML = JN.emptyState('vendors', 'No sales yet', 'Vendor rankings appear after the first order.');
      return;
    }

    target.innerHTML = `<div class="rank-list">${ranked.map((vendor, index) => `<div class="rank-item">
      <span class="rank-number">${index + 1}</span>
      <div class="rank-copy">
        <strong>${JN.esc(vendorNameFor(vendor.email))}</strong>
        <span>${vendor.orders} ${vendor.orders === 1 ? 'order' : 'orders'}</span>
      </div>
      <span class="rank-value">${JN.compactMoney(vendor.total)}</span>
    </div>`).join('')}</div>`;
  }

  function renderCategoryMix() {
    const target = document.getElementById('categoryMix');
    if (!target) return;

    const active = activeProducts();
    if (!active.length) {
      target.innerHTML = JN.emptyState('products', 'No live products', 'Active listings will be grouped by category here.');
      return;
    }

    const counts = new Map();
    active.forEach(product => {
      const key = product.category || 'other';
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    const ranked = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const total = active.length;

    target.innerHTML = `<div class="meter-list">${ranked.map(([category, count]) => {
      const percent = Math.round((count / total) * 100);
      return `<div class="meter-row">
        <div class="meter-top"><span>${JN.esc(JN.categoryLabel(category))}</span><strong>${count}</strong></div>
        <div class="meter-track"><span class="meter-fill" style="width:${Math.max(percent, 3)}%"></span></div>
      </div>`;
    }).join('')}</div>`;
  }

  function filteredVendors() {
    const term = lower(document.getElementById('vendorSearch') && document.getElementById('vendorSearch').value);
    const status = (document.getElementById('vendorStatusFilter') && document.getElementById('vendorStatusFilter').value) || 'all';

    return state.vendors
      .filter(vendor => {
        const haystack = [vendor.store_name, vendor.name, vendor.email, vendor.region, vendor.phone]
          .map(lower)
          .join(' ');
        if (term && !haystack.includes(term)) return false;
        if (status === 'pending') return !vendor.verified && !vendor.suspended;
        if (status === 'verified') return Boolean(vendor.verified) && !vendor.suspended;
        if (status === 'suspended') return Boolean(vendor.suspended);
        return true;
      })
      .sort((a, b) => {
        const aOpen = !a.verified && !a.suspended ? 0 : 1;
        const bOpen = !b.verified && !b.suspended ? 0 : 1;
        return aOpen - bOpen || new Date(b.joined_at || 0) - new Date(a.joined_at || 0);
      });
  }

  function productCountFor(email) {
    return state.products.filter(product => lower(product.vendor_email) === lower(email) && !product.deleted).length;
  }

  function renderVendors() {
    const target = document.getElementById('vendorsTable');
    if (!target) return;

    const vendors = filteredVendors();
    const count = document.getElementById('vendorCount');
    if (count) count.textContent = `${vendors.length} of ${state.vendors.length} vendors`;

    if (!vendors.length) {
      target.innerHTML = JN.emptyState('vendors', 'No vendors match', 'Try a different search term or status filter.');
      return;
    }

    target.innerHTML = `<table class="data-table">
      <caption class="sr-only">Vendor directory</caption>
      <thead><tr>
        <th scope="col">Store</th>
        <th scope="col">Contact</th>
        <th scope="col">Region</th>
        <th scope="col">Products</th>
        <th scope="col">Status</th>
        <th scope="col">Joined</th>
        <th scope="col" class="is-right">Actions</th>
      </tr></thead>
      <tbody>${vendors.map(vendor => {
        const name = vendor.store_name || vendor.name || 'Vendor store';
        const photo = JN.safeUrl(vendor.photo);
        const status = vendor.suspended
          ? JN.statusPill('suspended', 'Suspended')
          : vendor.verified
            ? JN.statusPill('verified', 'Verified')
            : JN.statusPill('pending', 'Pending');
        const mainAction = vendor.suspended
          ? `<button type="button" class="btn btn-primary btn-sm" data-action="toggle-vendor-suspend" data-id="${JN.esc(vendor.id)}" data-suspended="true">Reactivate</button>`
          : `<button type="button" class="btn ${vendor.verified ? 'btn-outline' : 'btn-primary'} btn-sm" data-action="verify-vendor" data-id="${JN.esc(vendor.id)}" data-verified="${vendor.verified ? 'true' : 'false'}">${vendor.verified ? 'Unverify' : 'Verify'}</button>`;
        const suspendAction = vendor.suspended
          ? ''
          : `<button type="button" class="btn btn-ghost btn-sm" data-action="toggle-vendor-suspend" data-id="${JN.esc(vendor.id)}" data-suspended="false">Suspend</button>`;

        return `<tr>
          <td>
            <div class="table-primary">
              ${photo
                ? `<img src="${JN.esc(photo)}" alt="" loading="lazy" width="42" height="42">`
                : `<span class="avatar avatar-sm" aria-hidden="true">${JN.esc(JN.initials(name))}</span>`}
              <div class="table-copy">
                <strong>${JN.esc(name)}</strong>
                <span>${JN.esc(JN.vendorTypeLabel(vendor.vendor_type))}</span>
              </div>
            </div>
          </td>
          <td>
            <strong>${JN.esc(vendor.email || '—')}</strong>
            <span class="table-sub">${JN.esc(vendor.phone || 'No phone')}</span>
          </td>
          <td>${JN.esc(vendor.region || '—')}</td>
          <td>${productCountFor(vendor.email)}</td>
          <td>${status}</td>
          <td>${JN.esc(JN.formatDate(vendor.joined_at))}</td>
          <td>
            <div class="table-actions">
              <button type="button" class="btn btn-ghost btn-sm" data-action="filter-vendor-products" data-email="${JN.esc(vendor.email || '')}">Products</button>
              ${suspendAction}
              ${mainAction}
            </div>
          </td>
        </tr>`;
      }).join('')}</tbody>
    </table>`;
  }

  function customerOrderCount(customer) {
    return state.orders.filter(order =>
      (order.customer_id && customer.id && order.customer_id === customer.id) ||
      (order.customer_email && customer.email && lower(order.customer_email) === lower(customer.email))
    ).length;
  }

  function renderCustomers() {
    const target = document.getElementById('customersTable');
    if (!target) return;

    const term = lower(document.getElementById('customerSearch') && document.getElementById('customerSearch').value);
    const customers = state.customers.filter(customer => {
      if (!term) return true;
      return [customer.name, customer.email, customer.phone]
        .map(lower)
        .join(' ')
        .includes(term);
    });

    const count = document.getElementById('customerCount');
    if (count) count.textContent = `${customers.length} of ${state.customers.length} customers`;

    if (!customers.length) {
      target.innerHTML = JN.emptyState('users', 'No customers found', state.customers.length ? 'Try a different search term.' : 'Customer accounts will appear here after registration.');
      return;
    }

    target.innerHTML = `<table class="data-table">
      <caption class="sr-only">Customer directory</caption>
      <thead><tr>
        <th scope="col">Customer</th>
        <th scope="col">Email</th>
        <th scope="col">Phone</th>
        <th scope="col">Orders</th>
        <th scope="col">Joined</th>
        <th scope="col">Standing</th>
        <th scope="col" class="is-right">Action</th>
      </tr></thead>
      <tbody>${customers.map(customer => `<tr>
        <td>
          <div class="table-primary">
            <span class="avatar avatar-sm" aria-hidden="true">${JN.esc(JN.initials(customer.name || customer.email || 'Customer'))}</span>
            <div class="table-copy"><strong>${JN.esc(customer.name || 'Customer')}</strong><span>Buyer account</span></div>
          </div>
        </td>
        <td>${JN.esc(customer.email || '—')}</td>
        <td>${JN.esc(customer.phone || '—')}</td>
        <td>${customerOrderCount(customer)}</td>
        <td>${JN.esc(JN.formatDate(customer.joined_at))}</td>
        <td>${customer.suspended ? JN.statusPill('suspended', 'Suspended') : JN.statusPill('active', 'Active')}</td>
        <td class="is-right">
          <button type="button" class="btn ${customer.suspended ? 'btn-primary' : 'btn-ghost'} btn-sm" data-action="toggle-customer-suspend" data-id="${JN.esc(customer.id)}" data-suspended="${customer.suspended ? 'true' : 'false'}">${customer.suspended ? 'Reactivate' : 'Suspend'}</button>
        </td>
      </tr>`).join('')}</tbody>
    </table>`;
  }

  function filteredProducts() {
    const term = lower(document.getElementById('productSearch') && document.getElementById('productSearch').value);
    const category = (document.getElementById('productCategoryFilter') && document.getElementById('productCategoryFilter').value) || 'all';
    const status = (document.getElementById('productStatusFilter') && document.getElementById('productStatusFilter').value) || 'all';

    return state.products.filter(product => {
      if (term) {
        const haystack = [product.name, product.vendor, product.vendor_email, product.category, JN.categoryLabel(product.category)]
          .map(lower)
          .join(' ');
        if (!haystack.includes(term)) return false;
      }
      if (category !== 'all' && lower(product.category) !== category) return false;
      if (status === 'archived') return Boolean(product.deleted);
      if (status === 'active') return !product.deleted && lower(product.status) === 'active';
      if (status === 'draft') return !product.deleted && lower(product.status) === 'draft';
      if (status === 'inactive') return !product.deleted && lower(product.status) === 'inactive';
      return true;
    });
  }

  function renderProducts() {
    const target = document.getElementById('productsTable');
    if (!target) return;

    const products = filteredProducts();
    const count = document.getElementById('productCount');
    if (count) count.textContent = `${products.length} of ${state.products.length} products`;

    if (!products.length) {
      target.innerHTML = JN.emptyState('products', 'No products found', state.products.length ? 'Try a different search or filter.' : 'Products will appear here as vendors add them.');
      return;
    }

    target.innerHTML = `<table class="data-table">
      <caption class="sr-only">Marketplace product catalogue</caption>
      <thead><tr>
        <th scope="col">Product</th>
        <th scope="col">Vendor</th>
        <th scope="col">Price</th>
        <th scope="col">Stock</th>
        <th scope="col">Status</th>
        <th scope="col">Listed</th>
        <th scope="col" class="is-right">Action</th>
      </tr></thead>
      <tbody>${products.map(product => {
        const image = JN.safeUrl(product.image) || 'assets/product-placeholder.svg';
        const status = product.deleted ? JN.statusPill('archived', 'Archived') : JN.statusPill(product.status || 'active');
        const stock = Number(product.stock) || 0;
        return `<tr>
          <td>
            <div class="table-primary">
              <img src="${JN.esc(image)}" alt="" loading="lazy" width="42" height="42" onerror="this.onerror=null;this.src='assets/product-placeholder.svg'">
              <div class="table-copy">
                <strong>${JN.esc(product.name || 'Untitled product')}</strong>
                <span>${JN.esc(JN.categoryLabel(product.category))} · per ${JN.esc(product.unit || 'unit')}</span>
              </div>
            </div>
          </td>
          <td>${JN.esc(product.vendor || vendorNameFor(product.vendor_email))}</td>
          <td class="table-money">${JN.formatPrice(product.price)}</td>
          <td>${stock <= 0 ? '<span class="low-stock">Out of stock</span>' : stock <= 10 ? `<span class="low-stock">${stock} left</span>` : stock}</td>
          <td>${status}</td>
          <td>${JN.esc(JN.formatDate(product.created_at))}</td>
          <td class="is-right">
            <button type="button" class="btn ${product.deleted ? 'btn-primary' : 'btn-ghost'} btn-sm" data-action="toggle-product-archive" data-id="${JN.esc(product.id)}" data-archived="${product.deleted ? 'true' : 'false'}">${product.deleted ? 'Restore' : 'Archive'}</button>
          </td>
        </tr>`;
      }).join('')}</tbody>
    </table>`;
  }

  function filteredOrders() {
    const term = lower(document.getElementById('orderSearch') && document.getElementById('orderSearch').value);
    const status = (document.getElementById('orderStatusFilter') && document.getElementById('orderStatusFilter').value) || 'all';

    return state.orders.filter(order => {
      if (status !== 'all' && lower(order.status) !== status) return false;
      if (!term) return true;
      return [
        order.group_id,
        order.id,
        order.customer_email,
        JN.orderCustomerName(order.customer),
        order.vendor_email,
        vendorNameFor(order.vendor_email)
      ].map(lower).join(' ').includes(term);
    });
  }

  function renderOrders() {
    const target = document.getElementById('ordersTable');
    if (!target) return;

    const orders = filteredOrders();
    const count = document.getElementById('orderCount');
    if (count) count.textContent = `${orders.length} of ${state.orders.length} orders`;

    target.innerHTML = ordersTableHtml(orders, {
      emptyTitle: 'No orders found',
      emptyText: state.orders.length ? 'Try a different search or status filter.' : 'Orders will appear here after checkout.'
    });
  }

  function paymentOf(order) {
    return order && order.payment && typeof order.payment === 'object' ? order.payment : {};
  }

  function paymentStatusOf(order) {
    return lower(paymentOf(order).status || 'pending');
  }

  function isCashPayment(order) {
    return ['cash_on_delivery', 'mpesa_on_delivery'].includes(lower(paymentOf(order).method))
      || !JN.paymentCollectsToPlatform(order);
  }

  function commissionFor(order) {
    const total = Number(order.total) || 0;
    if (order.commission_amount != null) return Number(order.commission_amount) || 0;
    const rate = order.commission_rate == null ? 10 : Number(order.commission_rate) || 0;
    return Math.round(total * rate) / 100;
  }

  function payableFor(order) {
    const total = Number(order.total) || 0;
    if (order.vendor_payable != null) return Number(order.vendor_payable) || 0;
    return Math.max(0, Math.round((total - commissionFor(order)) * 100) / 100);
  }

  function vendorRowFor(email) {
    return state.vendors.find(vendor => lower(vendor.email) === lower(email)) || null;
  }

  function awaitingPaymentGroups() {
    const groups = new Map();

    state.orders.forEach(order => {
      if (paymentStatusOf(order) !== 'submitted') return;
      const key = order.group_id || String(order.id);
      if (!groups.has(key)) {
        groups.set(key, {
          key,
          orders: [],
          total: 0,
          commission: 0,
          payment: paymentOf(order),
          vendors: new Set()
        });
      }
      const group = groups.get(key);
      group.orders.push(order);
      group.total += Number(order.total) || 0;
      group.commission += commissionFor(order);
      group.vendors.add(order.vendor_email);
      if (!group.payment.customer_reference && paymentOf(order).customer_reference) {
        group.payment = paymentOf(order);
      }
    });

    return Array.from(groups.values()).map(group => Object.assign({}, group, {
      vendors: Array.from(group.vendors).filter(Boolean),
      customer: JN.orderCustomerName(orderCustomer(group.orders[0])) || 'Customer'
    }));
  }

  function orderCustomer(order) {
    return order && order.customer && typeof order.customer === 'object' ? order.customer : {};
  }

  function settlementRows() {
    const rows = new Map();

    state.orders.forEach(order => {
      const email = lower(order.vendor_email);
      if (!email) return;

      if (!rows.has(email)) {
        rows.set(email, {
          email: order.vendor_email,
          gross: 0,
          commission: 0,
          payoutDue: 0,
          payoutCount: 0,
          codDue: 0,
          codCount: 0
        });
      }

      const row = rows.get(email);
      const status = lower(order.status);
      if (status !== 'cancelled') {
        row.gross += Number(order.total) || 0;
        row.commission += commissionFor(order);
      }

      if (
        JN.paymentCollectsToPlatform(order)
        && paymentStatusOf(order) === 'paid'
        && ['delivered', 'completed'].includes(status)
        && JN.orderPayoutStatus(order) === 'unpaid'
      ) {
        row.payoutDue += payableFor(order);
        row.payoutCount += 1;
      }

      if (
        isCashPayment(order)
        && paymentStatusOf(order) === 'paid'
        && ['delivered', 'completed'].includes(status)
        && order.commission_settled !== true
      ) {
        row.codDue += commissionFor(order);
        row.codCount += 1;
      }
    });

    return Array.from(rows.values());
  }

  function renderPaymentStats() {
    const target = document.getElementById('paymentStats');
    if (!target) return;

    const awaiting = awaitingPaymentGroups();
    const settlements = settlementRows();
    const commissionReceived = state.orders
      .filter(order => JN.paymentCollectsToPlatform(order) && paymentStatusOf(order) === 'paid')
      .reduce((sum, order) => sum + commissionFor(order), 0);
    const payoutDue = settlements.reduce((sum, row) => sum + row.payoutDue, 0);
    const codDue = settlements.reduce((sum, row) => sum + row.codDue, 0);

    target.innerHTML = [
      JN.statCard({
        icon: 'check',
        label: 'Awaiting verification',
        value: awaiting.length,
        note: awaiting.length ? 'Manual reference checks in the queue' : 'No payment references waiting',
        tone: awaiting.length ? 'warning' : 'success'
      }),
      JN.statCard({
        icon: 'money',
        label: 'Commission received',
        value: JN.compactMoney(commissionReceived),
        note: 'Retained from verified online payments',
        tone: 'success'
      }),
      JN.statCard({
        icon: 'revenue',
        label: 'Payouts due',
        value: JN.compactMoney(payoutDue),
        note: 'Net earnings for delivered online orders',
        tone: payoutDue > 0 ? 'warning' : 'success'
      }),
      JN.statCard({
        icon: 'alert',
        label: 'COD commission due',
        value: JN.compactMoney(codDue),
        note: 'Owed by vendors from cash orders',
        tone: codDue > 0 ? 'warning' : 'success'
      })
    ].join('');
  }

  function renderPaymentQueue() {
    const target = document.getElementById('paymentQueue');
    const count = document.getElementById('paymentQueueCount');
    if (!target) return;

    const groups = awaitingPaymentGroups();
    if (count) count.textContent = `${groups.length} ${JN.plural(groups.length, 'order')} waiting`;

    if (!groups.length) {
      target.innerHTML = JN.emptyState('check', 'No payments to verify', 'When a customer submits an online payment reference it will appear here.');
      return;
    }

    target.innerHTML = `<div class="payment-queue-list">${groups.map(group => {
      const payment = group.payment || {};
      const customer = group.customer;
      const vendors = group.vendors.map(vendorNameFor).join(', ');
      return `<article class="payment-queue-card">
        <div class="payment-queue-head">
          <div>
            <strong>#${JN.esc(group.key)} · ${JN.esc(customer)}</strong>
            <span class="table-sub">${JN.esc(vendors || 'Marketplace vendors')}</span>
          </div>
          <span class="table-money">${JN.formatPrice(group.total)}</span>
        </div>
        <div class="payment-queue-meta">
          <div><span>Method</span><strong>${JN.esc(JN.paymentLabel(payment.method))}</strong></div>
          <div><span>Reference</span><strong class="mono">${JN.esc(payment.customer_reference || '—')}</strong></div>
          <div><span>Payer phone</span><strong>${JN.esc(payment.payer_phone || '—')}</strong></div>
          <div><span>Submitted</span><strong>${JN.esc(JN.formatDateTime(payment.submitted_at))}</strong></div>
        </div>
        ${payment.customer_note ? `<p class="field-hint">Customer note: ${JN.esc(payment.customer_note)}</p>` : ''}
        <div class="payment-queue-actions">
          <button type="button" class="btn btn-primary btn-sm" data-action="review-payment" data-group="${JN.esc(group.key)}" data-approve="true">Approve payment</button>
          <button type="button" class="btn btn-danger btn-sm" data-action="review-payment" data-group="${JN.esc(group.key)}" data-approve="false">Reject</button>
        </div>
      </article>`;
    }).join('')}</div>`;
  }

  function renderPaymentAccounts() {
    const target = document.getElementById('paymentAccounts');
    if (!target) return;

    const accounts = state.paymentAccounts.slice().sort((a, b) =>
      (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0));

    if (!accounts.length) {
      target.innerHTML = JN.emptyState('alert', 'No payment accounts', 'The payment methods could not be loaded. Refresh the console or run the payments SQL in Supabase.');
      return;
    }

    target.innerHTML = `<div class="account-grid">${accounts.map(account => {
      const collects = account.collects_to_platform !== false;
      const ready = Boolean(account.account_name && account.account_number);
      return `<form class="payment-account-form account-card" data-id="${JN.esc(account.id)}" data-collects="${collects}" novalidate>
        <div class="account-card-head">
          <div>
            <strong>${JN.esc(account.label || JN.paymentLabel(account.method))}</strong>
            <span class="table-sub">${collects ? 'Collected by JengaNasi, paid out to vendors' : 'Paid directly to the vendor'}</span>
          </div>
          <label class="account-active">
            <input type="checkbox" name="active"${account.active ? ' checked' : ''}>
            <span>Active</span>
          </label>
        </div>
        <div class="account-fields">
          ${collects ? `
            <label class="field">
              <span>Account name</span>
              <input name="accountName" type="text" maxlength="120" autocomplete="off" value="${JN.esc(account.account_name || '')}" placeholder="e.g. JengaNasi Tanzania Ltd">
            </label>
            <label class="field">
              <span>Account number</span>
              <input name="accountNumber" type="text" maxlength="60" autocomplete="off" inputmode="text" value="${JN.esc(account.account_number || '')}" placeholder="Mobile money or bank account number">
            </label>` : '<p class="field-hint">Cash is handed to the vendor at delivery. The vendor then pays JengaNasi commission.</p>'}
          <label class="field">
            <span>Checkout instructions</span>
            <textarea name="instructions" rows="2" maxlength="400">${JN.esc(account.instructions || '')}</textarea>
          </label>
        </div>
        <div class="form-actions">
          <button type="submit" class="btn btn-primary btn-sm">Save account</button>
          ${collects ? `<span class="field-hint">${ready ? 'Ready for checkout' : 'Account name and number are required before activation.'}</span>` : ''}
        </div>
      </form>`;
    }).join('')}</div>`;
  }

  function renderVendorSettlements() {
    const target = document.getElementById('vendorSettlements');
    const count = document.getElementById('vendorSettlementCount');
    if (!target) return;

    const pending = settlementRows()
      .filter(row => row.payoutDue > 0 || row.codDue > 0)
      .sort((a, b) => (b.payoutDue + b.codDue) - (a.payoutDue + a.codDue));

    if (count) count.textContent = `${pending.length} ${JN.plural(pending.length, 'vendor')}`;

    if (!pending.length) {
      target.innerHTML = JN.emptyState('check', 'All settlements are clear', 'Delivered online orders will appear here once they are ready for vendor payout.');
      return;
    }

    target.innerHTML = `<div class="settlement-list">${pending.map(row => {
      const vendor = vendorRowFor(row.email);
      const account = vendor && (vendor.payout_account_number || vendor.payout_account_name)
        ? [JN.paymentLabel(vendor.payout_method), vendor.payout_account_name, vendor.payout_account_number]
            .filter(Boolean).join(' · ')
        : 'No payout details on file';
      return `<article class="settlement-card">
        <div class="settlement-head">
          <div>
            <strong>${JN.esc(vendorNameFor(row.email))}</strong>
            <span class="table-sub">${JN.esc(row.email)}</span>
          </div>
          <span class="field-hint">${JN.esc(account)}</span>
        </div>
        <div class="settlement-metrics">
          <div class="settlement-metric">
            <span>Payout due</span>
            <strong>${JN.formatPrice(row.payoutDue)}</strong>
            <small>${row.payoutCount} delivered online ${JN.plural(row.payoutCount, 'order')}</small>
          </div>
          <div class="settlement-metric">
            <span>Cash commission due</span>
            <strong>${JN.formatPrice(row.codDue)}</strong>
            <small>${row.codCount} delivered cash ${JN.plural(row.codCount, 'order')}</small>
          </div>
          <div class="settlement-metric">
            <span>Commission earned</span>
            <strong>${JN.formatPrice(row.commission)}</strong>
            <small>${JN.formatPrice(row.gross)} gross sales</small>
          </div>
        </div>
        <div class="settlement-actions">
          ${row.payoutDue > 0 ? `<button type="button" class="btn btn-primary btn-sm" data-action="payout-vendor" data-email="${JN.esc(row.email)}">Record payout · ${JN.formatPrice(row.payoutDue)}</button>` : ''}
          ${row.codDue > 0 ? `<button type="button" class="btn btn-outline btn-sm" data-action="settle-cod-commission" data-email="${JN.esc(row.email)}">Settle cash commission · ${JN.formatPrice(row.codDue)}</button>` : ''}
        </div>
      </article>`;
    }).join('')}</div>`;
  }

  function renderCommissionRates() {
    const target = document.getElementById('commissionRates');
    if (!target) return;

    if (!state.vendors.length) {
      target.innerHTML = JN.emptyState('vendors', 'No vendors loaded', 'Refresh the console to load vendor commission rates.');
      return;
    }

    const settlements = new Map(settlementRows().map(row => [lower(row.email), row]));
    const vendors = state.vendors.slice().sort((a, b) =>
      String(a.store_name || a.name || a.email).localeCompare(String(b.store_name || b.name || b.email)));

    target.innerHTML = `<table class="data-table">
      <caption class="sr-only">Vendor commission rates</caption>
      <thead><tr>
        <th scope="col">Store</th>
        <th scope="col">Gross sales</th>
        <th scope="col">Commission</th>
        <th scope="col">Rate</th>
        <th scope="col" class="is-right">Action</th>
      </tr></thead>
      <tbody>${vendors.map(vendor => {
        const stats = settlements.get(lower(vendor.email)) || { gross: 0, commission: 0 };
        const inputId = `commissionRate-${vendor.id}`;
        const rate = vendor.commission_rate == null ? 10 : Number(vendor.commission_rate);
        return `<tr>
          <td>
            <strong>${JN.esc(vendor.store_name || vendor.name || prettifyEmail(vendor.email))}</strong>
            <span class="table-sub">${JN.esc(vendor.email || '')}</span>
          </td>
          <td class="table-money">${JN.formatPrice(stats.gross)}</td>
          <td class="table-money">${JN.formatPrice(stats.commission)}</td>
          <td>
            <label class="sr-only" for="${JN.esc(inputId)}">Commission rate for ${JN.esc(vendor.store_name || vendor.name || vendor.email)}</label>
            <input id="${JN.esc(inputId)}" class="rate-input" type="number" min="0" max="100" step="0.5" value="${JN.esc(rate)}" inputmode="decimal"> <span class="field-hint">%</span>
          </td>
          <td class="is-right">
            <button type="button" class="btn btn-outline btn-sm" data-action="save-commission" data-id="${JN.esc(vendor.id)}" data-input="${JN.esc(inputId)}">Save rate</button>
          </td>
        </tr>`;
      }).join('')}</tbody>
    </table>`;
  }

  function renderPayments() {
    renderPaymentStats();
    renderPaymentQueue();
    renderPaymentAccounts();
    renderVendorSettlements();
    renderCommissionRates();
  }

  async function reviewPayment(groupId, approve) {
    if (!groupId) return;
    let note = '';

    if (approve) {
      if (!window.confirm(`Approve this payment and mark order #${groupId} as paid?`)) return;
    } else {
      const reason = window.prompt(`Reason for rejecting the payment for order #${groupId} (optional):`, '');
      if (reason === null) return;
      note = reason;
    }

    JN.showLoading(approve ? 'Approving payment…' : 'Rejecting payment…');
    try {
      const { error } = await JN.client.rpc('review_order_payment', {
        p_group_id: groupId,
        p_approve: approve,
        p_note: note
      });
      if (error) throw error;
      JN.toast(approve ? 'Payment verified. The order is now marked paid.' : 'Payment rejected. The customer can resubmit a reference.', 'success');
      JN.closeModal('orderDetailModal');
      await loadData({ silent: true });
    } catch (error) {
      console.error('Payment review failed:', error);
      JN.toast('Could not review the payment: ' + (error.message || 'Unknown error'), 'danger');
    } finally {
      JN.hideLoading();
    }
  }

  async function savePaymentAccount(event, form) {
    event.preventDefault();
    const id = form.dataset.id;
    const account = state.paymentAccounts.find(item => String(item.id) === String(id));
    if (!account) {
      JN.toast('This payment account is no longer available. Refresh the console.', 'warning');
      return;
    }

    const collects = account.collects_to_platform !== false;
    const name = String(form.elements.namedItem('accountName')?.value || '').trim();
    const number = String(form.elements.namedItem('accountNumber')?.value || '').trim();
    const instructions = String(form.elements.namedItem('instructions')?.value || '').trim();
    const active = Boolean(form.elements.namedItem('active')?.checked);

    if (active && collects && (!name || !number)) {
      JN.toast('Add the account name and number before activating this method.', 'warning');
      return;
    }

    const submit = form.querySelector('button[type="submit"]');
    if (submit) submit.disabled = true;
    JN.showLoading('Saving receiving account…');

    try {
      const { data, error } = await JN.client.from('payment_accounts')
        .update({
          account_name: name || null,
          account_number: number || null,
          instructions: instructions || null,
          active,
          updated_at: new Date().toISOString()
        })
        .eq('id', account.id)
        .select('id,method,active')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('This receiving account could not be updated.');
      JN.toast(active && collects ? 'Receiving account saved and active at checkout.' : 'Receiving account saved.', 'success');
      await loadData({ silent: true });
    } catch (error) {
      console.error('Payment account save failed:', error);
      JN.toast('Could not save the receiving account: ' + (error.message || 'Unknown error'), 'danger');
    } finally {
      if (submit) submit.disabled = false;
      JN.hideLoading();
    }
  }

  async function recordVendorPayout(email) {
    const row = settlementRows().find(item => lower(item.email) === lower(email));
    if (!row || row.payoutDue <= 0) {
      JN.toast('This vendor has no delivered online orders awaiting payout.', 'warning');
      return;
    }

    const reference = window.prompt(`Record a payout of ${JN.formatPrice(row.payoutDue)} to ${vendorNameFor(email)}.\n\nEnter the transaction reference:`, '');
    if (reference === null) return;
    if (reference.trim().length < 3) {
      JN.toast('Enter the payout transaction reference.', 'warning');
      return;
    }
    const note = window.prompt('Payout note (optional):', '') || '';

    JN.showLoading('Recording vendor payout…');
    try {
      const { data, error } = await JN.client.rpc('record_vendor_payout', {
        p_vendor_email: email,
        p_reference: reference.trim(),
        p_note: note.trim()
      });
      if (error) throw error;
      const payoutId = data && data.payout_id ? ` ${data.payout_id}` : '';
      JN.toast(`Vendor payout recorded${payoutId}.`, 'success');
      await loadData({ silent: true });
    } catch (error) {
      console.error('Vendor payout failed:', error);
      JN.toast('Could not record the payout: ' + (error.message || 'Unknown error'), 'danger');
    } finally {
      JN.hideLoading();
    }
  }

  async function settleCodCommission(email) {
    const row = settlementRows().find(item => lower(item.email) === lower(email));
    if (!row || row.codDue <= 0) {
      JN.toast('This vendor has no cash commission due.', 'warning');
      return;
    }

    const reference = window.prompt(`Record ${JN.formatPrice(row.codDue)} in commission received from ${vendorNameFor(email)}.\n\nEnter the transaction reference:`, '');
    if (reference === null) return;
    if (reference.trim().length < 3) {
      JN.toast('Enter the commission transaction reference.', 'warning');
      return;
    }
    const note = window.prompt('Settlement note (optional):', '') || '';

    JN.showLoading('Settling cash commission…');
    try {
      const { error } = await JN.client.rpc('settle_cod_commission', {
        p_vendor_email: email,
        p_reference: reference.trim(),
        p_note: note.trim()
      });
      if (error) throw error;
      JN.toast('Cash commission marked as received.', 'success');
      await loadData({ silent: true });
    } catch (error) {
      console.error('COD commission settlement failed:', error);
      JN.toast('Could not settle the commission: ' + (error.message || 'Unknown error'), 'danger');
    } finally {
      JN.hideLoading();
    }
  }

  async function saveCommissionRate(vendorId, value) {
    const vendor = state.vendors.find(item => String(item.id) === String(vendorId));
    if (!vendor) {
      JN.toast('This vendor is no longer available. Refresh the console.', 'warning');
      return;
    }

    const rate = Number(value);
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
      JN.toast('Commission must be between 0 and 100 percent.', 'warning');
      return;
    }

    JN.showLoading('Saving commission rate…');
    try {
      const { data, error } = await JN.client.from('vendors')
        .update({ commission_rate: rate })
        .eq('id', vendor.id)
        .select('id,commission_rate')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('This vendor commission rate could not be updated.');
      vendor.commission_rate = Number(data.commission_rate);
      renderCommissionRates();
      JN.toast(`Commission rate for ${vendor.store_name || vendor.name || vendor.email} set to ${rate}%.`, 'success');
    } catch (error) {
      console.error('Commission rate save failed:', error);
      JN.toast('Could not save the commission rate: ' + (error.message || 'Unknown error'), 'danger');
    } finally {
      JN.hideLoading();
    }
  }

  function showOrderDetail(orderId) {
    const order = state.orders.find(item => String(item.id) === String(orderId));
    if (!order) {
      JN.toast('This order is no longer available.', 'warning');
      return;
    }

    const customer = order.customer && typeof order.customer === 'object' ? order.customer : {};
    const delivery = order.delivery && typeof order.delivery === 'object' ? order.delivery : {};
    const payment = order.payment && typeof order.payment === 'object' ? order.payment : {};
    const items = JN.asArray(order.items);
    const title = document.getElementById('orderDetailTitle');
    const body = document.getElementById('orderDetailBody');
    if (!body) return;

    if (title) title.textContent = `#${order.group_id || String(order.id).slice(0, 8)}`;

    body.innerHTML = `
      <div class="detail-head">
        <div>
          <h3>${JN.esc(JN.orderCustomerName(order.customer) || 'Customer order')}</h3>
          <p>Placed ${JN.esc(JN.formatDateTime(order.date))} · ${items.length} ${items.length === 1 ? 'line item' : 'line items'}</p>
        </div>
        ${JN.statusPill(order.status)}
      </div>
      <div class="detail-grid">
        <div class="detail-block">
          <h4>Customer</h4>
          <strong>${JN.esc(JN.orderCustomerName(order.customer) || 'Customer')}</strong>
          <span>${JN.esc(customer.email || order.customer_email || '—')}</span>
          <span>${JN.esc(customer.phone || delivery.phone || '—')}</span>
        </div>
        <div class="detail-block">
          <h4>Delivery</h4>
          <strong>${JN.esc(delivery.address || 'Address not provided')}</strong>
          <span>${JN.esc(delivery.region || 'Region not set')}</span>
          <span>${JN.esc(delivery.phone || '—')}</span>
        </div>
        <div class="detail-block">
          <h4>Payment</h4>
          <strong>${JN.esc(JN.paymentLabel(payment.method))}</strong>
          <span>${JN.paymentStatusPill(paymentStatusOf(order))}</span>
          <span>Reference: <span class="mono">${JN.esc(payment.customer_reference || '—')}</span></span>
          <span>Payer phone: ${JN.esc(payment.payer_phone || '—')}</span>
          <span>Submitted: ${JN.esc(JN.formatDateTime(payment.submitted_at))}</span>
        </div>
        <div class="detail-block">
          <h4>Commission &amp; payout</h4>
          <strong>${JN.formatPrice(commissionFor(order))} commission</strong>
          <span>Rate: ${JN.esc(order.commission_rate == null ? 10 : order.commission_rate)}%</span>
          <span>Vendor payable: ${JN.formatPrice(payableFor(order))}</span>
          <span>Payout: ${JN.esc(JN.orderPayoutStatus(order) === 'direct' ? 'Collected directly by vendor' : JN.orderPayoutStatus(order))}</span>
          <span>Vendor: ${JN.esc(vendorNameFor(order.vendor_email))}</span>
        </div>
      </div>
      <h4 class="detail-section-title">Items</h4>
      <div class="detail-items">
        ${items.length ? items.map(item => {
          const quantity = Number(item.quantity) || 0;
          const lineTotal = Number(item.line_total) || (Number(item.price) || 0) * quantity;
          return `<div class="detail-item">
            <span>${JN.esc(item.name || 'Product')} · ${quantity} × ${JN.formatPrice(item.price)} / ${JN.esc(item.unit || 'unit')}</span>
            <span>${JN.formatPrice(lineTotal)}</span>
          </div>`;
        }).join('') : '<div class="detail-item"><span>No line items recorded.</span></div>'}
      </div>
      <div class="detail-total"><span>Order total</span><strong>${JN.formatPrice(order.total)}</strong></div>
      ${paymentStatusOf(order) === 'submitted' ? `
        <h4 class="detail-section-title">Verify payment</h4>
        <div class="form-actions">
          <button type="button" class="btn btn-primary btn-sm" data-action="review-payment" data-group="${JN.esc(order.group_id || '')}" data-approve="true">Approve payment</button>
          <button type="button" class="btn btn-danger btn-sm" data-action="review-payment" data-group="${JN.esc(order.group_id || '')}" data-approve="false">Reject payment</button>
        </div>` : ''}
      <h4 class="detail-section-title">Update status</h4>
      <div class="form-actions">
        <label class="sr-only" for="adminOrderStatusSelect">Order status</label>
        <select id="adminOrderStatusSelect" class="select-field" aria-label="Order status">
          ${['pending', 'confirmed', 'processing', 'delivered', 'cancelled'].map(status =>
            `<option value="${status}"${lower(order.status) === status ? ' selected' : ''}>${status.charAt(0).toUpperCase() + status.slice(1)}</option>`
          ).join('')}
        </select>
        <button type="button" class="btn btn-primary btn-sm" data-action="update-order-status" data-id="${JN.esc(order.id)}">Save status</button>
      </div>
      <p class="field-hint mt-sm">Customers and vendors see status changes immediately.</p>
    `;

    JN.openModal('orderDetailModal');
  }

  // Moderation changes go through the server endpoint first. It verifies the
  // administrator token and works even while database policies are being
  // applied. If the endpoint is not deployed, fall back to the direct
  // Supabase client using the signed-in admin session.
  async function adminAction(action, id, payload, fallback) {
    let token = '';
    try {
      const { data } = await JN.client.auth.getSession();
      token = data && data.session && data.session.access_token;
    } catch (error) {
      token = '';
    }

    if (ADMIN_API_ENABLED && token && adminEndpointAvailable !== false) {
      try {
        const response = await fetch('/api/admin', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify(Object.assign({ action, id }, payload || {}))
        });
        if (response.ok) {
          adminEndpointAvailable = true;
          const text = await response.text();
          try {
            const body = text ? JSON.parse(text) : null;
            return body && body.data ? body.data : true;
          } catch (parseError) {
            // Not a JSON API response (for example a static rewrite).
          }
        } else if ([404, 503].includes(response.status)) {
          adminEndpointAvailable = false;
        } else {
          let message = 'The change could not be saved.';
          try {
            const body = await response.json();
            if (body && body.error) message = body.error;
          } catch (parseError) {
            message = 'The change could not be saved.';
          }
          throw new Error(message);
        }
      } catch (error) {
        if (!(error instanceof TypeError)) throw error;
        adminEndpointAvailable = false;
      }
    }

    return fallback();
  }

  async function setVendorVerified(vendorId, verified) {
    if (!vendorId) return;
    if (!verified && !window.confirm('Remove verification from this vendor? Their store will leave the public vendor directory.')) {
      return;
    }

    JN.showLoading(verified ? 'Verifying vendor…' : 'Updating vendor…');
    try {
      await adminAction('vendor.verify', vendorId, { verified }, async () => {
        const { data, error } = await JN.client.from('vendors')
          .update({ verified })
          .eq('id', vendorId)
          .select('id,verified')
          .maybeSingle();
        if (error) throw error;
        if (!data) throw new Error('Vendor not found or you do not have permission to update it.');
        return data;
      });
      JN.toast(verified ? 'Vendor verified.' : 'Vendor verification removed.', 'success');
      await loadData({ silent: true });
    } catch (error) {
      console.error('Vendor verification update failed:', error);
      JN.toast('Could not update the vendor: ' + (error.message || 'Unknown error'), 'danger');
    } finally {
      JN.hideLoading();
    }
  }

  async function setVendorSuspended(vendorId, suspended) {
    if (!vendorId) return;
    if (!window.confirm(suspended
      ? 'Suspend this vendor? Their storefront will stop accepting new business until reactivated.'
      : 'Reactivate this vendor store?')) {
      return;
    }

    JN.showLoading(suspended ? 'Suspending vendor…' : 'Reactivating vendor…');
    try {
      await adminAction('vendor.suspend', vendorId, { suspended }, async () => {
        const { data, error } = await JN.client.from('vendors')
          .update({ suspended })
          .eq('id', vendorId)
          .select('id,suspended')
          .maybeSingle();
        if (error) throw error;
        if (!data) throw new Error('This vendor could not be updated. Check the admin policies in Supabase.');
        return data;
      });
      JN.toast(suspended ? 'Vendor store suspended.' : 'Vendor store reactivated.', 'success');
      await loadData({ silent: true });
    } catch (error) {
      console.error('Vendor suspension update failed:', error);
      JN.toast('Could not update the vendor: ' + (error.message || 'Unknown error'), 'danger');
    } finally {
      JN.hideLoading();
    }
  }

  async function setCustomerSuspended(customerId, suspended) {
    if (!customerId) return;
    if (!window.confirm(suspended
      ? 'Suspend this customer? They will be signed out of dashboard access until reactivated.'
      : 'Reactivate this customer account?')) {
      return;
    }

    JN.showLoading(suspended ? 'Suspending customer…' : 'Reactivating customer…');
    try {
      await adminAction('customer.suspend', customerId, { suspended }, async () => {
        const { data, error } = await JN.client.from('customers')
          .update({ suspended })
          .eq('id', customerId)
          .select('id,suspended')
          .maybeSingle();
        if (error) throw error;
        if (!data) throw new Error('This customer could not be updated. Apply the latest admin policies in Supabase.');
        return data;
      });
      JN.toast(suspended ? 'Customer account suspended.' : 'Customer account reactivated.', 'success');
      await loadData({ silent: true });
    } catch (error) {
      console.error('Customer suspension update failed:', error);
      JN.toast('Could not update the customer: ' + (error.message || 'Unknown error'), 'danger');
    } finally {
      JN.hideLoading();
    }
  }

  async function setProductArchived(productId, archive) {
    const product = state.products.find(item => String(item.id) === String(productId));
    if (!product) return;
    if (!window.confirm(archive
      ? `Archive “${product.name || 'this product'}”? It will disappear from the storefront.`
      : `Restore “${product.name || 'this product'}” to the catalogue?`)) {
      return;
    }

    const vendor = state.vendors.find(item => lower(item.email) === lower(product.vendor_email));
    const restoreStatus = vendor && vendor.verified === false ? 'draft' : 'active';
    const payload = archive
      ? { deleted: true, status: 'inactive' }
      : { deleted: false, status: restoreStatus };

    JN.showLoading(archive ? 'Archiving product…' : 'Restoring product…');
    try {
      await adminAction('product.archive', productId, { archived: archive, status: restoreStatus }, async () => {
        const { data, error } = await JN.client.from('products')
          .update(payload)
          .eq('id', productId)
          .select('id,deleted,status')
          .maybeSingle();
        if (error) throw error;
        if (!data) throw new Error('This product could not be updated. Apply the latest admin policies in Supabase.');
        return data;
      });
      JN.toast(archive ? 'Product archived.' : 'Product restored to the catalogue.', 'success');
      await loadData({ silent: true });
    } catch (error) {
      console.error('Product moderation update failed:', error);
      JN.toast('Could not update the product: ' + (error.message || 'Unknown error'), 'danger');
    } finally {
      JN.hideLoading();
    }
  }

  async function setOrderStatus(orderId, status) {
    if (!orderId || !status) return;
    const allowed = ['pending', 'confirmed', 'processing', 'delivered', 'cancelled'];
    if (!allowed.includes(status)) return;
    if (status === 'cancelled' && !window.confirm('Cancel this order? The customer and vendor will see it as cancelled.')) {
      return;
    }

    JN.showLoading('Updating order status…');
    try {
      await adminAction('order.status', orderId, { status }, async () => {
        const { data, error } = await JN.client.from('orders')
          .update({ status })
          .eq('id', orderId)
          .select('id,status')
          .maybeSingle();
        if (error) throw error;
        if (!data) throw new Error('This order could not be updated. Apply the latest admin policies in Supabase.');
        return data;
      });
      JN.closeModal('orderDetailModal');
      JN.toast('Order marked ' + status + '.', 'success');
      await loadData({ silent: true });
    } catch (error) {
      console.error('Order status update failed:', error);
      JN.toast('Could not update the order: ' + (error.message || 'Unknown error'), 'danger');
    } finally {
      JN.hideLoading();
    }
  }

  function renderLoadError(message) {
    const stats = document.getElementById('adminStats');
    if (stats) {
      stats.innerHTML = JN.emptyState('alert', 'Console data unavailable', message || 'Refresh the page to try again.');
    }
    ['verificationQueue', 'statusBreakdown', 'recentOrders', 'topVendors', 'categoryMix', 'vendorsTable', 'customersTable', 'productsTable', 'ordersTable']
      .forEach(id => {
        const element = document.getElementById(id);
        if (element) element.innerHTML = JN.emptyState('alert', 'Could not load this section', 'Use refresh to try again.');
      });
  }
})();
