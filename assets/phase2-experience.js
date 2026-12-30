(function phase2Experience(global) {
  'use strict';

  const config = global.DueDiligencePhase2Config;
  if (!config) return;
  const pricingCheckoutSafety = global.DueDiligencePricingCheckoutSafety || null;

  const state = {
    client: null,
    session: null,
    user: null,
    profile: null,
    initialized: false,
    authInitialized: false,
    authInitializationPromise: null,
    authListenerRegistered: false,
    authSdkRetryCount: 0,
    onboardingBusy: false,
    nativeView: null,
    previousFocus: null,
    reminderResolve: null,
    guestUsage: null,
    admin: null,
    authInFlight: false,
    authStartedAt: 0,
    authTimeout: null,
    signInNotificationAttempted: false,
    privateBetaAllowed: config.features?.privateBetaGate !== true,
    sessionRefreshPromise: null,
    userStatePromise: null,
    userStateUserId: null,
    welcomedUserId: null,
    sessionEventInitialized: false,
    lastSessionEventUserId: null,
    lastSessionEventAccessToken: null,
    authReturnPending: isAuthenticationReturn(),
    entryMediaInitialized: false,
    entryMediaFinished: true,
    entryMediaMode: '',
    entryMediaWatchdog: 0,
    onboardingRequired: false,
    tokenDisclosureVersion: '',
    nativeViewReturnToQuorum: false,
    examinationRoomDoorRequest: 0,
    nativeViewMode: 'route',
    nativeViewActionId: '',
    nativeViewContext: null,
    nativeViewOnClose: null,
    nativeViewReturnFocus: null,
    nativeViewScrollPosition: null,
    nativeViewSequence: 0,
    nativeViewClosing: false,
    overlayFocusOrigins: new Map(),
    pricingSnapshot: null,
    selectedPricingPlan: null,
    selectedPaymentMethod: null,
    selectedPaymentProof: null,
    latePaymentReviewDraft: null,
    paymentQrReady: false,
    pricingRefreshTimer: null,
  };

  let resolveAuthReady;
  const authReady = new Promise((resolve) => {
    resolveAuthReady = resolve;
  });

  const originalContinueAsGuest = global.continueAsGuest;
  let commercialLegal = Object.freeze({
    termsVersion: config.legal.termsVersion,
    privacyVersion: config.legal.privacyVersion,
  });
  const legalReviewNotice = 'Commercial launch document — prepared for independent legal review.';
  const lawSchools = Object.freeze([
    ['adamson-university', 'Adamson University'],
    ['aemilianum-college', 'Aemilianum College'],
    ['aklan-catholic-college', 'Aklan Catholic College'],
    ['andres-bonifacio-college', 'Andres Bonifacio College'],
    ['angeles-university-foundation', 'Angeles University Foundation'],
    ['araullo-university', 'Araullo University'],
    ['arellano-university', 'Arellano University'],
    ['ateneo-de-davao-university', 'Ateneo de Davao University'],
    ['ateneo-de-manila-university', 'Ateneo de Manila University'],
    ['ateneo-de-naga-university', 'Ateneo de Naga University'],
    ['ateneo-de-zamboanga-university', 'Ateneo de Zamboanga University'],
    ['batangas-state-university', 'Batangas State University'],
    ['bicol-college', 'Bicol College'],
    ['bicol-university', 'Bicol University'],
    ['bit-international-college', 'BIT International College'],
    ['bukidnon-state-university', 'Bukidnon State University'],
    ['bulacan-state-university', 'Bulacan State University'],
    ['cagayan-state-university', 'Cagayan State University'],
    ['cainta-catholic-college', 'Cainta Catholic College'],
    ['catanduanes-state-university', 'Catanduanes State University'],
    ['central-philippine-university', 'Central Philippine University'],
    ['centro-escolar-university', 'Centro Escolar University'],
    ['city-university-of-pasay', 'City University of Pasay'],
    ['colegio-de-la-purisima-concepcion', 'Colegio de la Purisima Concepcion'],
    ['cor-jesu-college', 'Cor Jesu College'],
    ['cotabato-state-university', 'Cotabato State University'],
    ['de-la-salle-lipa', 'De La Salle Lipa'],
    ['de-la-salle-university', 'De La Salle University'],
    ['de-la-salle-university-dasmarinas', 'De La Salle University – Dasmariñas'],
    ['dmc-college-foundation', 'DMC College Foundation'],
    ['don-mariano-marcos-memorial-state-university', 'Don Mariano Marcos Memorial State University'],
    ['dr-v-orestes-romualdez-educational-foundation', 'Dr. V. Orestes Romualdez Educational Foundation'],
    ['eastern-samar-state-university', 'Eastern Samar State University'],
    ['far-eastern-university', 'Far Eastern University'],
    ['father-saturnino-urios-university', 'Father Saturnino Urios University'],
    ['foundation-university', 'Foundation University'],
    ['holy-name-university', 'Holy Name University'],
    ['isabela-state-university-cauayan', 'Isabela State University – Cauayan Campus'],
    ['jose-rizal-memorial-state-university', 'Jose Rizal Memorial State University'],
    ['jose-rizal-university', 'Jose Rizal University'],
    ['josefina-h-cerilles-state-college', 'Josefina H. Cerilles State College – Pagadian Campus'],
    ['kalinga-state-university', 'Kalinga State University'],
    ['laguna-state-polytechnic-university', 'Laguna State Polytechnic University – Santa Cruz Campus'],
    ['leyte-colleges', 'Leyte Colleges'],
    ['liceo-de-cagayan-university', 'Liceo de Cagayan University'],
    ['lyceum-of-the-philippines-university', 'Lyceum of the Philippines University'],
    ['lyceum-northwestern-university', 'Lyceum Northwestern University'],
    ['manila-law-college', 'Manila Law College'],
    ['manuel-l-quezon-university', 'Manuel L. Quezon University'],
    ['manuel-s-enverga-university-foundation', 'Manuel S. Enverga University Foundation'],
    ['mariano-marcos-state-university', 'Mariano Marcos State University'],
    ['mindanao-state-university', 'Mindanao State University'],
    ['misamis-university', 'Misamis University'],
    ['new-era-university', 'New Era University'],
    ['northeastern-college', 'Northeastern College'],
    ['notre-dame-university', 'Notre Dame University'],
    ['northwestern-university', 'Northwestern University'],
    ['palawan-state-university', 'Palawan State University'],
    ['pamantasan-ng-lungsod-ng-maynila', 'Pamantasan ng Lungsod ng Maynila'],
    ['pampanga-state-university', 'Pampanga State University'],
    ['panpacific-university', 'Panpacific University'],
    ['philippine-christian-university', 'Philippine Christian University'],
    ['philippine-law-school', 'Philippine Law School'],
    ['polytechnic-university-of-the-philippines', 'Polytechnic University of the Philippines'],
    ['saint-louis-university', 'Saint Louis University'],
    ['saint-louis-college', 'Saint Louis College'],
    ['saint-marys-university', 'Saint Mary’s University'],
    ['saint-pauls-school-of-professional-studies', 'Saint Paul’s School of Professional Studies'],
    ['san-beda-university', 'San Beda University'],
    ['san-beda-college-alabang', 'San Beda College Alabang'],
    ['san-pablo-colleges', 'San Pablo Colleges'],
    ['san-sebastian-college-recoletos', 'San Sebastian College-Recoletos'],
    ['silliman-university', 'Silliman University'],
    ['st-dominic-savio-college', 'St. Dominic Savio College'],
    ['st-marys-college-of-tagum', 'St. Mary’s College of Tagum'],
    ['st-thomas-more-school-of-law-and-business', 'St. Thomas More School of Law and Business'],
    ['sultan-kudarat-state-university', 'Sultan Kudarat State University'],
    ['tarlac-state-university', 'Tarlac State University'],
    ['the-college-of-maasin', 'The College of Maasin'],
    ['universidad-de-manila', 'Universidad de Manila'],
    ['university-of-baguio', 'University of Baguio'],
    ['university-of-batangas', 'University of Batangas'],
    ['university-of-bohol', 'University of Bohol'],
    ['university-of-cagayan-valley', 'University of Cagayan Valley'],
    ['university-of-cebu', 'University of Cebu'],
    ['university-of-eastern-philippines', 'University of Eastern Philippines'],
    ['university-of-iloilo', 'University of Iloilo'],
    ['university-of-la-salette', 'University of La Salette'],
    ['university-of-makati', 'University of Makati'],
    ['university-of-mindanao', 'University of Mindanao'],
    ['university-of-negros-occidental-recoletos', 'University of Negros Occidental-Recoletos'],
    ['university-of-nueva-caceres', 'University of Nueva Caceres'],
    ['university-of-northern-philippines', 'University of Northern Philippines'],
    ['university-of-perpetual-help-system', 'University of Perpetual Help System'],
    ['university-of-pangasinan', 'University of Pangasinan'],
    ['university-of-saint-la-salle', 'University of Saint La Salle'],
    ['university-of-san-agustin', 'University of San Agustin'],
    ['university-of-san-carlos', 'University of San Carlos'],
    ['university-of-san-jose-recoletos', 'University of San Jose-Recoletos'],
    ['university-of-santo-tomas', 'University of Santo Tomas'],
    ['university-of-the-cordilleras', 'University of the Cordilleras'],
    ['university-of-the-east', 'University of the East'],
    ['university-of-the-philippines', 'University of the Philippines'],
    ['university-of-the-visayas', 'University of the Visayas'],
    ['urdaneta-city-university', 'Urdaneta City University'],
    ['virgen-milagrosa-university-foundation', 'Virgen Milagrosa University Foundation'],
    ['western-mindanao-state-university', 'Western Mindanao State University'],
    ['xavier-university-ateneo-de-cagayan', 'Xavier University – Ateneo de Cagayan'],
  ]);
  const authReturnStorageKey = 'duediligence.auth.return.v1';
  const authAttemptStorageKey = 'duediligence.auth.attempt.v1';
  const pendingSubmissionStorageKey = 'duediligence.pending-submission.v1';
  const authTimeoutMs = 12_000;
  const pendingSubmissionMaxAgeMs = 30 * 60 * 1000;
  const routineSessionRefreshReasons = new Set(['refresh', 'TOKEN_REFRESHED']);

  function dispatchSessionState(session, reason = 'session') {
    const userId = session?.user?.id || null;
    const accessToken = session?.access_token || null;
    const routineRefresh = routineSessionRefreshReasons.has(reason);
    const samePublishedIdentity = state.sessionEventInitialized
      && state.lastSessionEventUserId === userId;
    if (routineRefresh && samePublishedIdentity) {
      state.sessionEventInitialized = true;
      state.lastSessionEventUserId = userId;
      state.lastSessionEventAccessToken = accessToken;
      return false;
    }
    if (state.sessionEventInitialized
        && state.lastSessionEventUserId === userId
        && state.lastSessionEventAccessToken === accessToken) {
      return false;
    }
    state.sessionEventInitialized = true;
    state.lastSessionEventUserId = userId;
    state.lastSessionEventAccessToken = accessToken;
    global.dispatchEvent(new CustomEvent('duediligence:session', {
      detail: {
        authenticated: Boolean(accessToken),
        userId,
        reason: routineRefresh ? (accessToken ? 'SIGNED_IN' : 'SIGNED_OUT') : reason,
      },
    }));
    return true;
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (character) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;',
    }[character]));
  }

  function randomId(byteLength = 24) {
    const bytes = new Uint8Array(byteLength);
    crypto.getRandomValues(bytes);
    return btoa(String.fromCharCode(...bytes))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');
  }

  function readCookie(name) {
    const prefix = `${name}=`;
    const match = document.cookie
      .split(';')
      .map((item) => item.trim())
      .find((item) => item.startsWith(prefix));
    return match ? decodeURIComponent(match.slice(prefix.length)) : '';
  }

  function writeDeviceCookie(value) {
    const maxAge = 60 * 60 * 24 * 365;
    document.cookie = `${config.guest.deviceCookieName}=${encodeURIComponent(value)}; Max-Age=${maxAge}; Path=/; SameSite=Lax; Secure`;
  }

  function guestDeviceId() {
    let localValue = '';
    try {
      localValue = localStorage.getItem(config.guest.deviceStorageKey) || '';
    } catch {
      localValue = '';
    }
    const cookieValue = readCookie(config.guest.deviceCookieName);
    const candidate = localValue || cookieValue || randomId(32);
    try {
      localStorage.setItem(config.guest.deviceStorageKey, candidate);
    } catch {
      // The first-party cookie remains the redundant store when storage is unavailable.
    }
    writeDeviceCookie(candidate);
    return candidate;
  }

  function crestMarkup() {
    return '<img src="assets/brand/icon-192.png" width="42" height="42" alt="" aria-hidden="true">';
  }

  function maintenanceAccessLocked() {
    return config.maintenance?.enabled === true
      && document.documentElement.dataset.ddMaintenance === 'locked';
  }

  function waitForMaintenanceAccess() {
    if (!maintenanceAccessLocked()) return Promise.resolve();
    return new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        global.removeEventListener('duediligence:maintenance-unlocked', finish);
        resolve();
      };
      global.addEventListener('duediligence:maintenance-unlocked', finish, { once: true });
      queueMicrotask(() => {
        if (!maintenanceAccessLocked()) finish();
      });
    });
  }

  function configuredLegalPolicy() {
    const termsVersion = validLegalVersion(config.legal?.termsVersion, 'terms-');
    const privacyVersion = validLegalVersion(config.legal?.privacyVersion, 'privacy-');
    return termsVersion && privacyVersion ? { termsVersion, privacyVersion } : null;
  }

  function finishEntryBrandMedia() {
    const frame = document.querySelector('[data-dd2-entry-media]');
    const video = frame?.querySelector('[data-dd2-entry-video]');
    if (!frame || !video || state.entryMediaFinished) return;
    state.entryMediaFinished = true;
    if (state.entryMediaWatchdog) global.clearTimeout(state.entryMediaWatchdog);
    state.entryMediaWatchdog = 0;
    frame.classList.remove('is-playing', 'is-finishing');
    frame.classList.add('is-still');
    video.pause();
  }

  function initializeEntryBrandMedia() {
    if (state.entryMediaInitialized) return;
    const frame = document.querySelector('[data-dd2-entry-media]');
    const video = frame?.querySelector('[data-dd2-entry-video]');
    if (!frame || !video) return;
    state.entryMediaInitialized = true;
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.addEventListener('playing', () => {
      if (state.entryMediaFinished) return;
      frame.classList.remove('is-still', 'is-finishing');
      frame.classList.add('is-playing');
      if (state.entryMediaWatchdog) global.clearTimeout(state.entryMediaWatchdog);
      state.entryMediaWatchdog = global.setTimeout(finishEntryBrandMedia, 12_000);
    });
    video.addEventListener('timeupdate', () => {
      if (state.entryMediaFinished || !Number.isFinite(video.duration)) return;
      if (video.duration - video.currentTime <= .55) {
        frame.classList.remove('is-playing', 'is-still');
        frame.classList.add('is-finishing');
      }
    });
    video.addEventListener('ended', finishEntryBrandMedia);
    video.addEventListener('error', finishEntryBrandMedia);
    const source = String(video.dataset.src || '').trim();
    if (source) {
      video.src = source;
      video.preload = 'auto';
      video.load();
    }
  }

  function playEntryBrandMedia(mode) {
    const normalizedMode = mode === 'consent' ? 'consent' : 'signin';
    if (state.entryMediaMode === normalizedMode) return;
    state.entryMediaMode = normalizedMode;
    initializeEntryBrandMedia();
    const frame = document.querySelector('[data-dd2-entry-media]');
    const video = frame?.querySelector('[data-dd2-entry-video]');
    if (!frame || !video) return;
    if (global.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true) {
      state.entryMediaFinished = false;
      finishEntryBrandMedia();
      return;
    }
    state.entryMediaFinished = false;
    if (state.entryMediaWatchdog) global.clearTimeout(state.entryMediaWatchdog);
    state.entryMediaWatchdog = 0;
    frame.classList.remove('is-playing', 'is-finishing');
    frame.classList.add('is-still');
    try {
      video.currentTime = 0;
    } catch {
      // The first playable frame will still replace the existing static image.
    }
    const playback = video.play();
    if (playback?.catch) playback.catch(finishEntryBrandMedia);
  }

  function validLegalVersion(value, prefix) {
    const normalized = String(value || '').trim();
    return normalized.startsWith(prefix)
      && normalized.length >= prefix.length + 3
      && normalized.length <= 120
      ? normalized
      : '';
  }

  async function refreshLegalPolicy() {
    const payload = await publicWorkerRequest('/beta/access/policy');
    const termsVersion = validLegalVersion(payload?.policy?.legal?.termsVersion, 'terms-');
    const privacyVersion = validLegalVersion(payload?.policy?.legal?.privacyVersion, 'privacy-');
    if (!termsVersion || !privacyVersion) {
      throw new Error('The current Terms and Privacy policy could not be verified.');
    }
    commercialLegal = Object.freeze({ termsVersion, privacyVersion });
    return commercialLegal;
  }

  function schoolSuggestionsMarkup() {
    return lawSchools
      .map(([, label]) => `<option value="${escapeHtml(label)}"></option>`)
      .join('');
  }

  function schoolDisplayName(profile = state.profile) {
    const schoolId = String(profile?.law_school_id || '').trim().toLowerCase();
    const savedOther = String(profile?.law_school_other || '').trim();
    const legacySchool = String(profile?.school || '').trim();
    if (schoolId === 'other' && savedOther) return savedOther;
    const lookup = schoolId || legacySchool.toLocaleLowerCase('en-PH');
    const known = lawSchools.find(([value, label]) => (
      value === lookup || label.toLocaleLowerCase('en-PH') === lookup
    ));
    return known?.[1] || savedOther || legacySchool || schoolId;
  }

  function normalizeSchoolInput(value) {
    const schoolName = String(value || '').trim().replace(/\s+/g, ' ');
    const normalized = schoolName.toLocaleLowerCase('en-PH');
    const known = lawSchools.find(([schoolId, label]) => (
      schoolId === normalized || label.toLocaleLowerCase('en-PH') === normalized
    ));
    return known
      ? { schoolId: known[0], schoolOther: null, schoolName: known[1] }
      : { schoolId: 'other', schoolOther: schoolName, schoolName };
  }

  function formatSchoolName(value) {
    return schoolDisplayName({ school: value });
  }

  function injectShell() {
    if (document.getElementById('dd2-entry-overlay')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <div class="dd2-overlay" id="dd2-entry-overlay" role="dialog" aria-modal="true"
        aria-labelledby="dd2-entry-title" aria-describedby="dd2-entry-copy" aria-hidden="true">
        <section class="dd2-entry" tabindex="-1">
          <div class="dd2-entry-story">
            <div class="dd2-entry-brandmark is-still" data-dd2-entry-media aria-hidden="true">
              <img src="assets/brand/icon-512.png" width="512" height="512" alt="">
              <video class="dd2-entry-brandmark-video" data-dd2-entry-video
                data-src="assets/brand/signin-intro.mp4?v=cropped-20260823-1" autoplay muted playsinline preload="none"
                tabindex="-1" aria-hidden="true" disablepictureinpicture
                controlslist="nodownload nofullscreen noplaybackrate"></video>
            </div>
            <div class="dd2-entry-kicker">Philippine Bar Essay Preparation</div>
            <h2>Prepare with conviction.</h2>
            <p>Serious essay practice, disciplined ALAC structure, and source-based feedback in a chamber built for future lawyers.</p>
          </div>
          <div class="dd2-entry-panel">
            <button type="button" class="dd2-close dd2-entry-close" id="dd2-entry-close"
              aria-label="Close sign-in and return">×</button>
            <div class="dd2-mark">${crestMarkup()}</div>
            <h3 id="dd2-entry-title">Welcome to Due Diligence</h3>
            <p id="dd2-entry-copy">Your chamber for serious Bar preparation.</p>
            <ul class="dd2-benefits">
              <li>Save progress</li>
              <li>Personal analytics</li>
              <li>Syllabus-Based Review</li>
            </ul>
            <div class="dd2-entry-actions">
              <button type="button" class="dd2-button dd2-button-primary" id="dd2-google-signin">Continue with Google</button>
              <button type="button" class="dd2-button dd2-button-secondary" id="dd2-guest-continue" hidden>Continue as Guest</button>
            </div>
            <form class="dd2-entry-consent" id="dd2-entry-consent" hidden>
              <label class="dd2-check">
                <input type="checkbox" id="dd2-entry-legal-acceptance" required>
                <span>I accept the <button class="link-button" type="button" data-dd2-view="terms">Terms of Use</button>
                  and acknowledge the <button class="link-button" type="button" data-dd2-view="privacy">Privacy Policy</button>.</span>
              </label>
              <button type="submit" class="dd2-button dd2-button-primary" id="dd2-entry-consent-submit">Accept &amp; Continue</button>
            </form>
            <div class="dd2-status" id="dd2-auth-status" role="status" aria-live="polite"></div>
            <p class="dd2-entry-note" id="dd2-entry-note">Google opens its secure consent screen. Only basic identity scopes are requested. Review the <button class="link-button" type="button" data-dd2-view="terms">Terms of Use</button> and <button class="link-button" type="button" data-dd2-view="privacy">Privacy Policy</button> before continuing.</p>
            <div class="dd2-dialog-footer"><button type="button" class="dd2-button dd2-button-secondary dd2-dialog-back" id="dd2-entry-back">Back</button></div>
          </div>
        </section>
      </div>

      <div class="dd2-overlay dd2-native-view" id="dd2-native-view" role="dialog" aria-modal="true"
        aria-labelledby="dd2-native-title" aria-hidden="true">
        <article class="dd2-native-card" tabindex="-1">
          <header class="dd2-native-header">
            <div>
              <div class="dd2-view-kicker" id="dd2-native-kicker">Due Diligence</div>
              <h2 id="dd2-native-title">Information</h2>
            </div>
            <div class="dd2-native-header-actions">
              <p class="dd2-native-meta" id="dd2-native-meta" hidden></p>
              <button type="button" class="dd2-close" id="dd2-native-close" aria-label="Close">×</button>
            </div>
          </header>
          <div id="dd2-native-body"></div>
          <div class="dd2-dialog-footer"><button type="button" class="dd2-button dd2-button-secondary dd2-dialog-back" id="dd2-native-back">Back</button></div>
        </article>
      </div>

      <div class="dd2-overlay" id="dd2-onboarding-overlay" role="dialog" aria-modal="true"
        aria-labelledby="dd2-onboarding-title" aria-hidden="true">
        <section class="dd2-onboarding-card" tabindex="-1">
          <button type="button" class="dd2-close dd2-card-close" id="dd2-onboarding-close" aria-label="Close setup and return to the homepage">×</button>
          <header class="dd2-onboarding-intro">
            <div class="dd2-view-kicker">Account setup</div>
            <h2 id="dd2-onboarding-title">Set up your Due Diligence account.</h2>
            <p>Add your name, school, and year. You can update these details later from your Profile.</p>
          </header>
          <form class="dd2-form" id="dd2-onboarding-form">
            <div class="dd2-onboarding-layout">
              <section class="dd2-onboarding-section" aria-labelledby="dd2-profile-section-title">
                <div class="dd2-section-heading">
                  <span class="dd2-section-number" aria-hidden="true">1</span>
                  <div>
                    <h3 id="dd2-profile-section-title">Your profile</h3>
                    <p>Use the details you want shown in Due Diligence.</p>
                  </div>
                </div>
                <div class="dd2-onboarding-grid">
                  <label class="dd2-label dd2-wide"><span class="dd2-label-text">Display name</span>
                    <input class="dd2-field" id="dd2-display-name" maxlength="120" autocomplete="name" required>
                  </label>
                  <label class="dd2-label dd2-wide"><span class="dd2-label-text">Law school</span>
                    <input class="dd2-field" id="dd2-school" list="dd2-school-suggestions" maxlength="180"
                      autocomplete="organization" placeholder="Type your law school" required>
                    <datalist id="dd2-school-suggestions">${schoolSuggestionsMarkup()}</datalist>
                    <span class="dd2-field-help">Suggestions are optional. You may type and save any school name.</span>
                  </label>
                  <label class="dd2-label dd2-wide"><span class="dd2-label-text">Year or category</span>
                    <select class="dd2-field" id="dd2-year-level" required>
                      <option value="">Select year or category</option>
                      <option value="first_year">First Year</option>
                      <option value="second_year">Second Year</option>
                      <option value="third_year">Third Year</option>
                      <option value="fourth_year">Fourth Year</option>
                      <option value="fifth_year">Fifth Year</option>
                      <option value="review">Review / Bar Candidate</option>
                      <option value="professor">Professor</option>
                    </select>
                  </label>
                  <label class="dd2-label dd2-wide" id="dd2-professor-license-wrap" hidden><span class="dd2-label-text">Professor license declaration</span>
                    <input class="dd2-field" id="dd2-professor-license" maxlength="80" autocomplete="off" placeholder="IBP or professional license number">
                    <span class="dd2-field-help">Selecting Professor saves it as your profile role. It is not required to open the Professor door: sign-in owns your drafts, and Admin approves each published examination before issuing its room key.</span>
                  </label>
                </div>
                <p class="dd2-entry-note dd2-onboarding-legal">By continuing, you acknowledge the <button class="link-button" type="button" data-dd2-view="terms">Terms of Use</button> and <button class="link-button" type="button" data-dd2-view="privacy">Privacy Policy</button>.</p>
              </section>

              <section class="dd2-onboarding-section dd2-access-section" aria-labelledby="dd2-access-section-title">
                <div class="dd2-section-heading">
                  <span class="dd2-section-number" aria-hidden="true">2</span>
                  <div>
                    <h3 id="dd2-access-section-title">Practice access</h3>
                    <p>Your starting allowance is ready.</p>
                  </div>
                </div>
                <aside class="dd2-token-disclosure" aria-labelledby="dd2-token-disclosure-title">
                  <div class="dd2-token-counter" aria-hidden="true"><strong>5</strong><span>tokens included</span></div>
                  <div>
                    <h3 id="dd2-token-disclosure-title">Five practice tokens included</h3>
                    <p>One token is used only after grading succeeds. Failed grading and duplicate retries do not use a token. This one-time allowance does not reset.</p>
                  </div>
                </aside>
                <div class="dd2-consent-stack">
                  <label class="dd2-check dd2-consent-row dd2-token-acknowledgement">
                    <input type="checkbox" id="dd2-token-acknowledgement" required>
                    <span>I understand these five practice tokens are a one-time allowance and do not reset.</span>
                  </label>
                  <label class="dd2-check dd2-consent-row dd2-consent-optional">
                    <input type="checkbox" id="dd2-ai-improvement-consent">
                    <span><strong>Optional</strong> — Allow de-identified answer content to improve internal rubrics and quality. You can withdraw this later without losing access.</span>
                  </label>
                </div>
              </section>
            </div>
            <footer class="dd2-onboarding-actions">
              <div class="dd2-status" id="dd2-onboarding-status" role="status" aria-live="polite"></div>
              <div class="dd2-onboarding-buttons">
                <button type="button" class="dd2-button dd2-button-secondary dd2-dialog-back" id="dd2-onboarding-back">Back</button>
                <button class="dd2-button dd2-button-primary" id="dd2-onboarding-submit" type="submit">Save and continue</button>
              </div>
            </footer>
          </form>
        </section>
      </div>

      <div class="dd2-overlay" id="dd2-guest-reminder" role="dialog" aria-modal="true"
        aria-labelledby="dd2-reminder-title" aria-hidden="true">
        <section class="dd2-reminder-card" tabindex="-1">
          <button type="button" class="dd2-close dd2-card-close" id="dd2-reminder-close" aria-label="Close guest reminder">×</button>
          <div class="dd2-view-kicker">Guest preview</div>
          <h3 id="dd2-reminder-title">Three assessments, fully graded.</h3>
          <p>Guest access includes 3 graded questions across all subjects. Sign in to continue practicing after your preview.</p>
          <div class="dd2-reminder-actions">
            <button type="button" class="dd2-button dd2-button-secondary dd2-dialog-back" id="dd2-reminder-back">Back</button>
            <button type="button" class="dd2-button dd2-button-secondary" id="dd2-reminder-signin">Sign in</button>
            <button type="button" class="dd2-button dd2-button-primary" id="dd2-reminder-continue">Continue as Guest</button>
          </div>
        </section>
      </div>
    `);

    const topActions = document.querySelector('.topbar-actions');
    if (topActions && !document.getElementById('dd2-guest-badge')) {
      topActions.insertAdjacentHTML(
        'afterbegin',
        '<button class="dd2-guest-badge" id="dd2-guest-badge" type="button" data-public-action="docket" aria-live="polite" aria-label="Open account access details" hidden></button>',
      );
    }
  }

  function setOverlay(open, id, options = {}) {
    const overlay = document.getElementById(id);
    if (!overlay) return;
    overlay.classList.toggle('is-open', open);
    overlay.setAttribute('aria-hidden', open ? 'false' : 'true');
    document.body.classList.toggle(
      'dd2-locked',
      Boolean(document.querySelector('.dd2-overlay.is-open')),
    );
    global.syncModalIsolation?.();
    if (open) {
      const focusOrigin = options.focusOrigin || document.activeElement;
      state.overlayFocusOrigins.set(id, focusOrigin);
      state.previousFocus = focusOrigin;
      requestAnimationFrame(() => {
        const target = overlay.querySelector(
          'button:not([disabled]):not([hidden]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]',
        ) || overlay.querySelector('[tabindex="-1"]');
        target?.focus();
      });
    } else {
      const storedFocus = state.overlayFocusOrigins.get(id) || state.previousFocus;
      state.overlayFocusOrigins.delete(id);
      requestAnimationFrame(() => {
        const visibleTarget = (element) => {
          if (!element?.isConnected || element.hidden || element.disabled) return false;
          if (typeof element.getClientRects === 'function') {
            return element.getClientRects().length > 0;
          }
          return element.offsetParent !== null;
        };
        let requestedFocus = null;
        try {
          requestedFocus = typeof options.restoreFocus === 'function'
            ? options.restoreFocus()
            : options.restoreFocus;
        } catch {
          requestedFocus = null;
        }
        const fallbackTargets = [
          requestedFocus,
          storedFocus,
          document.getElementById('dd-answer-rich-editor'),
          document.getElementById('dd-answer-editor'),
          document.getElementById('site-menu-toggle'),
          document.querySelector('.spa-tab.active'),
          document.getElementById('btn-signin'),
        ];
        fallbackTargets.find(visibleTarget)?.focus();
      });
    }
  }

  function setStatus(id, message, kind = '') {
    const element = document.getElementById(id);
    if (!element) return;
    element.textContent = message;
    element.className = `dd2-status${kind ? ` is-${kind}` : ''}`;
  }

  function safeSessionRead(key) {
    try {
      return sessionStorage.getItem(key) || '';
    } catch {
      return '';
    }
  }

  function safeSessionWrite(key, value) {
    try {
      sessionStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }

  function safeSessionRemove(key) {
    try {
      sessionStorage.removeItem(key);
    } catch {
      // Session storage is an enhancement, never an authentication dependency.
    }
  }

  function resetGoogleSignIn(message = '', kind = '') {
    if (state.authTimeout) clearTimeout(state.authTimeout);
    state.authTimeout = null;
    state.authInFlight = false;
    state.authStartedAt = 0;
    const button = document.getElementById('dd2-google-signin');
    if (button) {
      button.disabled = false;
      button.textContent = 'Continue with Google';
    }
    if (message) announceGoogleSignInStatus(message, kind);
  }

  function announceGoogleSignInStatus(message = '', kind = '') {
    setStatus('dd2-auth-status', message, kind);
    global.dispatchEvent(new CustomEvent('duediligence:google-signin-status', {
      detail: { message, kind },
    }));
  }

  function armAuthTimeout() {
    if (state.authTimeout) clearTimeout(state.authTimeout);
    state.authTimeout = setTimeout(() => {
      if (state.session?.access_token) return;
      resetGoogleSignIn(
        'Google sign-in did not complete. You can retry now, or check that pop-ups and redirects are allowed.',
        'error',
      );
    }, authTimeoutMs);
  }

  function sanitizeSubmissionDraft(view, draft = {}) {
    const source = draft && typeof draft === 'object' ? draft : {};
    if (view === 'support') {
      return {
        category: String(source.category || 'technical').slice(0, 40),
        message: String(source.message || '').slice(0, 4000),
        replyEmail: String(source.replyEmail || '').slice(0, 254),
      };
    }
    if (view === 'partnership') {
      return {
        inquiryType: String(source.inquiryType || 'institutional_license').slice(0, 60),
        contactName: String(source.contactName || '').slice(0, 120),
        contactEmail: String(source.contactEmail || '').slice(0, 254),
        organization: String(source.organization || '').slice(0, 180),
        message: String(source.message || '').slice(0, 5000),
        consent: source.consent === true,
      };
    }
    if (view === 'correction') {
      return {
        questionId: String(source.questionId || '').slice(0, 120),
        correctionType: String(source.correctionType || 'suggested_answer').slice(0, 40),
        proposedCorrection: String(source.proposedCorrection || '').slice(0, 6000),
        explanation: String(source.explanation || '').slice(0, 3000),
        sourceUrls: Array.isArray(source.sourceUrls)
          ? source.sourceUrls.slice(0, 5).map((value) => String(value).slice(0, 2000))
          : [],
      };
    }
    if (view === 'grade') {
      return { questionId: String(source.questionId || '').slice(0, 120) };
    }
    if (view === 'payment') {
      return { planCode: String(source.planCode || '').slice(0, 80) };
    }
    if (view === 'refund') {
      return {
        paymentRequestId: String(source.paymentRequestId || '').slice(0, 80),
        reason: String(source.reason || '').slice(0, 2000),
      };
    }
    return {};
  }

  function queuePendingSubmission(view, draft = {}) {
    if (!['support', 'partnership', 'correction', 'grade', 'payment', 'refund'].includes(view)) return;
    safeSessionWrite(pendingSubmissionStorageKey, JSON.stringify({
      view,
      draft: sanitizeSubmissionDraft(view, draft),
      createdAt: Date.now(),
    }));
  }

  function readPendingSubmission() {
    const raw = safeSessionRead(pendingSubmissionStorageKey);
    if (!raw) return null;
    try {
      const pending = JSON.parse(raw);
      if (!pending?.view
          || !Number.isFinite(Number(pending.createdAt))
          || Date.now() - Number(pending.createdAt) > pendingSubmissionMaxAgeMs) {
        safeSessionRemove(pendingSubmissionStorageKey);
        return null;
      }
      return {
        view: pending.view,
        draft: sanitizeSubmissionDraft(pending.view, pending.draft),
      };
    } catch {
      safeSessionRemove(pendingSubmissionStorageKey);
      return null;
    }
  }

  function requireSubmissionAuthentication(view, draft = {}) {
    if (state.session?.access_token && state.user) return true;
    queuePendingSubmission(view, draft);
    showEntry({
      message: 'Sign in with Google to submit securely. Your non-sensitive draft will be restored after sign-in.',
    });
    return false;
  }

  function restoreFormValue(id, value, property = 'value') {
    const element = document.getElementById(id);
    if (element && value !== undefined && value !== null) element[property] = value;
  }

  function resumePendingSubmission() {
    if (!state.session?.access_token) return;
    const pending = readPendingSubmission();
    if (!pending) return;
    safeSessionRemove(pendingSubmissionStorageKey);
    if (pending.view === 'support') {
      renderNativeView('support');
      restoreFormValue('dd2-support-category', pending.draft.category);
      restoreFormValue('dd2-support-email', pending.draft.replyEmail);
      restoreFormValue('dd2-support-message', pending.draft.message);
    } else if (pending.view === 'partnership') {
      renderNativeView('partnership');
      restoreFormValue('dd2-partnership-type', pending.draft.inquiryType);
      restoreFormValue('dd2-partnership-name', pending.draft.contactName);
      restoreFormValue('dd2-partnership-email', pending.draft.contactEmail);
      restoreFormValue('dd2-partnership-organization', pending.draft.organization);
      restoreFormValue('dd2-partnership-message', pending.draft.message);
      restoreFormValue('dd2-partnership-consent', pending.draft.consent, 'checked');
    }
    global.dispatchEvent(new CustomEvent('duediligence:submission-resume', {
      detail: pending,
    }));
    global.toast?.(
      pending.view === 'grade'
        ? 'Signed in. Your saved examination draft is ready when you are.'
        : 'Signed in. Your saved draft has been restored.',
      'ok',
    );
  }

  async function clearInvalidLocalSession() {
    try {
      await state.client?.auth?.signOut?.({ scope: 'local' });
    } catch {
      // Local state is cleared below even if the auth client cannot reach the provider.
    }
    state.session = null;
    state.user = null;
    state.profile = null;
    state.admin = null;
    global.DueDiligencePrivateBeta?.clearAccess?.();
    syncAuthUi();
  }

  async function refreshAuthenticatedSession() {
    if (!state.client) return null;
    if (state.sessionRefreshPromise) return state.sessionRefreshPromise;
    state.sessionRefreshPromise = (async () => {
      try {
        const { data, error } = await state.client.auth.refreshSession();
        const session = error ? null : data?.session || null;
        if (!session?.access_token) return null;
        state.session = session;
        state.user = session.user || null;
        syncAuthUi();
        dispatchSessionState(session, 'refresh');
        return session;
      } catch {
        return null;
      }
    })().finally(() => {
      state.sessionRefreshPromise = null;
    });
    return state.sessionRefreshPromise;
  }

  async function handleSubmissionUnauthorized(view, draft = {}, options = {}) {
    if (options.attemptRefresh !== false && await refreshAuthenticatedSession()) {
      global.toast?.('Your session was restored. Please retry the last action.', 'ok');
      return true;
    }
    queuePendingSubmission(view, draft);
    await clearInvalidLocalSession();
    showEntry({
      message: 'Your secure session expired. Sign in again and your non-sensitive draft will be restored.',
    });
    return false;
  }

  function trapOverlayFocus(event) {
    if (event.key !== 'Tab') return;
    const overlays = Array.from(document.querySelectorAll('.dd2-overlay.is-open'));
    const overlay = overlays[overlays.length - 1];
    if (!overlay) return;
    const focusable = Array.from(overlay.querySelectorAll(
      'button:not([disabled]):not([hidden]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]',
    )).filter((element) => element.offsetParent !== null);
    if (!focusable.length) {
      event.preventDefault();
      overlay.querySelector('[tabindex="-1"]')?.focus();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (typeof overlay.contains === 'function' && !overlay.contains(document.activeElement)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function safeReturnHash(value) {
    try {
      const url = new URL(String(value || ''), location.origin);
      if (url.origin !== location.origin || url.pathname !== location.pathname) return '';
      if (/^#[a-z0-9][a-z0-9-]{0,64}$/i.test(url.hash)) return url.hash;
      return '';
    } catch {
      return '';
    }
  }

  function forecastAuthReturnSearch(value) {
    try {
      const url = new URL(String(value || ''), location.origin);
      if (url.origin !== location.origin || url.pathname !== location.pathname) return '';
      const key = url.hash === '#bar-forecast-2026' ? 'forecastAttempt' : url.hash === '#verdict' ? 'forecastAnalytics' : null;
      if (!key || url.searchParams.has(key === 'forecastAttempt' ? 'forecastAnalytics' : 'forecastAttempt')) return '';
      const values = url.searchParams.getAll(key);
      if (values.length !== 1 || !/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/iu.test(values[0])) return '';
      return `?${new URLSearchParams({ [key]: values[0].toLowerCase() })}`;
    } catch { return ''; }
  }

  function rememberAuthReturn(returnHash) {
    const hash = safeReturnHash(returnHash);
    if (!hash) return;
    const search = forecastAuthReturnSearch(`${location.origin}${location.pathname}${location.search}${hash}`);
    safeSessionWrite(authReturnStorageKey, `${location.origin}${location.pathname}${search}${hash}`);
  }

  function setEntryMode(mode = 'signin') {
    const consent = document.getElementById('dd2-entry-consent');
    const actions = document.querySelector('#dd2-entry-overlay .dd2-entry-actions');
    const note = document.getElementById('dd2-entry-note');
    const consentMode = mode === 'consent';
    if (consent) consent.hidden = !consentMode;
    if (actions) actions.hidden = consentMode;
    if (note) {
      if (consentMode) {
        note.textContent = 'Acceptance is recorded with the current document versions and timestamp.';
      } else {
        note.innerHTML = 'Google opens its secure consent screen. Only basic identity scopes are requested. Review the <button class="link-button" type="button" data-dd2-view="terms">Terms of Use</button> and <button class="link-button" type="button" data-dd2-view="privacy">Privacy Policy</button> before continuing.';
      }
    }
    if (!consentMode) {
      const checkbox = document.getElementById('dd2-entry-legal-acceptance');
      if (checkbox) checkbox.checked = false;
    }
  }

  function showEntry(options = {}) {
    const completed = Boolean(options.completed);
    hideNativeView();
    const allowGuest = config.guest?.enabled === true && options.allowGuest === true && !completed;
    const allowDismiss = options.allowDismiss === true;
    const routeBound = options.routeBound === true;
    rememberAuthReturn(options.returnHash);
    const entryMode = options.mode || 'signin';
    setEntryMode(entryMode);
    const overlay = document.getElementById('dd2-entry-overlay');
    const title = document.getElementById('dd2-entry-title');
    const copy = document.getElementById('dd2-entry-copy');
    const guestButton = document.getElementById('dd2-guest-continue');
    if (title) title.textContent = options.title || (completed
      ? 'You have completed your 3 guest questions.'
      : 'Welcome to Due Diligence');
    if (copy) copy.textContent = options.copy || (completed
      ? 'Sign in to continue.'
      : 'Your chamber for serious Bar preparation.');
    if (guestButton) guestButton.hidden = !allowGuest;
    if (overlay) {
      overlay.dataset.dismissible = allowDismiss ? 'true' : 'false';
      overlay.dataset.routeBound = routeBound ? 'true' : 'false';
    }
    setStatus('dd2-auth-status', options.message || '');
    setOverlay(true, 'dd2-entry-overlay');
    playEntryBrandMedia(entryMode);
  }

  function closeEntry() {
    const overlay = document.getElementById('dd2-entry-overlay');
    if (overlay) {
      overlay.dataset.dismissible = 'false';
      overlay.dataset.routeBound = 'false';
    }
    setOverlay(false, 'dd2-entry-overlay');
  }

  function returnFromEntry() {
    const protectedRoute = ['mock-bar', 'subject-matter', 'bar-feels', 'quorum']
      .includes(location.hash.replace(/^#/, ''));
    closeEntry();
    if (!state.session?.access_token) {
      safeSessionRemove(authReturnStorageKey);
      return;
    }
    if (protectedRoute) {
      history.replaceState(null, '', `${location.pathname}${location.search}`);
    }
    global.showPage?.('mock', document.getElementById('spa-mock'));
    global.showWelcome?.({ preserveSession: true });
  }

  function returnFromOnboarding() {
    if (state.onboardingBusy) return;
    if (state.onboardingRequired) {
      global.toast?.('Confirm your profile and five-token access to continue.', 'warn');
      document.getElementById('dd2-display-name')?.focus?.();
      return;
    }
    setOverlay(false, 'dd2-onboarding-overlay');
    syncAuthUi();
    global.DueDiligencePublicHome?.show?.();
  }

  function continueFromGuestReminder() {
    try {
      localStorage.setItem(config.guest.reminderStorageKey, 'shown');
    } catch {
      // The reminder may repeat when persistent storage is unavailable.
    }
    setOverlay(false, 'dd2-guest-reminder');
    state.reminderResolve?.(true);
    state.reminderResolve = null;
  }

  function syncEntryWithHistoryRoute() {
    const routeName = location.hash.replace(/^#/, '').split('?')[0];
    const protectedRoute = ['mock-bar', 'subject-matter', 'bar-feels', 'quorum']
      .includes(routeName);
    if (protectedRoute && !state.session?.access_token) {
      showEntry({ routeBound: true, returnHash: location.hash });
      return;
    }
    const overlay = document.getElementById('dd2-entry-overlay');
    if (overlay?.dataset.routeBound === 'true'
        && overlay.classList.contains('is-open')) {
      closeEntry();
    }
  }

  async function signInWithGoogle() {
    if (state.authInFlight) return true;
    if (!state.authInitialized) {
      if (!await initializeAuth()) {
        announceGoogleSignInStatus('Sign-in is temporarily unavailable. Please try again shortly.', 'error');
        return false;
      }
      // Bootstrap recovery may restore the existing session. It must not start
      // another OAuth flow merely because the SDK was unavailable at startup.
      if (state.session?.access_token) {
        closeEntry();
        return true;
      }
    }
    if (state.authInFlight) return true;
    if (!navigator.onLine) {
      announceGoogleSignInStatus('You appear to be offline. Reconnect and try again.', 'error');
      return false;
    }
    const button = document.getElementById('dd2-google-signin');
    state.authInFlight = true;
    state.authStartedAt = Date.now();
    if (button) {
      button.disabled = true;
      button.textContent = 'Opening Google securely…';
    }
    announceGoogleSignInStatus('Opening Google securely…');
    armAuthTimeout();
    try {
      if (!safeSessionRead(authReturnStorageKey)) {
        safeSessionWrite(authReturnStorageKey, location.href);
      }
      safeSessionWrite(authAttemptStorageKey, String(Date.now()));
      const { error } = await state.client.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: config.supabase.oauthRedirectUrl,
          scopes: 'openid email profile',
        },
      });
      if (error) throw error;
      return true;
    } catch {
      resetGoogleSignIn(
        navigator.onLine
          ? 'Google sign-in could not start. Please try again.'
          : 'You appear to be offline. Reconnect and try again.',
        'error',
      );
      return false;
    }
  }

  function isAuthenticationReturn() {
    const query = new URLSearchParams(location.search);
    return query.get('auth') === 'callback' || query.has('code');
  }

  async function notifyOwnerOfSuccessfulSignIn(session) {
    if (state.signInNotificationAttempted) return;
    const accessToken = String(session?.access_token || '');
    if (!accessToken) return;
    state.signInNotificationAttempted = true;
    const endpoint = isAuthenticationReturn()
      ? '/auth/sign-in-notification'
      : '/auth/session-monitoring';
    try {
      await fetch(`${config.workerUrl}${endpoint}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: '{}',
        keepalive: true,
      });
    } catch {
      // Sign-in monitoring and owner notification are best-effort and must
      // never interrupt authentication or an existing restored session.
    }
  }

  function continueGuestFromEntry() {
    if (config.guest?.enabled !== true) {
      signInWithGoogle();
      return;
    }
    closeEntry();
    if (typeof originalContinueAsGuest === 'function'
      && typeof onboardingStage !== 'undefined'
      && onboardingStage === 'signIn') {
      originalContinueAsGuest();
    }
  }

  function requireSignInForGuestLimit() {
    setOverlay(false, 'dd2-guest-reminder');
    state.reminderResolve?.(false);
    state.reminderResolve = null;
    showEntry({ completed: true });
  }

  function initials() {
    const source = (state.profile?.id === state.user?.id ? state.profile?.display_name : '')
      || state.user?.user_metadata?.full_name
      || 'Due Diligence';
    return source.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  }

  function accountRoleLabel() {
    if (state.admin?.authorized) return 'Admin';
    const category = state.profile?.commercial_category || state.profile?.year_level || '';
    if (category === 'professor') return 'Professor';
    if (category === 'review') return 'Bar Candidate';
    if (/_year$/.test(category) || /^[1-5]$/.test(category)) return 'Law Student';
    return 'Member';
  }

  function profilePhotoFallback() {
    return {
      avatarUrl: null,
      displayName: (state.profile?.id === state.user?.id ? state.profile?.display_name : '')
        || state.user?.user_metadata?.full_name
        || 'Due Diligence Member',
    };
  }

  function renderHeaderAccountControl(profile = null) {
    const control = document.getElementById('header-account-control');
    const signedIn = Boolean(state.session?.access_token && state.user);
    if (!signedIn) {
      if (control) {
        control.classList.remove('has-profile-photo-control');
        control.textContent = 'Sign in';
      }
      return;
    }
    const photo = profile
      || global.DueDiligenceProfilePhoto?.current?.(state.user.id)
      || profilePhotoFallback();
    const renderAvatar = (avatar) => {
      if (!avatar) return;
      avatar.textContent = initials();
      avatar.setAttribute('aria-hidden', 'true');
      global.DueDiligenceProfilePhoto?.render?.(avatar, photo, {
        decorative: true,
        initials: initials(),
        refreshOnError: true,
      });
    };
    renderAvatar(document.getElementById('dd2-header-role-avatar'));
    if (control) {
      const avatar = document.createElement('span');
      avatar.className = 'qfs-profile-avatar';
      const label = document.createElement('span');
      label.textContent = 'Profile';
      renderAvatar(avatar);
      control.classList.add('has-profile-photo-control');
      control.replaceChildren(avatar, label);
    }
  }

  function resetAccountProfilePhotoRemovalConfirmation(options = {}) {
    const remove = document.getElementById('dd2-account-photo-remove');
    if (!remove) return;
    const wasArmed = remove.dataset.confirmRemove === 'true';
    delete remove.dataset.confirmRemove;
    clearTimeout(remove.confirmTimer);
    remove.textContent = 'Remove photo';
    if (wasArmed && options.expired === true) {
      setStatus(
        'dd2-account-photo-status',
        'Removal confirmation expired. Your profile photo was not changed.',
      );
    }
  }

  function renderAccountProfilePhoto(profile = null) {
    resetAccountProfilePhotoRemovalConfirmation();
    const photo = profile || profilePhotoFallback();
    const avatar = document.getElementById('dd2-account-avatar');
    global.DueDiligenceProfilePhoto?.render?.(avatar, photo, {
      alt: `${photo.displayName || 'Your'} profile photo`,
      fallbackLabel: `${photo.displayName || 'Your'} initials`,
      initials: initials(),
      refreshOnError: true,
      onFallback: (reason) => {
        if (reason === 'image-error') {
          setStatus(
            'dd2-account-photo-status',
            'Your profile photo link could not be refreshed. Your initials are shown; try again when your connection is stable.',
            'error',
          );
        }
      },
    });
    const choose = document.getElementById('dd2-account-photo-choose');
    const remove = document.getElementById('dd2-account-photo-remove');
    if (choose) choose.textContent = photo.avatarUrl ? 'Change profile picture' : 'Upload profile picture';
    if (remove) remove.hidden = !photo.avatarUrl;
    renderHeaderAccountControl(photo);
  }

  function setAccountProfilePhotoBusy(busy, label = '') {
    const choose = document.getElementById('dd2-account-photo-choose');
    const remove = document.getElementById('dd2-account-photo-remove');
    if (choose) {
      choose.disabled = busy;
      choose.setAttribute('aria-busy', String(busy));
      if (busy && label) choose.textContent = label;
      else choose.removeAttribute('aria-busy');
    }
    if (remove) {
      remove.disabled = busy;
      if (busy) remove.setAttribute('aria-busy', 'true');
      else remove.removeAttribute('aria-busy');
    }
  }

  async function loadAccountProfilePhoto(options = {}) {
    if (!state.session?.access_token || !state.user) return null;
    if (!global.DueDiligenceProfilePhoto) {
      const choose = document.getElementById('dd2-account-photo-choose');
      const remove = document.getElementById('dd2-account-photo-remove');
      if (choose) {
        choose.disabled = true;
        choose.textContent = 'Profile photo unavailable';
      }
      if (remove) {
        remove.disabled = true;
        remove.hidden = true;
      }
      setStatus(
        'dd2-account-photo-status',
        'Profile photo controls could not be loaded. Reload Account to try again.',
        'error',
      );
      return null;
    }
    const userId = state.user.id;
    if (options.announce !== false) {
      setStatus('dd2-account-photo-status', 'Loading your protected profile photo…');
    }
    try {
      const profile = await global.DueDiligenceProfilePhoto.load({
        force: options.force === true,
        reason: 'account-profile',
      });
      if (state.user?.id !== userId) return null;
      renderAccountProfilePhoto(profile);
      if (options.announce !== false) {
        setStatus(
          'dd2-account-photo-status',
          profile.avatarUrl
            ? 'Profile photo loaded securely.'
            : 'No profile photo uploaded yet. Your initials are shown.',
          profile.avatarUrl ? 'success' : '',
        );
      }
      return profile;
    } catch (error) {
      if (state.user?.id !== userId || error?.code === 'PROFILE_PHOTO_SESSION_CHANGED') return null;
      renderAccountProfilePhoto(profilePhotoFallback());
      if (options.announce !== false) {
        setStatus(
          'dd2-account-photo-status',
          'Your profile photo could not be loaded. Your initials are shown; try again when your connection is stable.',
          'error',
        );
      }
      return null;
    }
  }

  async function uploadAccountProfilePhoto() {
    const input = document.getElementById('dd2-account-photo-input');
    const file = input?.files?.[0];
    if (!file || !state.user) return;
    if (!global.DueDiligenceProfilePhoto) {
      await loadAccountProfilePhoto({ announce: true });
      return;
    }
    resetAccountProfilePhotoRemovalConfirmation();
    const userId = state.user.id;
    setAccountProfilePhotoBusy(true, 'Preparing photo…');
    setStatus('dd2-account-photo-status', 'Optimizing and securely uploading your profile photo…');
    try {
      const profile = await global.DueDiligenceProfilePhoto.upload(file);
      if (state.user?.id !== userId) return;
      renderAccountProfilePhoto(profile);
      setStatus('dd2-account-photo-status', 'Your profile photo was updated.', 'success');
      global.toast?.('Profile photo updated.', 'ok');
    } catch (error) {
      if (state.user?.id !== userId || error?.code === 'PROFILE_PHOTO_SESSION_CHANGED') return;
      setStatus(
        'dd2-account-photo-status',
        error?.message || 'Your profile photo could not be updated. Please try again.',
        'error',
      );
    } finally {
      if (input) input.value = '';
      if (state.user?.id === userId) {
        setAccountProfilePhotoBusy(false);
        renderAccountProfilePhoto(
          global.DueDiligenceProfilePhoto.current?.(userId) || profilePhotoFallback(),
        );
      }
    }
  }

  async function removeAccountProfilePhoto() {
    if (!state.user) return;
    if (!global.DueDiligenceProfilePhoto) {
      await loadAccountProfilePhoto({ announce: true });
      return;
    }
    const current = global.DueDiligenceProfilePhoto.current?.(state.user.id);
    if (!current?.avatarUrl) return;
    const remove = document.getElementById('dd2-account-photo-remove');
    if (remove?.dataset.confirmRemove !== 'true') {
      remove.dataset.confirmRemove = 'true';
      remove.textContent = 'Confirm removal';
      setStatus(
        'dd2-account-photo-status',
        'Select Confirm removal to replace your photo with your initials.',
      );
      clearTimeout(remove.confirmTimer);
      remove.confirmTimer = setTimeout(() => {
        if (remove.isConnected && remove.dataset.confirmRemove === 'true') {
          resetAccountProfilePhotoRemovalConfirmation({ expired: true });
        }
      }, 8000);
      return;
    }
    resetAccountProfilePhotoRemovalConfirmation();
    const userId = state.user.id;
    let removalSucceeded = false;
    setAccountProfilePhotoBusy(true);
    if (remove) remove.textContent = 'Removing…';
    setStatus('dd2-account-photo-status', 'Removing your profile photo…');
    try {
      const profile = await global.DueDiligenceProfilePhoto.remove();
      if (state.user?.id !== userId) return;
      renderAccountProfilePhoto(profile);
      removalSucceeded = true;
      setStatus('dd2-account-photo-status', 'Your profile photo was removed. Your initials are now shown.', 'success');
      global.toast?.('Profile photo removed.', 'ok');
    } catch (error) {
      if (state.user?.id !== userId || error?.code === 'PROFILE_PHOTO_SESSION_CHANGED') return;
      setStatus(
        'dd2-account-photo-status',
        error?.message || 'Your profile photo could not be removed. Please try again.',
        'error',
      );
    } finally {
      if (remove) remove.textContent = 'Remove photo';
      if (state.user?.id === userId) {
        setAccountProfilePhotoBusy(false);
        renderAccountProfilePhoto(
          global.DueDiligenceProfilePhoto.current?.(userId) || profilePhotoFallback(),
        );
        if (removalSucceeded) {
          requestAnimationFrame(() => document.getElementById('dd2-account-photo-choose')?.focus());
        }
      }
    }
  }

  function syncAuthUi() {
    const signedIn = Boolean(state.session?.access_token && state.user);
    const signInButton = document.getElementById('btn-signin');
    if (signInButton) {
      signInButton.textContent = 'Profile';
      signInButton.title = signedIn
        ? 'Manage your profile, preferences, and activity.'
        : 'Sign in to open your profile.';
    }
    const headerAccount = document.getElementById('header-account-control');
    if (headerAccount) {
      renderHeaderAccountControl();
      headerAccount.title = signedIn
        ? 'Open your profile and account controls.'
        : 'Sign in to Due Diligence.';
      headerAccount.setAttribute(
        'aria-label',
        signedIn ? 'Open signed-in account controls' : 'Sign in to Due Diligence',
      );
    }
    const memberTools = document.getElementById('dd2-header-member-tools');
    if (memberTools) memberTools.hidden = !signedIn;
    const roleLabel = document.getElementById('dd2-header-role-label');
    if (roleLabel) roleLabel.textContent = accountRoleLabel();
    const roleButton = document.getElementById('dd2-header-role-button');
    if (roleButton) {
      const role = accountRoleLabel();
      roleButton.title = `Open profile · Role: ${role}`;
      roleButton.setAttribute('aria-label', `Open profile. Current role: ${role}`);
    }
    const badge = document.getElementById('dd2-guest-badge');
    if (badge && !signedIn) {
      badge.classList.toggle('is-visible', !signedIn && Boolean(state.guestUsage));
      badge.hidden = !state.guestUsage;
      if (state.guestUsage) badge.textContent = `${state.guestUsage.remaining} tokens remaining`;
    }
  }

  function deferOnboardingForPrivateBeta() {
    if (config.features?.privateBetaGate !== true || state.privateBetaAllowed) return false;
    setOverlay(false, 'dd2-onboarding-overlay');
    return true;
  }

  function restoreAuthDestination() {
    if (!state.authReturnPending) return;
    state.authReturnPending = false;
    const storedReturn = safeSessionRead(authReturnStorageKey);
    const returnHash = safeReturnHash(storedReturn) || '#quorum';
    const returnSearch = forecastAuthReturnSearch(storedReturn) || location.search;
    safeSessionRemove(authReturnStorageKey);
    history.replaceState(
      { ...(history.state || {}), dueDiligenceRoute: returnHash.slice(1) },
      '',
      `${location.pathname}${returnSearch}${returnHash}`,
    );
    global.dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
  }

  function openTermsAcceptance() {
    showEntry({
      mode: 'consent',
      allowDismiss: true,
      routeBound: true,
      title: 'Review the current Terms and Privacy Policy',
      copy: 'One acknowledgment is required before your first protected activity.',
    });
    requestAnimationFrame(() => document.getElementById('dd2-entry-legal-acceptance')?.focus());
  }

  async function submitEntryConsent(event) {
    event?.preventDefault();
    if (!state.client || !state.user || !state.session?.access_token) {
      setEntryMode('signin');
      setStatus('dd2-auth-status', 'Sign in with Google before accepting the documents.', 'error');
      return;
    }
    const accepted = document.getElementById('dd2-entry-legal-acceptance')?.checked === true;
    if (!accepted) {
      setStatus('dd2-auth-status', 'Accept the Terms of Use and acknowledge the Privacy Policy to continue.', 'error');
      return;
    }
    const button = document.getElementById('dd2-entry-consent-submit');
    if (button) button.disabled = true;
    setStatus('dd2-auth-status', 'Recording your acceptance securely…');
    try {
      const acceptance = await recordCurrentTermsAcceptance();
      const { data: confirmed, error: confirmationError } = await state.client
        .from('terms_acceptances')
        .select('accepted_at')
        .eq('user_id', state.user.id)
        .eq('terms_version', acceptance.termsVersion)
        .eq('privacy_version', acceptance.privacyVersion)
        .maybeSingle();
      if (confirmationError || !confirmed?.accepted_at) {
        throw new Error('Acceptance persistence could not be confirmed.');
      }
      state.userStatePromise = null;
      state.userStateUserId = null;
      await loadUserStateFor(state.user.id);
      setStatus('dd2-auth-status', '');
      global.toast?.('Terms and Privacy acceptance recorded.', 'ok');
    } catch {
      setStatus('dd2-auth-status', 'Acceptance could not be recorded. Check your connection and try again.', 'error');
    } finally {
      if (button) button.disabled = false;
    }
  }

  async function loadUserState() {
    if (!state.client || !state.user) return;
    if (deferOnboardingForPrivateBeta()) return;
    const userId = state.user.id;
    if (state.userStatePromise && state.userStateUserId === userId) {
      return state.userStatePromise;
    }
    const pending = loadUserStateFor(userId);
    state.userStateUserId = userId;
    state.userStatePromise = pending;
    try {
      return await pending;
    } finally {
      if (state.userStatePromise === pending) {
        state.userStatePromise = null;
        state.userStateUserId = null;
      }
    }
  }

  async function loadUserStateFor(userId) {
    try {
      await refreshLegalPolicy();
    } catch {
      const configuredPolicy = configuredLegalPolicy();
      if (!configuredPolicy) return;
      commercialLegal = Object.freeze(configuredPolicy);
    }
    const accessToken = state.session?.access_token || '';
    const adminSession = accessToken && config.features.adminDashboard
      ? (async () => {
        try {
          const response = await fetch(`${config.workerUrl}/admin/session`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${accessToken}`,
              ...(global.DueDiligencePrivateBeta?.accessHeaders?.() || {}),
            },
            body: '{}',
          });
          const admin = await response.json().catch(() => null);
          return response.ok && admin?.authorized ? admin : null;
        } catch {
          return null;
        }
      })()
      : Promise.resolve(null);
    const [{ data: profile }, { data: terms }, admin] = await Promise.all([
      state.client
        .from('profiles')
        .select('id,display_name,school,enrollment_status,year_level,profile_completed_at,subscription_tier,subscription_status,law_school_id,law_school_other,commercial_category,commercial_onboarding_completed_at')
        .eq('id', userId)
        .maybeSingle(),
      state.client
        .from('terms_acceptances')
        .select('accepted_at')
        .eq('terms_version', commercialLegal.termsVersion)
        .eq('privacy_version', commercialLegal.privacyVersion)
        .limit(1),
      adminSession,
    ]);
    if (state.user?.id !== userId) return;
    state.profile = profile || null;
    state.admin = admin;
    syncAuthUi();
    if (!terms?.length) {
      openTermsAcceptance();
      return;
    }
    closeEntry();
    if (global.DueDiligencePhase4?.refreshAccess) {
      const access = await global.DueDiligencePhase4.refreshAccess({
        enforce: true,
        force: true,
        routeHash: location.hash,
      }).catch(() => null);
      if (!access?.allowed) return;
    }
    if (state.authReturnPending && state.welcomedUserId !== userId) {
      state.welcomedUserId = userId;
      global.toast?.(`Welcome back, ${profile?.display_name || state.user?.user_metadata?.full_name || 'future counsel'}.`, 'ok');
    }
    restoreAuthDestination();
  }

  function openOnboarding(options = {}) {
    if (deferOnboardingForPrivateBeta()) return;
    state.onboardingRequired = options.required === true;
    state.tokenDisclosureVersion = String(
      options.tokenDisclosureVersion
        || global.DueDiligencePhase4?.getAccess?.()?.tokenDisclosureVersion
        || '',
    ).trim();
    const overlay = document.getElementById('dd2-onboarding-overlay');
    if (overlay) overlay.dataset.dismissible = state.onboardingRequired ? 'false' : 'true';
    for (const id of ['dd2-onboarding-close', 'dd2-onboarding-back']) {
      const control = document.getElementById(id);
      if (!control) continue;
      control.hidden = state.onboardingRequired;
      control.disabled = state.onboardingRequired;
    }
    const title = document.getElementById('dd2-onboarding-title');
    if (title) title.textContent = state.onboardingRequired
      ? 'Set up your Due Diligence account.'
      : 'Update your profile.';
    const displayName = document.getElementById('dd2-display-name');
    const school = document.getElementById('dd2-school');
    const year = document.getElementById('dd2-year-level');
    if (displayName) displayName.value = state.profile?.display_name || state.user?.user_metadata?.full_name || '';
    if (school) school.value = schoolDisplayName();
    if (year) year.value = state.profile?.commercial_category || '';
    const tokenAcknowledgement = document.getElementById('dd2-token-acknowledgement');
    if (tokenAcknowledgement) tokenAcknowledgement.checked = false;
    updateEnrollmentFields();
    closeEntry();
    setOverlay(true, 'dd2-onboarding-overlay');
  }

  function updateEnrollmentFields() {
    const professorLicense = document.getElementById('dd2-professor-license');
    const professorWrap = document.getElementById('dd2-professor-license-wrap');
    const professorSelected = document.getElementById('dd2-year-level')?.value === 'professor';
    if (professorWrap) professorWrap.hidden = !professorSelected;
    if (professorLicense) professorLicense.required = professorSelected;
  }

  async function submitOnboarding(event) {
    event.preventDefault();
    if (state.onboardingBusy || !state.client || !state.user) return;
    const displayName = document.getElementById('dd2-display-name').value.trim();
    const school = normalizeSchoolInput(document.getElementById('dd2-school').value);
    const category = document.getElementById('dd2-year-level').value;
    const professorLicense = document.getElementById('dd2-professor-license').value.trim();
    const tokenAcknowledged = document.getElementById('dd2-token-acknowledgement').checked;
    const aiImprovementOptIn = document.getElementById('dd2-ai-improvement-consent').checked;
    if (displayName.length < 2) {
      setStatus('dd2-onboarding-status', 'Enter the name you want shown in Due Diligence.', 'error');
      return;
    }
    if (!tokenAcknowledged || !state.tokenDisclosureVersion) {
      setStatus('dd2-onboarding-status', 'Acknowledge the one-time five-token allowance to continue.', 'error');
      return;
    }
    if (school.schoolName.length < 2 || !category) {
      setStatus('dd2-onboarding-status', 'Enter your law school and select your year or category.', 'error');
      return;
    }
    if (category === 'professor' && professorLicense.length < 3) {
      setStatus('dd2-onboarding-status', 'Enter the Professor license declaration.', 'error');
      return;
    }
    state.onboardingBusy = true;
    const button = document.getElementById('dd2-onboarding-submit');
    if (button) button.disabled = true;
    setStatus('dd2-onboarding-status', 'Saving your chamber…');
    try {
      await recordCurrentTermsAcceptance();
      const { error: aiConsentError } = await state.client.rpc('record_ai_improvement_consent', {
        p_opted_in: aiImprovementOptIn,
        p_consent_version: config.legal.aiImprovementConsentVersion,
        p_source: 'web_onboarding',
      });
      if (aiConsentError) throw aiConsentError;
      const { error: profileError } = await state.client.rpc('complete_commercial_profile_onboarding_v2', {
        p_display_name: displayName,
        p_law_school_id: school.schoolId,
        p_law_school_other: school.schoolOther,
        p_category: category,
        p_professor_license_number: professorLicense || null,
        p_terms_version: commercialLegal.termsVersion,
        p_privacy_version: commercialLegal.privacyVersion,
        p_trial_disclosure_version: state.tokenDisclosureVersion,
        p_trial_acknowledged: true,
      });
      if (profileError) throw profileError;
      state.profile = {
        ...(state.profile || {}),
        display_name: displayName,
        school: school.schoolName,
        enrollment_status: 'enrolled',
        year_level: category,
        law_school_id: school.schoolId,
        law_school_other: school.schoolOther,
        commercial_category: category,
        commercial_onboarding_completed_at: new Date().toISOString(),
        profile_completed_at: new Date().toISOString(),
      };
      if (category === 'professor') {
        setStatus('dd2-onboarding-status', 'Professor role saved. The Examination Room is ready from the main menu.', 'success');
      } else {
        setStatus('dd2-onboarding-status', 'Profile saved.', 'success');
      }
      state.onboardingRequired = false;
      setOverlay(false, 'dd2-onboarding-overlay');
      syncAuthUi();
      if (typeof onboardingStage !== 'undefined' && onboardingStage === 'signIn') {
        global.completeOnboardingSignIn?.();
      }
      global.toast?.(`Welcome, ${displayName}.`, 'ok');
      global.DueDiligenceAnalytics?.track('onboarding_completed');
      global.dispatchEvent(new CustomEvent('duediligence:profile-completed'));
      resumePendingSubmission();
    } catch (error) {
      const unavailable = /network|fetch|offline/i.test(String(error?.message || ''));
      setStatus(
        'dd2-onboarding-status',
        unavailable
          ? 'Your profile could not be saved because the connection was interrupted. Reconnect and try again.'
          : 'Your profile could not be saved. Your sign-in is still secure; review the fields and try again.',
        'error',
      );
    } finally {
      state.onboardingBusy = false;
      if (button) button.disabled = false;
    }
  }

  function termsContent() {
    return `
      <div class="dd2-copy">
        <p><strong>Version:</strong> ${escapeHtml(commercialLegal.termsVersion)}<br>${legalReviewNotice}</p>
        <h3>Educational service</h3>
        <p>Due Diligence is an independent Philippine Bar Examination study platform. It is not affiliated with, certified by, or endorsed by the Supreme Court of the Philippines or any government agency.</p>
        <h3>No legal advice or guaranteed result</h3>
        <p>Questions, suggested answers, scores, AI assessments, and explanations are for education only. They do not constitute legal advice, an official Bar grade, or a guarantee of examination performance. Verify authorities against official sources.</p>
        <h3>AI limitations</h3>
        <p>AI-assisted systems assess and explain answers using curated platform context. Output may be incomplete or inaccurate. Use the correction workflow when material appears wrong.</p>
        <h3>AI, grading, and authority limitations</h3>
        <p>AI-generated grading and suggested answers may be incomplete or inaccurate. They are not official Supreme Court or Bar Examiner grades. A “Human Verified” label appears only after a genuine editorial review record exists. Provider capacity may temporarily interrupt grading; no grade or authority will be fabricated.</p>
        <h3>Introductory tokens and paid access</h3>
        <p>Each eligible first-time account receives one lifetime allowance of five practice tokens. A token is consumed only after a successful graded submission. Failed grading and duplicate retries do not consume a token, and used tokens do not reset by date, browser, device, sign-out, account update, or the end of a paid subscription. The plan, price, duration, and payment details shown at proof submission are stored with that request and do not change while it is reviewed.</p>
        <h3>Payments, cancellation, and refunds</h3>
        <p>Paid access uses manual payment and has no automatic charge or automatic renewal. Submitting a valid payment proof for an active open plan grants immediate full unlimited access for the full plan term (30 days) while an administrator reviews the proof. If a submitted proof is found invalid or unpaid during review, access may be revoked immediately. Eligible refund requests must be filed within seven calendar days of the applicable access start and are reviewed using the published unused-time formula, without limiting statutory consumer rights.</p>
        <h3>Your submissions</h3>
        <p>You remain responsible for submitted content. Do not submit confidential, privileged, unlawful, or third-party personal information. Service processing of an answer is necessary to provide grading. Separate optional consent governs retention of de-identified answer content for internal quality improvement.</p>
        <h3>Acceptable use</h3>
        <p>Do not scrape the platform, share credentials, bypass access controls, interfere with service, commit fraud, harass others, or submit unlawful material. We may proportionately suspend or terminate access after notice and an opportunity to raise a support complaint, except where immediate action is reasonably necessary for security or law.</p>
        <h3>Ownership and lawful use</h3>
        <p>Due Diligence owns its original software, branding, interface, and proprietary curation. It does not claim ownership over Philippine laws, jurisprudence, government works, or official Bar materials. Unauthorized commercial reproduction and unlawful access may be pursued, while lawful fair use, criticism, reporting, and statutory rights remain respected.</p>
        <h3>Governing law and complaints</h3>
        <p>These Terms are governed by Philippine law. Submit a complaint through Support; we will document and review it before taking further internal action where practicable.</p>
      </div>`;
  }

  function privacyContent() {
    return `
      <div class="dd2-copy">
        <p><strong>Version:</strong> ${escapeHtml(commercialLegal.privacyVersion)}<br>${legalReviewNotice}</p>
        <h3>What the platform handles</h3>
        <p>For signed-in users, Supabase stores account identity, approved profile fields, legal-document acceptance, roles, and future account records. Historical marketing-consent records may remain for audit, but Due Diligence does not currently operate an email-marketing program or collect a new marketing preference. Google processes the secure sign-in consent flow.</p>
        <h3>Essay assessment</h3>
        <p>Cloudflare routes grading requests to the Due Diligence Worker, which sends the submitted essay and curated question context to the configured assessment provider. Do not place client secrets or confidential case information in practice answers.</p>
        <h3>Access records</h3>
        <p>Protected examinations require authentication. Supabase UUIDs anchor the one-time token allowance, paid-access entitlements, legal acceptance, progress, and history so refreshes or device changes cannot recreate spent tokens.</p>
        <h3>Support and corrections</h3>
        <p>Support stores the category, message, optional reply email, status, and timestamps. Do not submit examination answers through Support. Correction submissions store only the reviewed correction fields described in that form.</p>
        <h3>Payments and infrastructure</h3>
        <p>Payment amount, channel, status, private proof, and the payment timestamp verified from that proof are processed for manual verification. The customer submits only the private payment proof. Proofs are available only through short-lived authorized review. Supabase, Cloudflare, GitHub Pages, Google authentication, and the configured assessment provider process data only as needed for their platform roles.</p>
        <h3>Purpose and legal basis</h3>
        <p>We process account and answer data to perform the requested educational service, secure the platform, prevent fraud, maintain records, and meet legal obligations. Optional AI-improvement processing relies on separate consent that may be withdrawn. No email-marketing program is active.</p>
        <h3>Retention and security</h3>
        <p>Account, legal-acceptance, grading, payment, support, and audit records are retained only as needed for the service, disputes, security, and applicable law. Payment proofs are removed under the approved retention schedule. Controls include least-privilege access, private storage, row-level security, authenticated Worker routes, and audit trails.</p>
        <h3>Your rights</h3>
        <p>You may request access, correction, deletion where applicable, restriction, objection, consent withdrawal, or account-recovery assistance through Support. Identity verification may be required. Google identity transfer is not offered unless the same internal UUID and attached data can be preserved safely.</p>
        <h3>AI-improvement choice</h3>
        <p>Answer processing for an immediate grade is required service processing. Retaining de-identified answer content for internal model, rubric, and quality improvement is optional and may be withdrawn without losing paid simulator access.</p>
      </div>`;
  }

  function unlimitedFeatureActionContext() {
    if (state.nativeViewMode !== 'action'
        || state.nativeViewContext?.reason !== 'unlimited_feature') return null;
    const targetHash = String(state.nativeViewContext?.targetHash || '').trim();
    if (!['#bar-feels', '#bar-forecast-2026'].includes(targetHash)) return null;
    return {
      featureId: String(state.nativeViewContext?.featureId || '').trim(),
      featureLabel: String(state.nativeViewContext?.featureLabel || 'Feature').trim(),
      targetHash,
    };
  }

  function unlimitedFeatureAccessActive(access) {
    return global.DueDiligencePhase4?.canUseUnlimitedFeature?.(access) === true;
  }

  function returnToUnlimitedFeature(reason = 'access-active') {
    const context = unlimitedFeatureActionContext();
    if (!context) return false;
    hideNativeView({ reason });
    history.replaceState({}, '', `${location.pathname}${location.search}${context.targetHash}`);
    global.dispatchEvent(new Event('popstate'));
    return true;
  }

  function pricingContent() {
    const subjectReviewAction = state.nativeViewMode === 'action'
      && state.nativeViewContext?.reason === 'subject_reveal_review';
    return `
      <div class="dd2-copy">
        ${subjectReviewAction ? `<aside class="dd2-access-summary" id="dd2-native-description">
          <strong>Review material remains locked</strong>
          <span>Your answer is saved and remains editable. The review timer continues while these access options are open.</span>
          <span>An active paid plan includes protected Syllabus-Based Review material.</span>
          <span>Submit your payment proof below to unlock immediate full access (including Reveal Answer) for the full 30-day term while our team verifies your receipt.</span>
        </aside>` : ''}
        <div id="dd2-pricing-page" aria-live="polite">
          <div class="dd2-loading-line">Loading current access options…</div>
        </div>
        <div id="dd2-payment-host"></div>
      </div>`;
  }

  function supportContent() {
    if (!state.session?.access_token) {
      return `
        <div class="dd2-copy dd2-auth-gate">
          <p>Support requests are attached to a verified account so we can protect your request and reply securely.</p>
          <button class="dd2-button dd2-button-primary" id="dd2-support-signin" type="button">Sign in to contact Support</button>
          <p class="dd2-form-note">Viewing help information remains public. Sending a request requires sign-in.</p>
        </div>`;
    }
    return `
      <div class="dd2-copy">
        <p>Request technical, account, accessibility, or content help without leaving Due Diligence. Do not paste an examination answer here.</p>
        <form class="dd2-form" id="dd2-support-form">
          <label class="dd2-label">Category
            <select class="dd2-field" id="dd2-support-category" required>
              <option value="technical">Technical issue</option>
              <option value="account">Profile</option>
              <option value="account_recovery">Profile recovery</option>
              <option value="content">Content or source</option>
              <option value="accessibility">Accessibility</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label class="dd2-label">Reply email (optional)
            <input class="dd2-field" id="dd2-support-email" type="email" maxlength="254" autocomplete="email">
          </label>
          <label class="dd2-label">Message
            <textarea class="dd2-field" id="dd2-support-message" minlength="20" maxlength="4000" required
              placeholder="Describe what happened, what you expected, and the browser or device you used."></textarea>
          </label>
          <div class="dd2-status" id="dd2-support-status" role="status" aria-live="polite"></div>
          <button class="dd2-button dd2-button-primary" id="dd2-support-submit" type="submit">Send Support request</button>
        </form>
        <h3>Frequently asked</h3>
        <p><strong>How is an answer scored?</strong><br>Each answer receives an independent 0–5 ALAC assessment. It is not an official Bar grade.</p>
        <p><strong>How do introductory tokens work?</strong><br>Eligible first-time accounts receive five practice tokens once. A token is used only after successful grading. Failed requests and duplicate retries do not consume a token, and used tokens do not reset.</p>
        <p><strong>Where should I report a model-answer issue?</strong><br>Use “Suggest a Correction/Better Answer” beneath the assessment so the editorial context stays attached.</p>
      </div>`;
  }

  function accountContent() {
    if (!state.user) {
      return `
        <div class="dd2-copy">
          <p>Sign in with Google to create an account, save approved profile information, and prepare for personal analytics.</p>
          <button class="dd2-button dd2-button-primary" id="dd2-account-signin" type="button">Continue with Google</button>
        </div>`;
    }
    const name = state.profile?.display_name || state.user.user_metadata?.full_name || 'Due Diligence student';
    const schoolName = schoolDisplayName();
    const category = state.profile?.commercial_category
      || ({ '1': 'first_year', '2': 'second_year', '3': 'third_year', '4': 'fourth_year' }[state.profile?.year_level]
        || (state.profile?.year_level === 'review' ? 'review' : ''));
    const roleLabel = accountRoleLabel();
    return `
      <section class="dd2-account-hero" aria-labelledby="dd2-account-name-heading">
        <div class="dd2-account-avatar-wrap">
          <div class="dd2-account-avatar" id="dd2-account-avatar"><span>${escapeHtml(initials())}</span></div>
          <span class="dd2-account-secure-mark">Verified</span>
        </div>
        <div class="dd2-account-identity">
          <span class="dd2-view-kicker">Your chamber</span>
          <strong id="dd2-account-name-heading">${escapeHtml(name)}</strong>
          <div class="dd2-account-badges">
            <span>Role · ${escapeHtml(roleLabel)}</span>
            <span>Google secured</span>
          </div>
        </div>
        <div class="dd2-account-photo-actions">
          <button class="dd2-button dd2-button-secondary" id="dd2-account-photo-choose" type="button">Upload profile picture</button>
          <button class="dd2-button dd2-button-danger" id="dd2-account-photo-remove" type="button" hidden>Remove photo</button>
          <input id="dd2-account-photo-input" type="file" accept="image/jpeg,image/png,image/webp" hidden>
          <small>JPEG, PNG, or WebP source up to 20 MB. Due Diligence creates a protected, optimized upload no larger than 3 MB; the photo is shown on Home and your profile.</small>
        </div>
      </section>
      <div class="dd2-status dd2-account-photo-status" id="dd2-account-photo-status" role="status" aria-live="polite">Loading your protected profile photo…</div>
      <div class="dd2-account-grid">
        <section class="dd2-account-panel" aria-labelledby="dd2-account-details-title">
          <header class="dd2-account-panel-head">
            <div><span class="dd2-view-kicker">Identity</span><h3 id="dd2-account-details-title">Profile details</h3></div>
            <span>Visible only as your settings allow</span>
          </header>
          <form class="dd2-form" id="dd2-account-form">
            <label class="dd2-label">Display name
              <input class="dd2-field" id="dd2-account-name" value="${escapeHtml(state.profile?.display_name || '')}" maxlength="120" required>
            </label>
            <label class="dd2-label">Law school
              <input class="dd2-field" id="dd2-account-school" list="dd2-account-school-suggestions"
                value="${escapeHtml(schoolName)}" maxlength="180" autocomplete="organization"
                placeholder="Type your law school" required>
              <datalist id="dd2-account-school-suggestions">${schoolSuggestionsMarkup()}</datalist>
              <span class="dd2-field-help">Choose a suggestion or save the school name you enter.</span>
            </label>
            <label class="dd2-label">Year or category
              <select class="dd2-field" id="dd2-account-year" required>
                <option value="">Select year or category</option>
                ${[
                  ['first_year', 'First Year'], ['second_year', 'Second Year'],
                  ['third_year', 'Third Year'], ['fourth_year', 'Fourth Year'],
                  ['fifth_year', 'Fifth Year'], ['review', 'Review / Bar Candidate'],
                  ['professor', 'Professor'],
                ].map(([value, label]) => `<option value="${value}"${category === value ? ' selected' : ''}>${label}</option>`).join('')}
              </select>
            </label>
            <label class="dd2-label" id="dd2-account-professor-wrap"${category === 'professor' ? '' : ' hidden'}>Professor license declaration
              <input class="dd2-field" id="dd2-account-professor-license" maxlength="80" autocomplete="off" placeholder="Re-enter to verify profile changes">
              <span class="dd2-field-help">Professor remains your profile role. Examination approval happens only after you publish.</span>
            </label>
            <div class="dd2-status" id="dd2-account-status" role="status" aria-live="polite"></div>
            <button class="dd2-button dd2-button-primary" type="submit">Save profile</button>
          </form>
        </section>
        <aside class="dd2-account-panel dd2-account-access-panel" aria-labelledby="dd2-account-access-title">
          <header class="dd2-account-panel-head">
            <div><span class="dd2-view-kicker">Membership</span><h3 id="dd2-account-access-title">Plan and access</h3></div>
          </header>
          ${state.admin?.authorized ? `<div class="dd2-account-admin-callout">
            <strong>Administrator command access</strong>
            <span>Your owner-authorized account can open the platform command center.</span>
            <a class="dd2-button dd2-button-primary" href="/admin/">Open Admin</a>
          </div>` : ''}
          <div class="dd2-copy" id="dd2-account-access"><p>Loading verified access status…</p></div>
          <div id="dd2-account-billing"></div>
          <div class="dd2-account-recovery">
            <strong>Need account help?</strong>
            <span>Open Support and choose Docket Recovery. Your request remains attached to this signed-in account.</span>
            <button class="dd2-button dd2-button-secondary" type="button" data-dd2-view="support">Open Support</button>
          </div>
          <button class="dd2-button dd2-button-quiet dd2-account-signout" id="dd2-logout" type="button">Sign out</button>
        </aside>
      </div>`;
  }

  function examinationRoomContent() {
    const signedIn = Boolean(state.session?.access_token && state.user);
    const intro = !signedIn
      ? 'Choose an entrance. Sign in once to create and manage an examination; students continue with the room key supplied by their professor.'
      : 'Choose an entrance. Your signed-in account can create and manage its own examinations; students use the separate room-key lobby.';
    return `
      <div class="dd2-examination-door-intro">
        <p>${escapeHtml(intro)}</p>
      </div>
      <div class="dd2-examination-door-grid">
        <article class="dd2-examination-door dd2-professor-entrance${signedIn ? ' is-role-selected' : ''}" aria-labelledby="dd2-professor-door-title">
          <div class="dd2-door-heading">
            <span class="dd2-door-icon" aria-hidden="true"><img src="assets/icons/navigation/door-open.svg" width="42" height="42" alt=""></span>
            <span class="dd2-door-role" id="dd2-professor-door-badge">${signedIn ? 'Signed in · ready' : 'Sign-in required'}</span>
          </div>
          <h3 id="dd2-professor-door-title">Professor door</h3>
          <p>Create and save without role approval. Publish only when ready; after Admin issues the student key, Monitor and Grade unlock automatically.</p>
          <div class="dd2-door-status" id="dd2-examination-room-status" role="status" aria-live="polite">
            ${signedIn ? 'Opening your examination workspace…' : 'Sign in to create or manage an examination.'}
          </div>
          <button class="dd2-button dd2-button-primary dd2-door-action" id="dd2-professor-door" type="button" disabled aria-disabled="true">Opening workspace…</button>
          <button class="dd2-door-retry" id="dd2-professor-door-retry" type="button" hidden>Try again</button>
        </article>
        <article class="dd2-examination-door dd2-student-entrance" aria-labelledby="dd2-student-door-title">
          <div class="dd2-door-heading">
            <span class="dd2-door-icon" aria-hidden="true"><img src="assets/icons/navigation/door-open.svg" width="42" height="42" alt=""></span>
            <span class="dd2-door-role">Room key required</span>
          </div>
          <h3 id="dd2-student-door-title">Student door</h3>
          <p>Enter the room key, your real name, student number, subject, and year level. Questions stay sealed until the examination opens.</p>
          <div class="dd2-door-status is-ready" role="status">Ready for your room key. You do not need a Due Diligence account.</div>
          <a class="dd2-button dd2-button-primary dd2-door-action" id="dd2-student-door" href="/examination-room/student.html">Enter student door</a>
        </article>
      </div>
      <aside class="dd2-door-safety-note">
        <strong>Two simple entrances, one controlled room.</strong>
        <span>The Professor door requires only sign-in and keeps each examination under its creator. The Student door opens only the key-and-identity lobby until Admin has approved the published exam.</span>
      </aside>`;
  }

  function partnershipContent() {
    if (!state.session?.access_token) {
      return `
        <div class="dd2-copy dd2-auth-gate">
          <p>Partnership inquiries require a verified account to reduce impersonation and protect follow-up correspondence.</p>
          <button class="dd2-button dd2-button-primary" id="dd2-partnership-signin" type="button">Sign in to send an inquiry</button>
        </div>`;
    }
    return `
      <div class="dd2-copy">
        <p>Discuss institutional licensing, academic collaboration, technology, content, or media opportunities without leaving Due Diligence.</p>
        <form class="dd2-form" id="dd2-partnership-form">
          <label class="dd2-label">Inquiry type
            <select class="dd2-field" id="dd2-partnership-type" required>
              <option value="institutional_license">Institutional license</option>
              <option value="academic_partnership">Academic partnership</option>
              <option value="content_collaboration">Content collaboration</option>
              <option value="technology_partnership">Technology partnership</option>
              <option value="media">Media inquiry</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label class="dd2-label">Name
            <input class="dd2-field" id="dd2-partnership-name" minlength="2" maxlength="120" autocomplete="name" required>
          </label>
          <label class="dd2-label">Contact email
            <input class="dd2-field" id="dd2-partnership-email" type="email" maxlength="254" autocomplete="email" required>
          </label>
          <label class="dd2-label">Organization (optional)
            <input class="dd2-field" id="dd2-partnership-organization" maxlength="180" autocomplete="organization">
          </label>
          <label class="dd2-label">Message
            <textarea class="dd2-field" id="dd2-partnership-message" minlength="20" maxlength="5000" required></textarea>
          </label>
          <label class="dd2-check">
            <input type="checkbox" id="dd2-partnership-consent" required>
            <span>I consent to the founders using these details to respond to this inquiry.</span>
          </label>
          <div class="dd2-status" id="dd2-partnership-status" role="status" aria-live="polite"></div>
          <button class="dd2-button dd2-button-primary" id="dd2-partnership-submit" type="submit">Send Partnership inquiry</button>
        </form>
        <p>For a direct follow-up, write to <a href="mailto:invest@duediligence.ph?subject=Investment%20Inquiry">invest@duediligence.ph</a>.</p>
      </div>`;
  }

  function nativeDefinition(view) {
    const definitions = {
      support: ['Member assistance', 'Support', supportContent],
      pricing: ['Access options', 'Plans & Pricing', pricingContent],
      terms: ['Legal', 'Terms of Use', termsContent],
      privacy: ['Legal', 'Privacy Policy', privacyContent],
      account: ['Your account', 'Profile', accountContent],
      ...(config.features?.examinationRoom === true
        ? { 'examination-room': ['Secure assessment', 'Examination Room', examinationRoomContent] }
        : {}),
      partnership: ['Collaborate', 'Partnerships', partnershipContent],
    };
    return definitions[view] || null;
  }

  function syncNativeViewWithHash(options = {}) {
    if (state.nativeViewClosing
        && options.reason !== 'browser-back' && options.reason !== 'route-change') return false;
    if (state.nativeViewMode === 'action' && state.nativeView) {
      const actionStillCurrent = history.state?.dd2ActionView === state.nativeView
        && history.state?.dd2ActionId === state.nativeViewActionId;
      if (actionStillCurrent) return false;
      hideNativeView({ reason: options.reason || 'history' });
      return true;
    }
    if (state.nativeViewClosing) {
      if (history.state?.dd2View === state.nativeView) return false;
      state.nativeViewClosing = false;
    }
    const hashView = location.hash.replace(/^#/, '').split(/[/?]/, 1)[0];
    if (nativeDefinition(hashView)) renderNativeView(hashView, { push: false });
    else hideNativeView();
    return false;
  }

  function renderNativeView(view, options = {}) {
    // Keep the current dialog isolated until its owned Back navigation settles.
    // Only settled history reconciliation may release this closing state.
    if (state.nativeViewClosing) return;
    clearCommercialPricingRefresh();
    const definition = nativeDefinition(view);
    if (!definition) {
      hideNativeView();
      return;
    }
    const actionMode = options.mode === 'action';
    state.nativeView = view;
    state.nativeViewReturnToQuorum = options.returnToQuorum === true;
    state.nativeViewMode = actionMode ? 'action' : 'route';
    state.nativeViewActionId = actionMode ? String(options.actionId || '').trim() : '';
    state.nativeViewContext = actionMode && options.context && typeof options.context === 'object'
      ? { ...options.context }
      : null;
    state.nativeViewOnClose = actionMode && typeof options.onClose === 'function'
      ? options.onClose
      : null;
    state.nativeViewReturnFocus = actionMode && options.returnFocus
      ? options.returnFocus
      : null;
    state.nativeViewScrollPosition = actionMode
      ? { x: Number(global.scrollX) || 0, y: Number(global.scrollY) || 0 }
      : null;
    state.nativeViewClosing = false;
    state.nativeViewSequence += 1;
    const viewSequence = state.nativeViewSequence;
    const nativeOverlay = document.getElementById('dd2-native-view');
    const subjectReviewAction = actionMode
      && state.nativeViewContext?.reason === 'subject_reveal_review';
    const unlimitedFeatureAction = unlimitedFeatureActionContext();
    if (nativeOverlay) {
      nativeOverlay.dataset.nativeView = view;
      nativeOverlay.dataset.nativeMode = state.nativeViewMode;
      nativeOverlay.classList.remove('is-regular-subscription');
      delete nativeOverlay.dataset.pricingPresentation;
      if (subjectReviewAction) nativeOverlay.setAttribute('aria-describedby', 'dd2-native-description');
      else nativeOverlay.removeAttribute('aria-describedby');
    }
    document.getElementById('dd2-native-kicker').textContent = subjectReviewAction
      ? 'Syllabus-Based Review'
      : unlimitedFeatureAction?.featureLabel || definition[0];
    document.getElementById('dd2-native-title').textContent = subjectReviewAction
      ? 'Paid access for protected review material'
      : unlimitedFeatureAction
        ? 'Subscribe to access this feature'
        : definition[1];
    const nativeMeta = document.getElementById('dd2-native-meta');
    if (nativeMeta) {
      nativeMeta.hidden = true;
      nativeMeta.textContent = '';
    }
    document.getElementById('dd2-native-body').innerHTML = definition[2]();
    const closeButton = document.getElementById('dd2-native-close');
    const backButton = document.getElementById('dd2-native-back');
    if (closeButton) closeButton.setAttribute('aria-label', subjectReviewAction
      ? 'Close paid access options and return to your answer'
      : unlimitedFeatureAction
        ? 'Back'
        : 'Close');
    if (backButton) backButton.textContent = subjectReviewAction ? 'Back to my answer' : 'Back';
    setOverlay(true, 'dd2-native-view', { focusOrigin: options.focusOrigin });
    bindNativeViewHandlers(view, viewSequence);
    if (actionMode) {
      const actionId = state.nativeViewActionId || `native-action-${viewSequence}`;
      state.nativeViewActionId = actionId;
      history.pushState({
        ...(history.state || {}),
        dd2ActionView: view,
        dd2ActionId: actionId,
      }, '', `${location.pathname}${location.search}${location.hash}`);
    } else if (options.push !== false) {
      const updateHistory = history.state?.dd2View ? 'replaceState' : 'pushState';
      history[updateHistory]({ dd2View: view }, '', `#${view}`);
    }
  }

  function hideNativeView(options = {}) {
    clearCommercialPricingRefresh();
    const closingView = state.nativeView;
    const closingMode = state.nativeViewMode;
    const closingActionId = state.nativeViewActionId;
    const onClose = state.nativeViewOnClose;
    const returnFocus = state.nativeViewReturnFocus;
    const scrollPosition = state.nativeViewScrollPosition;
    const ownsActionHistoryEntry = closingMode === 'action'
      && history.state?.dd2ActionView === closingView
      && history.state?.dd2ActionId === closingActionId;
    state.nativeView = null;
    state.nativeViewReturnToQuorum = false;
    state.nativeViewMode = 'route';
    state.nativeViewActionId = '';
    state.nativeViewContext = null;
    state.nativeViewOnClose = null;
    state.nativeViewReturnFocus = null;
    state.nativeViewScrollPosition = null;
    state.nativeViewClosing = false;
    state.selectedPaymentProof = null;
    state.latePaymentReviewDraft = null;
    state.paymentQrReady = false;
    state.nativeViewSequence += 1;
    const nativeOverlay = document.getElementById('dd2-native-view');
    if (nativeOverlay) {
      delete nativeOverlay.dataset.nativeView;
      delete nativeOverlay.dataset.nativeMode;
      delete nativeOverlay.dataset.pricingPresentation;
      nativeOverlay.classList.remove('is-regular-subscription');
      nativeOverlay.removeAttribute('aria-describedby');
    }
    if (ownsActionHistoryEntry) {
      const nextHistoryState = { ...(history.state || {}) };
      delete nextHistoryState.dd2ActionView;
      delete nextHistoryState.dd2ActionId;
      history.replaceState(
        nextHistoryState,
        '',
        `${location.pathname}${location.search}${location.hash}`,
      );
    }
    setOverlay(false, 'dd2-native-view', { restoreFocus: returnFocus });
    if (closingMode === 'action' && scrollPosition && typeof global.scrollTo === 'function') {
      requestAnimationFrame(() => {
        global.scrollTo({ left: scrollPosition.x, top: scrollPosition.y, behavior: 'auto' });
      });
    }
    if (typeof onClose === 'function') {
      try {
        onClose({
          actionId: closingActionId,
          reason: options.reason || 'dismiss',
          view: closingView,
        });
      } catch {
        // Closing the presentation must not be blocked by a consumer callback.
      }
    }
  }

  function closeNativeView(reason = 'dismiss') {
    if (!state.nativeView || state.nativeViewClosing) return;
    if (state.nativeViewMode === 'action') {
      state.nativeViewClosing = true;
      const ownsHistoryEntry = history.state?.dd2ActionView === state.nativeView
        && history.state?.dd2ActionId === state.nativeViewActionId;
      if (ownsHistoryEntry) {
        history.back();
        return;
      }
      hideNativeView({ reason });
      return;
    }
    const returnToQuorum = state.nativeViewReturnToQuorum;
    const closingView = state.nativeView;
    const hashView = location.hash.replace(/^#/, '').split(/[/?]/, 1)[0];
    const stillOnClosingRoute = hashView === closingView;
    const shouldRewindHistory = history.state?.dd2View === closingView
      && stillOnClosingRoute && !returnToQuorum;
    if (shouldRewindHistory) {
      state.nativeViewClosing = true;
      history.back();
      return;
    }
    hideNativeView({ reason });
    if (returnToQuorum || stillOnClosingRoute) {
      // A direct link has no owned Back entry. Clear its route so reload cannot
      // reopen the dismissed view, while preserving unrelated navigation state.
      const nextHistoryState = { ...(history.state || {}) };
      delete nextHistoryState.dd2View;
      const returnHash = returnToQuorum ? '#quorum' : '';
      history.replaceState(nextHistoryState, '', `${location.pathname}${location.search}${returnHash}`);
      if (returnToQuorum) global.DueDiligencePublicHome?.show?.();
    } else if (history.state?.dd2View === closingView) {
      const nextHistoryState = { ...(history.state || {}) };
      delete nextHistoryState.dd2View;
      history.replaceState(nextHistoryState, '', `${location.pathname}${location.search}${location.hash}`);
    }
  }

  async function submitSupport(event) {
    event.preventDefault();
    const submit = document.getElementById('dd2-support-submit');
    const payload = {
      category: document.getElementById('dd2-support-category').value,
      message: document.getElementById('dd2-support-message').value.trim(),
      replyEmail: document.getElementById('dd2-support-email').value.trim(),
    };
    if (!requireSubmissionAuthentication('support', payload)) return;
    if (payload.message.length < 20) {
      setStatus('dd2-support-status', 'Describe the issue in at least 20 characters.', 'error');
      return;
    }
    if (!navigator.onLine) {
      setStatus('dd2-support-status', 'You appear to be offline. Reconnect and try again.', 'error');
      return;
    }
    submit.disabled = true;
    setStatus('dd2-support-status', 'Sending securely…');
    try {
      await nativeWorkerRequest('/support', {
        body: payload,
        submissionView: 'support',
        submissionDraft: payload,
      });
      document.getElementById('dd2-support-form').reset();
      setStatus('dd2-support-status', 'Your Support request was received.', 'success');
      global.DueDiligenceAnalytics?.track('support_submitted', {
        resultCategory: payload.category,
      });
    } catch (error) {
      setStatus('dd2-support-status', error.message || 'Your Support request could not be submitted. Please retry.', 'error');
      submit.disabled = false;
    }
  }

  async function nativeWorkerRequest(path, options = {}) {
    const form = options.body instanceof FormData;
    const requestId = options.requestId || randomId(18);
    const headers = {
      'X-Request-ID': requestId,
      ...(form ? {} : { 'Content-Type': 'application/json' }),
      ...(global.DueDiligencePrivateBeta?.accessHeaders?.() || {}),
      ...(state.session?.access_token
        ? { Authorization: `Bearer ${state.session.access_token}` }
        : {}),
    };
    if (!state.session?.access_token || !state.user) {
      requireSubmissionAuthentication(
        options.submissionView || 'account',
        options.submissionDraft || {},
      );
      throw new Error('Sign in with Google to continue.');
    }
    const response = await fetch(`${config.workerUrl}${path}`, {
      method: 'POST',
      headers,
      body: form ? options.body : JSON.stringify(options.body || {}),
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload?.ok) {
      const error = new Error(payload?.error?.message || 'The request could not be completed.');
      error.code = payload?.error?.code
        || (response.status === 401 ? 'AUTHENTICATION_REQUIRED' : 'REQUEST_FAILED');
      error.status = response.status;
      error.recovery = payload?.error?.recovery || '';
      error.details = payload?.error?.details || null;
      if (response.status === 401
          || ['AUTHENTICATION_REQUIRED', 'INVALID_SESSION'].includes(error.code)) {
        if (options.authRetry !== false && await refreshAuthenticatedSession()) {
          return nativeWorkerRequest(path, {
            ...options,
            requestId,
            authRetry: false,
          });
        }
        await handleSubmissionUnauthorized(
          options.submissionView || 'account',
          options.submissionDraft || {},
          { attemptRefresh: false },
        );
      }
      throw error;
    }
    return payload;
  }

  function professorDoorDestination(institutionId = '') {
    const destination = new URL('/examination-room/', location.origin);
    destination.searchParams.set('live', '1');
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(institutionId)) {
      destination.searchParams.set('institution', institutionId);
    }
    return `${destination.pathname}${destination.search}`;
  }

  function resetProfessorDoor(message, options = {}) {
    const button = document.getElementById('dd2-professor-door');
    const retry = document.getElementById('dd2-professor-door-retry');
    const status = document.getElementById('dd2-examination-room-status');
    const badge = document.getElementById('dd2-professor-door-badge');
    if (!button || !status || !badge) return;
    button.disabled = options.enabled !== true;
    button.setAttribute('aria-disabled', String(button.disabled));
    button.textContent = options.buttonText || 'Professor workspace unavailable';
    delete button.dataset.destination;
    delete button.dataset.mode;
    status.className = `dd2-door-status${options.status ? ` is-${options.status}` : ''}`;
    status.textContent = message;
    badge.textContent = options.badge || 'Sign-in required';
    if (retry) retry.hidden = options.retry !== true;
  }

  async function checkProfessorDoor(institutionId = '') {
    state.examinationRoomDoorRequest += 1;
    const token = state.session?.access_token || '';
    if (!token || !state.user) {
      resetProfessorDoor(
        'Sign in through Due Diligence to create or manage an examination. Student entry remains available.',
        { enabled: true, buttonText: 'Sign in to create an exam', badge: 'Sign-in required', status: 'locked' },
      );
      const button = document.getElementById('dd2-professor-door');
      if (button) button.dataset.mode = 'sign-in';
      return;
    }
    const displayName = String(state.profile?.display_name || state.user?.user_metadata?.full_name || 'Creator').trim();
    resetProfessorDoor(
      `${displayName}, the Professor workspace is ready. Create and save without approval; Admin is involved only after you publish and request the student key.`,
      { enabled: true, buttonText: 'Enter professor door', badge: 'Signed in · ready', status: 'ready' },
    );
    const button = document.getElementById('dd2-professor-door');
    if (button) button.dataset.destination = professorDoorDestination(institutionId);
  }

  function activateProfessorDoor() {
    const button = document.getElementById('dd2-professor-door');
    if (!button || button.disabled) return;
    if (button.dataset.mode === 'sign-in') {
      showEntry({ allowDismiss: true, returnHash: '#examination-room' });
      return;
    }
    if (button.dataset.destination) location.assign(button.dataset.destination);
  }

  async function recordCurrentTermsAcceptance() {
    const payload = await nativeWorkerRequest('/beta/access/accept-terms', {
      body: {},
      submissionView: 'account',
      submissionDraft: {},
    });
    const termsVersion = validLegalVersion(payload?.acceptance?.termsVersion, 'terms-');
    const privacyVersion = validLegalVersion(payload?.acceptance?.privacyVersion, 'privacy-');
    if (payload?.acceptance?.recorded !== true
        || !termsVersion
        || !privacyVersion
        || !String(payload?.acceptance?.acceptedAt || '').trim()) {
      throw new Error('Acceptance persistence could not be confirmed.');
    }
    commercialLegal = Object.freeze({ termsVersion, privacyVersion });
    return payload.acceptance;
  }

  async function publicWorkerRequest(path) {
    const response = await fetch(`${config.workerUrl}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Request-ID': randomId(18),
        ...(global.DueDiligencePrivateBeta?.accessHeaders?.() || {}),
      },
      body: '{}',
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload?.ok) {
      throw new Error(payload?.error?.message || 'Current access options could not be loaded.');
    }
    return payload;
  }

  function manilaDate(value, options = {}) {
    if (!value) return '';
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return '';
    return new Intl.DateTimeFormat('en-PH', {
      timeZone: 'Asia/Manila',
      year: 'numeric',
      month: options.short ? 'short' : 'long',
      day: 'numeric',
      ...(options.includeTime ? { hour: 'numeric', minute: '2-digit' } : {}),
    }).format(date);
  }

  function pricingSource(payload) {
    if (!payload || typeof payload !== 'object') return null;
    const source = payload.pricing || payload.snapshot || payload;
    return source && typeof source === 'object' ? source : null;
  }

  function normalizedCommercialPricing(payload) {
    const source = pricingSource(payload);
    const renderer = global.DueDiligencePricingRenderer;
    if (!source || typeof renderer?.normalizeConfig !== 'function') {
      throw new Error('The published pricing format is unavailable.');
    }
    const editable = source.config && typeof source.config === 'object' ? source.config : source;
    const normalized = renderer.normalizeConfig(editable);
    const rawPlans = Array.isArray(source.plans) ? source.plans : Array.isArray(editable.plans) ? editable.plans : [];
    const rawMethods = Array.isArray(source.paymentMethods)
      ? source.paymentMethods
      : Array.isArray(editable.paymentMethods) ? editable.paymentMethods : [];
    const plans = (Array.isArray(normalized.plans) ? normalized.plans : []).map((plan) => {
      const raw = rawPlans.find((item) => String(item?.planCode || item?.id || '') === plan.planCode) || {};
      return {
        ...plan,
        versionId: String(raw.versionId || raw.planVersionId || plan.versionId || ''),
        checkoutOpen: typeof raw.checkoutOpen === 'boolean' ? raw.checkoutOpen : plan.checkoutOpen,
        displayOpen: typeof raw.displayOpen === 'boolean' ? raw.displayOpen : plan.displayOpen,
        entitlementMode: String(raw.entitlementMode || plan.entitlementMode || 'rolling_days'),
        fixedEntitlementEndsAt: String(raw.fixedEntitlementEndsAt || raw.entitlementEndsAt || plan.fixedEntitlementEndsAt || ''),
      };
    });
    const paymentMethods = (Array.isArray(normalized.paymentMethods) ? normalized.paymentMethods : []).map((method) => {
      const raw = rawMethods.find((item) => String(item?.channelCode || item?.id || '') === method.channelCode
        && String(item?.planCode || '') === String(method.planCode || '')) || {};
      return {
        ...method,
        versionId: String(raw.versionId || raw.paymentChannelVersionId || method.versionId || ''),
        qrUrl: String(raw.qrUrl || method.qrUrl || ''),
        qrAmountCentavos: Number(raw.qrAmountCentavos ?? method.qrAmountCentavos) || null,
        qrAsset: raw.qrAsset || method.qrAsset || null,
      };
    });
    return {
      revisionId: String(source.revisionId || ''),
      revisionNumber: Number(source.revisionNumber) || null,
      serverNow: String(source.serverNow || payload.serverNow || ''),
      timezone: String(source.timezone || 'Asia/Manila'),
      config: { ...normalized, plans, paymentMethods },
    };
  }

  function normalizedCommercialPlans(pricing) {
    return (Array.isArray(pricing?.config?.plans) ? pricing.config.plans : [])
      .filter((plan) => plan?.visible !== false && plan?.displayOpen !== false)
      .sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0));
  }

  function paymentMethodSupportsPlan(method, plan) {
    if (!method || method.enabled === false || method.visible === false || !plan) return false;
    if (method.planCode && method.planCode !== plan.planCode) return false;
    const amount = Number(method.qrAmountCentavos);
    if (isRegularSubscriptionPlan(plan)) {
      return method.planCode === plan.planCode
        && method.channelCode === 'bpi_instapay'
        && (method.qrUrl === '/assets/payments/bpi-instapay-199-qr.png'
          || (method.qrAsset?.assetId
            && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(method.qrAsset.assetId)
            && method.qrUrl === `/pricing/assets/${method.qrAsset.assetId}`))
        && method.qrAmountMode === 'exact'
        && Number.isSafeInteger(amount)
        && amount === Number(plan.priceCentavos);
    }
    return method.qrAmountMode === 'generic'
      || (Number.isSafeInteger(amount) && amount > 0 && amount === Number(plan.priceCentavos));
  }

  function commercialPaymentMethods(plan) {
    return (Array.isArray(state.pricingSnapshot?.config?.paymentMethods)
      ? state.pricingSnapshot.config.paymentMethods : [])
      .filter((method) => paymentMethodSupportsPlan(method, plan))
      .sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0));
  }

  function commercialQrUrl(method) {
    const raw = String(method?.qrUrl || '').trim();
    const assetId = String(method?.qrAsset?.assetId || '').trim();
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (uuid.test(assetId)) return `${String(config.workerUrl || '').replace(/\/+$/, '')}/pricing/assets/${assetId}`;
    if (/^\/?assets\/payments\/[a-z0-9._-]+\.(?:png|jpe?g)$/i.test(raw)) {
      return raw.startsWith('/') ? raw : `/${raw}`;
    }
    const workerBase = String(config.workerUrl || '').replace(/\/+$/, '');
    if (raw === '/pricing/legacy-149-qr.png') return `${workerBase}${raw}`;
    if (raw.startsWith(`${workerBase}/pricing/assets/`)
        && uuid.test(raw.slice(`${workerBase}/pricing/assets/`.length))) return raw;
    return '';
  }

  function formatPhp(centavos, options = {}) {
    const amount = Math.max(0, Number(centavos) || 0) / 100;
    const hasFraction = amount % 1 !== 0 || options.alwaysDecimals === true;
    return new Intl.NumberFormat('en-PH', {
      style: 'currency',
      currency: 'PHP',
      minimumFractionDigits: hasFraction ? 2 : 0,
      maximumFractionDigits: 2,
    }).format(amount).replace('PHP', '₱');
  }

  function isRegularSubscriptionPlan(plan) {
    return String(plan?.planCode || '').trim().toLowerCase() === 'bar_access_30d'
      && Number(plan?.priceCentavos) === 19900
      && Number(plan?.durationDays) === 30
      && String(plan?.entitlementMode || '').trim().toLowerCase() === 'rolling_days';
  }

  function captureHistoricalPaymentProof() {
    const proof = state.selectedPaymentProof, plan = state.selectedPricingPlan, method = state.selectedPaymentMethod;
    if (!state.user?.id || !pricingCheckoutSafety?.reconcileProof?.(proof, plan?.versionId, method?.versionId)?.matched) return null;
    // Still-cacheable helper versions have reconcileProof but no retain method.
    return pricingCheckoutSafety.retainHistoricalProof?.(proof, plan, method, state.user.id)
      || Object.freeze({ userId: state.user.id, proof,
        plan: Object.freeze({ ...plan }), method: Object.freeze({ ...method }) });
  }

  function renderCommercialPlanCards(payload, access = null) {
    const host = document.getElementById('dd2-pricing-page');
    if (!host) return;
    const legacyPaymentHost = document.getElementById('dd2-payment-host');
    const previousProof = captureHistoricalPaymentProof();
    const hadLegacyPaymentForm = Boolean(
      legacyPaymentHost?.querySelector('#dd2-payment-form'),
    );
    const legacyCheckoutBinding = pricingCheckoutSafety?.captureCheckoutBinding(
      hadLegacyPaymentForm,
      state.pricingSnapshot?.revisionId,
      state.selectedPricingPlan?.versionId,
      state.selectedPaymentMethod?.versionId,
    ) || null;
    if (!pricingCheckoutSafety) {
      state.selectedPricingPlan = null;
      state.selectedPaymentMethod = null;
      state.selectedPaymentProof = null;
      state.paymentQrReady = false;
      if (hadLegacyPaymentForm) legacyPaymentHost.replaceChildren();
      host.innerHTML = `
        <div class="dd2-status is-error" role="alert">
          <strong>Secure payment controls are unavailable.</strong>
          <span>Reload Plans &amp; Pricing before paying or uploading proof.</span>
        </div>`;
      return;
    }
    const pricing = normalizedCommercialPricing(payload);
    const safePlans = normalizedCommercialPlans(pricing);
    if (previousProof) {
      const refreshed = safePlans.find((plan) => plan.versionId === previousProof.plan.versionId);
      const methods = refreshed ? (pricing.config?.paymentMethods || []).filter((method) => paymentMethodSupportsPlan(method, refreshed)) : [];
      if (!refreshed || refreshed.checkoutOpen !== true || refreshed.checkoutEnabled === false
          || !methods.some((method) => method.versionId === previousProof.method.versionId)) {
        state.latePaymentReviewDraft = previousProof;
      }
    }
    if (!safePlans.length) {
      state.selectedPricingPlan = null;
      state.selectedPaymentMethod = null;
      state.selectedPaymentProof = null;
      state.paymentQrReady = false;
      if (hadLegacyPaymentForm) legacyPaymentHost?.replaceChildren();
      if (state.latePaymentReviewDraft) {
        host.innerHTML = '<p>There is no current checkout offer. Your earlier payment proof can still be submitted for review.</p>';
        renderLatePaymentReview();
        return;
      }
      throw new Error('No published plan is currently visible.');
    }
    const subjectReviewAction = state.nativeViewMode === 'action'
      && state.nativeViewContext?.reason === 'subject_reveal_review';
    const unlimitedFeatureAction = unlimitedFeatureActionContext();
    const alreadyUnlimited = subjectReviewAction
      ? global.DueDiligencePhase4?.canRevealSubjectReview?.(access) === true
      : unlimitedFeatureAction
        ? unlimitedFeatureAccessActive(access)
        : access?.unlimited === true;
    state.pricingSnapshot = pricing;
    state.selectedPricingPlan = null;
    state.selectedPaymentMethod = null;
    state.paymentQrReady = false;
    if (hadLegacyPaymentForm) legacyPaymentHost?.replaceChildren();
    const renderer = global.DueDiligencePricingRenderer;
    renderer.render(host, { ...pricing.config, plans: safePlans }, {
      mode: 'public',
      access,
      alreadyUnlimited,
      serverNow: pricing.serverNow,
      assetUrl: commercialQrUrl,
      onSelectPlan(selected) {
        const plan = safePlans.find((candidate) => (
          candidate.versionId && candidate.versionId === selected?.versionId
        )) || safePlans.find((candidate) => candidate.planCode === selected?.planCode);
        if (!plan || plan.checkoutOpen !== true || plan.checkoutEnabled === false) return;
        if (!state.session?.access_token) {
          hideNativeView({ reason: 'authentication-required' });
          showEntry({
            allowDismiss: true,
            routeBound: true,
            returnHash: subjectReviewAction
              ? '#subject-matter'
              : unlimitedFeatureAction?.targetHash || '#pricing',
          });
          return;
        }
        renderPaymentForm(plan);
      },
    });
    const regularPlan = safePlans.length === 1 && isRegularSubscriptionPlan(safePlans[0])
      ? safePlans[0] : null;
    if (hadLegacyPaymentForm) {
      const refreshedPlan = safePlans.find((candidate) => (
        candidate.versionId === legacyCheckoutBinding?.planVersionId
      ));
      const compatibleMethods = refreshedPlan
        ? commercialPaymentMethods(refreshedPlan).filter((method) => Boolean(commercialQrUrl(method)))
        : [];
      const continuity = pricingCheckoutSafety.reconcileCheckoutBinding(
        legacyCheckoutBinding,
        pricing.revisionId,
        safePlans,
        compatibleMethods,
      );
      if (continuity.matched) {
        renderPaymentForm(continuity.plan, continuity.method.versionId, { preserveScroll: true });
      } else {
        state.selectedPricingPlan = null;
        state.selectedPaymentMethod = null;
        state.selectedPaymentProof = null;
        state.paymentQrReady = false;
        if (legacyPaymentHost && !regularPlan) {
          legacyPaymentHost.innerHTML = '<div class="dd2-status is-error" role="alert">The payment offer changed while this page was open. Your proof was not submitted. If you already paid using the earlier offer, submit the retained proof for review below.</div>';
        }
      }
    }
    const regularProofHost = document.getElementById('dd2-regular-proof-host');
    const renderedMethodId = document.querySelector('.dd-regular-checkout')
      ?.getAttribute('data-payment-method-version-id') || '';
    if (regularPlan && regularProofHost
        && regularPlan.checkoutOpen === true && regularPlan.checkoutEnabled !== false) {
      const nativeOverlay = document.getElementById('dd2-native-view');
      nativeOverlay?.classList.add('is-regular-subscription');
      if (nativeOverlay) nativeOverlay.dataset.pricingPresentation = 'regular-subscription';
      const nativeMeta = document.getElementById('dd2-native-meta');
      if (nativeMeta) {
        nativeMeta.textContent = `Regular Subscription · ${formatPhp(regularPlan.priceCentavos)} · ${regularPlan.durationDays} Days`;
        nativeMeta.hidden = false;
      }
      renderPaymentForm(regularPlan, renderedMethodId, { embedded: true });
    }
    renderActiveSubscriptionNotice(host, access, regularPlan || safePlans[0] || null);
    renderLatePaymentReview();
  }

  function renderActiveSubscriptionNotice(host, access, plan) {
    document.getElementById('dd2-active-access-banner')?.remove();
    if (!host || !state.session?.access_token || !access) return;
    const role = String(access.role || '').trim().toLowerCase();
    const basis = String(access.basis || '').trim().toLowerCase();
    if (['admin', 'founder_admin', 'super_admin'].includes(role)
        || ['admin', 'founder_admin', 'super_admin'].includes(basis)) return;
    if (access.unlimited !== true || !access.entitlementEndsAt) return;
    const endMs = Date.parse(access.entitlementEndsAt);
    if (!Number.isFinite(endMs) || endMs <= Date.now()) return;
    const durationDays = Math.max(1, Number(plan?.durationDays) || 30);
    const expiryLabel = manilaDate(access.entitlementEndsAt, { includeTime: true });
    const hasPendingRenewal = String(access.paymentState || '').trim().toLowerCase() === 'pending'
      || basis === 'provisional_payment';
    const remainingMs = endMs - Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    const pendingRenewalLocked = hasPendingRenewal && remainingMs > sevenDaysMs;
    const projectedIso = new Date(endMs + durationDays * 24 * 60 * 60 * 1000).toISOString();
    const projectedLabel = manilaDate(projectedIso, { includeTime: true });
    const banner = document.createElement('aside');
    banner.id = 'dd2-active-access-banner';
    banner.className = 'dd2-active-access-banner';
    banner.setAttribute('role', 'status');
    if (pendingRenewalLocked) {
      const renewalOpensIso = new Date(endMs - sevenDaysMs).toISOString();
      const renewalOpensLabel = manilaDate(renewalOpensIso, { includeTime: true });
      banner.innerHTML = `
        <strong>Your access is already active through ${escapeHtml(expiryLabel)} Philippine time.</strong>
        <p>Your latest payment proof is recorded and granting full unlimited access while our team completes routine verification. No new payment is needed right now. Early renewal opens on ${escapeHtml(renewalOpensLabel)} Philippine time (7 days before expiry), or as soon as your latest proof is verified.</p>`;
      const qrSection = host.querySelector('.dd-regular-qr');
      if (qrSection) qrSection.hidden = true;
      const proofHost = document.getElementById('dd2-regular-proof-host');
      if (proofHost) {
        proofHost.innerHTML = `
          <section class="dd2-payment-panel dd2-payment-panel-regular" role="status" aria-live="polite">
            <div class="dd2-view-kicker">Access active</div>
            <h2>No payment needed right now</h2>
            <p>Your unlimited access is active through <strong>${escapeHtml(expiryLabel)} Philippine time</strong>. To prevent accidental duplicate payments, upload is paused until ${escapeHtml(renewalOpensLabel)} Philippine time (or until your current proof is marked verified).</p>
            <button class="dd2-button dd2-button-primary" id="dd2-active-continue" type="button">Continue to Home</button>
          </section>`;
        document.getElementById('dd2-active-continue')?.addEventListener('click', () => {
          hideNativeView({ reason: 'access-already-active' });
          history.replaceState({}, '', `${location.pathname}${location.search}#quorum`);
          global.DueDiligencePublicHome?.show?.();
        });
      }
    } else if (hasPendingRenewal) {
      banner.innerHTML = `
        <strong>Your access is active through ${escapeHtml(expiryLabel)} Philippine time.</strong>
        <p>You can renew early now. Uploading a new proof below will automatically add ${escapeHtml(String(durationDays))} more days after your current expiry (through ${escapeHtml(projectedLabel)} Philippine time).</p>`;
    } else {
      banner.innerHTML = `
        <strong>Your subscription is already active through ${escapeHtml(expiryLabel)} Philippine time.</strong>
        <p>You do not need to pay right now. If you would like to renew in advance, uploading a new proof below will automatically add ${escapeHtml(String(durationDays))} more days after your current expiry (through ${escapeHtml(projectedLabel)} Philippine time).</p>`;
    }
    host.prepend(banner);
  }

  function renderLatePaymentReview() {
    document.getElementById('dd2-late-payment-review')?.remove();
    const draft = state.latePaymentReviewDraft;
    if (!draft || draft.userId !== state.user?.id) {
      state.latePaymentReviewDraft = null;
      return;
    }
    const host = document.getElementById('dd2-pricing-page');
    if (!host) return;
    const panel = document.createElement('section');
    panel.id = 'dd2-late-payment-review';
    panel.className = 'dd2-payment-panel';
    panel.innerHTML = `<h3>Already paid using the earlier offer?</h3>
      <p>Your selected proof is retained for ${escapeHtml(draft.plan.name || 'the earlier plan')} · ${escapeHtml(formatPhp(draft.plan.priceCentavos))}. It has not been submitted under the current price.</p>
      <p>Submit it for review of the original payment. This review does not grant provisional or paid access. Keep your original file until receipt is confirmed.</p>
      <p>${escapeHtml(draft.proof.file.name || 'Selected proof')}</p>
      <div id="dd2-late-proof-status" class="dd2-status" role="status" aria-live="polite"></div>
      <button id="dd2-late-proof-submit" type="button" class="dd2-button dd2-button-primary">Submit earlier payment proof for review</button>`;
    host.append(panel);
    panel.querySelector('button')?.addEventListener('click', (event) => submitCommercialPayment(event, draft));
  }

  function renderPaymentForm(selectedPlan, preferredMethodId = '', options = {}) {
    const embedded = options.embedded === true && isRegularSubscriptionPlan(selectedPlan);
    const host = document.getElementById(embedded
      ? 'dd2-regular-proof-host' : 'dd2-payment-host');
    if (!host) return;
    const plan = normalizedCommercialPlans(state.pricingSnapshot)
      .find((candidate) => candidate.versionId === selectedPlan?.versionId)
      || normalizedCommercialPlans(state.pricingSnapshot)
        .find((candidate) => candidate.planCode === selectedPlan?.planCode);
    if (!plan || plan.checkoutOpen !== true || plan.checkoutEnabled === false) {
      host.innerHTML = '<div class="dd2-status is-error" role="alert">This plan is not open for payment. Reload Plans &amp; Pricing for the current offer.</div>';
      return;
    }
    const methods = commercialPaymentMethods(plan);
    const method = preferredMethodId
      ? methods.find((item) => item.versionId === preferredMethodId)
      : methods[0];
    const qrUrl = commercialQrUrl(method);
    if (!method || !method.versionId || !qrUrl) {
      host.innerHTML = '<div class="dd2-status is-error" role="alert">Payment is not open yet because this plan has no published matching QR. No payment was requested.</div>';
      return;
    }
    state.selectedPricingPlan = plan;
    state.selectedPaymentMethod = method;
    const subjectReviewAction = state.nativeViewMode === 'action'
      && state.nativeViewContext?.reason === 'subject_reveal_review';
    const unlimitedFeatureAction = unlimitedFeatureActionContext();
    if (embedded && !state.session?.access_token) {
      host.innerHTML = `
        <section class="dd2-payment-panel dd2-payment-panel-regular" aria-labelledby="dd2-payment-title">
          <h2 id="dd2-payment-title">Sign in to upload proof</h2>
          <p class="dd2-payment-intro">Sign in securely before selecting your receipt or screenshot so your proof stays attached to the correct account.</p>
          <button class="dd2-button dd2-button-primary" id="dd2-payment-sign-in" type="button">Sign in securely</button>
        </section>`;
      document.getElementById('dd2-payment-sign-in')?.addEventListener('click', () => {
        hideNativeView({ reason: 'authentication-required' });
        showEntry({
          allowDismiss: true,
          routeBound: true,
          returnHash: unlimitedFeatureAction?.targetHash || '#pricing',
        });
      });
      return;
    }
    const planAmount = formatPhp(plan.priceCentavos, { alwaysDecimals: true });
    const rollingTerm = plan.entitlementMode === 'rolling_days';
    const termCopy = rollingTerm
      ? `${Math.max(1, Number(plan.durationDays) || 30)} days of full unlimited access unlock immediately once you upload valid payment proof while our team verifies your receipt. If finite paid access is still active, the new period is added after the current expiry.`
      : plan.fixedEntitlementEndsAt
        ? `Approval keeps this legacy plan active through ${manilaDate(plan.fixedEntitlementEndsAt, { includeTime: true })} Philippine time.`
        : 'The captured legacy entitlement dates are kept with this payment request.';
    if (embedded) {
      host.innerHTML = `
        <section class="dd2-payment-panel dd2-payment-panel-regular" aria-labelledby="dd2-payment-title">
          <h2 id="dd2-payment-title">Upload proof of payment</h2>
          <p class="dd2-payment-intro">After paying, upload your BPI receipt or screenshot to unlock immediate ${escapeHtml(String(Math.max(1, Number(plan.durationDays) || 30)))}-day access while our team verifies your payment.</p>
          <form class="dd2-form dd2-proof-only-form" id="dd2-payment-form">
            <span class="dd2-proof-label">Payment proof</span>
            <input class="dd2-visually-hidden" id="dd2-payment-proof" type="file" accept="image/png,image/jpeg,application/pdf,.png,.jpg,.jpeg,.pdf" required>
            <label class="dd2-payment-dropzone" id="dd2-payment-dropzone" for="dd2-payment-proof">
              <img src="/assets/icons/navigation/cloud-upload.svg" width="58" height="58" alt="" aria-hidden="true">
              <strong>Click to upload or drag and drop</strong>
              <span>PNG, JPEG, or PDF only, up to 6 MiB.</span>
            </label>
            <div class="dd2-proof-preview" id="dd2-proof-preview" hidden></div>
            <div class="dd2-proof-private">
              <img src="/assets/icons/navigation/shield-check.svg" width="34" height="34" alt="" aria-hidden="true">
              <span>Your proof is private and submitted securely.</span>
            </div>
            <p class="dd2-proof-term">${escapeHtml(termCopy)}</p>
            <div class="dd2-status" id="dd2-payment-status" role="status" aria-live="polite"></div>
            <div class="dd2-upload-progress" id="dd2-upload-progress" role="progressbar" aria-label="Payment proof upload progress" hidden><span></span></div>
            <button class="dd2-button dd2-button-primary" id="dd2-payment-submit" type="submit" disabled>Submit proof securely</button>
          </form>
        </section>`;
      document.getElementById('dd2-payment-form')?.addEventListener('submit', submitCommercialPayment);
      document.getElementById('dd2-payment-proof')?.addEventListener('change', previewCommercialPaymentProof);
      attachCommercialProofDropzone();
      restoreCommercialPaymentProof();
      const qrImage = document.querySelector('.dd-regular-qr-image');
      const submit = document.getElementById('dd2-payment-submit');
      const planVersionId = plan.versionId;
      const paymentMethodVersionId = method.versionId;
      const markQrReady = () => {
        if (state.selectedPricingPlan?.versionId !== planVersionId
            || state.selectedPaymentMethod?.versionId !== paymentMethodVersionId) return;
        state.paymentQrReady = true;
        if (submit) submit.disabled = false;
      };
      state.paymentQrReady = false;
      if (pricingCheckoutSafety?.imageReady(qrImage)) markQrReady();
      else qrImage?.addEventListener('load', markQrReady, { once: true });
      qrImage?.addEventListener('error', () => {
        state.paymentQrReady = false;
        if (submit) submit.disabled = true;
        setStatus('dd2-payment-status', 'This QR could not be loaded, so payment submission is paused. Reload the page or contact Support.', 'error');
      }, { once: true });
      return;
    }
    const methodOptions = methods.map((item) => `<option value="${escapeHtml(item.versionId)}"${item.versionId === method.versionId ? ' selected' : ''}>${escapeHtml(item.label)}</option>`).join('');
    host.innerHTML = `
      <section class="dd2-payment-panel" aria-labelledby="dd2-payment-title">
        <div class="dd2-view-kicker">Secure manual verification</div>
        <h3 id="dd2-payment-title">Submit ${escapeHtml(planAmount)} ${escapeHtml(plan.name)} proof</h3>
        <p>${escapeHtml(termCopy)} Manual payment only; there is no automatic charge or renewal.</p>
        ${subjectReviewAction ? '<p class="dd2-plan-note">Uploading valid payment proof unlocks immediate full access (including Reveal Answer) for the full 30-day plan term while our team reviews your receipt.</p>' : ''}
        ${methods.length > 1 ? `<label class="dd2-label dd2-payment-method-choice">Payment method
          <select class="dd2-field" id="dd2-payment-method-choice">${methodOptions}</select>
        </label>` : ''}
        <div class="dd2-payment-channel" aria-label="Approved payment channel">
          <span>${escapeHtml(method.label)}</span>
          <strong>Exact amount: ${escapeHtml(planAmount)}</strong>
        </div>
        ${(method.accountName || method.accountDetails) ? `<div class="dd2-payment-account">
          ${method.accountName ? `<strong>${escapeHtml(method.accountName)}</strong>` : ''}
          ${method.accountDetails ? `<span>${escapeHtml(method.accountDetails)}</span>` : ''}
        </div>` : ''}
        <figure class="dd2-qr-frame">
          <picture><img id="dd2-payment-qr" src="${escapeHtml(qrUrl === '/assets/payments/bpi-instapay-199-qr.png' ? qrUrl + '?payment-qr=84959f96cfa8cbe9' : qrUrl)}" alt="${escapeHtml(method.label)} QR code for the ${planAmount} ${plan.name} payment" width="${Math.max(1, Number(method.qrAsset?.width) || 570)}" height="${Math.max(1, Number(method.qrAsset?.height) || 735)}"></picture>
          <figcaption>${escapeHtml(method.instructions || `Scan with a compatible banking or e-wallet app. Pay exactly ${planAmount}, then upload the receipt below.`)}</figcaption>
        </figure>
        <form class="dd2-form dd2-proof-only-form" id="dd2-payment-form">
          <span class="dd2-proof-label">Payment proof</span>
          <input class="dd2-visually-hidden" id="dd2-payment-proof" type="file" accept="image/png,image/jpeg,application/pdf,.png,.jpg,.jpeg,.pdf" required>
          <label class="dd2-payment-dropzone" id="dd2-payment-dropzone" for="dd2-payment-proof">
            <img src="/assets/icons/navigation/cloud-upload.svg" width="58" height="58" alt="" aria-hidden="true">
            <strong>Click to upload or drag and drop</strong>
            <span>PNG, JPEG, or PDF only, up to 6 MiB.</span>
          </label>
          <div class="dd2-proof-preview" id="dd2-proof-preview" hidden></div>
          <div class="dd2-proof-private">
            <img src="/assets/icons/navigation/shield-check.svg" width="34" height="34" alt="" aria-hidden="true">
            <span>Your proof is private and submitted securely.</span>
          </div>
          <p class="dd2-proof-term">${escapeHtml(termCopy)}</p>
          <div class="dd2-status" id="dd2-payment-status" role="status" aria-live="polite"></div>
          <div class="dd2-upload-progress" id="dd2-upload-progress" role="progressbar" aria-label="Payment proof upload progress" hidden><span></span></div>
          <button class="dd2-button dd2-button-primary" id="dd2-payment-submit" type="submit" disabled>Submit proof securely</button>
        </form>
      </section>`;
    if (options.preserveScroll !== true) {
      host.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    }
    document.getElementById('dd2-payment-method-choice')?.addEventListener('change', (event) => {
      renderPaymentForm(plan, event.currentTarget.value);
    });
    document.getElementById('dd2-payment-form')?.addEventListener('submit', submitCommercialPayment);
    document.getElementById('dd2-payment-proof')?.addEventListener('change', previewCommercialPaymentProof);
    attachCommercialProofDropzone();
    restoreCommercialPaymentProof();
    const qrImage = document.getElementById('dd2-payment-qr');
    const submit = document.getElementById('dd2-payment-submit');
    const planVersionId = plan.versionId;
    const paymentMethodVersionId = method.versionId;
    const markQrReady = () => {
      if (state.selectedPricingPlan?.versionId !== planVersionId
          || state.selectedPaymentMethod?.versionId !== paymentMethodVersionId) return;
      state.paymentQrReady = true;
      if (submit) submit.disabled = false;
    };
    state.paymentQrReady = false;
    if (pricingCheckoutSafety?.imageReady(qrImage)) markQrReady();
    else qrImage?.addEventListener('load', markQrReady, { once: true });
    qrImage?.addEventListener('error', () => {
      state.paymentQrReady = false;
      if (submit) submit.disabled = true;
      setStatus('dd2-payment-status', 'This QR could not be loaded, so payment submission is paused. Reload the page or contact Support.', 'error');
    }, { once: true });
  }

  function attachCommercialProofDropzone() {
    const dropzone = document.getElementById('dd2-payment-dropzone');
    const input = document.getElementById('dd2-payment-proof');
    if (!dropzone || !input) return;
    const setDragging = (active) => dropzone.classList.toggle('is-dragging', active);
    for (const eventName of ['dragenter', 'dragover']) {
      dropzone.addEventListener(eventName, (event) => {
        event.preventDefault();
        setDragging(true);
      });
    }
    for (const eventName of ['dragleave', 'drop']) {
      dropzone.addEventListener(eventName, (event) => {
        event.preventDefault();
        setDragging(false);
      });
    }
    dropzone.addEventListener('drop', (event) => {
      const file = event.dataTransfer?.files?.[0];
      if (!file) return;
      if (typeof global.DataTransfer !== 'function') {
        setStatus('dd2-payment-status', 'Drag and drop is not supported by this browser. Click the upload area to choose your proof.', 'error');
        return;
      }
      const transfer = new global.DataTransfer();
      transfer.items.add(file);
      input.files = transfer.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }

  function validCommercialProof(file) {
    if (!file) return 'Choose a PNG, JPEG, or PDF payment proof.';
    if (file.size < 1 || file.size > 6 * 1024 * 1024) return 'Payment proof must be no larger than 6 MiB.';
    if (!['image/png', 'image/jpeg', 'application/pdf'].includes(file.type)) {
      return 'Payment proof must be a PNG, JPEG, or PDF file.';
    }
    return '';
  }

  function previewCommercialPaymentProof(event) {
    const file = event.currentTarget?.files?.[0];
    const host = document.getElementById('dd2-proof-preview');
    if (!host) return;
    const validation = validCommercialProof(file);
    if (validation) {
      state.selectedPaymentProof = null;
      document.getElementById('dd2-payment-dropzone')?.classList.remove('has-proof');
      host.hidden = true;
      host.replaceChildren();
      if (file) setStatus('dd2-payment-status', validation, 'error');
      return;
    }
    state.selectedPaymentProof = pricingCheckoutSafety?.captureProof(
      file,
      state.selectedPricingPlan?.versionId,
      state.selectedPaymentMethod?.versionId,
    ) || null;
    host.replaceChildren();
    const summary = document.createElement('div');
    summary.className = 'dd2-proof-summary';
    const title = document.createElement('strong');
    title.textContent = file.type === 'application/pdf' ? 'PDF proof selected' : 'Image proof selected';
    const details = document.createElement('span');
    details.textContent = `${file.name} · ${(file.size / 1024 / 1024).toFixed(2)} MiB`;
    summary.append(title, details);
    host.append(summary);
    if (file.type.startsWith('image/')) {
      const image = document.createElement('img');
      const objectUrl = URL.createObjectURL(file);
      image.src = objectUrl;
      image.alt = 'Selected payment proof preview';
      image.addEventListener('load', () => URL.revokeObjectURL(objectUrl), { once: true });
      host.prepend(image);
    }
    const replace = document.createElement('button');
    replace.type = 'button';
    replace.className = 'dd2-button dd2-button-secondary';
    replace.textContent = 'Replace proof';
    replace.addEventListener('click', () => document.getElementById('dd2-payment-proof')?.click());
    host.append(replace);
    host.hidden = false;
    document.getElementById('dd2-payment-dropzone')?.classList.add('has-proof');
    setStatus('dd2-payment-status', 'Proof ready for secure submission.', 'success');
  }

  function restoreCommercialPaymentProof() {
    const selection = state.selectedPaymentProof;
    const input = document.getElementById('dd2-payment-proof');
    if (!selection || !input) return;
    const reconciled = pricingCheckoutSafety?.reconcileProof(
      selection,
      state.selectedPricingPlan?.versionId,
      state.selectedPaymentMethod?.versionId,
    ) || { matched: false, cleared: true, file: null };
    if (!reconciled.matched) {
      state.selectedPaymentProof = null;
      setStatus(
        'dd2-payment-status',
        'Pricing changed. Select the payment proof again for the current plan.',
        'error',
      );
      return;
    }
    const file = reconciled.file;
    if (!input || validCommercialProof(file)) return;
    if (typeof global.DataTransfer === 'function') {
      const transfer = new global.DataTransfer();
      transfer.items.add(file);
      input.files = transfer.files;
    }
    previewCommercialPaymentProof({ currentTarget: { files: [file] } });
  }

  async function submitCommercialPayment(event, historicalReview = null) {
    event.preventDefault();
    if (historicalReview && (historicalReview !== state.latePaymentReviewDraft
        || historicalReview.userId !== state.user?.id)) return;
    const viewSequence = state.nativeViewSequence;
    const subjectReviewAction = state.nativeViewMode === 'action'
      && state.nativeViewContext?.reason === 'subject_reveal_review';
    const unlimitedFeatureAction = unlimitedFeatureActionContext();
    const submit = document.getElementById(historicalReview ? 'dd2-late-proof-submit' : 'dd2-payment-submit');
    const plan = historicalReview?.plan || state.selectedPricingPlan;
    const paymentMethod = historicalReview?.method || state.selectedPaymentMethod;
    if (!plan?.versionId || !paymentMethod?.versionId || (!historicalReview && plan.checkoutOpen !== true)) {
      setStatus('dd2-payment-status', 'This offer is no longer current. Reload Plans & Pricing before submitting.', 'error');
      return;
    }
    if (!historicalReview && state.paymentQrReady !== true) {
      setStatus('dd2-payment-status', 'The payment QR is still loading. Wait a moment, then try again.', 'error');
      return;
    }
    if (!state.session?.access_token) {
      hideNativeView({ reason: 'authentication-required' });
      showEntry({
        allowDismiss: true,
        routeBound: true,
        returnHash: unlimitedFeatureAction?.targetHash || '#pricing',
      });
      return;
    }
    const proof = historicalReview?.proof?.file || document.getElementById('dd2-payment-proof')?.files?.[0]
      || state.selectedPaymentProof?.file;
    const proofValidation = validCommercialProof(proof);
    if (proofValidation) {
      setStatus('dd2-payment-status', proofValidation, 'error');
      return;
    }
    const form = new FormData();
    form.set('planVersionId', plan.versionId);
    form.set('paymentChannelVersionId', paymentMethod.versionId);
    form.set('paymentReviewContract', 'late-offer-review-v1');
    form.set('planCode', plan.planCode);
    form.set('paymentMethod', paymentMethod.channelCode);
    form.set('proof', proof);
    submit.disabled = true;
    submit.textContent = 'Submitting securely…';
    const progress = document.getElementById('dd2-upload-progress');
    if (progress) progress.hidden = false;
    setStatus('dd2-payment-status', 'Validating and storing your proof securely…');
    try {
      const result = await nativeWorkerRequest('/payments/submit', {
        body: form,
        submissionView: 'payment',
        submissionDraft: { planCode: plan.planCode },
      });
      const access = await global.DueDiligencePhase4?.refreshAccess?.({ force: true, enforce: false }).catch(() => null);
      const unlimitedFeatureReady = Boolean(unlimitedFeatureAction)
        && unlimitedFeatureAccessActive(access);
      state.selectedPaymentProof = null;
      state.latePaymentReviewDraft = null;
      state.paymentQrReady = false;
      if (state.nativeViewSequence !== viewSequence || state.nativeView !== 'pricing') {
        global.toast?.(`${plan.name} proof received securely.`, 'ok');
        return;
      }
      const host = document.getElementById(historicalReview ? 'dd2-late-payment-review' : isRegularSubscriptionPlan(plan)
        ? 'dd2-regular-proof-host' : 'dd2-payment-host');
      if (host) host.innerHTML = `
        <section class="dd2-payment-success" role="status" aria-live="polite">
          <div class="dd2-view-kicker">Proof received</div>
          <h3>${['approved', 'rejected', 'cancelled', 'refunded'].includes(result.payment?.status) ? 'Existing payment decision retrieved.' : result.payment?.offerReviewRequired ? 'Earlier payment needs review.' : 'Immediate full access is now active.'}</h3>
          <p>${escapeHtml(result.payment?.offerReviewRequired || ['approved', 'rejected', 'cancelled', 'refunded'].includes(result.payment?.status) ? result.message : 'Your proof was received securely and your full unlimited access is now active while our team completes routine verification.')}</p>
          ${result.payment?.provisionalAccessExpiresAt ? `<p><strong>Access active through:</strong> ${escapeHtml(manilaDate(result.payment.provisionalAccessExpiresAt, { includeTime: true }))} Philippine time</p>` : ''}
          <p>You can review the verification state in your Profile.</p>
          <button class="dd2-button dd2-button-primary" id="dd2-payment-continue" type="button">${subjectReviewAction
    ? 'Return to my answer'
    : unlimitedFeatureAction
      ? unlimitedFeatureReady ? 'Open feature' : 'Back'
      : 'Continue to Home'}</button>
        </section>`;
      document.getElementById('dd2-payment-continue')?.addEventListener('click', () => {
        if (subjectReviewAction) {
          closeNativeView('payment-success');
          return;
        }
        if (unlimitedFeatureAction) {
          if (unlimitedFeatureReady) returnToUnlimitedFeature('payment-success');
          else closeNativeView('payment-success');
          return;
        }
        hideNativeView({ reason: 'payment-success' });
        history.replaceState({}, '', `${location.pathname}${location.search}#quorum`);
        global.DueDiligencePublicHome?.show?.();
      });
      global.toast?.(`${plan.name} proof received securely.`, 'ok');
    } catch (error) {
      if (['PRICING_OFFER_STALE', 'PLAN_NOT_AVAILABLE', 'CHECKOUT_CLOSED', 'PAYMENT_CHANNEL_NOT_AVAILABLE']
        .includes(String(error?.code || ''))) {
        const paymentHost = document.getElementById(isRegularSubscriptionPlan(plan)
          ? 'dd2-regular-proof-host' : 'dd2-payment-host');
        if (paymentHost) paymentHost.innerHTML = '<div class="dd2-status is-error" role="alert">The selected offer could not be verified. No proof was accepted. Review the current offer and retain any earlier payment evidence.</div>';
        await loadCommercialPricing(viewSequence);
        return;
      }
      setStatus(historicalReview ? 'dd2-late-proof-status' : 'dd2-payment-status', error.message || 'The proof could not be submitted. No access change was made.', 'error');
      submit.disabled = false;
      submit.textContent = 'Submit proof securely';
      if (progress) progress.hidden = true;
    }
  }

  function clearCommercialPricingRefresh() {
    state.pricingRefreshTimer = pricingCheckoutSafety?.cancelScheduledRefresh(
      state.pricingRefreshTimer,
      global.clearTimeout.bind(global),
    ) ?? null;
  }

  function scheduleCommercialPricingRefresh(serverNow, viewSequence) {
    clearCommercialPricingRefresh();
    if (!pricingCheckoutSafety || state.nativeView !== 'pricing') return;
    const isActive = () => state.nativeViewSequence === viewSequence
      && state.nativeView === 'pricing';
    state.pricingRefreshTimer = pricingCheckoutSafety.scheduleOneShotRefresh({
      serverNow,
      setTimer: global.setTimeout.bind(global),
      fetchPlans: () => publicWorkerRequest('/plans'),
      isActive,
      onPayload: async (payload) => {
        state.pricingRefreshTimer = null;
        await loadCommercialPricing(viewSequence, { plansPayload: payload });
      },
      onError: async () => {
        state.paymentQrReady = false;
        const host = document.getElementById('dd2-pricing-page');
        if (host && isActive()) {
          host.innerHTML = `
            <div class="dd2-status is-error" role="alert">
              <strong>Payment is paused while the current plan is rechecked.</strong>
              <span>No proof can be submitted until a fresh pricing response is received.</span>
            </div>`;
        }
        state.pricingRefreshTimer = global.setTimeout(() => {
          state.pricingRefreshTimer = null;
          if (isActive()) loadCommercialPricing(viewSequence);
        }, 30_000);
      },
    });
  }

  async function loadCommercialPricing(viewSequence = state.nativeViewSequence, options = {}) {
    const host = document.getElementById('dd2-pricing-page');
    if (!host) return;
    try {
      const [plansPayload, accessPayload] = await Promise.all([
        options.plansPayload
          ? Promise.resolve(options.plansPayload)
          : publicWorkerRequest('/plans'),
        state.session?.access_token
          ? nativeWorkerRequest('/access', { requestId: randomId(18) })
          : Promise.resolve({ access: null }),
      ]);
      if (state.nativeViewSequence !== viewSequence || state.nativeView !== 'pricing') return;
      const access = accessPayload.access;
      global.DueDiligencePhase4?.adoptAccess?.(access, { enforce: false });
      const subjectReviewAction = state.nativeViewMode === 'action'
        && state.nativeViewContext?.reason === 'subject_reveal_review';
      const unlimitedFeatureAction = unlimitedFeatureActionContext();
      if (subjectReviewAction
          && global.DueDiligencePhase4?.canRevealSubjectReview?.(access) === true) {
        global.toast?.('Review access is active. Choose Reveal Answer again.', 'ok');
        closeNativeView('access-active');
        return;
      }
      if (unlimitedFeatureAction && unlimitedFeatureAccessActive(access)) {
        returnToUnlimitedFeature('access-active');
        return;
      }
      renderCommercialPlanCards(plansPayload, access);
      scheduleCommercialPricingRefresh(
        plansPayload?.pricing?.serverNow || plansPayload?.serverNow,
        viewSequence,
      );
    } catch (error) {
      if (state.nativeViewSequence !== viewSequence || state.nativeView !== 'pricing') return;
      host.innerHTML = `
        <div class="dd2-status is-error" role="alert">
          <strong>Plans &amp; Pricing could not load just now.</strong>
          <span>Your account was not changed. Check your connection, then try again.</span>
          <button class="dd2-button dd2-button-primary" id="dd2-pricing-retry" type="button">Try again</button>
        </div>`;
      document.getElementById('dd2-pricing-retry')?.addEventListener('click', () => {
        host.innerHTML = '<div class="dd2-status">Checking current plans and account access&hellip;</div>';
        loadCommercialPricing(viewSequence);
      }, { once: true });
    }
  }

  function accessSummaryMarkup(access) {
    const paidExpired = access?.paidSubscriptionExpired === true
      || String(access?.basis || '').toLowerCase() === 'paid_subscription_expired';
    if (paidExpired) {
      const endedAt = access?.subscription?.expiresAt || access?.entitlementEndsAt || '';
      return `
        <div class="dd2-access-summary is-expired">
          <strong>Paid Bar access expired</strong>
          ${endedAt ? `<span>Your paid access ended ${escapeHtml(manilaDate(endedAt, { includeTime: true }))} Philippine time.</span>` : ''}
          <span>${access?.checkoutOpen === false
    ? 'Online renewal is currently closed. Support can record your renewal-assistance request.'
    : 'Choose the current paid plan to continue practicing.'}</span>
          <span>Home and Examination Room remain available. Your original five-token allowance does not reset.</span>
          <button class="dd2-button dd2-button-primary" type="button" data-dd2-view="${access?.checkoutOpen === false ? 'support' : 'pricing'}">${access?.checkoutOpen === false ? 'Open Support for renewal assistance' : 'View current plan'}</button>
        </div>`;
    }
    const label = access?.accountLabel || 'Introductory access';
    const remaining = Math.max(0, Number(access?.tokensRemaining ?? access?.remainingToday) || 0);
    const limit = Math.max(0, Number(access?.tokenLimit ?? access?.dailyLimit) || 5);
    const quota = access?.unlimited
      ? 'Unlimited successful submissions while this entitlement is active.'
      : `${remaining} of ${limit} one-time practice tokens remain.`;
    return `
      <div class="dd2-access-summary">
        <strong>${escapeHtml(label)}</strong>
        <span>${escapeHtml(quota)}</span>
        ${!access?.unlimited ? '<span>Used tokens never reset. Failed grading and duplicate retries do not use a token.</span>' : ''}
        ${access?.entitlementEndsAt ? `<span>Access ends ${escapeHtml(manilaDate(access.entitlementEndsAt, { includeTime: true }))} Philippine time.</span>` : ''}
        ${access?.renewalAt && access?.unlimited ? `<span>Next manual renewal date: ${escapeHtml(manilaDate(access.renewalAt))}. No automatic charge.</span>` : ''}
        ${access?.paymentState ? `<span>Payment verification: ${escapeHtml(String(access.paymentState).replaceAll('_', ' '))}.</span>` : ''}
      </div>`;
  }

  function billingMarkup(billing) {
    const payments = Array.isArray(billing?.payments) ? billing.payments : [];
    const refunds = Array.isArray(billing?.refunds) ? billing.refunds : [];
    if (!payments.length) return '<h3>Payments</h3><p>No payment proof has been submitted from this account.</p>';
    const refundedPaymentIds = new Set(refunds.map((refund) => refund.paymentRequestId));
    return `
      <h3>Payments and refunds</h3>
      <div class="dd2-record-list">${payments.map((payment) => `
        <article class="dd2-record">
          <strong>${escapeHtml(payment.planName || (payment.planCode === 'early_access_beta' ? 'Legacy Early Access' : 'Paid access'))} · ${escapeHtml(formatPhp(Number(payment.amountCentavos) || Math.round(Number(payment.amountPhp || 0) * 100) || (payment.planCode === 'early_access_beta' ? 14900 : 0), { alwaysDecimals: true }))}</strong>
          <span class="dd2-record-status">${escapeHtml(String(payment.status || 'pending').replaceAll('_', ' '))}</span>
          ${payment.offerReviewRequired ? '<p>Earlier-offer proof saved for review. This submission grants no provisional or paid access.</p>' : ''}
          <small>Submitted ${escapeHtml(manilaDate(payment.submittedAt, { includeTime: true }))} · ${escapeHtml(payment.method || '')}</small>
          ${payment.reviewReason ? `<p>${escapeHtml(payment.reviewReason)}</p>` : ''}
          ${payment.status === 'approved' && !refundedPaymentIds.has(payment.id)
            ? `<button class="dd2-button dd2-button-secondary" data-refund-payment="${escapeHtml(payment.id)}" type="button">Request eligible refund review</button>` : ''}
        </article>`).join('')}</div>
      ${refunds.length ? `<h3>Refund requests</h3><div class="dd2-record-list">${refunds.map((refund) => `
        <article class="dd2-record"><strong>Refund review</strong><span class="dd2-record-status">${escapeHtml(String(refund.status || 'pending').replaceAll('_', ' '))}</span><small>Submitted ${escapeHtml(manilaDate(refund.submittedAt, { includeTime: true }))}</small><p>${escapeHtml(refund.calculationNote || 'Awaiting review.')}</p></article>`).join('')}</div>` : ''}
      <div id="dd2-refund-host"></div>`;
  }

  function openRefundForm(paymentRequestId) {
    const host = document.getElementById('dd2-refund-host');
    if (!host) return;
    host.innerHTML = `
      <form class="dd2-payment-panel dd2-form" id="dd2-refund-form">
        <h3>Request refund review</h3>
        <p>Eligible requests must be filed within seven calendar days of the first provisional or paid access start. The server calculates the unused-time amount and an administrator confirms any payment.</p>
        <input id="dd2-refund-payment-id" type="hidden" value="${escapeHtml(paymentRequestId)}">
        <label class="dd2-label">Reason
          <textarea class="dd2-field" id="dd2-refund-reason" minlength="10" maxlength="2000" required></textarea>
        </label>
        <div class="dd2-status" id="dd2-refund-status" role="status" aria-live="polite"></div>
        <button class="dd2-button dd2-button-primary" id="dd2-refund-submit" type="submit">Submit refund request</button>
      </form>`;
    document.getElementById('dd2-refund-form')?.addEventListener('submit', submitRefundRequest);
    document.getElementById('dd2-refund-reason')?.focus();
  }

  async function submitRefundRequest(event) {
    event.preventDefault();
    const submit = document.getElementById('dd2-refund-submit');
    const payload = {
      paymentRequestId: document.getElementById('dd2-refund-payment-id').value,
      reason: document.getElementById('dd2-refund-reason').value.trim(),
    };
    submit.disabled = true;
    setStatus('dd2-refund-status', 'Submitting for review…');
    try {
      const result = await nativeWorkerRequest('/refunds/submit', {
        body: payload, submissionView: 'refund', submissionDraft: payload,
      });
      setStatus('dd2-refund-status', result.message || 'Refund request received.', 'success');
      await loadBillingAndAccess();
    } catch (error) {
      setStatus('dd2-refund-status', error.message || 'The refund request could not be submitted.', 'error');
      submit.disabled = false;
    }
  }

  async function loadBillingAndAccess() {
    if (!state.session?.access_token) return;
    try {
      const [accessPayload, billingPayload] = await Promise.all([
        nativeWorkerRequest('/access', { requestId: randomId(18) }),
        nativeWorkerRequest('/payments/status', { requestId: randomId(18) }),
      ]);
      const access = accessPayload.access || {};
      const accountAccess = document.getElementById('dd2-account-access');
      if (accountAccess) accountAccess.innerHTML = accessSummaryMarkup(access);
      const billingHost = document.getElementById('dd2-account-billing');
      if (billingHost) {
        billingHost.innerHTML = billingMarkup(billingPayload.billing || {});
        billingHost.querySelectorAll('[data-refund-payment]').forEach((button) => {
          button.addEventListener('click', () => openRefundForm(button.dataset.refundPayment));
        });
      }
    } catch (error) {
      const element = document.getElementById('dd2-account-access');
      if (element) element.innerHTML = `<p>${escapeHtml(error.message)}</p>`;
    }
  }

  async function submitPartnership(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const submit = document.getElementById('dd2-partnership-submit');
    const draft = {
      inquiryType: document.getElementById('dd2-partnership-type').value,
      contactName: document.getElementById('dd2-partnership-name').value.trim(),
      contactEmail: document.getElementById('dd2-partnership-email').value.trim(),
      organization: document.getElementById('dd2-partnership-organization').value.trim(),
      message: document.getElementById('dd2-partnership-message').value.trim(),
      consent: document.getElementById('dd2-partnership-consent').checked,
    };
    if (!requireSubmissionAuthentication('partnership', draft)) return;
    submit.disabled = true;
    setStatus('dd2-partnership-status', 'Sending securely…');
    try {
      const payload = await nativeWorkerRequest('/partnerships', {
        body: draft,
        submissionView: 'partnership',
        submissionDraft: draft,
      });
      form.reset();
      setStatus('dd2-partnership-status', payload.message, 'success');
    } catch (error) {
      setStatus('dd2-partnership-status', error.message, 'error');
      submit.disabled = false;
    }
  }

  async function submitAccount(event) {
    event.preventDefault();
    if (!state.client || !state.user) return;
    const school = normalizeSchoolInput(document.getElementById('dd2-account-school').value);
    const values = {
      displayName: document.getElementById('dd2-account-name').value.trim(),
      school,
      category: document.getElementById('dd2-account-year').value,
      professorLicense: document.getElementById('dd2-account-professor-license').value.trim(),
    };
    if (values.displayName.length < 2
      || values.school.schoolName.length < 2
      || !values.category
      || (values.category === 'professor' && values.professorLicense.length < 3)) {
      setStatus('dd2-account-status', 'Complete the required profile fields.', 'error');
      return;
    }
    setStatus('dd2-account-status', 'Saving…');
    try {
      await refreshLegalPolicy();
      const { error: profileError } = await state.client.rpc('complete_commercial_profile_onboarding', {
        p_display_name: values.displayName,
        p_law_school_id: values.school.schoolId,
        p_law_school_other: values.school.schoolOther,
        p_category: values.category,
        p_professor_license_number: values.professorLicense || null,
        p_terms_version: commercialLegal.termsVersion,
        p_privacy_version: commercialLegal.privacyVersion,
      });
      if (profileError) throw profileError;
      state.profile = {
        ...state.profile,
        display_name: values.displayName,
        enrollment_status: 'enrolled',
        school: values.school.schoolName,
        year_level: values.category,
        law_school_id: values.school.schoolId,
        law_school_other: values.school.schoolOther,
        commercial_category: values.category,
        commercial_onboarding_completed_at: new Date().toISOString(),
      };
      syncAuthUi();
      if (values.category === 'professor') {
        setStatus('dd2-account-status', 'Professor role saved. The Examination Room is ready from the main menu.', 'success');
      } else {
        setStatus('dd2-account-status', 'Docket preferences saved.', 'success');
      }
    } catch {
      setStatus('dd2-account-status', 'Docket preferences could not be saved. Please try again.', 'error');
    }
  }

  async function signOut() {
    if (!state.client) return;
    const { error } = await state.client.auth.signOut();
    if (error) {
      setStatus('dd2-account-status', 'Sign-out could not be completed. Please retry.', 'error');
      return;
    }
    state.session = null;
    state.user = null;
    state.profile = null;
    global.DueDiligencePrivateBeta?.clear?.();
    syncAuthUi();
    hideNativeView();
    closeEntry();
  }

  function bindNativeViewHandlers(view, viewSequence = state.nativeViewSequence) {
    document.getElementById('dd2-support-form')?.addEventListener('submit', submitSupport);
    document.getElementById('dd2-account-form')?.addEventListener('submit', submitAccount);
    document.getElementById('dd2-partnership-form')?.addEventListener('submit', submitPartnership);
    document.getElementById('dd2-logout')?.addEventListener('click', signOut);
    document.getElementById('dd2-account-signin')?.addEventListener('click', () => {
      hideNativeView();
      showEntry({ allowDismiss: true });
    });
    document.getElementById('dd2-support-signin')?.addEventListener('click', () => {
      requireSubmissionAuthentication('support');
    });
    document.getElementById('dd2-partnership-signin')?.addEventListener('click', () => {
      requireSubmissionAuthentication('partnership');
    });
    if (view === 'account') {
      const syncFields = () => {
        const professor = document.getElementById('dd2-account-professor-license');
        const professorWrap = document.getElementById('dd2-account-professor-wrap');
        const professorSelected = document.getElementById('dd2-account-year')?.value === 'professor';
        if (professorWrap) professorWrap.hidden = !professorSelected;
        if (professor) professor.required = professorSelected;
      };
      document.getElementById('dd2-account-year')?.addEventListener('change', syncFields);
      document.getElementById('dd2-account-photo-choose')?.addEventListener('click', () => {
        resetAccountProfilePhotoRemovalConfirmation();
        document.getElementById('dd2-account-photo-input')?.click();
      });
      document.getElementById('dd2-account-photo-input')?.addEventListener('change', uploadAccountProfilePhoto);
      document.getElementById('dd2-account-photo-remove')?.addEventListener('click', removeAccountProfilePhoto);
      syncFields();
      renderAccountProfilePhoto(
        global.DueDiligenceProfilePhoto?.current?.(state.user?.id) || profilePhotoFallback(),
      );
      loadAccountProfilePhoto({ force: true }).catch(() => {});
    }
    if (view === 'pricing') loadCommercialPricing(viewSequence);
    if (view === 'account' && state.user) loadBillingAndAccess();
    if (view === 'examination-room') {
      document.getElementById('dd2-professor-door')?.addEventListener('click', activateProfessorDoor);
      document.getElementById('dd2-professor-door-retry')?.addEventListener('click', () => checkProfessorDoor());
      checkProfessorDoor();
    }
  }

  function bindNavigation() {
    const signIn = document.getElementById('btn-signin');
    if (signIn) signIn.onclick = null;
    signIn?.addEventListener('click', () => (
      state.user ? renderNativeView('account') : showEntry({ allowDismiss: true })
    ));

    const feedback = document.getElementById('btn-open-feedback');
    feedback?.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      renderNativeView('support');
    }, true);

    document.querySelectorAll('a[href^="mailto:support@duediligence.ph"]').forEach((link) => {
      link.setAttribute('href', '#support');
      link.addEventListener('click', (event) => {
        event.preventDefault();
        renderNativeView('support');
      });
    });
    document.querySelectorAll('a[href^="mailto:premium@duediligence.ph"]').forEach((link) => {
      link.setAttribute('href', '#pricing');
      link.addEventListener('click', (event) => {
        event.preventDefault();
        renderNativeView('pricing');
      });
    });
    document.querySelectorAll('[data-dd2-view="partnership"]').forEach((element) => {
      element.addEventListener('click', (event) => {
        event.preventDefault();
        renderNativeView('partnership');
      });
    });
  }

  function handleAuthStateChange(event, session) {
    const previousUserId = state.user?.id || null;
    const nextUserId = session?.user?.id || null;
    if (previousUserId !== nextUserId) {
      state.profile = null;
      state.admin = null;
      state.welcomedUserId = null;
      state.userStatePromise = null;
      state.userStateUserId = null;
    }
    state.session = session || null;
    state.user = session?.user || null;
    if (session?.access_token) {
      safeSessionRemove(authAttemptStorageKey);
      resetGoogleSignIn();
    } else if (event === 'SIGNED_OUT') {
      state.privateBetaAllowed = config.features?.privateBetaGate !== true;
      global.DueDiligencePrivateBeta?.clear?.();
      resetGoogleSignIn();
    }
    syncAuthUi();
    const sessionChanged = dispatchSessionState(session, event);
    if (session && event === 'SIGNED_IN') {
      global.DueDiligenceAnalytics?.track('sign_in_completed');
      setTimeout(() => notifyOwnerOfSuccessfulSignIn(session), 0);
      const createdAt = new Date(session.user?.created_at || 0).getTime();
      if (createdAt && Date.now() - createdAt < 10 * 60 * 1000) {
        global.DueDiligenceAnalytics?.track('registration_completed');
      }
    }
    if (session && sessionChanged) {
      closeEntry();
      setTimeout(() => loadUserState(), 0);
    }
  }

  function recoverAuthSdk() {
    if (global.supabase?.createClient) return Promise.resolve(true);
    return new Promise((resolve) => {
      const script = document.createElement('script');
      let settled = false;
      const finish = (loaded) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        script.onload = null;
        script.onerror = null;
        script.remove();
        resolve(loaded && Boolean(global.supabase?.createClient));
      };
      const timeout = setTimeout(() => finish(false), 6_000);
      script.async = true;
      script.src = `/assets/vendor/supabase-2.49.8.umd.js?retry=auth-bootstrap-20260909-1&attempt=${Date.now()}-${++state.authSdkRetryCount}`;
      script.onload = () => finish(true);
      script.onerror = () => finish(false);
      try {
        document.head.appendChild(script);
      } catch {
        finish(false);
      }
    });
  }

  async function initializeAuth() {
    if (state.authInitialized) return true;
    if (!state.authInitializationPromise) {
      const pending = (async () => {
        // An early sign-in click must obey the same maintenance boundary as
        // ordinary startup. Only a missing SDK gets one same-origin request.
        await waitForMaintenanceAccess();
        if (!state.client && !await recoverAuthSdk()) {
          syncAuthUi();
          return false;
        }
        await initializeAuthClient();
        state.authInitialized = true;
        return true;
      })().catch(() => false);
      state.authInitializationPromise = pending;
      pending.then(() => {
        if (state.authInitializationPromise === pending) state.authInitializationPromise = null;
      });
    }
    let timeout;
    try {
      // Bound the UI wait, not the SDK operation: a late completion still owns
      // this one client, and a retry cannot duplicate its session read/listener.
      return await Promise.race([
        state.authInitializationPromise,
        new Promise((resolve) => { timeout = setTimeout(() => resolve(false), 8_000); }),
      ]);
    } finally {
      clearTimeout(timeout);
    }
  }

  async function initializeAuthClient() {
    if (!state.client) {
      const authStorage = global.DueDiligenceAuthSessionStorage?.prepare?.(config.supabase.url)
        || global.localStorage
        || global.sessionStorage;
      state.client = global.supabase.createClient(
        config.supabase.url,
        config.supabase.publishableKey,
        {
          auth: {
            flowType: 'pkce',
            persistSession: true,
            storage: authStorage,
            autoRefreshToken: true,
            detectSessionInUrl: true,
          },
        },
      );
    }
    const { data, error: sessionError } = await state.client.auth.getSession();
    state.session = sessionError ? null : data?.session || null;
    state.user = state.session?.user || null;
    syncAuthUi();
    dispatchSessionState(state.session, 'initial');
    if (state.user) closeEntry();
    if (state.session?.access_token) {
      safeSessionRemove(authAttemptStorageKey);
      resetGoogleSignIn();
      setTimeout(() => notifyOwnerOfSuccessfulSignIn(state.session), 0);
    } else if (new URLSearchParams(location.search).has('error')) {
      resetGoogleSignIn('Google sign-in was not completed. You can try again now.', 'error');
    }

    if (!state.authListenerRegistered) {
      state.client.auth.onAuthStateChange(handleAuthStateChange);
      state.authListenerRegistered = true;
    }

    if (state.user) await loadUserState();
    if (new URLSearchParams(location.search).has('auth')
        || new URLSearchParams(location.search).has('code')
        || new URLSearchParams(location.search).has('error')) {
      history.replaceState({}, '', `${location.pathname}${location.hash || ''}`);
    }
  }

  async function recoverAuthAfterNavigation() {
    if (!state.client) {
      resetGoogleSignIn();
      return;
    }
    try {
      const { data } = await state.client.auth.getSession();
      if (data?.session?.access_token) {
        state.session = data.session;
        state.user = data.session.user || null;
        safeSessionRemove(authAttemptStorageKey);
        resetGoogleSignIn();
        syncAuthUi();
        dispatchSessionState(data.session, 'navigation-recovery');
        await loadUserState();
        return;
      }
    } catch {
      // The retry control is restored below.
    }
    if (safeSessionRead(authAttemptStorageKey) || state.authInFlight) {
      safeSessionRemove(authAttemptStorageKey);
      resetGoogleSignIn('Google sign-in was not completed. You can try again now.', 'error');
    } else {
      resetGoogleSignIn();
    }
  }

  function handlePhase2SessionChange(event) {
    if (routineSessionRefreshReasons.has(event.detail?.reason)) return;
    state.examinationRoomDoorRequest += 1;
    if (state.nativeView === 'examination-room') checkProfessorDoor();
    renderHeaderAccountControl();
    if (event.detail?.authenticated === true) {
      loadAccountProfilePhoto({
        force: event.detail?.reason === 'SIGNED_IN',
        announce: state.nativeView === 'account',
      }).catch(() => {});
    }
  }

  function handleProfileCompleted() {
    if (state.nativeView === 'examination-room') checkProfessorDoor();
    state.userStatePromise = null;
    state.userStateUserId = null;
    if (state.user) {
      loadUserState().catch(() => {
        global.toast?.('Your completed profile could not be refreshed. Reload and try again.', 'warn');
      });
    }
  }

  async function requestGuestAccessStatus(headers) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6_000);
    try {
      const response = await fetch(`${config.workerUrl}/guest-access`, {
        method: 'POST',
        headers: {
          ...headers,
          ...(globalThis.DueDiligencePrivateBeta?.accessHeaders?.() || {}),
        },
        signal: controller.signal,
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.ok || !payload.access) {
        const error = new Error(
          payload?.error?.message || 'Guest access could not be checked.',
        );
        error.code = payload?.error?.code || 'GUEST_ACCESS_UNAVAILABLE';
        throw error;
      }
      return payload.access;
    } finally {
      clearTimeout(timeout);
    }
  }

  async function reconcileGuestAccess(options = {}) {
    const promptWhenExhausted = options.promptWhenExhausted === true;
    let access;
    try {
      if (state.session?.access_token) {
        try {
          access = await requestGuestAccessStatus({
            Authorization: `Bearer ${state.session.access_token}`,
          });
        } catch (error) {
          if (error?.code !== 'INVALID_SESSION') throw error;
          const refreshed = await refreshAuthenticatedSession();
          if (refreshed) {
            access = await requestGuestAccessStatus({
              Authorization: `Bearer ${refreshed.access_token}`,
            });
          } else {
            await clearInvalidLocalSession();
          }
          if (!access) {
            access = await requestGuestAccessStatus({
              'X-Guest-Device-ID': guestDeviceId(),
            });
          }
        }
      } else {
        access = await requestGuestAccessStatus({
          'X-Guest-Device-ID': guestDeviceId(),
        });
      }
    } catch {
      return { known: false, signedIn: Boolean(state.session?.access_token), exhausted: false };
    }

    if (access.signedIn) {
      state.guestUsage = null;
      syncAuthUi();
      return { known: true, signedIn: true, exhausted: false };
    }

    state.guestUsage = {
      remaining: Math.max(0, Math.min(config.guest.gradeLimit, Number(access.guest?.remaining) || 0)),
      completed: Math.max(0, Math.min(config.guest.gradeLimit, Number(access.guest?.completed) || 0)),
    };
    syncAuthUi();
    const exhausted = state.guestUsage.remaining === 0;
    if (exhausted && promptWhenExhausted) requireSignInForGuestLimit();
    return { known: true, signedIn: false, exhausted };
  }

  async function initialize() {
    if (state.initialized) return;
    state.initialized = true;
    injectShell();
    const examinationRoomMenu = document.getElementById('spa-examination-room');
    if (examinationRoomMenu) examinationRoomMenu.hidden = config.features?.examinationRoom !== true;
    const examinationRoomShortcut = document.getElementById('dd2-header-exam-button');
    if (examinationRoomShortcut) examinationRoomShortcut.hidden = config.features?.examinationRoom !== true;
    bindNavigation();
    document.getElementById('dd2-google-signin')?.addEventListener('click', signInWithGoogle);
    document.getElementById('dd2-entry-consent')?.addEventListener('submit', submitEntryConsent);
    document.getElementById('dd2-entry-consent-submit')?.addEventListener('click', submitEntryConsent);
    document.getElementById('dd2-guest-continue')?.addEventListener('click', continueGuestFromEntry);
    document.getElementById('dd2-entry-close')?.addEventListener('click', returnFromEntry);
    document.getElementById('dd2-entry-back')?.addEventListener('click', returnFromEntry);
    document.getElementById('dd2-entry-overlay')?.addEventListener('click', (event) => {
      if (event.target === event.currentTarget && event.currentTarget.dataset.dismissible === 'true') {
        closeEntry();
      }
    });
    document.getElementById('dd2-onboarding-form')?.addEventListener('submit', submitOnboarding);
    document.getElementById('dd2-year-level')?.addEventListener('change', updateEnrollmentFields);
    document.getElementById('dd2-onboarding-close')?.addEventListener('click', returnFromOnboarding);
    document.getElementById('dd2-onboarding-back')?.addEventListener('click', returnFromOnboarding);
    document.getElementById('dd2-native-close')?.addEventListener('click', () => closeNativeView('close-button'));
    document.getElementById('dd2-native-back')?.addEventListener('click', () => closeNativeView('back-button'));
    document.getElementById('dd2-native-view')?.addEventListener('click', (event) => {
      if (event.target === event.currentTarget && state.nativeView) closeNativeView('backdrop');
    });
    document.getElementById('dd2-reminder-continue')?.addEventListener('click', continueFromGuestReminder);
    document.getElementById('dd2-reminder-close')?.addEventListener('click', continueFromGuestReminder);
    document.getElementById('dd2-reminder-back')?.addEventListener('click', continueFromGuestReminder);
    document.getElementById('dd2-reminder-signin')?.addEventListener('click', () => {
      setOverlay(false, 'dd2-guest-reminder');
      state.reminderResolve?.(false);
      state.reminderResolve = null;
      showEntry();
    });
    document.addEventListener('click', (event) => {
      const button = event.target.closest?.('[data-dd2-view]');
      if (button) {
        event.preventDefault();
        global.DueDiligenceQuorumFirstShell?.closeMenu?.();
        renderNativeView(button.dataset.dd2View);
      }
    });
    document.addEventListener('keydown', (event) => {
      trapOverlayFocus(event);
      const entryOverlay = document.getElementById('dd2-entry-overlay');
      if (event.key === 'Escape'
          && entryOverlay?.getAttribute('aria-hidden') === 'false') {
        event.preventDefault();
        returnFromEntry();
        return;
      }
      if (event.key === 'Escape' && state.nativeView) {
        event.preventDefault();
        closeNativeView('escape');
        return;
      }
      if (event.key === 'Escape'
          && document.getElementById('dd2-onboarding-overlay')?.getAttribute('aria-hidden') === 'false') {
        event.preventDefault();
        if (!state.onboardingRequired) returnFromOnboarding();
        return;
      }
      if (event.key === 'Escape'
          && document.getElementById('dd2-guest-reminder')?.getAttribute('aria-hidden') === 'false') {
        event.preventDefault();
        continueFromGuestReminder();
      }
    });
    global.addEventListener('popstate', (event) => {
      syncEntryWithHistoryRoute();
      const actionOverlayHandled = syncNativeViewWithHash({ reason: 'browser-back' });
      if (actionOverlayHandled && event) {
        try {
          Object.defineProperty(event, 'dueDiligenceActionOverlayHandled', {
            configurable: true,
            value: true,
          });
        } catch {
          event.dueDiligenceActionOverlayHandled = true;
        }
      }
    });
    global.addEventListener('hashchange', () => syncNativeViewWithHash({ reason: 'route-change' }));
    global.addEventListener('pageshow', recoverAuthAfterNavigation);
    global.addEventListener('duediligence:profile-photo', (event) => {
      const detailUserId = String(event.detail?.userId || '');
      const activeUserId = String(state.user?.id || '');
      renderAccountProfilePhoto(
        detailUserId && detailUserId === activeUserId && event.detail?.profile
          ? event.detail.profile
          : global.DueDiligenceProfilePhoto?.current?.(activeUserId) || profilePhotoFallback(),
      );
    });
    global.addEventListener('duediligence:session', handlePhase2SessionChange);
    global.addEventListener('duediligence:profile-completed', handleProfileCompleted);
    global.addEventListener('online', () => {
      if (state.nativeView === 'examination-room') checkProfessorDoor();
    });
    global.addEventListener('duediligence:private-beta-access', (event) => {
      state.privateBetaAllowed = config.features?.privateBetaGate !== true
        || event.detail?.allowed === true;
      if (!state.privateBetaAllowed) {
        setOverlay(false, 'dd2-onboarding-overlay');
        return;
      }
      if (state.user) {
        loadUserState().catch(() => {
          global.toast?.('Your profile could not be loaded. Refresh and try again.', 'warn');
        });
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible'
          && state.authInFlight
          && Date.now() - state.authStartedAt > 1_000) {
        recoverAuthAfterNavigation();
      }
    });
    try {
      await waitForMaintenanceAccess();
      await initializeAuth();
    } finally {
      resolveAuthReady?.();
      resolveAuthReady = null;
    }
    syncNativeViewWithHash();
    if (!state.user) syncAuthUi();
  }

  async function beforeGrade() {
    if (state.session?.access_token && state.user) return true;
    const questionId = typeof currentSubj !== 'undefined'
      && typeof currentIdx !== 'undefined'
      && typeof BAR_QUESTIONS !== 'undefined'
      ? BAR_QUESTIONS?.[currentSubj]?.[currentIdx]?.id || ''
      : '';
    requireSubmissionAuthentication('grade', { questionId });
    return false;
  }

  function gradingHeaders() {
    if (state.session?.access_token) {
      return {
        Authorization: `Bearer ${state.session.access_token}`,
        ...(global.DueDiligencePrivateBeta?.accessHeaders?.() || {}),
      };
    }
    return {
      'X-Request-ID': randomId(18),
      ...(global.DueDiligencePrivateBeta?.accessHeaders?.() || {}),
    };
  }

  function afterGrade(access) {
    if (access?.signedIn || !access?.guest) return;
    state.guestUsage = {
      remaining: Number(access.guest.remaining) || 0,
      completed: Number(access.guest.completed) || 0,
    };
    syncAuthUi();
    if (state.guestUsage.remaining === 2) global.toast?.('2 guest grades remaining.', 'ok');
    if (state.guestUsage.remaining === 1) global.toast?.('1 guest grade remaining.', 'warn');
    if (state.guestUsage.remaining === 0) {
      setTimeout(requireSignInForGuestLimit, 900);
    }
  }

  function handleGradeError(error) {
    if (!['GUEST_LIMIT_REACHED', 'AUTHENTICATION_REQUIRED', 'INVALID_SESSION'].includes(error?.code)) {
      return false;
    }
    if (typeof examStage !== 'undefined') examStage = 'answering';
    global.closeModal?.('checking-modal', { restoreFocus: false });
    if (error?.code === 'GUEST_LIMIT_REACHED') requireSignInForGuestLimit();
    else handleSubmissionUnauthorized(
      'grade',
      {
        questionId: typeof currentSubj !== 'undefined' && typeof currentIdx !== 'undefined'
          && typeof BAR_QUESTIONS !== 'undefined'
          ? BAR_QUESTIONS?.[currentSubj]?.[currentIdx]?.id || ''
          : '',
      },
      { attemptRefresh: error?.authRetryExhausted !== true },
    );
    return true;
  }

  global.DueDiligencePhase2 = Object.freeze({
    initialize,
    beforeGrade,
    gradingHeaders,
    afterGrade,
    handleGradeError,
    openView: renderNativeView,
    openSignIn: showEntry,
    beginGoogleSignIn: signInWithGoogle,
    acceptCurrentTerms: recordCurrentTermsAcceptance,
    openOnboarding,
    requireSubmissionAuthentication,
    handleSubmissionUnauthorized,
    refreshSession: refreshAuthenticatedSession,
    whenAuthReady: () => authReady,
    getSession: () => state.session,
    formatSchoolName,
    config,
  });

  global.beginOnboardingSignIn = () => {
    global.closeModal?.('signin-prompt-modal', { restoreFocus: false });
    showEntry();
  };
  global.mockAuth = (provider) => {
    if (provider === 'Google') signInWithGoogle();
    else global.toast?.(`${provider} sign-in is not available. Continue with Google.`, 'warn');
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize, { once: true });
  } else {
    initialize();
  }
})(window);
