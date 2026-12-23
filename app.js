(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const config = window.FORSA_CONFIG || {};
  const configured = Boolean(config.SUPABASE_URL && config.SUPABASE_ANON_KEY && !config.SUPABASE_URL.includes('YOUR-PROJECT') && !config.SUPABASE_ANON_KEY.includes('YOUR_'));
  const money = (value) => `${Number(value || 0).toLocaleString('ar-EG', { maximumFractionDigits: 2 })} ج.م`;
  const date = (value) => value ? new Intl.DateTimeFormat('ar-EG', { dateStyle: 'medium' }).format(new Date(value)) : '—';
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const state = { client: null, user: null, profile: null, packages: [], orders: [], contracts: [], production: [], payouts: [], ledger: [], referralCount: 0, availableBalanceEgp: 0, preview: false };
  const staticPackages = [50, 100, 300, 1200, 3000, 6000].map((price, index) => ({ id: `preview-${index}`, name: `باقة ${price} جنيه`, price_egp: price, duration_days: 30, hashrate_ths: null, description: 'سعة التعدين تُحدد وفق مواصفات مزود الخدمة الفعلي.', is_active: false }));

  function notify(text) {
    const node = $('toast'); node.textContent = text; node.classList.add('show');
    clearTimeout(notify.timer); notify.timer = setTimeout(() => node.classList.remove('show'), 2600);
  }
  function showView(name) {
    $('boot').classList.add('hidden'); $('authView').classList.toggle('hidden', name !== 'auth'); $('appView').classList.toggle('hidden', name !== 'app');
  }
  function authTab(tab) {
    document.querySelectorAll('[data-auth-tab]').forEach(btn => btn.classList.toggle('active', btn.dataset.authTab === tab));
    $('loginForm').classList.toggle('hidden', tab !== 'login'); $('signupForm').classList.toggle('hidden', tab !== 'signup');
  }
  document.querySelectorAll('[data-auth-tab]').forEach(btn => btn.addEventListener('click', () => authTab(btn.dataset.authTab)));
  function page(pageName) {
    document.querySelectorAll('.page').forEach(el => el.classList.toggle('active', el.id === `page-${pageName}`));
    document.querySelectorAll('.nav-link').forEach(el => el.classList.toggle('active', el.dataset.page === pageName));
    const titles = {dashboard:'الرئيسية',packages:'الباقات',contracts:'اشتراكاتي',production:'بيانات الإنتاج',payouts:'طلب صرف',transactions:'سجل العمليات',referrals:'الدعوات',profile:'حسابي'};
    $('pageTitle').textContent = titles[pageName] || 'فرصتك أون لاين';
    $('sidebar').classList.remove('open'); $('mobileMask').classList.remove('show'); window.scrollTo({top:0,behavior:'smooth'});
  }
  document.querySelectorAll('[data-page]').forEach(btn => btn.addEventListener('click', () => page(btn.dataset.page)));
  document.querySelectorAll('[data-goto]').forEach(btn => btn.addEventListener('click', () => page(btn.dataset.goto)));
  $('menuBtn').addEventListener('click', () => { $('sidebar').classList.add('open'); $('mobileMask').classList.add('show'); });
  $('mobileMask').addEventListener('click', () => { $('sidebar').classList.remove('open'); $('mobileMask').classList.remove('show'); });

  function renderPackages() {
    const packages = state.packages.length ? state.packages : (state.preview ? staticPackages : []);
    $('packagesGrid').innerHTML = packages.length ? packages.map(pkg => {
      const active = Boolean(pkg.is_active && Number(pkg.hashrate_ths) > 0);
      return `<article class="panel package-card ${active ? '' : 'disabled'}">
        <div class="package-top"><div class="package-symbol">▣</div><span class="status-pill ${active ? 'success' : ''}">${active ? 'متاحة للاشتراك' : 'قيد الإعداد'}</span></div>
        <h3 class="package-name">${esc(pkg.name)}</h3><div class="package-price">${money(pkg.price_egp)} <small>/ ${Number(pkg.duration_days || 30)} يوم</small></div>
        <p class="package-desc">${esc(pkg.description || 'خدمة تعدين سحابي بسعة محددة وفق مواصفات العقد.')}</p>
        <div class="package-facts"><div class="package-fact"><span>قوة التعدين</span><b>${pkg.hashrate_ths ? `${Number(pkg.hashrate_ths).toLocaleString('en-US')} TH/s` : 'لم تُحدد بعد'}</b></div><div class="package-fact"><span>مدة الاشتراك</span><b>${Number(pkg.duration_days || 30)} يوم</b></div><div class="package-fact"><span>طبيعة النتائج</span><b>إنتاج فعلي متغير</b></div></div>
        <button class="btn ${active ? 'primary' : 'outline'}" ${active ? '' : 'disabled'} data-buy="${esc(pkg.id)}">${active ? 'طلب الاشتراك' : 'غير متاحة حاليًا'}</button>
      </article>`;
    }).join('') : '<div class="loading-card">لا توجد باقات منشورة حاليًا. ستظهر الباقات بعد تفعيلها من الإدارة.</div>';
    document.querySelectorAll('[data-buy]').forEach(btn => btn.addEventListener('click', () => openOrder(btn.dataset.buy)));
  }
  function openOrder(packageId) {
    const pkg = state.packages.find(x => x.id === packageId);
    if (!pkg || !pkg.is_active || !pkg.hashrate_ths) return notify('هذه الباقة غير متاحة للاشتراك حاليًا.');
    $('orderPackageId').value = pkg.id; $('orderPaymentRef').value = '';
    $('modalTitle').textContent = `طلب اشتراك: ${pkg.name}`;
    $('modalText').textContent = `قيمة الاشتراك ${money(pkg.price_egp)} لمدة ${pkg.duration_days} يوم، بسعة ${pkg.hashrate_ths} TH/s. إرسال الطلب لا يؤكد الدفع أو تفعيل العقد.`;
    $('modalRoot').classList.remove('hidden');
  }
  function closeModal() { $('modalRoot').classList.add('hidden'); }
  document.querySelectorAll('[data-close-modal]').forEach(el => el.addEventListener('click', closeModal));

  $('loginForm').addEventListener('submit', async event => {
    event.preventDefault(); if (!state.client) return notify('اربط Supabase أولًا من config.js.');
    $('loginNote').textContent = 'جارٍ تسجيل الدخول...';
    const { error } = await state.client.auth.signInWithPassword({ email: $('loginEmail').value.trim(), password: $('loginPassword').value });
    if (error) { $('loginNote').textContent = error.message; return; }
    $('loginNote').textContent = ''; await startUserSession();
  });
  $('signupForm').addEventListener('submit', async event => {
    event.preventDefault(); if (!state.client) return notify('اربط Supabase أولًا من config.js.');
    $('signupNote').textContent = 'جارٍ إنشاء الحساب...';
    const referral = $('signupReferral').value.trim() || new URLSearchParams(location.search).get('ref') || null;
    const { data, error } = await state.client.auth.signUp({
      email: $('signupEmail').value.trim(), password: $('signupPassword').value,
      options: { data: { full_name: $('signupName').value.trim(), referral_code: referral } }
    });
    if (error) { $('signupNote').textContent = error.message; return; }
    $('signupNote').textContent = data.session ? 'تم إنشاء الحساب.' : 'تم إنشاء الحساب. تحقق من بريدك الإلكتروني لتأكيده ثم سجّل الدخول.';
    if (data.session) await startUserSession();
  });
  $('logoutBtn').addEventListener('click', async () => { if (state.client) await state.client.auth.signOut(); state.user = null; state.profile = null; showView('auth'); authTab('login'); });

  async function startUserSession() {
    const { data: { session } } = await state.client.auth.getSession();
    if (!session?.user) { showView('auth'); return; }
    state.user = session.user;
    await loadAll(); showView('app');
    $('demoBanner').classList.add('hidden'); $('setupBanner').classList.add('hidden');
    $('sideEmail').textContent = state.user.email || '';
    const name = state.profile?.full_name || state.user.email?.split('@')[0] || 'مستخدم';
    $('sideName').textContent = name; $('welcomeName').textContent = name;
    $('topAvatar').textContent = $('sideAvatar').textContent = $('profileAvatar').textContent = name.slice(0,1).toUpperCase();
    $('accountEmail').textContent = state.user.email || '—'; $('profileEmail').textContent = state.user.email || '—'; $('accountId').textContent = state.user.id.slice(0,8).toUpperCase();
    $('accountCreated').textContent = date(state.user.created_at); $('profileName').textContent = name; $('profileNameInput').value = state.profile?.full_name || '';
    $('profileReferralCode').value = state.profile?.referral_code || '';
    const inviteLink = `${location.origin}${location.pathname}?ref=${encodeURIComponent(state.profile?.referral_code || '')}`;
    $('referralLink').textContent = inviteLink; $('referralCount').textContent = state.referralCount.toLocaleString('ar-EG');
    page('dashboard'); renderPackages(); renderContracts(); renderProduction(); renderPayouts(); renderLedger(); renderDashboard();
  }
  async function loadAll() {
    const uid = state.user.id;
    const [profile, packages, orders, contracts, production, payouts, ledger, referrals, balance] = await Promise.all([
      state.client.from('profiles').select('id,full_name,referral_code,created_at').eq('id',uid).maybeSingle(),
      state.client.from('packages').select('id,name,price_egp,hashrate_ths,duration_days,description,is_active').order('price_egp'),
      state.client.from('service_orders').select('id,package_name,price_egp,status,created_at').eq('user_id',uid).order('created_at',{ascending:false}).limit(50),
      state.client.from('mining_contracts').select('id,package_name,hashrate_ths,start_at,end_at,status').eq('user_id',uid).order('created_at',{ascending:false}),
      state.client.from('mining_records').select('id,contract_id,pool_name,asset_symbol,quantity,source_event_id,observed_at').eq('user_id',uid).order('observed_at',{ascending:false}).limit(100),
      state.client.from('payout_requests').select('id,amount_egp,method,destination,status,created_at,transfer_reference').eq('user_id',uid).order('created_at',{ascending:false}).limit(50),
      state.client.from('account_entries').select('id,entry_type,amount_egp,description,external_reference,created_at').eq('user_id',uid).order('created_at',{ascending:false}).limit(100),
      state.client.from('referrals').select('id',{count:'exact',head:true}).eq('referrer_id',uid),
      state.client.rpc('get_my_available_balance')
    ]);
    const errors = [profile,packages,orders,contracts,production,payouts,ledger,referrals,balance].filter(x => x.error);
    if (errors.length) console.warn('Some data could not load:', errors.map(x => x.error.message));
    state.profile = profile.data || { full_name: state.user.email?.split('@')[0] || 'مستخدم', referral_code: '' };
    state.packages = packages.data || []; state.orders = orders.data || []; state.contracts = contracts.data || []; state.production = production.data || [];
    state.payouts = payouts.data || []; state.ledger = ledger.data || []; state.referralCount = referrals.count || 0; state.availableBalanceEgp = Number(balance.data || 0);
  }
  function availableBalance() { return state.availableBalanceEgp; }
  function renderDashboard() {
    $('statContracts').textContent = state.contracts.filter(c => c.status === 'active' && new Date(c.end_at).getTime() > Date.now()).length.toLocaleString('ar-EG');
    $('statProduction').textContent = state.production.length.toLocaleString('ar-EG');
    $('statAvailable').textContent = money(availableBalance());
    $('statPending').textContent = (state.payouts.filter(p => p.status === 'pending').length + state.orders.filter(o => o.status === 'pending_review').length).toLocaleString('ar-EG');
    $('payoutAvailable').textContent = money(availableBalance());
    const items = state.ledger.slice(0,4);
    $('recentActivity').innerHTML = items.length ? `<div class="table-scroll"><table><thead><tr><th>العملية</th><th>القيمة</th><th>التاريخ</th></tr></thead><tbody>${items.map(x=>`<tr><td>${esc(x.description || x.entry_type)}</td><td>${money(x.amount_egp)}</td><td>${date(x.created_at)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty-state"><div class="empty-icon">≡</div><b>لا توجد عمليات بعد</b><p>ستظهر هنا الحركات المسجلة على حسابك.</p></div>';
  }
  function renderContracts() {
    $('ordersBody').innerHTML = state.orders.length ? state.orders.map(o=>`<tr><td class="mono">${esc(o.id.slice(0,8))}</td><td>${esc(o.package_name)}</td><td>${money(o.price_egp)}</td><td>${date(o.created_at)}</td><td><span class="tag-status ${o.status==='approved'?'active':o.status==='rejected'?'rejected':'pending'}">${o.status==='approved'?'مقبول':o.status==='rejected'?'مرفوض':'قيد المراجعة'}</span></td></tr>`).join('') : '<tr><td colspan="5" class="table-empty">لا توجد طلبات اشتراك.</td></tr>';
    $('contractsBody').innerHTML = state.contracts.length ? state.contracts.map(c=>`<tr><td class="mono">${esc(c.id.slice(0,8))}</td><td>${esc(c.package_name)}</td><td>${Number(c.hashrate_ths).toLocaleString('en-US')} TH/s</td><td>${date(c.start_at)}</td><td>${date(c.end_at)}</td><td><span class="tag-status ${c.status==='active'?'active':'pending'}">${c.status==='active' && new Date(c.end_at).getTime() > Date.now()?'نشط':c.status==='active'?'منتهي':'موقوف'}</span></td></tr>`).join('') : '<tr><td colspan="6" class="table-empty">لا توجد اشتراكات نشطة.</td></tr>';
  }
  function renderProduction() {
    $('productionBody').innerHTML = state.production.length ? state.production.map(r=>`<tr><td>${date(r.observed_at)}</td><td class="mono">${esc(r.contract_id.slice(0,8))}</td><td>${esc(r.pool_name)}</td><td>${esc(r.asset_symbol)}</td><td>${Number(r.quantity).toLocaleString('en-US',{maximumFractionDigits:10})}</td><td class="mono">${esc(r.source_event_id)}</td></tr>`).join('') : '<tr><td colspan="6" class="table-empty">لا توجد بيانات إنتاج مسجلة حتى الآن.</td></tr>';
  }
  function renderPayouts() {
    $('payoutHistory').innerHTML = state.payouts.length ? state.payouts.map(p=>`<div class="account-line"><span>${date(p.created_at)} · ${esc(p.method)}</span><b>${money(p.amount_egp)} <span class="tag-status ${p.status==='paid'?'paid':p.status==='rejected'?'rejected':'pending'}">${p.status==='paid'?'تم الصرف':p.status==='rejected'?'مرفوض':'قيد المراجعة'}</span></b></div>`).join('') : 'لا توجد طلبات صرف.';
  }
  function renderLedger() {
    $('ledgerBody').innerHTML = state.ledger.length ? state.ledger.map(x=>`<tr><td>${date(x.created_at)}</td><td>${esc(x.entry_type)}</td><td>${money(x.amount_egp)}</td><td>${esc(x.description || '')}</td><td class="mono">${esc(x.external_reference || '—')}</td></tr>`).join('') : '<tr><td colspan="5" class="table-empty">لا توجد حركات في الحساب.</td></tr>';
  }
  $('orderForm').addEventListener('submit', async event => {
    event.preventDefault(); if (!state.client || !state.user) return notify('يجب تسجيل الدخول أولًا.');
    const button = event.submitter; button.disabled = true;
    const { data, error } = await state.client.rpc('create_service_order', { p_package_id: $('orderPackageId').value, p_payment_reference: $('orderPaymentRef').value.trim() });
    button.disabled = false;
    if (error) return notify(`تعذر إرسال الطلب: ${error.message}`);
    closeModal(); notify('تم إرسال طلب الاشتراك للمراجعة. لم يتم تأكيد الدفع بعد.'); await loadAll(); renderContracts(); renderDashboard();
  });
  $('payoutForm').addEventListener('submit', async event => {
    event.preventDefault(); if (!state.client || !state.user) return;
    const amount = Number($('payoutAmount').value), method = $('payoutMethod').value, destination = $('payoutDestination').value.trim();
    if (!amount || amount <= 0 || !destination) return notify('راجع بيانات طلب الصرف.');
    if (amount > availableBalance()) return notify('المبلغ يتجاوز المستحقات المسوّاة المتاحة.');
    const button = event.submitter; button.disabled = true;
    const { error } = await state.client.rpc('request_payout', { p_amount_egp: amount, p_method: method, p_destination: destination });
    button.disabled = false;
    if (error) return notify(`تعذر إنشاء الطلب: ${error.message}`);
    event.target.reset(); await loadAll(); renderDashboard(); renderPayouts(); notify('تم إرسال طلب الصرف للمراجعة.');
  });
  $('profileForm').addEventListener('submit', async event => {
    event.preventDefault(); if (!state.client || !state.user) return;
    const full_name = $('profileNameInput').value.trim();
    const { error } = await state.client.from('profiles').update({full_name}).eq('id',state.user.id);
    if (error) return notify(`تعذر حفظ الاسم: ${error.message}`);
    state.profile.full_name = full_name; $('sideName').textContent = $('welcomeName').textContent = $('profileName').textContent = full_name; notify('تم تحديث الملف الشخصي.');
  });
  $('copyReferral').addEventListener('click', async () => {
    const text = $('referralLink').textContent;
    try { await navigator.clipboard.writeText(text); notify('تم نسخ رابط الدعوة.'); } catch { notify('تعذر النسخ تلقائيًا؛ انسخ الرابط يدويًا.'); }
  });
  $('exportCsv').addEventListener('click', () => {
    const lines = [['Date','Type','Amount EGP','Description','Reference'], ...state.ledger.map(x=>[x.created_at,x.entry_type,x.amount_egp,x.description,x.external_reference])];
    const csv = '\uFEFF' + lines.map(row=>row.map(cell=>`"${String(cell??'').replaceAll('"','""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})); const link=document.createElement('a'); link.href=url; link.download='forsatak-account-ledger.csv'; link.click(); URL.revokeObjectURL(url);
  });
  $('yearNow').textContent = new Date().getFullYear();

  function showPreview() {
    state.preview = true; showView('app'); $('demoBanner').classList.remove('hidden'); $('setupBanner').classList.add('hidden');
    $('sideName').textContent = 'معاينة الموقع'; $('sideEmail').textContent = 'غير متصل بقاعدة البيانات'; $('welcomeName').textContent = 'بك'; $('accountEmail').textContent = 'غير متصل'; $('accountId').textContent = 'PREVIEW'; $('accountCreated').textContent = '—';
    $('statContracts').textContent = '0'; $('statProduction').textContent = '0'; $('statAvailable').textContent = '0.00 ج.م'; $('statPending').textContent = '0';
    $('recentActivity').innerHTML = '<div class="empty-state"><div class="empty-icon">≡</div><b>هذه معاينة للواجهة فقط</b><p>اربط قاعدة البيانات لتفعيل حسابات العملاء.</p></div>';
    state.packages = staticPackages; renderPackages(); $('referralLink').textContent = 'سيظهر بعد تسجيل الدخول'; $('referralCount').textContent = '0';
    document.querySelectorAll('[data-buy]').forEach(btn => btn.disabled = true);
  }
  async function init() {
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('./sw.js').catch(()=>{});
    if (!configured || !window.supabase?.createClient) { showPreview(); return; }
    state.client = window.supabase.createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY);
    const { data: { session } } = await state.client.auth.getSession();
    if (session?.user) await startUserSession(); else showView('auth');
    state.client.auth.onAuthStateChange(async (_event, sessionNow) => {
      if (sessionNow?.user && !state.user) await startUserSession();
      if (!sessionNow?.user && state.user) { state.user = null; showView('auth'); }
    });
  }
  init().catch(error => { console.error(error); showPreview(); notify('تعذر الاتصال؛ تم فتح وضع المعاينة.'); });
})();
