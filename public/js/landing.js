'use strict';

(async () => {
    await window.OZAMA_RUNTIME?.ready;
    // window.OZAMA_I18N lo asigna un <script defer> -- si este bloque
    // (inline, no deferido) llega aca ANTES de que ese script corra,
    // "window.OZAMA_I18N?.ready" es undefined y un await ahi no espera
    // nada de verdad (se detecto en vivo: los botones que dependen de
    // sesion quedaban en español tras recargar con ingles ya elegido).
    // Hay que sondear hasta que el objeto exista de verdad primero.
    while (!window.OZAMA_I18N) await new Promise((r) => setTimeout(r, 10));
    await window.OZAMA_I18N.ready;
    document.body.classList.add('is-loaded');
    const revealTargets = document.querySelectorAll('.scroll-reveal');
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries, observer) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      }, { threshold: 0.12 });
      revealTargets.forEach((el) => io.observe(el));
    } else {
      revealTargets.forEach((el) => el.classList.add('is-visible'));
    }

    const storedUser = (() => {
      try { return JSON.parse(localStorage.getItem('ozama-user') || 'null'); }
      catch (_) { return null; }
    })();

    const storedToken = window.OZAMA_RUNTIME?.getAuthToken?.() || '';
    const isLoggedIn = Boolean(storedUser && (storedToken || !window.OZAMA_RUNTIME?.native));

    // Estos textos dependen de DOS cosas a la vez (idioma + sesion), no
    // solo de [data-i18n] -- por eso se resuelven aca, y se vuelven a
    // aplicar cuando cambia el idioma (ozama:language-changed), nunca
    // solo una vez al cargar.
    function applyAuthNav() {
      const t = (key, fallback) => window.OZAMA_I18N?.t(key) || fallback;
      const navProfile = document.getElementById('nav-profile');
      const navCta = document.getElementById('nav-cta');
      const ctaPlay = document.getElementById('cta-play');
      const heroPlay = document.getElementById('hero-play');
      const rankingRegister = document.getElementById('ranking-register');
      const finalPlay = document.getElementById('final-play');

      if (isLoggedIn) {
        if (navProfile) {
          navProfile.hidden = false;
          navProfile.href = '/profile.html';
          navProfile.textContent = storedUser.username || t('common.profile', 'Perfil');
        }
        // El servidor calcula isAdmin contra ADMIN_EMAILS; este toggle es
        // solo comodidad visual, el control real vive en requireAdmin().
        document.querySelectorAll('[data-admin-access]').forEach((el) => {
          el.hidden = !storedUser.isAdmin;
          if (storedUser.isAdmin) el.removeAttribute('aria-hidden');
          else el.setAttribute('aria-hidden', 'true');
        });
        if (navCta) { navCta.textContent = t('landing.playNow', 'Jugar ahora'); navCta.href = '/lobby.html'; }
        if (ctaPlay) ctaPlay.href = '/lobby.html';
        if (heroPlay) heroPlay.href = '/lobby.html';
        if (rankingRegister) { rankingRegister.textContent = t('landing.viewMyProfile', 'Ver mi perfil'); rankingRegister.href = '/profile.html'; }
        if (finalPlay) finalPlay.href = '/lobby.html';
      } else {
        if (navCta) navCta.textContent = t('landing.playNow', 'Jugar ahora');
        if (heroPlay) heroPlay.textContent = t('landing.playNow', 'Jugar ahora');
        if (rankingRegister) rankingRegister.textContent = t('landing.viewFullRanking', 'Ver ranking completo');
      }
    }

    applyAuthNav();
    document.addEventListener('ozama:language-changed', applyAuthNav);

    function countryCode(country) {
      const code = String(country || 'DO').trim().toLowerCase();
      return /^[a-z]{2}$/.test(code) ? code : 'do';
    }

    function escapeHtml(value) {
      return String(value ?? '').replace(/[&<>"']/g, (char) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;',
      }[char]));
    }

    function avatarMarkup(player) {
      if (player.avatarImage) {
        return `<span class="avatar"><img src="${escapeHtml(player.avatarImage)}" alt="Avatar de ${escapeHtml(player.username || 'jugador')}" loading="lazy" width="38" height="38"></span>`;
      }
      const initial = escapeHtml((player.username || '?').charAt(0).toUpperCase());
      return `<span class="avatar" aria-hidden="true">${initial}</span>`;
    }

    function renderLeaderboard(players) {
      const table = document.getElementById('lb-table');
      if (!table) return;

      if (!players.length) {
        table.innerHTML = `<div class="lb-empty">${window.OZAMA_I18N?.t('landing.noPlayersYet') || 'Aún no hay jugadores registrados.'}</div>`;
        return;
      }

      table.innerHTML = players.slice(0, 10).map((player, index) => {
        const stats = player.stats || {};
        const wins = Number(stats.wins || 0);
        const losses = Number(stats.losses || 0);
        const draws = Number(stats.draws || 0);
        const games = wins + losses + draws;
        const streak = Number(stats.streak ?? Math.max(0, Math.min(12, wins - losses)));
        const code = countryCode(player.country);
        const username = escapeHtml(player.username || 'Jugador');
        const myRow = storedUser && player.username === storedUser.username ? ' style="border-left:3px solid #C8983C;"' : '';

        return `
          <div class="lb-row"${myRow}>
            <div class="lb-rank">${index + 1}</div>
            <div class="lb-player">
              ${avatarMarkup(player)}
              <div>
                <div class="player-name">${username}</div>
                <div class="player-country">
                  <img class="flag" src="https://flagcdn.com/40x30/${code}.png" alt="Bandera de ${code.toUpperCase()}" loading="lazy" width="24" height="18" onerror="this.style.visibility='hidden'">
                  <span>${code.toUpperCase()}</span>
                </div>
              </div>
            </div>
            <div class="lb-elo">${Number(player.elo || 1200)}</div>
            <div class="lb-num">${wins}</div>
            <div class="lb-num">${games}</div>
            <div class="lb-num">${streak}</div>
          </div>
        `;
      }).join('');
    }

    function renderRankingState(kind, message) {
      const table = document.getElementById('lb-table');
      if (!table) return;

      table.setAttribute('aria-busy', kind === 'loading' ? 'true' : 'false');

      if (kind === 'loading') {
        const skeletonRows = Array.from(
          { length: 5 },
          () => '<div class="lb-skeleton-row"><i></i><i></i><i></i><i></i></div>'
        ).join('');

        table.innerHTML = `
          <div class="lb-skeleton" aria-label="Cargando ranking">${skeletonRows}</div>
          <p class="lb-waking" id="lb-waking" hidden>
            ${window.OZAMA_I18N?.t('landing.serverWaking') || 'El servidor está despertando…'}
          </p>
        `;
        return;
      }

      if (kind === 'error') {
        table.innerHTML = `
          <div class="lb-state">
            <p>${escapeHtml(message)}</p>
            <button class="btn-secondary lb-retry" type="button" id="lb-retry">
              ${window.OZAMA_I18N?.t('landing.retry') || 'Reintentar'}
            </button>
          </div>
        `;
      }
    }

    let leaderboardRequest = 0;

    async function loadLeaderboard() {
      const requestId = ++leaderboardRequest;
      const table = document.getElementById('lb-table');
      if (!table) return;

      renderRankingState('loading');

      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 15000);
      const wakeNotice = window.setTimeout(() => {
        if (requestId !== leaderboardRequest) return;
        const notice = document.getElementById('lb-waking');
        if (notice) notice.hidden = false;
      }, 3000);

      try {
        const response = await fetch('/api/user/leaderboard', {
          signal: controller.signal,
          cache: 'no-store',
        });

        if (!response.ok) throw new Error('leaderboard');

        const data = await response.json();
        if (requestId !== leaderboardRequest) return;

        renderLeaderboard(Array.isArray(data.players) ? data.players : []);
        table.setAttribute('aria-busy', 'false');
      } catch (error) {
        if (requestId !== leaderboardRequest) return;

        const message = error?.name === 'AbortError'
          ? (window.OZAMA_I18N?.t('landing.rankingTimeout') || 'El servidor tardó demasiado en responder.')
          : (window.OZAMA_I18N?.t('landing.rankingLoadError') || 'No se pudo cargar el ranking.');

        renderRankingState('error', message);
      } finally {
        window.clearTimeout(timeout);
        window.clearTimeout(wakeNotice);
      }
    }

    document.addEventListener('click', (event) => {
      if (event.target.closest('#lb-retry')) loadLeaderboard();
    });

    loadLeaderboard();
    document.addEventListener('ozama:language-changed', loadLeaderboard);

    // Menú móvil: el botón de juego permanece visible fuera del panel desplegable.
    const nav = document.querySelector('.nav');
    const navToggle = document.querySelector('.nav-toggle');
    const navLinks = document.getElementById('primary-navigation');

    if (navToggle && navLinks) {
      navToggle.addEventListener('click', () => {
        const isExpanded = navToggle.getAttribute('aria-expanded') === 'true';
        navToggle.setAttribute('aria-expanded', String(!isExpanded));
        navToggle.setAttribute('aria-label', isExpanded ? 'Abrir menú' : 'Cerrar menú');
        nav?.classList.toggle('menu-open', !isExpanded);
      });

      navLinks.addEventListener('click', (event) => {
        if (!event.target.closest('a')) return;
        navToggle.setAttribute('aria-expanded', 'false');
        navToggle.setAttribute('aria-label', 'Abrir menú');
        nav?.classList.remove('menu-open');
      });

      document.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape') return;
        navToggle.setAttribute('aria-expanded', 'false');
        navToggle.setAttribute('aria-label', 'Abrir menú');
        nav?.classList.remove('menu-open');
      });
    }

    const sectionLinks = [...document.querySelectorAll('.nav-links a[href^="#"]')];
    const sections = sectionLinks
      .map((link) => document.querySelector(link.getAttribute('href')))
      .filter(Boolean);

    if ('IntersectionObserver' in window && sections.length) {
      const sectionObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;

          sectionLinks.forEach((link) => {
            const isActive = link.getAttribute('href') === '#' + entry.target.id;
            if (isActive) link.setAttribute('aria-current', 'location');
            else link.removeAttribute('aria-current');
          });
        });
      }, { rootMargin: '-25% 0px -60% 0px' });

      sections.forEach((section) => sectionObserver.observe(section));
    }
    })();
