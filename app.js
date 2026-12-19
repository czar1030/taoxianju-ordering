const STORAGE_KEYS = {
  menu: 'taoxianju_menu_v1',
  orders: 'taoxianju_orders_v1',
  lastCustomerOrder: 'taoxianju_last_customer_order_v1',
  menuVersion: 'taoxianju_menu_version_v3'
};

const API_BASE = window.location.protocol === 'file:' ? '' : '/api';

const DEFAULT_MENU = [
  { id: 'main-noodle', name: '鱼籽炸酱面', category: '主食', price: 22, description: '鱼籽酱香，面条爽滑', image: 'fish', soldOut: false },
  { id: 'main-hotdry', name: '热干面', category: '主食', price: 5, description: '芝麻酱香，面条劲道', image: 'hotdry-baidu', soldOut: false },
  { id: 'main-meat', name: '肉酱拌面', category: '主食', price: 8, description: '肉酱浓郁，拌匀更香', image: 'meat-baidu', soldOut: false },
  { id: 'main-tomato', name: '番茄肉酱面', category: '主食', price: 8, description: '番茄酸香，肉酱顺口', image: 'tomato-baidu', soldOut: false },
  { id: 'main-cold-noodle', name: '凉面', category: '主食', price: 6, description: '凉拌入味，清爽开胃', image: 'cold-noodle-baidu', soldOut: false },
  { id: 'main-soup-noodle', name: '原汤粉', category: '主食', price: 4, description: '热汤细粉，现点现做', image: 'soup-noodle-baidu', soldOut: false },
  { id: 'main-beef-noodle', name: '牛肉面', category: '主食', price: 15, description: '牛肉足量，汤面热乎', image: 'beef-baidu', soldOut: false },
  { id: 'main-lamb-noodle', name: '羊肉面', category: '主食', price: 15, description: '羊肉鲜香，汤面顺口', image: 'lamb-baidu', soldOut: false },
  { id: 'main-beef-rice-noodle', name: '牛肉粉', category: '主食', price: 15, description: '米粉爽滑，牛肉鲜香', image: 'beef-rice-noodle-baidu', soldOut: false },
  { id: 'snack-egg', name: '卤蛋', category: '小吃', price: 2, description: '卤香入味，一份一个', image: 'egg-baidu', soldOut: false },
  { id: 'snack-cucumber', name: '拍黄瓜', category: '小吃', price: 10, description: '蒜香脆口，适合分享', image: 'cucumber-baidu', soldOut: false },
  { id: 'drink-plum', name: '酸梅汤', category: '饮品', price: 6, description: '冰镇饮品，清爽解腻', image: 'plum-baidu', soldOut: false },
  { id: 'drink-tea', name: '茉莉花茶', category: '饮品', price: 5, description: '热饮一杯，慢慢喝', image: 'jasmine-baidu', soldOut: false }
];

const REMOVED_DISH_IDS = new Set(['main-vegetable']);

function loadMenu() {
  const saved = readStorage(STORAGE_KEYS.menu, null);
  if (localStorage.getItem(STORAGE_KEYS.menuVersion) !== '3') {
    const savedSoldOut = Array.isArray(saved) ? new Map(saved.map((dish) => [dish.id, Boolean(dish.soldOut)])) : new Map();
    const migrated = [...DEFAULT_MENU.map((dish) => ({ ...dish, soldOut: savedSoldOut.get(dish.id) ?? dish.soldOut }))];
    const customDishes = Array.isArray(saved) ? saved.filter((dish) => !DEFAULT_MENU.some((defaultDish) => defaultDish.id === dish.id) && !REMOVED_DISH_IDS.has(dish.id)) : [];
    const menu = [...migrated, ...customDishes];
    writeStorage(STORAGE_KEYS.menu, menu);
    localStorage.setItem(STORAGE_KEYS.menuVersion, '3');
    return menu;
  }
  if (!Array.isArray(saved)) return structuredClone(DEFAULT_MENU);
  const mergedDefaults = DEFAULT_MENU.map((defaultDish) => {
    const savedDish = saved.find((dish) => dish.id === defaultDish.id);
    return savedDish ? { ...defaultDish, ...savedDish, image: defaultDish.image } : defaultDish;
  });
  const customDishes = saved.filter((dish) => !DEFAULT_MENU.some((defaultDish) => defaultDish.id === dish.id) && !REMOVED_DISH_IDS.has(dish.id));
  return [...mergedDefaults, ...customDishes];
}

const state = {
  view: 'customer',
  menu: loadMenu(),
  orders: readStorage(STORAGE_KEYS.orders, []),
  cart: {},
  activeCategory: '全部',
  searchTerm: '',
  orderMode: '堂食',
  kitchenFilter: 'all',
  recommendationMode: false,
  editingDishId: null,
  lastCustomerOrderId: localStorage.getItem(STORAGE_KEYS.lastCustomerOrder) || '',
  auth: {
    kitchen: sessionStorage.getItem('taoxianju_auth_kitchen') === '1',
    owner: sessionStorage.getItem('taoxianju_auth_owner') === '1'
  },
  pendingView: null,
  authRole: null,
  backendReady: false
};

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

function readStorage(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : structuredClone(fallback);
  } catch (error) {
    return structuredClone(fallback);
  }
}

function writeStorage(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

async function apiRequest(path, options = {}) {
  if (!API_BASE) throw new Error('静态文件模式没有后端');
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
  });
  if (!response.ok) throw new Error(`API ${response.status}`);
  return response.json();
}

async function hydrateFromServer() {
  try {
    const snapshot = await apiRequest('/state');
    if (!Array.isArray(snapshot.menu) || !Array.isArray(snapshot.orders)) throw new Error('Invalid snapshot');
    state.menu = snapshot.menu;
    state.orders = snapshot.orders;
    state.backendReady = true;
    writeStorage(STORAGE_KEYS.menu, state.menu);
    writeStorage(STORAGE_KEYS.orders, state.orders);
    if (state.lastCustomerOrderId && !state.orders.some((order) => order.id === state.lastCustomerOrderId)) {
      state.lastCustomerOrderId = '';
      localStorage.removeItem(STORAGE_KEYS.lastCustomerOrder);
    }
    renderCustomer();
    renderKitchen();
    renderOwner();
  } catch (error) {
    state.backendReady = false;
  }
}

function syncMenuToServer(dish) {
  if (!state.backendReady) return;
  apiRequest('/menu', { method: 'POST', body: JSON.stringify(dish) }).catch(() => showToast('网络暂不可用，已保存在本机'));
}

function syncOrderToServer(order) {
  if (!state.backendReady) return;
  apiRequest(`/orders/${encodeURIComponent(order.id)}`, { method: 'POST', body: JSON.stringify(order) }).catch(() => showToast('网络暂不可用，订单已保存在本机'));
}

function syncOrderStatusToServer(order) {
  if (!state.backendReady) return;
  apiRequest(`/orders/${encodeURIComponent(order.id)}`, { method: 'PATCH', body: JSON.stringify({ status: order.status }) }).catch(() => showToast('网络暂不可用，状态已保存在本机'));
}

function money(value) {
  return Number(value).toFixed(2);
}

function formatTime(timestamp) {
  return new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit' }).format(new Date(timestamp));
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('is-visible');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove('is-visible'), 2600);
}

function applyTheme(theme) {
  const nextTheme = theme === 'dark' ? 'dark' : 'light';
  document.body.dataset.theme = nextTheme;
  localStorage.setItem('taoxianju_theme', nextTheme);
  const toggle = $('#themeToggle');
  if (toggle) {
    toggle.setAttribute('aria-label', nextTheme === 'dark' ? '切换到浅色主题' : '切换到深色主题');
    toggle.title = nextTheme === 'dark' ? '切换到浅色主题' : '切换到深色主题';
    $('#themeToggleIcon').textContent = nextTheme === 'dark' ? '☀' : '☾';
  }
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) themeColor.content = nextTheme === 'dark' ? '#101814' : '#236147';
}

const AUTH_CONFIG = {
  kitchen: { label: '后厨收单', account: 'kitchen', password: '123456' },
  owner: { label: '店主后台', account: 'owner', password: '123456' }
};

function openAuth(view) {
  state.authRole = view;
  state.pendingView = view;
  const config = AUTH_CONFIG[view];
  $('#authTitle').textContent = `${config.label}登录`;
  $('#authDescription').textContent = `请输入${config.label}账号和密码`;
  $('#authAccount').value = '';
  $('#authPassword').value = '';
  $('#authError').hidden = true;
  $('#authDemoHint').textContent = `演示账号：${config.account} · 密码：${config.password}`;
  openModal('authModal');
  setTimeout(() => $('#authAccount').focus(), 0);
}

function submitAuth(event) {
  event.preventDefault();
  const config = AUTH_CONFIG[state.authRole];
  const valid = $('#authAccount').value.trim() === config.account && $('#authPassword').value === config.password;
  if (!valid) {
    $('#authError').hidden = false;
    return;
  }
  state.auth[state.authRole] = true;
  sessionStorage.setItem(`taoxianju_auth_${state.authRole}`, '1');
  const target = state.pendingView;
  closeModal('authModal');
  showToast(`已登录${config.label}`);
  if (target) setView(target);
}

function logout(view) {
  state.auth[view] = false;
  sessionStorage.removeItem(`taoxianju_auth_${view}`);
  setView('customer');
  showToast(`已退出${AUTH_CONFIG[view].label}`);
}

function setView(view) {
  state.view = view;
  $$('.workspace-tab').forEach((tab) => tab.classList.toggle('is-active', tab.dataset.view === view));
  $$('.view').forEach((section) => section.classList.toggle('is-active', section.id === `view-${view}`));
  if (view === 'customer') renderCustomer();
  if (view === 'kitchen') renderKitchen();
  if (view === 'owner') renderOwner();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function categories() {
  return ['全部', ...new Set(state.menu.map((dish) => dish.category))];
}

function cartEntries() {
  return Object.entries(state.cart)
    .map(([id, quantity]) => ({ dish: state.menu.find((item) => item.id === id), quantity }))
    .filter((entry) => entry.dish && entry.quantity > 0);
}

function cartCount() {
  return cartEntries().reduce((sum, entry) => sum + entry.quantity, 0);
}

function cartTotal() {
  return cartEntries().reduce((sum, entry) => sum + entry.quantity * Number(entry.dish.price), 0);
}

function updateCart(dishId, delta) {
  const dish = state.menu.find((item) => item.id === dishId);
  if (!dish || dish.soldOut) return;
  const nextQuantity = Math.max(0, (state.cart[dishId] || 0) + delta);
  if (nextQuantity === 0) delete state.cart[dishId];
  else state.cart[dishId] = nextQuantity;
  renderCustomer();
}

function renderCustomerOrderCard() {
  const card = $('#myOrderButton');
  const order = state.orders.find((item) => item.id === state.lastCustomerOrderId);
  if (!card || !order) {
    if (card) card.hidden = true;
    return;
  }
  const total = order.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  $('#customerOrderId').textContent = order.id;
  $('#customerOrderStatus').textContent = order.status === '待制作' ? '已送到后厨' : order.status;
  $('#customerOrderMeta').textContent = `${order.mode === '堂食' ? `${order.table} 桌` : '打包'} · ${order.items.length} 道菜 · 合计 ¥${money(total)}`;
  card.hidden = false;
}

function renderOrderStatusModal() {
  const order = state.orders.find((item) => item.id === state.lastCustomerOrderId);
  if (!order) return;
  const total = order.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  $('#orderStatusModalId').textContent = order.id;
  $('#orderStatusModalState').textContent = order.status === '待制作' ? '已送到后厨' : order.status;
  $('#orderStatusModalMeta').textContent = `${order.mode === '堂食' ? `${order.table} 桌` : '打包'} · ${formatTime(order.createdAt)} 下单`;
  $('#orderStatusModalItems').innerHTML = order.items.map((item) => `<div class="order-detail-line"><span>${escapeHtml(item.name)} ×${item.quantity}</span><strong>¥${money(item.price * item.quantity)}</strong></div>`).join('');
  $('#orderStatusModalTotal').textContent = money(total);
}

function renderCustomer() {
  renderCustomerOrderCard();
  const categoryTabs = $('#categoryTabs');
  categoryTabs.innerHTML = categories().map((category) => `<button type="button" class="category-tab ${category === state.activeCategory ? 'is-active' : ''}" data-category="${escapeHtml(category)}">${escapeHtml(category)}</button>`).join('');
  const normalizedSearch = state.searchTerm.trim().toLowerCase();
  const visibleDishes = state.menu.filter((dish) => {
    const matchesCategory = state.activeCategory === '全部' || dish.category === state.activeCategory;
    const matchesSearch = !normalizedSearch || `${dish.name} ${dish.description}`.toLowerCase().includes(normalizedSearch);
    return matchesCategory && matchesSearch;
  });
  $('#menuNote').textContent = `共 ${visibleDishes.length} 道菜`;
  $('#menuGrid').innerHTML = visibleDishes.length ? visibleDishes.map((dish) => {
    const quantity = state.cart[dish.id] || 0;
    const recommendationBadge = state.recommendationMode && dish.id === 'main-noodle' ? '<div class="rec-star-badge" role="button" tabindex="0" data-open-recommend="true" aria-label="查看推荐理由">★</div>' : '';
    const dishTag = dish.id === 'main-noodle' ? '<span class="dish-tag">店主推荐</span>' : dish.id === 'main-hotdry' ? '<span class="dish-tag warm">人气面</span>' : '';
    const action = dish.soldOut
      ? '<span class="sold-label">已售罄</span>'
      : quantity > 0
        ? `<div class="quantity-control"><button type="button" data-cart-minus="${dish.id}" aria-label="减少${escapeHtml(dish.name)}">−</button><span>${quantity}</span><button type="button" data-cart-plus="${dish.id}" aria-label="增加${escapeHtml(dish.name)}">＋</button></div>`
        : `<button class="add-button" type="button" data-cart-plus="${dish.id}" aria-label="添加${escapeHtml(dish.name)}"><span aria-hidden="true">＋</span><span>加入</span></button>`;
    return `<article class="menu-card ${dish.soldOut ? 'is-sold-out' : ''}">${recommendationBadge}<div class="dish-image ${escapeHtml(dish.image || 'bowl')}" role="img" aria-label="${escapeHtml(dish.name)}"></div><div class="dish-info"><div class="dish-heading-row"><h3>${escapeHtml(dish.name)}</h3>${dishTag}</div><p>${escapeHtml(dish.description || '')}</p><div class="dish-footer"><div class="dish-price">¥${money(dish.price)} <small>/份</small></div>${action}</div></div></article>`;
  }).join('') : '<div class="empty-state"><strong>这个分类还没有菜品</strong><p>可以在店主后台新增一道菜。</p></div>';
  const count = cartCount();
  $('#cartBar').hidden = count === 0;
  $('#cartCount').textContent = count;
  $('#cartTotal').textContent = money(cartTotal());
  $('#cartHint').textContent = state.orderMode === '堂食' ? `堂食 · ${$('#tableNumber').value || '未填'} 桌` : '打包带走';
  $('#tableField').hidden = state.orderMode !== '堂食';
  $$('.mode-option').forEach((button) => button.classList.toggle('is-active', button.dataset.mode === state.orderMode));
  $('#recommendTip').hidden = !state.recommendationMode;
  $('#menuSearch').value = state.searchTerm;
}

function renderCheckout() {
  $('#checkoutList').innerHTML = cartEntries().map(({ dish, quantity }) => `<div class="checkout-line"><span>${escapeHtml(dish.name)} <small>×${quantity}</small></span><strong>¥${money(Number(dish.price) * quantity)}</strong></div>`).join('');
  const tableNumber = $('#tableNumber').value.trim() || '未填';
  $('#checkoutMode').textContent = state.orderMode === '堂食' ? `堂食 · ${tableNumber} 桌` : '打包带走';
  $('#checkoutTotal').textContent = money(cartTotal());
}

function openModal(id) { $(`#${id}`).hidden = false; }
function closeModal(id) { $(`#${id}`).hidden = true; }

function submitOrder() {
  const entries = cartEntries();
  if (!entries.length) return;
  const tableNumber = $('#tableNumber').value.trim() || '未填';
  const order = {
    id: `T${String(Date.now()).slice(-4)}`,
    createdAt: Date.now(),
    mode: state.orderMode,
    table: state.orderMode === '堂食' ? tableNumber : '打包',
    note: $('#orderNote').value.trim(),
    status: '待制作',
    items: entries.map(({ dish, quantity }) => ({ id: dish.id, name: dish.name, price: Number(dish.price), quantity }))
  };
  state.orders = [order, ...state.orders];
  writeStorage(STORAGE_KEYS.orders, state.orders);
  syncOrderToServer(order);
  state.lastCustomerOrderId = order.id;
  localStorage.setItem(STORAGE_KEYS.lastCustomerOrder, order.id);
  state.cart = {};
  $('#orderNote').value = '';
  closeModal('cartModal');
  renderCustomer();
  updateKitchenCount();
  showToast(`订单 ${order.id} 已送到后厨，请稍等`);
}

function updateKitchenCount() {
  $('#navKitchenCount').textContent = state.orders.filter((order) => order.status === '待制作').length;
}

function renderKitchen() {
  const pending = state.orders.filter((order) => order.status === '待制作').length;
  const cooking = state.orders.filter((order) => order.status === '制作中').length;
  const done = state.orders.filter((order) => order.status === '已完成').length;
  const revenue = state.orders.reduce((sum, order) => sum + order.items.reduce((lineSum, item) => lineSum + item.price * item.quantity, 0), 0);
  $('#kitchenMetrics').innerHTML = `<div class="metric-card accent"><small>待制作</small><strong>${pending}</strong></div><div class="metric-card"><small>制作中</small><strong>${cooking}</strong></div><div class="metric-card"><small>今日金额</small><strong>¥${money(revenue)}</strong></div>`;
  const filtered = state.orders.filter((order) => state.kitchenFilter === 'all' || order.status === state.kitchenFilter);
  $('#orderList').innerHTML = filtered.length ? filtered.map((order) => {
    const total = order.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const statusClass = order.status === '待制作' ? 'pending' : order.status === '制作中' ? 'cooking' : 'done';
    const nextButton = order.status === '待制作'
      ? `<button class="small-button primary" data-order-action="start" data-order-id="${order.id}">开始制作</button>`
      : order.status === '制作中'
        ? `<button class="small-button primary" data-order-action="finish" data-order-id="${order.id}">标记完成</button>`
        : '';
    return `<article class="order-card ${order.status === '待制作' ? 'is-new' : ''}"><div class="order-head"><div><div class="order-id">${escapeHtml(order.id)} · ${escapeHtml(order.mode === '堂食' ? `${order.table} 桌` : '打包')}</div><div class="order-meta">${formatTime(order.createdAt)} 下单</div></div><span class="order-status ${statusClass}">${escapeHtml(order.status)}</span></div><div class="order-items">${order.items.map((item) => `<div class="order-item-line"><span>${escapeHtml(item.name)} ×${item.quantity}</span><span>¥${money(item.price * item.quantity)}</span></div>`).join('')}</div>${order.note ? `<div class="order-note">备注：${escapeHtml(order.note)}</div>` : ''}<div class="order-footer"><div class="order-total">合计 ¥${money(total)}</div><div class="order-actions">${nextButton}</div></div></article>`;
  }).join('') : '<div class="empty-state"><strong>这里还没有订单</strong><p>顾客下单后，订单会自动出现在这里。</p></div>';
  updateKitchenCount();
}

function renderOwner() {
  $('#ownerDishCount').textContent = `${state.menu.length} 道菜`;
  $('#ownerTable').innerHTML = state.menu.length ? state.menu.map((dish) => `<div class="owner-row"><div class="owner-thumb ${escapeHtml(dish.image || 'bowl')}" role="img" aria-label="${escapeHtml(dish.name)}"></div><div><h3>${escapeHtml(dish.name)}</h3><p>${escapeHtml(dish.category)} · ${escapeHtml(dish.description || '暂无介绍')}</p></div><div class="owner-price">¥${money(dish.price)}</div><div class="owner-status ${dish.soldOut ? 'sold' : ''}"><span class="status-dot"></span>${dish.soldOut ? '已售罄' : '在售'}</div><div class="owner-actions"><button class="small-button" data-edit-dish="${dish.id}">编辑</button><button class="small-button" data-toggle-sold="${dish.id}">${dish.soldOut ? '恢复售卖' : '标记售罄'}</button></div></div>`).join('') : '<div class="empty-state"><strong>还没有菜品</strong><p>点击右上角新增菜品。</p></div>';
}

function openDishModal(dishId = null) {
  state.editingDishId = dishId;
  const dish = state.menu.find((item) => item.id === dishId);
  $('#dishModalTitle').textContent = dish ? '编辑菜品' : '新增菜品';
  $('#dishId').value = dish?.id || '';
  $('#dishName').value = dish?.name || '';
  $('#dishDescription').value = dish?.description || '';
  $('#dishCategory').value = dish?.category || '主食';
  $('#dishPrice').value = dish?.price ?? '';
  $('#dishSoldOut').checked = Boolean(dish?.soldOut);
  openModal('dishModal');
}

function saveDish(event) {
  event.preventDefault();
  const id = $('#dishId').value || `dish-${Date.now()}`;
  const previous = state.menu.find((item) => item.id === id);
  const dish = { id, name: $('#dishName').value.trim(), description: $('#dishDescription').value.trim(), category: $('#dishCategory').value, price: Number($('#dishPrice').value), soldOut: $('#dishSoldOut').checked, image: previous?.image || 'bowl' };
  if (!dish.name || Number.isNaN(dish.price)) return;
  state.menu = previous ? state.menu.map((item) => item.id === id ? dish : item) : [...state.menu, dish];
  writeStorage(STORAGE_KEYS.menu, state.menu);
  syncMenuToServer(dish);
  closeModal('dishModal');
  renderOwner();
  renderCustomer();
  showToast('菜单已保存，顾客页已同步');
}

function speakRecommendation() {
  const text = '推荐理由，鱼籽炸酱面酱香和面香搭在一起，第一次来可以先试这一碗。';
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
    const speak = () => {
      const utterance = new SpeechSynthesisUtterance(text);
      const voices = window.speechSynthesis.getVoices();
      const gentleChineseVoice = voices.find((voice) => /zh[-_](CN|Hans)/i.test(voice.lang) && /(xiaoxiao|晓晓|female|女)/i.test(voice.name))
        || voices.find((voice) => /zh[-_](CN|Hans)/i.test(voice.lang));
      if (gentleChineseVoice) utterance.voice = gentleChineseVoice;
      utterance.lang = 'zh-CN';
      utterance.rate = 0.86;
      utterance.pitch = 1.08;
      utterance.volume = 0.95;
      window.speechSynthesis.speak(utterance);
    };
    if (window.speechSynthesis.getVoices().length) speak();
    else window.speechSynthesis.addEventListener('voiceschanged', speak, { once: true });
  }
}

document.addEventListener('click', (event) => {
  const viewTab = event.target.closest('[data-view]');
  if (viewTab) {
    const targetView = viewTab.dataset.view;
    if (targetView !== 'customer' && !state.auth[targetView]) return openAuth(targetView);
    return setView(targetView);
  }
  const logoutButton = event.target.closest('[data-logout]');
  if (logoutButton) return logout(logoutButton.dataset.logout);
  const categoryTab = event.target.closest('[data-category]');
  if (categoryTab) { state.activeCategory = categoryTab.dataset.category; return renderCustomer(); }
  const plus = event.target.closest('[data-cart-plus]');
  if (plus) return updateCart(plus.dataset.cartPlus, 1);
  const minus = event.target.closest('[data-cart-minus]');
  if (minus) return updateCart(minus.dataset.cartMinus, -1);
  const mode = event.target.closest('[data-mode]');
  if (mode) { state.orderMode = mode.dataset.mode; return renderCustomer(); }
  if (event.target.closest('#recommendButton')) { state.recommendationMode = true; renderCustomer(); return; }
  if (event.target.closest('#recommendClose')) { state.recommendationMode = false; renderCustomer(); return; }
  if (event.target.closest('[data-open-recommend]') || event.target.closest('#recommendStar')) { openModal('recommendModal'); speakRecommendation(); return; }
  if (event.target.closest('#openCartButton')) { renderCheckout(); openModal('cartModal'); return; }
  if (event.target.closest('#myOrderButton')) { renderOrderStatusModal(); openModal('orderStatusModal'); return; }
  if (event.target.closest('#submitOrderButton')) return submitOrder();
  const closeButton = event.target.closest('[data-close-modal]');
  if (closeButton) return closeModal(closeButton.dataset.closeModal);
  if (event.target.closest('#speakReasonButton')) return speakRecommendation();
  if (event.target.closest('#kitchenRefresh')) { renderKitchen(); return showToast('订单已刷新'); }
  const filter = event.target.closest('[data-filter]');
  if (filter) { state.kitchenFilter = filter.dataset.filter; $$('.filter-chip').forEach((chip) => chip.classList.toggle('is-active', chip === filter)); return renderKitchen(); }
  const orderAction = event.target.closest('[data-order-action]');
  if (orderAction) {
    const order = state.orders.find((item) => item.id === orderAction.dataset.orderId);
    if (!order) return;
    order.status = orderAction.dataset.orderAction === 'start' ? '制作中' : '已完成';
    writeStorage(STORAGE_KEYS.orders, state.orders);
    syncOrderStatusToServer(order);
    renderKitchen();
    return showToast(order.status === '制作中' ? '已开始制作' : '订单已完成');
  }
  if (event.target.closest('#addDishButton')) return openDishModal();
  const editDish = event.target.closest('[data-edit-dish]');
  if (editDish) return openDishModal(editDish.dataset.editDish);
  const toggleSold = event.target.closest('[data-toggle-sold]');
  if (toggleSold) {
    const dish = state.menu.find((item) => item.id === toggleSold.dataset.toggleSold);
    if (!dish) return;
    dish.soldOut = !dish.soldOut;
    writeStorage(STORAGE_KEYS.menu, state.menu);
    syncMenuToServer(dish);
    renderOwner();
    renderCustomer();
    return showToast(dish.soldOut ? `${dish.name} 已标记售罄` : `${dish.name} 已恢复售卖`);
  }
});

$('#dishForm').addEventListener('submit', saveDish);
$('#authForm').addEventListener('submit', submitAuth);
$('#themeToggle').addEventListener('click', () => applyTheme(document.body.dataset.theme === 'dark' ? 'light' : 'dark'));
$('#tableNumber').addEventListener('input', renderCustomer);
$('#menuSearch').addEventListener('input', (event) => {
  state.searchTerm = event.target.value;
  renderCustomer();
});
$('#clearMenuSearch').addEventListener('click', () => {
  state.searchTerm = '';
  renderCustomer();
  $('#menuSearch').focus();
});
window.addEventListener('storage', (event) => {
  if (event.key === STORAGE_KEYS.menu) state.menu = loadMenu();
  if (event.key === STORAGE_KEYS.orders) state.orders = readStorage(STORAGE_KEYS.orders, []);
  renderCustomer();
  renderKitchen();
  renderOwner();
});

renderCustomer();
renderKitchen();
renderOwner();
updateKitchenCount();
applyTheme(localStorage.getItem('taoxianju_theme') || 'light');
hydrateFromServer();
