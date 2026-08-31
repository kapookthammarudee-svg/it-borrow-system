// routes/borrow.js - หัวใจหลักของระบบ: ยืม / อนุมัติ / รับคืน
const express = require('express');
const db = require('../db');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

function addNotification({ user_id, borrow_request_id, type, message }) {
  db.prepare(`
    INSERT INTO notifications (user_id, borrow_request_id, type, message)
    VALUES (?, ?, ?, ?)
  `).run(user_id, borrow_request_id, type, message);
}

// ---------------------------------------------------------------
// POST /api/borrow  - ผู้ใช้สร้างคำขอยืมอุปกรณ์
// body: { equipment_id, borrow_date, due_date, reason }
// ---------------------------------------------------------------
router.post('/', (req, res) => {
  const { equipment_id, borrow_date, due_date, reason } = req.body;
  if (!equipment_id || !borrow_date || !due_date || !reason) {
    return res.status(400).json({ error: 'กรุณากรอกข้อมูลให้ครบถ้วน (อุปกรณ์, วันที่ยืม, วันที่กำหนดคืน, เหตุผล)' });
  }
  if (new Date(due_date) < new Date(borrow_date)) {
    return res.status(400).json({ error: 'วันที่กำหนดคืนต้องไม่ก่อนวันที่ยืม' });
  }

  const equipment = db.prepare('SELECT * FROM equipment WHERE id = ?').get(equipment_id);
  if (!equipment) return res.status(404).json({ error: 'ไม่พบอุปกรณ์' });
  if (equipment.status !== 'available') {
    return res.status(409).json({ error: `อุปกรณ์นี้ไม่พร้อมให้ยืมในขณะนี้ (สถานะปัจจุบัน: ${equipment.status})` });
  }

  const info = db.prepare(`
    INSERT INTO borrow_requests (equipment_id, borrower_id, reason, borrow_date, due_date, status)
    VALUES (?, ?, ?, ?, ?, 'pending')
  `).run(equipment_id, req.user.id, reason, borrow_date, due_date);

  // แจ้งเตือน admin ทุกคนว่ามีคำขอใหม่รออนุมัติ
  const admins = db.prepare(`SELECT id FROM users WHERE role = 'admin' AND is_active = 1`).all();
  for (const a of admins) {
    addNotification({
      user_id: a.id,
      borrow_request_id: info.lastInsertRowid,
      type: 'approved', // ใช้ประเภทกลาง ๆ สำหรับ "มีคำขอใหม่"
      message: `มีคำขอยืมอุปกรณ์ "${equipment.name}" ใหม่ รอการอนุมัติ`
    });
  }

  res.status(201).json({ id: info.lastInsertRowid, status: 'pending' });
});

// ---------------------------------------------------------------
// GET /api/borrow/my - ประวัติการยืม-คืนของตนเอง (user)
// ---------------------------------------------------------------
router.get('/my', (req, res) => {
  const rows = db.prepare(`
    SELECT br.*, e.name AS equipment_name, e.asset_code
    FROM borrow_requests br
    JOIN equipment e ON e.id = br.equipment_id
    WHERE br.borrower_id = ?
    ORDER BY br.created_at DESC
  `).all(req.user.id);
  res.json(rows);
});

// ---------------------------------------------------------------
// GET /api/borrow - (admin) ดูคำขอทั้งหมด กรองด้วย status ได้
// ---------------------------------------------------------------
router.get('/', requireRole('admin'), (req, res) => {
  const { status } = req.query;
  let sql = `
    SELECT br.*, e.name AS equipment_name, e.asset_code,
           u.full_name AS borrower_name, u.department AS borrower_department
    FROM borrow_requests br
    JOIN equipment e ON e.id = br.equipment_id
    JOIN users u ON u.id = br.borrower_id
    WHERE 1=1
  `;
  const params = [];
  if (status) {
    sql += ` AND br.status = ?`;
    params.push(status);
  }
  sql += ` ORDER BY br.created_at DESC`;
  res.json(db.prepare(sql).all(...params));
});

// ---------------------------------------------------------------
// POST /api/borrow/:id/approve - (admin) อนุมัติคำขอยืม
// ---------------------------------------------------------------
router.post('/:id/approve', requireRole('admin'), (req, res) => {
  const request = db.prepare('SELECT * FROM borrow_requests WHERE id = ?').get(req.params.id);
  if (!request) return res.status(404).json({ error: 'ไม่พบคำขอ' });
  if (request.status !== 'pending') {
    return res.status(409).json({ error: 'คำขอนี้ถูกดำเนินการไปแล้ว' });
  }

  const tx = db.transaction(() => {
    db.prepare(`
      UPDATE borrow_requests
      SET status = 'approved', approved_by = ?, approved_at = datetime('now'), updated_at = datetime('now')
      WHERE id = ?
    `).run(req.user.id, request.id);

    db.prepare(`UPDATE equipment SET status = 'borrowed', updated_at = datetime('now') WHERE id = ?`)
      .run(request.equipment_id);
  });
  tx();

  const equipment = db.prepare('SELECT name FROM equipment WHERE id = ?').get(request.equipment_id);
  addNotification({
    user_id: request.borrower_id,
    borrow_request_id: request.id,
    type: 'approved',
    message: `คำขอยืม "${equipment.name}" ของคุณได้รับการอนุมัติแล้ว กำหนดคืนวันที่ ${request.due_date}`
  });

  res.json({ success: true });
});

// ---------------------------------------------------------------
// POST /api/borrow/:id/reject - (admin) ปฏิเสธคำขอยืม
// body: { reject_reason }
// ---------------------------------------------------------------
router.post('/:id/reject', requireRole('admin'), (req, res) => {
  const request = db.prepare('SELECT * FROM borrow_requests WHERE id = ?').get(req.params.id);
  if (!request) return res.status(404).json({ error: 'ไม่พบคำขอ' });
  if (request.status !== 'pending') {
    return res.status(409).json({ error: 'คำขอนี้ถูกดำเนินการไปแล้ว' });
  }

  db.prepare(`
    UPDATE borrow_requests
    SET status = 'rejected', approved_by = ?, approved_at = datetime('now'),
        reject_reason = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(req.user.id, req.body.reject_reason || null, request.id);

  const equipment = db.prepare('SELECT name FROM equipment WHERE id = ?').get(request.equipment_id);
  addNotification({
    user_id: request.borrower_id,
    borrow_request_id: request.id,
    type: 'rejected',
    message: `คำขอยืม "${equipment.name}" ของคุณถูกปฏิเสธ${req.body.reject_reason ? ': ' + req.body.reject_reason : ''}`
  });

  res.json({ success: true });
});

// ---------------------------------------------------------------
// POST /api/borrow/:id/return - (admin) บันทึกรับคืนอุปกรณ์
// body: { return_condition: 'normal'|'damaged'|'lost', return_note, actual_return_date }
// ---------------------------------------------------------------
router.post('/:id/return', requireRole('admin'), (req, res) => {
  const { return_condition, return_note, actual_return_date } = req.body;
  if (!return_condition) {
    return res.status(400).json({ error: 'กรุณาระบุสภาพอุปกรณ์ตอนรับคืน' });
  }

  const request = db.prepare('SELECT * FROM borrow_requests WHERE id = ?').get(req.params.id);
  if (!request) return res.status(404).json({ error: 'ไม่พบคำขอ' });
  if (!['approved', 'overdue'].includes(request.status)) {
    return res.status(409).json({ error: 'คำขอนี้ไม่อยู่ในสถานะที่รับคืนได้' });
  }

  const returnDate = actual_return_date || new Date().toISOString().slice(0, 10);
  // สถานะอุปกรณ์หลังคืน: ถ้าชำรุด -> maintenance, ถ้าสูญหาย -> retired, ปกติ -> available
  const newEquipmentStatus =
    return_condition === 'damaged' ? 'maintenance' :
    return_condition === 'lost' ? 'retired' : 'available';

  const tx = db.transaction(() => {
    db.prepare(`
      UPDATE borrow_requests
      SET status = 'returned', actual_return_date = ?, return_condition = ?,
          return_note = ?, received_by = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(returnDate, return_condition, return_note || null, req.user.id, request.id);

    db.prepare(`
      UPDATE equipment
      SET status = ?, condition_note = COALESCE(?, condition_note), updated_at = datetime('now')
      WHERE id = ?
    `).run(newEquipmentStatus, return_note || null, request.equipment_id);
  });
  tx();

  const equipment = db.prepare('SELECT name FROM equipment WHERE id = ?').get(request.equipment_id);
  addNotification({
    user_id: request.borrower_id,
    borrow_request_id: request.id,
    type: 'returned',
    message: `รับคืนอุปกรณ์ "${equipment.name}" เรียบร้อยแล้ว (สภาพ: ${return_condition})`
  });

  res.json({ success: true, equipment_status: newEquipmentStatus });
});

// ---------------------------------------------------------------
// GET /api/borrow/notifications - แจ้งเตือนของผู้ใช้ปัจจุบัน
// ---------------------------------------------------------------
router.get('/notifications/mine', (req, res) => {
  const rows = db.prepare(`
    SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50
  `).all(req.user.id);
  res.json(rows);
});

router.post('/notifications/:id/read', (req, res) => {
  db.prepare(`UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`)
    .run(req.params.id, req.user.id);
  res.json({ success: true });
});

module.exports = router;
