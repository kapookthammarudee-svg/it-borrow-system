// layout.js - เรนเดอร์ sidebar ตาม role ของผู้ใช้ และ highlight เมนูปัจจุบัน
function renderSidebar(activePage) {
  const user = Auth.getUser();
  if (!user) return;

  const isAdmin = user.role === 'admin';
  const links = [
    { page: 'dashboard.html', label: 'แดชบอร์ด', adminOnly: true },
    { page: 'equipment.html', label: 'รายการอุปกรณ์', adminOnly: false },
    { page: 'borrow.html', label: isAdmin ? 'คำขอยืม-คืน' : 'ยืมอุปกรณ์ / ประวัติของฉัน', adminOnly: false },
    { page: 'return.html', label: 'รับคืนอุปกรณ์', adminOnly: true },
  ];

  const navHtml = links
    .filter(l => !l.adminOnly || isAdmin)
    .map(l => `<a href="${l.page}" class="${activePage === l.page ? 'active' : ''}">${l.label}</a>`)
    .join('');

  document.getElementById('sidebar').innerHTML = `
    <h2>🖥️ IT Equipment</h2>
    <nav>${navHtml}</nav>
    <div class="user-box">
      เข้าสู่ระบบ: <strong style="color:#fff">${user.full_name}</strong><br>
      สิทธิ์: ${isAdmin ? 'ผู้ดูแลระบบ (Admin)' : 'ผู้ใช้ทั่วไป'}<br>
      <a href="#" onclick="Auth.logout(); return false;" style="color:#f87171; padding:0; margin-top:8px; display:inline-block;">ออกจากระบบ</a>
    </div>
  `;
}
