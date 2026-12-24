// Settings for the Adurofie PMS landing page (adurofie.nesisoft.com)

export const PRODUCT_NAME = 'Adurofie PMS';
export const COMPANY = { name: 'Nesisoft', website: 'https://nesisoft.com' };

// The public GitHub repository holding the Windows installers (the desktop app's
// electron-builder publishes its releases there; the code itself stays private).
// The download, shown once a visitor has filled in a form, is the newest published release.
export const RELEASES_REPO = 'Nesisoft/adurofie-pms-releases';

// How visitors reach Nesisoft, beside the page's forms: the same as the desktop app's
// (../nesi-pharma/src/config/contact.js).
export const CONTACT = {
  email: 'info@nesisoft.com',
  phone: '+233 55 314 0807',
  hours: 'Mon-Fri, 9am-3pm GMT',
};
export const PHONE_LINK = `tel:${CONTACT.phone.replace(/\s/g, '')}`;

// Plans whose card says "Let's talk" in place of the price: a pharmacy with several
// branches needs a conversation first (owner's decision 2026-12-24)
export const PRICE_ON_REQUEST = new Set(['ENTERPRISE']);

// The plan features the desktop app implements: keep in sync with APP_FEATURE_KEYS in
// ../nesi-pharma/src/config/features.js. The plans section lists only these (plus
// support features), not catalogue entries the app doesn't have yet: cloudSync waits
// until the cloud is open.
export const APP_FEATURE_KEYS = new Set([
  'customers',
  'prescriptions',
  'suppliers',
  'barcodeScanning',
  'multiUser',
  'advancedReporting',
  'stockAdjustments',
  'auditLog',
  'notifications',
  'cartHolding',
  'discounts',
  'multiPayment',
  'multiPc',
  'cashReconciliation',
  'expiryAlerts',
  'lowStockAlerts',
  'purchaseOrders',
  'goodsReceiving',
  'supplierInvoicing',
  'expenses',
  'dashboardAnalytics',
  'salesRefund',
  'fefoRecommendations',
  'inventoryReports',
  'periodComparison',
  'salesAnalytics',
  'backupRestore',
]);
