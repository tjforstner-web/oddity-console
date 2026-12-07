/*! Site chrome for the hidden scanner page: header nav, projects menu, and search.
 *  Matches Oddity Console behaviour without loading the React bundle (which would replace this page).
 *  The scanner itself is not added to search results or to the nav.
 */
(function () {
  'use strict';
  var BASE = '/oddity-console';
  var PAGES = [
    { path: '/', title: 'Home', kicker: 'ApexVoidX', summary: 'Oddity Console is the record for ApexVoidX. Projects are not shown here.', listed: true, keywords: 'home apexvoidx oddity console still compiling' },
    { path: '/log', title: 'Status log', kicker: 'Record', summary: 'System status, The Polite Annexation, and the thank-you notes, each linked to the post on X.', listed: true, keywords: 'log status system status annexation thank you' },
    { path: '/story', title: 'The story', kicker: 'Record', summary: 'How ApexVoidX and DoublePenny sit under Compile Oddity, and what this site is not.', listed: true, keywords: 'story compile oddity two accounts identities' },
    { path: '/disclosure', title: 'Disclosure', kicker: 'Record', summary: 'What has launched, what has not, and the trading disclosure. No price promises.', listed: true, keywords: 'disclosure transparency wallets risk solana' },
    { path: '/faq', title: 'FAQ', kicker: 'Record', summary: 'Short answers on the site, the accounts, and the tokens.', listed: true, keywords: 'faq questions utility launched' },
    { path: '/projects', title: 'Projects', kicker: 'Filed', summary: 'StillComp has not launched. DoublePenny is a 30-day fictional doubling story on Solana.', listed: false, keywords: 'projects stillcomp dblpenny doublepenny incomplete mint' },
    { path: '/gallery', title: 'Gallery', kicker: 'Filed', summary: 'The ApexVoidX wordmark and crystal. Unfinished variant art is not shown.', listed: false, keywords: 'gallery art mascot crystal banner profile' },
    { path: '/annexation', title: 'The Polite Annexation', kicker: 'Project', summary: 'Satire series told one numbered error at a time. Open it from the Projects menu.', listed: false, keywords: 'annexation polite satire error niagara canada' }
  ];

  var projectsWrap = document.querySelector('[data-avx-projects]');
  var projectsBtn = document.querySelector('[data-avx-projects-btn]');
  var projectsMenu = document.querySelector('[data-avx-projects-menu]');
  var searchBtn = document.querySelector('[data-avx-search-btn]');
  var searchPanel = document.getElementById('site-search');
  var searchInput = document.querySelector('[data-avx-search-input]');
  var searchResults = document.querySelector('[data-avx-search-results]');
  var menuBtn = document.querySelector('[data-avx-menu-btn]');
  var mobileNav = document.querySelector('[data-avx-mobile-nav]');
  var iconOpen = document.querySelector('[data-avx-icon-open]');
  var iconClose = document.querySelector('[data-avx-icon-close]');

  function setOpen(el, btn, on) {
    if (!el) return;
    el.hidden = !on;
    if (btn) btn.setAttribute('aria-expanded', on ? 'true' : 'false');
  }
  function closeAll() {
    setOpen(projectsMenu, projectsBtn, false);
    setOpen(searchPanel, searchBtn, false);
    setOpen(mobileNav, menuBtn, false);
    if (menuBtn) menuBtn.setAttribute('aria-label', 'Open menu');
    if (iconOpen) iconOpen.hidden = false;
    if (iconClose) iconClose.hidden = true;
  }

  if (projectsBtn && projectsMenu) {
    projectsBtn.addEventListener('click', function () {
      var on = projectsMenu.hidden;
      setOpen(searchPanel, searchBtn, false);
      setOpen(projectsMenu, projectsBtn, on);
    });
    document.addEventListener('pointerdown', function (e) {
      if (projectsWrap && !projectsWrap.contains(e.target)) setOpen(projectsMenu, projectsBtn, false);
    });
  }

  if (menuBtn && mobileNav) {
    menuBtn.addEventListener('click', function () {
      var on = mobileNav.hidden;
      setOpen(searchPanel, searchBtn, false);
      setOpen(projectsMenu, projectsBtn, false);
      setOpen(mobileNav, menuBtn, on);
      menuBtn.setAttribute('aria-label', on ? 'Close menu' : 'Open menu');
      if (iconOpen) iconOpen.hidden = on;
      if (iconClose) iconClose.hidden = !on;
    });
  }

  function searchPages(q) {
    var terms = String(q || '').toLowerCase().replace(/[^a-z0-9$\s]/g, ' ').split(/\s+/).filter(Boolean);
    if (!terms.length) return [];
    return PAGES.map(function (p) {
      var hay = [p.title, p.kicker, p.summary, p.keywords].join(' ').toLowerCase();
      var score = terms.reduce(function (n, t) { return n + (hay.indexOf(t) >= 0 ? 1 : 0); }, 0);
      return { page: p, score: score };
    }).filter(function (x) { return x.score > 0; })
      .sort(function (a, b) { return b.score - a.score || Number(b.page.listed) - Number(a.page.listed); })
      .map(function (x) { return x.page; });
  }

  function renderSearch() {
    if (!searchResults || !searchInput) return;
    var q = searchInput.value.trim();
    searchResults.textContent = '';
    if (!q) return;
    var hits = searchPages(q);
    if (!hits.length) {
      var empty = document.createElement('li');
      empty.className = 'py-3 text-sm text-muted';
      empty.textContent = 'Nothing on file for that.';
      searchResults.appendChild(empty);
      return;
    }
    hits.forEach(function (p) {
      var li = document.createElement('li');
      var a = document.createElement('a');
      a.href = BASE + (p.path === '/' ? '/' : p.path);
      a.className = 'block py-3 no-underline';
      a.innerHTML = '<span class="flex items-baseline justify-between gap-3"><span class="text-fg"></span><span class="text-xs uppercase tracking-widest text-gold"></span></span><span class="mt-1 block text-sm text-muted"></span>';
      a.querySelector('.text-fg').textContent = p.title;
      a.querySelector('.text-gold').textContent = p.kicker;
      a.querySelector('.text-muted').textContent = p.summary;
      a.addEventListener('click', closeAll);
      li.appendChild(a);
      searchResults.appendChild(li);
    });
  }

  if (searchBtn && searchPanel && searchInput) {
    searchBtn.addEventListener('click', function () {
      var on = searchPanel.hidden;
      setOpen(projectsMenu, projectsBtn, false);
      setOpen(mobileNav, menuBtn, false);
      setOpen(searchPanel, searchBtn, on);
      if (on) setTimeout(function () { searchInput.focus(); }, 0);
    });
    searchInput.addEventListener('input', renderSearch);
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeAll();
    if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      var t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
      e.preventDefault();
      setOpen(projectsMenu, projectsBtn, false);
      setOpen(mobileNav, menuBtn, false);
      setOpen(searchPanel, searchBtn, true);
      if (searchInput) searchInput.focus();
    }
  });
})();
