// api.js - ตัวกลางเรียก Backend API ทั้งหมด + จัดการ token ใน localStorage
const API_BASE = 'http://localhost:4000/api';

const Auth = {
  getToken() { return localStorage.getItem('token'); },
  getUser() { const u = localStorage.getItem('user'); return u ? JSON.parse(u) : null; },
  setSession(token, user) {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
  },
  logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.href = 'index.html';
  },
  requireLogin() {
    if (!this.getToken()) window.location.href = 'index.html';
  },
  requireAdmin() {
    this.requireLogin();
    const u = this.getUser();
    if (!u || u.role !== 'admin') window.location.href = 'borrow.html';
  }
};

async function apiRequest(path, { method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const token = Auth.getToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });

  if (res.status === 401) {
    Auth.logout();
    throw new Error('Session หมดอายุ กรุณาเข้าสู่ระบบใหม่');
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'เกิดข้อผิดพลาด');
  return data;
}

const Api = {
  login: (username, password) => apiRequest('/auth/login', { method: 'POST', body: { username, password } }),
  me: () => apiRequest('/auth/me'),
  createUser: (payload) => apiRequest('/auth/users', { method: 'POST', body: payload }),

  listEquipment: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return apiRequest(`/equipment${qs ? '?' + qs : ''}`);
  },
  getEquipment: (id) => apiRequest(`/equipment/${id}`),
  listCategories: () => apiRequest('/equipment/categories'),
  createEquipment: (payload) => apiRequest('/equipment', { method: 'POST', body: payload }),
  updateEquipment: (id, payload) => apiRequest(`/equipment/${id}`, { method: 'PUT', body: payload }),
  deleteEquipment: (id) => apiRequest(`/equipment/${id}`, { method: 'DELETE' }),

  createBorrow: (payload) => apiRequest('/borrow', { method: 'POST', body: payload }),
  myBorrowHistory: () => apiRequest('/borrow/my'),
  listBorrowRequests: (status) => apiRequest(`/borrow${status ? '?status=' + status : ''}`),
  approveBorrow: (id) => apiRequest(`/borrow/${id}/approve`, { method: 'POST' }),
  rejectBorrow: (id, reject_reason) => apiRequest(`/borrow/${id}/reject`, { method: 'POST', body: { reject_reason } }),
  returnBorrow: (id, payload) => apiRequest(`/borrow/${id}/return`, { method: 'POST', body: payload }),

  myNotifications: () => apiRequest('/borrow/notifications/mine'),

  dashboard: () => apiRequest('/reports/dashboard')
};

// ป้ายสถานะภาษาไทยสำหรับแสดงผล
const STATUS_LABEL = {
  available: 'พร้อมใช้งาน', borrowed: 'ถูกยืม', maintenance: 'ส่งซ่อม', retired: 'ปลดระวาง',
  pending: 'รออนุมัติ', approved: 'อนุมัติแล้ว', rejected: 'ถูกปฏิเสธ',
  returned: 'คืนแล้ว', overdue: 'เกินกำหนด', cancelled: 'ยกเลิก'
};
function statusBadge(status) {
  return `<span class="badge ${status}">${STATUS_LABEL[status] || status}</span>`;
}
