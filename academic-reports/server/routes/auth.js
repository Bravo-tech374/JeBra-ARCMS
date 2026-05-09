const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { db } = require('../db');
const { signToken, verifyToken } = require('../auth');

router.post('/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Missing credentials' });
  const user = db.prepare('SELECT * FROM users WHERE username=?').get(username);
  if (!user || !bcrypt.compareSync(password, user.password))
    return res.status(401).json({ error: 'Invalid username or password' });
  res.json({ token: signToken(user), role: user.role, full_name: user.full_name, id: user.id });
});

router.get('/me', verifyToken, (req, res) => res.json(req.user));

// Change own username and/or password
router.put('/profile', verifyToken, (req, res) => {
  const { new_username, current_password, new_password } = req.body;

  const user = db.prepare('SELECT * FROM users WHERE id=?').get(req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  // Always require current password to make any change
  if (!current_password || !bcrypt.compareSync(current_password, user.password)) {
    return res.status(401).json({ error: 'Current password is incorrect' });
  }

  // Check new username isn't taken by someone else
  if (new_username && new_username !== user.username) {
    const taken = db.prepare('SELECT id FROM users WHERE username=? AND id!=?').get(new_username, user.id);
    if (taken) return res.status(409).json({ error: 'Username already taken' });
  }

  const updatedUsername = new_username?.trim() || user.username;
  const updatedPassword = new_password ? bcrypt.hashSync(new_password, 10) : user.password;

  db.prepare('UPDATE users SET username=?, password=? WHERE id=?')
    .run(updatedUsername, updatedPassword, user.id);

  // Return a fresh token with updated username
  const updated = db.prepare('SELECT * FROM users WHERE id=?').get(user.id);
  const token = signToken(updated);
  res.json({ token, username: updated.username, full_name: updated.full_name, role: updated.role });
});

module.exports = router;
