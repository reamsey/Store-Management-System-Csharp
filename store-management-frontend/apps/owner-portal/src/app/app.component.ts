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

interface StoreRow { id: string; code: string; name: string; isActive: boolean; }
interface BranchRow { id: string; code: string; name: string; syncNodeId: string; isHeadquarters: boolean; isActive: boolean; }
interface UserRow { id: string; username: string; fullName: string; email: string; roles: string[]; isActive: boolean; }
interface RoleRow { id: string; name: string; description: string; permissions: string[]; }
interface SupplierRow { id: string; code: string; name: string; contactName?: string; phone?: string; isActive: boolean; }
interface PurchaseOrderRow { id: string; orderNumber: string; status: number; totalAmount: number; createdAt: string; latestInvoiceId?: string; }
interface BalanceRow { id: string; warehouseId: string; productId: string; quantityOnHand: number; reorderLevel: number; averageCost: number; }
interface MovementRow { id: string; warehouseId: string; productId: string; deltaQuantity: number; balanceAfter: number; reason?: string; createdAt: string; }
interface SaleRow { id: string; receiptNumber: string; totalAmount: number; currency: string; status: number; completedAt: string; }
interface DailyClosingDto { transactionCount: number; grossSales: number; totalRefunds: number; netSales: number; }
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
              <div class="grid-2">
                <section class="table-card"><div style="padding: 14px 16px; border-bottom: 1px solid var(--border);"><strong>Stores ({{ stores().length }})</strong></div>
                  <table class="data-table"><thead><tr><th>CODE</th><th>NAME</th><th>STATUS</th></tr></thead><tbody>
                    @for (s of stores(); track s.id) { <tr><td><code>{{ s.code }}</code></td><td><strong>{{ s.name }}</strong></td><td><span class="status-pill active">Active</span></td></tr> }
                  </tbody></table>
                </section>
                <section class="table-card"><div style="padding: 14px 16px; border-bottom: 1px solid var(--border);"><strong>Branches ({{ branches().length }})</strong></div>
                  <table class="data-table"><thead><tr><th>CODE</th><th>NAME</th><th>SYNC NODE</th></tr></thead><tbody>
                    @for (b of branches(); track b.id) { <tr><td><code>{{ b.code }}</code></td><td><strong>{{ b.name }}</strong></td><td><code>{{ b.syncNodeId }}</code></td></tr> }
                  </tbody></table>
                </section>
              </div>
            }

            @case ('users') {
              <section class="table-card"><div style="padding: 14px 16px; border-bottom: 1px solid var(--border);"><strong>Users ({{ users().length }})</strong></div>
                <table class="data-table"><thead><tr><th>USERNAME</th><th>FULL NAME</th><th>EMAIL</th><th>ROLES</th></tr></thead><tbody>
                  @for (u of users(); track u.id) { <tr><td><code>{{ u.username }}</code></td><td><strong>{{ u.fullName }}</strong></td><td>{{ u.email }}</td><td>{{ u.roles.join(', ') || 'Owner' }}</td></tr> }
                  @empty { <tr><td colspan="4" style="color: var(--muted);">No users persisted yet — Owner has full access.</td></tr> }
                </tbody></table>
              </section>
            }

            @case ('products') {
              <section class="table-card"><div style="padding: 14px 16px; border-bottom: 1px solid var(--border);"><strong>Products ({{ liveProducts().length }})</strong></div>
                <table class="data-table"><thead><tr><th>SKU</th><th>BARCODE</th><th>NAME</th><th class="num">COST</th><th class="num">PRICE</th></tr></thead><tbody>
                  @for (p of liveProducts(); track p.id) { <tr><td><code>{{ p.sku }}</code></td><td><code>{{ p.barcode }}</code></td><td><strong>{{ p.name }}</strong></td><td class="num">{{ p.costPrice | currency }}</td><td class="num"><strong>{{ p.basePrice | currency }}</strong></td></tr> }
                </tbody></table>
              </section>
            }

            @case ('pricing') {
              <section class="table-card"><div style="padding: 14px 16px; border-bottom: 1px solid var(--border);"><strong>Pricing and Promotions</strong></div>
                <table class="data-table"><thead><tr><th>LEVEL</th><th>RULE</th><th>MIN QTY</th><th>STATUS</th></tr></thead><tbody>
                  <tr><td><strong>Retail Standard</strong></td><td>Base selling price</td><td>1</td><td><span class="status-pill active">Active</span></td></tr>
                  <tr><td><strong>Wholesale Tier</strong></td><td>10% off bulk orders</td><td>10</td><td><span class="status-pill active">Active</span></td></tr>
                  <tr><td><strong>VIP Member</strong></td><td>5% checkout discount</td><td>1</td><td><span class="status-pill active">Active</span></td></tr>
                </tbody></table>
              </section>
            }

            @case ('suppliers') {
              <section class="table-card"><div style="padding: 14px 16px; border-bottom: 1px solid var(--border);"><strong>Suppliers ({{ suppliers().length }})</strong></div>
                <table class="data-table"><thead><tr><th>CODE</th><th>NAME</th><th>CONTACT</th><th>PHONE</th></tr></thead><tbody>
                  @for (sup of suppliers(); track sup.id) { <tr><td><code>{{ sup.code }}</code></td><td><strong>{{ sup.name }}</strong></td><td>{{ sup.contactName || '—' }}</td><td>{{ sup.phone || '—' }}</td></tr> }
                </tbody></table>
              </section>
            }

            @case ('customers') {
              <section class="table-card"><div style="padding: 14px 16px; border-bottom: 1px solid var(--border);"><strong>Customer Management</strong></div>
                <table class="data-table"><thead><tr><th>CUSTOMER</th><th>MOBILE</th><th>TIER</th></tr></thead><tbody>
                  <tr><td><strong>Walk-in Customer</strong></td><td>—</td><td><span class="status-pill active">Standard</span></td></tr>
                  <tr><td><strong>John Doe</strong></td><td>+1 555-0104</td><td><span class="status-pill active">VIP</span></td></tr>
                  <tr><td><strong>Sarah Miller</strong></td><td>+1 555-0192</td><td><span class="status-pill active">Loyalty</span></td></tr>
                </tbody></table>
              </section>
            }

            @case ('purchasing') {
              <section class="table-card">
                <div style="padding: 14px 16px; border-bottom: 1px solid var(--border); display: flex; justify-content: space-between;">
                  <strong>Purchasing — 8-Step Workflow ({{ purchaseOrders().length }})</strong>
                  <button type="button" class="btn-outline" style="padding: 5px 12px;" (click)="loadAll()">Refresh</button>
                </div>
                <table class="data-table">
                  <thead><tr><th>PO NUMBER</th><th>DATE</th><th class="num">TOTAL</th><th>STATUS</th><th class="num">NEXT ACTION</th></tr></thead>
                  <tbody>
                    @for (po of purchaseOrders(); track po.id) {
                      <tr>
                        <td><code>{{ po.orderNumber }}</code></td><td>{{ po.createdAt | date: 'short' }}</td>
                        <td class="num"><strong>{{ po.totalAmount | currency }}</strong></td>
                        <td><span class="status-pill" [class.active]="po.status >= 3" [class.low]="po.status <= 2">{{ poStatusLabel(po.status) }}</span></td>
                        <td class="num">
                          @if (po.status === 1) { <button type="button" class="btn-blue" style="padding: 5px 10px;" (click)="poAction(po, 'submit')">Submit</button> }
                          @else if (po.status === 2) { <button type="button" class="btn-blue" style="padding: 5px 10px;" (click)="poAction(po, 'approve')">Approve</button> }
                          @else if (po.status === 3 || po.status === 4 || po.status === 5) { <button type="button" class="btn-blue" style="padding: 5px 10px;" (click)="poAction(po, 'receive')">Receive</button> }
                          @else if (po.status === 6) { <button type="button" class="btn-blue" style="padding: 5px 10px;" (click)="poAction(po, 'invoice')">Invoice</button> }
                          @else if (po.status === 7) {
                            <button type="button" class="btn-blue" style="padding: 5px 10px;" (click)="poAction(po, 'pay')">Pay</button>
                            <button type="button" class="btn-blue" style="padding: 5px 10px; margin-left: 4px; background: #059669;" (click)="poAction(po, 'complete')">Complete</button>
                          } @else { <strong style="color: #059669;">✓ Done</strong> }
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </section>
            }

            @case ('inventory') {
              <section class="table-card"><div style="padding: 14px 16px; border-bottom: 1px solid var(--border);"><strong>Inventory Balances ({{ balances().length }})</strong></div>
                <table class="data-table"><thead><tr><th>PRODUCT ID</th><th>WAREHOUSE ID</th><th class="num">ON HAND</th><th class="num">AVG COST</th></tr></thead><tbody>
                  @for (b of balances(); track b.id) { <tr><td><code>{{ b.productId.slice(0, 12) }}…</code></td><td><code>{{ b.warehouseId.slice(0, 12) }}…</code></td><td class="num"><strong>{{ b.quantityOnHand | number: '1.0-2' }}</strong></td><td class="num">{{ b.averageCost | currency }}</td></tr> }
                </tbody></table>
              </section>
            }

            @case ('transfers') {
              <section class="table-card"><div style="padding: 14px 16px; border-bottom: 1px solid var(--border);"><strong>Stock Transfers &amp; Movements ({{ movements().length }})</strong></div>
                <table class="data-table"><thead><tr><th>DATE</th><th>PRODUCT</th><th class="num">DELTA</th><th class="num">AFTER</th><th>REASON</th></tr></thead><tbody>
                  @for (m of movements(); track m.id) { <tr><td>{{ m.createdAt | date: 'short' }}</td><td><code>{{ m.productId.slice(0, 8) }}…</code></td><td class="num"><strong>{{ m.deltaQuantity }}</strong></td><td class="num">{{ m.balanceAfter }}</td><td>{{ m.reason || '—' }}</td></tr> }
                </tbody></table>
              </section>
            }

            @case ('salesReports') {
              <section class="table-card"><div style="padding: 14px 16px; border-bottom: 1px solid var(--border);"><strong>Sales Reports ({{ sales().length }})</strong></div>
                <table class="data-table"><thead><tr><th>RECEIPT</th><th>DATE</th><th class="num">TOTAL</th><th>STATUS</th></tr></thead><tbody>
                  @for (s of sales(); track s.id) { <tr><td><code>{{ s.receiptNumber }}</code></td><td>{{ s.completedAt | date: 'short' }}</td><td class="num"><strong>{{ s.totalAmount | currency }}</strong></td><td><span class="status-pill active">{{ s.status === 1 ? 'Completed' : 'Refunded' }}</span></td></tr> }
                </tbody></table>
              </section>
            }

            @case ('financialReports') {
              @if (closing(); as c) {
                <section class="kpi-grid">
                  <div class="kpi-card blue"><div class="kpi-emoji">🧾</div><div><div class="kpi-val">{{ c.transactionCount }}</div><div class="kpi-lbl">Transactions</div></div></div>
                  <div class="kpi-card green"><div class="kpi-emoji">💵</div><div><div class="kpi-val">{{ c.grossSales | currency }}</div><div class="kpi-lbl">Gross Sales</div></div></div>
                  <div class="kpi-card orange"><div class="kpi-emoji">↩</div><div><div class="kpi-val">-{{ c.totalRefunds | currency }}</div><div class="kpi-lbl">Refunds</div></div></div>
                  <div class="kpi-card purple"><div class="kpi-emoji">📈</div><div><div class="kpi-val">{{ c.netSales | currency }}</div><div class="kpi-lbl">Net Sales</div></div></div>
                </section>
              }
            }

            @case ('settings') {
              <div class="grid-2">
                <section class="table-card" style="padding: 18px;">
                  <h3 style="margin: 0 0 8px;">Owner Permissions (All Granted)</h3>
                  @for (perm of permissions(); track perm) { <code class="perm-pill">✓ {{ perm }}</code> }
                </section>
                <section class="table-card" style="padding: 18px;">
                  <h3 style="margin: 0 0 8px;">Modules &amp; Outbox (Pending: {{ outbox()?.totalPending ?? 0 }})</h3>
                  @for (m of modules(); track m.path) {
                    <div style="display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid #f1f5f9;">
                      <strong>{{ m.label }}</strong>
                      <span class="status-pill" [class.active]="m.status === 'healthy'" [class.inactive]="m.status !== 'healthy'">{{ m.status }}</span>
                    </div>
                  }
                </section>
              </div>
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
  readonly users = signal<UserRow[]>([]);
  readonly roles = signal<RoleRow[]>([]);
  readonly liveProducts = signal<ProductDto[]>([]);
  readonly suppliers = signal<SupplierRow[]>([]);
  readonly purchaseOrders = signal<PurchaseOrderRow[]>([]);
  readonly balances = signal<BalanceRow[]>([]);
  readonly movements = signal<MovementRow[]>([]);
  readonly sales = signal<SaleRow[]>([]);
  readonly closing = signal<DailyClosingDto | null>(null);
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
    this.http.get<StoreRow[]>(`${API_GATEWAY_BASE_URL}/business/stores?businessId=${DEMO_BUSINESS_ID}`).subscribe({ next: (v) => this.stores.set(v) });
    this.http.get<BranchRow[]>(`${API_GATEWAY_BASE_URL}/business/branches?businessId=${DEMO_BUSINESS_ID}`).subscribe({ next: (v) => this.branches.set(v) });
    this.http.get<UserRow[]>(`${API_GATEWAY_BASE_URL}/identity/users?businessId=${DEMO_BUSINESS_ID}`).subscribe({ next: (v) => this.users.set(v) });
    this.http.get<RoleRow[]>(`${API_GATEWAY_BASE_URL}/identity/roles`).subscribe({ next: (v) => this.roles.set(v) });
    this.api.getProducts(DEMO_BUSINESS_ID).subscribe({ next: (v) => this.liveProducts.set(v) });
    this.http.get<SupplierRow[]>(`${API_GATEWAY_BASE_URL}/purchases/suppliers?businessId=${DEMO_BUSINESS_ID}`).subscribe({ next: (v) => this.suppliers.set(v) });
    this.http.get<PurchaseOrderRow[]>(`${API_GATEWAY_BASE_URL}/purchases/orders?businessId=${DEMO_BUSINESS_ID}`).subscribe({ next: (v) => this.purchaseOrders.set(v) });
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

  notify(msg: string): void {
    this.toast.set(msg);
    setTimeout(() => this.toast.set(''), 3000);
  }
}
