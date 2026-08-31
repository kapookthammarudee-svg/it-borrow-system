# ระบบยืม-คืนอุปกรณ์ไอที (IT Equipment Borrowing System)

ระบบจัดการการยืม-คืนอุปกรณ์ไอทีแบบครบวงจร ประกอบด้วย 3 ส่วนหลัก:

```
it-borrow-system/
├── database/
│   └── schema.sql          # โครงสร้างฐานข้อมูล + seed หมวดหมู่เริ่มต้น
├── backend/                # REST API (Node.js + Express + SQLite)
│   ├── server.js           # entry point
│   ├── db.js               # เชื่อมต่อฐานข้อมูล + รัน schema
│   ├── seed.js             # สร้างบัญชี admin/user ตัวอย่าง + อุปกรณ์ตัวอย่าง
│   ├── middleware/auth.js  # JWT auth + role guard
│   ├── routes/auth.js      # login, me, สร้างผู้ใช้ (admin)
│   ├── routes/equipment.js # CRUD อุปกรณ์ + ค้นหา
│   ├── routes/borrow.js    # ยืม / อนุมัติ / ปฏิเสธ / รับคืน / แจ้งเตือน
│   ├── routes/reports.js   # สถิติสำหรับแดชบอร์ด
│   └── utils/overdueChecker.js  # ตรวจ+แจ้งเตือนอุปกรณ์เกินกำหนด (cron รายวัน 08:00)
└── frontend/                # หน้าจอ UI (HTML/CSS/JS ล้วน ไม่ต้อง build)
    ├── index.html           # หน้าล็อกอิน
    ├── dashboard.html       # แดชบอร์ด (admin)
    ├── equipment.html       # ค้นหา/จัดการอุปกรณ์ (user ดูอย่างเดียว, admin CRUD)
    ├── borrow.html          # ฟอร์มยืม+ประวัติ (user) / คิวอนุมัติ (admin)
    ├── return.html          # รับคืนอุปกรณ์ (admin)
    └── css/js/...
```

## สิทธิ์การใช้งาน (Roles)

| ฟีเจอร์ | User | Admin |
|---|---|---|
| ค้นหา/ดูรายการอุปกรณ์ | ✅ | ✅ |
| ยืมอุปกรณ์ + ดูประวัติของตนเอง | ✅ | ✅ |
| เพิ่ม/แก้ไข/ลบ (ปลดระวาง) อุปกรณ์ | ❌ | ✅ |
| อนุมัติ/ปฏิเสธคำขอยืม | ❌ | ✅ |
| รับคืนอุปกรณ์ + บันทึกสภาพ | ❌ | ✅ |
| ดูแดชบอร์ด/รายงานสถิติ | ❌ | ✅ |

## วิธีติดตั้งและรัน (Backend)

ต้องมี Node.js เวอร์ชัน 18 ขึ้นไป

```bash
cd backend
npm install          # ติดตั้ง dependencies (express, better-sqlite3, jwt, bcrypt, node-cron ฯลฯ)
npm run seed          # สร้างฐานข้อมูล + บัญชีผู้ใช้ตัวอย่าง (รันครั้งแรกครั้งเดียว)
npm start             # รัน API ที่ http://localhost:4000
```

บัญชีทดสอบที่ได้จาก `npm run seed`:

| Username | Password | Role |
|---|---|---|
| admin | password123 | admin |
| somchai | password123 | user |

## วิธีเปิดหน้าจอ (Frontend)

Frontend เป็น static HTML/CSS/JS ธรรมดา ไม่ต้อง build — เปิดตรง ๆ ในเบราว์เซอร์ได้เลย
หรือใช้ live server เล็ก ๆ เช่น:

```bash
cd frontend
npx serve .          # หรือ python3 -m http.server 5500
```

จากนั้นเปิด `index.html` แล้วล็อกอินด้วยบัญชีด้านบน
> หมายเหตุ: ไฟล์ `frontend/js/api.js` กำหนด `API_BASE = 'http://localhost:4000/api'` — หากรัน backend ที่ host/port อื่น ให้แก้ค่านี้ให้ตรงกัน

## Flow การทำงานหลัก

1. **ยืม**: User ค้นหาอุปกรณ์สถานะ "พร้อมใช้งาน" → กรอกฟอร์มยืม (วันที่ยืม/กำหนดคืน/เหตุผล) → สร้าง `borrow_requests.status = 'pending'`
2. **อนุมัติ**: Admin เห็นคำขอในคิว → กด "อนุมัติ" → สถานะคำขอเปลี่ยนเป็น `approved`, อุปกรณ์เปลี่ยนเป็น `borrowed`, ระบบแจ้งเตือนผู้ยืม
3. **ตรวจสอบเกินกำหนด**: `overdueChecker.js` รันทุกวัน 08:00 น. (cron) + รันทันทีตอน server start — เปลี่ยนสถานะคำขอที่เลย due_date เป็น `overdue` และสร้างการแจ้งเตือนให้ทั้งผู้ยืมและ admin
4. **รับคืน**: Admin กด "รับคืน" → เลือกสภาพอุปกรณ์ (ปกติ/ชำรุด/สูญหาย) → คำขอเปลี่ยนเป็น `returned`, อุปกรณ์เปลี่ยนสถานะอัตโนมัติ (ปกติ→available, ชำรุด→maintenance, สูญหาย→retired)
5. **แดชบอร์ด**: สรุปจำนวนอุปกรณ์ตามสถานะ, คำขอรออนุมัติ, รายการเกินกำหนด, อุปกรณ์ยอดฮิต

## การขยายระบบต่อ (แนะนำสำหรับ production)

- ย้ายจาก SQLite → PostgreSQL/MySQL เมื่อผู้ใช้งานเยอะขึ้น (schema.sql เขียนให้ปรับ syntax ได้ง่าย)
- เพิ่มการส่งอีเมล/LINE Notify จริงในจุดที่สร้าง `notifications` (ปัจจุบันเป็น in-app notification เก็บในตาราง `notifications`)
- เพิ่ม refresh token / httpOnly cookie แทนการเก็บ JWT ใน localStorage เพื่อความปลอดภัยที่สูงขึ้น
- เพิ่มการอัปโหลดรูปอุปกรณ์จริง (ปัจจุบันมีแค่ฟิลด์ `image_url`)
- เพิ่ม pagination ให้ตาราง equipment/borrow_requests เมื่อข้อมูลเยอะ
