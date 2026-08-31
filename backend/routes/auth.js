// routes/auth.js
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db');
const { authenticate, requireRole, JWT_SECRET } = require('../middleware/auth');

const router = express.Router();

// POST /api/auth/login
router.post('/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'กรุณากรอก username และ password' });
  }

  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!user || !user.is_active) {
    return res.status(401).json({ error: 'ไม่พบผู้ใช้งาน หรือบัญชีถูกระงับ' });
  }

  const valid = bcrypt.compareSync(password, user.password_hash);
  if (!valid) {
    return res.status(401).json({ error: 'รหัสผ่านไม่ถูกต้อง' });
  }

  const token = jwt.sign(
    { id: user.id, username: user.username, role: user.role, full_name: user.full_name },
    JWT_SECRET,
    { expiresIn: '8h' }
  );

  res.json({
    token,
    user: {
      id: user.id,
      username: user.username,
      full_name: user.full_name,
      role: user.role,
      department: user.department,
      email: user.email
    }
  });
});

// GET /api/auth/me - ดึงข้อมูลผู้ใช้ปัจจุบันจาก token
router.get('/me', authenticate, (req, res) => {
  const user = db.prepare(
    'SELECT id, username, full_name, email, department, role FROM users WHERE id = ?'
  ).get(req.user.id);
  res.json(user);
});

// POST /api/auth/users - (เฉพาะ admin) สร้างบัญชีผู้ใช้ใหม่
router.post('/users', authenticate, requireRole('admin'), (req, res) => {
  const { username, password, full_name, email, department, role } = req.body;
  if (!username || !password || !full_name) {
    return res.status(400).json({ error: 'ข้อมูลไม่ครบถ้วน' });
  }
  const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (exists) return res.status(409).json({ error: 'มีชื่อผู้ใช้นี้อยู่แล้ว' });

  const hash = bcrypt.hashSync(password, 10);
  const info = db.prepare(`
    INSERT INTO users (username, password_hash, full_name, email, department, role)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(username, hash, full_name, email || null, department || null, role === 'admin' ? 'admin' : 'user');

  res.status(201).json({ id: info.lastInsertRowid });
});

module.exports = router;
