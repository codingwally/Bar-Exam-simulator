(function dueDiligenceFeatureLoader(global) {
  'use strict';

  const loadedScripts = new Map();
  const loadedStyles = new Map();
  const featurePromises = new Map();
  const prefetchedAssets = new Set();
  const STYLE_ATTEMPT_TIMEOUT_MS = 10000;
  let styleRetrySequence = 0;

  const manifests = Object.freeze({
    quorum: Object.freeze({
      styles: [
        'assets/lex-forum.css?v=profile-photo-release2-20260827-1&baseline=public-reliability-20260827-1&profile=chambers-20260827-1&collapse=home-read-more-20260828-1&display=home-readable-20260910-1',
        'assets/pedro.css?v=pedro-release2-20260827-1',
      ],
      scripts: [
        'assets/pedro.js?v=pedro-release2-20260827-1',
        'assets/lex-forum.js?v=profile-photo-release2-20260827-1&baseline=public-reliability-20260827-1&profile=chambers-20260827-1&cta=home-subscription-20260828-2&collapse=home-read-more-20260828-1&entry=astra-forecast-cancel-20260907-r1&display=home-readable-20260910-1&announcement=20261229-1',
      ],
    }),
    examinations: Object.freeze({
      styles: [
        'assets/examinations.css?v=public-reliability-20260827-1&results=history-20260828-1&totals=simulation-cumulative-score-20260906-r1&answers=simulation-submitted-answer-20260906-r1&syllabus=question-coaching-20260909-1&readability=results-reliability-20260909-1',
        'assets/study-workspace.css?v=master-experience-20260813-1&release=subject-matter-gil-fixes-20260817-4&feedback=offline-save-20260827-1',
      ],
      scripts: [
        'assets/study-workspace.js?v=syllabus-reveal-p0-20260826-2&feedback=offline-save-20260827-1',
        'assets/examinations.js?v=pedro-release2-20260827-1&baseline=public-reliability-20260827-1&hotfix=ian-provisional-reveal-20260828-1&recovery=subject-review-timeout-20260828-1&results=history-20260828-1&simulation=simulation-timer-review-20260906-r2&totals=simulation-cumulative-score-20260906-r1&answers=simulation-submitted-answer-20260906-r1&access=astra-simulator-access-20260907-r1&source=astra-simulator-source-20260908-r1&syllabus=question-coaching-20260909-1&readability=results-reliability-20260909-1&bar-ui=remove-private-upload-20261005-1&bar-isolation=20261005-1&identity=result-attempt-20261024-1',
      ],
    }),
    content: Object.freeze({
      styles: [
        'assets/duediligence-2026.css?v=public-reliability-20260827-1',
        'assets/study-workspace.css?v=master-experience-20260813-1&release=subject-matter-gil-fixes-20260817-4&feedback=offline-save-20260827-1',
      ],
      scripts: [
        'assets/study-workspace.js?v=syllabus-reveal-p0-20260826-2&feedback=offline-save-20260827-1',
        'assets/duediligence-2026.js?v=pedro-release2-20260827-1&baseline=public-reliability-20260827-1',
      ],
    }),
    forecast: Object.freeze({
      styles: [
        'assets/bar-forecast.css?v=access-flow-20260902-1&durable=astra-forecast-durable-20260907-r1&editor=astra-forecast-multiline-20260908-r1',
      ],
      scripts: [
        'assets/bar-forecast.js?v=access-flow-20260902-1&unlimited=feature-access-20260902-1&loop=astra-20260907-1&durable=astra-forecast-durable-20260907-r1&entry=astra-forecast-cancel-20260907-r1&poll=astra-forecast-read-wait-20260907-r1&pdf=astra-browser-pdf-20260908-r1&editor=astra-forecast-multiline-20260908-r1&analytics=astra-analytics-browser-20260908-r1&counts=astra-analytics-count-copy-20260908-r1',
      ],
    }),
  });

  const featureGroups = Object.freeze({
    quorum: 'quorum',
    'subject-matter': 'examinations',
    'bar-feels': 'examinations',
    'bar-easy': 'content',
    'bar-forecast': 'forecast',
    verdict: 'content',
    'chair-cases': 'content',
    doctrines: 'content',
    'anchor-cases': 'content',
  });

  const protectedFeatureRoutes = Object.freeze({
    'subject-matter': '#subject-matter',
    'bar-feels': '#bar-feels',
    'bar-easy': '#bar-easy',
    verdict: '#verdict',
    doctrines: '#doctrines',
  });

  const protectedPageRoutes = Object.freeze({
    mock: '#mock-bar',
    'mock-bar': '#mock-bar',
    midterms: '#subject-matter',
    'subject-matter': '#subject-matter',
    'bar-feels': '#bar-feels',
    'bar-easy': '#bar-easy',
    doctrines: '#doctrines',
    verdict: '#verdict',
  });

  function hasResolvedAllowedAccess(access) {
    const unresolvedProfile = access?.basis === 'profile_required'
      || (access?.commercialLaunchEnabled === true && access?.profileCompleted === false);
    return access?.allowed === true
      && access?.termsRequired !== true
      && access?.reauthenticationRequired !== true
      && !unresolvedProfile;
  }

  function hasResolvedUnlimitedAccess(access) {
    const role = String(access?.role || '').trim().toLowerCase();
    const basis = String(access?.basis || '').trim().toLowerCase();
    const administrator = ['admin', 'founder_admin', 'super_admin'].includes(role)
      || ['admin', 'founder_admin', 'super_admin'].includes(basis);
    const unresolvedProfile = access?.basis === 'profile_required'
      || (access?.commercialLaunchEnabled === true && access?.profileCompleted === false);
    if (administrator) {
      return access?.termsRequired !== true
        && access?.reauthenticationRequired !== true
        && !unresolvedProfile;
    }
    return hasResolvedAllowedAccess(access) && access?.unlimited === true;
  }

  async function ensureProtectedAccess(routeHash) {
    const phase4 = global.DueDiligencePhase4;
    if (!routeHash) return true;
    if (typeof phase4?.ensureProtectedAccess !== 'function') {
      global.toast?.('Access verification is still loading. Please try again.', 'warn');
      return false;
    }
    if (hasResolvedAllowedAccess(phase4.getAccess?.())) return true;
    try {
      return await phase4.ensureProtectedAccess(routeHash);
    } catch (error) {
      global.toast?.(error?.message || 'Your access could not be verified.', 'warn');
      return false;
    }
  }

  async function ensureUnlimitedFeatureAccess(routeHash, options = {}) {
    const phase4 = global.DueDiligencePhase4;
    if (!routeHash) return true;
    if (typeof phase4?.ensureUnlimitedFeatureAccess !== 'function') {
      global.toast?.('Access verification is still loading. Please try again.', 'warn');
      return false;
    }
    if (hasResolvedUnlimitedAccess(phase4.getAccess?.())) return true;
    try {
      return await phase4.ensureUnlimitedFeatureAccess(routeHash, options);
    } catch (error) {
      global.toast?.(error?.message || 'Your access could not be verified.', 'warn');
      return false;
    }
  }

  function ensureFeatureAccess(feature, routeHash, options = {}) {
    if (feature === 'bar-feels' || routeHash === '#bar-feels') {
      return ensureUnlimitedFeatureAccess(routeHash, {
        featureId: 'bar-feels',
        focusOrigin: options.focusOrigin || document.activeElement,
      });
    }
    return ensureProtectedAccess(routeHash);
  }

  function loadStyle(href) {
    if (loadedStyles.has(href)) return loadedStyles.get(href);
    const existing = [...document.styleSheets]
      .map((sheet) => sheet.href || '')
      .some((value) => value && new URL(value, location.href).href === new URL(href, location.href).href);
    if (existing) {
      const ready = Promise.resolve();
      loadedStyles.set(href, ready);
      return ready;
    }
    // Register the shared promise before starting either attempt. Only styles
    // are retried: retrying a script could execute feature initialization twice.
    const pending = Promise.resolve().then(async () => {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        let requestHref = href;
        if (attempt > 0) {
          const retryUrl = new URL(href, location.href);
          retryUrl.searchParams.set('_dd_style_retry', `${Date.now()}-${++styleRetrySequence}`);
          requestHref = retryUrl.href;
        }
        try {
          await new Promise((resolve, reject) => {
            const link = document.createElement('link');
            let settled = false;
            let timer = null;
            const finish = (error) => {
              if (settled) return;
              settled = true;
              global.clearTimeout(timer);
              link.removeEventListener('load', onLoad);
              link.removeEventListener('error', onError);
              if (error) {
                link.remove();
                reject(error);
              } else {
                resolve();
              }
            };
            const onLoad = () => finish();
            const onError = () => finish(new Error('Stylesheet request failed.'));
            link.rel = 'stylesheet';
            link.href = requestHref;
            link.dataset.ddFeatureAsset = 'style';
            link.addEventListener('load', onLoad, { once: true });
            link.addEventListener('error', onError, { once: true });
            timer = global.setTimeout(
              () => finish(new Error('Stylesheet request timed out.')),
              STYLE_ATTEMPT_TIMEOUT_MS,
            );
            try {
              document.head.append(link);
            } catch (error) {
              finish(error);
            }
          });
          return;
        } catch (cause) {
          if (attempt === 0) continue;
          const error = new Error('This page could not finish loading. Please try again.');
          error.asset = href;
          error.cause = cause;
          throw error;
        }
      }
    }).catch((error) => {
      if (loadedStyles.get(href) === pending) loadedStyles.delete(href);
      throw error;
    });
    loadedStyles.set(href, pending);
    return pending;
  }

  function loadScript(src) {
    if (loadedScripts.has(src)) return loadedScripts.get(src);
    const pending = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.async = false;
      script.dataset.ddFeatureAsset = 'script';
      script.addEventListener('load', resolve, { once: true });
      script.addEventListener('error', () => {
        if (loadedScripts.get(src) === pending) loadedScripts.delete(src);
        script.remove();
        reject(new Error(`Unable to load ${src}`));
      }, { once: true });
      document.body.append(script);
    });
    loadedScripts.set(src, pending);
    return pending;
  }

  function prefetchAsset(url, as) {
    const absolute = new URL(url, location.href).href;
    if (prefetchedAssets.has(absolute)) return;
    prefetchedAssets.add(absolute);
    const link = document.createElement('link');
    link.rel = 'prefetch';
    link.as = as;
    link.href = url;
    link.dataset.ddFeaturePrefetch = as;
    link.addEventListener('error', () => prefetchedAssets.delete(absolute), { once: true });
    document.head.append(link);
  }

  function prefetchGroup(group) {
    const manifest = manifests[group];
    if (!manifest || featurePromises.has(group)) return;
    manifest.styles.forEach((href) => prefetchAsset(href, 'style'));
    manifest.scripts.forEach((src) => prefetchAsset(src, 'script'));
  }

  function scheduleSignedInPrefetch() {
    const run = async () => {
      try {
        await global.DueDiligencePhase2?.whenAuthReady?.();
        if (!global.DueDiligencePhase2?.getSession?.()?.access_token) return;
        prefetchGroup('content');
        global.setTimeout(() => prefetchGroup('examinations'), 800);
      } catch {
        // Prefetching is opportunistic and must never block navigation.
      }
    };
    const schedule = () => {
      if (typeof global.requestIdleCallback === 'function') {
        global.requestIdleCallback(run, { timeout: 2500 });
      } else {
        global.setTimeout(run, 1200);
      }
    };
    if (document.readyState === 'complete') schedule();
    else global.addEventListener('load', schedule, { once: true });
  }

  async function loadGroup(group) {
    if (!manifests[group]) return;
    if (featurePromises.has(group)) return featurePromises.get(group);
    const pending = (async () => {
      await Promise.all(manifests[group].styles.map(loadStyle));
      for (const script of manifests[group].scripts) await loadScript(script);
    })();
    featurePromises.set(group, pending);
    try {
      await pending;
    } catch (error) {
      featurePromises.delete(group);
      throw error;
    }
  }

  async function loadForFeature(feature, options = {}) {
    const routeHash = protectedFeatureRoutes[feature];
    if (routeHash && options.skipAccessCheck !== true) {
      const allowed = await ensureFeatureAccess(feature, routeHash, options);
      if (!allowed) return false;
    }
    await loadGroup(featureGroups[feature] || feature);
    return true;
  }

  function deferredFunction(feature, globalName) {
    return async (...args) => {
      const placeholder = global[globalName];
      if (!await loadForFeature(feature)) return null;
      const implementation = global[globalName];
      if (typeof implementation !== 'function' || implementation === placeholder) {
        throw new Error('This feature could not be opened. Please refresh and try again.');
      }
      return implementation(...args);
    };
  }

  function installPageRouterGuard() {
    const originalShowPage = global.showPage;
    if (typeof originalShowPage !== 'function' || originalShowPage.__ddAccessGuarded === true) return;

    const guardedShowPage = function guardedShowPage(page, element, options = {}) {
      const pageName = String(page || '').trim().toLowerCase();
      const routeHash = protectedPageRoutes[pageName];
      if (!routeHash || options?.accessVerified === true) {
        return originalShowPage.call(this, page, element, options);
      }

      const access = global.DueDiligencePhase4?.getAccess?.();
      const accessReady = pageName === 'bar-feels'
        ? hasResolvedUnlimitedAccess(access)
        : hasResolvedAllowedAccess(access);
      if (accessReady) {
        return originalShowPage.call(this, page, element, {
          ...options,
          accessVerified: true,
        });
      }

      ensureFeatureAccess(pageName, routeHash, { focusOrigin: element }).then((allowed) => {
        if (!allowed) return;
        originalShowPage.call(global, page, element, {
          ...options,
          accessVerified: true,
        });
      }).catch((error) => {
        global.DueDiligencePublicNavigation?.reportError?.(
          error?.message || 'This page could not be opened. Please try again.',
          () => guardedShowPage(page, element, options),
        );
      });
      return false;
    };

    Object.defineProperty(guardedShowPage, '__ddAccessGuarded', {
      value: true,
      configurable: false,
      enumerable: false,
      writable: false,
    });
    global.showPage = guardedShowPage;
  }

  global.DueDiligenceFeatureLoader = Object.freeze({ loadForFeature, loadGroup });
  global.openBarEasy = deferredFunction('bar-easy', 'openBarEasy');
  global.openBarForecast = deferredFunction('bar-forecast', 'openBarForecast');
  global.openChairCases = deferredFunction('chair-cases', 'openChairCases');
  global.openDoctrines = deferredFunction('doctrines', 'openDoctrines');
  global.openAnchorCases = deferredFunction('anchor-cases', 'openAnchorCases');
  global.DueDiligenceQuorum = Object.freeze({
    open: async (...args) => {
      const placeholder = global.DueDiligenceQuorum;
      if (!await loadForFeature('quorum', { skipAccessCheck: true })) return null;
      if (global.DueDiligenceQuorum === placeholder) throw new Error('Home could not be opened.');
      return global.DueDiligenceQuorum.open(...args);
    },
  });
  global.DueDiligenceExaminations = Object.freeze({
    openPerSubject: async (...args) => {
      const placeholder = global.DueDiligenceExaminations;
      if (!await loadForFeature('subject-matter')) return null;
      if (global.DueDiligenceExaminations === placeholder) throw new Error('Syllabus-Based Review could not be opened.');
      return global.DueDiligenceExaminations.openPerSubject(...args);
    },
    openBarFeels: async (...args) => {
      const placeholder = global.DueDiligenceExaminations;
      if (!await loadForFeature('bar-feels')) return null;
      if (global.DueDiligenceExaminations === placeholder) throw new Error('Bar Exam Simulation could not be opened.');
      return global.DueDiligenceExaminations.openBarFeels(...args);
    },
  });

  installPageRouterGuard();
  scheduleSignedInPrefetch();
}(window));
