// server.js - จุดเริ่มต้นของ Backend API
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const cron = require('node-cron');

const authRoutes = require('./routes/auth');
const equipmentRoutes = require('./routes/equipment');
const borrowRoutes = require('./routes/borrow');
const reportsRoutes = require('./routes/reports');
const { checkOverdue } = require('./utils/overdueChecker');
const { authenticate } = require('./middleware/auth');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());

// -------- Routes --------
app.use('/api/auth', authRoutes);
app.use('/api/equipment', equipmentRoutes);
app.use('/api/borrow', borrowRoutes);
app.use('/api/reports', reportsRoutes);

// เรียกตรวจสอบ overdue ด้วยมือได้ (เผื่อ demo โดยไม่ต้องรอ cron)
app.post('/api/system/check-overdue', authenticate, (req, res) => {
  const count = checkOverdue();
  res.json({ checked: true, overdue_found: count });
});

app.get('/api/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));

// -------- Error handler กลาง --------
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'เกิดข้อผิดพลาดภายในระบบ' });
});

// -------- Scheduled job: ตรวจสอบเกินกำหนดคืนทุกวันตอน 08:00 น. --------
cron.schedule('0 8 * * *', () => {
  console.log('[cron] กำลังตรวจสอบอุปกรณ์เกินกำหนดคืน...');
  checkOverdue();
});

// รันตรวจครั้งแรกทันทีตอน server เริ่ม (เผื่อพลาด schedule ระหว่างปิดเครื่อง)
checkOverdue();

app.listen(PORT, () => {
  console.log(`✅ IT Equipment Borrow API running at http://localhost:${PORT}`);
});
