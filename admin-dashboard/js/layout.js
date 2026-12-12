window.Layout = {
  init(activePage, pageTitle) {
    const user = window.Auth.requireAdmin();
    if (!user) return null;

    const navItems = [
      { id: 'dashboard', href: 'dashboard.html', label: 'Dashboard' },
      { id: 'staff', href: 'staff.html', label: 'Staff Management' },
      { id: 'products', href: 'products.html', label: 'Products' },
      { id: 'categories', href: 'categories.html', label: 'Categories' },
      { id: 'inventory', href: 'inventory.html', label: 'Inventory' },
      { id: 'orders', href: 'orders.html', label: 'Orders' },
      { id: 'payments', href: 'payments.html', label: 'Payments' },
      { id: 'reports', href: 'reports.html', label: 'Reports' },
      { id: 'settings', href: 'settings.html', label: 'Store Settings' },
    ];

    const sidebar = document.getElementById('sidebar');
    if (sidebar) {
      sidebar.innerHTML = `
        <div class="brand">
          <h1>SmartCart Admin</h1>
          <span>Store Administration</span>
        </div>
        <ul class="nav-links">
          ${navItems
            .map(
              (item) => `
            <li>
              <a href="${item.href}" class="${item.id === activePage ? 'active' : ''}">
                ${item.label}
              </a>
            </li>`
            )
            .join('')}
        </ul>
        <div class="sidebar-footer">
          <div class="sidebar-user">${this.escape(user.full_name)}</div>
          <div class="sidebar-role">${this.escape(user.staff_code || 'ADMIN')}</div>
          <button id="logout-btn" class="btn btn-secondary btn-sm" style="width:100%;">Sign Out</button>
        </div>
      `;
      document.getElementById('logout-btn').addEventListener('click', () => window.Auth.logout());
    }

    const titleEl = document.getElementById('page-title');
    if (titleEl) titleEl.textContent = pageTitle;

    return user;
  },

  escape(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  },

  formatMoney(val) {
    return `₹${Number(val || 0).toFixed(2)}`;
  },

  formatDate(val) {
    if (!val) return '-';
    return new Date(val).toLocaleString('en-IN');
  },
};
