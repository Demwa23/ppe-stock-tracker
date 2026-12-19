/**
 * PPE Stock Tracker — Google Apps Script web app on Google Sheets.
 * Demo version with sample data. Entry points, setup and shared helpers.
 */

const APP = {
  NAME: 'PPE Stock Tracker',
  TZ: 'Africa/Nairobi',
  SESSION_HOURS: 8
};

const SHEETS = {
  USERS: 'Users',
  SESSIONS: 'Sessions',
  ITEMS: 'Items',
  TX: 'Transactions'
};

const CONDITIONS = ['New', 'Good', 'Worn', 'Damaged'];
const TX_TYPES = ['RECEIVE', 'ISSUE', 'RETURN', 'WRITE_OFF'];

const HEADERS = {
  USERS: ['Username', 'FullName', 'Role', 'Salt', 'PasswordHash', 'Active'],
  SESSIONS: ['Token', 'Username', 'Role', 'ExpiresAt'],
  ITEMS: ['ItemID', 'Name', 'Category', 'Size', 'Tagged', 'ReorderLevel'],
  TX: ['TxID', 'Timestamp', 'Type', 'ItemID', 'Qty', 'Condition', 'TagNo', 'IssuedTo', 'User', 'Notes']
};

/** Serves the web app. */
function doGet() {
  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle(APP.NAME)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** Lets Index.html pull in the stylesheet and client script files. */
function include(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

/* ---------- Setup ---------- */

/**
 * Run once from the Apps Script editor.
 * Creates the sheets, sample PPE items, demo users and sample transactions.
 * Re-running it resets everything to the sample data.
 */
function setup() {
  const props = PropertiesService.getScriptProperties();
  let ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    const id = props.getProperty('SPREADSHEET_ID');
    ss = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.create('PPE Stock Tracker (sample data)');
  }
  props.setProperty('SPREADSHEET_ID', ss.getId());

  const make = (name, headers, data) => {
    const sh = ss.getSheetByName(name) || ss.insertSheet(name);
    sh.clear();
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    if (data.length) sh.getRange(2, 1, data.length, headers.length).setValues(data);
    sh.setFrozenRows(1);
    return sh;
  };

  const items = [
    ['PPE-001', 'Gumboots', 'Footwear', '42', 'No', 20],
    ['PPE-002', 'Gumboots', 'Footwear', '40', 'No', 20],
    ['PPE-003', 'Overall', 'Clothing', 'L', 'No', 15],
    ['PPE-004', 'Spray suit', 'Clothing', 'M', 'Yes', 4],
    ['PPE-005', 'Respirator mask', 'Respiratory', 'One size', 'Yes', 4],
    ['PPE-006', 'Nitrile gloves (pair)', 'Hands', 'M', 'No', 50],
    ['PPE-007', 'Safety goggles', 'Eyes', 'One size', 'No', 10],
    ['PPE-008', 'Rain coat', 'Clothing', 'L', 'No', 10]
  ];

  const users = [
    newUserRow_('admin', 'Demo Admin', 'Admin', 'demo-admin'),
    newUserRow_('store', 'Demo Storekeeper', 'Storekeeper', 'demo-store')
  ];

  const t = (daysAgo, type, item, qty, cond, tag, to, user, notes, n) => {
    const d = new Date(Date.now() - daysAgo * 86400000);
    return ['TX-' + String(n).padStart(5, '0'), Utilities.formatDate(d, APP.TZ, 'yyyy-MM-dd HH:mm:ss'),
      type, item, qty, cond, tag, to, user, notes];
  };
  const seed = [
    ['RECEIVE', 'PPE-001', 40, 'New', '', '', 'admin', 'Supplier delivery'],
    ['RECEIVE', 'PPE-002', 30, 'New', '', '', 'admin', 'Supplier delivery'],
    ['RECEIVE', 'PPE-003', 25, 'New', '', '', 'admin', 'Supplier delivery'],
    ['RECEIVE', 'PPE-006', 200, 'New', '', '', 'admin', 'Supplier delivery'],
    ['RECEIVE', 'PPE-007', 12, 'New', '', '', 'admin', 'Supplier delivery'],
    ['RECEIVE', 'PPE-008', 8, 'New', '', '', 'admin', 'Supplier delivery'],
    ['RECEIVE', 'PPE-004', 1, 'New', 'SS-001', '', 'admin', 'Tagged spray suit'],
    ['RECEIVE', 'PPE-004', 1, 'New', 'SS-002', '', 'admin', 'Tagged spray suit'],
    ['RECEIVE', 'PPE-004', 1, 'New', 'SS-003', '', 'admin', 'Tagged spray suit'],
    ['RECEIVE', 'PPE-005', 1, 'New', 'RM-001', '', 'admin', 'Tagged respirator'],
    ['RECEIVE', 'PPE-005', 1, 'New', 'RM-002', '', 'admin', 'Tagged respirator'],
    ['ISSUE', 'PPE-001', 12, 'New', '', 'Harvest team A', 'store', ''],
    ['ISSUE', 'PPE-006', 160, 'New', '', 'Grading hall', 'store', 'Weekly gloves'],
    ['ISSUE', 'PPE-004', 1, 'New', 'SS-001', 'Sprayer: J. Kamau', 'store', ''],
    ['ISSUE', 'PPE-005', 1, 'New', 'RM-001', 'Sprayer: J. Kamau', 'store', ''],
    ['ISSUE', 'PPE-003', 8, 'New', '', 'Maintenance team', 'store', ''],
    ['RETURN', 'PPE-001', 3, 'Worn', '', 'Harvest team A', 'store', 'Returned after season'],
    ['RETURN', 'PPE-003', 2, 'Damaged', '', 'Maintenance team', 'store', 'Torn'],
    ['WRITE_OFF', 'PPE-003', 2, 'Damaged', '', '', 'admin', 'Beyond repair']
  ];
  const tx = seed.map((r, i) => t(seed.length - i, r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], i + 1));

  make(SHEETS.ITEMS, HEADERS.ITEMS, items);
  make(SHEETS.USERS, HEADERS.USERS, users);
  make(SHEETS.SESSIONS, HEADERS.SESSIONS, []);
  const txSheet = make(SHEETS.TX, HEADERS.TX, []);
  txSheet.getRange('B:B').setNumberFormat('@'); // keep timestamps as plain text
  txSheet.getRange('G:G').setNumberFormat('@');
  txSheet.getRange(2, 1, tx.length, HEADERS.TX.length).setValues(tx);

  const extra = ss.getSheetByName('Sheet1');
  if (extra && ss.getSheets().length > 1) ss.deleteSheet(extra);

  Logger.log('Setup complete. Spreadsheet: ' + ss.getUrl());
}

/* ---------- Shared helpers ---------- */

function db_() {
  const id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}

function sheet_(name) {
  const sh = db_().getSheetByName(name);
  if (!sh) throw new Error('The "' + name + '" sheet is missing. Run setup() first.');
  return sh;
}

/** Reads a sheet into an array of objects keyed by header. */
function rows_(name) {
  const values = sheet_(name).getDataRange().getValues();
  const headers = values.shift();
  return values
    .filter(r => r.join('') !== '')
    .map(r => Object.fromEntries(headers.map((h, i) => [h, r[i]])));
}

/**
 * Wraps every client-facing call in a JSON string envelope.
 * Returning a string avoids google.script.run silently returning null
 * for Dates and other values it cannot serialise.
 */
function respond_(fn) {
  try {
    return JSON.stringify({ ok: true, data: fn() });
  } catch (e) {
    return JSON.stringify({ ok: false, error: e.message });
  }
}

/** Serialises writes so two users never overwrite each other. */
function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function now_() {
  return Utilities.formatDate(new Date(), APP.TZ, 'yyyy-MM-dd HH:mm:ss');
}

function text_(v) {
  return v instanceof Date ? Utilities.formatDate(v, APP.TZ, 'yyyy-MM-dd HH:mm:ss') : String(v == null ? '' : v);
}
