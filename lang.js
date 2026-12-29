(function () {
  var LANG_KEY = 'rt.legal.lang';
  var THEME_KEY = 'rt.legal.theme';
  var GOOGLE_CLIENT_ID = '1035145172768-skp4qlj48pi1696dlr93k8odjpci0tq3.apps.googleusercontent.com';
  var MAIN_ORIGIN = 'https://realtimetranslator.link';
  var isMainOrigin =
    window.location.hostname === 'realtimetranslator.link' ||
    window.location.hostname === 'www.realtimetranslator.link' ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1';

  var currentUser = null;

  function detectLang() {
    var params = new URLSearchParams(window.location.search);
    var q = (params.get('lang') || '').toLowerCase();
    if (q === 'es' || q === 'en') return q;
    try {
      var saved = localStorage.getItem(LANG_KEY);
      if (saved === 'es' || saved === 'en') return saved;
    } catch (_) {}
    var nav = (navigator.language || 'es').toLowerCase();
    return nav.startsWith('en') ? 'en' : 'es';
  }

  function currentLang() {
    return document.documentElement.getAttribute('data-active-lang') || 'es';
  }

  function detectDark() {
    try {
      var saved = localStorage.getItem(THEME_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
    } catch (_) {}
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  }

  function applyTheme(isDark) {
    document.documentElement.classList.toggle('dark', isDark);
    try { localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light'); } catch (_) {}
    var btn = document.getElementById('theme-toggle');
    if (btn) {
      btn.setAttribute('aria-pressed', isDark ? 'true' : 'false');
      btn.setAttribute('title', isDark ? 'Cloud White' : 'Slate Ink');
      btn.innerHTML = isDark
        ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>'
        : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
    }
  }

  function applyLang(lang) {
    document.documentElement.setAttribute('data-active-lang', lang);
    document.documentElement.setAttribute('lang', lang);
    try { localStorage.setItem(LANG_KEY, lang); } catch (_) {}
    document.querySelectorAll('[data-set-lang]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', btn.getAttribute('data-set-lang') === lang ? 'true' : 'false');
    });
    var titleEl = document.querySelector('meta[name="title-' + lang + '"]');
    if (titleEl) document.title = titleEl.getAttribute('content');
    renderAuthControls();
  }

  function loadGoogleGsi(cb) {
    if (window.google && window.google.accounts && window.google.accounts.id) {
      cb(window.google);
      return;
    }
    var existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (existing) {
      existing.addEventListener('load', function () { cb(window.google); });
      return;
    }
    var s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.defer = true;
    s.onload = function () { cb(window.google); };
    document.head.appendChild(s);
  }

  function openGoogleModal(mode) {
    if (!isMainOrigin) {
      window.location.href = MAIN_ORIGIN + '/?auth=' + encodeURIComponent(mode) + '&lang=' + currentLang();
      return;
    }
    var existing = document.getElementById('rt-legal-auth-modal');
    if (existing) existing.remove();

    var isEs = currentLang() === 'es';
    var title = mode === 'register'
      ? (isEs ? 'Crear cuenta' : 'Create account')
      : (isEs ? 'Iniciar sesión' : 'Sign in');
    var sub = mode === 'register'
      ? (isEs ? 'Regístrate con tu cuenta de Google para continuar.' : 'Sign up with your Google account to continue.')
      : (isEs ? 'Accede con tu cuenta de Google para continuar.' : 'Sign in with your Google account to continue.');

    var overlay = document.createElement('div');
    overlay.id = 'rt-legal-auth-modal';
    overlay.className = 'rt-auth-overlay';
    overlay.innerHTML =
      '<div class="rt-auth-card" role="dialog" aria-modal="true">' +
        '<button type="button" class="rt-auth-close" aria-label="Close">&times;</button>' +
        '<h3>' + title + '</h3>' +
        '<p>' + sub + '</p>' +
        '<div class="rt-auth-gsi"><div id="rt-legal-gsi-slot" class="rt-auth-gsi-pill"></div></div>' +
        '<div id="rt-legal-auth-err" class="rt-auth-err" hidden></div>' +
      '</div>';

    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) overlay.remove();
    });
    overlay.querySelector('.rt-auth-close').addEventListener('click', function () {
      overlay.remove();
    });
    document.body.appendChild(overlay);

    loadGoogleGsi(function (google) {
      var slot = document.getElementById('rt-legal-gsi-slot');
      var errBox = document.getElementById('rt-legal-auth-err');
      if (!slot || !google || !google.accounts || !google.accounts.id) return;
      google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: function (resp) {
          if (!resp || !resp.credential) return;
          fetch('/api/auth/google', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ credential: resp.credential }),
          })
            .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d }; }); })
            .then(function (res) {
              if (!res.ok || (res.data && res.data.ok === false)) {
                throw new Error((res.data && res.data.error) || (isEs ? 'No pudimos iniciar sesión en este momento.' : 'We could not sign you in right now.'));
              }
              currentUser = res.data.user || null;
              overlay.remove();
              renderAuthControls();
            })
            .catch(function (err) {
              if (errBox) {
                errBox.textContent = err.message || (isEs ? 'No pudimos iniciar sesión en este momento.' : 'We could not sign you in right now.');
                errBox.hidden = false;
              }
            });
        },
      });
      google.accounts.id.renderButton(slot, {
        theme: document.documentElement.classList.contains('dark') ? 'filled_black' : 'outline',
        size: 'large',
        shape: 'pill',
        width: 280,
        text: mode === 'register' ? 'signup_with' : 'signin_with',
        locale: isEs ? 'es' : 'en',
      });
    });
  }

  function renderAuthControls() {
    var box = document.getElementById('rt-legal-auth-nav');
    if (!box) return;
    var isEs = currentLang() === 'es';
    box.innerHTML = '';

    if (currentUser) {
      var profileLink = document.createElement('a');
      profileLink.href = isMainOrigin ? '/profile' : MAIN_ORIGIN + '/profile';
      profileLink.className = 'rt-nav-btn rt-nav-btn-profile';
      profileLink.textContent = currentUser.name || (isEs ? 'Mi perfil' : 'My profile');
      box.appendChild(profileLink);

      if (isMainOrigin) {
        var outBtn = document.createElement('button');
        outBtn.type = 'button';
        outBtn.className = 'rt-nav-btn rt-nav-btn-ghost';
        outBtn.textContent = isEs ? 'Salir' : 'Sign out';
        outBtn.addEventListener('click', function () {
          fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).finally(function () {
            currentUser = null;
            renderAuthControls();
          });
        });
        box.appendChild(outBtn);
      }
      return;
    }

    var loginBtn = document.createElement('button');
    loginBtn.type = 'button';
    loginBtn.className = 'rt-nav-btn rt-nav-btn-ghost';
    loginBtn.textContent = isEs ? 'Iniciar sesión' : 'Sign in';
    loginBtn.addEventListener('click', function () { openGoogleModal('login'); });
    box.appendChild(loginBtn);

    var regBtn = document.createElement('button');
    regBtn.type = 'button';
    regBtn.className = 'rt-nav-btn rt-nav-btn-primary';
    regBtn.textContent = isEs ? 'Registrarse' : 'Sign up';
    regBtn.addEventListener('click', function () { openGoogleModal('register'); });
    box.appendChild(regBtn);
  }

  function setupProgressAndToc() {
    var bar = document.createElement('div');
    bar.className = 'read-progress';
    bar.setAttribute('aria-hidden', 'true');
    var fill = document.createElement('span');
    bar.appendChild(fill);
    document.body.prepend(bar);

    var updateProgress = function () {
      var docH = document.documentElement.scrollHeight - window.innerHeight;
      var ratio = docH > 0 ? Math.min(1, Math.max(0, window.scrollY / docH)) : 0;
      fill.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';
    };
    window.addEventListener('scroll', updateProgress, { passive: true });
    window.addEventListener('resize', updateProgress, { passive: true });
    updateProgress();

    if (!('IntersectionObserver' in window)) return;
    var headings = document.querySelectorAll('.doc h2[id]');
    if (!headings.length) return;
    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          var id = entry.target.getAttribute('id');
          var layout = entry.target.closest('.layout');
          if (!layout) return;
          layout.querySelectorAll('.toc a').forEach(function (a) {
            a.classList.toggle('is-active', a.getAttribute('href') === '#' + id);
          });
        });
      },
      { rootMargin: '-88px 0px -70% 0px', threshold: 0 },
    );
    headings.forEach(function (h) { observer.observe(h); });
  }

  applyTheme(detectDark());
  applyLang(detectLang());

  document.addEventListener('DOMContentLoaded', function () {
    applyTheme(document.documentElement.classList.contains('dark'));
    applyLang(document.documentElement.getAttribute('data-active-lang') || detectLang());

    var nav = document.querySelector('.nav-links');
    if (nav && !document.getElementById('theme-toggle')) {
      var btn = document.createElement('button');
      btn.id = 'theme-toggle';
      btn.type = 'button';
      btn.className = 'theme-btn';
      btn.setAttribute('aria-label', 'Toggle light and dark theme');
      btn.addEventListener('click', function () {
        applyTheme(!document.documentElement.classList.contains('dark'));
      });
      nav.appendChild(btn);
      applyTheme(document.documentElement.classList.contains('dark'));
    }

    if (nav && !document.getElementById('rt-legal-auth-nav')) {
      var authBox = document.createElement('div');
      authBox.id = 'rt-legal-auth-nav';
      authBox.className = 'rt-legal-auth-nav';
      nav.appendChild(authBox);
      renderAuthControls();
      if (isMainOrigin) {
        fetch('/api/me', { credentials: 'include' })
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (d) {
            currentUser = d && d.authenticated ? d.user : null;
            renderAuthControls();
          })
          .catch(function () {});
      }
    }

    document.querySelectorAll('[data-set-lang]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var next = btn.getAttribute('data-set-lang');
        applyLang(next);
        var url = new URL(window.location.href);
        url.searchParams.set('lang', next);
        window.history.replaceState({}, '', url.toString());
      });
    });

    setupProgressAndToc();
  });
})();
