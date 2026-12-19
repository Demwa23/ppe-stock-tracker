/**
 * Authentication: salted SHA-256 password hashes and sheet-backed sessions.
 * Sessions live in a sheet rather than CacheService, which can drop entries.
 */

function hash_(salt, password) {
  const bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256, salt + password, Utilities.Charset.UTF_8);
  return bytes.map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
}

function newUserRow_(username, fullName, role, password) {
  const salt = Utilities.getUuid();
  return [username, fullName, role, salt, hash_(salt, password), true];
}

/**
 * Run from the editor to add a real user, e.g.
 * addUser('mary', 'Mary W.', 'Storekeeper', 'a-strong-password')
 */
function addUser(username, fullName, role, password) {
  if (!['Admin', 'Storekeeper'].includes(role)) throw new Error('Role must be Admin or Storekeeper');
  if (!password || password.length < 8) throw new Error('Use a password of at least 8 characters');
  withLock_(() => {
    const exists = rows_(SHEETS.USERS).some(u => String(u.Username).toLowerCase() === username.toLowerCase());
    if (exists) throw new Error('That username already exists');
    sheet_(SHEETS.USERS).appendRow(newUserRow_(username, fullName, role, password));
  });
}

function login(username, password) {
  return respond_(() => {
    const name = String(username || '').trim().toLowerCase();
    const user = rows_(SHEETS.USERS).find(u => String(u.Username).toLowerCase() === name);
    const active = user && String(user.Active).toUpperCase() === 'TRUE';
    if (!active || hash_(user.Salt, String(password || '')) !== user.PasswordHash) {
      throw new Error('Wrong username or password');
    }
    const token = Utilities.getUuid();
    const expires = Date.now() + APP.SESSION_HOURS * 3600000;
    withLock_(() => {
      clearExpiredSessions_();
      sheet_(SHEETS.SESSIONS).appendRow([token, user.Username, user.Role, expires]);
    });
    return { token: token, user: { username: user.Username, name: user.FullName, role: user.Role } };
  });
}

function logout(token) {
  return respond_(() => withLock_(() => {
    const sh = sheet_(SHEETS.SESSIONS);
    const values = sh.getDataRange().getValues();
    for (let i = values.length - 1; i >= 1; i--) {
      if (values[i][0] === token) sh.deleteRow(i + 1);
    }
    return true;
  }));
}

/** Returns the session's user or throws. Optionally restricts to roles. */
function requireSession_(token, roles) {
  const s = rows_(SHEETS.SESSIONS).find(r => r.Token === token);
  if (!s || Number(s.ExpiresAt) < Date.now()) throw new Error('Your session has ended. Please log in again.');
  if (roles && !roles.includes(s.Role)) throw new Error('You do not have permission to do that.');
  return { username: s.Username, role: s.Role };
}

function clearExpiredSessions_() {
  const sh = sheet_(SHEETS.SESSIONS);
  const values = sh.getDataRange().getValues();
  for (let i = values.length - 1; i >= 1; i--) {
    if (Number(values[i][3]) < Date.now()) sh.deleteRow(i + 1);
  }
}
