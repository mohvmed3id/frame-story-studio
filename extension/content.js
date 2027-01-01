(() => {
  if (window.__frameExtensionLoaded) return;
  window.__frameExtensionLoaded = true;

  function pickBestSrc(imgEl) {
    if (!imgEl) return null;
    const srcset = imgEl.getAttribute('srcset') || imgEl.getAttribute('data-srcset') || '';
    if (srcset) {
      const candidates = srcset
        .split(',')
        .map((part) => part.trim().split(/\s+/))
        .filter((parts) => parts[0] && parts[0].startsWith('http'));
      if (candidates.length > 0) {
        // Prefer the last (highest-res 2x) candidate
        return candidates[candidates.length - 1][0];
      }
    }
    const src = imgEl.getAttribute('src') || imgEl.getAttribute('data-src') || '';
    return src.startsWith('http') ? src : null;
  }

  function extractCssUrl(str) {
    if (!str) return null;
    const m = str.match(/url\(["']?(https?:\/\/[^"')]+)["']?\)/i);
    return m ? m[1] : null;
  }

  function parseRatingFromElement(el) {
    if (!el) return null;
    const cls = el.className || '';
    const ratedMatch = cls.match(/rated-(\d+)/);
    if (ratedMatch) {
      const val = Number(ratedMatch[1]) / 2;
      if (val >= 0.5 && val <= 5) return val;
    }
    const text = el.textContent || '';
    const full = (text.match(/★/g) || []).length;
    const half = text.includes('½') ? 0.5 : 0;
    if (full > 0 || half > 0) return Math.min(5, full + half);
    return null;
  }

  function detectPageKind() {
    const path = window.location.pathname.replace(/\/+$/, '');
    const parts = path.split('/').filter(Boolean);
    if (parts.length >= 3 && parts[1] === 'film') return 'review'; // /:user/film/:slug
    if (parts.length >= 2 && parts[0] === 'film') return 'film'; // /film/:slug
    if (
      parts.length === 1 &&
      !['films', 'lists', 'members', 'journal', 'activity', 'settings', 'search', 'sign-in'].includes(
        parts[0].toLowerCase()
      )
    ) {
      return 'profile';
    }
    return 'other';
  }

  function extractLetterboxdData() {
    const pageKind = detectPageKind();
    const pathParts = window.location.pathname.split('/').filter(Boolean);

    // 1. Logged-in user or profile owner (username, displayName, exact avatar URL)
    let username = '';
    let displayName = '';
    let avatarUrl = null;

    // Try logged-in account menu in header first
    const navAccountLink = document.querySelector(
      '.nav-account > a[href^="/"], .main-nav .nav-account a.has-icon, a.navlink.has-icon[href^="/"]'
    );
    if (navAccountLink) {
      const href = navAccountLink.getAttribute('href') || '';
      const m = href.match(/^\/([a-zA-Z0-9_-]+)\/?$/);
      if (m) username = m[1];
      const navAvatar = navAccountLink.querySelector('img');
      if (navAvatar) avatarUrl = pickBestSrc(navAvatar);
      const navLabel = navAccountLink.querySelector('.label');
      if (navLabel && navLabel.textContent) displayName = navLabel.textContent.trim();
    }

    // If on a review page (/:user/film/:slug), prefer that review author's avatar & handle
    if (pageKind === 'review') {
      const reviewAuthor = pathParts[0] || '';
      if (reviewAuthor) username = reviewAuthor;
      const authorAvatar = document.querySelector(
        '.viewing-header .avatar img, .person-summary .avatar img, .film-viewing-info-wrapper .avatar img, .review-detail .avatar img'
      );
      if (authorAvatar) {
        const src = pickBestSrc(authorAvatar);
        if (src) avatarUrl = src;
      }
      const authorNameEl = document.querySelector(
        '.viewing-header .name, .person-summary .name, .film-viewing-info-wrapper .name'
      );
      if (authorNameEl && authorNameEl.textContent) {
        displayName = authorNameEl.textContent.trim();
      }
    }

    // If on a profile page (/:user/), grab the profile's full-res avatar & display name
    if (pageKind === 'profile') {
      username = pathParts[0] || username;
      const profAvatar = document.querySelector(
        '.profile-avatar img, .person-summary .avatar img, .profile-header .avatar img'
      );
      if (profAvatar) {
        const src = pickBestSrc(profAvatar);
        if (src) avatarUrl = src;
      }
      if (!avatarUrl) {
        const ogImg = document.querySelector('meta[property="og:image"]')?.getAttribute('content');
        if (ogImg && (ogImg.includes('/avatar/') || ogImg.includes('gravatar.com'))) {
          avatarUrl = ogImg;
        }
      }
      const profName = document.querySelector(
        'h1.person-display-name, .profile-name h1, .person-display-name .displayname'
      );
      if (profName && profName.textContent) {
        displayName = profName.textContent.trim();
      }
    }

    // Fallback: any avatar img matching a.ltrbxd.com/resized/avatar
    if (!avatarUrl) {
      const anyAvatar = document.querySelector(
        'img[src*="a.ltrbxd.com/resized/avatar"], img[src*="secure.gravatar.com/avatar"]'
      );
      if (anyAvatar) avatarUrl = pickBestSrc(anyAvatar);
    }

    // 2. Movie Title & Year
    let movieTitle = '';
    let movieYear = '';

    if (pageKind === 'review' || pageKind === 'film') {
      const titleEl = document.querySelector(
        'h1.headline-1.filmtitle, .film-title-wrapper h1, .headline-1.primaryname, .film-viewing-info-wrapper h1 a, h1.headline-1 a[href^="/film/"]'
      );
      if (titleEl && titleEl.textContent) {
        movieTitle = titleEl.textContent.trim();
      }
      const yearEl = document.querySelector(
        '.releaseyear a, .film-title-wrapper .metadata a, .metadata a[href*="/films/year/"], .film-viewing-info-wrapper .metadata a'
      );
      if (yearEl && yearEl.textContent) {
        const ym = yearEl.textContent.match(/\b(18|19|20)\d{2}\b/);
        if (ym) movieYear = ym[0];
      }
      if (!movieTitle) {
        const ogTitle = document.querySelector('meta[property="og:title"]')?.getAttribute('content') || '';
        const cleaned = ogTitle
          .replace(/^A [★½]+ review of /i, '')
          .replace(/^Review of /i, '')
          .replace(/\s*\(\d{4}\).*$/, '')
          .trim();
        if (cleaned) movieTitle = cleaned;
        const ym = ogTitle.match(/\((\d{4})\)/);
        if (!movieYear && ym) movieYear = ym[1];
      }
    }

    // 3. Exact Poster (captures user's custom Patron poster!)
    let posterUrl = null;
    if (pageKind === 'review' || pageKind === 'film') {
      const posterImgs = Array.from(
        document.querySelectorAll(
          '.film-poster img, .poster-container img, .js-poster img, img[src*="film-poster"]'
        )
      );
      for (const img of posterImgs) {
        const src = pickBestSrc(img);
        if (src && src.includes('film-poster') && !src.includes('empty-poster')) {
          posterUrl = src;
          break;
        }
      }
    }

    // 4. Exact Backdrop (captures custom Patron backdrop if set!)
    let backdropUrl = null;
    const backdropEl = document.querySelector('#backdrop, .backdropimage');
    if (backdropEl) {
      backdropUrl =
        backdropEl.getAttribute('data-backdrop2x') ||
        backdropEl.getAttribute('data-backdrop') ||
        extractCssUrl(backdropEl.style?.backgroundImage) ||
        extractCssUrl(window.getComputedStyle(backdropEl).backgroundImage);
    }

    // 5. Star Rating
    let rating = null;
    if (pageKind === 'review') {
      const ratingEl = document.querySelector(
        '.viewing-header .rating, .film-viewing-info-wrapper .rating, .review-detail .rating, span.rating[class*="rated-"]'
      );
      rating = parseRatingFromElement(ratingEl);
    } else if (pageKind === 'film') {
      const userRatingEl = document.querySelector(
        '.rateit-selected, .your-rating .rating, .js-film-actions .rating[class*="rated-"]'
      );
      rating = parseRatingFromElement(userRatingEl);
    }

    // 6. Full Review Text
    let reviewText = '';
    if (pageKind === 'review') {
      const bodyEl = document.querySelector('.review .body-text, .js-review-body, .review-detail .body-text');
      if (bodyEl) {
        const paragraphs = Array.from(bodyEl.querySelectorAll('p'))
          .filter((p) => !p.classList.contains('spoiler-warning') && !p.textContent?.includes('This review may contain spoilers'))
          .map((p) => (p.textContent || '').trim())
          .filter(Boolean);
        reviewText = paragraphs.join('\n\n') || (bodyEl.textContent || '').trim();
      }
    }

    // 7. Exact TMDB Movie ID
    let tmdbMovieId = null;
    const bodyTmdb = document.body?.getAttribute('data-tmdb-id');
    if (bodyTmdb && /^\d+$/.test(bodyTmdb)) {
      tmdbMovieId = Number(bodyTmdb);
    } else {
      const tmdbLink = document.querySelector('a[href*="themoviedb.org/movie/"]');
      const href = tmdbLink?.getAttribute('href') || '';
      const tm = href.match(/themoviedb\.org\/movie\/(\d+)/i);
      if (tm) tmdbMovieId = Number(tm[1]);
    }

    return {
      pageKind,
      username,
      displayName: displayName || username,
      avatarUrl,
      movieTitle,
      movieYear,
      rating,
      reviewText,
      posterUrl,
      backdropUrl,
      tmdbMovieId,
      letterboxdUri: window.location.href,
    };
  }

  // Listen for Popup extraction requests
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.type === 'EXTRACT_LETTERBOXD_DATA') {
      sendResponse({ ok: true, data: extractLetterboxdData() });
    }
  });

  // Inject clean floating "Create FRAME Story" / "Sync Profile to FRAME" action pill
  function injectFloatingButton() {
    const pageKind = detectPageKind();
    if (pageKind === 'other') return;
    if (document.getElementById('frame-studio-fab')) return;

    const btn = document.createElement('button');
    btn.id = 'frame-studio-fab';
    btn.type = 'button';

    const labelText =
      pageKind === 'profile' ? 'Sync Profile to FRAME' : 'Create FRAME Story';

    btn.innerHTML = `
      <span class="frame-dots">
        <span class="frame-dot frame-dot-orange"></span>
        <span class="frame-dot frame-dot-green"></span>
        <span class="frame-dot frame-dot-blue"></span>
      </span>
      <span class="frame-fab-label">${labelText}</span>
    `;

    btn.addEventListener('click', () => {
      const labelEl = btn.querySelector('.frame-fab-label');
      const data = extractLetterboxdData();
      btn.disabled = true;
      if (labelEl) labelEl.textContent = 'Opening FRAME...';

      chrome.runtime.sendMessage(
        {
          type: 'SEND_TO_FRAME',
          payload: {
            ...data,
            mode: pageKind === 'profile' ? 'profile' : 'story',
          },
        },
        (resp) => {
          btn.disabled = false;
          if (resp?.ok) {
            if (labelEl) labelEl.textContent = 'Sent to FRAME ✓';
            setTimeout(() => {
              if (labelEl) labelEl.textContent = labelText;
            }, 2200);
          } else {
            if (labelEl) labelEl.textContent = 'FRAME Offline — Start Server';
            setTimeout(() => {
              if (labelEl) labelEl.textContent = labelText;
            }, 3000);
          }
        }
      );
    });

    document.body.appendChild(btn);
  }

  // Wait briefly for Letterboxd lazy poster images to hydrate
  setTimeout(injectFloatingButton, 700);
})();
