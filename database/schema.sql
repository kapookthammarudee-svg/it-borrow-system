-- =====================================================================
-- IT Equipment Borrowing System - Database Schema
-- Compatible with SQLite (used by the sample backend) และปรับใช้กับ
-- MySQL / PostgreSQL ได้ง่าย (ปรับ AUTOINCREMENT / SERIAL ตามระบบจริง)
-- =====================================================================

PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------------
-- 1. ตารางผู้ใช้งาน (Users)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    username        TEXT NOT NULL UNIQUE,
    password_hash   TEXT NOT NULL,
    full_name       TEXT NOT NULL,
    email           TEXT UNIQUE,
    department      TEXT,
    phone           TEXT,
    role            TEXT NOT NULL CHECK (role IN ('user','admin')) DEFAULT 'user',
    is_active       INTEGER NOT NULL DEFAULT 1,           -- 1=active, 0=disabled
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ---------------------------------------------------------------------
-- 2. หมวดหมู่อุปกรณ์ (Equipment Categories)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS equipment_categories (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    name            TEXT NOT NULL UNIQUE,        -- เช่น Notebook, Projector, Camera
    description     TEXT
);

-- ---------------------------------------------------------------------
-- 3. อุปกรณ์ไอที (Equipment)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS equipment (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    name            TEXT NOT NULL,               -- ชื่ออุปกรณ์ เช่น "Notebook Dell Latitude 5420"
    category_id     INTEGER NOT NULL,
    asset_code      TEXT NOT NULL UNIQUE,        -- รหัสครุภัณฑ์ เช่น IT-2024-001
    serial_number   TEXT UNIQUE,                 -- Serial Number จากผู้ผลิต
    brand           TEXT,
    model           TEXT,
    purchase_date   TEXT,
    warranty_expire TEXT,
    location        TEXT,                        -- ที่จัดเก็บปกติ
    status          TEXT NOT NULL CHECK (status IN ('available','borrowed','maintenance','retired'))
                        DEFAULT 'available',
    condition_note  TEXT,                        -- บันทึกสภาพล่าสุด
    image_url       TEXT,
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at      TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (category_id) REFERENCES equipment_categories(id)
);

CREATE INDEX IF NOT EXISTS idx_equipment_status   ON equipment(status);
CREATE INDEX IF NOT EXISTS idx_equipment_category ON equipment(category_id);

-- ---------------------------------------------------------------------
-- 4. คำขอยืม-คืนอุปกรณ์ (Borrow Requests) - หัวใจหลักของระบบ
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS borrow_requests (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    equipment_id        INTEGER NOT NULL,
    borrower_id         INTEGER NOT NULL,           -- ผู้ยืม (users.id)
    reason              TEXT NOT NULL,              -- เหตุผลการยืม
    request_date        TEXT NOT NULL DEFAULT (datetime('now')),
    borrow_date         TEXT NOT NULL,              -- วันที่เริ่มยืม (ตามคำขอ)
    due_date            TEXT NOT NULL,              -- วันที่กำหนดคืน
    actual_return_date  TEXT,                       -- วันที่คืนจริง (NULL = ยังไม่คืน)

    status              TEXT NOT NULL DEFAULT 'pending' CHECK (status IN (
                            'pending',      -- รออนุมัติ
                            'approved',     -- อนุมัติแล้ว/อยู่ระหว่างถือครอง (borrowed)
                            'rejected',     -- ถูกปฏิเสธ
                            'returned',     -- คืนแล้ว (ปกติ)
                            'overdue',      -- เกินกำหนดคืน ยังไม่คืน
                            'cancelled'     -- ผู้ยืมยกเลิกคำขอเอง (ก่อนอนุมัติ)
                        )),

    approved_by         INTEGER,                    -- admin ที่อนุมัติ (users.id)
    approved_at         TEXT,
    reject_reason       TEXT,

    -- ข้อมูลตอนรับคืน
    return_condition    TEXT CHECK (return_condition IN ('normal','damaged','lost') ),
    return_note         TEXT,
    received_by         INTEGER,                    -- admin ที่รับคืน (users.id)

    created_at          TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at          TEXT NOT NULL DEFAULT (datetime('now')),

    FOREIGN KEY (equipment_id) REFERENCES equipment(id),
    FOREIGN KEY (borrower_id)  REFERENCES users(id),
    FOREIGN KEY (approved_by)  REFERENCES users(id),
    FOREIGN KEY (received_by)  REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_borrow_status     ON borrow_requests(status);
CREATE INDEX IF NOT EXISTS idx_borrow_borrower   ON borrow_requests(borrower_id);
CREATE INDEX IF NOT EXISTS idx_borrow_equipment  ON borrow_requests(equipment_id);
CREATE INDEX IF NOT EXISTS idx_borrow_due_date   ON borrow_requests(due_date);

-- ---------------------------------------------------------------------
-- 5. การแจ้งเตือน (Notifications) - ใช้สำหรับแจ้งเตือนเกินกำหนดคืน ฯลฯ
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id             INTEGER NOT NULL,           -- ผู้รับการแจ้งเตือน
    borrow_request_id   INTEGER,
    type                TEXT NOT NULL CHECK (type IN ('overdue','approved','rejected','due_soon','returned')),
    message             TEXT NOT NULL,
    is_read             INTEGER NOT NULL DEFAULT 0,
    created_at          TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (borrow_request_id) REFERENCES borrow_requests(id)
);

CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id, is_read);

-- ---------------------------------------------------------------------
-- 6. Audit Log (ทางเลือก แต่แนะนำให้มี เพื่อความโปร่งใส)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id         INTEGER,
    action          TEXT NOT NULL,      -- เช่น 'CREATE_EQUIPMENT','APPROVE_BORROW'
    target_table    TEXT,
    target_id       INTEGER,
    detail          TEXT,
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id)
);

-- ---------------------------------------------------------------------
-- Seed data ตัวอย่าง (หมวดหมู่ + ผู้ใช้ admin เริ่มต้น)
-- password ของ admin/user ทั้งหมด = "password123"  (bcrypt hash ถูก generate ตอน seed.js รัน)
-- ---------------------------------------------------------------------
INSERT OR IGNORE INTO equipment_categories (id, name, description) VALUES
    (1, 'Notebook',   'คอมพิวเตอร์โน้ตบุ๊ก'),
    (2, 'Projector',  'เครื่องฉายภาพ'),
    (3, 'Camera',     'กล้องถ่ายภาพ/วิดีโอ'),
    (4, 'Monitor',    'จอภาพ'),
    (5, 'Accessory',  'อุปกรณ์เสริม เช่น เมาส์ คีย์บอร์ด สายสัญญาณ');
