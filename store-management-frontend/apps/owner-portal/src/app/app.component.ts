import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { API_GATEWAY_BASE_URL, StoreApiService } from '@store/api';
import { ProductDto } from '@store/models';

type OwnerNav =
  | 'dashboard'
  | 'companies'
  | 'branches'
  | 'users'
  | 'products'
  | 'pricing'
  | 'suppliers'
  | 'customers'
  | 'purchasing'
  | 'inventory'
  | 'transfers'
  | 'salesReports'
  | 'financialReports'
  | 'settings';

interface CompanyRow {
  id: string;
  code: string;
  name: string;
  taxId?: string;
  currencyCode: string;
  timeZone: string;
  isActive: boolean;
  createdAt?: string;
  isLive?: boolean;
}

interface StoreRow {
  id: string;
  code: string;
  name: string;
  address?: string;
  phone?: string;
  email?: string;
  isActive: boolean;
  isLive?: boolean;
}
interface BranchRow {
  id: string;
  storeId?: string;
  code: string;
  name: string;
  address?: string;
  phone?: string;
  syncNodeId: string;
  isHeadquarters: boolean;
  isActive: boolean;
  isLive?: boolean;
}
interface UserRow {
  id: string;
  username: string;
  fullName: string;
  email: string;
  phone?: string;
  roles: string[];
  branch?: string;
  isActive: boolean;
  isLive?: boolean;
}
interface RoleRow { id: string; name: string; description: string; permissions: string[]; }
interface SupplierRow {
  id: string;
  code: string;
  name: string;
  contactName?: string;
  phone?: string;
  email?: string;
  address?: string;
  country?: string;
  category?: string;
  description?: string;
  totalPurchase?: number;
  paidAmount?: number;
  lastPurchase?: string;
  isActive: boolean;
  isLive?: boolean;
}
interface CustomerRow {
  id: string;
  code: string;
  name: string;
  phone: string;
  email: string;
  type: 'Regular' | 'VIP' | 'Business';
  region: string;
  address: string;
  membershipLevel: 'Bronze' | 'Silver' | 'Gold' | 'Platinum';
  loyaltyPoints: number;
  joinDate: string;
  totalPurchases: number;
  lastPurchase: string;
  notes: string;
  isActive: boolean;
}
interface PurchaseOrderLine {
  productId?: string;
  productName: string;
  qty: number;
  unitPrice: number;
  orderedQuantity?: number;
  unitCost?: number;
}
interface PurchaseOrderRow {
  id: string;
  supplierId?: string;
  supplierName?: string;
  orderNumber: string;
  status: number;
  totalAmount: number;
  currency?: string;
  createdAt: string;
  expectedDate?: string;
  latestInvoiceId?: string;
  items?: PurchaseOrderLine[];
  isLive?: boolean;
}
interface StockTransferLine {
  productName: string;
  qty: number;
}
interface StockTransferRow {
  id: string;
  transferNo: string;
  date: string;
  fromStore: string;
  toStore: string;
  items: StockTransferLine[];
  status: 'Completed' | 'Pending' | 'In Progress' | 'Cancelled';
}
interface BalanceRow { id: string; warehouseId: string; productId: string; quantityOnHand: number; reorderLevel: number; averageCost: number; }
interface MovementRow { id: string; warehouseId: string; productId: string; deltaQuantity: number; balanceAfter: number; reason?: string; createdAt: string; }
interface SaleRow { id: string; receiptNumber: string; totalAmount: number; currency: string; status: number; completedAt: string; }
interface DailyClosingDto { transactionCount: number; grossSales: number; totalRefunds: number; netSales: number; }
interface PromotionRow {
  id: string;
  name: string;
  type: 'Percentage' | 'Fixed Amount' | 'BOGO' | 'Member';
  discountLabel: string;
  discountValue: number;
  startDate: string;
  endDate: string;
  status: 'Active' | 'Scheduled' | 'Upcoming' | 'Expired';
  stores: string;
  scope: string;
  minPurchase: number;
  priority: number;
  allowStacking: boolean;
}

interface OutboxSummary { totalPending: number; schemas: { schema: string; pending: number }[]; }
interface ModuleStatusCard { label: string; path: 'identity' | 'business' | 'products' | 'inventory' | 'purchases' | 'sales'; status: string; schema: string; }

const DEMO_BUSINESS_ID = '01a29780-7a0b-76c6-b709-60a7e3e6b127';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  styles: [`
    .shell { display: flex; min-height: 100vh; }

    /* Deep Navy Sidebar */
    .sidebar {
      width: 248px; flex-shrink: 0; background: var(--navy); color: #dbeafe;
      display: flex; flex-direction: column; padding: 16px 12px; height: 100vh;
      position: sticky; top: 0; overflow-y: auto;
    }
    .sidebar.light {
      background: #ffffff; color: #334155; border-right: 1px solid var(--border);
    }
    .sidebar.light .brand { border-bottom-color: var(--border); }
    .sidebar.light .brand-title { color: #0f172a; }
    .sidebar.light .nav-item { color: #475569; }
    .sidebar.light .nav-item:hover { background: #f1f5f9; color: #0f172a; }
    .sidebar.light .nav-item.active { background: var(--blue); color: #fff; }
    .sidebar.light .owner-foot { border-top-color: var(--border); color: #0f172a; }
    .sidebar.light .owner-foot small { color: var(--muted); }
    .sidebar.light .owner-avatar { background: #e2e8f0; color: #0f172a; }

    .brand { display: flex; align-items: flex-start; gap: 10px; padding: 4px 6px 16px; border-bottom: 1px solid rgba(255,255,255,0.08); margin-bottom: 10px; }
    .brand-icon {
      width: 36px; height: 36px; border-radius: 10px; background: var(--blue); color: #fff;
      display: grid; place-items: center; font-size: 18px; flex-shrink: 0;
    }
    .brand-title { font-size: 14px; font-weight: 800; color: #fff; line-height: 1.2; }
    .portal-pill {
      display: inline-block; margin-top: 5px; font-size: 10.5px; font-weight: 700;
      padding: 2px 9px; border-radius: 999px; background: var(--blue); color: #fff;
    }
    .nav-list { display: flex; flex-direction: column; gap: 2px; flex: 1; }
    .nav-item {
      display: flex; align-items: center; justify-content: space-between; width: 100%; border: none;
      background: transparent; color: #cbd5e1; font-size: 12.5px; font-weight: 500;
      padding: 9px 11px; border-radius: 9px; cursor: pointer; text-align: left;
      transition: background 0.15s, color 0.15s;
    }
    .nav-left { display: flex; align-items: center; gap: 9px; }
    .nav-item:hover { background: var(--navy-hover); color: #fff; }
    .nav-item.active { background: var(--blue); color: #fff; font-weight: 600; }

    .owner-foot {
      border-top: 1px solid rgba(255,255,255,0.1); padding-top: 12px; margin-top: 10px;
      display: flex; align-items: center; gap: 10px; color: #fff;
    }
    .owner-avatar {
      width: 34px; height: 34px; border-radius: 50%; background: #1e40af;
      display: grid; place-items: center; font-weight: 700; font-size: 12.5px;
    }
    .owner-foot small { display: block; color: #93c5fd; font-size: 11px; }

    /* Main */
    .main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .topbar {
      height: 58px; background: #fff; border-bottom: 1px solid var(--border);
      display: flex; align-items: center; justify-content: space-between; padding: 0 24px;
    }
    .top-right { display: flex; align-items: center; gap: 14px; font-size: 13px; color: #334155; }
    .bell { position: relative; font-size: 17px; cursor: pointer; }
    .bell-badge {
      position: absolute; top: -6px; right: -7px; background: var(--red); color: #fff;
      font-size: 9.5px; font-weight: 700; width: 16px; height: 16px; border-radius: 50%;
      display: grid; place-items: center;
    }

    .content { padding: 18px 24px 36px; display: flex; flex-direction: column; gap: 16px; }
    .breadcrumb { font-size: 12.5px; color: var(--muted); display: flex; align-items: center; gap: 6px; }
    .breadcrumb strong { color: var(--text); }

    .page-head { display: flex; justify-content: space-between; align-items: center; gap: 14px; }
    .head-left { display: flex; align-items: center; gap: 12px; }
    .head-icon {
      width: 44px; height: 44px; border-radius: 12px; background: var(--kpi-blue-bg);
      color: var(--kpi-blue-fg); display: grid; place-items: center; font-size: 22px;
    }
    .page-title { margin: 0; font-size: 22px; font-weight: 800; letter-spacing: -0.02em; }
    .page-sub { margin: 2px 0 0; font-size: 12.5px; color: var(--muted); }

    .btn-blue {
      border: none; background: var(--blue); color: #fff; font-size: 13px; font-weight: 700;
      padding: 10px 18px; border-radius: 9px; cursor: pointer; white-space: nowrap;
    }
    .btn-blue:hover { background: var(--blue-dark); }
    .btn-outline {
      border: 1px solid var(--border); background: #fff; color: var(--text);
      font-size: 13px; font-weight: 600; padding: 9px 16px; border-radius: 9px; cursor: pointer;
    }

    /* Pastel KPI Cards */
    .kpi-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
    .kpi-card {
      border-radius: 14px; padding: 16px 18px; display: flex; align-items: center; gap: 14px;
      border: 1px solid rgba(15, 23, 42, 0.04);
    }
    .kpi-card.blue { background: var(--kpi-blue-bg); color: var(--kpi-blue-fg); }
    .kpi-card.green { background: var(--kpi-green-bg); color: var(--kpi-green-fg); }
    .kpi-card.purple { background: var(--kpi-purple-bg); color: var(--kpi-purple-fg); }
    .kpi-card.orange { background: var(--kpi-orange-bg); color: var(--kpi-orange-fg); }
    .kpi-emoji { font-size: 30px; }
    .kpi-val { font-size: 24px; font-weight: 800; color: var(--text); line-height: 1.1; }
    .kpi-lbl { font-size: 12px; font-weight: 600; color: #334155; margin-top: 2px; }

    /* Filter Bar */
    .filter-card {
      background: #fff; border: 1px solid var(--border); border-radius: 12px;
      padding: 12px 14px; display: flex; flex-wrap: wrap; gap: 10px; align-items: center;
    }
    .filter-input {
      flex: 1; min-width: 220px; padding: 9px 12px; border: 1px solid var(--border);
      border-radius: 8px; font-size: 13px; outline: none;
    }
    .filter-select {
      padding: 9px 12px; border: 1px solid var(--border); border-radius: 8px;
      font-size: 13px; background: #fff; min-width: 130px;
    }

    /* Table Card */
    .table-card {
      background: #fff; border: 1px solid var(--border); border-radius: 14px; overflow: hidden;
      box-shadow: 0 1px 4px rgba(15, 23, 42, 0.03);
    }
    .data-table { width: 100%; border-collapse: collapse; }
    .data-table th {
      text-align: left; font-size: 12px; font-weight: 700; color: #334155;
      background: #f8fafc; padding: 12px 14px; border-bottom: 1px solid var(--border);
    }
    .data-table td { padding: 12px 14px; font-size: 13px; border-bottom: 1px solid #f1f5f9; vertical-align: middle; }
    .data-table tr:last-child td { border-bottom: none; }
    .data-table th.num, .data-table td.num { text-align: right; }

    .logo-chip {
      width: 38px; height: 32px; border-radius: 8px; display: grid; place-items: center;
      font-weight: 800; font-size: 12px; background: #eff6ff; color: #1d4ed8;
    }
    .curr-pill {
      display: inline-flex; align-items: center; gap: 5px; padding: 3px 10px; border-radius: 999px;
      background: #f1f5f9; font-size: 12px; font-weight: 700;
    }
    .status-pill {
      display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px;
      font-size: 11.5px; font-weight: 700;
    }
    .status-pill.active { background: #e6f7ee; color: #059669; }
    .status-pill.inactive { background: #eef2ff; color: #64748b; }
    .status-pill.low { background: #fef3c7; color: #b45309; }
    .dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }

    .actions { display: inline-flex; gap: 6px; }
    .act-btn {
      width: 30px; height: 30px; border: none; border-radius: 7px; color: #fff;
      display: grid; place-items: center; cursor: pointer; font-size: 13px;
    }
    .act-btn.blue { background: var(--blue); }
    .act-btn.red { background: var(--red); }

    .table-foot {
      padding: 12px 16px; border-top: 1px solid var(--border); display: flex;
      justify-content: space-between; align-items: center; font-size: 12.5px; color: var(--muted);
    }
    .pager { display: inline-flex; gap: 4px; }
    .page-btn {
      width: 30px; height: 30px; border: 1px solid var(--border); background: #fff;
      border-radius: 7px; font-size: 12px; font-weight: 600; cursor: pointer;
    }
    .page-btn.active { background: var(--blue); border-color: var(--blue); color: #fff; }

    .grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
    .perm-pill {
      display: inline-block; background: #eff6ff; color: #1d4ed8; font-size: 11.5px;
      font-weight: 600; padding: 4px 9px; border-radius: 6px; margin: 3px;
      font-family: ui-monospace, SFMono-Regular, monospace;
    }

    /* Modal */
    .modal-backdrop {
      position: fixed; inset: 0; background: rgba(15, 23, 42, 0.45);
      display: grid; place-items: center; z-index: 50; padding: 16px;
    }
    .modal {
      background: #fff; border-radius: 14px; padding: 22px; width: 100%; max-width: 460px;
      box-shadow: 0 20px 45px rgba(15, 23, 42, 0.25);
    }
    .modal label { display: block; font-size: 12px; font-weight: 700; color: #334155; margin: 10px 0 4px; }
    .modal input, .modal select {
      width: 100%; padding: 9px 11px; border: 1px solid var(--border); border-radius: 8px; font-size: 13px;
    }
    .modal-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }

    .toast {
      position: fixed; bottom: 20px; right: 20px; background: var(--navy); color: #fff;
      padding: 10px 16px; border-radius: 10px; font-size: 12.5px; font-weight: 600; z-index: 60;
    }

    @media (max-width: 1100px) {
      .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .grid-2 { grid-template-columns: 1fr; }
    }
    @media (max-width: 780px) {
      .sidebar { display: none; }
      .kpi-grid { grid-template-columns: 1fr; }
    }
  `],
  template: `
    <div class="shell">
      <!-- Deep Navy / Light Sidebar (All 14 Owner Menus) -->
      <aside class="sidebar" [class.light]="selectedTheme() === 'white-light'">
        <div class="brand">
          <div class="brand-icon">🛒</div>
          <div>
            <div class="brand-title">Store Management System</div>
            <span class="portal-pill">Owner Portal</span>
          </div>
        </div>

        <nav class="nav-list">
          @for (item of navItems; track item.key) {
            <button type="button" class="nav-item" [class.active]="activeNav() === item.key" (click)="switchNav(item.key)">
              <span class="nav-left"><span>{{ item.icon }}</span><span>{{ item.label }}</span></span>
            </button>
          }
        </nav>

        <div class="owner-foot">
          <div class="owner-avatar">OW</div>
          <div><strong style="font-size: 12.5px;">John Smith</strong><small>Owner · All Permissions</small></div>
        </div>
      </aside>

      <!-- Main Area -->
      <div class="main">
        <header class="topbar">
          <div style="font-size: 18px; color: #334155;">☰</div>
          <div class="top-right">
            <div style="display: inline-flex; align-items: center; gap: 6px; padding: 4px 8px; border: 1px solid var(--border); border-radius: 999px; background: #f8fafc;" title="Preview template colors">
              @for (t of themes; track t.key) {
                <button
                  type="button"
                  (click)="applyTheme(t.key)"
                  [title]="t.label + (t.key === 'navy-blue' ? ' (Original)' : '')"
                  [style.background]="'linear-gradient(135deg, ' + t.navy + ' 50%, ' + t.accent + ' 50%)'"
                  [style.outline]="selectedTheme() === t.key ? '2px solid ' + t.accent : 'none'"
                  [style.outlineOffset]="'2px'"
                  style="width: 18px; height: 18px; border-radius: 50%; border: 1px solid rgba(15,23,42,0.18); cursor: pointer; padding: 0;">
                </button>
              }
            </div>
            <select
              class="filter-select"
              style="min-width: 148px; padding: 6px 10px; font-size: 12px;"
              [ngModel]="selectedTheme()"
              (ngModelChange)="applyTheme($event)"
              title="Template color">
              @for (t of themes; track t.key) {
                <option [ngValue]="t.key">{{ t.key === 'navy-blue' ? '★ Original (' + t.label + ')' : t.label }}</option>
              }
            </select>
            <span class="bell" (click)="switchNav('settings')">🔔<span class="bell-badge">3</span></span>
            <span>🌐 English</span>
          </div>
        </header>

        <main class="content">
          <div class="breadcrumb">
            <span>🏠 Home</span><span>›</span><strong>{{ activeMenuLabel() }}</strong>
          </div>

          @switch (activeNav()) {
            @case ('companies') {
              <div class="page-head">
                <div class="head-left">
                  <div class="head-icon">🏢</div>
                  <div>
                    <h1 class="page-title">Company Management</h1>
                    <p class="page-sub">Manage your companies and business entities</p>
                  </div>
                </div>
                <button type="button" class="btn-blue" (click)="openAddCompany()">+ Add Company</button>
              </div>

              <!-- 4 Pastel KPI Cards -->
              <section class="kpi-grid">
                <div class="kpi-card blue"><div class="kpi-emoji">🏢</div><div><div class="kpi-val">{{ allCompanies().length }}</div><div class="kpi-lbl">Total Companies</div></div></div>
                <div class="kpi-card green"><div class="kpi-emoji">🏪</div><div><div class="kpi-val">{{ stores().length || 7 }}</div><div class="kpi-lbl">Total Stores</div></div></div>
                <div class="kpi-card purple"><div class="kpi-emoji">🔀</div><div><div class="kpi-val">{{ branches().length || 12 }}</div><div class="kpi-lbl">Total Branches</div></div></div>
                <div class="kpi-card orange"><div class="kpi-emoji">👥</div><div><div class="kpi-val">{{ users().length || 245 }}</div><div class="kpi-lbl">Total Employees</div></div></div>
              </section>

              <!-- Filter Bar -->
              <section class="filter-card">
                <input class="filter-input" type="text" [(ngModel)]="companySearch" placeholder="🔍 Search company name, tax number..." />
                <select class="filter-select" [(ngModel)]="statusFilter">
                  <option value="all">All Status</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
                <select class="filter-select" [(ngModel)]="currencyFilter">
                  <option value="all">All Currency</option>
                  <option value="USD">USD</option>
                  <option value="KHR">KHR</option>
                </select>
                <button type="button" class="btn-blue" (click)="loadAll()">Search</button>
                <button type="button" class="btn-outline" (click)="resetFilters()">↻ Reset</button>
              </section>

              <!-- Companies Table -->
              <section class="table-card">
                <div style="overflow-x: auto;">
                  <table class="data-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Company Logo</th>
                        <th>Company Name</th>
                        <th>Registration No.</th>
                        <th>Tax Number</th>
                        <th>Default Currency</th>
                        <th>Status</th>
                        <th>Created At</th>
                        <th class="num">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (c of filteredCompanies(); track c.id; let i = $index) {
                        <tr>
                          <td>{{ i + 1 }}</td>
                          <td><div class="logo-chip">{{ c.name.slice(0, 2).toUpperCase() }}</div></td>
                          <td>
                            <strong>{{ c.name }}</strong>
                            @if (c.isLive) { <span class="status-pill active" style="margin-left: 6px; font-size: 9.5px;">LIVE</span> }
                          </td>
                          <td><code>{{ c.code }}</code></td>
                          <td><code>{{ c.taxId || '—' }}</code></td>
                          <td><span class="curr-pill">{{ c.currencyCode === 'KHR' ? '🇰🇭 KHR' : '🇺🇸 USD' }}</span></td>
                          <td>
                            <span class="status-pill" [class.active]="c.isActive" [class.inactive]="!c.isActive">
                              <span class="dot"></span>{{ c.isActive ? 'Active' : 'Inactive' }}
                            </span>
                          </td>
                          <td style="font-size: 12px; color: #475569;">{{ c.createdAt ? (c.createdAt | date: 'MMM d, y · h:mm a') : '—' }}</td>
                          <td class="num">
                            <div class="actions">
                              <button type="button" class="act-btn blue" title="Edit" (click)="openEditCompany(c)">✎</button>
                              <button type="button" class="act-btn blue" title="View" (click)="viewingCompany.set(c)">👁</button>
                              <button type="button" class="act-btn red" title="Delete" (click)="openDeleteConfirm(c)">🗑</button>
                            </div>
                          </td>
                        </tr>
                      } @empty {
                        <tr><td colspan="9" style="text-align: center; color: var(--muted); padding: 24px;">No companies match your filters.</td></tr>
                      }
                    </tbody>
                  </table>
                </div>
                <div class="table-foot">
                  <span>Showing 1 to {{ filteredCompanies().length }} of {{ allCompanies().length }} entries</span>
                  <div class="pager">
                    <button type="button" class="page-btn">«</button>
                    <button type="button" class="page-btn">‹</button>
                    <button type="button" class="page-btn active">1</button>
                    <button type="button" class="page-btn">›</button>
                    <button type="button" class="page-btn">»</button>
                  </div>
                </div>
              </section>
            }

            @case ('dashboard') {
              <section class="kpi-grid">
                <div class="kpi-card blue"><div class="kpi-emoji">🏢</div><div><div class="kpi-val">{{ allCompanies().length }}</div><div class="kpi-lbl">Companies</div></div></div>
                <div class="kpi-card green"><div class="kpi-emoji">💰</div><div><div class="kpi-val">{{ (closing()?.netSales ?? 0) | currency }}</div><div class="kpi-lbl">Today's Net Sales</div></div></div>
                <div class="kpi-card purple"><div class="kpi-emoji">📦</div><div><div class="kpi-val">{{ liveProducts().length }}</div><div class="kpi-lbl">Live Products</div></div></div>
                <div class="kpi-card orange"><div class="kpi-emoji">🧾</div><div><div class="kpi-val">{{ purchaseOrders().length }}</div><div class="kpi-lbl">Purchase Orders</div></div></div>
              </section>
              <section class="table-card" style="padding: 18px 20px;">
                <h3 style="margin: 0 0 8px;">Owner Portal Quick Access</h3>
                <p style="margin: 0; font-size: 13px; color: var(--muted);">Use the left menu to manage all 14 areas — including Companies, Branches, Users, Products, Purchasing (8-step workflow), Inventory, and Reports.</p>
              </section>
            }

            @case ('branches') {
              <div class="page-head">
                <div class="head-left">
                  <div class="head-icon">🏪</div>
                  <div>
                    <h1 class="page-title">Store and Branch Management</h1>
                    <p class="page-sub">Manage your stores and branches across all companies</p>
                  </div>
                </div>
                <button type="button" class="btn-blue" (click)="openAddStore()">+ Add Store</button>
              </div>

              <!-- 4 Pastel KPI Cards -->
              <section class="kpi-grid">
                <div class="kpi-card blue"><div class="kpi-emoji">🏪</div><div><div class="kpi-val">{{ allStores().length }}</div><div class="kpi-lbl">Total Stores</div></div></div>
                <div class="kpi-card green"><div class="kpi-emoji">🔀</div><div><div class="kpi-val">{{ allBranches().length }}</div><div class="kpi-lbl">Total Branches</div></div></div>
                <div class="kpi-card purple"><div class="kpi-emoji">📍</div><div><div class="kpi-val">{{ activeBranchesCount() }}</div><div class="kpi-lbl">Active Branches</div></div></div>
                <div class="kpi-card orange"><div class="kpi-emoji">⏸</div><div><div class="kpi-val">{{ inactiveBranchesCount() }}</div><div class="kpi-lbl">Inactive Branches</div></div></div>
              </section>

              <!-- 2-Column Master-Detail Split -->
              <section style="display: grid; grid-template-columns: minmax(280px, 340px) minmax(0, 1fr); gap: 16px; align-items: start;">
                <!-- Left: Stores List -->
                <div class="table-card" style="padding: 14px;">
                  <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 12px;">
                    <strong style="font-size: 14px;">🏪 Stores</strong>
                    <input
                      type="text"
                      [(ngModel)]="storeSearch"
                      placeholder="Search store name..."
                      style="flex: 1; min-width: 0; padding: 7px 10px; border: 1px solid var(--border); border-radius: 8px; font-size: 12.5px;" />
                  </div>

                  <div style="display: flex; flex-direction: column; gap: 8px;">
                    @for (s of filteredStores(); track s.id) {
                      <button
                        type="button"
                        (click)="selectedStoreId.set(s.id)"
                        [style.borderColor]="selectedStore()?.id === s.id ? 'var(--blue)' : 'var(--border)'"
                        [style.background]="selectedStore()?.id === s.id ? '#eff6ff' : '#fff'"
                        style="display: flex; align-items: center; justify-content: space-between; gap: 10px; width: 100%; border: 1.5px solid var(--border); border-radius: 11px; padding: 10px; cursor: pointer; text-align: left;">
                        <div style="display: flex; align-items: center; gap: 10px; min-width: 0;">
                          <div class="logo-chip" style="width: 42px; height: 38px; flex-shrink: 0;">{{ s.code.slice(0, 2) }}</div>
                          <div style="min-width: 0;">
                            <div style="font-weight: 700; font-size: 13px; color: var(--text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">{{ s.name }}</div>
                            <div style="font-size: 11px; color: var(--muted);">{{ s.code }} · {{ branchCountForStore(s.id) }} Branches</div>
                          </div>
                        </div>
                        <div style="display: flex; align-items: center; gap: 6px; flex-shrink: 0;">
                          <span class="status-pill" [class.active]="s.isActive" [class.inactive]="!s.isActive" style="font-size: 10.5px;">
                            {{ s.isActive ? 'Active' : 'Inactive' }}
                          </span>
                          <span style="color: #64748b; font-weight: 700;">›</span>
                        </div>
                      </button>
                    } @empty {
                      <p style="font-size: 12.5px; color: var(--muted); text-align: center; padding: 16px 0;">No stores match.</p>
                    }
                  </div>

                  <div class="table-foot" style="padding: 10px 4px 0; margin-top: 10px;">
                    <span>Showing 1 to {{ filteredStores().length }} of {{ allStores().length }}</span>
                    <div class="pager"><button type="button" class="page-btn active">1</button></div>
                  </div>
                </div>

                <!-- Right: Selected Store Detail -->
                @if (selectedStore(); as st) {
                  <div class="table-card" style="padding: 16px 18px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 12px;">
                      <div style="display: flex; align-items: center; gap: 10px;">
                        <span style="font-size: 22px;">🏪</span>
                        <h2 style="margin: 0; font-size: 18px; font-weight: 800;">{{ st.name }}</h2>
                        <span class="status-pill" [class.active]="st.isActive" [class.inactive]="!st.isActive">
                          <span class="dot"></span>{{ st.isActive ? 'Active' : 'Inactive' }}
                        </span>
                      </div>
                      <div class="actions">
                        <button type="button" class="btn-blue" style="padding: 7px 12px; font-size: 12px;" (click)="openEditStore(st)">✎ Edit</button>
                        <button type="button" class="btn-blue" style="padding: 7px 12px; font-size: 12px;" (click)="storeDetailTab.set('info')">👁 View</button>
                        <button type="button" class="act-btn red" style="width: auto; padding: 0 12px; font-size: 12px; font-weight: 700;" (click)="requestDelete('store', st.id, st.name + ' (' + st.code + ')', st.isLive, st)">🗑 Delete</button>
                      </div>
                    </div>

                    <!-- Tabs -->
                    <div style="display: flex; gap: 18px; border-bottom: 1px solid var(--border); margin-bottom: 12px; font-size: 13px; font-weight: 600;">
                      <button type="button" (click)="storeDetailTab.set('branches')"
                        style="border: none; background: none; padding: 8px 2px; cursor: pointer;"
                        [style.color]="storeDetailTab() === 'branches' ? 'var(--blue)' : 'var(--muted)'"
                        [style.borderBottom]="storeDetailTab() === 'branches' ? '2px solid var(--blue)' : '2px solid transparent'">
                        🔀 Branch List
                      </button>
                      <button type="button" (click)="storeDetailTab.set('info')"
                        style="border: none; background: none; padding: 8px 2px; cursor: pointer;"
                        [style.color]="storeDetailTab() === 'info' ? 'var(--blue)' : 'var(--muted)'"
                        [style.borderBottom]="storeDetailTab() === 'info' ? '2px solid var(--blue)' : '2px solid transparent'">
                        ℹ Store Information
                      </button>
                      <button type="button" (click)="storeDetailTab.set('settings')"
                        style="border: none; background: none; padding: 8px 2px; cursor: pointer;"
                        [style.color]="storeDetailTab() === 'settings' ? 'var(--blue)' : 'var(--muted)'"
                        [style.borderBottom]="storeDetailTab() === 'settings' ? '2px solid var(--blue)' : '2px solid transparent'">
                        ⚙ Settings
                      </button>
                    </div>

                    @if (storeDetailTab() === 'branches') {
                      <div style="display: flex; justify-content: flex-end; gap: 8px; margin-bottom: 10px;">
                        <button type="button" class="btn-blue" style="padding: 7px 14px; font-size: 12px;" (click)="openAddBranch()">+ Add Branch</button>
                        <button type="button" class="btn-outline" style="padding: 6px 10px; font-size: 12px;" (click)="loadAll()">↻</button>
                      </div>

                      <div style="overflow-x: auto;">
                        <table class="data-table">
                          <thead>
                            <tr><th>#</th><th>Branch Name</th><th>Branch Code</th><th>Address</th><th>Status</th><th class="num">Actions</th></tr>
                          </thead>
                          <tbody>
                            @for (b of branchesForSelectedStore(); track b.id; let idx = $index) {
                              <tr>
                                <td>{{ idx + 1 }}</td>
                                <td><strong>{{ b.name }}</strong></td>
                                <td><code>{{ b.code }}</code></td>
                                <td style="color: #475569;">{{ b.address || 'Phnom Penh, Cambodia' }}</td>
                                <td>
                                  <span class="status-pill" [class.active]="b.isActive" [class.inactive]="!b.isActive">
                                    <span class="dot"></span>{{ b.isActive ? 'Active' : 'Inactive' }}
                                  </span>
                                </td>
                                <td class="num">
                                  <div class="actions">
                                    <button type="button" class="act-btn blue" title="Edit" (click)="openEditBranch(b)">✎</button>
                                    <button type="button" class="act-btn blue" title="View" (click)="notify(b.name + ' · Node: ' + b.syncNodeId)">👁</button>
                                    <button type="button" class="act-btn red" title="Delete" (click)="requestDelete('branch', b.id, b.name + ' (' + b.code + ')', b.isLive, b)">🗑</button>
                                  </div>
                                </td>
                              </tr>
                            } @empty {
                              <tr><td colspan="6" style="text-align: center; color: var(--muted); padding: 18px;">No branches yet — click + Add Branch.</td></tr>
                            }
                          </tbody>
                        </table>
                      </div>
                    } @else if (storeDetailTab() === 'info') {
                      <div style="display: grid; grid-template-columns: 140px 1fr; row-gap: 8px; font-size: 13px; padding: 8px 0;">
                        <span style="color: var(--muted);">Store Code</span><code>{{ st.code }}</code>
                        <span style="color: var(--muted);">Store Name</span><strong>{{ st.name }}</strong>
                        <span style="color: var(--muted);">Address</span><span>{{ st.address || 'No. 123, Monivong Blvd, Phnom Penh, Cambodia' }}</span>
                        <span style="color: var(--muted);">Phone</span><span>{{ st.phone || '+855 12 345 678' }}</span>
                        <span style="color: var(--muted);">Email</span><span>{{ st.email || 'info@store.com' }}</span>
                      </div>
                    } @else {
                      <p style="font-size: 13px; color: var(--muted); margin: 8px 0;">
                        Hybrid sync node, POS register limit, and branch receipt template settings for <strong>{{ st.name }}</strong>.
                      </p>
                    }

                    <!-- Bottom Store Info Preview Strip -->
                    <div style="margin-top: 14px; padding: 12px 14px; background: #f8fafc; border: 1px solid var(--border); border-radius: 11px; display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; font-size: 12px;">
                      <div>
                        <strong style="display: block; color: var(--blue); margin-bottom: 2px;">📍 Store Address</strong>
                        <span style="color: #334155;">{{ st.address || 'No. 123, Monivong Blvd, Phnom Penh, Cambodia' }}</span>
                      </div>
                      <div>
                        <strong style="display: block; color: var(--blue); margin-bottom: 2px;">📞 Contact Phone</strong>
                        <span style="color: #334155;">{{ st.phone || '+855 12 345 678' }}</span>
                      </div>
                      <div>
                        <strong style="display: block; color: var(--blue); margin-bottom: 2px;">✉ Email</strong>
                        <span style="color: #334155;">{{ st.email || 'info@abcretail.com' }}</span>
                      </div>
                    </div>
                  </div>
                }
              </section>
            }

            @case ('users') {
              <div class="page-head">
                <div class="head-left">
                  <div class="head-icon">👥</div>
                  <div>
                    <h1 class="page-title">User Management</h1>
                    <p class="page-sub">Manage system users, roles and permissions</p>
                  </div>
                </div>
                <button type="button" class="btn-blue" (click)="openAddUser()">+ Add User</button>
              </div>

              <!-- 4 Pastel KPI Cards -->
              <section class="kpi-grid">
                <div class="kpi-card blue"><div class="kpi-emoji">👥</div><div><div class="kpi-val">{{ allUsers().length }}</div><div class="kpi-lbl">Total Users</div></div></div>
                <div class="kpi-card green"><div class="kpi-emoji">🛡</div><div><div class="kpi-val">{{ activeUsersCount() }}</div><div class="kpi-lbl">Active Users</div></div></div>
                <div class="kpi-card purple"><div class="kpi-emoji">🚫</div><div><div class="kpi-val">{{ inactiveUsersCount() }}</div><div class="kpi-lbl">Inactive Users</div></div></div>
                <div class="kpi-card orange"><div class="kpi-emoji">🔑</div><div><div class="kpi-val">{{ roles().length || 7 }}</div><div class="kpi-lbl">Total Roles</div></div></div>
              </section>

              <!-- Filter Bar -->
              <section class="filter-card">
                <input class="filter-input" type="text" [(ngModel)]="userSearch" placeholder="🔍 Search by name, email or username..." />
                <select class="filter-select" [(ngModel)]="userRoleFilter">
                  <option value="all">All Roles</option>
                  <option value="Super Admin">Super Admin</option>
                  <option value="Owner">Owner</option>
                  <option value="Manager">Manager</option>
                  <option value="Cashier">Cashier</option>
                  <option value="Inventory">Inventory</option>
                  <option value="Accountant">Accountant</option>
                  <option value="Sales">Sales</option>
                  <option value="Purchasing">Purchasing</option>
                </select>
                <select class="filter-select" [(ngModel)]="userStatusFilter">
                  <option value="all">All Status</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
                <button type="button" class="btn-blue" (click)="loadAll()">Search</button>
                <button type="button" class="btn-outline" (click)="resetUserFilters()">↻ Reset</button>
              </section>

              <!-- 2-Column Table + User Details Card -->
              <section style="display: grid; grid-template-columns: minmax(0, 1.8fr) minmax(290px, 1fr); gap: 16px; align-items: start;">
                <div class="table-card">
                  <div style="overflow-x: auto;">
                    <table class="data-table">
                      <thead>
                        <tr><th>#</th><th>Avatar</th><th>Full Name</th><th>Username</th><th>Email</th><th>Role(s)</th><th>Status</th><th class="num">Actions</th></tr>
                      </thead>
                      <tbody>
                        @for (u of filteredUsers(); track u.id; let i = $index) {
                          <tr
                            (click)="selectedUserId.set(u.id)"
                            [style.background]="selectedUser()?.id === u.id ? '#eff6ff' : null"
                            style="cursor: pointer;">
                            <td>{{ i + 1 }}</td>
                            <td><div class="logo-chip" style="border-radius: 50%; width: 32px; height: 32px;">{{ u.fullName.slice(0, 2).toUpperCase() }}</div></td>
                            <td><strong>{{ u.fullName }}</strong></td>
                            <td><code>{{ u.username }}</code></td>
                            <td style="font-size: 12px; color: #475569;">{{ u.email }}</td>
                            <td>
                              <span class="status-pill" [style.background]="roleBadgeStyle(u.roles[0] || 'User').bg" [style.color]="roleBadgeStyle(u.roles[0] || 'User').fg">
                                {{ u.roles[0] || 'User' }}
                              </span>
                            </td>
                            <td>
                              <span class="status-pill" [class.active]="u.isActive" [class.inactive]="!u.isActive">
                                <span class="dot"></span>{{ u.isActive ? 'Active' : 'Inactive' }}
                              </span>
                            </td>
                            <td class="num" (click)="$event.stopPropagation()">
                              <div class="actions">
                                <button type="button" class="act-btn blue" title="View" (click)="selectedUserId.set(u.id)">👁</button>
                                <button type="button" class="act-btn blue" title="Edit" (click)="openEditUser(u)">✎</button>
                                <button type="button" class="act-btn red" title="Delete" (click)="requestDelete('user', u.id, u.fullName + ' (' + u.username + ')', u.isLive, u)">🗑</button>
                              </div>
                            </td>
                          </tr>
                        } @empty {
                          <tr><td colspan="8" style="text-align: center; color: var(--muted); padding: 20px;">No users match your filters.</td></tr>
                        }
                      </tbody>
                    </table>
                  </div>
                  <div class="table-foot">
                    <span>Showing 1 to {{ filteredUsers().length }} of {{ allUsers().length }} entries</span>
                    <div class="pager"><button type="button" class="page-btn active">1</button></div>
                  </div>
                </div>

                @if (selectedUser(); as su) {
                  <div class="table-card" style="padding: 16px 18px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 14px;">
                      <strong style="font-size: 14px;">👤 User Details</strong>
                      <div class="actions">
                        <button type="button" class="btn-blue" style="padding: 5px 10px; font-size: 11.5px;" (click)="openEditUser(su)">✎ Edit</button>
                        <button type="button" class="btn-blue" style="padding: 5px 10px; font-size: 11.5px;" (click)="notify('Password reset link sent to ' + su.email)">🔒 Reset</button>
                      </div>
                    </div>

                    <div style="display: flex; align-items: center; gap: 14px; margin-bottom: 14px;">
                      <div style="width: 58px; height: 58px; border-radius: 50%; background: var(--kpi-blue-bg); color: var(--kpi-blue-fg); display: grid; place-items: center; font-weight: 800; font-size: 18px; flex-shrink: 0;">
                        {{ su.fullName.slice(0, 2).toUpperCase() }}
                      </div>
                      <div style="font-size: 12.5px; color: #475569;">
                        <div style="display: flex; align-items: center; gap: 8px;">
                          <strong style="font-size: 16px; color: var(--text);">{{ su.fullName }}</strong>
                          <span class="status-pill" [class.active]="su.isActive" [class.inactive]="!su.isActive" style="font-size: 10.5px;">{{ su.isActive ? 'Active' : 'Inactive' }}</span>
                        </div>
                        <div style="margin-top: 3px;">✉ {{ su.email }}</div>
                        <div>📞 {{ su.phone || '+855 12 345 678' }}</div>
                        <div>Username: <code>{{ su.username }}</code></div>
                      </div>
                    </div>

                    <!-- Sub-tabs -->
                    <div style="display: flex; gap: 14px; border-bottom: 1px solid var(--border); margin-bottom: 12px; font-size: 12.5px; font-weight: 600;">
                      <button type="button" (click)="userDetailTab.set('roles')" style="border: none; background: none; padding: 7px 2px; cursor: pointer;"
                        [style.color]="userDetailTab() === 'roles' ? 'var(--blue)' : 'var(--muted)'"
                        [style.borderBottom]="userDetailTab() === 'roles' ? '2px solid var(--blue)' : '2px solid transparent'">
                        Roles
                      </button>
                      <button type="button" (click)="userDetailTab.set('branches')" style="border: none; background: none; padding: 7px 2px; cursor: pointer;"
                        [style.color]="userDetailTab() === 'branches' ? 'var(--blue)' : 'var(--muted)'"
                        [style.borderBottom]="userDetailTab() === 'branches' ? '2px solid var(--blue)' : '2px solid transparent'">
                        Branches
                      </button>
                      <button type="button" (click)="userDetailTab.set('activity')" style="border: none; background: none; padding: 7px 2px; cursor: pointer;"
                        [style.color]="userDetailTab() === 'activity' ? 'var(--blue)' : 'var(--muted)'"
                        [style.borderBottom]="userDetailTab() === 'activity' ? '2px solid var(--blue)' : '2px solid transparent'">
                        Activity Log
                      </button>
                    </div>

                    @if (userDetailTab() === 'roles') {
                      <div style="font-size: 12px; font-weight: 700; margin-bottom: 8px;">Assigned Roles</div>
                      <div style="display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 14px;">
                        @for (r of su.roles; track r) {
                          <span class="perm-pill">{{ r }}</span>
                        }
                      </div>
                    } @else if (userDetailTab() === 'branches') {
                      <p style="font-size: 12.5px; color: var(--muted); margin: 6px 0 14px;">
                        Assigned Branch: <strong>{{ su.branch || 'Downtown Branch' }}</strong>
                      </p>
                    } @else {
                      <p style="font-size: 12.5px; color: var(--muted); margin: 6px 0 14px;">
                        Last login: Today · Shift check-in &amp; POS permissions verified.
                      </p>
                    }

                    <div style="padding: 10px 12px; background: #f8fafc; border: 1px solid var(--border); border-radius: 10px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; font-size: 11px;">
                      <div><strong style="display: block; color: var(--blue);">Company</strong>ABC Retail Co.</div>
                      <div><strong style="display: block; color: var(--blue);">Store</strong>ABC Retail Store</div>
                      <div><strong style="display: block; color: var(--blue);">Branches</strong>3 Branches</div>
                    </div>
                  </div>
                }
              </section>
            }

            @case ('products') {
              <div class="page-head">
                <div class="head-left">
                  <div class="head-icon">📦</div>
                  <div>
                    <h1 class="page-title">Product Management</h1>
                    <p class="page-sub">Manage products, categories, and pricing</p>
                  </div>
                </div>
                <button type="button" class="btn-blue" (click)="openAddProduct()">+ Add Product</button>
              </div>

              <!-- 4 Pastel KPI Cards -->
              <section class="kpi-grid">
                <div class="kpi-card blue"><div class="kpi-emoji">📦</div><div><div class="kpi-val">{{ liveProducts().length }}</div><div class="kpi-lbl">Total Products</div></div></div>
                <div class="kpi-card green"><div class="kpi-emoji">🏷</div><div><div class="kpi-val">{{ categories().length }}</div><div class="kpi-lbl">Categories</div></div></div>
                <div class="kpi-card purple"><div class="kpi-emoji">📊</div><div><div class="kpi-val">{{ inStockProductsCount() }}</div><div class="kpi-lbl">In Stock</div></div></div>
                <div class="kpi-card orange"><div class="kpi-emoji">⚠</div><div><div class="kpi-val">{{ lowStockProductsCount() }}</div><div class="kpi-lbl">Low Stock Items</div></div></div>
              </section>

              <!-- Filter Bar -->
              <section class="filter-card">
                <input class="filter-input" type="text" [(ngModel)]="productSearch" placeholder="🔍 Search by product name, SKU or barcode..." />
                <select class="filter-select" [(ngModel)]="productCategoryFilter">
                  <option value="all">All Category</option>
                  @for (cat of categories(); track cat.id) {
                    <option [ngValue]="cat.id">{{ cat.name }}</option>
                  }
                </select>
                <select class="filter-select" [(ngModel)]="productStatusFilter">
                  <option value="all">All Status</option>
                  <option value="active">Active</option>
                  <option value="low">Low Stock (≤ 5)</option>
                  <option value="out">Out of Stock (0)</option>
                </select>
                <button type="button" class="btn-blue" (click)="loadAll()">Search</button>
                <button type="button" class="btn-outline" (click)="resetProductFilters()">↻ Reset</button>
              </section>

              <!-- 2-Column Table + Product Details -->
              <section style="display: grid; grid-template-columns: minmax(0, 1.85fr) minmax(290px, 1fr); gap: 16px; align-items: start;">
                <div class="table-card">
                  <div style="overflow-x: auto;">
                    <table class="data-table">
                      <thead>
                        <tr><th>#</th><th>Image</th><th>Product Name</th><th>SKU</th><th>Category</th><th class="num">Price (USD)</th><th class="num">Stock</th><th>Status</th><th class="num">Actions</th></tr>
                      </thead>
                      <tbody>
                        @for (p of filteredProducts(); track p.id; let i = $index) {
                          <tr
                            (click)="selectedProductId.set(p.id)"
                            [style.background]="selectedProduct()?.id === p.id ? '#eff6ff' : null"
                            style="cursor: pointer;">
                            <td>{{ i + 1 }}</td>
                            <td><div class="logo-chip" style="width: 34px; height: 32px; font-size: 16px;">{{ productEmoji(p.name) }}</div></td>
                            <td><strong>{{ p.name }}</strong></td>
                            <td><code>{{ p.sku }}</code></td>
                            <td>{{ categoryName(p.categoryId) }}</td>
                            <td class="num"><strong>{{ p.basePrice | currency }}</strong></td>
                            <td class="num" [style.color]="stockForProduct(p.id) <= 5 ? (stockForProduct(p.id) === 0 ? '#dc2626' : '#d97706') : '#059669'">
                              <strong>{{ stockForProduct(p.id) }}</strong>
                            </td>
                            <td>
                              @if (stockForProduct(p.id) <= 0) {
                                <span class="status-pill" style="background: #fee2e2; color: #b91c1c;"><span class="dot"></span>Out of Stock</span>
                              } @else if (stockForProduct(p.id) <= 5) {
                                <span class="status-pill low"><span class="dot"></span>Low Stock</span>
                              } @else {
                                <span class="status-pill active"><span class="dot"></span>Active</span>
                              }
                            </td>
                            <td class="num" (click)="$event.stopPropagation()">
                              <div class="actions">
                                <button type="button" class="act-btn blue" title="View" (click)="selectedProductId.set(p.id)">👁</button>
                                <button type="button" class="act-btn blue" title="Edit" (click)="openEditProduct(p)">✎</button>
                                <button type="button" class="act-btn red" title="Delete" (click)="requestDelete('product', p.id, p.name, true)">🗑</button>
                              </div>
                            </td>
                          </tr>
                        } @empty {
                          <tr><td colspan="9" style="text-align: center; color: var(--muted); padding: 20px;">No products match your filters.</td></tr>
                        }
                      </tbody>
                    </table>
                  </div>
                  <div class="table-foot">
                    <span>Showing 1 to {{ filteredProducts().length }} of {{ liveProducts().length }} entries</span>
                    <div class="pager"><button type="button" class="page-btn active">1</button></div>
                  </div>
                </div>

                @if (selectedProduct(); as sp) {
                  <div class="table-card" style="padding: 16px 18px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 12px;">
                      <strong style="font-size: 14px;">📦 Product Details</strong>
                      <div class="actions">
                        <button type="button" class="btn-blue" style="padding: 5px 10px; font-size: 11.5px;" (click)="openEditProduct(sp)">✎ Edit</button>
                        <button type="button" class="act-btn red" style="width: auto; padding: 0 10px; font-size: 11.5px;" (click)="requestDelete('product', sp.id, sp.name, true)">🗑 Delete</button>
                      </div>
                    </div>

                    <div style="display: flex; align-items: center; gap: 14px; margin-bottom: 14px;">
                      <div style="width: 68px; height: 68px; border-radius: 14px; background: #eff6ff; display: grid; place-items: center; font-size: 34px; flex-shrink: 0;">
                        {{ productEmoji(sp.name) }}
                      </div>
                      <div style="font-size: 12.5px; color: #475569;">
                        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                          <strong style="font-size: 16px; color: var(--text);">{{ sp.name }}</strong>
                          <span class="status-pill active" style="font-size: 10.5px;">Active</span>
                        </div>
                        <div style="margin-top: 3px;">SKU: <code>{{ sp.sku }}</code></div>
                        <div>Barcode: <code>{{ sp.barcode }}</code></div>
                        <div>Category: <strong>{{ categoryName(sp.categoryId) }}</strong></div>
                        <div>Unit: <strong>{{ sp.unitCode }}</strong></div>
                      </div>
                    </div>

                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; padding: 10px 12px; background: #f8fafc; border: 1px solid var(--border); border-radius: 10px; font-size: 12.5px; margin-bottom: 12px;">
                      <div><span style="color: var(--muted); display: block; font-size: 11px;">Selling Price</span><strong style="font-size: 15px; color: #059669;">{{ sp.basePrice | currency }}</strong></div>
                      <div><span style="color: var(--muted); display: block; font-size: 11px;">Cost Price</span><strong style="font-size: 15px;">{{ sp.costPrice | currency }}</strong></div>
                      <div><span style="color: var(--muted); display: block; font-size: 11px;">Current Stock</span><strong style="font-size: 15px;">{{ stockForProduct(sp.id) }}</strong></div>
                      <div><span style="color: var(--muted); display: block; font-size: 11px;">Warehouse</span><strong>Main Warehouse</strong></div>
                    </div>

                    <div style="display: flex; gap: 14px; border-bottom: 1px solid var(--border); margin-bottom: 10px; font-size: 12.5px; font-weight: 600;">
                      <button type="button" (click)="productDetailTab.set('desc')" style="border: none; background: none; padding: 6px 2px; cursor: pointer;"
                        [style.color]="productDetailTab() === 'desc' ? 'var(--blue)' : 'var(--muted)'"
                        [style.borderBottom]="productDetailTab() === 'desc' ? '2px solid var(--blue)' : '2px solid transparent'">
                        Description
                      </button>
                      <button type="button" (click)="productDetailTab.set('pricing')" style="border: none; background: none; padding: 6px 2px; cursor: pointer;"
                        [style.color]="productDetailTab() === 'pricing' ? 'var(--blue)' : 'var(--muted)'"
                        [style.borderBottom]="productDetailTab() === 'pricing' ? '2px solid var(--blue)' : '2px solid transparent'">
                        Pricing
                      </button>
                      <button type="button" (click)="productDetailTab.set('stock')" style="border: none; background: none; padding: 6px 2px; cursor: pointer;"
                        [style.color]="productDetailTab() === 'stock' ? 'var(--blue)' : 'var(--muted)'"
                        [style.borderBottom]="productDetailTab() === 'stock' ? '2px solid var(--blue)' : '2px solid transparent'">
                        Stock
                      </button>
                    </div>

                    @if (productDetailTab() === 'desc') {
                      <p style="font-size: 12.5px; color: #475569; margin: 4px 0;">
                        {{ sp.description || 'Quality retail product available across all branches.' }}
                      </p>
                    } @else if (productDetailTab() === 'pricing') {
                      <p style="font-size: 12.5px; color: #475569; margin: 4px 0;">
                        Margin: <strong>{{ productMargin(sp) }}%</strong> · Base Price: <strong>{{ sp.basePrice | currency }}</strong> · Cost: <strong>{{ sp.costPrice | currency }}</strong>
                      </p>
                    } @else {
                      <p style="font-size: 12.5px; color: #475569; margin: 4px 0;">
                        Available in Main Warehouse: <strong>{{ stockForProduct(sp.id) }} unit(s)</strong> (Synced live with POS).
                      </p>
                    }
                  </div>
                }
              </section>
            }

            @case ('pricing') {
              <div class="page-head">
                <div class="head-left">
                  <div class="head-icon">%</div>
                  <div>
                    <h1 class="page-title">Pricing and Promotions</h1>
                    <p class="page-sub">Manage pricing rules and promotional campaigns</p>
                  </div>
                </div>
                <button type="button" class="btn-blue" (click)="openCreatePromotion()">+ Create Promotion</button>
              </div>

              <!-- 4 Pastel KPI Cards -->
              <section class="kpi-grid">
                <div class="kpi-card blue"><div class="kpi-emoji">🏷</div><div><div class="kpi-val">{{ activePromotionsCount() }}</div><div class="kpi-lbl">Active Promotions</div></div></div>
                <div class="kpi-card green"><div class="kpi-emoji">%</div><div><div class="kpi-val">{{ promotions().length * 3 }}</div><div class="kpi-lbl">Price Rules</div></div></div>
                <div class="kpi-card purple"><div class="kpi-emoji">🎁</div><div><div class="kpi-val">{{ bogoPromotionsCount() }}</div><div class="kpi-lbl">Special Events</div></div></div>
                <div class="kpi-card orange"><div class="kpi-emoji">📈</div><div><div class="kpi-val">{{ avgDiscountPercent() }}%</div><div class="kpi-lbl">Avg. Discount</div></div></div>
              </section>

              <!-- Sub-Tabs -->
              <div style="display: flex; gap: 18px; border-bottom: 1px solid var(--border); font-size: 13px; font-weight: 600;">
                <button type="button" (click)="pricingTab.set('promotions')" style="border: none; background: none; padding: 9px 4px; cursor: pointer;"
                  [style.color]="pricingTab() === 'promotions' ? 'var(--blue)' : 'var(--muted)'"
                  [style.borderBottom]="pricingTab() === 'promotions' ? '2px solid var(--blue)' : '2px solid transparent'">
                  📣 Promotions
                </button>
                <button type="button" (click)="pricingTab.set('rules')" style="border: none; background: none; padding: 9px 4px; cursor: pointer;"
                  [style.color]="pricingTab() === 'rules' ? 'var(--blue)' : 'var(--muted)'"
                  [style.borderBottom]="pricingTab() === 'rules' ? '2px solid var(--blue)' : '2px solid transparent'">
                  💲 Pricing Rules
                </button>
                <button type="button" (click)="pricingTab.set('bulk')" style="border: none; background: none; padding: 9px 4px; cursor: pointer;"
                  [style.color]="pricingTab() === 'bulk' ? 'var(--blue)' : 'var(--muted)'"
                  [style.borderBottom]="pricingTab() === 'bulk' ? '2px solid var(--blue)' : '2px solid transparent'">
                  📦 Bulk Pricing
                </button>
                <button type="button" (click)="pricingTab.set('history')" style="border: none; background: none; padding: 9px 4px; cursor: pointer;"
                  [style.color]="pricingTab() === 'history' ? 'var(--blue)' : 'var(--muted)'"
                  [style.borderBottom]="pricingTab() === 'history' ? '2px solid var(--blue)' : '2px solid transparent'">
                  🕒 Price History
                </button>
              </div>

              @if (pricingTab() === 'promotions') {
                <!-- Filter Bar -->
                <section class="filter-card">
                  <input class="filter-input" type="text" [(ngModel)]="promoSearch" placeholder="🔍 Search promotion name..." />
                  <select class="filter-select" [(ngModel)]="promoTypeFilter">
                    <option value="all">All Types</option>
                    <option value="Percentage">Percentage</option>
                    <option value="Fixed Amount">Fixed Amount</option>
                    <option value="BOGO">BOGO</option>
                    <option value="Member">Member</option>
                  </select>
                  <select class="filter-select" [(ngModel)]="promoStatusFilter">
                    <option value="all">All Status</option>
                    <option value="Active">Active</option>
                    <option value="Scheduled">Scheduled</option>
                    <option value="Upcoming">Upcoming</option>
                    <option value="Expired">Expired</option>
                  </select>
                  <select class="filter-select" [(ngModel)]="promoStoreFilter">
                    <option value="all">All Stores</option>
                    <option value="All Stores">All Stores</option>
                    <option value="Downtown Branch">Downtown Branch</option>
                    <option value="Main Flagship">Main Flagship</option>
                  </select>
                  <button type="button" class="btn-outline" (click)="resetPromoFilters()">↻ Reset</button>
                </section>

                <!-- 2-Column Promotions Table + Details Panel -->
                <section style="display: grid; grid-template-columns: minmax(0, 1.8fr) minmax(290px, 1fr); gap: 16px; align-items: start;">
                  <div class="table-card">
                    <div style="overflow-x: auto;">
                      <table class="data-table">
                        <thead>
                          <tr><th>#</th><th>Promotion Name</th><th>Type</th><th>Discount</th><th>Start Date</th><th>End Date</th><th>Status</th><th class="num">Actions</th></tr>
                        </thead>
                        <tbody>
                          @for (pr of filteredPromotions(); track pr.id; let i = $index) {
                            <tr (click)="selectedPromoId.set(pr.id)" [style.background]="selectedPromo()?.id === pr.id ? '#eff6ff' : null" style="cursor: pointer;">
                              <td>{{ i + 1 }}</td>
                              <td><strong>{{ pr.name }}</strong></td>
                              <td>
                                <span class="status-pill" [style.background]="promoTypeStyle(pr.type).bg" [style.color]="promoTypeStyle(pr.type).fg">
                                  {{ pr.type }}
                                </span>
                              </td>
                              <td><strong>{{ pr.discountLabel }}</strong></td>
                              <td style="font-size: 12px;">{{ pr.startDate }}</td>
                              <td style="font-size: 12px;">{{ pr.endDate }}</td>
                              <td>
                                <span class="status-pill"
                                  [class.active]="pr.status === 'Active'"
                                  [class.low]="pr.status === 'Scheduled'"
                                  [class.inactive]="pr.status === 'Expired' || pr.status === 'Upcoming'">
                                  <span class="dot"></span>{{ pr.status }}
                                </span>
                              </td>
                              <td class="num" (click)="$event.stopPropagation()">
                                <div class="actions">
                                  <button type="button" class="act-btn blue" title="View" (click)="selectedPromoId.set(pr.id)">👁</button>
                                  <button type="button" class="act-btn blue" title="Edit" (click)="openEditPromotion(pr)">✎</button>
                                  <button type="button" class="act-btn red" title="Delete" (click)="deletePromotion(pr)">🗑</button>
                                </div>
                              </td>
                            </tr>
                          } @empty {
                            <tr><td colspan="8" style="text-align: center; color: var(--muted); padding: 20px;">No promotions match your filters.</td></tr>
                          }
                        </tbody>
                      </table>
                    </div>
                    <div class="table-foot">
                      <span>Showing 1 to {{ filteredPromotions().length }} of {{ promotions().length }} entries</span>
                      <div class="pager"><button type="button" class="page-btn active">1</button></div>
                    </div>
                  </div>

                  @if (selectedPromo(); as sp) {
                    <div class="table-card" style="padding: 16px 18px;">
                      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
                        <strong style="font-size: 14px;">🎁 Promotion Details</strong>
                        <div class="actions">
                          <button type="button" class="btn-blue" style="padding: 5px 10px; font-size: 11.5px;" (click)="openEditPromotion(sp)">✎ Edit</button>
                          <button type="button" class="act-btn red" style="width: auto; padding: 0 10px; font-size: 11.5px; font-weight: 700;" (click)="deletePromotion(sp)">Delete</button>
                        </div>
                      </div>

                      <div style="padding: 16px; border-radius: 12px; background: linear-gradient(135deg, #ef4444, #f97316); color: #fff; margin-bottom: 12px;">
                        <div style="font-size: 20px; font-weight: 800;">{{ sp.name }}</div>
                        <div style="font-size: 13px; opacity: 0.92; margin-top: 3px;">{{ sp.discountLabel }} · {{ sp.type }}</div>
                      </div>

                      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
                        <strong style="font-size: 15px;">{{ sp.name }}</strong>
                        <span class="status-pill" [class.active]="sp.status === 'Active'" [class.low]="sp.status === 'Scheduled'" [class.inactive]="sp.status !== 'Active' && sp.status !== 'Scheduled'">
                          <span class="dot"></span>{{ sp.status }}
                        </span>
                      </div>

                      <div style="font-size: 12.5px; color: #334155; display: flex; flex-direction: column; gap: 6px; margin-bottom: 12px;">
                        <div>📅 Period: <strong>{{ sp.startDate }} – {{ sp.endDate }}</strong></div>
                        <div>% Discount: <strong>{{ sp.discountLabel }}</strong></div>
                        <div>🏪 Applicable Stores: <strong>{{ sp.stores }}</strong></div>
                        <div>📦 Products: <strong>{{ sp.scope }}</strong></div>
                        <div>⚡ Priority: <strong>#{{ sp.priority }}</strong></div>
                      </div>

                      <div style="padding: 10px 12px; background: #f8fafc; border: 1px solid var(--border); border-radius: 10px; font-size: 12px;">
                        <strong style="display: block; margin-bottom: 6px;">Promotion Rules:</strong>
                        <div>✅ Applies to {{ sp.scope }}</div>
                        <div>{{ sp.allowStacking ? '✅ Stacking allowed with member discount' : '🚫 Non-stackable (prevents conflict)' }}</div>
                        <div>✅ Minimum purchase: <strong>{{ sp.minPurchase | currency }}</strong></div>
                      </div>
                    </div>
                  }
                </section>
              } @else if (pricingTab() === 'rules') {
                <section class="table-card">
                  <table class="data-table">
                    <thead><tr><th>PRICE LIST</th><th>SCOPE</th><th>RULE</th><th>STACKING</th><th>STATUS</th></tr></thead>
                    <tbody>
                      <tr><td><strong>Company Standard</strong></td><td>All Stores</td><td>Base selling price</td><td>Default</td><td><span class="status-pill active">Active</span></td></tr>
                      <tr><td><strong>Wholesale Price List</strong></td><td>Main Flagship</td><td>10% off min qty 10</td><td>Non-stackable</td><td><span class="status-pill active">Active</span></td></tr>
                      <tr><td><strong>Branch Weekend List</strong></td><td>Downtown Branch</td><td>5% off Beverages</td><td>Stack w/ Member</td><td><span class="status-pill active">Active</span></td></tr>
                    </tbody>
                  </table>
                </section>
              } @else if (pricingTab() === 'bulk') {
                <section class="table-card">
                  <table class="data-table">
                    <thead><tr><th>TIER NAME</th><th>CATEGORY</th><th>MIN QTY</th><th>DISCOUNT</th><th>STATUS</th></tr></thead>
                    <tbody>
                      <tr><td><strong>Small Carton</strong></td><td>Beverages</td><td>6 pcs</td><td>5% Off</td><td><span class="status-pill active">Active</span></td></tr>
                      <tr><td><strong>Full Case</strong></td><td>Beverages</td><td>24 pcs</td><td>12% Off</td><td><span class="status-pill active">Active</span></td></tr>
                      <tr><td><strong>Bulk Grocery</strong></td><td>Groceries</td><td>10 pcs</td><td>8% Off</td><td><span class="status-pill active">Active</span></td></tr>
                    </tbody>
                  </table>
                </section>
              } @else {
                <section class="table-card">
                  <table class="data-table">
                    <thead><tr><th>DATE</th><th>PRODUCT</th><th>OLD PRICE</th><th>NEW PRICE</th><th>CHANGED BY</th></tr></thead>
                    <tbody>
                      <tr><td>Dec 23, 2026</td><td><strong>Iced Coffee 250ml</strong></td><td>$2.80</td><td><strong>$3.00</strong></td><td><code>Owner</code></td></tr>
                      <tr><td>Dec 20, 2026</td><td><strong>Coca Cola 500ml</strong></td><td>$1.40</td><td><strong>$1.50</strong></td><td><code>Admin</code></td></tr>
                      <tr><td>Dec 15, 2026</td><td><strong>Power Bank</strong></td><td>$28.00</td><td><strong>$25.00</strong></td><td><code>Owner</code></td></tr>
                    </tbody>
                  </table>
                </section>
              }
            }

            @case ('suppliers') {
              <div class="page-head">
                <div class="head-left">
                  <div class="head-icon">🚚</div>
                  <div>
                    <h1 class="page-title">Supplier Management</h1>
                    <p class="page-sub">Manage your suppliers and their information</p>
                  </div>
                </div>
                <button type="button" class="btn-blue" (click)="openAddSupplier()">+ Add Supplier</button>
              </div>

              <!-- 4 Pastel KPI Cards -->
              <section class="kpi-grid">
                <div class="kpi-card blue"><div class="kpi-emoji">👥</div><div><div class="kpi-val">{{ allSuppliers().length }}</div><div class="kpi-lbl">Total Suppliers</div></div></div>
                <div class="kpi-card green"><div class="kpi-emoji">✔</div><div><div class="kpi-val">{{ activeSuppliersCount() }}</div><div class="kpi-lbl">Active Suppliers</div></div></div>
                <div class="kpi-card purple"><div class="kpi-emoji">⏸</div><div><div class="kpi-val">{{ inactiveSuppliersCount() }}</div><div class="kpi-lbl">Inactive Suppliers</div></div></div>
                <div class="kpi-card orange"><div class="kpi-emoji">🤝</div><div><div class="kpi-val">{{ totalSupplierPurchase() | currency:'USD':'symbol':'1.0-0' }}</div><div class="kpi-lbl">Total Purchase</div></div></div>
              </section>

              <!-- Filter Bar -->
              <section class="filter-card">
                <input class="filter-input" type="text" [(ngModel)]="supplierSearch" placeholder="🔍 Search supplier name, code or contact..." />
                <select class="filter-select" [(ngModel)]="supplierStatusFilter">
                  <option value="all">All Status</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
                <select class="filter-select" [(ngModel)]="supplierCategoryFilter">
                  <option value="all">All Categories</option>
                  @for (cat of supplierCategories; track cat) {
                    <option [value]="cat">{{ cat }}</option>
                  }
                </select>
                <select class="filter-select" [(ngModel)]="supplierCountryFilter">
                  <option value="all">All Countries</option>
                  @for (ctry of supplierCountries; track ctry) {
                    <option [value]="ctry">{{ ctry }}</option>
                  }
                </select>
                <button type="button" class="btn-blue" (click)="loadAll()">Search</button>
                <button type="button" class="btn-outline" (click)="resetSupplierFilters()">↻ Reset</button>
              </section>

              <!-- 2-Column Table + Supplier Details -->
              <section style="display: grid; grid-template-columns: minmax(0, 1.85fr) minmax(300px, 1fr); gap: 16px; align-items: start;">
                <div class="table-card">
                  <div style="overflow-x: auto;">
                    <table class="data-table">
                      <thead>
                        <tr><th>#</th><th>Supplier Name</th><th>Supplier Code</th><th>Contact Person</th><th>Phone</th><th>Email</th><th>Status</th><th class="num">Actions</th></tr>
                      </thead>
                      <tbody>
                        @for (sup of filteredSuppliers(); track sup.id; let i = $index) {
                          <tr
                            (click)="selectedSupplierId.set(sup.id)"
                            [style.background]="selectedSupplier()?.id === sup.id ? '#eff6ff' : null"
                            style="cursor: pointer;">
                            <td>{{ i + 1 }}</td>
                            <td>
                              <div style="display: flex; align-items: center; gap: 10px;">
                                <div class="logo-chip" [style.background]="supplierAvatarColor(sup.code)" style="width: 34px; height: 32px; font-size: 11px; font-weight: 800; color: #fff;">
                                  {{ supplierInitials(sup.name) }}
                                </div>
                                <div>
                                  <strong>{{ sup.name }}</strong>
                                  <div style="font-size: 11px; color: var(--muted);">{{ sup.category || 'General Retail' }}</div>
                                </div>
                              </div>
                            </td>
                            <td><code>{{ sup.code }}</code></td>
                            <td>{{ sup.contactName || '—' }}</td>
                            <td>{{ sup.phone || '—' }}</td>
                            <td style="font-size: 12px;">{{ sup.email || '—' }}</td>
                            <td>
                              <span class="status-pill" [class.active]="sup.isActive" [style.background]="sup.isActive ? null : '#e2e8f0'" [style.color]="sup.isActive ? null : '#475569'">
                                <span class="dot"></span>{{ sup.isActive ? 'Active' : 'Inactive' }}
                              </span>
                            </td>
                            <td class="num" (click)="$event.stopPropagation()">
                              <div class="actions">
                                <button type="button" class="act-btn blue" title="View" (click)="selectedSupplierId.set(sup.id)">👁</button>
                                <button type="button" class="act-btn blue" title="Edit" (click)="openEditSupplier(sup)">✎</button>
                                <button type="button" class="act-btn red" title="Delete" (click)="requestDelete('supplier', sup.id, sup.name, sup.isLive)">🗑</button>
                              </div>
                            </td>
                          </tr>
                        } @empty {
                          <tr><td colspan="8" style="text-align: center; color: var(--muted); padding: 20px;">No suppliers match your filters.</td></tr>
                        }
                      </tbody>
                    </table>
                  </div>
                  <div class="table-foot">
                    <span>Showing 1 to {{ filteredSuppliers().length }} of {{ allSuppliers().length }} entries</span>
                    <div class="pager"><button type="button" class="page-btn active">1</button></div>
                  </div>
                </div>

                @if (selectedSupplier(); as ss) {
                  <div class="table-card" style="padding: 16px 18px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 12px;">
                      <strong style="font-size: 14px;">ℹ Supplier Details</strong>
                      <div class="actions">
                        <button type="button" class="btn-blue" style="padding: 5px 10px; font-size: 11.5px;" (click)="openEditSupplier(ss)">✎ Edit</button>
                        <button type="button" class="act-btn red" style="width: auto; padding: 0 10px; font-size: 11.5px;" (click)="requestDelete('supplier', ss.id, ss.name, ss.isLive)">🗑 Delete</button>
                      </div>
                    </div>

                    <div style="display: flex; align-items: center; gap: 14px; margin-bottom: 14px;">
                      <div [style.background]="supplierAvatarColor(ss.code)" style="width: 64px; height: 64px; border-radius: 14px; display: grid; place-items: center; font-size: 20px; font-weight: 800; color: #fff; flex-shrink: 0;">
                        {{ supplierInitials(ss.name) }}
                      </div>
                      <div style="font-size: 12.5px; color: #475569;">
                        <strong style="font-size: 16px; color: var(--text); display: block;">{{ ss.name }}</strong>
                        <div style="display: flex; align-items: center; gap: 6px; margin-top: 4px; flex-wrap: wrap;">
                          <span class="status-pill" [class.active]="ss.isActive" [style.background]="ss.isActive ? null : '#e2e8f0'" [style.color]="ss.isActive ? null : '#475569'">
                            <span class="dot"></span>{{ ss.isActive ? 'Active' : 'Inactive' }}
                          </span>
                          <button type="button" class="btn-outline" style="padding: 2px 8px; font-size: 11px;" (click)="toggleSupplierStatus(ss)">
                            {{ ss.isActive ? 'Deactivate' : 'Activate' }}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div style="display: grid; gap: 6px; font-size: 12.5px; color: #334155; padding-bottom: 12px; border-bottom: 1px solid var(--border); margin-bottom: 12px;">
                      <div><span style="color: var(--muted); display: inline-block; width: 108px;">Supplier Code:</span><code>{{ ss.code }}</code></div>
                      <div><span style="color: var(--muted); display: inline-block; width: 108px;">Category:</span><strong>{{ ss.category || 'General Retail' }}</strong></div>
                      <div><span style="color: var(--muted); display: inline-block; width: 108px;">Contact Person:</span><strong>{{ ss.contactName || '—' }}</strong></div>
                      <div><span style="color: var(--muted); display: inline-block; width: 108px;">Phone:</span>{{ ss.phone || '—' }}</div>
                      <div><span style="color: var(--muted); display: inline-block; width: 108px;">Email:</span>{{ ss.email || '—' }}</div>
                      <div><span style="color: var(--muted); display: inline-block; width: 108px;">Country:</span>{{ ss.country || 'Cambodia' }}</div>
                      <div><span style="color: var(--muted); display: inline-block; width: 108px;">Address:</span>{{ ss.address || 'Phnom Penh, Cambodia' }}</div>
                      <div><span style="color: var(--muted); display: inline-block; width: 108px;">Description:</span>{{ ss.description || 'Verified retail supplier.' }}</div>
                    </div>

                    <div style="background: #f8fafc; border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px; font-size: 12.5px;">
                      <strong style="display: block; color: var(--blue); margin-bottom: 8px;">📊 Purchase Summary</strong>
                      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
                        <div>
                          <span style="color: var(--muted); display: block; font-size: 11px;">Total Purchase</span>
                          <strong style="font-size: 14px; color: #059669;">{{ supplierTotalPurchase(ss) | currency }}</strong>
                        </div>
                        <div>
                          <span style="color: var(--muted); display: block; font-size: 11px;">Paid Amount</span>
                          <strong style="font-size: 14px;">{{ supplierPaidAmount(ss) | currency }}</strong>
                        </div>
                        <div>
                          <span style="color: var(--muted); display: block; font-size: 11px;">Outstanding Balance</span>
                          <strong style="font-size: 14px;" [style.color]="supplierBalance(ss) > 0 ? '#dc2626' : '#059669'">{{ supplierBalance(ss) | currency }}</strong>
                        </div>
                        <div>
                          <span style="color: var(--muted); display: block; font-size: 11px;">Last Purchase</span>
                          <strong>{{ ss.lastPurchase || 'Nov 20, 2026' }}</strong>
                        </div>
                      </div>
                    </div>
                  </div>
                }
              </section>
            }

            @case ('customers') {
              <div class="page-head">
                <div class="head-left">
                  <div class="head-icon">👥</div>
                  <div>
                    <h1 class="page-title">Customer Management</h1>
                    <p class="page-sub">Manage your customers and their information</p>
                  </div>
                </div>
                <button type="button" class="btn-blue" (click)="openAddCustomer()">+ Add Customer</button>
              </div>

              <!-- 4 Pastel KPI Cards -->
              <section class="kpi-grid">
                <div class="kpi-card blue"><div class="kpi-emoji">👥</div><div><div class="kpi-val">{{ customers().length }}</div><div class="kpi-lbl">Total Customers</div></div></div>
                <div class="kpi-card green"><div class="kpi-emoji">✔</div><div><div class="kpi-val">{{ activeCustomersCount() }}</div><div class="kpi-lbl">Active Customers</div></div></div>
                <div class="kpi-card purple"><div class="kpi-emoji">⏸</div><div><div class="kpi-val">{{ inactiveCustomersCount() }}</div><div class="kpi-lbl">Inactive Customers</div></div></div>
                <div class="kpi-card orange"><div class="kpi-emoji">🛒</div><div><div class="kpi-val">{{ totalCustomerSales() | currency:'USD':'symbol':'1.0-0' }}</div><div class="kpi-lbl">Total Sales</div></div></div>
              </section>

              <!-- Filter Bar -->
              <section class="filter-card">
                <input class="filter-input" type="text" [(ngModel)]="customerSearch" placeholder="🔍 Search customer name, phone or email..." />
                <select class="filter-select" [(ngModel)]="customerStatusFilter">
                  <option value="all">All Status</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
                <select class="filter-select" [(ngModel)]="customerTypeFilter">
                  <option value="all">All Customer Type</option>
                  @for (t of customerTypes; track t) {
                    <option [value]="t">{{ t }}</option>
                  }
                </select>
                <select class="filter-select" [(ngModel)]="customerRegionFilter">
                  <option value="all">All Regions</option>
                  @for (r of customerRegions; track r) {
                    <option [value]="r">{{ r }}</option>
                  }
                </select>
                <button type="button" class="btn-blue" (click)="notify('Filtered ' + filteredCustomers().length + ' customer(s).')">Search</button>
                <button type="button" class="btn-outline" (click)="resetCustomerFilters()">↻ Reset</button>
              </section>

              <!-- 2-Column Table + Customer Details -->
              <section style="display: grid; grid-template-columns: minmax(0, 1.85fr) minmax(300px, 1fr); gap: 16px; align-items: start;">
                <div class="table-card">
                  <div style="overflow-x: auto;">
                    <table class="data-table">
                      <thead>
                        <tr><th>#</th><th>Customer Name</th><th>Customer Code</th><th>Phone</th><th>Email</th><th>Type</th><th>Status</th><th class="num">Actions</th></tr>
                      </thead>
                      <tbody>
                        @for (c of filteredCustomers(); track c.id; let i = $index) {
                          <tr
                            (click)="selectedCustomerId.set(c.id)"
                            [style.background]="selectedCustomer()?.id === c.id ? '#eff6ff' : null"
                            style="cursor: pointer;">
                            <td>{{ i + 1 }}</td>
                            <td>
                              <div style="display: flex; align-items: center; gap: 10px;">
                                <div class="logo-chip" [style.background]="supplierAvatarColor(c.code)" style="width: 34px; height: 32px; font-size: 11px; font-weight: 800; color: #fff;">
                                  {{ supplierInitials(c.name) }}
                                </div>
                                <div>
                                  <strong>{{ c.name }}</strong>
                                  <div style="font-size: 11px; color: var(--muted);">{{ c.membershipLevel }} · {{ c.loyaltyPoints | number }} pts</div>
                                </div>
                              </div>
                            </td>
                            <td><code>{{ c.code }}</code></td>
                            <td>{{ c.phone }}</td>
                            <td style="font-size: 12px;">{{ c.email }}</td>
                            <td>
                              <span
                                class="status-pill"
                                [style.background]="c.type === 'Business' ? '#ede9fe' : (c.type === 'VIP' ? '#fef3c7' : '#dbeafe')"
                                [style.color]="c.type === 'Business' ? '#6d28d9' : (c.type === 'VIP' ? '#b45309' : '#1d4ed8')">
                                {{ c.type === 'Business' ? '🏢' : (c.type === 'VIP' ? '⭐' : '👤') }} {{ c.type }}
                              </span>
                            </td>
                            <td>
                              <span class="status-pill" [class.active]="c.isActive" [style.background]="c.isActive ? null : '#e2e8f0'" [style.color]="c.isActive ? null : '#475569'">
                                <span class="dot"></span>{{ c.isActive ? 'Active' : 'Inactive' }}
                              </span>
                            </td>
                            <td class="num" (click)="$event.stopPropagation()">
                              <div class="actions">
                                <button type="button" class="act-btn blue" title="View" (click)="selectedCustomerId.set(c.id)">👁</button>
                                <button type="button" class="act-btn blue" title="Edit" (click)="openEditCustomer(c)">✎</button>
                                <button type="button" class="act-btn red" title="Delete" (click)="requestDelete('customer', c.id, c.name)">🗑</button>
                              </div>
                            </td>
                          </tr>
                        } @empty {
                          <tr><td colspan="8" style="text-align: center; color: var(--muted); padding: 20px;">No customers match your filters.</td></tr>
                        }
                      </tbody>
                    </table>
                  </div>
                  <div class="table-foot">
                    <span>Showing 1 to {{ filteredCustomers().length }} of {{ customers().length }} entries</span>
                    <div class="pager"><button type="button" class="page-btn active">1</button></div>
                  </div>
                </div>

                @if (selectedCustomer(); as sc) {
                  <div class="table-card" style="padding: 16px 18px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 12px;">
                      <strong style="font-size: 14px;">ℹ Customer Details</strong>
                      <div class="actions">
                        <button type="button" class="btn-blue" style="padding: 5px 10px; font-size: 11.5px;" (click)="openEditCustomer(sc)">✎ Edit</button>
                        <button type="button" class="act-btn red" style="width: auto; padding: 0 10px; font-size: 11.5px;" (click)="requestDelete('customer', sc.id, sc.name)">🗑 Delete</button>
                      </div>
                    </div>

                    <div style="display: flex; align-items: center; gap: 14px; margin-bottom: 14px;">
                      <div [style.background]="supplierAvatarColor(sc.code)" style="width: 68px; height: 68px; border-radius: 50%; display: grid; place-items: center; font-size: 22px; font-weight: 800; color: #fff; flex-shrink: 0;">
                        {{ supplierInitials(sc.name) }}
                      </div>
                      <div style="font-size: 12.5px; color: #475569;">
                        <strong style="font-size: 17px; color: var(--text); display: block;">{{ sc.name }}</strong>
                        <div style="display: flex; align-items: center; gap: 6px; margin-top: 3px; flex-wrap: wrap;">
                          <span class="status-pill" [class.active]="sc.isActive" [style.background]="sc.isActive ? null : '#e2e8f0'" [style.color]="sc.isActive ? null : '#475569'">
                            <span class="dot"></span>{{ sc.isActive ? 'Active' : 'Inactive' }}
                          </span>
                          <button type="button" class="btn-outline" style="padding: 2px 8px; font-size: 11px;" (click)="toggleCustomerStatus(sc)">
                            {{ sc.isActive ? 'Deactivate' : 'Activate' }}
                          </button>
                        </div>
                        <div style="margin-top: 4px;"><code>{{ sc.code }}</code></div>
                      </div>
                    </div>

                    <div style="display: grid; gap: 5px; font-size: 12.5px; color: #334155; padding-bottom: 12px; border-bottom: 1px solid var(--border); margin-bottom: 12px;">
                      <div>📞 {{ sc.phone }}</div>
                      <div>✉ {{ sc.email }}</div>
                      <div>📍 {{ sc.address }}, {{ sc.region }}</div>
                    </div>

                    <div style="display: grid; gap: 6px; font-size: 12.5px; color: #334155; margin-bottom: 12px;">
                      <div><span style="color: var(--muted); display: inline-block; width: 124px;">Customer Type:</span><strong>{{ sc.type }}</strong></div>
                      <div><span style="color: var(--muted); display: inline-block; width: 124px;">Membership Level:</span><strong>{{ sc.membershipLevel }}</strong></div>
                      <div><span style="color: var(--muted); display: inline-block; width: 124px;">Loyalty Points:</span><strong style="color: #7c3aed;">{{ sc.loyaltyPoints | number }} pts</strong></div>
                      <div><span style="color: var(--muted); display: inline-block; width: 124px;">Join Date:</span>{{ sc.joinDate }}</div>
                      <div><span style="color: var(--muted); display: inline-block; width: 124px;">Total Purchases:</span><strong style="color: #059669;">{{ sc.totalPurchases | currency }}</strong></div>
                      <div><span style="color: var(--muted); display: inline-block; width: 124px;">Last Purchase:</span>{{ sc.lastPurchase }}</div>
                    </div>

                    <div style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 10px; padding: 10px 12px; font-size: 12.5px;">
                      <strong style="display: block; color: var(--blue); margin-bottom: 4px;">📝 Customer Notes</strong>
                      <span style="color: #334155;">{{ sc.notes || 'No notes recorded.' }}</span>
                    </div>
                  </div>
                }
              </section>
            }

            @case ('purchasing') {
              <div class="page-head">
                <div class="head-left">
                  <div class="head-icon">🛒</div>
                  <div>
                    <h1 class="page-title">Purchasing</h1>
                    <p class="page-sub">Manage purchase orders and purchase transactions</p>
                  </div>
                </div>
                <button type="button" class="btn-blue" (click)="openCreatePo()">+ Create Purchase Order</button>
              </div>

              <!-- 4 Pastel KPI Cards -->
              <section class="kpi-grid">
                <div class="kpi-card blue"><div class="kpi-emoji">📄</div><div><div class="kpi-val">{{ allPurchaseOrders().length }}</div><div class="kpi-lbl">Purchase Orders</div></div></div>
                <div class="kpi-card green"><div class="kpi-emoji">✔</div><div><div class="kpi-val">{{ completedPoCount() }}</div><div class="kpi-lbl">Completed</div></div></div>
                <div class="kpi-card purple"><div class="kpi-emoji">🕒</div><div><div class="kpi-val">{{ pendingPoCount() }}</div><div class="kpi-lbl">Pending</div></div></div>
                <div class="kpi-card orange"><div class="kpi-emoji">💲</div><div><div class="kpi-val">{{ totalPoAmount() | currency:'USD':'symbol':'1.2-2' }}</div><div class="kpi-lbl">Total Purchase</div></div></div>
              </section>

              <!-- Filter Bar -->
              <section class="filter-card">
                <input class="filter-input" type="text" [(ngModel)]="poSearch" placeholder="🔍 Search PO number, supplier..." />
                <select class="filter-select" [(ngModel)]="poStatusFilter">
                  <option value="all">All Status</option>
                  <option value="1">Draft</option>
                  <option value="2">Pending Approval</option>
                  <option value="3">Approved</option>
                  <option value="6">Received</option>
                  <option value="7">Invoiced</option>
                  <option value="8">Completed</option>
                  <option value="9">Cancelled</option>
                </select>
                <select class="filter-select" [(ngModel)]="poSupplierFilter">
                  <option value="all">All Suppliers</option>
                  @for (s of allSuppliers(); track s.id) {
                    <option [value]="s.name">{{ s.name }}</option>
                  }
                </select>
                <input class="filter-select" type="date" [(ngModel)]="poFromDate" title="From Date" />
                <input class="filter-select" type="date" [(ngModel)]="poToDate" title="To Date" />
                <button type="button" class="btn-blue" (click)="loadAll()">Search</button>
                <button type="button" class="btn-outline" (click)="resetPoFilters()">↻ Reset</button>
              </section>

              <!-- 2-Column Table + Purchase Order Details -->
              <section style="display: grid; grid-template-columns: minmax(0, 1.85fr) minmax(320px, 1fr); gap: 16px; align-items: start;">
                <div class="table-card">
                  <div style="overflow-x: auto;">
                    <table class="data-table">
                      <thead>
                        <tr><th>#</th><th>PO Number</th><th>Supplier</th><th>Order Date</th><th>Expected Date</th><th class="num">Total Amount</th><th>Status</th><th class="num">Actions</th></tr>
                      </thead>
                      <tbody>
                        @for (po of filteredPurchaseOrders(); track po.id; let i = $index) {
                          <tr
                            (click)="selectedPoId.set(po.id)"
                            [style.background]="selectedPo()?.id === po.id ? '#eff6ff' : null"
                            style="cursor: pointer;">
                            <td>{{ i + 1 }}</td>
                            <td><code>{{ po.orderNumber }}</code></td>
                            <td><strong>{{ poSupplierName(po) }}</strong></td>
                            <td>{{ po.createdAt | date: 'mediumDate' }}</td>
                            <td>{{ po.expectedDate ? (po.expectedDate | date: 'mediumDate') : '—' }}</td>
                            <td class="num">
                              <strong>{{ po.totalAmount | currency:'USD':'symbol':'1.2-2' }}</strong>
                              @if (po.currency === 'KHR') {
                                <div style="font-size: 10.5px; color: var(--muted);">៛{{ (po.totalAmount * 4100) | number:'1.0-0' }}</div>
                              }
                            </td>
                            <td>
                              <span
                                class="status-pill"
                                [style.background]="po.status === 9 ? '#fee2e2' : (po.status === 8 || po.status === 6 ? '#dcfce7' : (po.status <= 2 ? '#fef3c7' : '#dbeafe'))"
                                [style.color]="po.status === 9 ? '#b91c1c' : (po.status === 8 || po.status === 6 ? '#15803d' : (po.status <= 2 ? '#b45309' : '#1d4ed8'))">
                                <span class="dot"></span>{{ poStatusLabel(po.status) }}
                              </span>
                            </td>
                            <td class="num" (click)="$event.stopPropagation()">
                              <div class="actions">
                                <button type="button" class="act-btn blue" title="View" (click)="selectedPoId.set(po.id)">👁</button>
                                @if (po.status !== 8 && po.status !== 9) {
                                  <button type="button" class="act-btn red" title="Cancel PO" (click)="cancelPo(po)">✕</button>
                                }
                              </div>
                            </td>
                          </tr>
                        } @empty {
                          <tr><td colspan="8" style="text-align: center; color: var(--muted); padding: 20px;">No purchase orders match your filters.</td></tr>
                        }
                      </tbody>
                    </table>
                  </div>
                  <div class="table-foot">
                    <span>Showing 1 to {{ filteredPurchaseOrders().length }} of {{ allPurchaseOrders().length }} entries</span>
                    <div class="pager"><button type="button" class="page-btn active">1</button></div>
                  </div>
                </div>

                @if (selectedPo(); as spo) {
                  <div class="table-card" style="padding: 16px 18px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 10px;">
                      <strong style="font-size: 14px;">📄 Purchase Order Details</strong>
                      <span
                        class="status-pill"
                        [style.background]="spo.status === 9 ? '#fee2e2' : (spo.status === 8 || spo.status === 6 ? '#dcfce7' : (spo.status <= 2 ? '#fef3c7' : '#dbeafe'))"
                        [style.color]="spo.status === 9 ? '#b91c1c' : (spo.status === 8 || spo.status === 6 ? '#15803d' : (spo.status <= 2 ? '#b45309' : '#1d4ed8'))">
                        <span class="dot"></span>{{ poStatusLabel(spo.status) }}
                      </span>
                    </div>

                    <div style="font-size: 20px; font-weight: 800; color: var(--text); margin-bottom: 10px;">{{ spo.orderNumber }}</div>

                    <div style="display: grid; gap: 5px; font-size: 12.5px; color: #334155; padding-bottom: 12px; border-bottom: 1px solid var(--border); margin-bottom: 12px;">
                      <div><span style="color: var(--muted); display: inline-block; width: 108px;">Order Date:</span>{{ spo.createdAt | date: 'mediumDate' }}</div>
                      <div><span style="color: var(--muted); display: inline-block; width: 108px;">Expected Date:</span>{{ spo.expectedDate ? (spo.expectedDate | date: 'mediumDate') : '—' }}</div>
                      <div><span style="color: var(--muted); display: inline-block; width: 108px;">Supplier:</span><strong>{{ poSupplierName(spo) }}</strong></div>
                      <div><span style="color: var(--muted); display: inline-block; width: 108px;">Currency:</span><strong>{{ spo.currency || 'USD' }}</strong></div>
                    </div>

                    <table class="data-table" style="font-size: 12px; margin-bottom: 12px;">
                      <thead><tr><th>#</th><th>Product</th><th class="num">Qty</th><th class="num">Price</th><th class="num">Total</th></tr></thead>
                      <tbody>
                        @for (line of (spo.items ?? []); track $index; let li = $index) {
                          <tr>
                            <td>{{ li + 1 }}</td>
                            <td>{{ poLineName(line) }}</td>
                            <td class="num">{{ poLineQty(line) }}</td>
                            <td class="num">{{ poLinePrice(line) | currency }}</td>
                            <td class="num"><strong>{{ poLineQty(line) * poLinePrice(line) | currency }}</strong></td>
                          </tr>
                        } @empty {
                          <tr><td colspan="5" style="text-align: center; color: var(--muted);">Standard order items</td></tr>
                        }
                      </tbody>
                    </table>

                    <div style="display: flex; justify-content: space-between; align-items: baseline; padding: 10px 12px; background: #eff6ff; border-radius: 10px; margin-bottom: 12px;">
                      <strong style="font-size: 13px; color: #334155;">Total Amount:</strong>
                      <div style="text-align: right;">
                        <strong style="font-size: 18px; color: var(--blue);">{{ spo.totalAmount | currency:'USD':'symbol':'1.2-2' }}</strong>
                        <div style="font-size: 11px; color: var(--muted);">≈ ៛{{ (spo.totalAmount * 4100) | number:'1.0-0' }}</div>
                      </div>
                    </div>

                    <!-- 8-Step Approval Workflow Action -->
                    <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                      <button type="button" class="btn-blue" style="flex: 1;" (click)="printPo()">🖨 Print</button>
                      @if (spo.status === 1) {
                        <button type="button" class="btn-blue" style="flex: 1; background: #0d9488;" (click)="advancePo(spo, 'submit')">Submit</button>
                      } @else if (spo.status === 2) {
                        <button type="button" class="btn-blue" style="flex: 1; background: #059669;" (click)="advancePo(spo, 'approve')">Approve</button>
                      } @else if (spo.status === 3 || spo.status === 4 || spo.status === 5) {
                        <button type="button" class="btn-blue" style="flex: 1; background: #2563eb;" (click)="advancePo(spo, 'receive')">Receive Goods</button>
                      } @else if (spo.status === 6) {
                        <button type="button" class="btn-blue" style="flex: 1; background: #7c3aed;" (click)="advancePo(spo, 'invoice')">Record Invoice</button>
                      } @else if (spo.status === 7) {
                        <button type="button" class="btn-blue" style="flex: 1; background: #059669;" (click)="advancePo(spo, 'complete')">Pay &amp; Complete</button>
                      }
                    </div>
                  </div>
                }
              </section>
            }

            @case ('inventory') {
              <div class="page-head">
                <div class="head-left">
                  <div class="head-icon">📦</div>
                  <div>
                    <h1 class="page-title">Inventory</h1>
                    <p class="page-sub">Manage stock levels and inventory movements</p>
                  </div>
                </div>
                <button type="button" class="btn-blue" (click)="openAdjustStock()">+ Adjust Stock</button>
              </div>

              <!-- 4 Pastel KPI Cards -->
              <section class="kpi-grid">
                <div class="kpi-card blue"><div class="kpi-emoji">📦</div><div><div class="kpi-val">{{ totalStockUnits() | number:'1.0-0' }}</div><div class="kpi-lbl">Total Stock Items</div></div></div>
                <div class="kpi-card green"><div class="kpi-emoji">✔</div><div><div class="kpi-val">{{ stockAvailabilityPct() }}%</div><div class="kpi-lbl">Stock Availability</div></div></div>
                <div class="kpi-card purple"><div class="kpi-emoji">⚠</div><div><div class="kpi-val">{{ lowStockProductsCount() }}</div><div class="kpi-lbl">Low Stock Items</div></div></div>
                <div class="kpi-card orange"><div class="kpi-emoji">🛒</div><div><div class="kpi-val">{{ totalInventoryValue() | currency:'USD':'symbol':'1.2-2' }}</div><div class="kpi-lbl">Inventory Value</div></div></div>
              </section>

              <!-- 3-Column Analytics Row -->
              <section style="display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr) minmax(0, 1fr); gap: 16px; margin-bottom: 16px;">
                <!-- Stock Overview Trend -->
                <div class="table-card" style="padding: 14px 16px;">
                  <strong style="font-size: 13.5px; display: block; margin-bottom: 8px;">📊 Stock Overview</strong>
                  <svg viewBox="0 0 360 130" style="width: 100%; height: 125px; display: block;">
                    <defs>
                      <linearGradient id="invGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="#2563eb" stop-opacity="0.28"/>
                        <stop offset="100%" stop-color="#2563eb" stop-opacity="0.02"/>
                      </linearGradient>
                    </defs>
                    <line x1="25" y1="20" x2="350" y2="20" stroke="#e2e8f0" stroke-width="1"/>
                    <line x1="25" y1="55" x2="350" y2="55" stroke="#e2e8f0" stroke-width="1"/>
                    <line x1="25" y1="90" x2="350" y2="90" stroke="#e2e8f0" stroke-width="1"/>
                    <path d="M 35 76 L 85 72 L 135 62 L 185 52 L 235 42 L 285 35 L 335 32 L 335 105 L 35 105 Z" fill="url(#invGrad)"/>
                    <polyline points="35,76 85,72 135,62 185,52 235,42 285,35 335,32" fill="none" stroke="#2563eb" stroke-width="2.5"/>
                    @for (pt of [[35,76,'Mon'],[85,72,'Tue'],[135,62,'Wed'],[185,52,'Thu'],[235,42,'Fri'],[285,35,'Sat'],[335,32,'Sun']]; track pt[2]) {
                      <circle [attr.cx]="pt[0]" [attr.cy]="pt[1]" r="4" fill="#2563eb" stroke="#fff" stroke-width="1.5"/>
                      <text [attr.x]="pt[0]" y="120" text-anchor="middle" font-size="10" fill="#64748b">{{ pt[2] }}</text>
                    }
                  </svg>
                </div>

                <!-- Stock by Category Donut -->
                <div class="table-card" style="padding: 14px 16px;">
                  <strong style="font-size: 13.5px; display: block; margin-bottom: 10px;">🗂 Stock by Category</strong>
                  <div style="display: flex; align-items: center; gap: 16px;">
                    <div
                      [style.background]="categoryDonutGradient()"
                      style="width: 112px; height: 112px; border-radius: 50%; display: grid; place-items: center; flex-shrink: 0;">
                      <div style="width: 68px; height: 68px; border-radius: 50%; background: var(--surface, #fff); display: grid; place-items: center; text-align: center; line-height: 1.1;">
                        <div>
                          <strong style="font-size: 14px; display: block;">{{ totalStockUnits() | number:'1.0-0' }}</strong>
                          <span style="font-size: 10px; color: var(--muted);">Items</span>
                        </div>
                      </div>
                    </div>
                    <div style="display: grid; gap: 6px; font-size: 12px; width: 100%;">
                      @for (cs of categoryStockBreakdown(); track cs.name) {
                        <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px;">
                          <span style="display: flex; align-items: center; gap: 6px;">
                            <span [style.background]="cs.color" style="width: 9px; height: 9px; border-radius: 50%; display: inline-block;"></span>
                            {{ cs.name }}
                          </span>
                          <strong>{{ cs.pct }}%</strong>
                        </div>
                      }
                    </div>
                  </div>
                </div>

                <!-- Top Products -->
                <div class="table-card" style="padding: 14px 16px;">
                  <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
                    <strong style="font-size: 13.5px;">🏆 Top Products</strong>
                    <button type="button" (click)="activeNav.set('products')" style="border: none; background: none; color: var(--blue); font-size: 11.5px; font-weight: 600; cursor: pointer;">View All →</button>
                  </div>
                  <div style="display: grid; gap: 8px;">
                    @for (tp of topStockProducts(); track tp.id) {
                      <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 8px; border-radius: 8px; background: #f8fafc; border: 1px solid var(--border);">
                        <div style="display: flex; align-items: center; gap: 8px; font-size: 12.5px;">
                          <span style="font-size: 18px;">{{ productEmoji(tp.name) }}</span>
                          <strong>{{ tp.name }}</strong>
                        </div>
                        <span style="font-size: 12px; color: #334155; font-weight: 700;">{{ stockForProduct(tp.id) | number:'1.0-0' }} pcs</span>
                      </div>
                    }
                  </div>
                </div>
              </section>

              <!-- Bottom 2-Column Inventory Table + Alerts/Movements -->
              <section style="display: grid; grid-template-columns: minmax(0, 1.85fr) minmax(280px, 1fr); gap: 16px; align-items: start;">
                <div class="table-card">
                  <div style="padding: 12px 14px; border-bottom: 1px solid var(--border); display: flex; flex-wrap: wrap; gap: 8px; align-items: center;">
                    <strong style="font-size: 13.5px; margin-right: auto;">📦 Inventory Items</strong>
                    <input class="filter-input" style="max-width: 220px; padding: 6px 10px;" type="text" [(ngModel)]="invSearch" placeholder="🔍 Search product name, SKU..." />
                    <select class="filter-select" style="padding: 6px 8px;" [(ngModel)]="invCategoryFilter">
                      <option value="all">All Category</option>
                      @for (cat of categories(); track cat.id) {
                        <option [ngValue]="cat.id">{{ cat.name }}</option>
                      }
                    </select>
                    <select class="filter-select" style="padding: 6px 8px;" [(ngModel)]="invStatusFilter">
                      <option value="all">All Status</option>
                      <option value="in">In Stock</option>
                      <option value="low">Low Stock (≤ 5)</option>
                      <option value="out">Out of Stock (0)</option>
                    </select>
                    <button type="button" class="btn-outline" style="padding: 6px 10px;" (click)="resetInvFilters()">↻ Reset</button>
                  </div>
                  <div style="overflow-x: auto;">
                    <table class="data-table">
                      <thead>
                        <tr><th>#</th><th>Image</th><th>Product Name</th><th>SKU</th><th>Category</th><th class="num">Current Stock</th><th class="num">Avg Cost</th><th>Status</th><th class="num">Actions</th></tr>
                      </thead>
                      <tbody>
                        @for (p of filteredInventoryItems(); track p.id; let i = $index) {
                          <tr>
                            <td>{{ i + 1 }}</td>
                            <td><div class="logo-chip" style="width: 34px; height: 32px; font-size: 16px;">{{ productEmoji(p.name) }}</div></td>
                            <td><strong>{{ p.name }}</strong></td>
                            <td><code>{{ p.sku }}</code></td>
                            <td>{{ categoryName(p.categoryId) }}</td>
                            <td class="num" [style.color]="stockForProduct(p.id) <= 0 ? '#dc2626' : (stockForProduct(p.id) <= 5 ? '#d97706' : '#0f172a')">
                              <strong>{{ stockForProduct(p.id) | number:'1.0-0' }}</strong>
                            </td>
                            <td class="num">{{ avgCostForProduct(p.id, p.costPrice) | currency }}</td>
                            <td>
                              @if (stockForProduct(p.id) <= 0) {
                                <span class="status-pill" style="background: #fee2e2; color: #b91c1c;"><span class="dot"></span>Out of Stock</span>
                              } @else if (stockForProduct(p.id) <= 5) {
                                <span class="status-pill low"><span class="dot"></span>Low Stock</span>
                              } @else {
                                <span class="status-pill active"><span class="dot"></span>In Stock</span>
                              }
                            </td>
                            <td class="num">
                              <button type="button" class="btn-blue" style="padding: 4px 10px; font-size: 11.5px;" (click)="openAdjustStock(p.id)">± Adjust</button>
                            </td>
                          </tr>
                        } @empty {
                          <tr><td colspan="9" style="text-align: center; color: var(--muted); padding: 20px;">No inventory items match your filters.</td></tr>
                        }
                      </tbody>
                    </table>
                  </div>
                  <div class="table-foot">
                    <span>Showing 1 to {{ filteredInventoryItems().length }} of {{ liveProducts().length }} entries</span>
                    <div class="pager"><button type="button" class="page-btn active">1</button></div>
                  </div>
                </div>

                <div style="display: grid; gap: 16px;">
                  <!-- Low Stock Alerts -->
                  <div class="table-card" style="padding: 14px 16px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
                      <strong style="font-size: 13.5px; color: #b91c1c;">⚠ Low Stock Alerts</strong>
                      <span style="font-size: 11px; color: var(--muted);">{{ lowStockAlertItems().length }} item(s)</span>
                    </div>
                    <div style="display: grid; gap: 8px;">
                      @for (lp of lowStockAlertItems(); track lp.id) {
                        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 12px; padding: 7px 9px; border-radius: 8px; background: #fef2f2; border: 1px solid #fecaca;">
                          <div style="display: flex; align-items: center; gap: 8px;">
                            <span style="font-size: 16px;">{{ productEmoji(lp.name) }}</span>
                            <div>
                              <strong>{{ lp.name }}</strong>
                              <div style="font-size: 10.5px; color: var(--muted);">{{ lp.sku }}</div>
                            </div>
                          </div>
                          <span style="background: #fee2e2; color: #b91c1c; font-weight: 700; padding: 2px 8px; border-radius: 999px;">{{ stockForProduct(lp.id) }} pcs</span>
                        </div>
                      } @empty {
                        <div style="font-size: 12px; color: #059669; text-align: center; padding: 8px;">✓ All items are well stocked!</div>
                      }
                    </div>
                  </div>

                  <!-- Recent Inventory Movements -->
                  <div class="table-card" style="padding: 14px 16px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
                      <strong style="font-size: 13.5px;">🕒 Recent Inventory Movements</strong>
                      <button type="button" (click)="activeNav.set('transfers')" style="border: none; background: none; color: var(--blue); font-size: 11.5px; font-weight: 600; cursor: pointer;">View All →</button>
                    </div>
                    <div style="display: grid; gap: 8px;">
                      @for (m of movements().slice(0, 5); track m.id) {
                        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 12px; padding-bottom: 8px; border-bottom: 1px solid var(--border);">
                          <div>
                            <strong>{{ m.reason || 'Stock Movement' }}</strong>
                            <div style="font-size: 10.5px; color: var(--muted);">{{ m.createdAt | date: 'short' }} · After: {{ m.balanceAfter }}</div>
                          </div>
                          <strong [style.color]="m.deltaQuantity >= 0 ? '#059669' : '#dc2626'">
                            {{ m.deltaQuantity >= 0 ? '+' : '' }}{{ m.deltaQuantity }}
                          </strong>
                        </div>
                      } @empty {
                        <div style="font-size: 12px; color: var(--muted); text-align: center; padding: 8px;">No recent movements yet.</div>
                      }
                    </div>
                  </div>
                </div>
              </section>
            }

            @case ('transfers') {
              <div class="page-head">
                <div class="head-left">
                  <div class="head-icon">⇄</div>
                  <div>
                    <h1 class="page-title">Stock Transfers</h1>
                    <p class="page-sub">Transfer stock between stores or branches</p>
                  </div>
                </div>
                <button type="button" class="btn-blue" (click)="openNewTransfer()">+ New Stock Transfer</button>
              </div>

              <!-- 4 Pastel KPI Cards -->
              <section class="kpi-grid">
                <div class="kpi-card blue"><div class="kpi-emoji">⇄</div><div><div class="kpi-val">{{ stockTransfers().length }}</div><div class="kpi-lbl">Total Transfers</div></div></div>
                <div class="kpi-card green"><div class="kpi-emoji">✔</div><div><div class="kpi-val">{{ completedTransfersCount() }}</div><div class="kpi-lbl">Completed</div></div></div>
                <div class="kpi-card orange"><div class="kpi-emoji">🕒</div><div><div class="kpi-val">{{ pendingTransfersCount() }}</div><div class="kpi-lbl">Pending</div></div></div>
                <div class="kpi-card purple" style="background: #fef2f2; border-color: #fecaca;"><div class="kpi-emoji">✖</div><div><div class="kpi-val" style="color: #b91c1c;">{{ cancelledTransfersCount() }}</div><div class="kpi-lbl">Cancelled</div></div></div>
              </section>

              <!-- Filter Bar -->
              <section class="filter-card">
                <input class="filter-select" type="date" [(ngModel)]="transferFromDate" title="From Date" />
                <input class="filter-select" type="date" [(ngModel)]="transferToDate" title="To Date" />
                <select class="filter-select" [(ngModel)]="transferFromStoreFilter">
                  <option value="all">From: All Stores</option>
                  @for (s of transferLocations; track s) {
                    <option [value]="s">{{ s }}</option>
                  }
                </select>
                <select class="filter-select" [(ngModel)]="transferToStoreFilter">
                  <option value="all">To: All Stores</option>
                  @for (s of transferLocations; track s) {
                    <option [value]="s">{{ s }}</option>
                  }
                </select>
                <select class="filter-select" [(ngModel)]="transferStatusFilter">
                  <option value="all">All Status</option>
                  <option value="Completed">Completed</option>
                  <option value="Pending">Pending</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
                <button type="button" class="btn-blue" (click)="notify('Filtered ' + filteredTransfers().length + ' transfer(s).')">Search</button>
                <button type="button" class="btn-outline" (click)="resetTransferFilters()">↻ Reset</button>
              </section>

              <!-- Stock Transfer List Table -->
              <section class="table-card">
                <div style="padding: 12px 16px; border-bottom: 1px solid var(--border); display: flex; justify-content: space-between; align-items: center;">
                  <strong style="font-size: 14px;">⇄ Stock Transfer List</strong>
                  <span style="font-size: 12px; color: var(--muted);">Live movements synced: {{ movements().length }}</span>
                </div>
                <div style="overflow-x: auto;">
                  <table class="data-table">
                    <thead>
                      <tr><th>#</th><th>Transfer No.</th><th>Transfer Date</th><th>From Store</th><th>To Store</th><th>Items</th><th class="num">Total Qty</th><th>Status</th><th class="num">Action</th></tr>
                    </thead>
                    <tbody>
                      @for (t of filteredTransfers(); track t.id; let i = $index) {
                        <tr>
                          <td>{{ i + 1 }}</td>
                          <td><code>{{ t.transferNo }}</code></td>
                          <td>{{ t.date | date: 'medium' }}</td>
                          <td><strong>{{ t.fromStore }}</strong></td>
                          <td><strong>{{ t.toStore }}</strong></td>
                          <td>{{ t.items.length }} Item(s)</td>
                          <td class="num"><strong>{{ transferTotalQty(t) | number:'1.0-0' }}</strong></td>
                          <td>
                            <span
                              class="status-pill"
                              [style.background]="t.status === 'Completed' ? '#dcfce7' : (t.status === 'Pending' ? '#dbeafe' : (t.status === 'In Progress' ? '#fef3c7' : '#fee2e2'))"
                              [style.color]="t.status === 'Completed' ? '#15803d' : (t.status === 'Pending' ? '#1d4ed8' : (t.status === 'In Progress' ? '#b45309' : '#b91c1c'))">
                              <span class="dot"></span>{{ t.status }}
                            </span>
                          </td>
                          <td class="num">
                            <div class="actions">
                              <button type="button" class="act-btn blue" title="View" (click)="viewingTransfer.set(t)">👁</button>
                              <button type="button" class="act-btn blue" title="Print" (click)="printTransfer(t)">🖨</button>
                              @if (t.status === 'Pending' || t.status === 'In Progress') {
                                <button type="button" class="act-btn blue" style="background: #059669;" title="Mark Completed" (click)="updateTransferStatus(t, 'Completed')">✓</button>
                                <button type="button" class="act-btn red" title="Cancel" (click)="updateTransferStatus(t, 'Cancelled')">✕</button>
                              }
                            </div>
                          </td>
                        </tr>
                      } @empty {
                        <tr><td colspan="9" style="text-align: center; color: var(--muted); padding: 20px;">No stock transfers match your filters.</td></tr>
                      }
                    </tbody>
                  </table>
                </div>
                <div class="table-foot">
                  <span>Showing 1 to {{ filteredTransfers().length }} of {{ stockTransfers().length }} transfers</span>
                  <div class="pager"><button type="button" class="page-btn active">1</button></div>
                </div>
              </section>
            }

            @case ('salesReports') {
              <div class="page-head">
                <div class="head-left">
                  <div class="head-icon">📊</div>
                  <div>
                    <h1 class="page-title">Sales Reports</h1>
                    <p class="page-sub">View and analyze your sales performance</p>
                  </div>
                </div>
                <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
                  <input class="filter-select" type="date" [(ngModel)]="srFromDate" title="From Date" />
                  <input class="filter-select" type="date" [(ngModel)]="srToDate" title="To Date" />
                  <button type="button" class="btn-blue" (click)="generateSalesReport()">▶ Generate Report</button>
                </div>
              </div>

              <!-- 4 Pastel KPI Cards -->
              <section class="kpi-grid">
                <div class="kpi-card blue"><div class="kpi-emoji">🛒</div><div><div class="kpi-val">{{ srTotalSales() | currency:'USD':'symbol':'1.2-2' }}</div><div class="kpi-lbl">Total Sales</div></div></div>
                <div class="kpi-card green"><div class="kpi-emoji">📈</div><div><div class="kpi-val">12.5% <span style="font-size: 13px; color: #059669;">▲</span></div><div class="kpi-lbl">Sales Growth</div></div></div>
                <div class="kpi-card orange"><div class="kpi-emoji">🧾</div><div><div class="kpi-val">{{ filteredSalesReport().length | number:'1.0-0' }}</div><div class="kpi-lbl">Total Orders</div></div></div>
                <div class="kpi-card purple"><div class="kpi-emoji">👥</div><div><div class="kpi-val">{{ srAvgOrderValue() | currency:'USD':'symbol':'1.2-2' }}</div><div class="kpi-lbl">Avg. Order Value</div></div></div>
              </section>

              <!-- 2-Column Charts Row -->
              <section style="display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr); gap: 16px; margin-bottom: 16px;">
                <!-- Sales Trend Line Chart -->
                <div class="table-card" style="padding: 14px 18px;">
                  <strong style="font-size: 14px; display: block; margin-bottom: 10px;">📊 Sales Trend</strong>
                  <svg viewBox="0 0 460 150" style="width: 100%; height: 145px; display: block;">
                    <defs>
                      <linearGradient id="srGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="#2563eb" stop-opacity="0.3"/>
                        <stop offset="100%" stop-color="#2563eb" stop-opacity="0.02"/>
                      </linearGradient>
                    </defs>
                    <line x1="35" y1="22" x2="445" y2="22" stroke="#e2e8f0" stroke-width="1"/>
                    <line x1="35" y1="58" x2="445" y2="58" stroke="#e2e8f0" stroke-width="1"/>
                    <line x1="35" y1="94" x2="445" y2="94" stroke="#e2e8f0" stroke-width="1"/>
                    <line x1="35" y1="125" x2="445" y2="125" stroke="#cbd5e1" stroke-width="1"/>
                    <path d="M 55 92 L 118 82 L 181 70 L 244 65 L 307 52 L 370 42 L 430 30 L 430 125 L 55 125 Z" fill="url(#srGrad)"/>
                    <polyline points="55,92 118,82 181,70 244,65 307,52 370,42 430,30" fill="none" stroke="#2563eb" stroke-width="2.5"/>
                    @for (pt of [[55,92,'Mon'],[118,82,'Tue'],[181,70,'Wed'],[244,65,'Thu'],[307,52,'Fri'],[370,42,'Sat'],[430,30,'Sun']]; track pt[2]) {
                      <circle [attr.cx]="pt[0]" [attr.cy]="pt[1]" r="4.5" fill="#2563eb" stroke="#fff" stroke-width="1.5"/>
                      <text [attr.x]="pt[0]" y="142" text-anchor="middle" font-size="11" fill="#64748b">{{ pt[2] }}</text>
                    }
                  </svg>
                </div>

                <!-- Sales by Category Donut Chart -->
                <div class="table-card" style="padding: 14px 18px;">
                  <strong style="font-size: 14px; display: block; margin-bottom: 12px;">🥧 Sales by Category</strong>
                  <div style="display: flex; align-items: center; gap: 20px;">
                    <div
                      [style.background]="categoryDonutGradient()"
                      style="width: 128px; height: 128px; border-radius: 50%; display: grid; place-items: center; flex-shrink: 0;">
                      <div style="width: 78px; height: 78px; border-radius: 50%; background: var(--surface, #fff); display: grid; place-items: center; text-align: center; line-height: 1.15;">
                        <div>
                          <strong style="font-size: 13px; display: block;">{{ srTotalSales() | currency:'USD':'symbol':'1.0-0' }}</strong>
                          <span style="font-size: 9.5px; color: var(--muted);">Total Sales</span>
                        </div>
                      </div>
                    </div>
                    <div style="display: grid; gap: 8px; font-size: 12.5px; width: 100%;">
                      @for (cs of categoryStockBreakdown(); track cs.name) {
                        <div style="display: flex; justify-content: space-between; align-items: center;">
                          <span style="display: flex; align-items: center; gap: 7px;">
                            <span [style.background]="cs.color" style="width: 10px; height: 10px; border-radius: 50%; display: inline-block;"></span>
                            {{ cs.name }}
                          </span>
                          <strong>{{ cs.pct }}%</strong>
                        </div>
                      }
                    </div>
                  </div>
                </div>
              </section>

              <!-- Sales Report Details Card -->
              <section class="table-card">
                <div style="padding: 12px 16px; border-bottom: 1px solid var(--border); display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: space-between;">
                  <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap;">
                    <strong style="font-size: 14px;">📄 Sales Report Details</strong>
                    <div style="display: flex; gap: 4px; background: #f1f5f9; padding: 3px; border-radius: 8px;">
                      <button type="button" (click)="srViewTab.set('products')"
                        style="border: none; padding: 4px 10px; border-radius: 6px; font-size: 11.5px; font-weight: 600; cursor: pointer;"
                        [style.background]="srViewTab() === 'products' ? '#fff' : 'transparent'"
                        [style.color]="srViewTab() === 'products' ? 'var(--blue)' : '#475569'">
                        By Product
                      </button>
                      <button type="button" (click)="srViewTab.set('receipts')"
                        style="border: none; padding: 4px 10px; border-radius: 6px; font-size: 11.5px; font-weight: 600; cursor: pointer;"
                        [style.background]="srViewTab() === 'receipts' ? '#fff' : 'transparent'"
                        [style.color]="srViewTab() === 'receipts' ? 'var(--blue)' : '#475569'">
                        By Receipt ({{ filteredSalesReport().length }})
                      </button>
                    </div>
                  </div>
                  <div style="display: flex; gap: 8px;">
                    <button type="button" class="btn-blue" style="background: #059669; padding: 6px 12px; font-size: 12px;" (click)="exportSalesCsv()">📊 Export Excel</button>
                    <button type="button" class="btn-blue" style="background: #dc2626; padding: 6px 12px; font-size: 12px;" (click)="printSalesReport()">📕 Export PDF</button>
                    <button type="button" class="btn-blue" style="padding: 6px 12px; font-size: 12px;" (click)="printSalesReport()">🖨 Print</button>
                  </div>
                </div>

                @if (srViewTab() === 'products') {
                  <div style="overflow-x: auto;">
                    <table class="data-table">
                      <thead>
                        <tr><th>#</th><th>Product Name</th><th>Category</th><th class="num">Total Quantity</th><th class="num">Unit Price</th><th class="num">Total Amount</th><th style="min-width: 170px;">Percentage</th></tr>
                      </thead>
                      <tbody>
                        @for (row of srProductRows(); track row.sku; let i = $index) {
                          <tr>
                            <td>{{ i + 1 }}</td>
                            <td><strong>{{ row.name }}</strong></td>
                            <td>{{ row.category }}</td>
                            <td class="num">{{ row.qty | number:'1.0-0' }}</td>
                            <td class="num">{{ row.unitPrice | currency }}</td>
                            <td class="num"><strong>{{ row.total | currency }}</strong></td>
                            <td>
                              <div style="display: flex; align-items: center; gap: 8px;">
                                <span style="font-size: 12px; font-weight: 600; min-width: 38px;">{{ row.pct }}%</span>
                                <div style="flex: 1; height: 8px; background: #e2e8f0; border-radius: 999px; overflow: hidden;">
                                  <div [style.width.%]="row.pct" [style.background]="row.color" style="height: 100%; border-radius: 999px;"></div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                } @else {
                  <div style="overflow-x: auto;">
                    <table class="data-table">
                      <thead><tr><th>#</th><th>Receipt / Invoice ID</th><th>Date &amp; Time</th><th>Currency</th><th class="num">Total Amount</th><th>Status</th></tr></thead>
                      <tbody>
                        @for (s of filteredSalesReport(); track s.id; let i = $index) {
                          <tr>
                            <td>{{ i + 1 }}</td>
                            <td><code>{{ s.receiptNumber }}</code></td>
                            <td>{{ s.completedAt | date: 'medium' }}</td>
                            <td>{{ s.currency || 'USD' }}</td>
                            <td class="num"><strong>{{ s.totalAmount | currency }}</strong></td>
                            <td><span class="status-pill active"><span class="dot"></span>{{ s.status === 1 ? 'Completed' : 'Refunded' }}</span></td>
                          </tr>
                        } @empty {
                          <tr><td colspan="6" style="text-align: center; color: var(--muted); padding: 20px;">No receipts found for the selected date range.</td></tr>
                        }
                      </tbody>
                    </table>
                  </div>
                }
                <div class="table-foot">
                  <span>Showing {{ srViewTab() === 'products' ? srProductRows().length : filteredSalesReport().length }} record(s)</span>
                  <div class="pager"><button type="button" class="page-btn active">1</button></div>
                </div>
              </section>
            }

            @case ('financialReports') {
              <div class="page-head">
                <div class="head-left">
                  <div class="head-icon">💲</div>
                  <div>
                    <h1 class="page-title">Financial Reports</h1>
                    <p class="page-sub">Track your financial performance and profitability</p>
                  </div>
                </div>
                <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
                  <input class="filter-select" type="date" [(ngModel)]="frFromDate" title="From Date" />
                  <input class="filter-select" type="date" [(ngModel)]="frToDate" title="To Date" />
                  <button type="button" class="btn-blue" (click)="generateFinancialReport()">▶ Generate Report</button>
                </div>
              </div>

              <!-- 4 Pastel KPI Cards -->
              <section class="kpi-grid">
                <div class="kpi-card blue"><div class="kpi-emoji">💰</div><div><div class="kpi-val">{{ frRevenue() | currency:'USD':'symbol':'1.2-2' }}</div><div class="kpi-lbl">Total Revenue</div></div></div>
                <div class="kpi-card green"><div class="kpi-emoji">🧾</div><div><div class="kpi-val">{{ frExpenses() | currency:'USD':'symbol':'1.2-2' }}</div><div class="kpi-lbl">Total Expenses</div></div></div>
                <div class="kpi-card orange"><div class="kpi-emoji">📈</div><div><div class="kpi-val">{{ frNetProfit() | currency:'USD':'symbol':'1.2-2' }}</div><div class="kpi-lbl">Net Profit</div></div></div>
                <div class="kpi-card purple"><div class="kpi-emoji">◔</div><div><div class="kpi-val">{{ frProfitMargin() }}%</div><div class="kpi-lbl">Profit Margin</div></div></div>
              </section>

              <!-- 2-Column Charts Row -->
              <section style="display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr); gap: 16px; margin-bottom: 16px;">
                <!-- Revenue vs Expenses Dual Line Chart -->
                <div class="table-card" style="padding: 14px 18px;">
                  <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
                    <strong style="font-size: 14px;">📊 Revenue vs Expenses</strong>
                    <div style="display: flex; gap: 14px; font-size: 11.5px; color: #475569;">
                      <span style="display: flex; align-items: center; gap: 5px;"><span style="width: 9px; height: 9px; border-radius: 50%; background: #2563eb;"></span>Revenue</span>
                      <span style="display: flex; align-items: center; gap: 5px;"><span style="width: 9px; height: 9px; border-radius: 50%; background: #f59e0b;"></span>Expenses</span>
                    </div>
                  </div>
                  <svg viewBox="0 0 460 155" style="width: 100%; height: 150px; display: block;">
                    <defs>
                      <linearGradient id="frRevGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="#2563eb" stop-opacity="0.22"/>
                        <stop offset="100%" stop-color="#2563eb" stop-opacity="0.02"/>
                      </linearGradient>
                    </defs>
                    <line x1="30" y1="22" x2="445" y2="22" stroke="#e2e8f0" stroke-width="1"/>
                    <line x1="30" y1="58" x2="445" y2="58" stroke="#e2e8f0" stroke-width="1"/>
                    <line x1="30" y1="94" x2="445" y2="94" stroke="#e2e8f0" stroke-width="1"/>
                    <line x1="30" y1="128" x2="445" y2="128" stroke="#cbd5e1" stroke-width="1"/>
                    <path d="M 55 82 L 118 76 L 181 66 L 244 60 L 307 48 L 370 38 L 430 28 L 430 128 L 55 128 Z" fill="url(#frRevGrad)"/>
                    <polyline points="55,82 118,76 181,66 244,60 307,48 370,38 430,28" fill="none" stroke="#2563eb" stroke-width="2.5"/>
                    <polyline points="55,102 118,100 181,93 244,89 307,84 370,79 430,72" fill="none" stroke="#f59e0b" stroke-width="2.5"/>
                    @for (pt of [[55,82,102,'Mon'],[118,76,100,'Tue'],[181,66,93,'Wed'],[244,60,89,'Thu'],[307,48,84,'Fri'],[370,38,79,'Sat'],[430,28,72,'Sun']]; track pt[3]) {
                      <circle [attr.cx]="pt[0]" [attr.cy]="pt[1]" r="4" fill="#2563eb" stroke="#fff" stroke-width="1.5"/>
                      <circle [attr.cx]="pt[0]" [attr.cy]="pt[2]" r="4" fill="#f59e0b" stroke="#fff" stroke-width="1.5"/>
                      <text [attr.x]="pt[0]" y="146" text-anchor="middle" font-size="11" fill="#64748b">{{ pt[3] }}</text>
                    }
                  </svg>
                </div>

                <!-- Financial Summary Donut -->
                <div class="table-card" style="padding: 14px 18px;">
                  <strong style="font-size: 14px; display: block; margin-bottom: 12px;">🥧 Financial Summary</strong>
                  <div style="display: flex; align-items: center; gap: 22px;">
                    <div
                      [style.background]="frDonutGradient()"
                      style="width: 132px; height: 132px; border-radius: 50%; display: grid; place-items: center; flex-shrink: 0;">
                      <div style="width: 80px; height: 80px; border-radius: 50%; background: var(--surface, #fff); display: grid; place-items: center; text-align: center; line-height: 1.15;">
                        <div>
                          <strong style="font-size: 13.5px; display: block;">{{ frNetProfit() | currency:'USD':'symbol':'1.0-0' }}</strong>
                          <span style="font-size: 10px; color: var(--muted);">Profit</span>
                        </div>
                      </div>
                    </div>
                    <div style="display: grid; gap: 10px; font-size: 13px; width: 100%;">
                      <div style="display: flex; justify-content: space-between; align-items: center;">
                        <span style="display: flex; align-items: center; gap: 7px;"><span style="width: 10px; height: 10px; border-radius: 50%; background: #2563eb;"></span>Revenue</span>
                        <strong>100.0%</strong>
                      </div>
                      <div style="display: flex; justify-content: space-between; align-items: center;">
                        <span style="display: flex; align-items: center; gap: 7px;"><span style="width: 10px; height: 10px; border-radius: 50%; background: #f59e0b;"></span>Expenses</span>
                        <strong>{{ frExpensePct() }}%</strong>
                      </div>
                      <div style="display: flex; justify-content: space-between; align-items: center;">
                        <span style="display: flex; align-items: center; gap: 7px;"><span style="width: 10px; height: 10px; border-radius: 50%; background: #10b981;"></span>Profit</span>
                        <strong>{{ frProfitMargin() }}%</strong>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              <!-- 2-Column Bottom Row -->
              <section style="display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(280px, 1fr); gap: 16px; align-items: start;">
                <div class="table-card">
                  <div style="padding: 12px 16px; border-bottom: 1px solid var(--border); display: flex; justify-content: space-between; align-items: center;">
                    <strong style="font-size: 14px;">📄 Detailed Financial Report</strong>
                    <button type="button" class="btn-outline" style="padding: 4px 10px; font-size: 12px;" (click)="printSalesReport()">🖨 Print</button>
                  </div>
                  <table class="data-table">
                    <thead><tr><th>#</th><th>Description</th><th class="num">Amount</th><th class="num">Percentage</th><th>Remarks</th></tr></thead>
                    <tbody>
                      <tr><td>1</td><td><strong>Total Revenue</strong></td><td class="num"><strong style="color: #059669;">{{ frRevenue() | currency }}</strong></td><td class="num">100.0%</td><td>Total sales income</td></tr>
                      <tr><td>2</td><td><strong>Total Expenses</strong></td><td class="num"><strong style="color: #d97706;">{{ frExpenses() | currency }}</strong></td><td class="num">{{ frExpensePct() }}%</td><td>Total operational costs</td></tr>
                      <tr><td>3</td><td><strong>Net Profit</strong></td><td class="num"><strong style="color: #2563eb;">{{ frNetProfit() | currency }}</strong></td><td class="num">{{ frProfitMargin() }}%</td><td>Final profit</td></tr>
                      <tr><td>4</td><td><strong>Gross Margin</strong></td><td class="num"><strong>{{ frNetProfit() | currency }}</strong></td><td class="num">{{ frProfitMargin() }}%</td><td>Profit margin</td></tr>
                      @if (closing(); as c) {
                        <tr><td>5</td><td><strong>Today's Refunds</strong></td><td class="num" style="color: #dc2626;">-{{ c.totalRefunds | currency }}</td><td class="num">—</td><td>Live daily closing ({{ c.transactionCount }} tx)</td></tr>
                      }
                    </tbody>
                  </table>
                </div>

                <!-- Top Expenses -->
                <div class="table-card" style="padding: 14px 16px;">
                  <strong style="font-size: 14px; display: block; margin-bottom: 12px;">📈 Top Expenses</strong>
                  <div style="display: grid; gap: 12px;">
                    @for (ex of frExpenseBreakdown; track ex.label) {
                      <div style="display: grid; grid-template-columns: 110px 76px 1fr 40px; gap: 8px; align-items: center; font-size: 12px;">
                        <span>{{ ex.icon }} <strong>{{ ex.label }}</strong></span>
                        <span style="text-align: right; color: #334155;">{{ ex.amount | currency:'USD':'symbol':'1.2-2' }}</span>
                        <div style="height: 8px; background: #e2e8f0; border-radius: 999px; overflow: hidden;">
                          <div [style.width.%]="ex.pct" [style.background]="ex.color" style="height: 100%; border-radius: 999px;"></div>
                        </div>
                        <span style="text-align: right; font-weight: 600; color: #475569;">{{ ex.pct }}%</span>
                      </div>
                    }
                  </div>
                </div>
              </section>
            }

            @case ('settings') {
              <div class="page-head">
                <div class="head-left">
                  <div class="head-icon">⚙</div>
                  <div>
                    <h1 class="page-title">System Settings</h1>
                    <p class="page-sub">Configure system options and preferences</p>
                  </div>
                </div>
                <span class="status-pill" style="background: #dbeafe; color: #1d4ed8; font-size: 12px;">🏢 Tenant-Level Scope</span>
              </div>

              <!-- 6 Sub-tabs -->
              <section style="display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 16px;">
                @for (tab of settingsTabs; track tab.key) {
                  <button
                    type="button"
                    (click)="settingsTab.set(tab.key)"
                    [class]="settingsTab() === tab.key ? 'btn-blue' : 'btn-outline'"
                    style="padding: 8px 14px; font-size: 12.5px; font-weight: 600;">
                    {{ tab.icon }} {{ tab.label }}
                  </button>
                }
              </section>

              @if (settingsTab() === 'general') {
                <!-- 2x2 Grid matching reference design -->
                <section style="display: grid; grid-template-columns: repeat(auto-fit, minmax(420px, 1fr)); gap: 16px; margin-bottom: 16px;">
                  <!-- General Information -->
                  <div class="table-card" style="padding: 16px 18px;">
                    <strong style="font-size: 14px; display: block; margin-bottom: 12px;">⚙ General Information</strong>
                    <div style="display: grid; grid-template-columns: 1fr 140px; gap: 14px; align-items: center;">
                      <div style="display: grid; gap: 9px; font-size: 12.5px;">
                        <label style="display: grid; grid-template-columns: 115px 1fr; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">System Name</span>
                          <input type="text" [(ngModel)]="sysName" />
                        </label>
                        <label style="display: grid; grid-template-columns: 115px 1fr; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Default Currency</span>
                          <select [(ngModel)]="sysCurrency">
                            <option value="USD">$ USD</option>
                            <option value="KHR">៛ KHR (Riel)</option>
                            <option value="THB">฿ THB (Baht)</option>
                          </select>
                        </label>
                        <label style="display: grid; grid-template-columns: 115px 1fr; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Time Zone</span>
                          <select [(ngModel)]="sysTimeZone">
                            <option value="Asia/Phnom_Penh">(GMT+07:00) Phnom Penh</option>
                            <option value="Asia/Bangkok">(GMT+07:00) Bangkok</option>
                            <option value="Asia/Singapore">(GMT+08:00) Singapore</option>
                            <option value="UTC">(GMT+00:00) UTC</option>
                          </select>
                        </label>
                        <label style="display: grid; grid-template-columns: 115px 1fr; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Date Format</span>
                          <select [(ngModel)]="sysDateFormat">
                            <option value="MM/dd/yyyy">MM/dd/yyyy</option>
                            <option value="dd/MM/yyyy">dd/MM/yyyy</option>
                            <option value="yyyy-MM-dd">yyyy-MM-dd</option>
                          </select>
                        </label>
                        <label style="display: grid; grid-template-columns: 115px 1fr; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Language</span>
                          <select [(ngModel)]="sysLanguage">
                            <option value="en">English</option>
                            <option value="km">ភាសាខ្មែរ (Khmer)</option>
                          </select>
                        </label>
                      </div>
                      <div style="text-align: center; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 12px; padding: 14px 10px;">
                        <div style="font-size: 46px; line-height: 1;">🏪</div>
                        <button type="button" class="btn-outline" style="margin-top: 10px; font-size: 11.5px; padding: 5px 10px;" (click)="notify('Logo upload ready (SeaweedFS S3).')">☁ Change Logo</button>
                      </div>
                    </div>
                  </div>

                  <!-- Notification Settings -->
                  <div class="table-card" style="padding: 16px 18px;">
                    <strong style="font-size: 14px; display: block; margin-bottom: 12px;">✉ Notification Settings</strong>
                    <div style="display: grid; grid-template-columns: 1fr 150px; gap: 14px; align-items: center;">
                      <div style="display: grid; gap: 10px; font-size: 13px;">
                        <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                          <span>Email Notifications</span><input type="checkbox" [(ngModel)]="notifEmail" style="width: 18px; height: 18px;" />
                        </label>
                        <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                          <span>SMS Notifications</span><input type="checkbox" [(ngModel)]="notifSms" style="width: 18px; height: 18px;" />
                        </label>
                        <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                          <span>Low Stock Alert</span><input type="checkbox" [(ngModel)]="notifLowStock" style="width: 18px; height: 18px;" />
                        </label>
                        <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                          <span>Promotion Alert</span><input type="checkbox" [(ngModel)]="notifPromo" style="width: 18px; height: 18px;" />
                        </label>
                        <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                          <span>System Alert</span><input type="checkbox" [(ngModel)]="notifSystem" style="width: 18px; height: 18px;" />
                        </label>
                      </div>
                      <div style="text-align: center; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 12px; padding: 14px 10px; font-size: 11.5px; color: #1e40af;">
                        <div style="font-size: 36px; margin-bottom: 6px;">🔔</div>
                        You will receive important notifications about your store activities.
                      </div>
                    </div>
                  </div>

                  <!-- Security Settings -->
                  <div class="table-card" style="padding: 16px 18px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
                      <strong style="font-size: 14px;">🛡 Security Settings</strong>
                      <span class="status-pill low" style="font-size: 10.5px;">🔒 Admin-Managed Policy</span>
                    </div>
                    <div style="display: grid; grid-template-columns: 1fr 140px; gap: 14px; align-items: center;">
                      <div style="display: grid; gap: 9px; font-size: 12.5px;">
                        <label style="display: grid; grid-template-columns: 135px 1fr; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Session Timeout</span>
                          <select [(ngModel)]="secSessionTimeout">
                            <option value="1 Hour">1 Hour</option>
                            <option value="4 Hours">4 Hours</option>
                            <option value="8 Hours">8 Hours</option>
                            <option value="24 Hours">24 Hours</option>
                          </select>
                        </label>
                        <label style="display: grid; grid-template-columns: 135px 1fr; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Password Complexity</span>
                          <select [(ngModel)]="secPasswordPolicy">
                            <option value="Standard">Standard</option>
                            <option value="Strong">Strong</option>
                            <option value="Strict">Strict (12+ chars)</option>
                          </select>
                        </label>
                        <label style="display: grid; grid-template-columns: 135px 1fr; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Max Login Attempts</span>
                          <select [(ngModel)]="secMaxAttempts">
                            <option value="3">3 times</option>
                            <option value="5">5 times</option>
                            <option value="10">10 times</option>
                          </select>
                        </label>
                        <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                          <span>Two-Factor Authentication</span><input type="checkbox" [(ngModel)]="secTwoFactor" style="width: 18px; height: 18px;" />
                        </label>
                        <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                          <span>Allow Multiple Login</span><input type="checkbox" [(ngModel)]="secAllowMultiLogin" style="width: 18px; height: 18px;" />
                        </label>
                      </div>
                      <div style="text-align: center; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 12px; padding: 14px 10px; font-size: 11.5px; color: #1e40af;">
                        <div style="font-size: 36px; margin-bottom: 6px;">🔒</div>
                        Keep your account secure and safe.
                      </div>
                    </div>
                  </div>

                  <!-- Database & Backup -->
                  <div class="table-card" style="padding: 16px 18px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
                      <strong style="font-size: 14px;">🗄 Database &amp; Backup</strong>
                      <span class="status-pill" style="background: #fef3c7; color: #92400e; font-size: 10.5px;">Admin Portal Restricted</span>
                    </div>
                    <div style="display: grid; grid-template-columns: 1fr 120px; gap: 14px; align-items: center;">
                      <div style="display: grid; gap: 10px; font-size: 12.5px;">
                        <div style="display: flex; justify-content: space-between; align-items: center;">
                          <span style="color: #475569; font-weight: 600;">Last Backup</span>
                          <span><strong>{{ lastBackupAt() }}</strong> <span class="status-pill active" style="margin-left: 6px; font-size: 10.5px;">Success</span></span>
                        </div>
                        <div style="display: flex; justify-content: space-between; align-items: center;">
                          <span style="color: #475569; font-weight: 600;">Next Backup</span>
                          <span>Dec 27, 2026 09:00 AM</span>
                        </div>
                        <label style="display: grid; grid-template-columns: 125px 1fr; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Backup Retention</span>
                          <select [(ngModel)]="backupRetention">
                            <option value="7 Days">7 Days</option>
                            <option value="30 Days">30 Days</option>
                            <option value="90 Days">90 Days</option>
                          </select>
                        </label>
                        @if (lastBackupChecksum()) {
                          <div style="font-size: 11px; color: #475569; background: #f8fafc; border: 1px solid var(--border); border-radius: 6px; padding: 6px 8px; word-break: break-all;">
                            <strong>SHA-256:</strong> <code>{{ lastBackupChecksum() }}</code>
                          </div>
                        }
                        <div style="font-size: 11px; color: #64748b;">
                          For full SQL dump to USB/external HDD: <code>.\backup-to-external.ps1 -TargetDrive "E:\Backups"</code>
                        </div>
                      </div>
                      <button type="button" class="btn-blue" style="height: 82px; display: grid; place-items: center; text-align: center; font-size: 12.5px;" (click)="triggerBackupNow()">
                        <div><div style="font-size: 24px;">💾</div>Backup to Device</div>
                      </button>
                    </div>
                  </div>
                </section>
              } @else if (settingsTab() === 'company') {
                <!-- 2-Column Company Information + Contact Address -->
                <section style="display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(320px, 1fr); gap: 16px; margin-bottom: 16px; align-items: start;">
                  <!-- Company Information + Logo Upload -->
                  <div class="table-card" style="padding: 16px 18px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
                      <strong style="font-size: 14px;">🏢 Company Information</strong>
                      @if (csCompanyId()) {
                        <span class="status-pill active" style="font-size: 10.5px;">Editing: {{ csCode }}</span>
                      }
                    </div>
                    <div style="display: grid; grid-template-columns: minmax(0, 1fr) 175px; gap: 16px; align-items: start;">
                      <div style="display: grid; gap: 8px; font-size: 12.5px;">
                        <label style="display: grid; grid-template-columns: 122px 1fr; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Company Name *</span>
                          <input type="text" [(ngModel)]="csName" placeholder="ABC Retail Co., Ltd." />
                        </label>
                        <label style="display: grid; grid-template-columns: 122px 1fr; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Company Code *</span>
                          <input type="text" [(ngModel)]="csCode" placeholder="ABC001" />
                        </label>
                        <label style="display: grid; grid-template-columns: 122px 1fr; align-items: start; gap: 8px;">
                          <span style="color: #475569; font-weight: 600; padding-top: 6px;">Description</span>
                          <textarea rows="2" [(ngModel)]="csDescription" placeholder="Leading retailer of quality products..." style="width: 100%; border: 1px solid var(--border); border-radius: 8px; padding: 6px 8px; font-family: inherit; font-size: 12.5px;"></textarea>
                        </label>
                        <label style="display: grid; grid-template-columns: 122px 1fr; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Default Currency *</span>
                          <select [(ngModel)]="csCurrency">
                            <option value="USD">$ USD</option>
                            <option value="KHR">៛ KHR (Riel)</option>
                            <option value="THB">฿ THB (Baht)</option>
                          </select>
                        </label>
                        <label style="display: grid; grid-template-columns: 122px 1fr; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Tax ID / VAT No.</span>
                          <input type="text" [(ngModel)]="csTaxId" placeholder="TAX-00123456" />
                        </label>
                        <label style="display: grid; grid-template-columns: 122px 1fr; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Phone *</span>
                          <input type="text" [(ngModel)]="csPhone" placeholder="+855 12 345 678" />
                        </label>
                        <label style="display: grid; grid-template-columns: 122px 1fr; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Email *</span>
                          <input type="email" [(ngModel)]="csEmail" placeholder="info@abcretail.com" />
                        </label>
                        <label style="display: grid; grid-template-columns: 122px 1fr; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Website</span>
                          <input type="text" [(ngModel)]="csWebsite" placeholder="https://www.abcretail.com" />
                        </label>
                      </div>

                      <!-- Company Logo Upload / Preview / Remove -->
                      <div style="text-align: center;">
                        <strong style="font-size: 12.5px; display: block; margin-bottom: 8px;">Company Logo</strong>
                        <div style="width: 100%; height: 140px; border: 1.5px dashed #cbd5e1; border-radius: 12px; background: #f8fafc; display: grid; place-items: center; overflow: hidden; margin-bottom: 10px;">
                          @if (csLogoUrl()) {
                            <img [src]="csLogoUrl()" alt="Company Logo" style="max-width: 100%; max-height: 100%; object-fit: contain;" />
                          } @else {
                            <div style="color: var(--muted); font-size: 11.5px; padding: 8px;">
                              <div style="font-size: 32px; margin-bottom: 4px;">🏢</div>
                              PNG, JPG, WebP
                            </div>
                          }
                        </div>
                        <input #logoInput type="file" accept="image/png,image/jpeg,image/webp" (change)="onCompanyLogoSelected($event)" style="display: none;" />
                        <button type="button" class="btn-blue" style="width: 100%; margin-bottom: 6px; padding: 7px 10px; font-size: 12px;" (click)="logoInput.click()">
                          ☁ {{ csLogoUrl() ? 'Replace Logo' : 'Upload Logo' }}
                        </button>
                        @if (csLogoUrl()) {
                          <button type="button" class="btn-outline" style="width: 100%; padding: 6px 10px; font-size: 12px; color: #dc2626; border-color: #fecaca;" (click)="removeCompanyLogo()">
                            🗑 Remove
                          </button>
                        }
                        <div style="font-size: 10px; color: var(--muted); margin-top: 6px; line-height: 1.35;">
                          Prod: stored in MinIO/S3; key saved in PostgreSQL.
                        </div>
                      </div>
                    </div>
                  </div>

                  <!-- Contact Address -->
                  <div class="table-card" style="padding: 16px 18px;">
                    <strong style="font-size: 14px; display: block; margin-bottom: 12px;">📍 Contact Address</strong>
                    <div style="display: grid; gap: 8px; font-size: 12.5px; margin-bottom: 12px;">
                      <label style="display: grid; grid-template-columns: 110px 1fr; align-items: center; gap: 8px;">
                        <span style="color: #475569; font-weight: 600;">Address Line 1 *</span>
                        <input type="text" [(ngModel)]="csAddress1" placeholder="No. 123, Monivong Blvd." />
                      </label>
                      <label style="display: grid; grid-template-columns: 110px 1fr; align-items: center; gap: 8px;">
                        <span style="color: #475569; font-weight: 600;">Address Line 2</span>
                        <input type="text" [(ngModel)]="csAddress2" placeholder="Sangkat Phsar Thmey" />
                      </label>
                      <label style="display: grid; grid-template-columns: 110px 1fr; align-items: center; gap: 8px;">
                        <span style="color: #475569; font-weight: 600;">City *</span>
                        <input type="text" [(ngModel)]="csCity" placeholder="Phnom Penh" />
                      </label>
                      <label style="display: grid; grid-template-columns: 110px 1fr; align-items: center; gap: 8px;">
                        <span style="color: #475569; font-weight: 600;">State / Province *</span>
                        <input type="text" [(ngModel)]="csState" placeholder="Phnom Penh" />
                      </label>
                      <label style="display: grid; grid-template-columns: 110px 1fr; align-items: center; gap: 8px;">
                        <span style="color: #475569; font-weight: 600;">Postal Code *</span>
                        <input type="text" [(ngModel)]="csPostal" placeholder="12000" />
                      </label>
                      <label style="display: grid; grid-template-columns: 110px 1fr; align-items: center; gap: 8px;">
                        <span style="color: #475569; font-weight: 600;">Country *</span>
                        <select [(ngModel)]="csCountry">
                          <option value="Cambodia">🇰🇭 Cambodia</option>
                          <option value="Thailand">🇹🇭 Thailand</option>
                          <option value="Vietnam">🇻🇳 Vietnam</option>
                          <option value="Singapore">🇸🇬 Singapore</option>
                          <option value="United States">🇺🇸 United States</option>
                        </select>
                      </label>
                    </div>
                    <div style="border-radius: 10px; background: linear-gradient(135deg, #e0f2fe 0%, #dcfce7 100%); border: 1px solid #bae6fd; padding: 14px; text-align: center;">
                      <div style="font-size: 26px;">📍</div>
                      <strong style="font-size: 13px; color: #0f172a; display: block;">{{ csName || 'Your Company' }}</strong>
                      <span style="font-size: 11.5px; color: #475569;">{{ csCity || 'Phnom Penh' }}, {{ csCountry }}</span>
                    </div>
                  </div>
                </section>

                <!-- Company List Table (Live PostgreSQL) -->
                <section class="table-card" style="margin-bottom: 16px;">
                  <div style="padding: 12px 16px; border-bottom: 1px solid var(--border); display: flex; justify-content: space-between; align-items: center;">
                    <strong style="font-size: 14px;">🗂 Company List ({{ companies().length }})</strong>
                    <button type="button" class="btn-blue" (click)="openAddCompany()">+ Add Company</button>
                  </div>
                  <div style="overflow-x: auto;">
                    <table class="data-table">
                      <thead>
                        <tr><th>#</th><th>Company Name</th><th>Company Code</th><th>Currency</th><th>Status</th><th>Created At</th><th class="num">Actions</th></tr>
                      </thead>
                      <tbody>
                        @for (c of companies(); track c.id; let i = $index) {
                          <tr [style.background]="csCompanyId() === c.id ? '#eff6ff' : null" (click)="selectCompanyForSettings(c)" style="cursor: pointer;">
                            <td>{{ i + 1 }}</td>
                            <td><strong>{{ c.name }}</strong></td>
                            <td><code>{{ c.code }}</code></td>
                            <td>{{ c.currencyCode || 'USD' }}</td>
                            <td><span class="status-pill" [class.active]="c.isActive"><span class="dot"></span>{{ c.isActive ? 'Active' : 'Inactive' }}</span></td>
                            <td>{{ c.createdAt ? (c.createdAt | date: 'medium') : '—' }}</td>
                            <td class="num" (click)="$event.stopPropagation()">
                              <div class="actions">
                                <button type="button" class="act-btn blue" title="Edit in Modal" (click)="openEditCompany(c)">✎</button>
                                <button type="button" class="act-btn blue" title="Load into Form" (click)="selectCompanyForSettings(c)">👁</button>
                                <button type="button" class="act-btn red" title="Delete" (click)="openDeleteConfirm(c)">🗑</button>
                              </div>
                            </td>
                          </tr>
                        } @empty {
                          <tr><td colspan="7" style="text-align: center; color: var(--muted); padding: 18px;">No companies found in PostgreSQL. Click + Add Company to create one.</td></tr>
                        }
                      </tbody>
                    </table>
                  </div>
                </section>
              } @else if (settingsTab() === 'sales') {
                <section style="display: grid; grid-template-columns: repeat(auto-fit, minmax(420px, 1fr)); gap: 16px; margin-bottom: 16px; align-items: start;">
                  <!-- Left Column -->
                  <div style="display: grid; gap: 16px;">
                    <div class="table-card" style="padding: 16px 18px;">
                      <strong style="font-size: 14px; display: block; margin-bottom: 12px;">🛒 Sales Configuration</strong>
                      <div style="display: grid; gap: 9px; font-size: 12.5px;">
                        <label style="display: grid; grid-template-columns: 165px 1fr auto; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Sales Document Prefix *</span>
                          <input type="text" [(ngModel)]="salesDocPrefix" placeholder="SL-" />
                          <span style="font-size: 11px; color: var(--muted);">e.g. {{ salesDocPrefix }}000001</span>
                        </label>
                        <label style="display: grid; grid-template-columns: 165px 1fr auto; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Invoice Prefix *</span>
                          <input type="text" [(ngModel)]="salesInvPrefix" placeholder="INV-" />
                          <span style="font-size: 11px; color: var(--muted);">e.g. {{ salesInvPrefix }}000001</span>
                        </label>
                        <label style="display: grid; grid-template-columns: 165px 1fr auto; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Quotation Prefix *</span>
                          <input type="text" [(ngModel)]="salesQtPrefix" placeholder="QT-" />
                          <span style="font-size: 11px; color: var(--muted);">e.g. {{ salesQtPrefix }}000001</span>
                        </label>
                        <label style="display: grid; grid-template-columns: 165px 1fr; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Default Sales Price List *</span>
                          <select [(ngModel)]="salesPriceList">
                            <option value="Retail Price">Retail Price</option>
                            <option value="Wholesale Price">Wholesale Price</option>
                            <option value="VIP Member Price">VIP Member Price</option>
                          </select>
                        </label>
                        <label style="display: grid; grid-template-columns: 165px 1fr; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Tax Calculation Type *</span>
                          <select [(ngModel)]="salesTaxType">
                            <option value="Inclusive">Inclusive Tax (VAT Included)</option>
                            <option value="Exclusive">Exclusive Tax (Added at Checkout)</option>
                          </select>
                        </label>
                        <label style="display: grid; grid-template-columns: 165px 1fr; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Default Tax Rate (%) *</span>
                          <input type="number" min="0" max="100" step="0.5" [(ngModel)]="sysTaxRate" />
                        </label>
                        <label style="display: grid; grid-template-columns: 165px 1fr; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Rounding Method *</span>
                          <select [(ngModel)]="salesRounding">
                            <option value="2dec">Round to 2 Decimal Places</option>
                            <option value="nearest005">Round to Nearest $0.05</option>
                            <option value="nearest100khr">Round KHR to Nearest ៛100</option>
                          </select>
                        </label>
                        <label style="display: flex; justify-content: space-between; align-items: center; padding-top: 4px; cursor: pointer;">
                          <span style="color: #475569; font-weight: 600;">Require Open Shift Before Sale</span>
                          <input type="checkbox" [(ngModel)]="salesRequireShift" style="width: 18px; height: 18px;" />
                        </label>
                        <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                          <span style="color: #475569; font-weight: 600;">Allow Negative Sales</span>
                          <input type="checkbox" [(ngModel)]="salesAllowNegative" style="width: 18px; height: 18px;" />
                        </label>
                        <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                          <span style="color: #475569; font-weight: 600;">Print Receipt Automatically</span>
                          <input type="checkbox" [(ngModel)]="salesAutoPrint" style="width: 18px; height: 18px;" />
                        </label>
                      </div>
                    </div>

                    <div class="table-card" style="padding: 16px 18px;">
                      <strong style="font-size: 14px; display: block; margin-bottom: 12px;">🖨 Receipt and Invoice Settings</strong>
                      <div style="display: grid; gap: 9px; font-size: 12.5px;">
                        <label style="display: grid; grid-template-columns: 140px 1fr; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Receipt Template</span>
                          <select [(ngModel)]="salesReceiptTemplate">
                            <option value="Standard Receipt (80mm)">Standard Receipt (80mm)</option>
                            <option value="Compact Thermal (58mm)">Compact Thermal (58mm)</option>
                            <option value="Detailed Tax Receipt">Detailed Tax Receipt</option>
                          </select>
                        </label>
                        <label style="display: grid; grid-template-columns: 140px 1fr; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Invoice Template</span>
                          <select [(ngModel)]="salesInvoiceTemplate">
                            <option value="Standard Invoice (A4)">Standard Invoice (A4)</option>
                            <option value="Commercial VAT Invoice">Commercial VAT Invoice</option>
                          </select>
                        </label>
                        <label style="display: grid; grid-template-columns: 140px 1fr; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Header Message</span>
                          <input type="text" [(ngModel)]="salesReceiptHeader" />
                        </label>
                        <label style="display: grid; grid-template-columns: 140px 1fr; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Footer Message</span>
                          <input type="text" [(ngModel)]="salesReceiptFooter" />
                        </label>
                      </div>
                    </div>
                  </div>

                  <!-- Right Column -->
                  <div style="display: grid; gap: 16px;">
                    <div class="table-card" style="padding: 16px 18px;">
                      <strong style="font-size: 14px; display: block; margin-bottom: 12px;">💳 Payment Settings</strong>
                      <div style="display: grid; gap: 10px; font-size: 12.5px;">
                        <div>
                          <span style="color: #475569; font-weight: 600; display: block; margin-bottom: 6px;">Payment Methods *</span>
                          <div style="display: flex; flex-wrap: wrap; gap: 12px;">
                            <label style="display: flex; align-items: center; gap: 5px; cursor: pointer;"><input type="checkbox" [(ngModel)]="payCash" /> Cash</label>
                            <label style="display: flex; align-items: center; gap: 5px; cursor: pointer;"><input type="checkbox" [(ngModel)]="payCard" /> Credit Card</label>
                            <label style="display: flex; align-items: center; gap: 5px; cursor: pointer;"><input type="checkbox" [(ngModel)]="payBank" /> Bank Transfer</label>
                            <label style="display: flex; align-items: center; gap: 5px; cursor: pointer;"><input type="checkbox" [(ngModel)]="payMobile" /> Mobile / QR</label>
                            <label style="display: flex; align-items: center; gap: 5px; cursor: pointer;"><input type="checkbox" [(ngModel)]="payCheque" /> Cheque</label>
                          </div>
                        </div>
                        <label style="display: grid; grid-template-columns: 165px 1fr; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Default Payment Method</span>
                          <select [(ngModel)]="salesDefaultPayment">
                            <option value="Cash">Cash</option>
                            <option value="Credit Card">Credit Card</option>
                            <option value="Bank Transfer">Bank Transfer</option>
                            <option value="Mobile Payment">Mobile / QR Payment</option>
                          </select>
                        </label>
                        <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                          <span style="color: #475569; font-weight: 600;">Allow Partial Payment</span>
                          <input type="checkbox" [(ngModel)]="salesAllowPartial" style="width: 18px; height: 18px;" />
                        </label>
                        <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                          <span style="color: #475569; font-weight: 600;">Require Payment at Sale</span>
                          <input type="checkbox" [(ngModel)]="salesRequirePayment" style="width: 18px; height: 18px;" />
                        </label>
                        <label style="display: grid; grid-template-columns: 165px 1fr auto; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Due Date for Credit Sale</span>
                          <input type="number" min="0" [(ngModel)]="salesCreditDueDays" />
                          <span style="color: var(--muted);">days</span>
                        </label>
                      </div>
                    </div>

                    <div class="table-card" style="padding: 16px 18px;">
                      <strong style="font-size: 14px; display: block; margin-bottom: 12px;">⚙ Sales Options</strong>
                      <div style="display: grid; gap: 9px; font-size: 12.5px;">
                        <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                          <span style="color: #475569; font-weight: 600;">Enable Loyalty Program</span>
                          <input type="checkbox" [(ngModel)]="salesLoyaltyEnabled" style="width: 18px; height: 18px;" />
                        </label>
                        <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                          <span style="color: #475569; font-weight: 600;">Allow Discount</span>
                          <input type="checkbox" [(ngModel)]="salesAllowDiscount" style="width: 18px; height: 18px;" />
                        </label>
                        <label style="display: grid; grid-template-columns: 165px 1fr auto; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Max Discount Amount</span>
                          <input type="number" min="0" max="100" [(ngModel)]="salesMaxDiscountPct" />
                          <span style="color: var(--muted);">%</span>
                        </label>
                        <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                          <span style="color: #475569; font-weight: 600;">Require Manager Approval (&gt; {{ salesApprovalThreshold }}%)</span>
                          <input type="checkbox" [(ngModel)]="salesRequireManagerApproval" style="width: 18px; height: 18px;" />
                        </label>
                      </div>
                    </div>

                    <div class="table-card" style="padding: 14px 16px;">
                      <strong style="font-size: 13.5px; display: block; margin-bottom: 10px;">📊 Sales Summary</strong>
                      <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px;">
                        <div class="kpi-card blue" style="padding: 10px 12px;"><div class="kpi-emoji" style="font-size: 20px;">🛒</div><div><div class="kpi-val" style="font-size: 16px;">{{ srTotalSales() | currency:'USD':'symbol':'1.2-2' }}</div><div class="kpi-lbl">Total Sales</div></div></div>
                        <div class="kpi-card green" style="padding: 10px 12px;"><div class="kpi-emoji" style="font-size: 20px;">🧾</div><div><div class="kpi-val" style="font-size: 16px;">{{ sales().length }}</div><div class="kpi-lbl">Total Invoices</div></div></div>
                      </div>
                    </div>
                  </div>
                </section>
              } @else if (settingsTab() === 'inventory') {
                <section style="display: grid; grid-template-columns: repeat(auto-fit, minmax(420px, 1fr)); gap: 16px; margin-bottom: 16px; align-items: start;">
                  <!-- Left Column -->
                  <div style="display: grid; gap: 16px;">
                    <div class="table-card" style="padding: 16px 18px;">
                      <strong style="font-size: 14px; display: block; margin-bottom: 12px;">📦 Inventory Configuration</strong>
                      <div style="display: grid; gap: 9px; font-size: 12.5px;">
                        <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                          <span style="color: #475569; font-weight: 600;">Track Inventory</span>
                          <input type="checkbox" [(ngModel)]="invTrackInventory" style="width: 18px; height: 18px;" />
                        </label>
                        <label style="display: grid; grid-template-columns: 165px 1fr auto; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Stock Alert Threshold</span>
                          <input type="number" min="1" [(ngModel)]="invLowStockThreshold" />
                          <span style="color: var(--muted);">items</span>
                        </label>
                        <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                          <span style="color: #475569; font-weight: 600;">Low Stock Alert</span>
                          <input type="checkbox" [(ngModel)]="notifLowStock" style="width: 18px; height: 18px;" />
                        </label>
                        <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                          <span style="color: #475569; font-weight: 600;">Block Sale When Out of Stock</span>
                          <input type="checkbox" [(ngModel)]="invBlockOos" style="width: 18px; height: 18px;" />
                        </label>
                        <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                          <span style="color: #475569; font-weight: 600;">Allow Negative Stock</span>
                          <input type="checkbox" [(ngModel)]="invAllowNegative" style="width: 18px; height: 18px;" />
                        </label>
                        <label style="display: grid; grid-template-columns: 165px 1fr; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Default Adjustment Reason</span>
                          <select [(ngModel)]="invAdjReason">
                            <option value="Stock Count Variance">Stock Count Variance</option>
                            <option value="Damaged / Expired">Damaged / Expired</option>
                            <option value="Restock / Correction">Restock / Correction</option>
                          </select>
                        </label>
                        <label style="display: grid; grid-template-columns: 165px 1fr; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Default Warehouse</span>
                          <select [(ngModel)]="invDefaultWarehouse">
                            <option value="Main Warehouse">Main Warehouse</option>
                            <option value="Branch A Warehouse">Branch A Warehouse</option>
                            <option value="Branch B Warehouse">Branch B Warehouse</option>
                          </select>
                        </label>
                      </div>
                    </div>

                    <div class="table-card" style="padding: 16px 18px;">
                      <strong style="font-size: 14px; display: block; margin-bottom: 12px;">🧮 Inventory Valuation</strong>
                      <div style="display: grid; gap: 9px; font-size: 12.5px;">
                        <label style="display: grid; grid-template-columns: 165px 1fr; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Valuation Method</span>
                          <select [(ngModel)]="invValuationMethod">
                            <option value="FIFO">FIFO (First In, First Out)</option>
                            <option value="AVG">Weighted Average Cost</option>
                          </select>
                        </label>
                        <label style="display: grid; grid-template-columns: 165px 1fr; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Cost Update Method</span>
                          <select [(ngModel)]="invCostUpdate">
                            <option value="Average Cost">Average Cost</option>
                            <option value="Last Purchase Price">Last Purchase Price</option>
                          </select>
                        </label>
                        <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                          <span style="color: #475569; font-weight: 600;">Include Tax in Cost</span>
                          <input type="checkbox" [(ngModel)]="invIncludeTaxInCost" style="width: 18px; height: 18px;" />
                        </label>
                      </div>
                    </div>

                    <div class="table-card" style="padding: 16px 18px;">
                      <strong style="font-size: 14px; display: block; margin-bottom: 12px;">↻ Stock Reorder</strong>
                      <div style="display: grid; gap: 9px; font-size: 12.5px;">
                        <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                          <span style="color: #475569; font-weight: 600;">Enable Reorder Suggestion</span>
                          <input type="checkbox" [(ngModel)]="invReorderEnabled" style="width: 18px; height: 18px;" />
                        </label>
                        <label style="display: grid; grid-template-columns: 165px 1fr auto; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Reorder Level</span>
                          <input type="number" min="1" [(ngModel)]="invReorderLevel" />
                          <span style="color: var(--muted);">items</span>
                        </label>
                        <label style="display: grid; grid-template-columns: 165px 1fr auto; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Reorder Quantity</span>
                          <input type="number" min="1" [(ngModel)]="invReorderQty" />
                          <span style="color: var(--muted);">items</span>
                        </label>
                        <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                          <span style="color: #475569; font-weight: 600;">Auto Create Purchase Order</span>
                          <input type="checkbox" [(ngModel)]="invAutoPo" style="width: 18px; height: 18px;" />
                        </label>
                      </div>
                    </div>
                  </div>

                  <!-- Right Column -->
                  <div style="display: grid; gap: 16px;">
                    <div class="table-card" style="padding: 16px 18px;">
                      <strong style="font-size: 14px; display: block; margin-bottom: 12px;">🏪 Stock Management</strong>
                      <div style="display: grid; gap: 9px; font-size: 12.5px;">
                        <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                          <span style="color: #475569; font-weight: 600;">Auto Update Stock</span>
                          <input type="checkbox" [(ngModel)]="invAutoUpdate" style="width: 18px; height: 18px;" />
                        </label>
                        <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                          <span style="color: #475569; font-weight: 600;">Reserve Stock on Hold Cart (F4)</span>
                          <input type="checkbox" [(ngModel)]="invReserveHold" style="width: 18px; height: 18px;" />
                        </label>
                        <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                          <span style="color: #475569; font-weight: 600;">Expiry Date Tracking</span>
                          <input type="checkbox" [(ngModel)]="invExpiryTracking" style="width: 18px; height: 18px;" />
                        </label>
                        <label style="display: grid; grid-template-columns: 165px 1fr auto; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Expiry Warning Days</span>
                          <input type="number" min="1" [(ngModel)]="invExpiryDays" />
                          <span style="color: var(--muted);">days</span>
                        </label>
                        <label style="display: grid; grid-template-columns: 165px 1fr; align-items: center; gap: 8px;">
                          <span style="color: #475569; font-weight: 600;">Stock Transfer Approval</span>
                          <select [(ngModel)]="invTransferApproval">
                            <option value="Manager Approval Required">Manager Approval Required</option>
                            <option value="Auto Approve">Auto Approve</option>
                          </select>
                        </label>
                      </div>
                    </div>

                    <div class="table-card" style="padding: 16px 18px;">
                      <strong style="font-size: 14px; display: block; margin-bottom: 12px;">▌║█ Barcode and Label</strong>
                      <div style="display: grid; grid-template-columns: 1fr 145px; gap: 14px; align-items: center;">
                        <div style="display: grid; gap: 9px; font-size: 12.5px;">
                          <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                            <span style="color: #475569; font-weight: 600;">Auto Generate Barcode</span>
                            <input type="checkbox" [(ngModel)]="invAutoBarcode" style="width: 18px; height: 18px;" />
                          </label>
                          <label style="display: grid; grid-template-columns: 110px 1fr; align-items: center; gap: 8px;">
                            <span style="color: #475569; font-weight: 600;">Barcode Prefix</span>
                            <input type="text" [(ngModel)]="invBarcodePrefix" />
                          </label>
                          <label style="display: grid; grid-template-columns: 110px 1fr; align-items: center; gap: 8px;">
                            <span style="color: #475569; font-weight: 600;">Format</span>
                            <select [(ngModel)]="invBarcodeFormat">
                              <option value="Code128">Code128</option>
                              <option value="EAN-13">EAN-13</option>
                              <option value="QR Code">QR Code</option>
                            </select>
                          </label>
                          <label style="display: grid; grid-template-columns: 110px 1fr; align-items: center; gap: 8px;">
                            <span style="color: #475569; font-weight: 600;">Label Template</span>
                            <select [(ngModel)]="invLabelTemplate">
                              <option value="Standard Label">Standard Label</option>
                              <option value="Price Tag (40x30mm)">Price Tag (40×30mm)</option>
                            </select>
                          </label>
                        </div>
                        <div style="text-align: center; background: #f8fafc; border: 1px solid var(--border); border-radius: 10px; padding: 10px;">
                          <div style="font-family: monospace; font-size: 26px; letter-spacing: -2px; line-height: 1; margin-bottom: 4px;">▌│█║▌║█│</div>
                          <div style="font-size: 11px; color: #334155; margin-bottom: 8px;">{{ invBarcodePrefix }}12345678</div>
                          <button type="button" class="btn-blue" style="width: 100%; font-size: 11px; padding: 5px 8px;" (click)="notify('Sent test barcode label to printer.')">🖨 Print Test Label</button>
                        </div>
                      </div>
                    </div>

                    <div class="table-card" style="padding: 14px 16px;">
                      <strong style="font-size: 13.5px; display: block; margin-bottom: 10px;">📊 Inventory Summary</strong>
                      <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px;">
                        <div class="kpi-card blue" style="padding: 10px 12px;"><div class="kpi-emoji" style="font-size: 20px;">📦</div><div><div class="kpi-val" style="font-size: 16px;">{{ totalStockUnits() | number:'1.0-0' }}</div><div class="kpi-lbl">Total Stock</div></div></div>
                        <div class="kpi-card green" style="padding: 10px 12px;"><div class="kpi-emoji" style="font-size: 20px;">⚠</div><div><div class="kpi-val" style="font-size: 16px;">{{ lowStockProductsCount() }}</div><div class="kpi-lbl">Low Stock Items</div></div></div>
                        <div class="kpi-card purple" style="padding: 10px 12px;"><div class="kpi-emoji" style="font-size: 20px;">⏳</div><div><div class="kpi-val" style="font-size: 16px;">0</div><div class="kpi-lbl">Expired Items</div></div></div>
                        <div class="kpi-card orange" style="padding: 10px 12px;"><div class="kpi-emoji" style="font-size: 20px;">⇄</div><div><div class="kpi-val" style="font-size: 16px;">{{ pendingTransfersCount() }}</div><div class="kpi-lbl">Pending Transfer</div></div></div>
                      </div>
                    </div>
                  </div>
                </section>
              } @else if (settingsTab() === 'notifications') {
                <section style="display: grid; grid-template-columns: repeat(auto-fit, minmax(420px, 1fr)); gap: 16px; margin-bottom: 16px;">
                  <!-- 1. Notification Channels -->
                  <div class="table-card" style="padding: 16px 18px;">
                    <strong style="font-size: 14px; display: block; margin-bottom: 12px;">🔔 Notification Channels</strong>
                    <div style="display: grid; gap: 12px; font-size: 13px;">
                      <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                        <div><strong>✉ Email Notifications</strong><div style="font-size: 11.5px; color: var(--muted);">Receive notifications via email</div></div>
                        <input type="checkbox" [(ngModel)]="notifEmail" style="width: 18px; height: 18px;" />
                      </label>
                      <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                        <div><strong>💬 SMS Notifications</strong><div style="font-size: 11.5px; color: var(--muted);">Receive notifications via SMS</div></div>
                        <input type="checkbox" [(ngModel)]="notifSms" style="width: 18px; height: 18px;" />
                      </label>
                      <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                        <div><strong>🔔 Push Notifications</strong><div style="font-size: 11.5px; color: var(--muted);">Receive browser &amp; mobile push alerts</div></div>
                        <input type="checkbox" [(ngModel)]="notifPush" style="width: 18px; height: 18px;" />
                      </label>
                      <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                        <div><strong>🖥 In-App Notifications</strong><div style="font-size: 11.5px; color: var(--muted);">Show notifications inside the portal</div></div>
                        <input type="checkbox" [(ngModel)]="notifInApp" style="width: 18px; height: 18px;" />
                      </label>
                    </div>
                  </div>

                  <!-- 2. Notification Events -->
                  <div class="table-card" style="padding: 16px 18px;">
                    <strong style="font-size: 14px; display: block; margin-bottom: 12px;">⚙ Notification Events</strong>
                    <div style="display: grid; gap: 10px; font-size: 13px;">
                      <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                        <div><strong>🛒 New Order</strong><span style="font-size: 11.5px; color: var(--muted); margin-left: 8px;">Notify when a new sales order is created</span></div>
                        <input type="checkbox" [(ngModel)]="notifEventNewOrder" style="width: 18px; height: 18px;" />
                      </label>
                      <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                        <div><strong>📦 Low Stock Alert</strong><span style="font-size: 11.5px; color: var(--muted); margin-left: 8px;">Notify when stock is below threshold</span></div>
                        <input type="checkbox" [(ngModel)]="notifLowStock" style="width: 18px; height: 18px;" />
                      </label>
                      <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                        <div><strong>⚠ Expired Product</strong><span style="font-size: 11.5px; color: var(--muted); margin-left: 8px;">Notify about expiring products</span></div>
                        <input type="checkbox" [(ngModel)]="notifEventExpiry" style="width: 18px; height: 18px;" />
                      </label>
                      <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                        <div><strong>🚚 Purchase Received</strong><span style="font-size: 11.5px; color: var(--muted); margin-left: 8px;">Notify when purchase goods arrive</span></div>
                        <input type="checkbox" [(ngModel)]="notifEventPurchase" style="width: 18px; height: 18px;" />
                      </label>
                      <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                        <div><strong>💲 Payment Received</strong><span style="font-size: 11.5px; color: var(--muted); margin-left: 8px;">Notify when payment is completed</span></div>
                        <input type="checkbox" [(ngModel)]="notifEventPayment" style="width: 18px; height: 18px;" />
                      </label>
                      <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                        <div><strong>ℹ System Update</strong><span style="font-size: 11.5px; color: var(--muted); margin-left: 8px;">Maintenance and platform updates</span></div>
                        <input type="checkbox" [(ngModel)]="notifSystem" style="width: 18px; height: 18px;" />
                      </label>
                    </div>
                  </div>

                  <!-- 3. Notification Preferences -->
                  <div class="table-card" style="padding: 16px 18px;">
                    <strong style="font-size: 14px; display: block; margin-bottom: 12px;">🕒 Notification Preferences</strong>
                    <div style="display: grid; gap: 10px; font-size: 12.5px;">
                      <label style="display: grid; grid-template-columns: 165px 1fr auto; align-items: center; gap: 8px;">
                        <span style="color: #475569; font-weight: 600;">Low Stock Threshold</span>
                        <input type="number" min="1" [(ngModel)]="invLowStockThreshold" />
                        <span style="color: var(--muted);">items</span>
                      </label>
                      <label style="display: grid; grid-template-columns: 165px 1fr auto; align-items: center; gap: 8px;">
                        <span style="color: #475569; font-weight: 600;">Alert Before Expiry</span>
                        <input type="number" min="1" [(ngModel)]="invExpiryDays" />
                        <span style="color: var(--muted);">days</span>
                      </label>
                      <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
                        <label style="display: flex; align-items: center; gap: 8px; cursor: pointer;">
                          <input type="checkbox" [(ngModel)]="notifDailySummary" style="width: 18px; height: 18px;" />
                          <span style="color: #475569; font-weight: 600;">Daily Summary Report at</span>
                        </label>
                        <select [(ngModel)]="notifSummaryTime" style="max-width: 130px;">
                          <option value="07:00 AM">07:00 AM</option>
                          <option value="08:00 AM">08:00 AM</option>
                          <option value="09:00 AM">09:00 AM</option>
                          <option value="06:00 PM">06:00 PM</option>
                        </select>
                      </div>
                      <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
                        <label style="display: flex; align-items: center; gap: 8px; cursor: pointer;">
                          <input type="checkbox" [(ngModel)]="notifPendingReminder" style="width: 18px; height: 18px;" />
                          <span style="color: #475569; font-weight: 600;">Pending Order Reminder every</span>
                        </label>
                        <select [(ngModel)]="notifReminderInterval" style="max-width: 130px;">
                          <option value="12 hours">12 hours</option>
                          <option value="1 day">1 day</option>
                          <option value="2 days">2 days</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  <!-- 4. Notification Recipients -->
                  <div class="table-card" style="padding: 16px 18px;">
                    <strong style="font-size: 14px; display: block; margin-bottom: 12px;">✉ Notification Recipients</strong>
                    <div style="display: grid; gap: 10px; font-size: 12.5px;">
                      <label style="display: grid; grid-template-columns: 120px 1fr; align-items: center; gap: 8px;">
                        <span style="color: #475569; font-weight: 600;">Admin Email</span>
                        <input type="email" [(ngModel)]="notifAdminEmail" placeholder="admin@abctrading.com" />
                      </label>
                      <label style="display: grid; grid-template-columns: 120px 1fr; align-items: center; gap: 8px;">
                        <span style="color: #475569; font-weight: 600;">Manager Email</span>
                        <input type="email" [(ngModel)]="notifManagerEmail" placeholder="manager@abctrading.com" />
                      </label>
                      <label style="display: grid; grid-template-columns: 120px 1fr; align-items: center; gap: 8px;">
                        <span style="color: #475569; font-weight: 600;">Sales Team</span>
                        <input type="email" [(ngModel)]="notifSalesEmail" placeholder="sales@abctrading.com" />
                      </label>
                      <div style="font-size: 11px; color: #64748b; background: #f8fafc; border: 1px solid var(--border); border-radius: 8px; padding: 7px 10px;">
                        🔒 SMTP credentials and SMS API keys are stored securely on the backend worker and are never exposed in the browser.
                      </div>
                    </div>
                  </div>
                </section>
              } @else {
                <section style="display: grid; grid-template-columns: repeat(auto-fit, minmax(420px, 1fr)); gap: 16px; margin-bottom: 16px;">
                  <!-- 1. Authentication & Access (Keycloak-enforced) -->
                  <div class="table-card" style="padding: 16px 18px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
                      <strong style="font-size: 14px;">🛡 Authentication &amp; Access</strong>
                      <span class="status-pill" style="background: #e0e7ff; color: #3730a3; font-size: 10.5px;">🔑 Enforced by Keycloak</span>
                    </div>
                    <div style="font-size: 11px; color: #3730a3; background: #eef2ff; border: 1px solid #c7d2fe; border-radius: 7px; padding: 6px 9px; margin-bottom: 10px;">
                      2FA (OTP), password rules, brute-force lockout, and login sessions are enforced by <strong>Keycloak</strong>. Manage these policies in the Keycloak Realm Admin Console (<code>:8080</code>).
                    </div>
                    <div style="display: grid; gap: 11px; font-size: 12.5px;">
                      <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                        <div><strong>Two-Factor Authentication (2FA)</strong><div style="font-size: 11px; color: var(--muted);">Require 2FA for all users</div></div>
                        <input type="checkbox" [(ngModel)]="secTwoFactor" style="width: 18px; height: 18px;" />
                      </label>
                      <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                        <div><strong>Password Policy</strong><div style="font-size: 11px; color: var(--muted);">Enforce strong password policy</div></div>
                        <input type="checkbox" [(ngModel)]="secPasswordEnforced" style="width: 18px; height: 18px;" />
                      </label>
                      <label style="display: grid; grid-template-columns: 1fr 140px; align-items: center; gap: 8px;">
                        <div><strong>Session Timeout</strong><div style="font-size: 11px; color: var(--muted);">Auto logout inactive users</div></div>
                        <select [(ngModel)]="secSessionTimeout">
                          <option value="1 Hour">1 Hour</option>
                          <option value="4 Hours">4 Hours</option>
                          <option value="8 Hours">8 Hours</option>
                          <option value="24 Hours">24 Hours</option>
                        </select>
                      </label>
                      <label style="display: grid; grid-template-columns: 1fr 100px auto; align-items: center; gap: 8px;">
                        <div><strong>Max Login Attempts</strong><div style="font-size: 11px; color: var(--muted);">Lock account after failed attempts</div></div>
                        <input type="number" min="1" max="20" [(ngModel)]="secMaxAttempts" />
                        <span style="color: var(--muted);">times</span>
                      </label>
                    </div>
                  </div>

                  <!-- 2. User Access Control (ASP.NET Core-enforced) -->
                  <div class="table-card" style="padding: 16px 18px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
                      <strong style="font-size: 14px;">👥 User Access Control</strong>
                      <span class="status-pill active" style="font-size: 10.5px;">⚙ Enforced by ASP.NET Core</span>
                    </div>
                    <div style="font-size: 11px; color: #065f46; background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 7px; padding: 6px 9px; margin-bottom: 10px;">
                      Tenant (<code>BusinessId</code>), branch (<code>BranchId</code>), role, and permission authorization are enforced by <strong>ASP.NET Core</strong> APIs.
                    </div>
                    <div style="display: grid; gap: 11px; font-size: 12.5px;">
                      <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                        <div><strong>Allow Multiple Login</strong><div style="font-size: 11px; color: var(--muted);">Allow login from multiple devices</div></div>
                        <input type="checkbox" [(ngModel)]="secAllowMultiLogin" style="width: 18px; height: 18px;" />
                      </label>
                      <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                        <div><strong>IP Restriction</strong><div style="font-size: 11px; color: var(--muted);">Restrict access by IP address</div></div>
                        <input type="checkbox" [(ngModel)]="secIpRestriction" style="width: 18px; height: 18px;" />
                      </label>
                      <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
                        <div><strong>Access to Modules</strong><div style="font-size: 11px; color: var(--muted);">Control module access by role</div></div>
                        <button type="button" class="btn-outline" style="padding: 5px 12px; font-size: 12px;" (click)="activeNav.set('users')">👥 Manage Roles</button>
                      </div>
                      <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
                        <div><strong>User Permissions</strong><div style="font-size: 11px; color: var(--muted);">Set detailed permissions</div></div>
                        <button type="button" class="btn-outline" style="padding: 5px 12px; font-size: 12px;" (click)="notify('All ' + permissions().length + ' owner permissions granted.')">🛡 Manage Permissions</button>
                      </div>
                    </div>
                  </div>

                  <!-- 3. Data Protection -->
                  <div class="table-card" style="padding: 16px 18px;">
                    <strong style="font-size: 14px; display: block; margin-bottom: 12px;">🗄 Data Protection</strong>
                    <div style="display: grid; gap: 11px; font-size: 12.5px;">
                      <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                        <div><strong>Encrypt Sensitive Data</strong><div style="font-size: 11px; color: var(--muted);">Encrypt sensitive information at rest</div></div>
                        <input type="checkbox" [(ngModel)]="secEncryptData" style="width: 18px; height: 18px;" />
                      </label>
                      <label style="display: grid; grid-template-columns: 1fr 140px; align-items: center; gap: 8px;">
                        <div><strong>Backup Frequency</strong><div style="font-size: 11px; color: var(--muted);">Automatic database backup</div></div>
                        <select [(ngModel)]="secBackupFreq">
                          <option value="Daily">Daily</option>
                          <option value="Weekly">Weekly</option>
                          <option value="Manual">Manual</option>
                        </select>
                      </label>
                      <label style="display: grid; grid-template-columns: 1fr 140px; align-items: center; gap: 8px;">
                        <div><strong>Backup Retention</strong><div style="font-size: 11px; color: var(--muted);">Keep backups for</div></div>
                        <select [(ngModel)]="backupRetention">
                          <option value="7 Days">7 Days</option>
                          <option value="30 Days">30 Days</option>
                          <option value="90 Days">90 Days</option>
                        </select>
                      </label>
                      <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                        <div><strong>Data Export Permission</strong><div style="font-size: 11px; color: var(--muted);">Allow external backup &amp; CSV export</div></div>
                        <input type="checkbox" [(ngModel)]="secAllowExport" style="width: 18px; height: 18px;" />
                      </label>
                    </div>
                  </div>

                  <!-- 4. Activity & Security Logs -->
                  <div class="table-card" style="padding: 16px 18px;">
                    <strong style="font-size: 14px; display: block; margin-bottom: 12px;">📋 Activity &amp; Security Logs</strong>
                    <div style="display: grid; gap: 11px; font-size: 12.5px;">
                      <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                        <div><strong>Enable Activity Log</strong><div style="font-size: 11px; color: var(--muted);">Track all user activities</div></div>
                        <input type="checkbox" [(ngModel)]="secActivityLog" style="width: 18px; height: 18px;" />
                      </label>
                      <label style="display: grid; grid-template-columns: 1fr 140px; align-items: center; gap: 8px;">
                        <div><strong>Log Retention Period</strong><div style="font-size: 11px; color: var(--muted);">Archive audit logs automatically</div></div>
                        <select [(ngModel)]="secLogRetention">
                          <option value="30 Days">30 Days</option>
                          <option value="90 Days">90 Days</option>
                          <option value="365 Days">365 Days</option>
                        </select>
                      </label>
                      <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
                        <div><strong>Show Login History</strong><div style="font-size: 11px; color: var(--muted);">View user login &amp; audit trail</div></div>
                        <button type="button" class="btn-outline" style="padding: 5px 12px; font-size: 12px;" (click)="notify('Audit logs available in Admin Portal (http://localhost:4202).')">🕒 View Logs</button>
                      </div>
                      <button type="button" class="btn-blue" style="margin-top: 2px; font-size: 12px; padding: 7px 12px;" (click)="triggerBackupNow()">💾 Backup Database to External Device</button>
                    </div>
                  </div>
                </section>

                <!-- Live Owner Permissions & System Health -->
                <div class="grid-2" style="margin-bottom: 16px;">
                  <section class="table-card" style="padding: 16px 18px;">
                    <h3 style="margin: 0 0 8px; font-size: 13.5px;">Owner Permissions (All Granted)</h3>
                    @for (perm of permissions(); track perm) { <code class="perm-pill">✓ {{ perm }}</code> }
                  </section>
                  <section class="table-card" style="padding: 16px 18px;">
                    <h3 style="margin: 0 0 8px; font-size: 13.5px;">Modules &amp; Outbox (Pending: {{ outbox()?.totalPending ?? 0 }})</h3>
                    @for (m of modules(); track m.path) {
                      <div style="display: flex; justify-content: space-between; padding: 5px 0; border-bottom: 1px solid #f1f5f9; font-size: 12.5px;">
                        <strong>{{ m.label }}</strong>
                        <span class="status-pill" [class.active]="m.status === 'healthy'" [class.inactive]="m.status !== 'healthy'">{{ m.status }}</span>
                      </div>
                    }
                  </section>
                </div>
              }

              <!-- Bottom Action Bar -->
              <section class="table-card" style="padding: 12px 16px; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; background: #eff6ff; border-color: #bfdbfe;">
                <span style="font-size: 13px; color: #1e40af;">
                  ℹ {{ settingsTab() === 'company' ? 'Company settings will be applied to all stores and branches under this company.' : 'System settings will take effect immediately after saving.' }}
                </span>
                <div style="display: flex; gap: 10px;">
                  <button type="button" class="btn-outline" (click)="resetSystemSettings()">↻ Reset</button>
                  <button type="button" class="btn-blue" (click)="saveSystemSettings()">💾 Save Changes</button>
                </div>
              </section>
            }
          }
        </main>
      </div>
    </div>

    <!-- Add / Edit Company Modal -->
    @if (showAddModal()) {
      <div class="modal-backdrop" (click)="showAddModal.set(false)">
        <div class="modal" (click)="$event.stopPropagation()">
          <h3 style="margin: 0 0 6px;">{{ editingCompany() ? 'Edit Company' : 'Add New Company' }}</h3>
          <p style="margin: 0 0 10px; font-size: 12px; color: var(--muted);">
            @if (editingCompany()?.isLive) {
              Updates directly in PostgreSQL via <code>PUT /api/v1/business/companies</code>.
            } @else if (editingCompany()) {
              Updates this company entry in Company Management.
            } @else {
              Saves directly to PostgreSQL via <code>POST /api/v1/business/companies</code>.
            }
          </p>
          <label>Registration No. / Code *</label>
          <input type="text" [(ngModel)]="newCompanyCode" placeholder="e.g. REG-001239" />
          <label>Company Name *</label>
          <input type="text" [(ngModel)]="newCompanyName" placeholder="e.g. Angkor Retail Co., Ltd." />
          <label>Tax Number</label>
          <input type="text" [(ngModel)]="newCompanyTaxId" placeholder="e.g. TAX-00987654" />
          <label>Default Currency</label>
          <select [(ngModel)]="newCompanyCurrency">
            <option value="USD">USD — US Dollar</option>
            <option value="KHR">KHR — Khmer Riel</option>
          </select>
          <label>Time Zone</label>
          <input type="text" [(ngModel)]="newCompanyTimeZone" placeholder="Asia/Phnom_Penh" />
          @if (editingCompany()) {
            <label>Status</label>
            <select [(ngModel)]="newCompanyActive">
              <option [ngValue]="true">Active</option>
              <option [ngValue]="false">Inactive</option>
            </select>
          }
          <div class="modal-actions">
            <button type="button" class="btn-outline" (click)="showAddModal.set(false)">Cancel</button>
            <button type="button" class="btn-blue" (click)="saveCompany()">{{ editingCompany() ? 'Save Changes' : 'Save Company' }}</button>
          </div>
        </div>
      </div>
    }

    <!-- View Company Modal -->
    @if (viewingCompany(); as vc) {
      <div class="modal-backdrop" (click)="viewingCompany.set(null)">
        <div class="modal" (click)="$event.stopPropagation()">
          <h3 style="margin: 0 0 12px;">{{ vc.name }}</h3>
          <div style="display: grid; grid-template-columns: 140px 1fr; row-gap: 8px; font-size: 13px;">
            <span style="color: var(--muted);">Registration No.</span><code>{{ vc.code }}</code>
            <span style="color: var(--muted);">Tax Number</span><code>{{ vc.taxId || '—' }}</code>
            <span style="color: var(--muted);">Default Currency</span><strong>{{ vc.currencyCode }}</strong>
            <span style="color: var(--muted);">Time Zone</span><span>{{ vc.timeZone }}</span>
            <span style="color: var(--muted);">Status</span>
            <span class="status-pill" [class.active]="vc.isActive" [class.inactive]="!vc.isActive" style="width: fit-content;">
              <span class="dot"></span>{{ vc.isActive ? 'Active' : 'Inactive' }}
            </span>
          </div>
          <div class="modal-actions">
            <button type="button" class="btn-blue" (click)="viewingCompany.set(null); openEditCompany(vc)">Edit</button>
            <button type="button" class="btn-outline" (click)="viewingCompany.set(null)">Close</button>
          </div>
        </div>
      </div>
    }

    <!-- Delete Confirmation Modal with 10-Second Countdown -->
    @if (deletingCompany(); as dc) {
      <div class="modal-backdrop" (click)="cancelDelete()">
        <div class="modal" (click)="$event.stopPropagation()" style="max-width: 430px;">
          <h3 style="margin: 0 0 6px; color: #b91c1c;">⚠ Confirm Delete Company</h3>
          <p style="margin: 0 0 12px; font-size: 13px; color: #334155;">
            Are you sure you want to delete <strong>{{ dc.name }}</strong> (<code>{{ dc.code }}</code>)?
            This action cannot be undone.
          </p>

          <div style="padding: 12px; border-radius: 10px; text-align: center; margin-bottom: 12px;"
            [style.background]="deleteCountdown() > 0 ? '#fef2f2' : '#fff7ed'"
            [style.border]="deleteCountdown() > 0 ? '1px solid #fecaca' : '1px solid #fed7aa'">
            @if (deleteCountdown() > 0) {
              <div style="font-size: 12px; color: #991b1b; font-weight: 600;">
                Please wait before confirming deletion
              </div>
              <div style="font-size: 28px; font-weight: 800; color: #dc2626; margin-top: 2px;">
                {{ deleteCountdown() }}s
              </div>
            } @else {
              <div style="font-size: 13px; color: #c2410c; font-weight: 700;">
                Ready — You can now confirm delete.
              </div>
            }
          </div>

          <div class="modal-actions">
            <button type="button" class="btn-outline" (click)="cancelDelete()">Cancel</button>
            <button
              type="button"
              class="btn-blue"
              style="background: #dc2626;"
              [style.opacity]="deleteCountdown() > 0 ? '0.5' : '1'"
              [style.cursor]="deleteCountdown() > 0 ? 'not-allowed' : 'pointer'"
              [disabled]="deleteCountdown() > 0"
              (click)="confirmDeleteCompany()">
              {{ deleteCountdown() > 0 ? 'Delete (' + deleteCountdown() + 's)' : 'Confirm Delete' }}
            </button>
          </div>
        </div>
      </div>
    }

    <!-- Store Add / Edit Modal -->
    @if (showStoreModal()) {
      <div class="modal-backdrop" (click)="showStoreModal.set(false)">
        <div class="modal" (click)="$event.stopPropagation()">
          <h3 style="margin: 0 0 8px;">{{ editingStore() ? 'Edit Store' : 'Add New Store' }}</h3>
          <label>Store Code *</label>
          <input type="text" [(ngModel)]="storeFormCode" placeholder="e.g. ST004" />
          <label>Store Name *</label>
          <input type="text" [(ngModel)]="storeFormName" placeholder="e.g. Phnom Penh Flagship" />
          <label>Address</label>
          <input type="text" [(ngModel)]="storeFormAddress" placeholder="No. 123, Monivong Blvd" />
          <label>Phone</label>
          <input type="text" [(ngModel)]="storeFormPhone" placeholder="+855 12 345 678" />
          <label>Email</label>
          <input type="text" [(ngModel)]="storeFormEmail" placeholder="info@store.com" />
          <label>Status</label>
          <select [(ngModel)]="storeFormActive">
            <option [ngValue]="true">Active</option>
            <option [ngValue]="false">Inactive</option>
          </select>
          <div class="modal-actions">
            <button type="button" class="btn-outline" (click)="showStoreModal.set(false)">Cancel</button>
            <button type="button" class="btn-blue" (click)="saveStore()">{{ editingStore() ? 'Save Changes' : 'Save Store' }}</button>
          </div>
        </div>
      </div>
    }

    <!-- Branch Add / Edit Modal -->
    @if (showBranchModal()) {
      <div class="modal-backdrop" (click)="showBranchModal.set(false)">
        <div class="modal" (click)="$event.stopPropagation()">
          <h3 style="margin: 0 0 8px;">{{ editingBranch() ? 'Edit Branch' : 'Add New Branch' }}</h3>
          <label>Branch Code *</label>
          <input type="text" [(ngModel)]="branchFormCode" placeholder="e.g. BR007" />
          <label>Branch Name *</label>
          <input type="text" [(ngModel)]="branchFormName" placeholder="e.g. Sen Sok Branch" />
          <label>Address</label>
          <input type="text" [(ngModel)]="branchFormAddress" placeholder="Sen Sok, Phnom Penh" />
          <label>Sync Node ID</label>
          <input type="text" [(ngModel)]="branchFormSyncNode" placeholder="node-br007" />
          <label>Status</label>
          <select [(ngModel)]="branchFormActive">
            <option [ngValue]="true">Active</option>
            <option [ngValue]="false">Inactive</option>
          </select>
          <div class="modal-actions">
            <button type="button" class="btn-outline" (click)="showBranchModal.set(false)">Cancel</button>
            <button type="button" class="btn-blue" (click)="saveBranch()">{{ editingBranch() ? 'Save Changes' : 'Save Branch' }}</button>
          </div>
        </div>
      </div>
    }

    <!-- User Add / Edit Modal -->
    @if (showUserModal()) {
      <div class="modal-backdrop" (click)="showUserModal.set(false)">
        <div class="modal" (click)="$event.stopPropagation()">
          <h3 style="margin: 0 0 8px;">{{ editingUser() ? 'Edit User' : 'Add New User' }}</h3>
          <label>Full Name *</label>
          <input type="text" [(ngModel)]="userFormFullName" placeholder="e.g. Sok Dara" />
          <label>Username *</label>
          <input type="text" [(ngModel)]="userFormUsername" placeholder="e.g. sokdara" />
          <label>Email *</label>
          <input type="email" [(ngModel)]="userFormEmail" placeholder="sok.dara@abc.com" />
          <label>Phone</label>
          <input type="text" [(ngModel)]="userFormPhone" placeholder="+855 12 345 678" />
          <label>Role</label>
          <select [(ngModel)]="userFormRole">
            <option value="Super Admin">Super Admin</option>
            <option value="Owner">Owner</option>
            <option value="Manager">Manager</option>
            <option value="Cashier">Cashier</option>
            <option value="Inventory">Inventory</option>
            <option value="Accountant">Accountant</option>
            <option value="Sales">Sales</option>
            <option value="Purchasing">Purchasing</option>
          </select>
          <label>Branch</label>
          <input type="text" [(ngModel)]="userFormBranch" placeholder="Downtown Branch" />
          <label>Status</label>
          <select [(ngModel)]="userFormActive">
            <option [ngValue]="true">Active</option>
            <option [ngValue]="false">Inactive</option>
          </select>
          <div class="modal-actions">
            <button type="button" class="btn-outline" (click)="showUserModal.set(false)">Cancel</button>
            <button type="button" class="btn-blue" (click)="saveUser()">{{ editingUser() ? 'Save Changes' : 'Save User' }}</button>
          </div>
        </div>
      </div>
    }

    <!-- Generic 10-Second Countdown Delete Modal (Store / Branch / User) -->
    @if (pendingDelete(); as pd) {
      <div class="modal-backdrop" (click)="cancelGenericDelete()">
        <div class="modal" (click)="$event.stopPropagation()" style="max-width: 430px;">
          <h3 style="margin: 0 0 6px; color: #b91c1c;">⚠ Confirm Delete {{ pd.kind | titlecase }}</h3>
          <p style="margin: 0 0 12px; font-size: 13px; color: #334155;">
            Are you sure you want to delete <strong>{{ pd.label }}</strong>? This action cannot be undone.
          </p>
          <div style="padding: 12px; border-radius: 10px; text-align: center; margin-bottom: 12px;"
            [style.background]="genericDeleteCountdown() > 0 ? '#fef2f2' : '#fff7ed'"
            [style.border]="genericDeleteCountdown() > 0 ? '1px solid #fecaca' : '1px solid #fed7aa'">
            @if (genericDeleteCountdown() > 0) {
              <div style="font-size: 12px; color: #991b1b; font-weight: 600;">Please wait before confirming deletion</div>
              <div style="font-size: 28px; font-weight: 800; color: #dc2626; margin-top: 2px;">{{ genericDeleteCountdown() }}s</div>
            } @else {
              <div style="font-size: 13px; color: #c2410c; font-weight: 700;">Ready — You can now confirm delete.</div>
            }
          </div>
          <div class="modal-actions">
            <button type="button" class="btn-outline" (click)="cancelGenericDelete()">Cancel</button>
            <button
              type="button"
              class="btn-blue"
              style="background: #dc2626;"
              [style.opacity]="genericDeleteCountdown() > 0 ? '0.5' : '1'"
              [style.cursor]="genericDeleteCountdown() > 0 ? 'not-allowed' : 'pointer'"
              [disabled]="genericDeleteCountdown() > 0"
              (click)="confirmGenericDelete()">
              {{ genericDeleteCountdown() > 0 ? 'Delete (' + genericDeleteCountdown() + 's)' : 'Confirm Delete' }}
            </button>
          </div>
        </div>
      </div>
    }

    <!-- Create / Edit Promotion Modal -->
    @if (showPromoModal()) {
      <div class="modal-backdrop" (click)="showPromoModal.set(false)">
        <div class="modal" (click)="$event.stopPropagation()" style="max-width: 500px;">
          <h3 style="margin: 0 0 8px;">{{ editingPromo() ? 'Edit Promotion' : 'Create Promotion' }}</h3>
          <label>Promotion Name *</label>
          <input type="text" [(ngModel)]="promoFormName" placeholder="e.g. Khmer New Year Sale" />
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
            <div>
              <label>Promotion Type</label>
              <select [(ngModel)]="promoFormType">
                <option value="Percentage">Percentage (%)</option>
                <option value="Fixed Amount">Fixed Amount ($)</option>
                <option value="BOGO">Buy 1 Get 1 (BOGO)</option>
                <option value="Member">Member Discount</option>
              </select>
            </div>
            <div>
              <label>Discount Value</label>
              <input type="number" min="0" step="0.5" [(ngModel)]="promoFormValue" />
            </div>
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
            <div>
              <label>Applicable Stores / Branches</label>
              <select [(ngModel)]="promoFormStores">
                <option value="All Stores">All Stores</option>
                <option value="Downtown Branch">Downtown Branch</option>
                <option value="Main Flagship">Main Flagship</option>
              </select>
            </div>
            <div>
              <label>Applicable Products / Categories</label>
              <input type="text" [(ngModel)]="promoFormScope" placeholder="e.g. Beverages, Snacks" />
            </div>
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
            <div>
              <label>Start Date</label>
              <input type="date" [(ngModel)]="promoFormStart" />
            </div>
            <div>
              <label>End Date</label>
              <input type="date" [(ngModel)]="promoFormEnd" />
            </div>
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
            <div>
              <label>Minimum Purchase ($)</label>
              <input type="number" min="0" step="1" [(ngModel)]="promoFormMinPurchase" />
            </div>
            <div>
              <label>Priority (1 = Highest)</label>
              <input type="number" min="1" [(ngModel)]="promoFormPriority" />
            </div>
          </div>
          <label style="display: flex; align-items: center; gap: 8px; margin-top: 12px; cursor: pointer;">
            <input type="checkbox" [(ngModel)]="promoFormAllowStacking" style="width: auto;" />
            Allow stacking with other discounts / member price
          </label>
          <div class="modal-actions">
            <button type="button" class="btn-outline" (click)="showPromoModal.set(false)">Cancel</button>
            <button type="button" class="btn-blue" (click)="savePromotion()">{{ editingPromo() ? 'Save Changes' : 'Create Promotion' }}</button>
          </div>
        </div>
      </div>
    }

    <!-- New Stock Transfer Modal -->
    @if (showTransferModal()) {
      <div class="modal-backdrop" (click)="showTransferModal.set(false)">
        <div class="modal" (click)="$event.stopPropagation()" style="max-width: 540px;">
          <h3 style="margin: 0 0 6px;">New Stock Transfer</h3>
          <label>Transfer No. *</label>
          <input type="text" [(ngModel)]="trFormNo" placeholder="ST-2026-007" />
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
            <div>
              <label>From Store / Branch *</label>
              <select [(ngModel)]="trFormFrom">
                @for (loc of transferLocations; track loc) {
                  <option [value]="loc">{{ loc }}</option>
                }
              </select>
            </div>
            <div>
              <label>To Store / Branch *</label>
              <select [(ngModel)]="trFormTo">
                @for (loc of transferLocations; track loc) {
                  <option [value]="loc">{{ loc }}</option>
                }
              </select>
            </div>
          </div>

          <div style="margin-top: 10px; border: 1px solid var(--border); border-radius: 10px; padding: 10px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
              <strong style="font-size: 12.5px;">Transfer Items</strong>
              <button type="button" class="btn-outline" style="padding: 3px 9px; font-size: 11.5px;" (click)="addTransferLine()">+ Add Item</button>
            </div>
            <datalist id="transferProductOptions">
              @for (p of liveProducts(); track p.id) {
                <option [value]="p.name">{{ p.sku }} · Stock: {{ stockForProduct(p.id) }}</option>
              }
            </datalist>
            @for (line of trFormLines; track $index; let idx = $index) {
              <div style="display: grid; grid-template-columns: 2.2fr 0.8fr auto; gap: 6px; margin-bottom: 6px; align-items: center;">
                <input type="text" list="transferProductOptions" [(ngModel)]="line.productName" placeholder="Type or select product..." />
                <input type="number" min="1" [(ngModel)]="line.qty" placeholder="Qty" />
                <button type="button" class="act-btn red" title="Remove" (click)="removeTransferLine(idx)">✕</button>
              </div>
            }
          </div>

          <div class="modal-actions">
            <button type="button" class="btn-outline" (click)="showTransferModal.set(false)">Cancel</button>
            <button type="button" class="btn-blue" (click)="saveNewTransfer()">Create Transfer</button>
          </div>
        </div>
      </div>
    }

    <!-- View Stock Transfer Modal -->
    @if (viewingTransfer(); as vt) {
      <div class="modal-backdrop" (click)="viewingTransfer.set(null)">
        <div class="modal" (click)="$event.stopPropagation()" style="max-width: 480px;">
          <h3 style="margin: 0 0 6px;">Transfer {{ vt.transferNo }}</h3>
          <div style="font-size: 12.5px; color: #334155; display: grid; gap: 4px; margin-bottom: 12px;">
            <div><strong>Date:</strong> {{ vt.date | date:'medium' }}</div>
            <div><strong>From:</strong> {{ vt.fromStore }} → <strong>To:</strong> {{ vt.toStore }}</div>
            <div><strong>Status:</strong> {{ vt.status }}</div>
          </div>
          <table class="data-table" style="font-size: 12.5px; margin-bottom: 12px;">
            <thead><tr><th>#</th><th>Product</th><th class="num">Qty</th></tr></thead>
            <tbody>
              @for (item of vt.items; track $index; let ii = $index) {
                <tr><td>{{ ii + 1 }}</td><td>{{ item.productName }}</td><td class="num"><strong>{{ item.qty }}</strong></td></tr>
              }
            </tbody>
          </table>
          <div class="modal-actions">
            <button type="button" class="btn-outline" (click)="viewingTransfer.set(null)">Close</button>
            <button type="button" class="btn-blue" (click)="printTransfer(vt)">🖨 Print</button>
          </div>
        </div>
      </div>
    }

    <!-- Adjust Stock Modal -->
    @if (showAdjustStockModal()) {
      <div class="modal-backdrop" (click)="showAdjustStockModal.set(false)">
        <div class="modal" (click)="$event.stopPropagation()" style="max-width: 440px;">
          <h3 style="margin: 0 0 6px;">Adjust Stock</h3>
          <p style="margin: 0 0 10px; font-size: 12px; color: var(--muted);">Updates PostgreSQL live via <code>POST /api/v1/inventory/adjustments</code>.</p>
          <label>Product *</label>
          <select [(ngModel)]="adjProductId">
            @for (p of liveProducts(); track p.id) {
              <option [ngValue]="p.id">{{ p.name }} ({{ p.sku }}) — Current: {{ stockForProduct(p.id) }}</option>
            }
          </select>
          <label>Quantity Change (+ add, - deduct) *</label>
          <input type="number" [(ngModel)]="adjDeltaQty" placeholder="e.g. 50 or -5" />
          <label>Reason</label>
          <input type="text" [(ngModel)]="adjReason" placeholder="Manual stock count / Restock" />
          <div class="modal-actions">
            <button type="button" class="btn-outline" (click)="showAdjustStockModal.set(false)">Cancel</button>
            <button type="button" class="btn-blue" (click)="submitStockAdjustment()">Apply Adjustment</button>
          </div>
        </div>
      </div>
    }

    <!-- Create Purchase Order Modal -->
    @if (showPoModal()) {
      <div class="modal-backdrop" (click)="showPoModal.set(false)">
        <div class="modal" (click)="$event.stopPropagation()" style="max-width: 580px;">
          <h3 style="margin: 0 0 6px;">Create Purchase Order</h3>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
            <div>
              <label>PO Number *</label>
              <input type="text" [(ngModel)]="poFormNumber" placeholder="PO-2026-009" />
            </div>
            <div>
              <label>Currency</label>
              <select [(ngModel)]="poFormCurrency">
                <option value="USD">USD ($)</option>
                <option value="KHR">KHR (៛)</option>
              </select>
            </div>
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
            <div>
              <label>Supplier *</label>
              <select [(ngModel)]="poFormSupplierName">
                @for (s of allSuppliers(); track s.id) {
                  <option [value]="s.name">{{ s.name }}</option>
                }
              </select>
            </div>
            <div>
              <label>Expected Delivery Date</label>
              <input type="date" [(ngModel)]="poFormExpectedDate" />
            </div>
          </div>

          <div style="margin-top: 10px; border: 1px solid var(--border); border-radius: 10px; padding: 10px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
              <strong style="font-size: 12.5px;">Order Line Items</strong>
              <button type="button" class="btn-outline" style="padding: 3px 9px; font-size: 11.5px;" (click)="addPoLine()">+ Add Item</button>
            </div>
            <datalist id="poProductOptions">
              @for (p of liveProducts(); track p.id) {
                <option [value]="p.name">{{ p.sku }} · {{ p.barcode }} · Cost: {{ p.costPrice | currency }}</option>
              }
            </datalist>
            <div style="display: grid; grid-template-columns: 2fr 0.7fr 0.9fr auto; gap: 6px; margin-bottom: 4px; font-size: 11px; color: var(--muted); font-weight: 600;">
              <span>Product Name (type or select)</span>
              <span>Qty</span>
              <span>Unit Price</span>
              <span></span>
            </div>
            @for (line of poFormLines; track $index; let idx = $index) {
              <div style="display: grid; grid-template-columns: 2fr 0.7fr 0.9fr auto; gap: 6px; margin-bottom: 6px; align-items: center;">
                <input
                  type="text"
                  list="poProductOptions"
                  [(ngModel)]="line.productName"
                  (ngModelChange)="onPoProductChange(line)"
                  placeholder="Type or select product..." />
                <input type="number" min="1" [(ngModel)]="line.qty" placeholder="Qty" />
                <input type="number" min="0" step="0.01" [(ngModel)]="line.unitPrice" placeholder="Price" />
                <button type="button" class="act-btn red" title="Remove" (click)="removePoLine(idx)">✕</button>
              </div>
            }
            <div style="text-align: right; font-size: 13px; margin-top: 6px;">
              Total: <strong style="color: var(--blue);">{{ poFormTotal() | currency }}</strong>
            </div>
          </div>

          <div class="modal-actions">
            <button type="button" class="btn-outline" (click)="showPoModal.set(false)">Cancel</button>
            <button type="button" class="btn-blue" (click)="saveNewPo()">Create Purchase Order</button>
          </div>
        </div>
      </div>
    }

    <!-- Add / Edit Customer Modal -->
    @if (showCustomerModal()) {
      <div class="modal-backdrop" (click)="showCustomerModal.set(false)">
        <div class="modal" (click)="$event.stopPropagation()" style="max-width: 520px;">
          <h3 style="margin: 0 0 6px;">{{ editingCustomer() ? 'Edit Customer' : 'Add New Customer' }}</h3>
          <div style="display: grid; grid-template-columns: 1fr 2fr; gap: 10px;">
            <div>
              <label>Customer Code *</label>
              <input type="text" [(ngModel)]="custFormCode" placeholder="CUST009" />
            </div>
            <div>
              <label>Customer Name *</label>
              <input type="text" [(ngModel)]="custFormName" placeholder="e.g. Sok Dara" />
            </div>
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
            <div>
              <label>Customer Type</label>
              <select [(ngModel)]="custFormType">
                @for (t of customerTypes; track t) {
                  <option [value]="t">{{ t }}</option>
                }
              </select>
            </div>
            <div>
              <label>Membership Level</label>
              <select [(ngModel)]="custFormMembership">
                @for (m of membershipLevels; track m) {
                  <option [value]="m">{{ m }}</option>
                }
              </select>
            </div>
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
            <div>
              <label>Phone *</label>
              <input type="text" [(ngModel)]="custFormPhone" placeholder="+855 12 345 678" />
            </div>
            <div>
              <label>Email</label>
              <input type="email" [(ngModel)]="custFormEmail" placeholder="sok.dara@gmail.com" />
            </div>
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
            <div>
              <label>Region</label>
              <select [(ngModel)]="custFormRegion">
                @for (r of customerRegions; track r) {
                  <option [value]="r">{{ r }}</option>
                }
              </select>
            </div>
            <div>
              <label>Loyalty Points</label>
              <input type="number" min="0" [(ngModel)]="custFormPoints" />
            </div>
          </div>
          <label>Address</label>
          <input type="text" [(ngModel)]="custFormAddress" placeholder="Phnom Penh, Cambodia" />
          <label>Notes</label>
          <input type="text" [(ngModel)]="custFormNotes" placeholder="Regular customer, good payment history." />
          <label>Status</label>
          <select [(ngModel)]="custFormActive">
            <option [ngValue]="true">Active</option>
            <option [ngValue]="false">Inactive</option>
          </select>
          <div class="modal-actions">
            <button type="button" class="btn-outline" (click)="showCustomerModal.set(false)">Cancel</button>
            <button type="button" class="btn-blue" (click)="saveCustomer()">{{ editingCustomer() ? 'Save Changes' : 'Save Customer' }}</button>
          </div>
        </div>
      </div>
    }

    <!-- Add / Edit Supplier Modal -->
    @if (showSupplierModal()) {
      <div class="modal-backdrop" (click)="showSupplierModal.set(false)">
        <div class="modal" (click)="$event.stopPropagation()" style="max-width: 520px;">
          <h3 style="margin: 0 0 6px;">{{ editingSupplier() ? 'Edit Supplier' : 'Add New Supplier' }}</h3>
          <p style="margin: 0 0 10px; font-size: 12px; color: var(--muted);">
            {{ editingSupplier()?.isLive ? 'Updates PostgreSQL via PUT /api/v1/purchases/suppliers.' : 'Saves supplier details to PostgreSQL via POST /api/v1/purchases/suppliers.' }}
          </p>
          <div style="display: grid; grid-template-columns: 1fr 2fr; gap: 10px;">
            <div>
              <label>Supplier Code *</label>
              <input type="text" [(ngModel)]="supFormCode" placeholder="SUP009" />
            </div>
            <div>
              <label>Company Name *</label>
              <input type="text" [(ngModel)]="supFormName" placeholder="e.g. ABC Trading Co., Ltd." />
            </div>
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
            <div>
              <label>Category</label>
              <select [(ngModel)]="supFormCategory">
                @for (cat of supplierCategories; track cat) {
                  <option [value]="cat">{{ cat }}</option>
                }
              </select>
            </div>
            <div>
              <label>Country</label>
              <select [(ngModel)]="supFormCountry">
                @for (ctry of supplierCountries; track ctry) {
                  <option [value]="ctry">{{ ctry }}</option>
                }
              </select>
            </div>
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
            <div>
              <label>Contact Person</label>
              <input type="text" [(ngModel)]="supFormContact" placeholder="Mr. David Lee" />
            </div>
            <div>
              <label>Phone</label>
              <input type="text" [(ngModel)]="supFormPhone" placeholder="+855 12 345 678" />
            </div>
          </div>
          <label>Email</label>
          <input type="email" [(ngModel)]="supFormEmail" placeholder="david@abctrading.com" />
          <label>Business Address</label>
          <input type="text" [(ngModel)]="supFormAddress" placeholder="No. 123, Monivong Blvd, Phnom Penh" />
          <label>Description</label>
          <input type="text" [(ngModel)]="supFormDescription" placeholder="Leading supplier of retail products" />
          <label>Status</label>
          <select [(ngModel)]="supFormActive">
            <option [ngValue]="true">Active</option>
            <option [ngValue]="false">Inactive</option>
          </select>
          <div class="modal-actions">
            <button type="button" class="btn-outline" (click)="showSupplierModal.set(false)">Cancel</button>
            <button type="button" class="btn-blue" (click)="saveSupplier()">{{ editingSupplier() ? 'Save Changes' : 'Save Supplier' }}</button>
          </div>
        </div>
      </div>
    }

    <!-- Add / Edit Product Modal -->
    @if (showProductModal()) {
      <div class="modal-backdrop" (click)="showProductModal.set(false)">
        <div class="modal" (click)="$event.stopPropagation()">
          <h3 style="margin: 0 0 6px;">{{ editingProduct() ? 'Edit Product' : 'Add New Product' }}</h3>
          <p style="margin: 0 0 10px; font-size: 12px; color: var(--muted);">
            Saves directly to PostgreSQL via <code>{{ editingProduct() ? 'PUT /api/v1/products/' + editingProduct()?.id : 'POST /api/v1/products' }}</code>.
          </p>
          <label>Category *</label>
          <select [(ngModel)]="prodFormCategoryId">
            @for (cat of categories(); track cat.id) {
              <option [ngValue]="cat.id">{{ cat.name }}</option>
            }
          </select>
          <label>Product Name *</label>
          <input type="text" [(ngModel)]="prodFormName" placeholder="e.g. Green Tea 500ml" />
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
            <div>
              <label>SKU *</label>
              <input type="text" [(ngModel)]="prodFormSku" placeholder="BEV-2001" />
            </div>
            <div>
              <label>Barcode *</label>
              <input type="text" [(ngModel)]="prodFormBarcode" placeholder="8850002001" />
            </div>
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px;">
            <div>
              <label>Cost Price (USD)</label>
              <input type="number" min="0" step="0.01" [(ngModel)]="prodFormCost" />
            </div>
            <div>
              <label>Selling Price (USD)</label>
              <input type="number" min="0" step="0.01" [(ngModel)]="prodFormPrice" />
            </div>
            <div>
              <label>Unit</label>
              <input type="text" [(ngModel)]="prodFormUnitCode" placeholder="PCS" />
            </div>
          </div>
          <label>Description</label>
          <input type="text" [(ngModel)]="prodFormDescription" placeholder="Optional product description" />
          @if (editingProduct()) {
            <label>Status</label>
            <select [(ngModel)]="prodFormIsActive">
              <option [ngValue]="true">Active</option>
              <option [ngValue]="false">Inactive</option>
            </select>
          }
          <div class="modal-actions">
            <button type="button" class="btn-outline" (click)="showProductModal.set(false)">Cancel</button>
            <button type="button" class="btn-blue" (click)="saveProduct()">{{ editingProduct() ? 'Save Changes' : 'Save Product' }}</button>
          </div>
        </div>
      </div>
    }

    <!-- Alert Message Modal -->
    @if (alertMessage(); as am) {
      <div class="modal-backdrop" (click)="alertMessage.set('')">
        <div class="modal" (click)="$event.stopPropagation()" style="max-width: 420px; text-align: center;">
          <div style="width: 48px; height: 48px; border-radius: 50%; background: #fee2e2; color: #dc2626; display: grid; place-items: center; font-size: 22px; margin: 0 auto 10px;">
            ⚠
          </div>
          <h3 style="margin: 0 0 8px; color: #b91c1c;">Action Blocked</h3>
          <p style="margin: 0 0 16px; font-size: 13.5px; color: #334155; line-height: 1.5;">{{ am }}</p>
          <button type="button" class="btn-blue" style="min-width: 110px;" (click)="alertMessage.set('')">OK</button>
        </div>
      </div>
    }

    @if (toast()) { <div class="toast">{{ toast() }}</div> }
  `,
})
export class AppComponent implements OnInit {
  private readonly api = inject(StoreApiService);
  private readonly http = inject(HttpClient);

  readonly navItems: { key: OwnerNav; label: string; icon: string }[] = [
    { key: 'dashboard', label: 'Dashboard', icon: '⌂' },
    { key: 'companies', label: 'Company Management', icon: '🏢' },
    { key: 'branches', label: 'Store and Branch Management', icon: '🏪' },
    { key: 'users', label: 'User Management', icon: '👥' },
    { key: 'products', label: 'Product Management', icon: '📦' },
    { key: 'pricing', label: 'Pricing and Promotions', icon: '🏷' },
    { key: 'suppliers', label: 'Supplier Management', icon: '🚚' },
    { key: 'customers', label: 'Customer Management', icon: '🙋' },
    { key: 'purchasing', label: 'Purchasing', icon: '🛒' },
    { key: 'inventory', label: 'Inventory', icon: '▤' },
    { key: 'transfers', label: 'Stock Transfers', icon: '⇄' },
    { key: 'salesReports', label: 'Sales Reports', icon: '📊' },
    { key: 'financialReports', label: 'Financial Reports', icon: '💲' },
    { key: 'settings', label: 'System Settings', icon: '⚙' },
  ];

  readonly activeNav = signal<OwnerNav>('companies');
  readonly activeMenuLabel = computed(() => this.navItems.find((n) => n.key === this.activeNav())?.label ?? 'Dashboard');

  readonly themes = [
    { key: 'navy-blue', label: 'Navy Blue', navy: '#0b1b3a', navyHover: '#132852', accent: '#1a73e8', accentDark: '#1558b0' },
    { key: 'white-light', label: 'White (No Color)', navy: '#ffffff', navyHover: '#f1f5f9', accent: '#1a73e8', accentDark: '#1558b0' },
    { key: 'forest-green', label: 'Forest Green', navy: '#0f2d21', navyHover: '#164231', accent: '#16a34a', accentDark: '#15803d' },
    { key: 'indigo-slate', label: 'Indigo Slate', navy: '#0e1326', navyHover: '#1a2140', accent: '#6366f1', accentDark: '#4f46e5' },
    { key: 'coral-warm', label: 'Coral Warm', navy: '#2c1810', navyHover: '#432519', accent: '#ff6634', accentDark: '#e85120' },
    { key: 'charcoal-teal', label: 'Charcoal Teal', navy: '#0f262c', navyHover: '#173b44', accent: '#0d9488', accentDark: '#0f766e' },
  ];
  readonly selectedTheme = signal('white-light');

  companySearch = '';
  statusFilter = 'all';
  currencyFilter = 'all';

  readonly showAddModal = signal(false);
  readonly editingCompany = signal<CompanyRow | null>(null);
  readonly viewingCompany = signal<CompanyRow | null>(null);
  readonly deletingCompany = signal<CompanyRow | null>(null);
  readonly deleteCountdown = signal(0);
  private deleteTimer?: ReturnType<typeof setInterval>;

  newCompanyCode = '';
  newCompanyName = '';
  newCompanyTaxId = '';
  newCompanyCurrency = 'USD';
  newCompanyTimeZone = 'Asia/Phnom_Penh';
  newCompanyActive = true;

  readonly toast = signal('');
  readonly alertMessage = signal('');

  readonly demoCompanies = signal<CompanyRow[]>([
    { id: 'demo-1', code: 'REG-001234', name: 'ABC Retail Co., Ltd.', taxId: 'TAX-00123456', currencyCode: 'USD', timeZone: 'Asia/Phnom_Penh', isActive: true, createdAt: '2026-12-10T09:15:00Z' },
    { id: 'demo-2', code: 'REG-001235', name: 'Global Market Co., Ltd.', taxId: 'TAX-00234567', currencyCode: 'KHR', timeZone: 'Asia/Phnom_Penh', isActive: true, createdAt: '2026-12-08T14:30:00Z' },
    { id: 'demo-3', code: 'REG-001236', name: 'Lucky Store Group', taxId: 'TAX-00345678', currencyCode: 'USD', timeZone: 'Asia/Phnom_Penh', isActive: true, createdAt: '2026-12-05T11:20:00Z' },
    { id: 'demo-4', code: 'REG-001237', name: 'Premium Trading Co.', taxId: 'TAX-00456789', currencyCode: 'KHR', timeZone: 'Asia/Phnom_Penh', isActive: false, createdAt: '2026-11-28T16:10:00Z' },
    { id: 'demo-5', code: 'REG-001238', name: 'Green Life Co., Ltd.', taxId: 'TAX-00567890', currencyCode: 'USD', timeZone: 'Asia/Phnom_Penh', isActive: true, createdAt: '2026-11-25T10:45:00Z' },
  ]);

  readonly liveCompanies = signal<CompanyRow[]>([]);
  readonly allCompanies = computed(() => [...this.liveCompanies(), ...this.demoCompanies()]);

  readonly filteredCompanies = computed(() => {
    const q = this.companySearch.trim().toLowerCase();
    return this.allCompanies().filter((c) => {
      const qMatch = !q || c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q) || (c.taxId ?? '').toLowerCase().includes(q);
      const sMatch = this.statusFilter === 'all' || (this.statusFilter === 'active' ? c.isActive : !c.isActive);
      const curMatch = this.currencyFilter === 'all' || c.currencyCode === this.currencyFilter;
      return qMatch && sMatch && curMatch;
    });
  });

  readonly stores = signal<StoreRow[]>([]);
  readonly branches = signal<BranchRow[]>([]);

  // Store & Branch Management UI state
  storeSearch = '';
  readonly selectedStoreId = signal<string>('');
  readonly storeDetailTab = signal<'branches' | 'info' | 'settings'>('branches');

  readonly demoStores = signal<StoreRow[]>([
    { id: 'st-1', code: 'ST001', name: 'ABC Retail Store', address: 'No. 123, Monivong Blvd, Phnom Penh', phone: '+855 12 345 678', email: 'info@abcretail.com', isActive: true },
    { id: 'st-2', code: 'ST002', name: 'Global Market', address: 'No. 456, Mao Tse Toung Blvd, Phnom Penh', phone: '+855 12 987 654', email: 'hello@globalmarket.com', isActive: true },
    { id: 'st-3', code: 'ST003', name: 'Lucky Store Group', address: 'No. 789, Sihanouk Blvd, Phnom Penh', phone: '+855 11 222 333', email: 'contact@luckystore.com', isActive: true },
  ]);

  readonly demoBranches = signal<BranchRow[]>([
    { id: 'br-1', storeId: 'st-1', code: 'BR001', name: 'Downtown Branch', address: '123 Main St, Phnom Penh', syncNodeId: 'node-br001', isHeadquarters: true, isActive: true },
    { id: 'br-2', storeId: 'st-1', code: 'BR002', name: 'Central Branch', address: '456 Central Ave, Phnom Penh', syncNodeId: 'node-br002', isHeadquarters: false, isActive: true },
    { id: 'br-3', storeId: 'st-1', code: 'BR003', name: 'Airport Branch', address: 'Airport Road, Phnom Penh', syncNodeId: 'node-br003', isHeadquarters: false, isActive: true },
    { id: 'br-4', storeId: 'st-1', code: 'BR004', name: 'BKK Branch', address: 'BKK Area, Phnom Penh', syncNodeId: 'node-br004', isHeadquarters: false, isActive: false },
    { id: 'br-5', storeId: 'st-1', code: 'BR005', name: 'Riverside Branch', address: 'Riverside Road, Phnom Penh', syncNodeId: 'node-br005', isHeadquarters: false, isActive: true },
    { id: 'br-6', storeId: 'st-2', code: 'BR006', name: 'Toul Kork Branch', address: 'St 315, Phnom Penh', syncNodeId: 'node-br006', isHeadquarters: true, isActive: true },
  ]);

  readonly allStores = computed(() => [...this.stores().map((s) => ({ ...s, isLive: true })), ...this.demoStores()]);
  readonly allBranches = computed(() => [...this.branches().map((b) => ({ ...b, isLive: true })), ...this.demoBranches()]);
  readonly activeBranchesCount = computed(() => this.allBranches().filter((b) => b.isActive).length);
  readonly inactiveBranchesCount = computed(() => this.allBranches().filter((b) => !b.isActive).length);

  readonly filteredStores = computed(() => {
    const q = this.storeSearch.trim().toLowerCase();
    if (!q) return this.allStores();
    return this.allStores().filter((s) => s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q));
  });

  readonly selectedStore = computed(() => {
    const id = this.selectedStoreId();
    return this.allStores().find((s) => s.id === id) ?? this.allStores()[0] ?? null;
  });

  readonly branchesForSelectedStore = computed(() => {
    const st = this.selectedStore();
    if (!st) return [];
    if (st.isLive) return this.branches().filter((b) => b.storeId === st.id);
    return this.demoBranches().filter((b) => b.storeId === st.id);
  });

  branchCountForStore(storeId: string): number {
    if (this.stores().some((s) => s.id === storeId)) {
      return this.branches().filter((b) => b.storeId === storeId).length;
    }
    return this.demoBranches().filter((b) => b.storeId === storeId).length;
  }

  // Store / Branch / User CRUD modals + shared 10s delete countdown
  readonly showStoreModal = signal(false);
  readonly editingStore = signal<StoreRow | null>(null);
  storeFormCode = ''; storeFormName = ''; storeFormAddress = ''; storeFormPhone = ''; storeFormEmail = ''; storeFormActive = true;

  readonly showBranchModal = signal(false);
  readonly editingBranch = signal<BranchRow | null>(null);
  branchFormCode = ''; branchFormName = ''; branchFormAddress = ''; branchFormSyncNode = ''; branchFormActive = true;

  readonly showUserModal = signal(false);
  readonly editingUser = signal<UserRow | null>(null);
  userFormFullName = ''; userFormUsername = ''; userFormEmail = ''; userFormPhone = ''; userFormRole = 'Cashier'; userFormBranch = 'Downtown Branch'; userFormActive = true;

  readonly pendingDelete = signal<{ kind: 'store' | 'branch' | 'user' | 'product' | 'supplier' | 'customer'; id: string; label: string; isLive?: boolean } | null>(null);
  readonly genericDeleteCountdown = signal(0);
  private genericDeleteTimer?: ReturnType<typeof setInterval>;

  openAddStore(): void {
    this.editingStore.set(null);
    const next = this.demoStores().length + 1;
    this.storeFormCode = `ST00${next}`;
    this.storeFormName = '';
    this.storeFormAddress = 'Phnom Penh, Cambodia';
    this.storeFormPhone = '+855 12 000 000';
    this.storeFormEmail = 'store@company.com';
    this.storeFormActive = true;
    this.showStoreModal.set(true);
  }

  openEditStore(st: StoreRow): void {
    this.editingStore.set(st);
    this.storeFormCode = st.code;
    this.storeFormName = st.name;
    this.storeFormAddress = st.address ?? '';
    this.storeFormPhone = st.phone ?? '';
    this.storeFormEmail = st.email ?? '';
    this.storeFormActive = st.isActive;
    this.showStoreModal.set(true);
  }

  saveStore(): void {
    const code = this.storeFormCode.trim();
    const name = this.storeFormName.trim();
    if (!code || !name) {
      const msg = 'Store Code and Store Name are required.';
      this.notify(msg);
      window.alert(msg);
      return;
    }

    const ed = this.editingStore();
    if (!ed) {
      this.http
        .post<StoreRow>(`${API_GATEWAY_BASE_URL}/business/stores`, {
          businessId: DEMO_BUSINESS_ID,
          code,
          name,
          description: this.storeFormAddress.trim() || null,
        })
        .subscribe({
          next: (created) => {
            this.showStoreModal.set(false);
            this.editingStore.set(null);
            this.selectedStoreId.set(created.id);
            this.notify(`Saved store "${created.name}" to PostgreSQL!`);
            this.loadAll();
          },
          error: (err) => {
            const msg = err?.error?.error ?? 'Failed to save store to PostgreSQL. Check Store.Api and unique code.';
            this.notify(msg);
            window.alert(msg);
          },
        });
      return;
    }

    if (ed.isLive) {
      this.http
        .put<StoreRow>(`${API_GATEWAY_BASE_URL}/business/stores/${ed.id}`, {
          code: code.toUpperCase(),
          name,
          description: this.storeFormAddress.trim() || null,
          isActive: this.storeFormActive,
        })
        .subscribe({
          next: (updated) => {
            this.showStoreModal.set(false);
            this.editingStore.set(null);
            this.notify(`Updated store "${updated.name}" in PostgreSQL!`);
            this.loadAll();
          },
          error: (err) => {
            const msg = err?.error?.error ?? 'Failed to update store in PostgreSQL.';
            this.notify(msg);
            window.alert(msg);
          },
        });
      return;
    } else {
      this.demoStores.update((list) =>
        list.map((s) =>
          s.id === ed.id
            ? {
                ...s,
                code: code.toUpperCase(),
                name,
                address: this.storeFormAddress.trim(),
                phone: this.storeFormPhone.trim(),
                email: this.storeFormEmail.trim(),
                isActive: this.storeFormActive,
              }
            : s
        )
      );
      this.notify(`Updated store "${name}".`);
    }
    this.showStoreModal.set(false);
    this.editingStore.set(null);
  }

  openAddBranch(): void {
    const st = this.selectedStore();
    if (!st) return;
    this.editingBranch.set(null);
    const next = this.demoBranches().length + 1;
    this.branchFormCode = `BR${String(next).padStart(3, '0')}`;
    this.branchFormName = '';
    this.branchFormAddress = st.address || 'Phnom Penh, Cambodia';
    this.branchFormSyncNode = `node-br${String(next).padStart(3, '0')}`;
    this.branchFormActive = true;
    this.showBranchModal.set(true);
  }

  openEditBranch(b: BranchRow): void {
    this.editingBranch.set(b);
    this.branchFormCode = b.code;
    this.branchFormName = b.name;
    this.branchFormAddress = b.address ?? '';
    this.branchFormSyncNode = b.syncNodeId;
    this.branchFormActive = b.isActive;
    this.showBranchModal.set(true);
  }

  saveBranch(): void {
    const st = this.selectedStore();
    if (!st || !this.branchFormCode.trim() || !this.branchFormName.trim()) {
      this.notify('Branch Code and Name are required.');
      return;
    }
    const ed = this.editingBranch();
    if (!ed) {
      if (st.isLive) {
        this.http
          .post<BranchRow>(`${API_GATEWAY_BASE_URL}/business/branches`, {
            businessId: DEMO_BUSINESS_ID,
            storeId: st.id,
            code: this.branchFormCode.trim().toUpperCase(),
            name: this.branchFormName.trim(),
            address: this.branchFormAddress.trim() || null,
            syncNodeId: this.branchFormSyncNode.trim() || null,
            isHeadquarters: false,
          })
          .subscribe({
            next: (created) => {
              this.showBranchModal.set(false);
              this.editingBranch.set(null);
              this.notify(`Saved branch "${created.name}" to PostgreSQL!`);
              this.loadAll();
            },
            error: (err) => {
              const msg = err?.error?.error ?? 'Failed to save branch.';
              this.notify(msg);
              window.alert(msg);
            },
          });
        return;
      }
      const created: BranchRow = {
        id: `br-${Date.now()}`,
        storeId: st.id,
        code: this.branchFormCode.trim().toUpperCase(),
        name: this.branchFormName.trim(),
        address: this.branchFormAddress.trim(),
        syncNodeId: this.branchFormSyncNode.trim() || `node-${this.branchFormCode.trim().toLowerCase()}`,
        isHeadquarters: false,
        isActive: this.branchFormActive,
      };
      this.demoBranches.update((list) => [...list, created]);
      this.notify(`Added branch "${created.name}".`);
    } else if (ed.isLive) {
      this.http
        .put<BranchRow>(`${API_GATEWAY_BASE_URL}/business/branches/${ed.id}`, {
          code: this.branchFormCode.trim().toUpperCase(),
          name: this.branchFormName.trim(),
          address: this.branchFormAddress.trim() || null,
          syncNodeId: this.branchFormSyncNode.trim() || null,
          isHeadquarters: ed.isHeadquarters,
          isActive: this.branchFormActive,
        })
        .subscribe({
          next: (updated) => {
            this.showBranchModal.set(false);
            this.editingBranch.set(null);
            this.notify(`Updated branch "${updated.name}" in PostgreSQL!`);
            this.loadAll();
          },
          error: (err) => {
            const msg = err?.error?.error ?? 'Failed to update branch.';
            this.notify(msg);
            window.alert(msg);
          },
        });
      return;
    } else {
      this.demoBranches.update((list) => list.map((b) => b.id === ed.id ? { ...b, code: this.branchFormCode.trim().toUpperCase(), name: this.branchFormName.trim(), address: this.branchFormAddress.trim(), syncNodeId: this.branchFormSyncNode.trim(), isActive: this.branchFormActive } : b));
      this.notify(`Updated branch "${this.branchFormName.trim()}".`);
    }
    this.showBranchModal.set(false);
    this.editingBranch.set(null);
  }

  requestDelete(kind: 'store' | 'branch' | 'user' | 'product' | 'supplier' | 'customer', id: string, label: string, isLive?: boolean, _item?: unknown): void {
    if (kind === 'store') {
      const branchCount = this.branchCountForStore(id);
      if (branchCount > 0) {
        this.alertMessage.set(
          `Cannot delete store "${label}" because it still has ${branchCount} branch(es). Please delete all branches first!`
        );
        return;
      }
    }

    this.clearGenericDeleteTimer();
    this.pendingDelete.set({ kind, id, label, isLive });
    this.genericDeleteCountdown.set(10);
    this.genericDeleteTimer = setInterval(() => {
      const next = this.genericDeleteCountdown() - 1;
      if (next <= 0) {
        this.genericDeleteCountdown.set(0);
        this.clearGenericDeleteTimer();
      } else {
        this.genericDeleteCountdown.set(next);
      }
    }, 1000);
  }

  cancelGenericDelete(): void {
    this.clearGenericDeleteTimer();
    this.pendingDelete.set(null);
    this.genericDeleteCountdown.set(0);
  }

  confirmGenericDelete(): void {
    const pd = this.pendingDelete();
    if (!pd || this.genericDeleteCountdown() > 0) return;
    this.cancelGenericDelete();

    if (pd.kind === 'store') {
      if (pd.isLive) {
        this.http.delete(`${API_GATEWAY_BASE_URL}/business/stores/${pd.id}`).subscribe({
          next: () => { this.notify(`Deleted store "${pd.label}" from PostgreSQL.`); this.loadAll(); },
          error: (err) => { const m = err?.error?.error ?? 'Failed to delete store.'; this.notify(m); window.alert(m); },
        });
      } else {
        this.demoStores.update((list) => list.filter((s) => s.id !== pd.id));
        this.notify(`Deleted store "${pd.label}".`);
      }
    } else if (pd.kind === 'branch') {
      if (pd.isLive) {
        this.http.delete(`${API_GATEWAY_BASE_URL}/business/branches/${pd.id}`).subscribe({
          next: () => { this.notify(`Deleted branch "${pd.label}" from PostgreSQL.`); this.loadAll(); },
          error: (err) => { const m = err?.error?.error ?? 'Failed to delete branch.'; this.notify(m); window.alert(m); },
        });
      } else {
        this.demoBranches.update((list) => list.filter((b) => b.id !== pd.id));
        this.notify(`Deleted branch "${pd.label}".`);
      }
    } else if (pd.kind === 'user') {
      if (pd.isLive) this.users.update((list) => list.filter((u) => u.id !== pd.id));
      else this.demoUsers.update((list) => list.filter((u) => u.id !== pd.id));
      this.notify(`Deleted user "${pd.label}".`);
    } else if (pd.kind === 'product') {
      this.http.delete(`${API_GATEWAY_BASE_URL}/products/${pd.id}`).subscribe({
        next: () => {
          if (this.selectedProductId() === pd.id) this.selectedProductId.set('');
          this.notify(`Deleted product "${pd.label}" from PostgreSQL!`);
          this.loadAll();
        },
        error: (err) => {
          this.alertMessage.set(err?.error?.error ?? 'Failed to delete product. Make sure the backend API is running.');
        },
      });
    } else if (pd.kind === 'supplier') {
      if (pd.isLive) {
        this.http.delete(`${API_GATEWAY_BASE_URL}/purchases/suppliers/${pd.id}`).subscribe({
          next: () => {
            if (this.selectedSupplierId() === pd.id) this.selectedSupplierId.set('');
            this.notify(`Deleted supplier "${pd.label}" from PostgreSQL!`);
            this.loadAll();
          },
          error: (err) => this.alertMessage.set(err?.error?.error ?? 'Failed to delete supplier.'),
        });
      } else {
        this.demoSuppliers.update((list) => list.filter((s) => s.id !== pd.id));
        if (this.selectedSupplierId() === pd.id) this.selectedSupplierId.set('');
        this.notify(`Deleted supplier "${pd.label}".`);
      }
    } else if (pd.kind === 'customer') {
      this.customers.update((list) => list.filter((c) => c.id !== pd.id));
      if (this.selectedCustomerId() === pd.id) this.selectedCustomerId.set('');
      this.notify(`Deleted customer "${pd.label}".`);
    }
  }

  private clearGenericDeleteTimer(): void {
    if (this.genericDeleteTimer) {
      clearInterval(this.genericDeleteTimer);
      this.genericDeleteTimer = undefined;
    }
  }
  readonly users = signal<UserRow[]>([]);
  readonly roles = signal<RoleRow[]>([]);

  // User Management UI state
  userSearch = '';
  userRoleFilter = 'all';
  userStatusFilter = 'all';
  readonly selectedUserId = signal<string>('');
  readonly userDetailTab = signal<'roles' | 'branches' | 'activity'>('roles');

  readonly demoUsers = signal<UserRow[]>([
    { id: 'u-1', username: 'jsmith', fullName: 'John Smith', email: 'john.smith@abc.com', phone: '+855 12 100 001', roles: ['Super Admin'], branch: 'Downtown Branch', isActive: true },
    { id: 'u-2', username: 'mariachen', fullName: 'Maria Chen', email: 'maria.chen@abc.com', phone: '+855 12 345 678', roles: ['Owner', 'Sales Manager', 'Report Viewer'], branch: 'Downtown Branch', isActive: true },
    { id: 'u-3', username: 'davidkim', fullName: 'David Kim', email: 'david.kim@abc.com', phone: '+855 12 200 003', roles: ['Manager'], branch: 'Central Branch', isActive: true },
    { id: 'u-4', username: 'sokroeun', fullName: 'Sok Roeun', email: 'sok.roeun@abc.com', phone: '+855 12 300 004', roles: ['Cashier'], branch: 'Downtown Branch', isActive: true },
    { id: 'u-5', username: 'pisethdara', fullName: 'Piseth Dara', email: 'piseth.dara@abc.com', phone: '+855 12 400 005', roles: ['Inventory'], branch: 'Airport Branch', isActive: true },
    { id: 'u-6', username: 'kanhameas', fullName: 'Kanha Meas', email: 'kanha.meas@abc.com', phone: '+855 12 500 006', roles: ['Accountant'], branch: 'Downtown Branch', isActive: false },
    { id: 'u-7', username: 'rithysok', fullName: 'Rithy Sok', email: 'rithy.sok@abc.com', phone: '+855 12 600 007', roles: ['Sales'], branch: 'Riverside Branch', isActive: true },
    { id: 'u-8', username: 'daravann', fullName: 'Dara Vann', email: 'dara.vann@abc.com', phone: '+855 12 700 008', roles: ['Purchasing'], branch: 'Central Branch', isActive: true },
  ]);

  readonly allUsers = computed(() => [...this.users().map((u) => ({ ...u, isLive: true })), ...this.demoUsers()]);
  readonly activeUsersCount = computed(() => this.allUsers().filter((u) => u.isActive).length);
  readonly inactiveUsersCount = computed(() => this.allUsers().filter((u) => !u.isActive).length);

  readonly filteredUsers = computed(() => {
    const q = this.userSearch.trim().toLowerCase();
    return this.allUsers().filter((u) => {
      const qMatch = !q || u.fullName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || u.username.toLowerCase().includes(q);
      const rMatch = this.userRoleFilter === 'all' || u.roles.includes(this.userRoleFilter);
      const sMatch = this.userStatusFilter === 'all' || (this.userStatusFilter === 'active' ? u.isActive : !u.isActive);
      return qMatch && rMatch && sMatch;
    });
  });

  readonly selectedUser = computed(() => {
    const id = this.selectedUserId();
    return this.allUsers().find((u) => u.id === id) ?? this.allUsers()[1] ?? this.allUsers()[0] ?? null;
  });

  roleBadgeStyle(role: string): { bg: string; fg: string } {
    switch (role) {
      case 'Super Admin': return { bg: '#f1e8ff', fg: '#6d28d9' };
      case 'Owner': return { bg: '#e7f0ff', fg: '#1d4ed8' };
      case 'Manager': return { bg: '#e6f7ee', fg: '#059669' };
      case 'Cashier': return { bg: '#fff2e2', fg: '#c2410c' };
      case 'Inventory': return { bg: '#e0f2fe', fg: '#0369a1' };
      case 'Accountant': return { bg: '#ecfdf5', fg: '#047857' };
      case 'Sales': return { bg: '#fce7f3', fg: '#be185d' };
      default: return { bg: '#e0f7fa', fg: '#0e7490' };
    }
  }

  resetUserFilters(): void {
    this.userSearch = '';
    this.userRoleFilter = 'all';
    this.userStatusFilter = 'all';
  }

  openAddUser(): void {
    this.editingUser.set(null);
    this.userFormFullName = '';
    this.userFormUsername = '';
    this.userFormEmail = '';
    this.userFormPhone = '+855 12 000 000';
    this.userFormRole = 'Cashier';
    this.userFormBranch = 'Downtown Branch';
    this.userFormActive = true;
    this.showUserModal.set(true);
  }

  openEditUser(u: UserRow): void {
    this.editingUser.set(u);
    this.userFormFullName = u.fullName;
    this.userFormUsername = u.username;
    this.userFormEmail = u.email;
    this.userFormPhone = u.phone ?? '';
    this.userFormRole = u.roles[0] ?? 'Cashier';
    this.userFormBranch = u.branch ?? 'Downtown Branch';
    this.userFormActive = u.isActive;
    this.showUserModal.set(true);
  }

  saveUser(): void {
    const fullName = this.userFormFullName.trim();
    const username = this.userFormUsername.trim().toLowerCase();
    const email = this.userFormEmail.trim().toLowerCase();

    if (!fullName || !username || !email) {
      this.alertMessage.set('Please fill in all required fields: Full Name, Username, and Email.');
      return;
    }

    const ed = this.editingUser();
    if (!ed) {
      this.http
        .post<UserRow>(`${API_GATEWAY_BASE_URL}/identity/users`, {
          businessId: DEMO_BUSINESS_ID,
          username,
          email,
          fullName,
          phone: this.userFormPhone.trim() || null,
        })
        .subscribe({
          next: (created) => {
            this.showUserModal.set(false);
            this.editingUser.set(null);
            this.selectedUserId.set(created.id);
            this.notify(`Saved user "${created.fullName}" to PostgreSQL!`);
            this.loadAll();
          },
          error: (err) => {
            this.alertMessage.set(err?.error?.error ?? 'Failed to save user to PostgreSQL. Check username/email is unique.');
          },
        });
      return;
    }

    if (ed.isLive) {
      this.users.update((list) => list.map((u) => u.id === ed.id ? { ...u, fullName, username, email, phone: this.userFormPhone.trim(), roles: [this.userFormRole], branch: this.userFormBranch.trim(), isActive: this.userFormActive } : u));
      this.notify(`Updated user "${fullName}".`);
    } else {
      this.demoUsers.update((list) => list.map((u) => u.id === ed.id ? { ...u, fullName, username, email, phone: this.userFormPhone.trim(), roles: [this.userFormRole], branch: this.userFormBranch.trim(), isActive: this.userFormActive } : u));
      this.notify(`Updated user "${fullName}".`);
    }
    this.showUserModal.set(false);
    this.editingUser.set(null);
  }
  readonly liveProducts = signal<ProductDto[]>([]);
  readonly categories = signal<{ id: string; name: string }[]>([]);
  productSearch = '';
  productCategoryFilter = 'all';
  productStatusFilter = 'all';
  readonly selectedProductId = signal<string>('');
  readonly productDetailTab = signal<'desc' | 'pricing' | 'stock'>('desc');
  readonly showProductModal = signal(false);
  readonly editingProduct = signal<ProductDto | null>(null);
  prodFormCategoryId = '';
  prodFormName = '';
  prodFormSku = '';
  prodFormBarcode = '';
  prodFormCost = 1;
  prodFormPrice = 2;
  prodFormUnitCode = 'PCS';
  prodFormDescription = '';
  prodFormIsActive = true;

  readonly filteredProducts = computed(() => {
    const q = this.productSearch.trim().toLowerCase();
    return this.liveProducts().filter((p) => {
      const qMatch = !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || p.barcode.toLowerCase().includes(q);
      const cMatch = this.productCategoryFilter === 'all' || p.categoryId === this.productCategoryFilter;
      const stk = this.stockForProduct(p.id);
      const sMatch =
        this.productStatusFilter === 'all' ||
        (this.productStatusFilter === 'active' && stk > 5) ||
        (this.productStatusFilter === 'low' && stk > 0 && stk <= 5) ||
        (this.productStatusFilter === 'out' && stk <= 0);
      return qMatch && cMatch && sMatch;
    });
  });

  readonly selectedProduct = computed(() => {
    const id = this.selectedProductId();
    return this.liveProducts().find((p) => p.id === id) ?? this.liveProducts()[0] ?? null;
  });

  readonly inStockProductsCount = computed(() => this.liveProducts().filter((p) => this.stockForProduct(p.id) > 0).length);
  readonly lowStockProductsCount = computed(() => this.liveProducts().filter((p) => this.stockForProduct(p.id) <= 5).length);

  categoryName(categoryId: string): string {
    return this.categories().find((c) => c.id === categoryId)?.name ?? 'General';
  }

  stockForProduct(productId: string): number {
    return this.balances()
      .filter((b) => b.productId === productId)
      .reduce((sum, b) => sum + Number(b.quantityOnHand || 0), 0);
  }

  productMargin(p: ProductDto): number {
    if (!p.basePrice || p.basePrice <= 0) return 0;
    return Math.round(((p.basePrice - p.costPrice) / p.basePrice) * 100);
  }

  productEmoji(name: string): string {
    const n = name.toLowerCase();
    if (n.includes('coffee')) return '☕';
    if (n.includes('cola')) return '🥤';
    if (n.includes('water')) return '💧';
    if (n.includes('juice')) return '🧃';
    if (n.includes('milk')) return '🥛';
    if (n.includes('belt')) return '🥋';
    if (n.includes('jeans')) return '👖';
    if (n.includes('dress')) return '👗';
    if (n.includes('t-shirt')) return '👕';
    if (n.includes('watch')) return '⌚';
    if (n.includes('power')) return '🔋';
    if (n.includes('usb')) return '🔌';
    if (n.includes('sunglass')) return '🕶';
    if (n.includes('rice')) return '🌾';
    if (n.includes('sugar')) return '🧂';
    if (n.includes('low stock')) return '⚠️';
    return '📦';
  }

  resetProductFilters(): void {
    this.productSearch = '';
    this.productCategoryFilter = 'all';
    this.productStatusFilter = 'all';
  }

  openAddProduct(): void {
    this.editingProduct.set(null);
    this.prodFormCategoryId = this.categories()[0]?.id ?? '';
    this.prodFormName = '';
    this.prodFormSku = '';
    this.prodFormBarcode = '';
    this.prodFormCost = 1;
    this.prodFormPrice = 2;
    this.prodFormUnitCode = 'PCS';
    this.prodFormDescription = '';
    this.prodFormIsActive = true;
    this.showProductModal.set(true);
  }

  openEditProduct(p: ProductDto): void {
    this.editingProduct.set(p);
    this.prodFormCategoryId = p.categoryId;
    this.prodFormName = p.name;
    this.prodFormSku = p.sku;
    this.prodFormBarcode = p.barcode;
    this.prodFormCost = p.costPrice;
    this.prodFormPrice = p.basePrice;
    this.prodFormUnitCode = p.unitCode || 'PCS';
    this.prodFormDescription = p.description ?? '';
    this.prodFormIsActive = p.isActive;
    this.showProductModal.set(true);
  }

  saveProduct(): void {
    if (!this.prodFormCategoryId || !this.prodFormName.trim() || !this.prodFormSku.trim() || !this.prodFormBarcode.trim()) {
      this.alertMessage.set('Category, Product Name, SKU, and Barcode are required.');
      return;
    }
    const existing = this.editingProduct();
    if (existing) {
      this.http
        .put<ProductDto>(`${API_GATEWAY_BASE_URL}/products/${existing.id}`, {
          categoryId: this.prodFormCategoryId,
          sku: this.prodFormSku.trim(),
          barcode: this.prodFormBarcode.trim(),
          name: this.prodFormName.trim(),
          costPrice: Number(this.prodFormCost) || 0,
          basePrice: Number(this.prodFormPrice) || 0,
          unitCode: this.prodFormUnitCode.trim() || 'PCS',
          description: this.prodFormDescription.trim() || null,
          isActive: this.prodFormIsActive,
        })
        .subscribe({
          next: (updated) => {
            this.showProductModal.set(false);
            this.editingProduct.set(null);
            this.selectedProductId.set(updated.id);
            this.notify(`Updated product "${updated.name}" in PostgreSQL!`);
            this.loadAll();
          },
          error: (err) => this.alertMessage.set(err?.error?.error ?? 'Failed to update product. Check SKU/barcode is unique.'),
        });
      return;
    }

    this.http
      .post<ProductDto>(`${API_GATEWAY_BASE_URL}/products`, {
        businessId: DEMO_BUSINESS_ID,
        categoryId: this.prodFormCategoryId,
        sku: this.prodFormSku.trim(),
        barcode: this.prodFormBarcode.trim(),
        name: this.prodFormName.trim(),
        costPrice: Number(this.prodFormCost) || 0,
        basePrice: Number(this.prodFormPrice) || 0,
        unitCode: this.prodFormUnitCode.trim() || 'PCS',
        description: this.prodFormDescription.trim() || null,
      })
      .subscribe({
        next: (created) => {
          this.showProductModal.set(false);
          this.selectedProductId.set(created.id);
          this.notify(`Created product "${created.name}" in PostgreSQL!`);
          this.loadAll();
        },
        error: (err) => this.alertMessage.set(err?.error?.error ?? 'Failed to create product. Check SKU/barcode is unique.'),
      });
  }
  readonly suppliers = signal<SupplierRow[]>([]);
  readonly supplierCategories = ['Beverages & Food', 'General Retail', 'Clothing & Apparel', 'Household Goods', 'Electronics'];
  readonly supplierCountries = ['Cambodia', 'Thailand', 'Vietnam', 'Singapore', 'China'];

  supplierSearch = '';
  supplierStatusFilter = 'all';
  supplierCategoryFilter = 'all';
  supplierCountryFilter = 'all';
  readonly selectedSupplierId = signal<string>('');
  readonly showSupplierModal = signal(false);
  readonly editingSupplier = signal<SupplierRow | null>(null);

  supFormCode = '';
  supFormName = '';
  supFormCategory = 'General Retail';
  supFormCountry = 'Cambodia';
  supFormContact = '';
  supFormPhone = '';
  supFormEmail = '';
  supFormAddress = '';
  supFormDescription = '';
  supFormActive = true;

  readonly demoSuppliers = signal<SupplierRow[]>([
    { id: 'sup-1', code: 'SUP001', name: 'ABC Trading Co., Ltd.', contactName: 'Mr. David Lee', phone: '+855 12 345 678', email: 'david@abctrading.com', address: 'No. 123, Monivong Blvd, Phnom Penh, Cambodia', country: 'Cambodia', category: 'General Retail', description: 'Leading supplier of retail products and household goods.', totalPurchase: 45250, paidAmount: 42000, lastPurchase: 'Nov 20, 2026', isActive: true },
    { id: 'sup-2', code: 'SUP002', name: 'Global Market Co., Ltd.', contactName: 'Ms. Anna Kim', phone: '+855 12 987 654', email: 'anna@globalmarket.com', address: 'No. 45, Norodom Blvd, Phnom Penh', country: 'Cambodia', category: 'Beverages & Food', description: 'Imported beverage and grocery distributor.', totalPurchase: 28400, paidAmount: 28400, lastPurchase: 'Nov 18, 2026', isActive: true },
    { id: 'sup-3', code: 'SUP003', name: 'Lucky Supply Group', contactName: 'Mr. Tom Chen', phone: '+855 17 654 321', email: 'tom@luckysupply.com', address: 'Sathapana Tower, Phnom Penh', country: 'Cambodia', category: 'Household Goods', description: 'Fast-moving consumer goods partner.', totalPurchase: 19800, paidAmount: 15000, lastPurchase: 'Nov 12, 2026', isActive: true },
    { id: 'sup-4', code: 'SUP004', name: 'Premium Trading Co.', contactName: 'Ms. Sarah Vuth', phone: '+855 15 111 222', email: 'sarah@premium.com', address: 'BKK1, Phnom Penh', country: 'Singapore', category: 'Electronics', description: 'POS hardware and mobile accessories.', totalPurchase: 12300, paidAmount: 12300, lastPurchase: 'Nov 09, 2026', isActive: true },
    { id: 'sup-5', code: 'SUP005', name: 'Green Life Co., Ltd.', contactName: 'Mr. Peter Sok', phone: '+855 18 333 444', email: 'peter@greenlife.com', address: 'Bangkok, Thailand', country: 'Thailand', category: 'Beverages & Food', description: 'Organic drinks and health snacks.', totalPurchase: 9500, paidAmount: 8000, lastPurchase: 'Nov 04, 2026', isActive: true },
    { id: 'sup-6', code: 'SUP006', name: 'Mega Foods Co., Ltd.', contactName: 'Ms. Linda Kao', phone: '+855 98 765 432', email: 'linda@megafoods.com', address: 'Ho Chi Minh City, Vietnam', country: 'Vietnam', category: 'Beverages & Food', description: 'Dry foods and wholesale staples.', totalPurchase: 4200, paidAmount: 4200, lastPurchase: 'Oct 15, 2026', isActive: false },
    { id: 'sup-7', code: 'SUP007', name: 'Khmer Food Supply', contactName: 'Mr. Vireak Lim', phone: '+855 96 123 456', email: 'vireak@khmerfood.com', address: 'Siem Reap, Cambodia', country: 'Cambodia', category: 'Beverages & Food', description: 'Local rice, sugar, and pantry goods.', totalPurchase: 3800, paidAmount: 3800, lastPurchase: 'Nov 19, 2026', isActive: true },
    { id: 'sup-8', code: 'SUP008', name: 'Asia Beverage Co., Ltd.', contactName: 'Ms. Davy Chhourn', phone: '+855 93 888 777', email: 'davy@asiabeverage.com', address: 'Phnom Penh SEZ, Cambodia', country: 'Cambodia', category: 'Beverages & Food', description: 'Soft drinks, bottled water, and RTD coffee.', totalPurchase: 2500, paidAmount: 2000, lastPurchase: 'Nov 17, 2026', isActive: true },
  ]);

  readonly allSuppliers = computed(() => {
    const live = this.suppliers();
    return live.length > 0 ? live : this.demoSuppliers();
  });

  readonly filteredSuppliers = computed(() => {
    const q = this.supplierSearch.trim().toLowerCase();
    return this.allSuppliers().filter((s) => {
      if (this.supplierStatusFilter === 'active' && !s.isActive) return false;
      if (this.supplierStatusFilter === 'inactive' && s.isActive) return false;
      if (this.supplierCategoryFilter !== 'all' && (s.category || 'General Retail') !== this.supplierCategoryFilter) return false;
      if (this.supplierCountryFilter !== 'all' && (s.country || 'Cambodia') !== this.supplierCountryFilter) return false;
      if (!q) return true;
      return `${s.name} ${s.code} ${s.contactName ?? ''} ${s.email ?? ''}`.toLowerCase().includes(q);
    });
  });

  readonly selectedSupplier = computed(() => {
    const list = this.filteredSuppliers();
    const id = this.selectedSupplierId();
    return list.find((s) => s.id === id) ?? list[0] ?? null;
  });

  readonly activeSuppliersCount = computed(() => this.allSuppliers().filter((s) => s.isActive).length);
  readonly inactiveSuppliersCount = computed(() => this.allSuppliers().filter((s) => !s.isActive).length);
  readonly totalSupplierPurchase = computed(() => this.allSuppliers().reduce((acc, s) => acc + this.supplierTotalPurchase(s), 0));

  supplierTotalPurchase(s: SupplierRow): number {
    if (s.isLive) {
      return this.purchaseOrders().filter((o) => o.supplierId === s.id).reduce((acc, o) => acc + o.totalAmount, 0);
    }
    return s.totalPurchase ?? 0;
  }

  supplierPaidAmount(s: SupplierRow): number {
    if (s.isLive) {
      return this.purchaseOrders().filter((o) => o.supplierId === s.id && o.status === 8).reduce((acc, o) => acc + o.totalAmount, 0);
    }
    return s.paidAmount ?? 0;
  }

  supplierBalance(s: SupplierRow): number {
    return Math.max(0, this.supplierTotalPurchase(s) - this.supplierPaidAmount(s));
  }

  supplierInitials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    return (parts.slice(0, 2).map((p) => p[0]).join('') || 'SP').toUpperCase();
  }

  supplierAvatarColor(code: string): string {
    const palette = ['#2563eb', '#059669', '#ea580c', '#7c3aed', '#0d9488', '#dc2626', '#4f46e5', '#0284c7'];
    let sum = 0;
    for (let i = 0; i < code.length; i++) sum += code.charCodeAt(i);
    return palette[sum % palette.length];
  }

  resetSupplierFilters(): void {
    this.supplierSearch = '';
    this.supplierStatusFilter = 'all';
    this.supplierCategoryFilter = 'all';
    this.supplierCountryFilter = 'all';
  }

  openAddSupplier(): void {
    this.editingSupplier.set(null);
    const next = this.allSuppliers().length + 1;
    this.supFormCode = `SUP${String(next).padStart(3, '0')}`;
    this.supFormName = '';
    this.supFormCategory = 'General Retail';
    this.supFormCountry = 'Cambodia';
    this.supFormContact = '';
    this.supFormPhone = '+855 ';
    this.supFormEmail = '';
    this.supFormAddress = 'Phnom Penh, Cambodia';
    this.supFormDescription = '';
    this.supFormActive = true;
    this.showSupplierModal.set(true);
  }

  openEditSupplier(s: SupplierRow): void {
    this.editingSupplier.set(s);
    this.supFormCode = s.code;
    this.supFormName = s.name;
    this.supFormCategory = s.category || 'General Retail';
    this.supFormCountry = s.country || 'Cambodia';
    this.supFormContact = s.contactName ?? '';
    this.supFormPhone = s.phone ?? '';
    this.supFormEmail = s.email ?? '';
    this.supFormAddress = s.address ?? '';
    this.supFormDescription = s.description ?? '';
    this.supFormActive = s.isActive;
    this.showSupplierModal.set(true);
  }

  saveSupplier(): void {
    if (!this.supFormCode.trim() || !this.supFormName.trim()) {
      this.alertMessage.set('Supplier Code and Company Name are required.');
      return;
    }
    const existing = this.editingSupplier();
    if (existing) {
      if (existing.isLive) {
        this.http.put<SupplierRow>(`${API_GATEWAY_BASE_URL}/purchases/suppliers/${existing.id}`, {
          code: this.supFormCode.trim(),
          name: this.supFormName.trim(),
          contactName: this.supFormContact.trim() || null,
          phone: this.supFormPhone.trim() || null,
          email: this.supFormEmail.trim() || null,
          address: this.supFormAddress.trim() || null,
          isActive: this.supFormActive,
        }).subscribe({
          next: (updated) => {
            this.showSupplierModal.set(false);
            this.selectedSupplierId.set(updated.id);
            this.notify(`Updated supplier "${updated.name}" in PostgreSQL!`);
            this.loadAll();
          },
          error: (err) => this.alertMessage.set(err?.error?.error ?? 'Failed to update supplier.'),
        });
      } else {
        this.demoSuppliers.update((list) =>
          list.map((item) =>
            item.id === existing.id
              ? {
                  ...item,
                  code: this.supFormCode.trim().toUpperCase(),
                  name: this.supFormName.trim(),
                  category: this.supFormCategory,
                  country: this.supFormCountry,
                  contactName: this.supFormContact.trim(),
                  phone: this.supFormPhone.trim(),
                  email: this.supFormEmail.trim(),
                  address: this.supFormAddress.trim(),
                  description: this.supFormDescription.trim(),
                  isActive: this.supFormActive,
                }
              : item
          )
        );
        this.showSupplierModal.set(false);
        this.notify(`Updated supplier "${this.supFormName.trim()}".`);
      }
      return;
    }

    this.http.post<SupplierRow>(`${API_GATEWAY_BASE_URL}/purchases/suppliers`, {
      businessId: DEMO_BUSINESS_ID,
      code: this.supFormCode.trim(),
      name: this.supFormName.trim(),
      contactName: this.supFormContact.trim() || null,
      phone: this.supFormPhone.trim() || null,
      email: this.supFormEmail.trim() || null,
      address: this.supFormAddress.trim() || null,
    }).subscribe({
      next: (created) => {
        this.showSupplierModal.set(false);
        this.selectedSupplierId.set(created.id);
        this.notify(`Added supplier "${created.name}" to PostgreSQL!`);
        this.loadAll();
      },
      error: (err) => this.alertMessage.set(err?.error?.error ?? 'Failed to add supplier. Make sure the backend API is running.'),
    });
  }

  toggleSupplierStatus(s: SupplierRow): void {
    const nextActive = !s.isActive;
    if (s.isLive) {
      this.http.put<SupplierRow>(`${API_GATEWAY_BASE_URL}/purchases/suppliers/${s.id}`, {
        code: s.code,
        name: s.name,
        contactName: s.contactName ?? null,
        phone: s.phone ?? null,
        email: s.email ?? null,
        address: s.address ?? null,
        isActive: nextActive,
      }).subscribe({
        next: () => {
          this.notify(`${s.name} is now ${nextActive ? 'Active' : 'Inactive'}.`);
          this.loadAll();
        },
        error: (err) => this.alertMessage.set(err?.error?.error ?? 'Failed to update supplier status.'),
      });
    } else {
      this.demoSuppliers.update((list) => list.map((item) => (item.id === s.id ? { ...item, isActive: nextActive } : item)));
      this.notify(`${s.name} is now ${nextActive ? 'Active' : 'Inactive'}.`);
    }
  }

  // Customer Management UI state
  readonly customerTypes: CustomerRow['type'][] = ['Regular', 'VIP', 'Business'];
  readonly membershipLevels: CustomerRow['membershipLevel'][] = ['Bronze', 'Silver', 'Gold', 'Platinum'];
  readonly customerRegions = ['Phnom Penh', 'Siem Reap', 'Battambang', 'Sihanoukville', 'Kampong Cham'];

  customerSearch = '';
  customerStatusFilter = 'all';
  customerTypeFilter = 'all';
  customerRegionFilter = 'all';
  readonly selectedCustomerId = signal<string>('');
  readonly showCustomerModal = signal(false);
  readonly editingCustomer = signal<CustomerRow | null>(null);

  custFormCode = '';
  custFormName = '';
  custFormType: CustomerRow['type'] = 'Regular';
  custFormMembership: CustomerRow['membershipLevel'] = 'Silver';
  custFormPhone = '+855 ';
  custFormEmail = '';
  custFormRegion = 'Phnom Penh';
  custFormAddress = '';
  custFormPoints = 0;
  custFormNotes = '';
  custFormActive = true;

  readonly customers = signal<CustomerRow[]>([
    { id: 'c-1', code: 'CUST001', name: 'Sok Dara', phone: '+855 12 345 678', email: 'sok.dara@gmail.com', type: 'Regular', region: 'Phnom Penh', address: 'No. 88, St. 271, Phnom Penh', membershipLevel: 'Gold', loyaltyPoints: 1450, joinDate: 'Dec 01, 2026', totalPurchases: 12450, lastPurchase: 'Dec 15, 2026', notes: 'Regular customer, good payment history.', isActive: true },
    { id: 'c-2', code: 'CUST002', name: 'Mealy Shop', phone: '+855 15 987 654', email: 'mealy.shop@yahoo.com', type: 'Business', region: 'Phnom Penh', address: 'BKK1, Phnom Penh', membershipLevel: 'Platinum', loyaltyPoints: 4820, joinDate: 'Aug 10, 2026', totalPurchases: 64200, lastPurchase: 'Dec 18, 2026', notes: 'Wholesale partner ordering weekly.', isActive: true },
    { id: 'c-3', code: 'CUST003', name: 'Vichea Market', phone: '+855 17 654 321', email: 'vichea@gmail.com', type: 'Business', region: 'Siem Reap', address: 'Pub Street Area, Siem Reap', membershipLevel: 'Platinum', loyaltyPoints: 3910, joinDate: 'Jul 04, 2026', totalPurchases: 52800, lastPurchase: 'Dec 16, 2026', notes: 'Priority delivery requested.', isActive: true },
    { id: 'c-4', code: 'CUST004', name: 'Srey Pov', phone: '+855 18 333 444', email: 'sreypov@gmail.com', type: 'VIP', region: 'Phnom Penh', address: 'Toul Kork, Phnom Penh', membershipLevel: 'Gold', loyaltyPoints: 2150, joinDate: 'Sep 14, 2026', totalPurchases: 18600, lastPurchase: 'Dec 17, 2026', notes: 'VIP member — 10% loyalty discount.', isActive: true },
    { id: 'c-5', code: 'CUST005', name: 'Lucky Mart', phone: '+855 93 888 777', email: 'luckymart@yahoo.com', type: 'Business', region: 'Battambang', address: 'Central Market Rd, Battambang', membershipLevel: 'Silver', loyaltyPoints: 1890, joinDate: 'Oct 02, 2026', totalPurchases: 24500, lastPurchase: 'Dec 12, 2026', notes: 'Net-15 invoice terms approved.', isActive: true },
    { id: 'c-6', code: 'CUST006', name: 'Chan Rith', phone: '+855 96 123 456', email: 'chan.rith@gmail.com', type: 'Regular', region: 'Sihanoukville', address: 'Ekareach St, Sihanoukville', membershipLevel: 'Bronze', loyaltyPoints: 240, joinDate: 'Jun 20, 2026', totalPurchases: 1850, lastPurchase: 'Sep 05, 2026', notes: 'No orders in the past 90 days.', isActive: false },
    { id: 'c-7', code: 'CUST007', name: 'Phea Sovan', phone: '+855 97 654 987', email: 'phea.sovan@yahoo.com', type: 'VIP', region: 'Phnom Penh', address: 'Chroy Changvar, Phnom Penh', membershipLevel: 'Gold', loyaltyPoints: 2680, joinDate: 'May 11, 2026', totalPurchases: 21900, lastPurchase: 'Dec 19, 2026', notes: 'Prefers digital receipts via Telegram.', isActive: true },
    { id: 'c-8', code: 'CUST008', name: 'Dara Express', phone: '+855 92 111 222', email: 'dara.express@gmail.com', type: 'Business', region: 'Kampong Cham', address: 'National Rd 7, Kampong Cham', membershipLevel: 'Platinum', loyaltyPoints: 5100, joinDate: 'Apr 01, 2026', totalPurchases: 78400, lastPurchase: 'Dec 20, 2026', notes: 'Top regional retail account.', isActive: true },
  ]);

  readonly filteredCustomers = computed(() => {
    const q = this.customerSearch.trim().toLowerCase();
    return this.customers().filter((c) => {
      if (this.customerStatusFilter === 'active' && !c.isActive) return false;
      if (this.customerStatusFilter === 'inactive' && c.isActive) return false;
      if (this.customerTypeFilter !== 'all' && c.type !== this.customerTypeFilter) return false;
      if (this.customerRegionFilter !== 'all' && c.region !== this.customerRegionFilter) return false;
      if (!q) return true;
      return `${c.name} ${c.code} ${c.phone} ${c.email}`.toLowerCase().includes(q);
    });
  });

  readonly selectedCustomer = computed(() => {
    const list = this.filteredCustomers();
    const id = this.selectedCustomerId();
    return list.find((c) => c.id === id) ?? list[0] ?? null;
  });

  readonly activeCustomersCount = computed(() => this.customers().filter((c) => c.isActive).length);
  readonly inactiveCustomersCount = computed(() => this.customers().filter((c) => !c.isActive).length);
  readonly totalCustomerSales = computed(() => this.customers().reduce((acc, c) => acc + c.totalPurchases, 0));

  resetCustomerFilters(): void {
    this.customerSearch = '';
    this.customerStatusFilter = 'all';
    this.customerTypeFilter = 'all';
    this.customerRegionFilter = 'all';
  }

  openAddCustomer(): void {
    this.editingCustomer.set(null);
    const next = this.customers().length + 1;
    this.custFormCode = `CUST${String(next).padStart(3, '0')}`;
    this.custFormName = '';
    this.custFormType = 'Regular';
    this.custFormMembership = 'Bronze';
    this.custFormPhone = '+855 ';
    this.custFormEmail = '';
    this.custFormRegion = 'Phnom Penh';
    this.custFormAddress = 'Phnom Penh, Cambodia';
    this.custFormPoints = 0;
    this.custFormNotes = '';
    this.custFormActive = true;
    this.showCustomerModal.set(true);
  }

  openEditCustomer(c: CustomerRow): void {
    this.editingCustomer.set(c);
    this.custFormCode = c.code;
    this.custFormName = c.name;
    this.custFormType = c.type;
    this.custFormMembership = c.membershipLevel;
    this.custFormPhone = c.phone;
    this.custFormEmail = c.email;
    this.custFormRegion = c.region;
    this.custFormAddress = c.address;
    this.custFormPoints = c.loyaltyPoints;
    this.custFormNotes = c.notes;
    this.custFormActive = c.isActive;
    this.showCustomerModal.set(true);
  }

  saveCustomer(): void {
    if (!this.custFormCode.trim() || !this.custFormName.trim() || !this.custFormPhone.trim()) {
      this.alertMessage.set('Customer Code, Name, and Phone are required.');
      return;
    }
    const existing = this.editingCustomer();
    if (existing) {
      this.customers.update((list) =>
        list.map((c) =>
          c.id === existing.id
            ? {
                ...c,
                code: this.custFormCode.trim().toUpperCase(),
                name: this.custFormName.trim(),
                type: this.custFormType,
                membershipLevel: this.custFormMembership,
                phone: this.custFormPhone.trim(),
                email: this.custFormEmail.trim(),
                region: this.custFormRegion,
                address: this.custFormAddress.trim(),
                loyaltyPoints: Number(this.custFormPoints) || 0,
                notes: this.custFormNotes.trim(),
                isActive: this.custFormActive,
              }
            : c
        )
      );
      this.showCustomerModal.set(false);
      this.notify(`Updated customer "${this.custFormName.trim()}".`);
      return;
    }

    const newCustomer: CustomerRow = {
      id: `c-${Date.now()}`,
      code: this.custFormCode.trim().toUpperCase(),
      name: this.custFormName.trim(),
      type: this.custFormType,
      membershipLevel: this.custFormMembership,
      phone: this.custFormPhone.trim(),
      email: this.custFormEmail.trim(),
      region: this.custFormRegion,
      address: this.custFormAddress.trim() || this.custFormRegion,
      loyaltyPoints: Number(this.custFormPoints) || 0,
      joinDate: 'Dec 25, 2026',
      totalPurchases: 0,
      lastPurchase: '—',
      notes: this.custFormNotes.trim(),
      isActive: this.custFormActive,
    };
    this.customers.update((list) => [newCustomer, ...list]);
    this.selectedCustomerId.set(newCustomer.id);
    this.showCustomerModal.set(false);
    this.notify(`Added customer "${newCustomer.name}".`);
  }

  toggleCustomerStatus(c: CustomerRow): void {
    const nextActive = !c.isActive;
    this.customers.update((list) => list.map((item) => (item.id === c.id ? { ...item, isActive: nextActive } : item)));
    this.notify(`${c.name} is now ${nextActive ? 'Active' : 'Inactive'}.`);
  }

  // Pricing & Promotions UI state
  readonly pricingTab = signal<'promotions' | 'rules' | 'bulk' | 'history'>('promotions');
  promoSearch = '';
  promoTypeFilter = 'all';
  promoStatusFilter = 'all';
  promoStoreFilter = 'all';
  readonly selectedPromoId = signal<string>('');
  readonly showPromoModal = signal(false);
  readonly editingPromo = signal<PromotionRow | null>(null);

  promoFormName = '';
  promoFormType: PromotionRow['type'] = 'Percentage';
  promoFormValue = 15;
  promoFormStores = 'All Stores';
  promoFormScope = 'Selected Categories (Beverages, Snacks)';
  promoFormStart = '2026-12-24';
  promoFormEnd = '2027-01-15';
  promoFormMinPurchase = 10;
  promoFormPriority = 1;
  promoFormAllowStacking = true;

  readonly promotions = signal<PromotionRow[]>([
    { id: 'pr-1', name: 'Summer Sale 2026', type: 'Percentage', discountLabel: '20%', discountValue: 20, startDate: '2026-12-01', endDate: '2026-12-31', status: 'Active', stores: 'All Stores', scope: 'Beverages, Snacks', minPurchase: 10, priority: 1, allowStacking: true },
    { id: 'pr-2', name: 'Buy 2 Get 1 Free', type: 'BOGO', discountLabel: 'Free 1', discountValue: 0, startDate: '2026-12-01', endDate: '2026-12-15', status: 'Active', stores: 'Downtown Branch', scope: 'Beverages', minPurchase: 5, priority: 2, allowStacking: false },
    { id: 'pr-3', name: 'Weekend Discount', type: 'Percentage', discountLabel: '15%', discountValue: 15, startDate: '2026-11-28', endDate: '2026-11-30', status: 'Active', stores: 'All Stores', scope: 'All Products', minPurchase: 0, priority: 3, allowStacking: false },
    { id: 'pr-4', name: 'Member Special', type: 'Member', discountLabel: '10%', discountValue: 10, startDate: '2026-11-01', endDate: '2026-11-30', status: 'Active', stores: 'All Stores', scope: 'VIP & Loyalty Members', minPurchase: 0, priority: 2, allowStacking: true },
    { id: 'pr-5', name: 'Clearance Sale', type: 'Fixed Amount', discountLabel: '$2.00', discountValue: 2, startDate: '2026-11-01', endDate: '2026-11-30', status: 'Expired', stores: 'Main Flagship', scope: 'Clothing', minPurchase: 15, priority: 4, allowStacking: false },
    { id: 'pr-6', name: 'Holiday Promotion', type: 'Percentage', discountLabel: '25%', discountValue: 25, startDate: '2026-12-20', endDate: '2026-12-25', status: 'Scheduled', stores: 'All Stores', scope: 'Gift & Accessories', minPurchase: 20, priority: 1, allowStacking: false },
    { id: 'pr-7', name: 'Happy New Year', type: 'Percentage', discountLabel: '18%', discountValue: 18, startDate: '2027-01-01', endDate: '2027-01-07', status: 'Upcoming', stores: 'All Stores', scope: 'All Products', minPurchase: 10, priority: 1, allowStacking: true },
  ]);

  readonly filteredPromotions = computed(() => {
    const q = this.promoSearch.trim().toLowerCase();
    return this.promotions().filter((p) => {
      const qMatch = !q || p.name.toLowerCase().includes(q) || p.scope.toLowerCase().includes(q);
      const tMatch = this.promoTypeFilter === 'all' || p.type === this.promoTypeFilter;
      const sMatch = this.promoStatusFilter === 'all' || p.status === this.promoStatusFilter;
      const stMatch = this.promoStoreFilter === 'all' || p.stores === this.promoStoreFilter;
      return qMatch && tMatch && sMatch && stMatch;
    });
  });

  readonly selectedPromo = computed(() => {
    const id = this.selectedPromoId();
    return this.promotions().find((p) => p.id === id) ?? this.promotions()[0] ?? null;
  });

  readonly activePromotionsCount = computed(() => this.promotions().filter((p) => p.status === 'Active').length);
  readonly bogoPromotionsCount = computed(() => this.promotions().filter((p) => p.type === 'BOGO' || p.status === 'Scheduled').length);
  readonly avgDiscountPercent = computed(() => {
    const pct = this.promotions().filter((p) => p.type === 'Percentage' || p.type === 'Member');
    if (!pct.length) return 0;
    return +(pct.reduce((sum, p) => sum + p.discountValue, 0) / pct.length).toFixed(1);
  });

  promoTypeStyle(type: PromotionRow['type']): { bg: string; fg: string } {
    switch (type) {
      case 'Percentage': return { bg: '#e7f0ff', fg: '#1d4ed8' };
      case 'BOGO': return { bg: '#f1e8ff', fg: '#7c3aed' };
      case 'Member': return { bg: '#fff2e2', fg: '#c2410c' };
      default: return { bg: '#fef9c3', fg: '#a16207' };
    }
  }

  resetPromoFilters(): void {
    this.promoSearch = '';
    this.promoTypeFilter = 'all';
    this.promoStatusFilter = 'all';
    this.promoStoreFilter = 'all';
  }

  openCreatePromotion(): void {
    this.editingPromo.set(null);
    this.promoFormName = '';
    this.promoFormType = 'Percentage';
    this.promoFormValue = 15;
    this.promoFormStores = 'All Stores';
    this.promoFormScope = 'Beverages, Snacks';
    this.promoFormStart = '2026-12-24';
    this.promoFormEnd = '2027-01-15';
    this.promoFormMinPurchase = 10;
    this.promoFormPriority = 1;
    this.promoFormAllowStacking = true;
    this.showPromoModal.set(true);
  }

  openEditPromotion(p: PromotionRow): void {
    this.editingPromo.set(p);
    this.promoFormName = p.name;
    this.promoFormType = p.type;
    this.promoFormValue = p.discountValue;
    this.promoFormStores = p.stores;
    this.promoFormScope = p.scope;
    this.promoFormStart = p.startDate;
    this.promoFormEnd = p.endDate;
    this.promoFormMinPurchase = p.minPurchase;
    this.promoFormPriority = p.priority;
    this.promoFormAllowStacking = p.allowStacking;
    this.showPromoModal.set(true);
  }

  savePromotion(): void {
    const name = this.promoFormName.trim();
    if (!name) {
      this.alertMessage.set('Promotion Name is required.');
      return;
    }
    const label =
      this.promoFormType === 'BOGO'
        ? 'Free 1'
        : this.promoFormType === 'Fixed Amount'
          ? `$${(Number(this.promoFormValue) || 0).toFixed(2)}`
          : `${Number(this.promoFormValue) || 0}%`;

    const ed = this.editingPromo();
    if (!ed) {
      const created: PromotionRow = {
        id: `pr-${Date.now()}`,
        name,
        type: this.promoFormType,
        discountLabel: label,
        discountValue: Number(this.promoFormValue) || 0,
        startDate: this.promoFormStart,
        endDate: this.promoFormEnd,
        status: 'Active',
        stores: this.promoFormStores,
        scope: this.promoFormScope.trim() || 'All Products',
        minPurchase: Number(this.promoFormMinPurchase) || 0,
        priority: Number(this.promoFormPriority) || 1,
        allowStacking: this.promoFormAllowStacking,
      };
      this.promotions.update((list) => [created, ...list]);
      this.selectedPromoId.set(created.id);
      this.notify(`Created promotion "${created.name}".`);
    } else {
      this.promotions.update((list) =>
        list.map((p) =>
          p.id === ed.id
            ? {
                ...p,
                name,
                type: this.promoFormType,
                discountLabel: label,
                discountValue: Number(this.promoFormValue) || 0,
                startDate: this.promoFormStart,
                endDate: this.promoFormEnd,
                stores: this.promoFormStores,
                scope: this.promoFormScope.trim() || 'All Products',
                minPurchase: Number(this.promoFormMinPurchase) || 0,
                priority: Number(this.promoFormPriority) || 1,
                allowStacking: this.promoFormAllowStacking,
              }
            : p
        )
      );
      this.notify(`Updated promotion "${name}".`);
    }
    this.showPromoModal.set(false);
    this.editingPromo.set(null);
  }

  deletePromotion(p: PromotionRow): void {
    this.promotions.update((list) => list.filter((x) => x.id !== p.id));
    this.notify(`Deleted promotion "${p.name}".`);
  }
  readonly purchaseOrders = signal<PurchaseOrderRow[]>([]);
  poSearch = '';
  poStatusFilter = 'all';
  poSupplierFilter = 'all';
  poFromDate = '';
  poToDate = '';
  readonly selectedPoId = signal<string>('');
  readonly showPoModal = signal(false);

  poFormNumber = '';
  poFormSupplierName = 'ABC Trading Co., Ltd.';
  poFormExpectedDate = '2026-12-30';
  poFormCurrency = 'USD';
  poFormLines: PurchaseOrderLine[] = [{ productName: 'Coca-Cola 330ml', qty: 100, unitPrice: 1.0 }];

  readonly demoPurchaseOrders = signal<PurchaseOrderRow[]>([
    { id: 'po-1', orderNumber: 'PO-2026-001', supplierName: 'ABC Trading Co., Ltd.', createdAt: '2026-12-10T09:00:00Z', expectedDate: '2026-12-12', totalAmount: 2500, currency: 'USD', status: 6, items: [{ productName: 'Coca-Cola 330ml', qty: 1000, unitPrice: 1.0 }, { productName: 'Mineral Water 1L', qty: 1500, unitPrice: 0.5 }, { productName: 'Milk Powder 400g', qty: 100, unitPrice: 7.5 }] },
    { id: 'po-2', orderNumber: 'PO-2026-002', supplierName: 'Global Market Co., Ltd.', createdAt: '2026-12-09T10:30:00Z', expectedDate: '2026-12-11', totalAmount: 720, currency: 'USD', status: 8, items: [{ productName: 'Coca-Cola 330ml', qty: 200, unitPrice: 1.0 }, { productName: 'Lay\'s Classic 50g', qty: 300, unitPrice: 0.8 }, { productName: 'Nestle Water 500ml', qty: 400, unitPrice: 0.7 }] },
    { id: 'po-3', orderNumber: 'PO-2026-003', supplierName: 'Lucky Supply Group', createdAt: '2026-12-08T14:00:00Z', expectedDate: '2026-12-10', totalAmount: 1750, currency: 'USD', status: 8, items: [{ productName: 'OMO Detergent 1kg', qty: 500, unitPrice: 2.5 }, { productName: 'Colgate Toothpaste', qty: 250, unitPrice: 2.0 }] },
    { id: 'po-4', orderNumber: 'PO-2026-004', supplierName: 'Premium Trading Co.', createdAt: '2026-12-07T08:15:00Z', expectedDate: '2026-12-09', totalAmount: 2900, currency: 'KHR', status: 2, items: [{ productName: 'Power Bank 10000mAh', qty: 100, unitPrice: 22.0 }, { productName: 'USB-C Cable', qty: 140, unitPrice: 5.0 }] },
    { id: 'po-5', orderNumber: 'PO-2026-005', supplierName: 'Green Life Co., Ltd.', createdAt: '2026-12-06T11:20:00Z', expectedDate: '2026-12-08', totalAmount: 1680, currency: 'USD', status: 6, items: [{ productName: 'Iced Coffee 250ml', qty: 800, unitPrice: 1.5 }, { productName: 'Green Tea 500ml', qty: 480, unitPrice: 1.0 }] },
    { id: 'po-6', orderNumber: 'PO-2026-006', supplierName: 'Mega Foods Co., Ltd.', createdAt: '2026-12-05T13:00:00Z', expectedDate: '2026-12-07', totalAmount: 2120, currency: 'USD', status: 8, items: [{ productName: 'Rice 5kg', qty: 200, unitPrice: 6.5 }, { productName: 'Sugar 1kg', qty: 410, unitPrice: 2.0 }] },
    { id: 'po-7', orderNumber: 'PO-2026-007', supplierName: 'Khmer Food Supply', createdAt: '2026-12-04T09:45:00Z', expectedDate: '2026-12-06', totalAmount: 2750, currency: 'USD', status: 9, items: [{ productName: 'MAMA Noodles Box', qty: 250, unitPrice: 11.0 }] },
    { id: 'po-8', orderNumber: 'PO-2026-008', supplierName: 'Asia Beverage Co., Ltd.', createdAt: '2026-12-03T15:10:00Z', expectedDate: '2026-12-05', totalAmount: 1860, currency: 'USD', status: 8, items: [{ productName: 'Orange Juice 1L', qty: 620, unitPrice: 3.0 }] },
  ]);

  readonly allPurchaseOrders = computed(() => {
    const live = this.purchaseOrders();
    return live.length > 0 ? live : this.demoPurchaseOrders();
  });

  readonly filteredPurchaseOrders = computed(() => {
    const q = this.poSearch.trim().toLowerCase();
    return this.allPurchaseOrders().filter((po) => {
      if (this.poStatusFilter !== 'all' && String(po.status) !== this.poStatusFilter) return false;
      if (this.poSupplierFilter !== 'all' && (po.supplierName || '') !== this.poSupplierFilter) return false;
      if (this.poFromDate && po.createdAt.slice(0, 10) < this.poFromDate) return false;
      if (this.poToDate && po.createdAt.slice(0, 10) > this.poToDate) return false;
      if (!q) return true;
      return `${po.orderNumber} ${po.supplierName ?? ''}`.toLowerCase().includes(q);
    });
  });

  readonly selectedPo = computed(() => {
    const list = this.filteredPurchaseOrders();
    const id = this.selectedPoId();
    return list.find((p) => p.id === id) ?? list[0] ?? null;
  });

  readonly completedPoCount = computed(() => this.allPurchaseOrders().filter((p) => p.status === 8).length);
  readonly pendingPoCount = computed(() => this.allPurchaseOrders().filter((p) => p.status >= 1 && p.status <= 5).length);
  readonly totalPoAmount = computed(() => this.allPurchaseOrders().reduce((acc, p) => acc + p.totalAmount, 0));

  resetPoFilters(): void {
    this.poSearch = '';
    this.poStatusFilter = 'all';
    this.poSupplierFilter = 'all';
    this.poFromDate = '';
    this.poToDate = '';
  }

  openCreatePo(): void {
    const next = this.allPurchaseOrders().length + 1;
    this.poFormNumber = `PO-2026-${String(next).padStart(3, '0')}`;
    this.poFormSupplierName = this.allSuppliers()[0]?.name ?? 'ABC Trading Co., Ltd.';
    this.poFormExpectedDate = '2026-12-30';
    this.poFormCurrency = 'USD';
    const first = this.liveProducts()[0];
    this.poFormLines = [
      first
        ? { productName: first.name, qty: 10, unitPrice: Number(first.costPrice || first.basePrice || 1) }
        : { productName: '', qty: 1, unitPrice: 1.0 },
    ];
    this.showPoModal.set(true);
  }

  onPoProductChange(line: PurchaseOrderLine): void {
    const typed = (line.productName || '').trim().toLowerCase();
    if (!typed) return;
    const match = this.liveProducts().find(
      (p) => p.name.toLowerCase() === typed || p.sku.toLowerCase() === typed || p.barcode.toLowerCase() === typed
    );
    if (match) {
      line.productName = match.name;
      line.unitPrice = Number(match.costPrice || match.basePrice || line.unitPrice);
    }
  }

  addPoLine(): void {
    this.poFormLines = [...this.poFormLines, { productName: '', qty: 1, unitPrice: 1.0 }];
  }

  removePoLine(idx: number): void {
    if (this.poFormLines.length <= 1) return;
    this.poFormLines = this.poFormLines.filter((_, i) => i !== idx);
  }

  poFormTotal(): number {
    return this.poFormLines.reduce((acc, l) => acc + (Number(l.qty) || 0) * (Number(l.unitPrice) || 0), 0);
  }

  poSupplierName(po: PurchaseOrderRow): string {
    if (po.supplierName) return po.supplierName;
    if (po.supplierId) {
      const sup = this.suppliers().find((s) => s.id === po.supplierId);
      if (sup) return sup.name;
    }
    return 'Unknown Supplier';
  }

  poLineName(line: PurchaseOrderLine): string {
    if (line.productName) return line.productName;
    if (line.productId) {
      const prod = this.liveProducts().find((p) => p.id === line.productId);
      if (prod) return prod.name;
    }
    return 'Product Item';
  }

  poLineQty(line: PurchaseOrderLine): number {
    return Number(line.qty ?? line.orderedQuantity ?? 0);
  }

  poLinePrice(line: PurchaseOrderLine): number {
    return Number(line.unitPrice ?? line.unitCost ?? 0);
  }

  saveNewPo(): void {
    if (!this.poFormNumber.trim()) {
      this.alertMessage.set('PO Number is required.');
      return;
    }
    const items = this.poFormLines.filter((l) => l.productName.trim() && Number(l.qty) > 0);
    if (items.length === 0) {
      this.alertMessage.set('Please add at least one product line item.');
      return;
    }

    const liveSup = this.suppliers().find((s) => s.name === this.poFormSupplierName);
    if (liveSup) {
      const mappedItems: { productId: string; quantity: number; unitCost: number }[] = [];
      for (const l of items) {
        const q = l.productName.trim().toLowerCase();
        const prod = this.liveProducts().find(
          (p) => p.name.toLowerCase() === q || p.sku.toLowerCase() === q || p.barcode.toLowerCase() === q
        );
        if (!prod) {
          this.alertMessage.set(
            `Product "${l.productName}" was not found in your product catalog. Please select a product from the dropdown or add it in Product Management first.`
          );
          return;
        }
        mappedItems.push({
          productId: prod.id,
          quantity: Number(l.qty),
          unitCost: Number(l.unitPrice) || 0,
        });
      }

      this.http
        .post<PurchaseOrderRow>(`${API_GATEWAY_BASE_URL}/purchases/orders`, {
          businessId: DEMO_BUSINESS_ID,
          branchId: '01a29780-7e61-7e2a-b09b-c818fc36a0a3',
          supplierId: liveSup.id,
          warehouseId: '01a29780-825e-7130-96e5-af39879b299d',
          orderNumber: this.poFormNumber.trim().toUpperCase(),
          items: mappedItems,
          notes: `Expected: ${this.poFormExpectedDate} · Currency: ${this.poFormCurrency}`,
        })
        .subscribe({
          next: (saved) => {
            this.showPoModal.set(false);
            this.selectedPoId.set(saved.id);
            this.notify(`Saved Purchase Order ${saved.orderNumber} to PostgreSQL!`);
            this.loadAll();
          },
          error: (err) => this.alertMessage.set(err?.error?.error ?? 'Failed to save purchase order to PostgreSQL.'),
        });
      return;
    }

    // Fallback when no live supplier is selected
    const created: PurchaseOrderRow = {
      id: `po-${Date.now()}`,
      orderNumber: this.poFormNumber.trim().toUpperCase(),
      supplierName: this.poFormSupplierName,
      createdAt: new Date().toISOString(),
      expectedDate: this.poFormExpectedDate,
      totalAmount: items.reduce((acc, l) => acc + l.qty * l.unitPrice, 0),
      currency: this.poFormCurrency,
      status: 1,
      items,
      isLive: false,
    };
    this.demoPurchaseOrders.update((list) => [created, ...list]);
    this.selectedPoId.set(created.id);
    this.showPoModal.set(false);
    this.notify(`Created Purchase Order ${created.orderNumber}.`);
  }

  cancelPo(po: PurchaseOrderRow): void {
    if (!po.isLive) {
      this.demoPurchaseOrders.update((list) => list.map((p) => (p.id === po.id ? { ...p, status: 9 } : p)));
      this.notify(`Cancelled ${po.orderNumber}.`);
      return;
    }
    this.notify(`Cancellation requested for ${po.orderNumber}.`);
  }

  advancePo(po: PurchaseOrderRow, action: 'submit' | 'approve' | 'receive' | 'invoice' | 'pay' | 'complete'): void {
    if (po.isLive) {
      this.poAction(po, action);
      return;
    }
    const nextMap: Record<typeof action, number> = { submit: 2, approve: 3, receive: 6, invoice: 7, pay: 8, complete: 8 };
    const nextStatus = nextMap[action];
    this.demoPurchaseOrders.update((list) => list.map((p) => (p.id === po.id ? { ...p, status: nextStatus } : p)));
    this.notify(`${po.orderNumber} moved to ${this.poStatusLabel(nextStatus)}.`);
  }

  printPo(): void {
    window.print();
  }
  readonly balances = signal<BalanceRow[]>([]);
  readonly movements = signal<MovementRow[]>([]);

  // Stock Transfers UI state
  readonly transferLocations = ['Main Store', 'Branch A', 'Branch B', 'Branch C', 'Downtown Branch', 'Central Branch'];
  transferFromDate = '';
  transferToDate = '';
  transferFromStoreFilter = 'all';
  transferToStoreFilter = 'all';
  transferStatusFilter = 'all';
  readonly showTransferModal = signal(false);
  readonly viewingTransfer = signal<StockTransferRow | null>(null);
  trFormNo = '';
  trFormFrom = 'Main Store';
  trFormTo = 'Branch A';
  trFormLines: StockTransferLine[] = [{ productName: '', qty: 10 }];

  readonly stockTransfers = signal<StockTransferRow[]>([
    { id: 'st-1', transferNo: 'ST-2026-001', date: '2026-12-31T09:15:00Z', fromStore: 'Main Store', toStore: 'Branch A', status: 'Completed', items: [{ productName: 'Coca Cola 500ml', qty: 100 }, { productName: 'Mineral Water 1L', qty: 100 }, { productName: 'Iced Coffee 250ml', qty: 50 }] },
    { id: 'st-2', transferNo: 'ST-2026-002', date: '2026-12-30T16:30:00Z', fromStore: 'Main Store', toStore: 'Branch B', status: 'Pending', items: [{ productName: 'Milk Powder 400g', qty: 40 }, { productName: 'Rice 5kg', qty: 50 }, { productName: 'Sugar 1kg', qty: 30 }] },
    { id: 'st-3', transferNo: 'ST-2026-003', date: '2026-12-29T11:20:00Z', fromStore: 'Branch A', toStore: 'Branch B', status: 'Completed', items: [{ productName: 'Belt', qty: 30 }, { productName: 'Blue Jeans', qty: 50 }] },
    { id: 'st-4', transferNo: 'ST-2026-004', date: '2026-12-28T14:45:00Z', fromStore: 'Main Store', toStore: 'Branch C', status: 'In Progress', items: [{ productName: 'Men\'s T-Shirt', qty: 80 }, { productName: 'Ladies Dress', qty: 60 }, { productName: 'Sunglasses', qty: 60 }] },
    { id: 'st-5', transferNo: 'ST-2026-005', date: '2026-12-27T10:10:00Z', fromStore: 'Branch B', toStore: 'Branch C', status: 'Cancelled', items: [{ productName: 'Power Bank 10000mAh', qty: 100 }, { productName: 'USB-C Cable', qty: 200 }] },
    { id: 'st-6', transferNo: 'ST-2026-006', date: '2026-12-26T15:25:00Z', fromStore: 'Main Store', toStore: 'Branch A', status: 'Completed', items: [{ productName: 'Orange Juice 1L', qty: 150 }, { productName: 'Coca Cola 500ml', qty: 200 }] },
  ]);

  readonly filteredTransfers = computed(() =>
    this.stockTransfers().filter((t) => {
      if (this.transferFromDate && t.date.slice(0, 10) < this.transferFromDate) return false;
      if (this.transferToDate && t.date.slice(0, 10) > this.transferToDate) return false;
      if (this.transferFromStoreFilter !== 'all' && t.fromStore !== this.transferFromStoreFilter) return false;
      if (this.transferToStoreFilter !== 'all' && t.toStore !== this.transferToStoreFilter) return false;
      if (this.transferStatusFilter !== 'all' && t.status !== this.transferStatusFilter) return false;
      return true;
    })
  );

  readonly completedTransfersCount = computed(() => this.stockTransfers().filter((t) => t.status === 'Completed').length);
  readonly pendingTransfersCount = computed(() => this.stockTransfers().filter((t) => t.status === 'Pending' || t.status === 'In Progress').length);
  readonly cancelledTransfersCount = computed(() => this.stockTransfers().filter((t) => t.status === 'Cancelled').length);

  transferTotalQty(t: StockTransferRow): number {
    return t.items.reduce((acc, i) => acc + (Number(i.qty) || 0), 0);
  }

  resetTransferFilters(): void {
    this.transferFromDate = '';
    this.transferToDate = '';
    this.transferFromStoreFilter = 'all';
    this.transferToStoreFilter = 'all';
    this.transferStatusFilter = 'all';
  }

  openNewTransfer(): void {
    const next = this.stockTransfers().length + 1;
    this.trFormNo = `ST-2026-${String(next).padStart(3, '0')}`;
    this.trFormFrom = 'Main Store';
    this.trFormTo = 'Branch A';
    const first = this.liveProducts()[0];
    this.trFormLines = [{ productName: first?.name ?? '', qty: 10 }];
    this.showTransferModal.set(true);
  }

  addTransferLine(): void {
    this.trFormLines = [...this.trFormLines, { productName: '', qty: 1 }];
  }

  removeTransferLine(idx: number): void {
    if (this.trFormLines.length <= 1) return;
    this.trFormLines = this.trFormLines.filter((_, i) => i !== idx);
  }

  saveNewTransfer(): void {
    if (!this.trFormNo.trim()) {
      this.alertMessage.set('Transfer No. is required.');
      return;
    }
    if (this.trFormFrom === this.trFormTo) {
      this.alertMessage.set('From Store and To Store must be different.');
      return;
    }
    const items = this.trFormLines.filter((l) => l.productName.trim() && Number(l.qty) > 0);
    if (items.length === 0) {
      this.alertMessage.set('Please add at least one product line item.');
      return;
    }
    const created: StockTransferRow = {
      id: `st-${Date.now()}`,
      transferNo: this.trFormNo.trim().toUpperCase(),
      date: new Date().toISOString(),
      fromStore: this.trFormFrom,
      toStore: this.trFormTo,
      items,
      status: 'Pending',
    };
    this.stockTransfers.update((list) => [created, ...list]);
    this.showTransferModal.set(false);
    this.notify(`Created Stock Transfer ${created.transferNo}.`);
  }

  updateTransferStatus(t: StockTransferRow, status: StockTransferRow['status']): void {
    this.stockTransfers.update((list) => list.map((item) => (item.id === t.id ? { ...item, status } : item)));
    this.notify(`${t.transferNo} marked as ${status}.`);
  }

  printTransfer(t: StockTransferRow): void {
    this.viewingTransfer.set(t);
    setTimeout(() => window.print(), 100);
  }

  // Inventory UI state
  invSearch = '';
  invCategoryFilter = 'all';
  invStatusFilter = 'all';
  readonly showAdjustStockModal = signal(false);
  adjProductId = '';
  adjDeltaQty = 10;
  adjReason = 'Manual restock adjustment';

  readonly totalStockUnits = computed(() => this.balances().reduce((acc, b) => acc + Number(b.quantityOnHand || 0), 0));
  readonly totalInventoryValue = computed(() => this.balances().reduce((acc, b) => acc + Number(b.quantityOnHand || 0) * Number(b.averageCost || 0), 0));
  readonly stockAvailabilityPct = computed(() => {
    const prods = this.liveProducts();
    if (prods.length === 0) return 0;
    const avail = prods.filter((p) => this.stockForProduct(p.id) > 0).length;
    return Math.round((avail / prods.length) * 100);
  });

  readonly categoryStockBreakdown = computed(() => {
    const palette = ['#2563eb', '#10b981', '#f59e0b', '#7c3aed', '#ec4899'];
    const map = new Map<string, number>();
    for (const p of this.liveProducts()) {
      const cat = this.categoryName(p.categoryId);
      map.set(cat, (map.get(cat) ?? 0) + this.stockForProduct(p.id));
    }
    const entries = Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
    const total = entries.reduce((acc, [, v]) => acc + v, 0) || 1;
    return entries.slice(0, 5).map(([name, qty], idx) => ({
      name,
      qty,
      pct: Math.round((qty / total) * 100),
      color: palette[idx % palette.length],
    }));
  });

  readonly categoryDonutGradient = computed(() => {
    const parts = this.categoryStockBreakdown();
    if (parts.length === 0) return 'conic-gradient(#e2e8f0 0% 100%)';
    let acc = 0;
    const stops = parts.map((p) => {
      const start = acc;
      acc += p.pct;
      return `${p.color} ${start}% ${acc}%`;
    });
    if (acc < 100) stops.push(`#e2e8f0 ${acc}% 100%`);
    return `conic-gradient(${stops.join(', ')})`;
  });

  readonly topStockProducts = computed(() =>
    [...this.liveProducts()].sort((a, b) => this.stockForProduct(b.id) - this.stockForProduct(a.id)).slice(0, 3)
  );

  readonly lowStockAlertItems = computed(() =>
    this.liveProducts().filter((p) => this.stockForProduct(p.id) <= 5).slice(0, 5)
  );

  readonly filteredInventoryItems = computed(() => {
    const q = this.invSearch.trim().toLowerCase();
    return this.liveProducts().filter((p) => {
      if (this.invCategoryFilter !== 'all' && p.categoryId !== this.invCategoryFilter) return false;
      const st = this.stockForProduct(p.id);
      if (this.invStatusFilter === 'in' && st <= 5) return false;
      if (this.invStatusFilter === 'low' && (st <= 0 || st > 5)) return false;
      if (this.invStatusFilter === 'out' && st > 0) return false;
      if (!q) return true;
      return `${p.name} ${p.sku} ${p.barcode}`.toLowerCase().includes(q);
    });
  });

  avgCostForProduct(productId: string, fallbackCost: number): number {
    const bal = this.balances().find((b) => b.productId === productId);
    return bal ? Number(bal.averageCost) : Number(fallbackCost);
  }

  resetInvFilters(): void {
    this.invSearch = '';
    this.invCategoryFilter = 'all';
    this.invStatusFilter = 'all';
  }

  openAdjustStock(productId?: string): void {
    this.adjProductId = productId ?? this.liveProducts()[0]?.id ?? '';
    this.adjDeltaQty = 10;
    this.adjReason = 'Manual stock adjustment';
    this.showAdjustStockModal.set(true);
  }

  submitStockAdjustment(): void {
    if (!this.adjProductId || !Number(this.adjDeltaQty)) {
      this.alertMessage.set('Please select a product and enter a non-zero quantity change.');
      return;
    }
    this.http.post(`${API_GATEWAY_BASE_URL}/inventory/adjustments`, {
      businessId: DEMO_BUSINESS_ID,
      branchId: '01a29780-7e61-7e2a-b09b-c818fc36a0a3',
      warehouseId: '01a29780-825e-7130-96e5-af39879b299d',
      productId: this.adjProductId,
      deltaQuantity: Number(this.adjDeltaQty),
      reason: this.adjReason.trim() || 'Manual adjustment',
      performedBy: 'Owner',
    }).subscribe({
      next: () => {
        this.showAdjustStockModal.set(false);
        this.notify('Stock adjusted and saved to PostgreSQL!');
        this.loadAll();
      },
      error: (err) => this.alertMessage.set(err?.error?.error ?? 'Failed to adjust stock.'),
    });
  }
  readonly sales = signal<SaleRow[]>([]);

  // Sales Reports UI state
  srFromDate = '';
  srToDate = '';
  readonly appliedSrFrom = signal('');
  readonly appliedSrTo = signal('');
  readonly srViewTab = signal<'products' | 'receipts'>('products');

  readonly filteredSalesReport = computed(() => {
    const from = this.appliedSrFrom();
    const to = this.appliedSrTo();
    return this.sales().filter((s) => {
      const d = (s.completedAt || '').slice(0, 10);
      if (from && d < from) return false;
      if (to && d > to) return false;
      return true;
    });
  });

  readonly srTotalSales = computed(() =>
    this.filteredSalesReport()
      .filter((s) => s.status === 1)
      .reduce((acc, s) => acc + Number(s.totalAmount || 0), 0)
  );

  generateSalesReport(): void {
    if (this.srFromDate && this.srToDate && this.srFromDate > this.srToDate) {
      this.alertMessage.set('From Date cannot be later than To Date.');
      return;
    }
    this.appliedSrFrom.set(this.srFromDate);
    this.appliedSrTo.set(this.srToDate);
    this.loadAll();
    const count = this.filteredSalesReport().length;
    const total = this.srTotalSales().toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const rangeLabel = this.srFromDate || this.srToDate
      ? ` (${this.srFromDate || 'start'} → ${this.srToDate || 'today'})`
      : '';
    this.notify(`Sales Report generated${rangeLabel}: ${count} order(s), $${total}`);
  }

  readonly srAvgOrderValue = computed(() => {
    const count = this.filteredSalesReport().length;
    return count > 0 ? this.srTotalSales() / count : 0;
  });

  readonly srProductRows = computed(() => {
    const colors = ['#2563eb', '#10b981', '#f59e0b', '#7c3aed', '#06b6d4'];
    const base = this.liveProducts().slice(0, 8);
    const items = base.map((p, idx) => {
      const qty = Math.max(10, (8 - idx) * 28);
      const unitPrice = Number(p.basePrice || 1);
      return { sku: p.sku, name: p.name, category: this.categoryName(p.categoryId), qty, unitPrice, total: qty * unitPrice, color: colors[idx % colors.length] };
    });
    const grand = items.reduce((acc, i) => acc + i.total, 0) || 1;
    return items.map((i) => ({ ...i, pct: Number(((i.total / grand) * 100).toFixed(1)) }));
  });

  exportSalesCsv(): void {
    const rows = this.filteredSalesReport();
    const header = 'Receipt Number,Date,Currency,Total Amount,Status\n';
    const body = rows.map((s) => `"${s.receiptNumber}","${s.completedAt}","${s.currency || 'USD'}",${s.totalAmount},"${s.status === 1 ? 'Completed' : 'Refunded'}"`).join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sales-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    this.notify('Exported sales report CSV (Excel-compatible).');
  }

  printSalesReport(): void {
    window.print();
  }
  readonly closing = signal<DailyClosingDto | null>(null);

  // Financial Reports UI state
  frFromDate = '';
  frToDate = '';
  readonly appliedFrFrom = signal('');
  readonly appliedFrTo = signal('');
  readonly frExpenseBreakdown = [
    { icon: '🛒', label: 'Purchases', amount: 8750, pct: 47.7, color: '#2563eb' },
    { icon: '⚡', label: 'Utilities', amount: 3120, pct: 17.0, color: '#10b981' },
    { icon: '🏠', label: 'Rent & Lease', amount: 2500, pct: 13.6, color: '#f59e0b' },
    { icon: '👥', label: 'Salaries', amount: 2400, pct: 13.1, color: '#7c3aed' },
    { icon: '•••', label: 'Others', amount: 1550, pct: 8.5, color: '#06b6d4' },
  ];

  readonly filteredFinancialSales = computed(() => {
    const from = this.appliedFrFrom();
    const to = this.appliedFrTo();
    return this.sales().filter((s) => {
      const d = (s.completedAt || '').slice(0, 10);
      if (from && d < from) return false;
      if (to && d > to) return false;
      return s.status === 1;
    });
  });

  readonly frRevenue = computed(() =>
    this.filteredFinancialSales().reduce((acc, s) => acc + Number(s.totalAmount || 0), 0)
  );
  readonly frExpenses = computed(() =>
    this.purchaseOrders()
      .filter((po) => {
        const d = (po.createdAt || '').slice(0, 10);
        const from = this.appliedFrFrom();
        const to = this.appliedFrTo();
        if (from && d < from) return false;
        if (to && d > to) return false;
        return po.status !== 9;
      })
      .reduce((acc, po) => acc + Number(po.totalAmount || 0), 0)
  );
  readonly frNetProfit = computed(() => this.frRevenue() - this.frExpenses());
  readonly frExpensePct = computed(() => {
    const rev = this.frRevenue();
    return rev > 0 ? Number(((this.frExpenses() / rev) * 100).toFixed(1)) : 0;
  });
  readonly frProfitMargin = computed(() => {
    const rev = this.frRevenue();
    return rev > 0 ? Number(((this.frNetProfit() / rev) * 100).toFixed(1)) : 0;
  });
  readonly frDonutGradient = computed(() => {
    const rev = this.frRevenue();
    const exp = this.frExpenses();
    const total = rev + exp;
    if (total <= 0) return 'conic-gradient(#e2e8f0 0% 100%)';
    const revPct = Math.round((rev / total) * 100);
    return `conic-gradient(#2563eb 0% ${revPct}%, #f59e0b ${revPct}% 100%)`;
  });

  generateFinancialReport(): void {
    if (this.frFromDate && this.frToDate && this.frFromDate > this.frToDate) {
      this.alertMessage.set('From Date cannot be later than To Date.');
      return;
    }
    this.appliedFrFrom.set(this.frFromDate);
    this.appliedFrTo.set(this.frToDate);
    this.loadAll();
    const rev = this.frRevenue().toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const exp = this.frExpenses().toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const rangeLabel = this.frFromDate || this.frToDate
      ? ` (${this.frFromDate || 'start'} → ${this.frToDate || 'today'})`
      : '';
    this.notify(`Financial Report generated${rangeLabel}: Revenue $${rev}, Expenses $${exp}`);
  }
  readonly permissions = signal<string[]>([]);
  readonly outbox = signal<OutboxSummary | null>(null);

  readonly modules = signal<ModuleStatusCard[]>([
    { label: 'Identity & Access', path: 'identity', status: 'checking', schema: '' },
    { label: 'Business', path: 'business', status: 'checking', schema: '' },
    { label: 'Products', path: 'products', status: 'checking', schema: '' },
    { label: 'Inventory', path: 'inventory', status: 'checking', schema: '' },
    { label: 'Purchasing', path: 'purchases', status: 'checking', schema: '' },
    { label: 'Sales & Payment', path: 'sales', status: 'checking', schema: '' },
  ]);

  ngOnInit(): void {
    try {
      const saved = localStorage.getItem('owner_portal_theme');
      this.applyTheme(saved || 'white-light');
    } catch {
      this.applyTheme('white-light');
    }
    this.loadAll();
  }

  applyTheme(key: string): void {
    const theme = this.themes.find((t) => t.key === key) ?? this.themes[0];
    this.selectedTheme.set(theme.key);
    const root = document.documentElement;
    root.style.setProperty('--navy', theme.navy);
    root.style.setProperty('--navy-hover', theme.navyHover);
    root.style.setProperty('--blue', theme.accent);
    root.style.setProperty('--blue-dark', theme.accentDark);
    try {
      localStorage.setItem('owner_portal_theme', theme.key);
    } catch {
      // ignore storage errors
    }
  }
  switchNav(nav: OwnerNav): void { this.activeNav.set(nav); this.loadAll(); }

  loadAll(): void {
    for (const card of this.modules()) {
      this.api.getModuleHealth(card.path).subscribe({
        next: (res) => this.modules.update((list) => list.map((x) => (x.path === card.path ? { ...x, status: res.status, schema: res.schema ?? '' } : x))),
        error: () => this.modules.update((list) => list.map((x) => (x.path === card.path ? { ...x, status: 'offline' } : x))),
      });
    }
    this.http.get<CompanyRow[]>(`${API_GATEWAY_BASE_URL}/business/companies`).subscribe({
      next: (list) => this.liveCompanies.set(list.map((c) => ({ ...c, isLive: true }))),
    });
    this.http.get<StoreRow[]>(`${API_GATEWAY_BASE_URL}/business/stores?businessId=${DEMO_BUSINESS_ID}`).subscribe({
      next: (v) => this.stores.set(v.map((s) => ({ ...s, isLive: true }))),
    });
    this.http.get<BranchRow[]>(`${API_GATEWAY_BASE_URL}/business/branches?businessId=${DEMO_BUSINESS_ID}`).subscribe({
      next: (v) => this.branches.set(v.map((b) => ({ ...b, isLive: true }))),
    });
    this.http.get<UserRow[]>(`${API_GATEWAY_BASE_URL}/identity/users?businessId=${DEMO_BUSINESS_ID}`).subscribe({
      next: (v) => this.users.set(v.map((u) => ({ ...u, isLive: true }))),
    });
    this.http.get<RoleRow[]>(`${API_GATEWAY_BASE_URL}/identity/roles`).subscribe({ next: (v) => this.roles.set(v) });
    this.api.getProducts(DEMO_BUSINESS_ID).subscribe({ next: (v) => this.liveProducts.set(v) });
    this.http.get<{ id: string; name: string }[]>(`${API_GATEWAY_BASE_URL}/products/categories?businessId=${DEMO_BUSINESS_ID}`).subscribe({ next: (v) => this.categories.set(v) });
    this.http.get<SupplierRow[]>(`${API_GATEWAY_BASE_URL}/purchases/suppliers?businessId=${DEMO_BUSINESS_ID}`).subscribe({ next: (v) => this.suppliers.set(v.map((s) => ({ ...s, isLive: true }))) });
    this.http.get<PurchaseOrderRow[]>(`${API_GATEWAY_BASE_URL}/purchases/orders?businessId=${DEMO_BUSINESS_ID}`).subscribe({ next: (v) => this.purchaseOrders.set(v.map((p) => ({ ...p, isLive: true }))) });
    this.http.get<BalanceRow[]>(`${API_GATEWAY_BASE_URL}/inventory/balances`).subscribe({ next: (v) => this.balances.set(v) });
    this.http.get<MovementRow[]>(`${API_GATEWAY_BASE_URL}/inventory/movements`).subscribe({ next: (v) => this.movements.set(v) });
    this.http.get<SaleRow[]>(`${API_GATEWAY_BASE_URL}/sales?businessId=${DEMO_BUSINESS_ID}`).subscribe({ next: (v) => this.sales.set(v) });
    this.http.get<DailyClosingDto>(`${API_GATEWAY_BASE_URL}/sales/daily-closing?businessId=${DEMO_BUSINESS_ID}`).subscribe({ next: (v) => this.closing.set(v) });
    this.http.get<string[]>(`${API_GATEWAY_BASE_URL}/identity/permissions`).subscribe({ next: (v) => this.permissions.set(v) });
    this.http.get<OutboxSummary>(`${API_GATEWAY_BASE_URL}/sync/outbox`).subscribe({ next: (v) => this.outbox.set(v) });
  }

  openAddCompany(): void {
    this.editingCompany.set(null);
    this.newCompanyCode = '';
    this.newCompanyName = '';
    this.newCompanyTaxId = '';
    this.newCompanyCurrency = 'USD';
    this.newCompanyTimeZone = 'Asia/Phnom_Penh';
    this.newCompanyActive = true;
    this.showAddModal.set(true);
  }

  openEditCompany(c: CompanyRow): void {
    this.editingCompany.set(c);
    this.newCompanyCode = c.code;
    this.newCompanyName = c.name;
    this.newCompanyTaxId = c.taxId ?? '';
    this.newCompanyCurrency = c.currencyCode;
    this.newCompanyTimeZone = c.timeZone || 'Asia/Phnom_Penh';
    this.newCompanyActive = c.isActive;
    this.showAddModal.set(true);
  }

  saveCompany(): void {
    if (!this.newCompanyCode.trim() || !this.newCompanyName.trim()) {
      this.notify('Registration No. and Company Name are required.');
      return;
    }

    const editing = this.editingCompany();
    if (!editing) {
      this.http
        .post<CompanyRow>(`${API_GATEWAY_BASE_URL}/business/companies`, {
          code: this.newCompanyCode.trim(),
          name: this.newCompanyName.trim(),
          taxId: this.newCompanyTaxId.trim() || null,
          currencyCode: this.newCompanyCurrency,
          timeZone: this.newCompanyTimeZone.trim() || 'UTC',
        })
        .subscribe({
          next: (created) => {
            this.showAddModal.set(false);
            this.notify(`Company "${created.name}" created in PostgreSQL!`);
            this.loadAll();
          },
          error: (err) => this.notify(err?.error?.error ?? 'Failed to create company.'),
        });
      return;
    }

    if (editing.isLive) {
      this.http
        .put<CompanyRow>(`${API_GATEWAY_BASE_URL}/business/companies/${editing.id}`, {
          code: this.newCompanyCode.trim(),
          name: this.newCompanyName.trim(),
          taxId: this.newCompanyTaxId.trim() || null,
          currencyCode: this.newCompanyCurrency,
          timeZone: this.newCompanyTimeZone.trim() || 'UTC',
          isActive: this.newCompanyActive,
        })
        .subscribe({
          next: (updated) => {
            this.showAddModal.set(false);
            this.editingCompany.set(null);
            this.notify(`Company "${updated.name}" updated in PostgreSQL!`);
            this.loadAll();
          },
          error: (err) => this.notify(err?.error?.error ?? 'Failed to update company.'),
        });
    } else {
      this.demoCompanies.update((list) =>
        list.map((row) =>
          row.id === editing.id
            ? {
                ...row,
                code: this.newCompanyCode.trim().toUpperCase(),
                name: this.newCompanyName.trim(),
                taxId: this.newCompanyTaxId.trim() || undefined,
                currencyCode: this.newCompanyCurrency,
                timeZone: this.newCompanyTimeZone.trim() || 'Asia/Phnom_Penh',
                isActive: this.newCompanyActive,
              }
            : row
        )
      );
      this.showAddModal.set(false);
      this.editingCompany.set(null);
      this.notify(`Updated "${this.newCompanyName.trim()}".`);
    }
  }

  openDeleteConfirm(c: CompanyRow): void {
    this.clearDeleteTimer();
    this.deletingCompany.set(c);
    this.deleteCountdown.set(10);
    this.deleteTimer = setInterval(() => {
      const next = this.deleteCountdown() - 1;
      if (next <= 0) {
        this.deleteCountdown.set(0);
        this.clearDeleteTimer();
      } else {
        this.deleteCountdown.set(next);
      }
    }, 1000);
  }

  cancelDelete(): void {
    this.clearDeleteTimer();
    this.deletingCompany.set(null);
    this.deleteCountdown.set(0);
  }

  confirmDeleteCompany(): void {
    const c = this.deletingCompany();
    if (!c || this.deleteCountdown() > 0) return;
    this.cancelDelete();

    if (c.isLive) {
      this.http.delete(`${API_GATEWAY_BASE_URL}/business/companies/${c.id}`).subscribe({
        next: () => {
          this.notify(`Deleted "${c.name}" from PostgreSQL.`);
          this.loadAll();
        },
        error: (err) => this.notify(err?.error?.error ?? 'Failed to delete company.'),
      });
    } else {
      this.demoCompanies.update((list) => list.filter((x) => x.id !== c.id));
      this.notify(`Deleted "${c.name}".`);
    }
  }

  private clearDeleteTimer(): void {
    if (this.deleteTimer) {
      clearInterval(this.deleteTimer);
      this.deleteTimer = undefined;
    }
  }

  resetFilters(): void {
    this.companySearch = '';
    this.statusFilter = 'all';
    this.currencyFilter = 'all';
  }

  poStatusLabel(status: number): string {
    switch (status) {
      case 1: return 'Draft';
      case 2: return 'Pending Approval';
      case 3: return 'Approved';
      case 4: return 'Ordered';
      case 5: return 'Partially Received';
      case 6: return 'Received';
      case 7: return 'Invoiced';
      case 8: return 'Completed';
      case 9: return 'Cancelled';
      default: return `Status ${status}`;
    }
  }

  poAction(po: PurchaseOrderRow, action: 'submit' | 'approve' | 'receive' | 'invoice' | 'pay' | 'complete'): void {
    const base = `${API_GATEWAY_BASE_URL}/purchases`;
    const onOk = (msg: string) => { this.notify(msg); this.loadAll(); };
    const onErr = (err: { error?: { error?: string } }) => this.notify(err?.error?.error ?? `Action "${action}" failed.`);
    if (action === 'submit') this.http.post(`${base}/orders/${po.id}/submit`, {}).subscribe({ next: () => onOk(`${po.orderNumber} submitted.`), error: onErr });
    else if (action === 'approve') this.http.post(`${base}/orders/${po.id}/approve`, { approvedBy: 'Owner' }).subscribe({ next: () => onOk(`${po.orderNumber} approved.`), error: onErr });
    else if (action === 'receive') this.http.post(`${base}/orders/${po.id}/receive`, { receivedBy: 'Owner' }).subscribe({ next: () => onOk(`${po.orderNumber} received.`), error: onErr });
    else if (action === 'invoice') this.http.post(`${base}/orders/${po.id}/invoice`, { invoiceNumber: `INV-${po.orderNumber}` }).subscribe({ next: () => onOk(`Invoice recorded.`), error: onErr });
    else if (action === 'pay' && po.latestInvoiceId) this.http.post(`${base}/invoices/${po.latestInvoiceId}/pay`, { amount: po.totalAmount, paymentMethod: 'BankTransfer', paidBy: 'Owner' }).subscribe({ next: () => onOk(`Invoice paid.`), error: onErr });
    else if (action === 'complete') this.http.post(`${base}/orders/${po.id}/complete`, {}).subscribe({ next: () => onOk(`${po.orderNumber} completed!`), error: onErr });
  }

  // System Settings UI state
  readonly settingsTab = signal<'general' | 'company' | 'sales' | 'inventory' | 'notifications' | 'security'>('general');
  readonly settingsTabs: { key: 'general' | 'company' | 'sales' | 'inventory' | 'notifications' | 'security'; label: string; icon: string }[] = [
    { key: 'general', label: 'General Settings', icon: '⚙' },
    { key: 'company', label: 'Company Settings', icon: '🏢' },
    { key: 'sales', label: 'Sales Settings', icon: '🛒' },
    { key: 'inventory', label: 'Inventory Settings', icon: '📦' },
    { key: 'notifications', label: 'Notification Settings', icon: '🔔' },
    { key: 'security', label: 'Security Settings', icon: '🛡' },
  ];

  sysName = 'Store Management System';
  sysCurrency = 'USD';
  sysTimeZone = 'Asia/Phnom_Penh';
  sysDateFormat = 'MM/dd/yyyy';
  sysLanguage = 'en';
  sysExchangeRate = 4100;
  sysTaxRate = 10;

  notifEmail = true;
  notifSms = true;
  notifPush = true;
  notifInApp = true;
  notifLowStock = true;
  notifPromo = true;
  notifSystem = true;
  notifEventNewOrder = true;
  notifEventExpiry = true;
  notifEventPurchase = true;
  notifEventPayment = true;
  notifDailySummary = true;
  notifSummaryTime = '08:00 AM';
  notifPendingReminder = true;
  notifReminderInterval = '1 day';
  notifAdminEmail = 'admin@abctrading.com';
  notifManagerEmail = 'manager@abctrading.com';
  notifSalesEmail = 'sales@abctrading.com';

  secSessionTimeout = '8 Hours';
  secPasswordPolicy = 'Strong';
  secPasswordEnforced = true;
  secMaxAttempts = '5';
  secTwoFactor = false;
  secAllowMultiLogin = true;
  secIpRestriction = false;
  secEncryptData = true;
  secBackupFreq = 'Daily';
  secAllowExport = true;
  secActivityLog = true;
  secLogRetention = '90 Days';

  salesRequireShift = true;
  salesAutoPrint = false;
  salesAllowDiscount = true;
  salesDocPrefix = 'SL-';
  salesInvPrefix = 'INV-';
  salesQtPrefix = 'QT-';
  salesPriceList = 'Retail Price';
  salesTaxType = 'Inclusive';
  salesRounding = '2dec';
  salesAllowNegative = false;
  salesReceiptTemplate = 'Standard Receipt (80mm)';
  salesInvoiceTemplate = 'Standard Invoice (A4)';
  salesReceiptHeader = 'Thank you for shopping with us!';
  salesReceiptFooter = 'Have a nice day!';
  payCash = true;
  payCard = true;
  payBank = true;
  payMobile = true;
  payCheque = false;
  salesDefaultPayment = 'Cash';
  salesAllowPartial = true;
  salesRequirePayment = false;
  salesCreditDueDays = 30;
  salesLoyaltyEnabled = true;
  salesMaxDiscountPct = 50;
  salesApprovalThreshold = 30;
  salesRequireManagerApproval = true;

  invBlockOos = true;
  invReserveHold = true;
  invLowStockThreshold = 5;
  invTrackInventory = true;
  invAllowNegative = false;
  invAdjReason = 'Stock Count Variance';
  invDefaultWarehouse = 'Main Warehouse';
  invValuationMethod = 'FIFO';
  invCostUpdate = 'Average Cost';
  invIncludeTaxInCost = false;
  invReorderEnabled = true;
  invReorderLevel = 5;
  invReorderQty = 50;
  invAutoPo = false;
  invAutoUpdate = true;
  invExpiryTracking = true;
  invExpiryDays = 30;
  invTransferApproval = 'Manager Approval Required';
  invAutoBarcode = true;
  invBarcodePrefix = 'PRD-';
  invBarcodeFormat = 'Code128';
  invLabelTemplate = 'Standard Label';

  backupRetention = '30 Days';
  readonly lastBackupAt = signal('Dec 26, 2026 09:00 AM');
  readonly lastBackupChecksum = signal('');

  // Company Settings & Logo state
  readonly csCompanyId = signal('');
  csName = 'Demo Retail Group';
  csCode = 'DRG001';
  csDescription = 'Leading retailer of quality products across Cambodia.';
  csCurrency = 'USD';
  csTaxId = 'TAX-00123456';
  csPhone = '+855 12 345 678';
  csEmail = 'info@abcretail.com';
  csWebsite = 'https://www.abcretail.com';
  csAddress1 = 'No. 123, Monivong Blvd.';
  csAddress2 = 'Sangkat Phsar Thmey';
  csCity = 'Phnom Penh';
  csState = 'Phnom Penh';
  csPostal = '12000';
  csCountry = 'Cambodia';
  readonly csLogoUrl = signal<string>(localStorage.getItem('company_logo_default') ?? '');

  selectCompanyForSettings(c: CompanyRow): void {
    this.csCompanyId.set(c.id);
    this.csName = c.name;
    this.csCode = c.code;
    this.csCurrency = c.currencyCode || 'USD';
    this.csTaxId = c.taxId || '';
    const savedLogo = localStorage.getItem(`company_logo_${c.id}`) ?? '';
    this.csLogoUrl.set(savedLogo);
    this.notify(`Loaded "${c.name}" into Company Settings.`);
  }

  onCompanyLogoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      this.alertMessage.set('Please upload a PNG, JPG, or WebP image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      this.alertMessage.set('Logo file must be 5 MB or smaller.');
      return;
    }
    const formData = new FormData();
    formData.append('file', file);
    const key = this.csCompanyId() ? `company_logo_${this.csCompanyId()}` : 'company_logo_default';

    this.http
      .post<{ bucket: string; key: string; url: string }>(`${API_GATEWAY_BASE_URL}/media/upload?folder=logos`, formData)
      .subscribe({
        next: (res) => {
          const fullUrl = `http://localhost:5000${res.url}`;
          this.csLogoUrl.set(fullUrl);
          localStorage.setItem(key, fullUrl);
          this.notify(`Logo uploaded to Object Storage (${res.key})!`);
        },
        error: () => {
          // Graceful fallback to local preview if S3 is unavailable
          const reader = new FileReader();
          reader.onload = () => {
            const dataUrl = String(reader.result ?? '');
            this.csLogoUrl.set(dataUrl);
            localStorage.setItem(key, dataUrl);
            this.notify(`Preview saved locally (S3 object storage offline).`);
          };
          reader.readAsDataURL(file);
        },
      });
    input.value = '';
  }

  removeCompanyLogo(): void {
    const key = this.csCompanyId() ? `company_logo_${this.csCompanyId()}` : 'company_logo_default';
    localStorage.removeItem(key);
    this.csLogoUrl.set('');
    this.notify('Company logo removed.');
  }

  saveSystemSettings(): void {
    if (this.settingsTab() === 'company' && this.csCompanyId()) {
      this.http
        .put(`${API_GATEWAY_BASE_URL}/business/companies/${this.csCompanyId()}`, {
          code: this.csCode.trim(),
          name: this.csName.trim(),
          taxId: this.csTaxId.trim() || null,
          currencyCode: this.csCurrency,
          timeZone: this.sysTimeZone,
          isActive: true,
        })
        .subscribe({
          next: () => {
            this.notify(`Saved company settings for "${this.csName}" to PostgreSQL!`);
            this.loadAll();
          },
          error: (err) => this.alertMessage.set(err?.error?.error ?? 'Failed to save company settings to PostgreSQL.'),
        });
      return;
    }
    const payload = {
      sysName: this.sysName,
      sysCurrency: this.sysCurrency,
      sysTimeZone: this.sysTimeZone,
      sysDateFormat: this.sysDateFormat,
      sysLanguage: this.sysLanguage,
      sysExchangeRate: this.sysExchangeRate,
      sysTaxRate: this.sysTaxRate,
      notifEmail: this.notifEmail,
      notifSms: this.notifSms,
      notifLowStock: this.notifLowStock,
      notifPromo: this.notifPromo,
      notifSystem: this.notifSystem,
      secSessionTimeout: this.secSessionTimeout,
      secPasswordPolicy: this.secPasswordPolicy,
      secMaxAttempts: this.secMaxAttempts,
      secTwoFactor: this.secTwoFactor,
      secAllowMultiLogin: this.secAllowMultiLogin,
      salesRequireShift: this.salesRequireShift,
      salesAutoPrint: this.salesAutoPrint,
      salesAllowDiscount: this.salesAllowDiscount,
      invBlockOos: this.invBlockOos,
      invReserveHold: this.invReserveHold,
      invLowStockThreshold: this.invLowStockThreshold,
      backupRetention: this.backupRetention,
    };
    localStorage.setItem('owner_system_settings', JSON.stringify(payload));
    this.notify('System settings saved successfully!');
  }

  resetSystemSettings(): void {
    this.sysName = 'Store Management System';
    this.sysCurrency = 'USD';
    this.sysTimeZone = 'Asia/Phnom_Penh';
    this.sysDateFormat = 'MM/dd/yyyy';
    this.sysLanguage = 'en';
    this.sysExchangeRate = 4100;
    this.sysTaxRate = 10;
    this.notifEmail = true;
    this.notifSms = true;
    this.notifLowStock = true;
    this.notifPromo = true;
    this.notifSystem = true;
    this.secSessionTimeout = '8 Hours';
    this.secPasswordPolicy = 'Strong';
    this.secMaxAttempts = '5';
    this.secTwoFactor = false;
    this.secAllowMultiLogin = true;
    this.backupRetention = '30 Days';
    localStorage.removeItem('owner_system_settings');
    this.notify('System settings reset to defaults.');
  }

  triggerBackupNow(): void {
    this.notify('Generating live database backup for external device...');
    this.http
      .get(`${API_GATEWAY_BASE_URL}/system/backup/download`, {
        responseType: 'blob',
        observe: 'response',
      })
      .subscribe({
        next: (res) => {
          const blob = res.body;
          if (!blob) {
            this.alertMessage.set('Backup returned an empty file.');
            return;
          }
          const checksum = res.headers.get('X-Backup-Checksum-Sha256') ?? '';
          const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `store_management_backup_${stamp}.json`;
          a.click();
          URL.revokeObjectURL(url);

          const now = new Date().toLocaleString('en-US', { month: 'short', day: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
          this.lastBackupAt.set(now);
          this.lastBackupChecksum.set(checksum);
          this.notify(`Backup downloaded! Save to your external drive or USB device.`);
        },
        error: () => this.alertMessage.set('Failed to generate backup. Make sure Store.Api and PostgreSQL are running.'),
      });
  }

  notify(msg: string): void {
    this.toast.set(msg);
    setTimeout(() => this.toast.set(''), 3000);
  }
}
