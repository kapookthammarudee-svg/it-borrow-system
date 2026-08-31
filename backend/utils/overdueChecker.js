// utils/overdueChecker.js
// ตรวจสอบรายการยืมที่เกินกำหนดคืน แล้ว:
//   1) เปลี่ยนสถานะ borrow_requests -> 'overdue'
//   2) สร้างการแจ้งเตือนให้ผู้ยืม (และ admin) ครั้งเดียวต่อวันต่อรายการ
//      (กันแจ้งซ้ำโดยเช็คว่ามี notification type=overdue ของวันนี้แล้วหรือยัง)
const db = require('../db');

function checkOverdue() {
  const overdueApproved = db.prepare(`
    SELECT br.*, e.name AS equipment_name
    FROM borrow_requests br
    JOIN equipment e ON e.id = br.equipment_id
    WHERE br.status = 'approved' AND date(br.due_date) < date('now')
  `).all();

  const admins = db.prepare(`SELECT id FROM users WHERE role = 'admin' AND is_active = 1`).all();
  const today = new Date().toISOString().slice(0, 10);

  for (const req of overdueApproved) {
    db.prepare(`UPDATE borrow_requests SET status = 'overdue', updated_at = datetime('now') WHERE id = ?`)
      .run(req.id);

    const alreadyNotifiedToday = db.prepare(`
      SELECT COUNT(*) AS c FROM notifications
      WHERE borrow_request_id = ? AND type = 'overdue' AND date(created_at) = ?
    `).get(req.id, today).c;

    if (alreadyNotifiedToday === 0) {
      db.prepare(`
        INSERT INTO notifications (user_id, borrow_request_id, type, message)
        VALUES (?, ?, 'overdue', ?)
      `).run(req.borrower_id, req.id,
             `อุปกรณ์ "${req.equipment_name}" เกินกำหนดคืนแล้ว (กำหนดคืน ${req.due_date}) กรุณารีบคืนอุปกรณ์`);

      for (const a of admins) {
        db.prepare(`
          INSERT INTO notifications (user_id, borrow_request_id, type, message)
          VALUES (?, ?, 'overdue', ?)
        `).run(a.id, req.id, `อุปกรณ์ "${req.equipment_name}" เกินกำหนดคืน (ผู้ยืม borrower_id=${req.borrower_id})`);
      }
    }
  }

  if (overdueApproved.length > 0) {
    console.log(`[overdueChecker] พบรายการเกินกำหนด/อัปเดตแล้ว: ${overdueApproved.length} รายการ`);
  }
  return overdueApproved.length;
}

module.exports = { checkOverdue };
