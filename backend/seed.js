// seed.js - สร้างบัญชีผู้ใช้เริ่มต้น (admin, user) และอุปกรณ์ตัวอย่าง
// วิธีใช้: npm run seed
const bcrypt = require('bcryptjs');
const db = require('./db');

function upsertUser({ username, password, full_name, email, department, role }) {
  const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (exists) {
    console.log(`- user "${username}" มีอยู่แล้ว ข้าม`);
    return;
  }
  const hash = bcrypt.hashSync(password, 10);
  db.prepare(`
    INSERT INTO users (username, password_hash, full_name, email, department, role)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(username, hash, full_name, email, department, role);
  console.log(`- สร้างผู้ใช้ "${username}" (role=${role}) สำเร็จ`);
}

upsertUser({
  username: 'admin',
  password: 'password123',
  full_name: 'ผู้ดูแลระบบ',
  email: 'admin@company.com',
  department: 'IT Department',
  role: 'admin'
});

upsertUser({
  username: 'somchai',
  password: 'password123',
  full_name: 'สมชาย ใจดี',
  email: 'somchai@company.com',
  department: 'Marketing',
  role: 'user'
});

// อุปกรณ์ตัวอย่าง
const sampleEquipment = [
  ['Notebook Dell Latitude 5420', 1, 'IT-2024-001', 'DL5420-SN001', 'Dell', 'Latitude 5420'],
  ['Notebook Lenovo ThinkPad X1', 1, 'IT-2024-002', 'LN-X1-SN002', 'Lenovo', 'ThinkPad X1 Carbon'],
  ['Projector Epson EB-X06', 2, 'IT-2024-003', 'EP-X06-SN003', 'Epson', 'EB-X06'],
  ['Canon EOS 90D', 3, 'IT-2024-004', 'CN-90D-SN004', 'Canon', 'EOS 90D'],
  ['Monitor Dell 24"', 4, 'IT-2024-005', 'DL24-SN005', 'Dell', 'P2422H'],
];

const insertEq = db.prepare(`
  INSERT OR IGNORE INTO equipment (name, category_id, asset_code, serial_number, brand, model)
  VALUES (?, ?, ?, ?, ?, ?)
`);
for (const eq of sampleEquipment) insertEq.run(...eq);

console.log('Seed ข้อมูลเสร็จสิ้น ✅');
