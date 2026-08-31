// routes/equipment.js
const express = require('express');
const db = require('../db');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate); // ทุก endpoint ต้องล็อกอินก่อน

// GET /api/equipment?search=&category_id=&status=
// ผู้ใช้ทุกคนค้นหา/ดูรายการอุปกรณ์ได้
router.get('/', (req, res) => {
  const { search, category_id, status } = req.query;

  let sql = `
    SELECT e.*, c.name AS category_name
    FROM equipment e
    LEFT JOIN equipment_categories c ON c.id = e.category_id
    WHERE 1=1
  `;
  const params = [];

  if (search) {
    sql += ` AND (e.name LIKE ? OR e.asset_code LIKE ? OR e.serial_number LIKE ?)`;
    const like = `%${search}%`;
    params.push(like, like, like);
  }
  if (category_id) {
    sql += ` AND e.category_id = ?`;
    params.push(category_id);
  }
  if (status) {
    sql += ` AND e.status = ?`;
    params.push(status);
  }
  sql += ` ORDER BY e.name ASC`;

  const rows = db.prepare(sql).all(...params);
  res.json(rows);
});

// GET /api/equipment/categories - รายการหมวดหมู่ (ไว้ใช้ทำ dropdown)
router.get('/categories', (req, res) => {
  res.json(db.prepare('SELECT * FROM equipment_categories ORDER BY name').all());
});

// GET /api/equipment/:id
router.get('/:id', (req, res) => {
  const row = db.prepare(`
    SELECT e.*, c.name AS category_name
    FROM equipment e LEFT JOIN equipment_categories c ON c.id = e.category_id
    WHERE e.id = ?
  `).get(req.params.id);
  if (!row) return res.status(404).json({ error: 'ไม่พบอุปกรณ์' });
  res.json(row);
});

// POST /api/equipment - (admin) เพิ่มอุปกรณ์ใหม่
router.post('/', requireRole('admin'), (req, res) => {
  const { name, category_id, asset_code, serial_number, brand, model,
          purchase_date, warranty_expire, location, condition_note, image_url } = req.body;

  if (!name || !category_id || !asset_code) {
    return res.status(400).json({ error: 'กรุณากรอกชื่ออุปกรณ์, หมวดหมู่ และรหัสครุภัณฑ์' });
  }

  try {
    const info = db.prepare(`
      INSERT INTO equipment
        (name, category_id, asset_code, serial_number, brand, model,
         purchase_date, warranty_expire, location, condition_note, image_url)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(name, category_id, asset_code, serial_number || null, brand || null, model || null,
           purchase_date || null, warranty_expire || null, location || null,
           condition_note || null, image_url || null);

    res.status(201).json({ id: info.lastInsertRowid });
  } catch (err) {
    if (String(err).includes('UNIQUE')) {
      return res.status(409).json({ error: 'รหัสครุภัณฑ์ หรือ Serial Number นี้มีอยู่แล้ว' });
    }
    res.status(500).json({ error: 'เกิดข้อผิดพลาดในการบันทึกข้อมูล' });
  }
});

// PUT /api/equipment/:id - (admin) แก้ไขอุปกรณ์
router.put('/:id', requireRole('admin'), (req, res) => {
  const existing = db.prepare('SELECT * FROM equipment WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'ไม่พบอุปกรณ์' });

  const fields = ['name', 'category_id', 'asset_code', 'serial_number', 'brand', 'model',
                   'purchase_date', 'warranty_expire', 'location', 'status', 'condition_note', 'image_url'];
  const updates = [];
  const params = [];
  for (const f of fields) {
    if (req.body[f] !== undefined) {
      updates.push(`${f} = ?`);
      params.push(req.body[f]);
    }
  }
  if (updates.length === 0) return res.status(400).json({ error: 'ไม่มีข้อมูลให้แก้ไข' });

  updates.push(`updated_at = datetime('now')`);
  params.push(req.params.id);

  db.prepare(`UPDATE equipment SET ${updates.join(', ')} WHERE id = ?`).run(...params);
  res.json({ success: true });
});

// DELETE /api/equipment/:id - (admin) ลบอุปกรณ์ (soft: เปลี่ยนเป็น retired ถ้ามีประวัติการยืม)
router.delete('/:id', requireRole('admin'), (req, res) => {
  const hasHistory = db.prepare(
    'SELECT COUNT(*) AS cnt FROM borrow_requests WHERE equipment_id = ?'
  ).get(req.params.id).cnt;

  if (hasHistory > 0) {
    db.prepare(`UPDATE equipment SET status = 'retired', updated_at = datetime('now') WHERE id = ?`)
      .run(req.params.id);
    return res.json({ success: true, note: 'มีประวัติการยืมอยู่ จึงเปลี่ยนสถานะเป็น retired แทนการลบจริง' });
  }

  const info = db.prepare('DELETE FROM equipment WHERE id = ?').run(req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'ไม่พบอุปกรณ์' });
  res.json({ success: true });
});

module.exports = router;
