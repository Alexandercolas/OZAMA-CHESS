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
      const ctaBot = document.getElementById('cta-bot');
      const ctaRegister = document.getElementById('cta-register');
      const rankingRegister = document.getElementById('ranking-register');
      const finalPlay = document.getElementById('final-play');
      const finalBot = document.getElementById('final-bot');
      const finalLogin = document.getElementById('final-login');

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
        if (navCta) { navCta.textContent = t('common.goToLobby', 'Ir al lobby'); navCta.href = '/lobby.html'; }
        if (ctaPlay) ctaPlay.href = '/lobby.html';
        if (ctaBot) ctaBot.href = '/lobby.html#bot';
        if (ctaRegister) { ctaRegister.textContent = t('common.viewProfile', 'Ver perfil'); ctaRegister.href = '/profile.html'; }
        if (rankingRegister) { rankingRegister.textContent = t('landing.viewMyProfile', 'Ver mi perfil'); rankingRegister.href = '/profile.html'; }
        if (finalPlay) finalPlay.href = '/lobby.html';
        if (finalBot) finalBot.href = '/lobby.html#bot';
        if (finalLogin) { finalLogin.textContent = t('common.viewProfile', 'Ver perfil'); finalLogin.href = '/profile.html'; }
      } else {
        if (navCta) navCta.textContent = t('common.playNow', 'Jugar ahora');
        if (ctaRegister) ctaRegister.textContent = t('landing.createAccount', 'Crear cuenta');
        if (rankingRegister) rankingRegister.textContent = t('landing.viewFullRanking', 'Ver ranking completo');
        if (finalLogin) finalLogin.textContent = t('landing.finalLogin', 'Iniciar sesión');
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
        return `<span class="avatar"><img src="${escapeHtml(player.avatarImage)}" alt=""></span>`;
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
                  <img class="flag" src="https://flagcdn.com/40x30/${code}.png" alt="${code.toUpperCase()}" onerror="this.style.visibility='hidden'">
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

    async function loadLeaderboard() {
      try {
        const response = await fetch('/api/user/leaderboard');
        if (!response.ok) throw new Error('leaderboard');
        const data = await response.json();
        renderLeaderboard(Array.isArray(data.players) ? data.players : []);
      } catch (_) {
        const table = document.getElementById('lb-table');
        if (table) table.innerHTML = `<div class="lb-empty">${window.OZAMA_I18N?.t('landing.rankingLoadError') || 'No se pudo cargar el ranking.'}</div>`;
      }
    }

    loadLeaderboard();
    // El estado vacio/error del ranking se escribe con innerHTML (no
    // [data-i18n]), asi que un cambio de idioma DESPUES de la primera
    // carga no lo tocaba -- se detecto probando el switcher en vivo con
    // una base sin jugadores. Re-cargar es barato y tambien refresca
    // cualquier fila real que ya se hubiera pintado.
    document.addEventListener('ozama:language-changed', loadLeaderboard);
    })();
