// routes/reports.js - แดชบอร์ด/รายงานสถิติ (admin)
const express = require('express');
const db = require('../db');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate, requireRole('admin'));

// GET /api/reports/dashboard
router.get('/dashboard', (req, res) => {
  const equipmentByStatus = db.prepare(`
    SELECT status, COUNT(*) AS count FROM equipment GROUP BY status
  `).all();

  const borrowByStatus = db.prepare(`
    SELECT status, COUNT(*) AS count FROM borrow_requests GROUP BY status
  `).all();

  const overdueList = db.prepare(`
    SELECT br.id, e.name AS equipment_name, e.asset_code, u.full_name AS borrower_name,
           br.due_date, br.borrow_date,
           CAST(julianday('now') - julianday(br.due_date) AS INTEGER) AS days_overdue
    FROM borrow_requests br
    JOIN equipment e ON e.id = br.equipment_id
    JOIN users u ON u.id = br.borrower_id
    WHERE br.status IN ('approved','overdue') AND date(br.due_date) < date('now')
    ORDER BY br.due_date ASC
  `).all();

  const topBorrowedEquipment = db.prepare(`
    SELECT e.name, e.asset_code, COUNT(*) AS times_borrowed
    FROM borrow_requests br JOIN equipment e ON e.id = br.equipment_id
    GROUP BY br.equipment_id
    ORDER BY times_borrowed DESC
    LIMIT 5
  `).all();

  const totals = {
    total_equipment: db.prepare('SELECT COUNT(*) AS c FROM equipment').get().c,
    total_users: db.prepare(`SELECT COUNT(*) AS c FROM users WHERE role = 'user'`).get().c,
    pending_requests: db.prepare(`SELECT COUNT(*) AS c FROM borrow_requests WHERE status = 'pending'`).get().c,
    currently_borrowed: db.prepare(`SELECT COUNT(*) AS c FROM equipment WHERE status = 'borrowed'`).get().c,
    overdue_count: overdueList.length
  };

  res.json({ totals, equipmentByStatus, borrowByStatus, overdueList, topBorrowedEquipment });
});

module.exports = router;
