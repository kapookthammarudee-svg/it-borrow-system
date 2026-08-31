// db.js - เปิดการเชื่อมต่อฐานข้อมูล SQLite และรัน schema.sql ตอนเริ่มระบบ
const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const DB_PATH = path.join(__dirname, 'it_borrow.db');
const SCHEMA_PATH = path.join(__dirname, '..', 'database', 'schema.sql');

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');

// รัน schema.sql (idempotent เพราะใช้ IF NOT EXISTS / INSERT OR IGNORE)
const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
db.exec(schemaSql);

module.exports = db;
