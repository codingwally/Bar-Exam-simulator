import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { sanitizePublicPricingSnapshot } from '../worker/pricing-core.mjs';

const read = (path, encoding = 'utf8') => readFile(new URL(`../${path}`, import.meta.url), encoding);
const [
  index,
  renderer,
  experience,
  phase2Css,
  pricingCss,
  schedule,
  payment,
  pagesBuilder,
  pagesTest,
  serviceWorker,
  workerIndex,
  pricingCore,
  accessCore,
  qr,
] = await Promise.all([
  read('index.html'),
  read('assets/pricing-renderer.js'),
  read('assets/phase2-experience.js'),
  read('assets/phase2.css'),
  read('assets/pricing-renderer.css'),
  read('supabase/migrations/20260831100000_september_pricing_cutover.sql'),
  read('supabase/migrations/20260831101000_proof_only_payment_evidence.sql'),
  read('scripts/build-pages-artifact.mjs'),
  read('scripts/test-pages-artifact.mjs'),
  read('service-worker.js'),
  read('worker/index.mjs'),
  read('worker/pricing-core.mjs'),
  read('worker/access-core.mjs'),
  read('assets/payments/bpi-instapay-199-qr.png', null),
]);

const features = [
  'Quick Drills & Doctrine Review',
  'Syllabus-Based Review',
  'Bar Question Practice',
  'Bar Exam Simulation',
  'Pedro — Private AI Study Assistant',
  'ALAC Grading, Model Answers & Legal Sources',
  'Saved Progress, Personal Analytics & PDF Exports',
  'Study Room Beta — Join Open Live Rooms',
];
for (const feature of features) assert.ok(schedule.includes(`'${feature}'`), `Missing ${feature}`);
assert.doesNotMatch(schedule.slice(schedule.indexOf("'Regular Subscription'")), /2026 Bar Forecast/u);
assert.match(schedule, /'Regular Subscription'[\s\S]*19900[\s\S]*30[\s\S]*'rolling_days'/u);

for (const copy of [
  'Everything included',
  'days from payment',
  'Manual verification required.',
  'BPI InstaPay',
  'Pay exactly ₱',
  'DUE DILIGENCE',
  'PHP ',
  'Transfer fees may apply',
]) assert.ok(renderer.includes(copy), `Approved renderer copy missing: ${copy}`);
assert.match(
  experience,
  /Regular Subscription · \$\{formatPhp\(regularPlan\.priceCentavos\)\} · \$\{regularPlan\.durationDays\} Days/u,
);

const MockElement = class {};
const rendererSandbox = { window: {}, Element: MockElement };
runInNewContext(renderer, rendererSandbox);
const normalizePricing = rendererSandbox.window.DueDiligencePricingRenderer.normalizeConfig;
const normalizedLegacyQr = normalizePricing({
  paymentMethods: [{
    channelCode: 'bpi_instapay',
    label: 'BPI InstaPay',
    qrUrl: '/pricing/legacy-149-qr.png',
    qrAmountMode: 'exact',
    qrAmountCentavos: 14_900,
    enabled: true,
    visible: true,
  }],
});
assert.equal(normalizedLegacyQr.paymentMethods[0].qrUrl, '/pricing/legacy-149-qr.png');
const rejectedArbitraryQr = normalizePricing({
  paymentMethods: [{
    channelCode: 'untrusted_qr',
    label: 'Untrusted QR',
    qrUrl: '/pricing/not-an-approved-payment-qr.png',
  }],
});
assert.equal(rejectedArbitraryQr.paymentMethods[0].qrUrl, null);

assert.match(renderer, /channelCode === 'bpi_instapay'[\s\S]*qrUrl === '\/assets\/payments\/bpi-instapay-199-qr\.png'[\s\S]*qrAmountMode === 'exact'/u);
assert.match(renderer, /data-payment-method-version-id=/u);
assert.match(experience, /method\.qrAsset\?\.assetId/u, 'Uploaded QR must remain accepted by checkout logic.');
// A founder-uploaded, verified QR must render in the regular ₱199 checkout.
const uploadedAssetId = '0d15b0d7-f342-4141-8aea-14d342b6edb1';
const uploadedHost = new MockElement();
const uploadedQrUrl = `https://duediligence-api.wallyesteban1993.workers.dev/pricing/assets/${uploadedAssetId}`;
rendererSandbox.window.DueDiligencePricingRenderer.render(uploadedHost, {
  plans: [{
    planCode: 'bar_access_30d', name: 'Regular Subscription', priceCentavos: 19900,
    durationDays: 30, entitlementMode: 'rolling_days', visible: true,
    checkoutEnabled: true, checkoutOpen: true, displayOpen: true,
  }],
  paymentMethods: [{
    versionId: 'dc45a274-4c3e-4e61-a3ab-990bc8f567f6',
    planCode: 'bar_access_30d', channelCode: 'bpi_instapay', label: 'BPI InstaPay',
    qrUrl: `/pricing/assets/${uploadedAssetId}`, qrAsset: {assetId: uploadedAssetId},
    qrAmountMode: 'exact', qrAmountCentavos: 19900, enabled: true, visible: true,
  }],
}, {mode: 'public', serverNow: '2026-11-06T04:00:00.000Z', assetUrl: (method) =>
  `https://duediligence-api.wallyesteban1993.workers.dev${method.qrUrl}`});
assert.match(uploadedHost.innerHTML, /dd-pricing-regular/u);
assert.ok(uploadedHost.innerHTML.includes(`src="${uploadedQrUrl}"`), 'Uploaded QR must load from the Worker origin.');

const paymentQrVersion = '84959f96cfa8cbe9';
const publishedQrPath = '/assets/payments/bpi-instapay-199-qr.png';
const publishedQr = `${publishedQrPath}?payment-qr=${paymentQrVersion}`;
const staticHost = new MockElement();
rendererSandbox.window.DueDiligencePricingRenderer.render(staticHost, {
  plans: [{
    planCode: 'bar_access_30d', name: 'Regular Subscription', priceCentavos: 19900,
    durationDays: 30, entitlementMode: 'rolling_days', visible: true,
    checkoutEnabled: true, checkoutOpen: true, displayOpen: true,
  }],
  paymentMethods: [{
    versionId: 'dc45a274-4c3e-4e61-a3ab-990bc8f567f6',
    planCode: 'bar_access_30d', channelCode: 'bpi_instapay', label: 'BPI InstaPay',
    qrUrl: publishedQrPath, qrAmountMode: 'exact', qrAmountCentavos: 19900,
    enabled: true, visible: true,
  }],
}, {mode: 'public', serverNow: '2026-11-06T04:00:00.000Z'});
assert.ok(staticHost.innerHTML.includes(`src="${publishedQr}"`), 'Published static checkout must use a fresh QR URL.');
assert.ok(experience.includes("qrUrl === '" + publishedQrPath + "' ? qrUrl + '?payment-qr=" + paymentQrVersion + "' : qrUrl"),
  'Legacy checkout QR must use the same versioned static image without altering uploaded-asset URLs.');
assert.ok(index.includes('assets/pricing-renderer.js?v=regular-checkout-r2&amp;payment-qr=' + paymentQrVersion),
  'Fresh checkout renderer must bypass prior JS caches.');
assert.ok(index.includes('navigation=native-close-20261023-1&amp;payment-qr=' + paymentQrVersion),
  'Fresh checkout controller must bypass prior JS caches.');
assert.equal(serviceWorker.includes('payment-qr=' + paymentQrVersion), false,
  'Do not cache the updated checkout scripts under the old offline-shell revision.');


assert.doesNotMatch(renderer, /Gilmar|GILMAR/u);

const embedded = experience.slice(
  experience.indexOf('if (embedded) {'),
  experience.indexOf('const methodOptions =', experience.indexOf('if (embedded) {')),
);
assert.equal((embedded.match(/<input\b/gu) || []).length, 1, 'Regular checkout must expose one customer input.');
assert.match(embedded, /id="dd2-payment-proof" type="file"[^>]*required/u);
assert.doesNotMatch(embedded, /type="date"|Transaction reference|dd2-payment-reference|dd2-payment-note/u);
assert.match(embedded, /id="dd2-payment-submit" type="submit" disabled/u);
const legacyProofOnly = experience.slice(
  experience.indexOf('const methodOptions ='),
  experience.indexOf('host.scrollIntoView', experience.indexOf('const methodOptions =')),
);
assert.equal((legacyProofOnly.match(/<input\b/gu) || []).length, 1, 'Legacy checkout must expose one customer input.');
assert.match(legacyProofOnly, /id="dd2-payment-proof" type="file"[^>]*required/u);
assert.doesNotMatch(legacyProofOnly, /type="date"|Payment date|Transaction reference|dd2-payment-reference|dd2-payment-note|<textarea\b/u);
assert.match(legacyProofOnly, /id="dd2-payment-submit" type="submit" disabled/u);
assert.doesNotMatch(experience, /form\.set\('paymentDate'|form\.set\('transactionReference'|form\.set\('note'/u);
assert.match(experience, /state\.paymentQrReady !== true/u);
const legacyQrGate = experience.slice(
  experience.indexOf('host.scrollIntoView'),
  experience.indexOf('function attachCommercialProofDropzone'),
);
assert.match(legacyQrGate, /document\.getElementById\('dd2-payment-qr'\)[\s\S]*pricingCheckoutSafety\?\.imageReady\(qrImage\)/u);
assert.match(legacyQrGate, /state\.paymentQrReady = false;[\s\S]*addEventListener\('load', markQrReady[\s\S]*addEventListener\('error'/u);
assert.match(experience, /captureProof\([\s\S]*reconcileProof\(/u);
assert.match(experience, /Pricing changed\. Select the payment proof again/u);
assert.match(experience, /scheduleOneShotRefresh\([\s\S]*onPayload:[\s\S]*loadCommercialPricing\(viewSequence, \{ plansPayload: payload \}\)/u);
assert.match(experience, /onError:[\s\S]*Payment is paused while the current plan is rechecked/u);
assert.doesNotMatch(experience, /incomingRevision[\s\S]*=== currentRevision/u);
assert.match(experience, /if \(!pricingCheckoutSafety\)[\s\S]*Secure payment controls are unavailable/u);
const legacyRefreshContinuity = experience.slice(
  experience.indexOf('if (hadLegacyPaymentForm) {', experience.indexOf('renderer.render')),
  experience.indexOf("const regularProofHost = document.getElementById('dd2-regular-proof-host')"),
);
assert.match(experience, /hadLegacyPaymentForm[\s\S]*captureCheckoutBinding\([\s\S]*state\.selectedPricingPlan\?\.versionId[\s\S]*state\.selectedPaymentMethod\?\.versionId/u);
assert.match(legacyRefreshContinuity, /candidate\.versionId === legacyCheckoutBinding\?\.planVersionId/u);
assert.match(legacyRefreshContinuity, /commercialPaymentMethods\(refreshedPlan\)\.filter\(\(method\) => Boolean\(commercialQrUrl\(method\)\)\)/u);
assert.match(legacyRefreshContinuity, /reconcileCheckoutBinding\([\s\S]*pricing\.revisionId/u);
assert.match(legacyRefreshContinuity, /renderPaymentForm\(continuity\.plan, continuity\.method\.versionId, \{ preserveScroll: true \}\)/u);
assert.doesNotMatch(legacyRefreshContinuity, /planCode/u);
assert.match(legacyRefreshContinuity, /state\.selectedPaymentProof = null;[\s\S]*Your proof was not submitted/u);

assert.match(phase2Css, /#dd2-payment-proof:focus-visible \+ \.dd2-payment-dropzone/u);
assert.match(phase2Css, /height: min\(878px, calc\(100dvh - 56px\)\)/u);
assert.match(phase2Css, /\.dd2-payment-dropzone \{[\s\S]*min-height: 240px/u);
assert.match(phase2Css, /#dd2-payment-submit \{[\s\S]*min-height: 76px/u);
assert.match(pricingCss, /\.dd-regular-qr-card \{[\s\S]*356px/u);
assert.match(pricingCss, /\.dd-regular-qr-image \{[\s\S]*300px/u);

const rendererAt = index.indexOf('assets/pricing-renderer.js?v=regular-checkout-r2');
const safetyAt = index.indexOf('assets/pricing-checkout-safety.js?v=regular-checkout-r2');
const phase2At = index.indexOf('assets/phase2-experience.js?');
assert.ok(rendererAt > 0 && rendererAt < safetyAt, 'Pricing renderer must load before checkout safety.');
assert.ok(safetyAt < phase2At, 'Checkout safety must load before the checkout controller.');
assert.doesNotMatch(index, /20260914|2026-09-14/u);
assert.doesNotMatch(serviceWorker, /20260914|2026-09-14/u);
assert.match(serviceWorker, /pricing-checkout-safety\.js\?v=regular-checkout-r2/u);
assert.match(serviceWorker, /phase2-experience\.js[^'\n]*pricing=regular-checkout-r3/u);

assert.match(pagesBuilder, /assets\/payments\/bpi-instapay-199-qr\.png/u);
assert.match(pagesBuilder, /assets\/pricing-checkout-safety\.js/u);
assert.doesNotMatch(pagesBuilder, /'assets\/payments\/bpi-instapay-149\.png'/u);
assert.match(pagesTest, /!files\.includes\('assets\/payments\/bpi-instapay-149\.png'\)/u);
assert.match(workerIndex, /pathname === '\/pricing\/legacy-149-qr\.png'[\s\S]*handleLegacyPricingQr/u);
assert.match(workerIndex, /private, no-store, max-age=0/u);

const sanitizedPricing = sanitizePublicPricingSnapshot({
  revisionId: 'a9140000-0000-4000-8000-000000000001',
  effectiveAt: '2026-09-13T16:00:00.000Z',
  publishedAt: '2026-08-31T00:00:00.000Z',
  revision: {
    id: 'a9140000-0000-4000-8000-000000000001',
    revisionNumber: 2,
    effectiveAt: '2026-09-13T16:00:00.000Z',
    publishedAt: '2026-08-31T00:00:00.000Z',
  },
  serverNow: '2026-09-13T16:00:00.000Z',
  plans: [{
    versionId: 'a9140000-0000-4000-8000-000000000102',
    planCode: 'bar_access_30d',
    name: 'Regular Subscription',
    priceCentavos: 19900,
    currency: 'PHP',
    durationDays: 30,
    entitlementMode: 'rolling_days',
    features: [
      'Quick Drills & Doctrine Review',
      'Pedro — Private AI Study Assistant',
      'Bar Exam Simulation',
    ],
    visible: true,
    displayOpen: true,
    checkoutEnabled: true,
    checkoutOpen: true,
    displayStartsAt: '2026-09-13T16:00:00.000Z',
    checkoutStartsAt: '2026-09-13T16:00:00.000Z',
  }],
});
assert.deepEqual(sanitizedPricing.plans[0].features, [
  'Quick Drills & Doctrine Review',
  'Bar Exam Simulation',
]);
const publicPricingText = JSON.stringify(sanitizedPricing);
for (const privateField of [
  'effectiveAt', 'publishedAt', 'displayStartsAt', 'displayEndsAt',
  'checkoutStartsAt', 'checkoutEndsAt',
]) assert.equal(publicPricingText.includes(privateField), false, `${privateField} leaked publicly.`);
assert.match(accessCore, /renewalAt: null[\s\S]*salesCloseAt: null/u);
assert.doesNotMatch(payment.match(/create or replace function public\.phase4_create_payment_request_v3[\s\S]*?\n\$\$;/u)?.[0] || '', /p_payment_date|p_transaction_reference|p_student_note/u);

assert.equal(qr.readUInt32BE(16), 442);
assert.equal(qr.readUInt32BE(20), 442);
assert.equal(
  createHash('sha256').update(qr).digest('hex').toUpperCase(),
  '84959F96CFA8CBE9FF9C9A342D95C443C0FF670D6B1AE0D82EFC151430861175',
);

console.log(JSON.stringify({
  ok: true,
  publicInputs: ['payment proof'],
  features: features.length,
  qr: { width: 496, height: 496, exactAmountCentavos: 19900 },
  refresh: 'trusted-server-minute-fail-closed',
}, null, 2));
