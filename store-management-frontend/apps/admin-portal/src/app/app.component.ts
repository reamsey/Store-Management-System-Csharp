import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { API_GATEWAY_BASE_URL, StoreApiService } from '@store/api';

type AdminNav =
  | 'dashboard'
  | 'tenants'
  | 'branches'
  | 'users'
  | 'subscriptions'
  | 'products'
  | 'monitoring'
  | 'payments'
  | 'reports'
  | 'notifications'
  | 'audit'
  | 'config'
  | 'backup'
  | 'security';

interface OutboxSummary { totalPending: number; schemas: { schema: string; pending: number }[]; }
interface SyncStatusDto { nodeId: string; mode: string; status: string; }
interface PlanRow {
  id: string;
  name: string;
  description: string;
  monthlyPrice: number;
  yearlyPrice: number;
  maxCompanies: string;
  maxBranches: string;
  maxUsers: string;
  subscribers: number;
  status: 'Active' | 'Inactive';
  popular?: boolean;
  features: { name: string; included: boolean }[];
}
interface SubscriptionRow {
  id: string;
  tenantName: string;
  plan: 'Starter' | 'Professional' | 'Enterprise';
  billingCycle: 'Monthly' | 'Yearly';
  status: 'Active' | 'Trial' | 'Expired' | 'Suspended';
  startDate: string;
  endDate: string;
  autoRenew: boolean;
  price: number;
  payments: { date: string; amount: number; currency: string; status: 'Successful' | 'Pending' | 'Failed'; txnId: string }[];
}
interface TenantRow {
  id: string;
  tenantCode: string;
  name: string;
  email: string;
  phone: string;
  plan: 'Starter' | 'Professional' | 'Enterprise';
  status: 'Active' | 'Trial' | 'Suspended';
  companies: number;
  branches: number;
  expiryDate: string;
}
interface CompanyRow { id: string; code: string; name: string; currencyCode: string; timeZone: string; isActive: boolean; }
interface StoreRow { id: string; code: string; name: string; isActive: boolean; }
interface BranchRow { id: string; code: string; name: string; syncNodeId: string; isHeadquarters: boolean; isActive: boolean; }
interface UserRow { id: string; username: string; fullName: string; email: string; roles: string[]; isActive: boolean; }
interface BalanceRow { id: string; productId: string; quantityOnHand: number; }
interface SaleRow { id: string; receiptNumber: string; totalAmount: number; status: number; completedAt: string; }
interface ModuleHealthCard { label: string; path: 'identity' | 'business' | 'products' | 'inventory' | 'purchases' | 'sales'; schema: string; status: string; }

const DEMO_BUSINESS_ID = '01a29780-7a0b-76c6-b709-60a7e3e6b127';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  styles: [`
    :host {
      --navy: #0b2147;
      --navy-hover: #133163;
      --blue: #0b67ff;
      --blue-dark: #0952cc;
      --bg: #f1f5f9;
      --surface: #ffffff;
      --border: #e2e8f0;
      --text: #0f172a;
      --muted: #64748b;
      display: block;
      font-family: 'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif;
      color: var(--text);
      background: var(--bg);
    }

    * { box-sizing: border-box; }
    .shell { display: flex; min-height: 100vh; }

    /* Navy Sidebar matching Owner Portal */
    .sidebar {
      width: 256px; flex-shrink: 0; background: var(--navy); color: #dbeafe;
      display: flex; flex-direction: column; height: 100vh; position: sticky; top: 0; overflow-y: auto;
    }
    .brand { display: flex; align-items: center; gap: 11px; padding: 16px 16px 14px; color: #fff; }
    .brand-icon {
      width: 38px; height: 38px; border-radius: 10px; background: var(--blue);
      display: grid; place-items: center; font-size: 19px; flex-shrink: 0;
    }
    .brand-title { font-size: 14px; font-weight: 800; line-height: 1.2; }
    .brand-badge {
      display: inline-block; margin-top: 3px; font-size: 10px; font-weight: 700;
      background: var(--blue); color: #fff; padding: 2px 8px; border-radius: 999px;
    }

    .nav-list { padding: 6px 10px 14px; flex: 1; }
    .nav-item {
      display: flex; align-items: center; gap: 10px; width: 100%; border: none; background: transparent;
      color: #cbd5e1; font-size: 12.5px; font-weight: 500; padding: 9px 12px; border-radius: 9px;
      cursor: pointer; text-align: left; margin-bottom: 2px; transition: background 0.15s, color 0.15s;
    }
    .nav-item:hover { background: var(--navy-hover); color: #fff; }
    .nav-item.active { background: var(--blue); color: #fff; font-weight: 600; }
    .nav-ico { width: 18px; text-align: center; font-size: 14px; }

    .sidebar-foot {
      border-top: 1px solid rgba(255,255,255,0.1); padding: 12px 14px;
      display: flex; align-items: center; gap: 10px; color: #fff;
    }
    .avatar-foot {
      width: 36px; height: 36px; border-radius: 50%; background: #e0f2fe; color: var(--navy);
      display: grid; place-items: center; font-weight: 800; font-size: 12px; flex-shrink: 0;
    }

    /* Main Column */
    .main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .topbar {
      height: 58px; background: #fff; border-bottom: 1px solid var(--border);
      display: flex; align-items: center; justify-content: space-between; padding: 0 22px; gap: 14px;
      position: sticky; top: 0; z-index: 20;
    }
    .top-right { display: flex; align-items: center; gap: 14px; font-size: 13px; color: #334155; }
    .bell { position: relative; font-size: 18px; cursor: pointer; }
    .bell-dot {
      position: absolute; top: -5px; right: -7px; background: #ef4444; color: #fff;
      font-size: 9px; font-weight: 800; border-radius: 999px; padding: 1px 5px;
    }

    .content { padding: 18px 24px 36px; }
    .crumb { font-size: 12px; color: var(--muted); margin-bottom: 10px; }
    .crumb strong { color: var(--blue); }

    .page-head {
      display: flex; justify-content: space-between; align-items: center; gap: 14px; flex-wrap: wrap;
      margin-bottom: 16px;
    }
    .head-left { display: flex; align-items: center; gap: 12px; }
    .head-icon {
      width: 44px; height: 44px; border-radius: 12px; background: #eff6ff; color: var(--blue);
      display: grid; place-items: center; font-size: 22px;
    }
    .page-title { margin: 0; font-size: 22px; font-weight: 800; letter-spacing: -0.02em; }
    .page-sub { margin: 2px 0 0; font-size: 12.5px; color: var(--muted); }

    /* Buttons */
    .btn-blue {
      border: none; background: var(--blue); color: #fff; font-size: 12.5px; font-weight: 600;
      padding: 8px 15px; border-radius: 9px; cursor: pointer; transition: background 0.15s;
    }
    .btn-blue:hover { background: var(--blue-dark); }
    .btn-outline {
      border: 1px solid var(--border); background: #fff; color: var(--text);
      font-size: 12.5px; font-weight: 600; padding: 7px 13px; border-radius: 9px; cursor: pointer;
    }
    .btn-outline:hover { background: #f8fafc; }

    /* 4 Pastel KPI Cards */
    .kpi-grid {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
      gap: 14px; margin-bottom: 16px;
    }
    .kpi-card {
      border-radius: 14px; padding: 15px 18px; display: flex; align-items: center; gap: 14px;
      border: 1px solid transparent; cursor: pointer; transition: transform 0.12s;
    }
    .kpi-card:hover { transform: translateY(-2px); }
    .kpi-card.blue { background: #e8f1ff; border-color: #bfdbfe; }
    .kpi-card.green { background: #e6f9ef; border-color: #bbf7d0; }
    .kpi-card.purple { background: #f3ecff; border-color: #ddd6fe; }
    .kpi-card.orange { background: #fff4e5; border-color: #fed7aa; }
    .kpi-emoji { font-size: 32px; line-height: 1; }
    .kpi-val { font-size: 26px; font-weight: 800; line-height: 1.05; color: #0f172a; }
    .kpi-lbl { font-size: 12.5px; color: #475569; margin-top: 2px; font-weight: 600; }
    .kpi-link { font-size: 11.5px; color: var(--blue); font-weight: 700; margin-top: 4px; display: inline-block; }

    /* Cards & Tables */
    .card {
      background: #fff; border: 1px solid var(--border); border-radius: 14px;
      box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04); overflow: hidden;
    }
    .card-pad { padding: 16px 18px; }
    .data-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
    .data-table th {
      text-align: left; padding: 10px 14px; font-size: 11px; font-weight: 700;
      color: #475569; background: #f8fafc; border-bottom: 1px solid var(--border); text-transform: uppercase;
    }
    .data-table td { padding: 10px 14px; border-bottom: 1px solid #f1f5f9; }
    .data-table tr:hover td { background: #f8fafc; }
    .num { text-align: right !important; }

    .pill {
      display: inline-flex; align-items: center; gap: 5px; font-size: 11px; font-weight: 700;
      padding: 3px 9px; border-radius: 999px;
    }
    .pill.green { background: #dcfce7; color: #15803d; }
    .pill.blue { background: #dbeafe; color: #1d4ed8; }
    .pill.orange { background: #fef3c7; color: #b45309; }
    .pill.red { background: #fee2e2; color: #b91c1c; }
    .pill.purple { background: #ede9fe; color: #6d28d9; }

    .range-btn {
      border: 1px solid var(--border); background: #fff; color: #475569;
      font-size: 11.5px; font-weight: 700; padding: 4px 10px; border-radius: 7px; cursor: pointer;
    }
    .range-btn.active { background: var(--blue); color: #fff; border-color: var(--blue); }

    .quick-tile {
      border: 1px solid var(--border); background: #f8fafc; border-radius: 12px;
      padding: 16px 10px; text-align: center; cursor: pointer; transition: background 0.15s, border-color 0.15s;
    }
    .quick-tile:hover { background: #eff6ff; border-color: #93c5fd; }

    /* Light Sidebar (White / No Color theme) */
    .sidebar.light { background: #ffffff; color: #334155; border-right: 1px solid var(--border); }
    .sidebar.light .brand { color: #0f172a; }
    .sidebar.light .nav-item { color: #475569; }
    .sidebar.light .nav-item:hover { background: #f1f5f9; color: #0f172a; }
    .sidebar.light .nav-item.active { background: var(--blue); color: #fff; }
    .sidebar.light .sidebar-foot { border-top: 1px solid var(--border); color: #0f172a; }
    .sidebar.light .sidebar-foot strong { color: #0f172a !important; }
    .sidebar.light .sidebar-foot span { color: var(--muted) !important; }

    /* Theme Swatch Picker */
    .swatch-strip {
      display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px;
      border-radius: 999px; background: #f8fafc; border: 1px solid var(--border);
    }
    .swatch-btn {
      width: 22px; height: 22px; border-radius: 50%; border: 1.5px solid #cbd5e1;
      padding: 0; cursor: pointer; position: relative; transition: transform 0.12s;
    }
    .swatch-btn:hover { transform: scale(1.12); }
    .swatch-btn.active { box-shadow: 0 0 0 2px #fff, 0 0 0 4px var(--blue); }

    .toast {
      position: fixed; bottom: 20px; right: 20px; background: #0f172a; color: #fff;
      padding: 10px 18px; border-radius: 10px; font-size: 13px; font-weight: 600;
      box-shadow: 0 10px 25px rgba(0,0,0,0.2); z-index: 999;
    }
  `],
  template: `
    <div class="shell">
      <!-- Navy Sidebar with all 14 SaaS Admin Menus -->
      <aside class="sidebar" [class.light]="selectedTheme() === 'white-light'">
        <div class="brand">
          <div class="brand-icon">🛡</div>
          <div>
            <div class="brand-title">Store Management<br />System</div>
            <span class="brand-badge">Admin Portal</span>
          </div>
        </div>

        <nav class="nav-list">
          @for (item of navItems; track item.key) {
            <button
              type="button"
              class="nav-item"
              [class.active]="activeNav() === item.key"
              (click)="activeNav.set(item.key)">
              <span class="nav-ico">{{ item.icon }}</span>
              <span>{{ item.label }}</span>
            </button>
          }
        </nav>

        <div class="sidebar-foot">
          <div class="avatar-foot">AD</div>
          <div style="font-size: 12px;">
            <strong style="display: block; color: #fff;">Admin</strong>
            <span style="color: #93c5fd; font-size: 11px;">Platform Administrator</span>
          </div>
        </div>
      </aside>

      <!-- Main Workspace -->
      <div class="main">
        <header class="topbar">
          <div style="display: flex; align-items: center; gap: 12px;">
            <button type="button" class="btn-outline" style="padding: 5px 10px;" (click)="loadAll()">↻ Refresh Live Data</button>
            <span class="pill green">● API Gateway Online</span>
          </div>
          <div class="top-right">
            <div class="swatch-strip" title="Select theme color">
              @for (t of themes; track t.key) {
                <button
                  type="button"
                  class="swatch-btn"
                  [class.active]="selectedTheme() === t.key"
                  [style.background]="'linear-gradient(135deg, ' + t.navy + ' 50%, ' + t.accent + ' 50%)'"
                  [title]="t.label"
                  (click)="applyTheme(t.key)">
                </button>
              }
            </div>
            <a href="http://localhost:4200" target="_blank" class="btn-outline" style="text-decoration: none; font-size: 12px;">Owner Portal ↗</a>
            <a href="http://localhost:4201" target="_blank" class="btn-outline" style="text-decoration: none; font-size: 12px;">POS App ↗</a>
            <div class="bell" (click)="activeNav.set('notifications')">🔔<span class="bell-dot">5</span></div>
            <span style="font-weight: 600;">🌐 English</span>
          </div>
        </header>

        <main class="content">
          <div class="crumb">⌂ Home › <strong>{{ activeNavLabel() }}</strong></div>

          @switch (activeNav()) {
            <!-- 1. MAIN DASHBOARD -->
            @case ('dashboard') {
              <div class="page-head">
                <div class="head-left">
                  <div class="head-icon">🛡</div>
                  <div>
                    <h1 class="page-title">Admin Portal</h1>
                    <p class="page-sub">System overview and management tools</p>
                  </div>
                </div>
                <span class="btn-outline">📅 Dec 22 – Dec 28, 2026</span>
              </div>

              <!-- 4 Pastel KPI Cards -->
              <section class="kpi-grid">
                <div class="kpi-card blue" (click)="activeNav.set('tenants')">
                  <div class="kpi-emoji">🏢</div>
                  <div>
                    <div class="kpi-val">{{ companies().length }}</div>
                    <div class="kpi-lbl">Companies</div>
                    <span class="kpi-link">View Details →</span>
                  </div>
                </div>
                <div class="kpi-card green" (click)="activeNav.set('branches')">
                  <div class="kpi-emoji">🏪</div>
                  <div>
                    <div class="kpi-val">{{ stores().length }}</div>
                    <div class="kpi-lbl">Stores</div>
                    <span class="kpi-link">View Details →</span>
                  </div>
                </div>
                <div class="kpi-card purple" (click)="activeNav.set('branches')">
                  <div class="kpi-emoji">🌿</div>
                  <div>
                    <div class="kpi-val">{{ branches().length }}</div>
                    <div class="kpi-lbl">Branches</div>
                    <span class="kpi-link">View Details →</span>
                  </div>
                </div>
                <div class="kpi-card orange" (click)="activeNav.set('users')">
                  <div class="kpi-emoji">👥</div>
                  <div>
                    <div class="kpi-val">{{ users().length }}</div>
                    <div class="kpi-lbl">Employees</div>
                    <span class="kpi-link">View Details →</span>
                  </div>
                </div>
              </section>

              <!-- Middle Row: System Performance + Top Activities -->
              <section style="display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(300px, 1fr); gap: 16px; margin-bottom: 16px;">
                <div class="card card-pad">
                  <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
                    <strong style="font-size: 14.5px;">📈 System Performance</strong>
                    <div style="display: flex; gap: 6px;">
                      @for (r of ['7D', '30D', '90D', '1Y']; track r) {
                        <button type="button" class="range-btn" [class.active]="perfRange() === r" (click)="perfRange.set(r)">{{ r }}</button>
                      }
                    </div>
                  </div>
                  <svg viewBox="0 0 520 170" style="width: 100%; height: 165px; display: block;">
                    <defs>
                      <linearGradient id="admPerf" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="#0b67ff" stop-opacity="0.28"/>
                        <stop offset="100%" stop-color="#0b67ff" stop-opacity="0.02"/>
                      </linearGradient>
                    </defs>
                    <line x1="30" y1="25" x2="500" y2="25" stroke="#e2e8f0" stroke-width="1"/>
                    <line x1="30" y1="65" x2="500" y2="65" stroke="#e2e8f0" stroke-width="1"/>
                    <line x1="30" y1="105" x2="500" y2="105" stroke="#e2e8f0" stroke-width="1"/>
                    <line x1="30" y1="142" x2="500" y2="142" stroke="#cbd5e1" stroke-width="1"/>
                    <path d="M 55 102 L 128 84 L 201 94 L 274 74 L 347 52 L 420 58 L 485 44 L 485 142 L 55 142 Z" fill="url(#admPerf)"/>
                    <polyline points="55,102 128,84 201,94 274,74 347,52 420,58 485,44" fill="none" stroke="#0b67ff" stroke-width="2.6"/>
                    @for (pt of perfPoints(); track pt.day) {
                      <circle [attr.cx]="pt.x" [attr.cy]="pt.y" r="4.5" fill="#0b67ff" stroke="#fff" stroke-width="1.5"/>
                      <text [attr.x]="pt.x" [attr.y]="pt.y - 10" text-anchor="middle" font-size="10.5" font-weight="700" fill="#1e293b">{{ pt.val }}</text>
                      <text [attr.x]="pt.x" y="160" text-anchor="middle" font-size="11" fill="#64748b">{{ pt.day }}</text>
                    }
                  </svg>
                </div>

                <div class="card card-pad">
                  <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
                    <strong style="font-size: 14.5px;">⚡ Top Activities</strong>
                    <button type="button" (click)="activeNav.set('audit')" style="border: none; background: none; color: var(--blue); font-size: 12px; font-weight: 700; cursor: pointer;">View All →</button>
                  </div>
                  <div style="display: grid; gap: 11px;">
                    @for (act of topActivities; track act.title) {
                      <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 12.5px;">
                        <div style="display: flex; align-items: center; gap: 10px;">
                          <span [style.background]="act.bg" style="width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; font-size: 14px; flex-shrink: 0;">{{ act.icon }}</span>
                          <span>{{ act.title }}</span>
                        </div>
                        <span style="font-size: 11px; color: var(--muted); white-space: nowrap;">{{ act.time }}</span>
                      </div>
                    }
                  </div>
                </div>
              </section>

              <!-- Bottom Row: Sales Overview + Inventory Status + Quick Actions -->
              <section style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 16px;">
                <!-- Sales Overview -->
                <div class="card card-pad">
                  <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                    <strong style="font-size: 14px;">🛒 Sales Overview</strong>
                    <button type="button" (click)="activeNav.set('reports')" style="border: none; background: none; color: var(--blue); font-size: 11.5px; font-weight: 700; cursor: pointer;">View Report →</button>
                  </div>
                  <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 12px;">
                    <div>
                      <div style="font-size: 22px; font-weight: 800;">{{ totalSalesAmount() | currency:'USD':'symbol':'1.2-2' }}</div>
                      <div style="font-size: 11.5px; color: var(--muted);">Total Sales ({{ sales().length }} orders)</div>
                    </div>
                    <span class="pill green">↑ 12.5%</span>
                  </div>
                  <div style="display: grid; grid-template-columns: repeat(7, 1fr); gap: 8px; align-items: end; height: 76px;">
                    @for (b of salesBars; track b.day) {
                      <div style="text-align: center;">
                        <div [style.height.px]="b.h" style="background: var(--blue); border-radius: 5px 5px 2px 2px; margin-bottom: 4px;"></div>
                        <div style="font-size: 10px; color: var(--muted);">{{ b.day }}</div>
                      </div>
                    }
                  </div>
                </div>

                <!-- Inventory Status Donut -->
                <div class="card card-pad">
                  <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
                    <strong style="font-size: 14px;">📦 Inventory Status</strong>
                    <button type="button" (click)="activeNav.set('products')" style="border: none; background: none; color: var(--blue); font-size: 11.5px; font-weight: 700; cursor: pointer;">View Details →</button>
                  </div>
                  <div style="display: flex; align-items: center; gap: 20px;">
                    <div
                      [style.background]="inventoryDonut()"
                      style="width: 116px; height: 116px; border-radius: 50%; display: grid; place-items: center; flex-shrink: 0;">
                      <div style="width: 72px; height: 72px; border-radius: 50%; background: #fff; display: grid; place-items: center; text-align: center; line-height: 1.1;">
                        <div>
                          <strong style="font-size: 16px; display: block;">{{ inStockPct() }}%</strong>
                          <span style="font-size: 10px; color: var(--muted);">In Stock</span>
                        </div>
                      </div>
                    </div>
                    <div style="display: grid; gap: 8px; font-size: 12.5px; width: 100%;">
                      <div style="display: flex; justify-content: space-between;"><span><span style="color:#10b981;">●</span> In Stock</span><strong>{{ inStockPct() }}%</strong></div>
                      <div style="display: flex; justify-content: space-between;"><span><span style="color:#f59e0b;">●</span> Low Stock</span><strong>{{ lowStockPct() }}%</strong></div>
                      <div style="display: flex; justify-content: space-between;"><span><span style="color:#ef4444;">●</span> Out of Stock</span><strong>{{ outStockPct() }}%</strong></div>
                    </div>
                  </div>
                </div>

                <!-- Quick Actions -->
                <div class="card card-pad">
                  <strong style="font-size: 14px; display: block; margin-bottom: 12px;">🚀 Quick Actions</strong>
                  <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
                    <div class="quick-tile" (click)="activeNav.set('users')"><div style="font-size: 24px;">👥</div><div style="font-size: 12px; font-weight: 700; margin-top: 4px; color: #1d4ed8;">Manage Users</div></div>
                    <div class="quick-tile" (click)="activeNav.set('tenants')"><div style="font-size: 24px;">🏢</div><div style="font-size: 12px; font-weight: 700; margin-top: 4px; color: #1d4ed8;">Manage Company</div></div>
                    <div class="quick-tile" (click)="activeNav.set('products')"><div style="font-size: 24px;">📦</div><div style="font-size: 12px; font-weight: 700; margin-top: 4px; color: #6d28d9;">Manage Products</div></div>
                    <div class="quick-tile" (click)="activeNav.set('config')"><div style="font-size: 24px;">⚙</div><div style="font-size: 12px; font-weight: 700; margin-top: 4px; color: #059669;">System Settings</div></div>
                  </div>
                </div>
              </section>
            }

            <!-- 2. TENANT / COMPANY MANAGEMENT -->
            @case ('tenants') {
              @if (viewingTenant(); as vt) {
                <!-- FULL TENANT DETAILS VIEW -->
                <div class="page-head">
                  <div class="head-left">
                    <div class="head-icon">🏢</div>
                    <div>
                      <h1 class="page-title">Tenant Details</h1>
                      <p class="page-sub">View and manage tenant information (scoped strictly to <code>{{ vt.tenantCode }}</code>)</p>
                    </div>
                  </div>
                  <button type="button" class="btn-blue" (click)="viewingTenant.set(null)">← Back to List</button>
                </div>

                <!-- 1. Tenant Overview Banner -->
                <section style="display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(300px, 1fr); gap: 16px; margin-bottom: 16px;">
                  <div class="card card-pad" style="display: flex; gap: 18px; align-items: center; flex-wrap: wrap;">
                    <div style="width: 84px; height: 84px; border-radius: 16px; background: #eff6ff; color: var(--blue); border: 1px solid #bfdbfe; display: grid; place-items: center; font-size: 28px; font-weight: 800; flex-shrink: 0;">
                      {{ vt.name.slice(0, 2).toUpperCase() }}
                    </div>
                    <div style="font-size: 12.5px; color: #334155; display: grid; gap: 3px;">
                      <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
                        <strong style="font-size: 20px; color: var(--text);">{{ vt.name }}</strong>
                        <span class="pill" [class.green]="vt.status === 'Active'" [class.orange]="vt.status === 'Trial'" [class.red]="vt.status === 'Suspended'">● {{ vt.status }}</span>
                      </div>
                      <div>📋 Tenant ID: <code>{{ vt.tenantCode }}</code> · Business Type: <strong>Retail</strong></div>
                      <div>✉ {{ vt.email }} · 📞 {{ vt.phone || '+855 12 345 678' }}</div>
                      <div>🌐 https://www.{{ vt.tenantCode.toLowerCase() }}.store</div>
                      <div>📍 Phnom Penh, Cambodia</div>
                    </div>
                  </div>

                  <div style="display: grid; gap: 10px;">
                    <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px;">
                      <div class="card" style="padding: 10px; text-align: center; background: #e8f1ff; border-color: #bfdbfe;"><strong style="font-size: 18px; display: block;">{{ vt.companies }}</strong><span style="font-size: 11px; color: #475569;">Companies</span></div>
                      <div class="card" style="padding: 10px; text-align: center; background: #e6f9ef; border-color: #bbf7d0;"><strong style="font-size: 18px; display: block;">{{ vt.branches }}</strong><span style="font-size: 11px; color: #475569;">Branches</span></div>
                      <div class="card" style="padding: 10px; text-align: center; background: #f3ecff; border-color: #ddd6fe;"><strong style="font-size: 18px; display: block;">{{ vt.branches * 5 }}</strong><span style="font-size: 11px; color: #475569;">Users</span></div>
                      <div class="card" style="padding: 10px; text-align: center; background: #fff4e5; border-color: #fed7aa;"><strong style="font-size: 12px; display: block;">{{ vt.expiryDate | date:'MMM d, y' }}</strong><span style="font-size: 10.5px; color: #475569;">Expiry</span></div>
                    </div>
                    <div class="card" style="padding: 12px 16px; background: #e6f9ef; border-color: #bbf7d0; display: flex; justify-content: space-between; align-items: center;">
                      <div>
                        <div style="font-size: 11px; color: #166534; font-weight: 700;">⭐ Subscription Plan</div>
                        <strong style="font-size: 18px; color: #0f172a;">{{ vt.plan }}</strong>
                      </div>
                      <div style="text-align: center;">
                        <strong style="font-size: 15px;">{{ vt.plan === 'Enterprise' ? '$129' : (vt.plan === 'Professional' ? '$49' : '$19') }} / month</strong>
                        <div style="font-size: 11px; color: #475569;">Monthly Billing</div>
                      </div>
                      <div><span class="pill green">↻ Auto Renew</span></div>
                    </div>
                  </div>
                </section>

                <!-- 5 Detail Tabs -->
                <section style="display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 16px;">
                  @for (dt of ['General Information', 'Companies & Branches', 'Subscription Details', 'Users & Permissions', 'Activity Logs']; track dt) {
                    <button
                      type="button"
                      [class]="tenantDetailTab() === dt ? 'btn-blue' : 'btn-outline'"
                      style="padding: 8px 14px; font-size: 12.5px;"
                      (click)="tenantDetailTab.set(dt)">
                      {{ dt }}
                    </button>
                  }
                </section>

                @if (tenantDetailTab() === 'General Information') {
                  <section style="display: grid; grid-template-columns: repeat(auto-fit, minmax(380px, 1fr)); gap: 16px; margin-bottom: 16px;">
                    <div class="card card-pad">
                      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                        <strong>ℹ Tenant Information</strong>
                        <button type="button" class="btn-outline" style="padding: 4px 10px; font-size: 11.5px;" (click)="openEditTenant(vt)">✎ Edit</button>
                      </div>
                      <div style="display: grid; gap: 7px; font-size: 12.5px;">
                        <div><span style="color:var(--muted); display:inline-block; width:120px;">Tenant Code:</span><code>{{ vt.tenantCode }}</code></div>
                        <div><span style="color:var(--muted); display:inline-block; width:120px;">Tenant Name:</span><strong>{{ vt.name }}</strong></div>
                        <div><span style="color:var(--muted); display:inline-block; width:120px;">Business Type:</span>Retail</div>
                        <div><span style="color:var(--muted); display:inline-block; width:120px;">Contact Email:</span>{{ vt.email }}</div>
                        <div><span style="color:var(--muted); display:inline-block; width:120px;">Contact Phone:</span>{{ vt.phone || '+855 12 345 678' }}</div>
                        <div><span style="color:var(--muted); display:inline-block; width:120px;">Address:</span>Phnom Penh, Cambodia</div>
                      </div>
                    </div>

                    <div style="display: grid; gap: 16px;">
                      <div class="card card-pad">
                        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                          <strong>👤 Owner Information</strong>
                          <button type="button" class="btn-outline" style="padding: 4px 10px; font-size: 11.5px;" (click)="openEditTenant(vt)">✎ Edit</button>
                        </div>
                        <div style="display: grid; gap: 6px; font-size: 12.5px;">
                          <div><span style="color:var(--muted); display:inline-block; width:110px;">Owner Name:</span><strong>Company Owner</strong></div>
                          <div><span style="color:var(--muted); display:inline-block; width:110px;">Email:</span>{{ vt.email }}</div>
                          <div><span style="color:var(--muted); display:inline-block; width:110px;">Phone:</span>{{ vt.phone || '+855 12 345 678' }}</div>
                        </div>
                      </div>

                      <div class="card card-pad">
                        <strong style="display:block; margin-bottom:10px;">💳 Subscription Information</strong>
                        <div style="display:grid; grid-template-columns: 1fr 1fr; gap:6px; font-size:12.5px;">
                          <div><span style="color:var(--muted);">Plan:</span> <strong>{{ vt.plan }}</strong></div>
                          <div><span style="color:var(--muted);">Status:</span> <strong>{{ vt.status }}</strong></div>
                          <div><span style="color:var(--muted);">Billing Cycle:</span> Monthly</div>
                          <div><span style="color:var(--muted);">Auto Renew:</span> Yes</div>
                          <div><span style="color:var(--muted);">Expiry Date:</span> {{ vt.expiryDate | date:'mediumDate' }}</div>
                          <div><span style="color:var(--muted);">Next Billing:</span> {{ vt.expiryDate | date:'mediumDate' }}</div>
                        </div>
                      </div>
                    </div>
                  </section>

                  <section style="display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(280px, 1fr); gap: 16px;">
                    <div class="card">
                      <div style="padding: 12px 16px; border-bottom: 1px solid var(--border); display:flex; justify-content:space-between;">
                        <strong>🕒 Recent Activities</strong>
                        <button type="button" (click)="tenantDetailTab.set('Activity Logs')" style="border:none; background:none; color:var(--blue); font-size:12px; font-weight:700; cursor:pointer;">View All →</button>
                      </div>
                      <table class="data-table">
                        <thead><tr><th>Date &amp; Time</th><th>Activity</th><th>User</th><th>IP Address</th></tr></thead>
                        <tbody>
                          <tr><td>Dec 29, 2026 09:15 AM</td><td>Tenant viewed</td><td>Admin</td><td>192.168.1.10</td></tr>
                          <tr><td>Dec 20, 2026 02:30 PM</td><td>Subscription verified ({{ vt.plan }})</td><td>Super Admin</td><td>192.168.1.10</td></tr>
                          <tr><td>Dec 15, 2026 11:20 AM</td><td>Initial company provisioned</td><td>System</td><td>127.0.0.1</td></tr>
                        </tbody>
                      </table>
                    </div>

                    <div class="card card-pad">
                      <strong style="display:block; margin-bottom:10px;">⚡ Quick Actions</strong>
                      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
                        <div class="quick-tile" style="background:#e8f1ff;" (click)="tenantDetailTab.set('Companies & Branches')"><div style="font-size:20px;">🏢</div><strong style="font-size:11.5px;">Manage Companies</strong></div>
                        <div class="quick-tile" style="background:#e6f9ef;" (click)="tenantDetailTab.set('Subscription Details')"><div style="font-size:20px;">💳</div><strong style="font-size:11.5px;">Manage Subscription</strong></div>
                        <div class="quick-tile" style="background:#f3ecff;" (click)="activeNav.set('reports')"><div style="font-size:20px;">📊</div><strong style="font-size:11.5px;">View Reports</strong></div>
                        <div class="quick-tile" style="background:#fff4e5;" (click)="toggleTenantStatus(vt)"><div style="font-size:20px;">{{ vt.status === 'Suspended' ? '↻' : '⏸' }}</div><strong style="font-size:11.5px;">{{ vt.status === 'Suspended' ? 'Reactivate' : 'Suspend Tenant' }}</strong></div>
                      </div>
                    </div>
                  </section>
                } @else if (tenantDetailTab() === 'Companies & Branches') {
                  <div class="card card-pad">
                    <strong style="display:block; margin-bottom:10px;">Companies &amp; Branches belonging to {{ vt.name }}</strong>
                    <table class="data-table"><thead><tr><th>Code</th><th>Company</th><th>Currency</th><th>Status</th></tr></thead><tbody>
                      @for (c of companies(); track c.id) { <tr><td><code>{{ c.code }}</code></td><td><strong>{{ c.name }}</strong></td><td>{{ c.currencyCode }}</td><td><span class="pill green">Active</span></td></tr> }
                    </tbody></table>
                  </div>
                } @else if (tenantDetailTab() === 'Subscription Details') {
                  <div class="card card-pad" style="font-size: 13px; display:grid; gap:8px;">
                    <strong>Subscription Details — {{ vt.plan }}</strong>
                    <div>Status: <span class="pill" [class.green]="vt.status === 'Active'" [class.orange]="vt.status === 'Trial'" [class.red]="vt.status === 'Suspended'">{{ vt.status }}</span></div>
                    <div>Expiry / Renewal Date: <strong>{{ vt.expiryDate | date:'mediumDate' }}</strong></div>
                    <div>Billing Cycle: <strong>Monthly</strong> · Auto-Renew: <strong>Enabled</strong></div>
                  </div>
                } @else if (tenantDetailTab() === 'Users & Permissions') {
                  <div class="card card-pad">
                    <strong style="display:block; margin-bottom:10px;">Tenant Users &amp; Assigned Roles</strong>
                    <table class="data-table"><thead><tr><th>Full Name</th><th>Email</th><th>Roles</th><th>Status</th></tr></thead><tbody>
                      @for (u of users(); track u.id) { <tr><td><strong>{{ u.fullName }}</strong></td><td>{{ u.email }}</td><td><span class="pill blue">{{ u.roles.join(', ') || 'Company Owner' }}</span></td><td><span class="pill green">Active</span></td></tr> }
                    </tbody></table>
                  </div>
                } @else {
                  <div class="card card-pad">
                    <strong style="display:block; margin-bottom:10px;">Activity Logs for {{ vt.tenantCode }}</strong>
                    <table class="data-table"><thead><tr><th>Date &amp; Time</th><th>Activity</th><th>Actor</th><th>IP Address</th></tr></thead><tbody>
                      <tr><td>Dec 29, 2026 09:15 AM</td><td>Tenant details inspected</td><td>Admin</td><td>192.168.1.10</td></tr>
                      <tr><td>Dec 20, 2026 02:30 PM</td><td>Subscription plan updated to {{ vt.plan }}</td><td>Super Admin</td><td>192.168.1.10</td></tr>
                      <tr><td>Dec 15, 2026 11:20 AM</td><td>Tenant created and owner invitation sent via Keycloak</td><td>System</td><td>127.0.0.1</td></tr>
                    </tbody></table>
                  </div>
                }
              } @else {
              <div class="page-head">
                <div class="head-left">
                  <div class="head-icon">🏢</div>
                  <div>
                    <h1 class="page-title">Tenant Management</h1>
                    <p class="page-sub">Manage customer tenants and their subscriptions</p>
                  </div>
                </div>
                <button type="button" class="btn-blue" (click)="openAddTenant()">+ Add Tenant</button>
              </div>

              <!-- 4 Pastel KPI Cards -->
              <section class="kpi-grid">
                <div class="kpi-card blue"><div class="kpi-emoji">👥</div><div><div class="kpi-val">{{ tenants().length }}</div><div class="kpi-lbl">Total Tenants</div></div></div>
                <div class="kpi-card green"><div class="kpi-emoji">✔</div><div><div class="kpi-val">{{ activeTenantsCount() }}</div><div class="kpi-lbl">Active Tenants</div></div></div>
                <div class="kpi-card orange"><div class="kpi-emoji">🕒</div><div><div class="kpi-val">{{ trialTenantsCount() }}</div><div class="kpi-lbl">Trial Tenants</div></div></div>
                <div class="kpi-card purple"><div class="kpi-emoji">✖</div><div><div class="kpi-val">{{ suspendedTenantsCount() }}</div><div class="kpi-lbl">Suspended Tenants</div></div></div>
              </section>

              <!-- Filter Bar -->
              <section class="card card-pad" style="display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-bottom: 16px;">
                <input
                  type="text"
                  [(ngModel)]="tenantSearch"
                  placeholder="🔍 Search tenant name, email or ID..."
                  style="flex: 1; min-width: 220px; padding: 8px 12px; border: 1px solid var(--border); border-radius: 8px; font-size: 13px;" />
                <select [(ngModel)]="tenantStatusFilter" style="padding: 8px 10px; border: 1px solid var(--border); border-radius: 8px; font-size: 13px;">
                  <option value="all">All Status</option>
                  <option value="Active">Active</option>
                  <option value="Trial">Trial</option>
                  <option value="Suspended">Suspended</option>
                </select>
                <select [(ngModel)]="tenantPlanFilter" style="padding: 8px 10px; border: 1px solid var(--border); border-radius: 8px; font-size: 13px;">
                  <option value="all">All Plans</option>
                  <option value="Starter">Starter</option>
                  <option value="Professional">Professional</option>
                  <option value="Enterprise">Enterprise</option>
                </select>
                <button type="button" class="btn-blue" (click)="notify('Showing ' + filteredTenants().length + ' tenant(s).')">Search</button>
                <button type="button" class="btn-outline" (click)="resetTenantFilters()">↻ Reset</button>
              </section>

              <!-- Tenants Table -->
              <section class="card" style="margin-bottom: 14px;">
                <div style="overflow-x: auto;">
                  <table class="data-table">
                    <thead>
                      <tr><th>#</th><th>Tenant Name</th><th>Contact Email</th><th>Subscription Plan</th><th>Status</th><th class="num">Companies</th><th class="num">Branches</th><th>Expiry Date</th><th class="num">Actions</th></tr>
                    </thead>
                    <tbody>
                      @for (t of filteredTenants(); track t.id; let i = $index) {
                        <tr>
                          <td>{{ i + 1 }}</td>
                          <td>
                            <strong>{{ t.name }}</strong>
                            <div style="font-size: 10.5px; color: var(--muted);"><code>{{ t.tenantCode }}</code></div>
                          </td>
                          <td>{{ t.email }}</td>
                          <td>
                            <span class="pill" [class.blue]="t.plan === 'Professional'" [class.purple]="t.plan === 'Enterprise'" [class.green]="t.plan === 'Starter'">
                              {{ t.plan }}
                            </span>
                          </td>
                          <td>
                            <span class="pill" [class.green]="t.status === 'Active'" [class.orange]="t.status === 'Trial'" [class.red]="t.status === 'Suspended'">
                              ● {{ t.status }}
                            </span>
                          </td>
                          <td class="num"><strong>{{ t.companies }}</strong></td>
                          <td class="num"><strong>{{ t.branches }}</strong></td>
                          <td>{{ t.expiryDate | date: 'mediumDate' }}</td>
                          <td class="num">
                            <div style="display: inline-flex; gap: 5px;">
                              <button type="button" class="btn-blue" style="padding: 4px 8px; font-size: 11px;" title="Edit" (click)="openEditTenant(t)">✎</button>
                              <button type="button" class="btn-outline" style="padding: 4px 8px; font-size: 11px;" title="View Details" (click)="viewingTenant.set(t)">👁</button>
                              <button
                                type="button"
                                [class]="t.status === 'Suspended' ? 'btn-blue' : 'btn-outline'"
                                [style.color]="t.status === 'Suspended' ? '#fff' : '#b91c1c'"
                                [style.borderColor]="t.status === 'Suspended' ? null : '#fecaca'"
                                style="padding: 4px 8px; font-size: 11px;"
                                [title]="t.status === 'Suspended' ? 'Reactivate Tenant' : 'Suspend Tenant (keeps data)'"
                                (click)="toggleTenantStatus(t)">
                                {{ t.status === 'Suspended' ? '↻' : '⏸' }}
                              </button>
                            </div>
                          </td>
                        </tr>
                      } @empty {
                        <tr><td colspan="9" style="text-align: center; color: var(--muted); padding: 20px;">No tenants match your filters.</td></tr>
                      }
                    </tbody>
                  </table>
                </div>
                <div style="padding: 10px 16px; border-top: 1px solid var(--border); display: flex; justify-content: space-between; align-items: center; font-size: 12px; color: var(--muted);">
                  <span>Showing 1 to {{ filteredTenants().length }} of {{ tenants().length }} tenants</span>
                  <button type="button" class="range-btn active">1</button>
                </div>
              </section>

              <div class="card card-pad" style="background: #eff6ff; border-color: #bfdbfe; font-size: 12.5px; color: #1e40af;">
                ℹ Manage tenants, view subscription details and control their access to the platform. Suspending a tenant preserves all company, branch, and transaction data.
              </div>
              }
            }

            <!-- 3. STORE & BRANCH MANAGEMENT -->
            @case ('branches') {
              <div class="page-head">
                <div class="head-left"><div class="head-icon">🏪</div><div><h1 class="page-title">Store and Branch Management</h1><p class="page-sub">Platform-wide stores, branches, and hybrid sync node IDs</p></div></div>
              </div>
              <div style="display: grid; gap: 16px;">
                <section class="card">
                  <div style="padding: 12px 16px; border-bottom: 1px solid var(--border);"><strong>Stores ({{ stores().length }})</strong></div>
                  <table class="data-table"><thead><tr><th>Code</th><th>Store Name</th><th>Status</th></tr></thead><tbody>
                    @for (s of stores(); track s.id) { <tr><td><code>{{ s.code }}</code></td><td><strong>{{ s.name }}</strong></td><td><span class="pill" [class.green]="s.isActive" [class.red]="!s.isActive">{{ s.isActive ? 'Active' : 'Inactive' }}</span></td></tr> }
                  </tbody></table>
                </section>
                <section class="card">
                  <div style="padding: 12px 16px; border-bottom: 1px solid var(--border);"><strong>Branches &amp; Sync Nodes ({{ branches().length }})</strong></div>
                  <table class="data-table"><thead><tr><th>Code</th><th>Branch Name</th><th>Sync Node ID</th><th>HQ</th><th>Status</th></tr></thead><tbody>
                    @for (b of branches(); track b.id) { <tr><td><code>{{ b.code }}</code></td><td><strong>{{ b.name }}</strong></td><td><code>{{ b.syncNodeId }}</code></td><td>{{ b.isHeadquarters ? 'Yes' : 'No' }}</td><td><span class="pill" [class.green]="b.isActive" [class.red]="!b.isActive">{{ b.isActive ? 'Active' : 'Inactive' }}</span></td></tr> }
                  </tbody></table>
                </section>
              </div>
            }

            <!-- 4. USER MANAGEMENT -->
            @case ('users') {
              <div class="page-head">
                <div class="head-left"><div class="head-icon">👥</div><div><h1 class="page-title">User Management</h1><p class="page-sub">Global SaaS accounts, roles, and ASP.NET Core authorization</p></div></div>
              </div>
              <section class="card">
                <table class="data-table"><thead><tr><th>Full Name</th><th>Username</th><th>Email</th><th>Roles</th><th>Status</th></tr></thead><tbody>
                  @for (u of users(); track u.id) { <tr><td><strong>{{ u.fullName }}</strong></td><td><code>{{ u.username }}</code></td><td>{{ u.email }}</td><td><span class="pill blue">{{ u.roles.join(', ') || 'Member' }}</span></td><td><span class="pill" [class.green]="u.isActive" [class.red]="!u.isActive">{{ u.isActive ? 'Active' : 'Inactive' }}</span></td></tr> }
                </tbody></table>
              </section>
            }

            <!-- 5. SUBSCRIPTION MANAGEMENT -->
            @case ('subscriptions') {
              <div class="page-head">
                <div class="head-left">
                  <div class="head-icon">{{ subViewTab() === 'plans' ? '👑' : '💳' }}</div>
                  <div>
                    <h1 class="page-title">{{ subViewTab() === 'plans' ? 'Subscription Plan Management' : 'Subscription Management' }}</h1>
                    <p class="page-sub">{{ subViewTab() === 'plans' ? 'Manage subscription plans, features and pricing' : 'Manage tenant subscriptions, plans and payments' }}</p>
                  </div>
                </div>
                <div style="display: flex; gap: 8px; align-items: center;">
                  <button type="button" [class]="subViewTab() === 'subs' ? 'btn-blue' : 'btn-outline'" (click)="subViewTab.set('subs')">Subscriptions</button>
                  <button type="button" [class]="subViewTab() === 'plans' ? 'btn-blue' : 'btn-outline'" (click)="subViewTab.set('plans')">👑 Plan Management</button>
                  @if (subViewTab() === 'subs') {
                    <button type="button" class="btn-blue" (click)="openNewSubscription()">+ New Subscription</button>
                  } @else {
                    <button type="button" class="btn-blue" (click)="openAddPlan()">+ Add New Plan</button>
                  }
                </div>
              </div>

              @if (subViewTab() === 'plans') {
                <!-- 4 Pastel Plan KPIs -->
                <section class="kpi-grid">
                  <div class="kpi-card blue"><div class="kpi-emoji">📦</div><div><div class="kpi-val">{{ plans().length }}</div><div class="kpi-lbl">Total Plans</div></div></div>
                  <div class="kpi-card green"><div class="kpi-emoji">✔</div><div><div class="kpi-val">{{ activePlansCount() }}</div><div class="kpi-lbl">Active Plans</div></div></div>
                  <div class="kpi-card orange"><div class="kpi-emoji">⏸</div><div><div class="kpi-val">{{ inactivePlansCount() }}</div><div class="kpi-lbl">Inactive Plans</div></div></div>
                  <div class="kpi-card purple"><div class="kpi-emoji">👥</div><div><div class="kpi-val">{{ totalPlanSubscribers() }}</div><div class="kpi-lbl">Total Subscribers</div></div></div>
                </section>

                <!-- 3 Tier Pricing Cards -->
                <section style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px; margin-bottom: 16px;">
                  @for (p of plans(); track p.id) {
                    <div
                      class="card"
                      (click)="selectedPlanId.set(p.id)"
                      [style.borderColor]="p.popular ? '#10b981' : (selectedPlan()?.id === p.id ? 'var(--blue)' : 'var(--border)')"
                      [style.borderWidth]="p.popular || selectedPlan()?.id === p.id ? '2px' : '1px'"
                      style="cursor: pointer; overflow: hidden;">
                      <div style="background: var(--navy); color: #fff; padding: 12px 16px; display: flex; justify-content: space-between; align-items: center;">
                        <div>
                          <strong style="font-size: 16px;">{{ p.name }}</strong>
                          @if (p.popular) { <span class="pill green" style="margin-left: 6px; font-size: 10px;">Most Popular</span> }
                        </div>
                        <span class="pill" [class.green]="p.status === 'Active'" [class.red]="p.status !== 'Active'" style="font-size: 10.5px;">● {{ p.status }}</span>
                      </div>
                      <div style="padding: 16px;">
                        <div style="margin-bottom: 10px;">
                          <strong style="font-size: 24px;">{{ p.monthlyPrice > 0 ? ('$' + p.monthlyPrice) : 'Custom' }}</strong>
                          <span style="font-size: 12px; color: var(--muted);">{{ p.monthlyPrice > 0 ? ' / month' : '' }}</span>
                        </div>
                        <div style="display: grid; gap: 5px; font-size: 12.5px; color: #334155; margin-bottom: 14px;">
                          <div>✔ {{ p.maxCompanies }}</div>
                          <div>✔ {{ p.maxBranches }}</div>
                          <div>✔ {{ p.maxUsers }}</div>
                          <div>✔ {{ p.subscribers }} active subscribers</div>
                        </div>
                        <div style="display: flex; gap: 6px;" (click)="$event.stopPropagation()">
                          <button type="button" class="btn-outline" style="flex:1; padding: 5px 8px; font-size: 11.5px;" (click)="openEditPlan(p)">✎ Edit</button>
                          <button type="button" class="btn-outline" style="flex:1; padding: 5px 8px; font-size: 11.5px;" (click)="duplicatePlan(p)">⧉ Copy</button>
                          <button type="button" class="btn-outline" style="flex:1; padding: 5px 8px; font-size: 11.5px;" (click)="togglePlanStatus(p)">{{ p.status === 'Active' ? '⏸' : '↻' }}</button>
                        </div>
                      </div>
                    </div>
                  }
                </section>

                <!-- Bottom 3-Column Details + Feature Toggles + Note -->
                @if (selectedPlan(); as sp) {
                  <section style="display: grid; grid-template-columns: minmax(260px, 1fr) minmax(300px, 1.35fr) minmax(220px, 0.8fr); gap: 16px;">
                    <div class="card card-pad">
                      <strong style="display:block; margin-bottom:10px;">⚙ Plan Details — {{ sp.name }}</strong>
                      <p style="font-size: 12.5px; color: #475569; margin: 0 0 10px;">{{ sp.description }}</p>
                      <div style="display: grid; gap: 5px; font-size: 12.5px;">
                        <div><strong>Monthly:</strong> {{ sp.monthlyPrice > 0 ? ('$' + sp.monthlyPrice) : 'Custom' }}</div>
                        <div><strong>Yearly:</strong> {{ sp.yearlyPrice > 0 ? ('$' + sp.yearlyPrice) : 'Custom' }}</div>
                        <div><strong>Limits:</strong> {{ sp.maxCompanies }} · {{ sp.maxBranches }} · {{ sp.maxUsers }}</div>
                      </div>
                    </div>

                    <div class="card card-pad">
                      <strong style="display:block; margin-bottom:10px;">📊 Plan Features (toggle to configure)</strong>
                      <div style="display: grid; gap: 8px; font-size: 12.5px;">
                        @for (f of sp.features; track f.name) {
                          <label style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                            <span>{{ f.name }}</span>
                            <input type="checkbox" [(ngModel)]="f.included" style="width: 17px; height: 17px;" />
                          </label>
                        }
                      </div>
                    </div>

                    <div class="card card-pad" style="display: flex; flex-direction: column; justify-content: space-between; gap: 10px; background: #eff6ff; border-color: #bfdbfe;">
                      <div style="font-size: 12px; color: #1e40af;">
                        <strong>ℹ Plan Policy</strong><br />
                        Deactivating a plan never cancels existing subscribers. Existing tenants keep their agreed terms until renewal.
                      </div>
                      <button type="button" class="btn-blue" (click)="notify('Saved plan configuration for ' + sp.name + '.')">💾 Save Changes</button>
                    </div>
                  </section>
                }
              } @else {

              <!-- 4 Pastel KPI Cards -->
              <section class="kpi-grid">
                <div class="kpi-card blue"><div class="kpi-emoji">👥</div><div><div class="kpi-val">{{ subscriptions().length }}</div><div class="kpi-lbl">Total Subscriptions</div></div></div>
                <div class="kpi-card green"><div class="kpi-emoji">✔</div><div><div class="kpi-val">{{ subActiveCount() }}</div><div class="kpi-lbl">Active Subscriptions</div></div></div>
                <div class="kpi-card orange"><div class="kpi-emoji">🕒</div><div><div class="kpi-val">{{ subTrialCount() }}</div><div class="kpi-lbl">Trial Subscriptions</div></div></div>
                <div class="kpi-card purple"><div class="kpi-emoji">✖</div><div><div class="kpi-val">{{ subExpiredCount() }}</div><div class="kpi-lbl">Expired / Suspended</div></div></div>
              </section>

              <!-- Filter Bar -->
              <section class="card card-pad" style="display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-bottom: 16px;">
                <input type="text" [(ngModel)]="subSearch" placeholder="🔍 Search tenant, plan or status..." style="flex: 1; min-width: 220px; padding: 8px 12px; border: 1px solid var(--border); border-radius: 8px; font-size: 13px;" />
                <select [(ngModel)]="subStatusFilter" style="padding: 8px 10px; border: 1px solid var(--border); border-radius: 8px; font-size: 13px;">
                  <option value="all">All Status</option>
                  <option value="Active">Active</option>
                  <option value="Trial">Trial</option>
                  <option value="Expired">Expired</option>
                  <option value="Suspended">Suspended</option>
                </select>
                <select [(ngModel)]="subPlanFilter" style="padding: 8px 10px; border: 1px solid var(--border); border-radius: 8px; font-size: 13px;">
                  <option value="all">All Plans</option>
                  <option value="Starter">Starter</option>
                  <option value="Professional">Professional</option>
                  <option value="Enterprise">Enterprise</option>
                </select>
                <button type="button" class="btn-blue" (click)="notify('Showing ' + filteredSubscriptions().length + ' subscription(s).')">Search</button>
                <button type="button" class="btn-outline" (click)="subSearch = ''; subStatusFilter = 'all'; subPlanFilter = 'all'">↻ Reset</button>
              </section>

              <!-- Subscriptions Table -->
              <section class="card" style="margin-bottom: 16px;">
                <div style="overflow-x: auto;">
                  <table class="data-table">
                    <thead><tr><th>#</th><th>Tenant Name</th><th>Plan</th><th>Billing Cycle</th><th>Status</th><th>Start Date</th><th>End Date</th><th>Auto Renew</th><th class="num">Price</th></tr></thead>
                    <tbody>
                      @for (sub of filteredSubscriptions(); track sub.id; let i = $index) {
                        <tr (click)="selectedSubId.set(sub.id)" [style.background]="selectedSubscription()?.id === sub.id ? '#eff6ff' : null" style="cursor: pointer;">
                          <td>{{ i + 1 }}</td>
                          <td><strong>{{ sub.tenantName }}</strong></td>
                          <td><span class="pill" [class.blue]="sub.plan === 'Professional'" [class.purple]="sub.plan === 'Enterprise'" [class.green]="sub.plan === 'Starter'">{{ sub.plan }}</span></td>
                          <td>{{ sub.billingCycle }}</td>
                          <td><span class="pill" [class.green]="sub.status === 'Active'" [class.orange]="sub.status === 'Trial'" [class.red]="sub.status === 'Expired' || sub.status === 'Suspended'">● {{ sub.status }}</span></td>
                          <td>{{ sub.startDate | date: 'mediumDate' }}</td>
                          <td>{{ sub.endDate | date: 'mediumDate' }}</td>
                          <td (click)="$event.stopPropagation()">
                            <input type="checkbox" [checked]="sub.autoRenew" (change)="toggleSubAutoRenew(sub)" style="width: 17px; height: 17px; cursor: pointer;" />
                          </td>
                          <td class="num"><strong>{{ sub.price | currency:'USD':'symbol':'1.0-0' }}</strong></td>
                        </tr>
                      } @empty {
                        <tr><td colspan="9" style="text-align: center; color: var(--muted); padding: 20px;">No subscriptions match your filters.</td></tr>
                      }
                    </tbody>
                  </table>
                </div>
              </section>

              <!-- Bottom 2-Column Details + Actions & Payment History -->
              @if (selectedSubscription(); as ss) {
                <section style="display: grid; grid-template-columns: minmax(280px, 1fr) minmax(0, 1.45fr); gap: 16px;">
                  <div class="card card-pad">
                    <strong style="display:block; margin-bottom:12px;">📋 Subscription Details</strong>
                    <div style="display: grid; grid-template-columns: 120px 1fr; gap: 14px; align-items: center;">
                      <div style="text-align: center; background: #f8fafc; border: 1px solid var(--border); border-radius: 12px; padding: 14px 8px;">
                        <div style="font-size: 30px;">👑</div>
                        <strong style="font-size: 15px; display: block;">{{ ss.plan }}</strong>
                        <div style="font-size: 12.5px; color: #475569; margin: 2px 0 6px;">\${{ ss.price }} / {{ ss.billingCycle === 'Yearly' ? 'year' : 'month' }}</div>
                        <span class="pill" [class.green]="ss.status === 'Active'" [class.orange]="ss.status === 'Trial'" [class.red]="ss.status === 'Expired' || ss.status === 'Suspended'">{{ ss.status }}</span>
                      </div>
                      <div style="display: grid; gap: 6px; font-size: 12.5px;">
                        <div><strong>Tenant:</strong> {{ ss.tenantName }}</div>
                        <div><strong>Billing Cycle:</strong> {{ ss.billingCycle }}</div>
                        <div><strong>Start Date:</strong> {{ ss.startDate | date: 'mediumDate' }}</div>
                        <div><strong>End Date:</strong> {{ ss.endDate | date: 'mediumDate' }}</div>
                        <div><strong>Auto Renew:</strong> <strong [style.color]="ss.autoRenew ? '#059669' : '#b91c1c'">{{ ss.autoRenew ? 'Enabled' : 'Disabled' }}</strong></div>
                      </div>
                    </div>
                  </div>

                  <div style="display: grid; gap: 16px;">
                    <div class="card card-pad">
                      <strong style="display:block; margin-bottom:10px;">⚡ Subscription Actions</strong>
                      <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px;">
                        <button type="button" class="quick-tile" style="background:#e8f1ff;" (click)="upgradeSubPlan(ss)"><div style="font-size:18px;">⬆</div><strong style="font-size:11px;">Upgrade Plan</strong></button>
                        <button type="button" class="quick-tile" style="background:#e6f9ef;" (click)="toggleSubCycle(ss)"><div style="font-size:18px;">📅</div><strong style="font-size:11px;">Billing Cycle</strong></button>
                        <button type="button" class="quick-tile" style="background:#f3ecff;" (click)="renewSub(ss)"><div style="font-size:18px;">↻</div><strong style="font-size:11px;">Renew</strong></button>
                        <button type="button" class="quick-tile" style="background:#fef2f2;" (click)="cancelSub(ss)"><div style="font-size:18px;">✕</div><strong style="font-size:11px; color:#b91c1c;">Suspend</strong></button>
                      </div>
                    </div>

                    <div class="card">
                      <div style="padding: 10px 16px; border-bottom: 1px solid var(--border); display:flex; justify-content:space-between;">
                        <strong>💳 Payment History</strong>
                        <span style="font-size: 11px; color: var(--muted);">Auditable records</span>
                      </div>
                      <table class="data-table">
                        <thead><tr><th>Date</th><th class="num">Amount</th><th>Currency</th><th>Status</th><th>Transaction ID</th></tr></thead>
                        <tbody>
                          @for (pay of ss.payments; track pay.txnId) {
                            <tr>
                              <td>{{ pay.date }}</td>
                              <td class="num"><strong>{{ pay.amount | currency }}</strong></td>
                              <td>{{ pay.currency }}</td>
                              <td><span class="pill" [class.green]="pay.status === 'Successful'" [class.orange]="pay.status === 'Pending'" [class.red]="pay.status === 'Failed'">{{ pay.status }}</span></td>
                              <td><code>{{ pay.txnId }}</code></td>
                            </tr>
                          }
                        </tbody>
                      </table>
                    </div>
                  </div>
                </section>
              }
              }
            }

            <!-- 7. SYSTEM MONITORING -->
            @case ('monitoring') {
              <div class="page-head">
                <div class="head-left"><div class="head-icon">📡</div><div><h1 class="page-title">System Monitoring</h1><p class="page-sub">Live health across all 6 modular services, Outbox, and Object Storage</p></div></div>
                <button type="button" class="btn-blue" (click)="loadAll()">↻ Re-check All</button>
              </div>
              <section class="kpi-grid">
                @for (m of modules(); track m.path) {
                  <div class="card card-pad" style="display:flex; justify-content:space-between; align-items:center;">
                    <div><strong>{{ m.label }}</strong><div style="font-size:11px; color:var(--muted);">schema: <code>{{ m.schema }}</code></div></div>
                    <span class="pill" [class.green]="m.status === 'healthy'" [class.red]="m.status !== 'healthy'">{{ m.status }}</span>
                  </div>
                }
              </section>
              <section class="card card-pad">
                <strong style="display:block; margin-bottom:10px;">Outbox Sync Queue (Pending: {{ outbox()?.totalPending ?? 0 }})</strong>
                <div style="display:flex; flex-wrap:wrap; gap:10px;">
                  @for (s of (outbox()?.schemas ?? []); track s.schema) {
                    <span class="pill blue">{{ s.schema }}: {{ s.pending }} pending</span>
                  }
                </div>
              </section>
            }

            <!-- 13. BACKUP & RESTORE -->
            @case ('backup') {
              <div class="page-head">
                <div class="head-left"><div class="head-icon">🗄</div><div><h1 class="page-title">Backup and Restore</h1><p class="page-sub">Full PostgreSQL snapshot downloads with SHA-256 integrity verification</p></div></div>
                <button type="button" class="btn-blue" (click)="downloadBackup()">💾 Backup Database to External Device</button>
              </div>
              <section class="card card-pad" style="display:grid; gap:10px; font-size:13px;">
                <div><strong>Last Backup:</strong> {{ lastBackupAt() }}</div>
                @if (lastBackupChecksum()) {
                  <div><strong>SHA-256 Checksum:</strong> <code>{{ lastBackupChecksum() }}</code></div>
                }
                <div><strong>CLI External Drive Script:</strong> <code>.\StoreManagementSystem\Deployment\backup-to-external.ps1 -TargetDrive "E:\StoreBackups"</code></div>
                <div><strong>Object Storage Console (SeaweedFS S3):</strong> <a href="http://localhost:9333" target="_blank">http://localhost:9333</a> · S3 API: <code>http://localhost:9000</code></div>
              </section>
            }

            <!-- 14. SECURITY SETTINGS -->
            @case ('security') {
              <div class="page-head">
                <div class="head-left"><div class="head-icon">🔒</div><div><h1 class="page-title">Security Settings</h1><p class="page-sub">Keycloak authentication policies &amp; ASP.NET Core authorization</p></div></div>
              </div>
              <section style="display:grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 16px;">
                <div class="card card-pad">
                  <span class="pill purple" style="margin-bottom: 8px;">🔑 Enforced by Keycloak</span>
                  <h3 style="margin: 4px 0 8px;">Authentication Policies</h3>
                  <p style="font-size: 13px; color: #475569; margin: 0 0 12px;">2FA (OTP), password complexity, brute-force lockout, and login session timeouts are configured and enforced inside Keycloak Realm Admin Console (<code>:8080</code>).</p>
                  <a href="http://localhost:8080" target="_blank" class="btn-blue" style="text-decoration:none; display:inline-block;">Open Keycloak Console ↗</a>
                </div>
                <div class="card card-pad">
                  <span class="pill green" style="margin-bottom: 8px;">⚙ Enforced by ASP.NET Core</span>
                  <h3 style="margin: 4px 0 8px;">Authorization &amp; Tenant Isolation</h3>
                  <p style="font-size: 13px; color: #475569; margin: 0;">Tenant (<code>BusinessId</code>), branch (<code>BranchId</code>), role, and fine-grained permission checks are enforced across all 6 modular APIs.</p>
                </div>
              </section>
            }

            <!-- Remaining SaaS Admin Views -->
            @default {
              <div class="page-head">
                <div class="head-left"><div class="head-icon">{{ activeNavIcon() }}</div><div><h1 class="page-title">{{ activeNavLabel() }}</h1><p class="page-sub">Platform administration module</p></div></div>
              </div>
              <section class="card card-pad">
                <p style="margin:0; font-size:13.5px; color:#475569;">
                  <strong>{{ activeNavLabel() }}</strong> is connected to your live SaaS platform (Companies: <strong>{{ companies().length }}</strong>, Stores: <strong>{{ stores().length }}</strong>, Branches: <strong>{{ branches().length }}</strong>, Users: <strong>{{ users().length }}</strong>).
                </p>
              </section>
            }
          }
        </main>
      </div>
    </div>

    <!-- 5-Step Add / Edit Tenant Registration Wizard -->
    @if (showTenantModal()) {
      <div (click)="showTenantModal.set(false)" style="position: fixed; inset: 0; background: rgba(15,23,42,0.5); display: grid; place-items: center; z-index: 900; padding: 16px; overflow-y: auto;">
        <div (click)="$event.stopPropagation()" class="card" style="width: 100%; max-width: 720px; overflow: hidden;">
          <!-- Wizard Header -->
          <div style="background: var(--navy); color: #fff; padding: 14px 20px; display: flex; justify-content: space-between; align-items: center;">
            <div>
              <strong style="font-size: 16px;">{{ editingTenant() ? 'Edit Tenant' : 'Add New Tenant' }}</strong>
              <div style="font-size: 11.5px; color: #cbd5e1;">Register a new customer tenant on the platform</div>
            </div>
            <button type="button" (click)="showTenantModal.set(false)" style="border:none; background:rgba(255,255,255,0.15); color:#fff; width:28px; height:28px; border-radius:6px; cursor:pointer;">✕</button>
          </div>

          <!-- 5-Step Progress Indicator -->
          <div style="display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; padding: 12px 18px; background: #f8fafc; border-bottom: 1px solid var(--border); font-size: 11px; text-align: center;">
            @for (st of ['Tenant Info', 'Owner Account', 'Subscription', 'Initial Company', 'Billing & Review']; track st; let si = $index) {
              <button
                type="button"
                (click)="tenantStep.set(si + 1)"
                style="border: none; background: transparent; cursor: pointer; padding: 4px;">
                <div
                  [style.background]="tenantStep() === si + 1 ? 'var(--blue)' : (tenantStep() > si + 1 ? '#10b981' : '#e2e8f0')"
                  [style.color]="tenantStep() >= si + 1 ? '#fff' : '#64748b'"
                  style="width: 24px; height: 24px; border-radius: 50%; margin: 0 auto 4px; display: grid; place-items: center; font-weight: 800;">
                  {{ tenantStep() > si + 1 ? '✓' : si + 1 }}
                </div>
                <strong [style.color]="tenantStep() === si + 1 ? 'var(--blue)' : '#475569'">{{ st }}</strong>
              </button>
            }
          </div>

          <!-- Wizard Step Content -->
          <div style="padding: 18px 20px; font-size: 12.5px;">
            @if (tenantStep() === 1) {
              <h4 style="margin: 0 0 12px; color: var(--navy);">1. Tenant Information</h4>
              <div style="display: grid; grid-template-columns: 2fr 1fr; gap: 10px; margin-bottom: 10px;">
                <label>Tenant Name *<input type="text" [(ngModel)]="tFormName" placeholder="ABC Retail Co., Ltd." style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:7px; margin-top:3px;" /></label>
                <label>Tenant Code *<input type="text" [(ngModel)]="tFormCode" placeholder="TNT-0009" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:7px; margin-top:3px;" /></label>
              </div>
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 10px;">
                <label>Business Type *
                  <select [(ngModel)]="tFormBizType" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:7px; margin-top:3px;">
                    <option value="Retail">Retail</option>
                    <option value="Supermarket / Mart">Supermarket / Mart</option>
                    <option value="Restaurant / Cafe">Restaurant / Cafe</option>
                    <option value="Wholesale Distribution">Wholesale Distribution</option>
                  </select>
                </label>
                <label>Website<input type="text" [(ngModel)]="tFormWebsite" placeholder="https://www.company.com" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:7px; margin-top:3px;" /></label>
              </div>
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 10px;">
                <label>Contact Email *<input type="email" [(ngModel)]="tFormEmail" placeholder="info@company.com" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:7px; margin-top:3px;" /></label>
                <label>Contact Phone *<input type="text" [(ngModel)]="tFormPhone" placeholder="+855 12 345 678" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:7px; margin-top:3px;" /></label>
              </div>
              <label>Address<input type="text" [(ngModel)]="tFormAddress" placeholder="#123 Business Street, Phnom Penh, Cambodia" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:7px; margin-top:3px;" /></label>
            } @else if (tenantStep() === 2) {
              <h4 style="margin: 0 0 12px; color: var(--navy);">2. Owner Account</h4>
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 10px;">
                <label>Owner Full Name *<input type="text" [(ngModel)]="tOwnerName" placeholder="Mr. John Smith" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:7px; margin-top:3px;" /></label>
                <label>Owner Email *<input type="email" [(ngModel)]="tOwnerEmail" placeholder="owner@company.com" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:7px; margin-top:3px;" /></label>
              </div>
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 12px;">
                <label>Owner Phone *<input type="text" [(ngModel)]="tOwnerPhone" placeholder="+855 12 345 678" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:7px; margin-top:3px;" /></label>
                <label>Login Username<input type="text" [(ngModel)]="tOwnerUsername" placeholder="owner.abcretail" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:7px; margin-top:3px;" /></label>
              </div>
              <div style="background: #eef2ff; border: 1px solid #c7d2fe; border-radius: 9px; padding: 10px 12px; color: #3730a3; font-size: 12px;">
                🔑 <strong>Secure Invitation Flow:</strong> No plaintext password is stored. Upon registration, <strong>Keycloak</strong> sends a secure one-time password-setup link directly to the owner's email.
              </div>
            } @else if (tenantStep() === 3) {
              <h4 style="margin: 0 0 12px; color: var(--navy);">3. Subscription Plan</h4>
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 10px;">
                <label>Plan *
                  <select [(ngModel)]="tFormPlan" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:7px; margin-top:3px;">
                    <option value="Starter">Starter — $19/month</option>
                    <option value="Professional">Professional — $49/month</option>
                    <option value="Enterprise">Enterprise — $129/month</option>
                  </select>
                </label>
                <label>Billing Cycle *
                  <select [(ngModel)]="tFormBillingCycle" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:7px; margin-top:3px;">
                    <option value="Monthly">Monthly</option>
                    <option value="Annual">Annual (Save 20%)</option>
                  </select>
                </label>
              </div>
              <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px; margin-bottom: 10px;">
                <label>Start Date<input type="date" [(ngModel)]="tFormStartDate" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:7px; margin-top:3px;" /></label>
                <label>Expiry Date<input type="date" [(ngModel)]="tFormExpiry" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:7px; margin-top:3px;" /></label>
                <label>Free Trial (Days)<input type="number" min="0" max="90" [(ngModel)]="tFormTrialDays" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:7px; margin-top:3px;" /></label>
              </div>
              <label style="display: flex; align-items: center; gap: 8px; cursor: pointer;">
                <input type="checkbox" [(ngModel)]="tFormAutoRenew" style="width: 17px; height: 17px;" />
                <strong>Enable Auto Renewal</strong>
              </label>
            } @else if (tenantStep() === 4) {
              <h4 style="margin: 0 0 12px; color: var(--navy);">4. Initial Company</h4>
              <div style="display: grid; grid-template-columns: 2fr 1fr; gap: 10px; margin-bottom: 10px;">
                <label>Company Name *<input type="text" [(ngModel)]="tInitCompanyName" placeholder="ABC Retail Co., Ltd." style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:7px; margin-top:3px;" /></label>
                <label>Tax Number<input type="text" [(ngModel)]="tInitTaxNo" placeholder="TAX-00123456" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:7px; margin-top:3px;" /></label>
              </div>
              <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px;">
                <label>Base Currency *
                  <select [(ngModel)]="tInitCurrency" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:7px; margin-top:3px;">
                    <option value="USD">USD - US Dollar</option>
                    <option value="KHR">KHR - Cambodian Riel</option>
                    <option value="THB">THB - Thai Baht</option>
                  </select>
                </label>
                <label>Initial Companies<input type="number" min="1" [(ngModel)]="tFormCompanies" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:7px; margin-top:3px;" /></label>
                <label>Initial Branches<input type="number" min="1" [(ngModel)]="tFormBranches" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:7px; margin-top:3px;" /></label>
              </div>
            } @else {
              <h4 style="margin: 0 0 12px; color: var(--navy);">5. Billing Information &amp; Account Status</h4>
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 10px;">
                <label>Billing Contact *<input type="text" [(ngModel)]="tBillingContact" placeholder="Ms. Mary Johnson" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:7px; margin-top:3px;" /></label>
                <label>Billing Email *<input type="email" [(ngModel)]="tBillingEmail" placeholder="billing@company.com" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:7px; margin-top:3px;" /></label>
              </div>
              <label style="display:block; margin-bottom:10px;">Billing Address<input type="text" [(ngModel)]="tBillingAddress" placeholder="#456 Finance Street, Phnom Penh" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:7px; margin-top:3px;" /></label>
              <div style="display: grid; grid-template-columns: 1fr 2fr; gap: 10px;">
                <label>Account Status *
                  <select [(ngModel)]="tFormStatus" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:7px; margin-top:3px;">
                    <option value="Active">Active</option>
                    <option value="Trial">Trial</option>
                    <option value="Suspended">Suspended</option>
                  </select>
                </label>
                <label>Administrative Notes<input type="text" [(ngModel)]="tFormNotes" placeholder="Welcome to our platform!" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:7px; margin-top:3px;" /></label>
              </div>
              <div style="margin-top: 12px; padding: 10px 12px; background: #f8fafc; border: 1px solid var(--border); border-radius: 9px; font-size: 12px;">
                <strong>Summary:</strong> {{ tFormName || 'New Tenant' }} (<code>{{ tFormCode }}</code>) · Plan: <strong>{{ tFormPlan }} ({{ tFormBillingCycle }})</strong> · Owner: <strong>{{ tOwnerEmail || tFormEmail }}</strong> · Company: <strong>{{ tInitCompanyName || tFormName }}</strong> ({{ tInitCurrency }})
              </div>
            }
          </div>

          <!-- Wizard Footer -->
          <div style="display: flex; justify-content: space-between; align-items: center; padding: 12px 20px; background: #f8fafc; border-top: 1px solid var(--border);">
            <button type="button" class="btn-outline" (click)="showTenantModal.set(false)">Cancel</button>
            <div style="display: flex; gap: 8px;">
              @if (tenantStep() > 1) {
                <button type="button" class="btn-outline" (click)="tenantStep.set(tenantStep() - 1)">← Previous</button>
              }
              @if (tenantStep() < 5) {
                <button type="button" class="btn-blue" (click)="tenantStep.set(tenantStep() + 1)">Next Step →</button>
              } @else {
                <button type="button" class="btn-blue" style="background: #059669;" (click)="saveTenant()">{{ editingTenant() ? '✓ Save Changes' : '✓ Register Tenant' }}</button>
              }
            </div>
          </div>
        </div>
      </div>
    }

    <!-- Full Add / Edit Subscription Plan Builder Modal -->
    @if (showPlanModal()) {
      <div (click)="showPlanModal.set(false)" style="position: fixed; inset: 0; background: rgba(15,23,42,0.5); display: grid; place-items: center; z-index: 900; padding: 16px; overflow-y: auto;">
        <div (click)="$event.stopPropagation()" class="card" style="width: 100%; max-width: 860px; max-height: 92vh; overflow-y: auto;">
          <!-- Header -->
          <div style="background: #fff; border-bottom: 1px solid var(--border); padding: 14px 20px; display: flex; justify-content: space-between; align-items: center; position: sticky; top: 0; z-index: 5;">
            <div style="display: flex; align-items: center; gap: 10px;">
              <span style="font-size: 24px;">👑</span>
              <div>
                <strong style="font-size: 16px;">{{ editingPlan() ? 'Edit Subscription Plan' : 'Add New Subscription Plan' }}</strong>
                <div style="font-size: 11.5px; color: var(--muted);">Create a subscription plan with features, pricing and limits</div>
              </div>
            </div>
            <div style="display: flex; gap: 8px;">
              <button type="button" class="btn-outline" (click)="openAddPlan()">↻ Reset</button>
              <button type="button" class="btn-blue" (click)="savePlan()">💾 Save Plan</button>
              <button type="button" class="btn-outline" (click)="showPlanModal.set(false)">✕</button>
            </div>
          </div>

          <div style="padding: 16px 20px; display: grid; gap: 14px; font-size: 12.5px;">
            <!-- 1. Plan Information + Live Preview Card -->
            <div style="display: grid; grid-template-columns: minmax(0, 1.4fr) 260px; gap: 14px;">
              <div class="card" style="overflow: hidden;">
                <div style="background: var(--navy); color: #fff; padding: 8px 14px; font-weight: 700;">ℹ 1. Plan Information</div>
                <div style="padding: 12px 14px; display: grid; gap: 9px;">
                  <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
                    <label>Plan Name *<input type="text" [(ngModel)]="plFormName" placeholder="Business Pro" style="width:100%; padding:7px 9px; border:1px solid var(--border); border-radius:7px; margin-top:3px;" /></label>
                    <label>Plan Code *<input type="text" [(ngModel)]="plFormCode" placeholder="BUS-PRO" style="width:100%; padding:7px 9px; border:1px solid var(--border); border-radius:7px; margin-top:3px;" /></label>
                  </div>
                  <label>Description<textarea rows="2" [(ngModel)]="plFormDesc" placeholder="Perfect for growing businesses with multiple stores and branches." style="width:100%; padding:7px 9px; border:1px solid var(--border); border-radius:7px; margin-top:3px; font-family:inherit;"></textarea></label>
                  <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; align-items: center;">
                    <label style="display:flex; align-items:center; gap:8px; cursor:pointer;"><input type="checkbox" [(ngModel)]="plFormActive" style="width:17px; height:17px;" /> <strong>Active Plan</strong></label>
                    <label>Display Order<input type="number" min="1" [(ngModel)]="plFormOrder" style="width:100%; padding:7px 9px; border:1px solid var(--border); border-radius:7px; margin-top:3px;" /></label>
                  </div>
                </div>
              </div>

              <!-- Live Preview Card -->
              <div class="card" style="padding: 14px; background: linear-gradient(135deg, #eff6ff 0%, #f0fdf4 100%); border-color: #93c5fd; text-align: center; display: flex; flex-direction: column; justify-content: space-between;">
                <div>
                  <span class="pill green" style="margin-bottom: 6px;">Recommended</span>
                  <div style="font-size: 16px; font-weight: 800; color: #0f172a;">{{ plFormName || 'New Plan' }}</div>
                  <div style="font-size: 26px; font-weight: 800; color: var(--blue); margin: 4px 0;">
                    {{ plFormMonthly > 0 ? ('$' + plFormMonthly) : 'Custom' }}<span style="font-size: 12px; color: var(--muted); font-weight: 600;">{{ plFormMonthly > 0 ? ' / month' : '' }}</span>
                  </div>
                  <div style="text-align: left; font-size: 11.5px; display: grid; gap: 4px; margin-top: 8px; color: #334155;">
                    <div>✔ {{ plFormCompanies }}</div>
                    <div>✔ {{ plFormBranches }}</div>
                    <div>✔ {{ plFormUsers }}</div>
                    @if (plFeatReporting) { <div>✔ Advanced Reports</div> }
                    @if (plFeatSupport) { <div>✔ Priority Support</div> }
                  </div>
                </div>
                <span class="btn-blue" style="margin-top: 10px; font-size: 11.5px; padding: 6px 10px;">Live Preview</span>
              </div>
            </div>

            <!-- 2. Pricing & Billing -->
            <div class="card" style="overflow: hidden;">
              <div style="background: var(--navy); color: #fff; padding: 8px 14px; font-weight: 700;">💰 2. Pricing &amp; Billing</div>
              <div style="padding: 12px 14px; display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; align-items: end;">
                <label>Monthly Price (USD) *<input type="number" min="0" [(ngModel)]="plFormMonthly" style="width:100%; padding:7px 9px; border:1px solid var(--border); border-radius:7px; margin-top:3px;" /></label>
                <label>Yearly Price (USD)<input type="number" min="0" [(ngModel)]="plFormYearly" style="width:100%; padding:7px 9px; border:1px solid var(--border); border-radius:7px; margin-top:3px;" /></label>
                <label>Trial Period (days)<input type="number" min="0" [(ngModel)]="plFormTrialDays" style="width:100%; padding:7px 9px; border:1px solid var(--border); border-radius:7px; margin-top:3px;" /></label>
                <label>Grace Period (days)<input type="number" min="0" [(ngModel)]="plFormGraceDays" style="width:100%; padding:7px 9px; border:1px solid var(--border); border-radius:7px; margin-top:3px;" /></label>
                <label style="display:flex; align-items:center; gap:6px; padding-bottom:8px; cursor:pointer;"><input type="checkbox" [(ngModel)]="plFormAutoRenew" style="width:16px; height:16px;" /> <strong>Auto Renewal</strong></label>
              </div>
            </div>

            <!-- 3. Features & Limits -->
            <div class="card" style="overflow: hidden;">
              <div style="background: var(--navy); color: #fff; padding: 8px 14px; font-weight: 700;">⚙ 3. Features &amp; Limits</div>
              <table class="data-table">
                <thead><tr><th>Feature</th><th>Included</th><th>Limit</th><th>Notes</th></tr></thead>
                <tbody>
                  <tr><td><strong>Multi-Company Support</strong></td><td><input type="checkbox" [(ngModel)]="plFeatCompany" style="width:16px; height:16px;" /></td><td><input type="text" [(ngModel)]="plFormCompanies" style="padding:4px 7px; border:1px solid var(--border); border-radius:6px; width:130px;" /></td><td style="color:var(--muted);">Manage multiple legal companies</td></tr>
                  <tr><td><strong>Multi-Branch Management</strong></td><td><input type="checkbox" [(ngModel)]="plFeatBranch" style="width:16px; height:16px;" /></td><td><input type="text" [(ngModel)]="plFormBranches" style="padding:4px 7px; border:1px solid var(--border); border-radius:6px; width:130px;" /></td><td style="color:var(--muted);">Per company</td></tr>
                  <tr><td><strong>Users Allowed</strong></td><td><input type="checkbox" checked disabled style="width:16px; height:16px;" /></td><td><input type="text" [(ngModel)]="plFormUsers" style="padding:4px 7px; border:1px solid var(--border); border-radius:6px; width:130px;" /></td><td style="color:var(--muted);">Active staff seats</td></tr>
                  <tr><td><strong>Advanced Reporting</strong></td><td><input type="checkbox" [(ngModel)]="plFeatReporting" style="width:16px; height:16px;" /></td><td>Included</td><td style="color:var(--muted);">Sales, inventory &amp; financial reports</td></tr>
                  <tr><td><strong>API Access</strong></td><td><input type="checkbox" [(ngModel)]="plFeatApi" style="width:16px; height:16px;" /></td><td>Included</td><td style="color:var(--muted);">Integrate with external systems</td></tr>
                  <tr><td><strong>Offline Branch Support</strong></td><td><input type="checkbox" [(ngModel)]="plFeatOffline" style="width:16px; height:16px;" /></td><td>Included</td><td style="color:var(--muted);">Hybrid POS offline sync queue</td></tr>
                  <tr><td><strong>Priority Support</strong></td><td><input type="checkbox" [(ngModel)]="plFeatSupport" style="width:16px; height:16px;" /></td><td>Included</td><td style="color:var(--muted);">24/7 priority support</td></tr>
                </tbody>
              </table>
            </div>

            <div style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 9px; padding: 10px 14px; font-size: 12px; color: #1e40af;">
              ℹ After saving, this plan will be available for new subscriptions and plan upgrades. Existing subscribers keep their agreed terms.
            </div>
          </div>
        </div>
      </div>
    }

    <!-- New Subscription Modal -->
    @if (showSubModal()) {
      <div (click)="showSubModal.set(false)" style="position: fixed; inset: 0; background: rgba(15,23,42,0.45); display: grid; place-items: center; z-index: 900; padding: 16px;">
        <div (click)="$event.stopPropagation()" class="card card-pad" style="width: 100%; max-width: 440px;">
          <h3 style="margin: 0 0 12px;">Create Subscription</h3>
          <div style="display: grid; gap: 10px; font-size: 12.5px;">
            <label>Tenant *
              <select [(ngModel)]="subFormTenant" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:7px; margin-top:3px;">
                @for (t of tenants(); track t.id) { <option [value]="t.name">{{ t.name }}</option> }
              </select>
            </label>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
              <label>Plan
                <select [(ngModel)]="subFormPlan" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:7px; margin-top:3px;">
                  <option value="Starter">Starter ($19/mo)</option>
                  <option value="Professional">Professional ($49/mo)</option>
                  <option value="Enterprise">Enterprise ($129/mo)</option>
                </select>
              </label>
              <label>Billing Cycle
                <select [(ngModel)]="subFormCycle" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:7px; margin-top:3px;">
                  <option value="Monthly">Monthly</option>
                  <option value="Yearly">Yearly</option>
                </select>
              </label>
            </div>
            <label style="display: flex; align-items: center; gap: 8px;"><input type="checkbox" [(ngModel)]="subFormAutoRenew" /> Enable Auto-Renewal</label>
          </div>
          <div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 14px;">
            <button type="button" class="btn-outline" (click)="showSubModal.set(false)">Cancel</button>
            <button type="button" class="btn-blue" (click)="saveNewSubscription()">Create Subscription</button>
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

  readonly navItems: { key: AdminNav; label: string; icon: string }[] = [
    { key: 'dashboard', label: 'Dashboard', icon: '⌂' },
    { key: 'tenants', label: 'Tenant / Company Management', icon: '🏢' },
    { key: 'branches', label: 'Store and Branch Management', icon: '🏪' },
    { key: 'users', label: 'User Management', icon: '👥' },
    { key: 'subscriptions', label: 'Subscription Management', icon: '💳' },
    { key: 'products', label: 'Product Management', icon: '📦' },
    { key: 'monitoring', label: 'System Monitoring', icon: '📡' },
    { key: 'payments', label: 'Payment Management', icon: '💲' },
    { key: 'reports', label: 'Reports and Analytics', icon: '📊' },
    { key: 'notifications', label: 'Notification Management', icon: '🔔' },
    { key: 'audit', label: 'Audit Logs', icon: '📋' },
    { key: 'config', label: 'System Configuration', icon: '⚙' },
    { key: 'backup', label: 'Backup and Restore', icon: '🗄' },
    { key: 'security', label: 'Security Settings', icon: '🔒' },
  ];

  readonly activeNav = signal<AdminNav>('dashboard');
  readonly perfRange = signal('7D');
  readonly toast = signal('');

  readonly themes = [
    { key: 'navy-blue', label: 'Navy Blue', navy: '#0b1b3a', navyHover: '#132852', accent: '#1a73e8', accentDark: '#1558b0' },
    { key: 'white-light', label: 'White (No Color)', navy: '#ffffff', navyHover: '#f1f5f9', accent: '#1a73e8', accentDark: '#1558b0' },
    { key: 'forest-green', label: 'Forest Green', navy: '#0f2d21', navyHover: '#164231', accent: '#16a34a', accentDark: '#15803d' },
    { key: 'indigo-slate', label: 'Indigo Slate', navy: '#0e1326', navyHover: '#1a2140', accent: '#6366f1', accentDark: '#4f46e5' },
    { key: 'coral-warm', label: 'Coral Warm', navy: '#2c1810', navyHover: '#432519', accent: '#ff6634', accentDark: '#e85120' },
    { key: 'charcoal-teal', label: 'Charcoal Teal', navy: '#0f262c', navyHover: '#173b44', accent: '#0d9488', accentDark: '#0f766e' },
  ];
  readonly selectedTheme = signal('navy-blue');

  applyTheme(key: string): void {
    const t = this.themes.find((x) => x.key === key) ?? this.themes[0];
    this.selectedTheme.set(t.key);
    localStorage.setItem('admin_portal_theme', t.key);
    const root = document.documentElement;
    root.style.setProperty('--navy', t.navy);
    root.style.setProperty('--navy-hover', t.navyHover);
    root.style.setProperty('--blue', t.accent);
    root.style.setProperty('--blue-dark', t.accentDark);
    const host = document.querySelector('app-root') as HTMLElement | null;
    if (host) {
      host.style.setProperty('--navy', t.navy);
      host.style.setProperty('--navy-hover', t.navyHover);
      host.style.setProperty('--blue', t.accent);
      host.style.setProperty('--blue-dark', t.accentDark);
    }
  }

  readonly companies = signal<CompanyRow[]>([]);

  // Subscription Management UI state
  readonly subViewTab = signal<'subs' | 'plans'>('subs');
  readonly selectedPlanId = signal('pl-2');
  readonly showPlanModal = signal(false);
  readonly editingPlan = signal<PlanRow | null>(null);
  plFormName = ''; plFormCode = 'BUS-PRO'; plFormDesc = ''; plFormMonthly = 79; plFormYearly = 799;
  plFormCompanies = 'Up to 5 Companies'; plFormBranches = 'Up to 20 Branches'; plFormUsers = 'Up to 100 Users';
  plFormActive = true; plFormOrder = 2; plFormTrialDays = 14; plFormGraceDays = 7; plFormAutoRenew = true;
  plFeatCompany = true; plFeatBranch = true; plFeatReporting = true; plFeatApi = true; plFeatOffline = true; plFeatSupport = true;

  readonly plans = signal<PlanRow[]>([
    {
      id: 'pl-1', name: 'Starter', description: 'Essential POS and inventory tools for small retail shops.',
      monthlyPrice: 19, yearlyPrice: 190, maxCompanies: '1 Company', maxBranches: '2 Branches', maxUsers: '5 Users',
      subscribers: 48, status: 'Active',
      features: [
        { name: 'Multi-Company Support', included: false },
        { name: 'Multi-Branch Management', included: true },
        { name: 'Advanced Reporting', included: false },
        { name: 'API Access', included: false },
        { name: 'Priority Support', included: false },
      ],
    },
    {
      id: 'pl-2', name: 'Professional', description: 'Ideal for growing businesses with multiple stores and branches.',
      monthlyPrice: 49, yearlyPrice: 490, maxCompanies: '3 Companies', maxBranches: '10 Branches', maxUsers: '25 Users',
      subscribers: 162, status: 'Active', popular: true,
      features: [
        { name: 'Multi-Company Support', included: true },
        { name: 'Multi-Branch Management', included: true },
        { name: 'Advanced Reporting', included: true },
        { name: 'API Access', included: true },
        { name: 'Priority Support', included: true },
      ],
    },
    {
      id: 'pl-3', name: 'Enterprise', description: 'Unlimited scale with custom SLA, dedicated support, and hybrid sync.',
      monthlyPrice: 0, yearlyPrice: 0, maxCompanies: 'Unlimited Companies', maxBranches: 'Unlimited Branches', maxUsers: 'Unlimited Users',
      subscribers: 35, status: 'Inactive',
      features: [
        { name: 'Multi-Company Support', included: true },
        { name: 'Multi-Branch Management', included: true },
        { name: 'Advanced Reporting', included: true },
        { name: 'API Access', included: true },
        { name: 'Priority Support', included: true },
      ],
    },
  ]);

  readonly selectedPlan = computed(() => this.plans().find((p) => p.id === this.selectedPlanId()) ?? this.plans()[0] ?? null);
  readonly activePlansCount = computed(() => this.plans().filter((p) => p.status === 'Active').length);
  readonly inactivePlansCount = computed(() => this.plans().filter((p) => p.status !== 'Active').length);
  readonly totalPlanSubscribers = computed(() => this.plans().reduce((acc, p) => acc + p.subscribers, 0));

  openAddPlan(): void {
    this.editingPlan.set(null);
    this.plFormName = ''; this.plFormDesc = ''; this.plFormMonthly = 29; this.plFormYearly = 290;
    this.plFormCompanies = '2 Companies'; this.plFormBranches = '5 Branches'; this.plFormUsers = '15 Users';
    this.showPlanModal.set(true);
  }

  openEditPlan(p: PlanRow): void {
    this.editingPlan.set(p);
    this.plFormName = p.name; this.plFormDesc = p.description; this.plFormMonthly = p.monthlyPrice; this.plFormYearly = p.yearlyPrice;
    this.plFormCompanies = p.maxCompanies; this.plFormBranches = p.maxBranches; this.plFormUsers = p.maxUsers;
    this.showPlanModal.set(true);
  }

  savePlan(): void {
    if (!this.plFormName.trim()) { this.notify('Plan Name is required.'); return; }
    const existing = this.editingPlan();
    if (existing) {
      this.plans.update((list) => list.map((p) => p.id === existing.id ? {
        ...p, name: this.plFormName.trim(), description: this.plFormDesc.trim(),
        monthlyPrice: Number(this.plFormMonthly) || 0, yearlyPrice: Number(this.plFormYearly) || 0,
        maxCompanies: this.plFormCompanies, maxBranches: this.plFormBranches, maxUsers: this.plFormUsers,
      } : p));
      this.showPlanModal.set(false);
      this.notify(`Updated plan "${this.plFormName.trim()}". Existing subscribers retain agreed terms.`);
      return;
    }
    const created: PlanRow = {
      id: `pl-${Date.now()}`, name: this.plFormName.trim(), description: this.plFormDesc.trim(),
      monthlyPrice: Number(this.plFormMonthly) || 0, yearlyPrice: Number(this.plFormYearly) || 0,
      maxCompanies: this.plFormCompanies, maxBranches: this.plFormBranches, maxUsers: this.plFormUsers,
      subscribers: 0, status: 'Active',
      features: [
        { name: 'Multi-Company Support', included: true },
        { name: 'Multi-Branch Management', included: true },
        { name: 'Advanced Reporting', included: false },
        { name: 'API Access', included: false },
        { name: 'Priority Support', included: false },
      ],
    };
    this.plans.update((list) => [...list, created]);
    this.selectedPlanId.set(created.id);
    this.showPlanModal.set(false);
    this.notify(`Created new plan "${created.name}".`);
  }

  duplicatePlan(p: PlanRow): void {
    const copy: PlanRow = { ...p, id: `pl-${Date.now()}`, name: `${p.name} (Copy)`, popular: false, subscribers: 0, features: p.features.map((f) => ({ ...f })) };
    this.plans.update((list) => [...list, copy]);
    this.selectedPlanId.set(copy.id);
    this.notify(`Duplicated plan "${p.name}".`);
  }

  togglePlanStatus(p: PlanRow): void {
    const next: PlanRow['status'] = p.status === 'Active' ? 'Inactive' : 'Active';
    this.plans.update((list) => list.map((x) => (x.id === p.id ? { ...x, status: next } : x)));
    this.notify(`Plan "${p.name}" is now ${next}. Existing subscribers are unaffected.`);
  }

  subSearch = '';
  subStatusFilter = 'all';
  subPlanFilter = 'all';
  readonly selectedSubId = signal('sub-1');
  readonly showSubModal = signal(false);
  subFormTenant = 'ABC Retail Co., Ltd.';
  subFormPlan: SubscriptionRow['plan'] = 'Professional';
  subFormCycle: SubscriptionRow['billingCycle'] = 'Monthly';
  subFormAutoRenew = true;

  readonly subscriptions = signal<SubscriptionRow[]>([
    { id: 'sub-1', tenantName: 'ABC Retail Co., Ltd.', plan: 'Professional', billingCycle: 'Monthly', status: 'Active', startDate: '2026-12-01', endDate: '2026-12-31', autoRenew: true, price: 49, payments: [{ date: 'Dec 01, 2026', amount: 49, currency: 'USD', status: 'Successful', txnId: 'TXN-20261201-001' }] },
    { id: 'sub-2', tenantName: 'Global Market Co., Ltd.', plan: 'Enterprise', billingCycle: 'Yearly', status: 'Active', startDate: '2026-01-15', endDate: '2027-01-15', autoRenew: true, price: 1290, payments: [{ date: 'Jan 15, 2026', amount: 1290, currency: 'USD', status: 'Successful', txnId: 'TXN-20260115-008' }] },
    { id: 'sub-3', tenantName: 'Lucky Store Group', plan: 'Starter', billingCycle: 'Monthly', status: 'Active', startDate: '2026-12-05', endDate: '2027-01-04', autoRenew: true, price: 19, payments: [{ date: 'Dec 05, 2026', amount: 19, currency: 'USD', status: 'Successful', txnId: 'TXN-20261205-014' }] },
    { id: 'sub-4', tenantName: 'Premium Trading Co.', plan: 'Professional', billingCycle: 'Monthly', status: 'Trial', startDate: '2026-11-28', endDate: '2026-12-28', autoRenew: false, price: 49, payments: [{ date: 'Nov 28, 2026', amount: 0, currency: 'USD', status: 'Successful', txnId: 'TRL-20261128-002' }] },
    { id: 'sub-5', tenantName: 'Green Life Co., Ltd.', plan: 'Enterprise', billingCycle: 'Yearly', status: 'Expired', startDate: '2025-11-25', endDate: '2026-11-24', autoRenew: false, price: 1290, payments: [{ date: 'Nov 25, 2025', amount: 1290, currency: 'USD', status: 'Successful', txnId: 'TXN-20251125-091' }] },
  ]);

  readonly filteredSubscriptions = computed(() => {
    const q = this.subSearch.trim().toLowerCase();
    return this.subscriptions().filter((s) => {
      if (this.subStatusFilter !== 'all' && s.status !== this.subStatusFilter) return false;
      if (this.subPlanFilter !== 'all' && s.plan !== this.subPlanFilter) return false;
      if (!q) return true;
      return `${s.tenantName} ${s.plan} ${s.status}`.toLowerCase().includes(q);
    });
  });

  readonly selectedSubscription = computed(() =>
    this.filteredSubscriptions().find((s) => s.id === this.selectedSubId()) ?? this.filteredSubscriptions()[0] ?? null
  );
  readonly subActiveCount = computed(() => this.subscriptions().filter((s) => s.status === 'Active').length);
  readonly subTrialCount = computed(() => this.subscriptions().filter((s) => s.status === 'Trial').length);
  readonly subExpiredCount = computed(() => this.subscriptions().filter((s) => s.status === 'Expired' || s.status === 'Suspended').length);

  openNewSubscription(): void {
    this.subFormTenant = this.tenants()[0]?.name ?? 'ABC Retail Co., Ltd.';
    this.subFormPlan = 'Professional';
    this.subFormCycle = 'Monthly';
    this.subFormAutoRenew = true;
    this.showSubModal.set(true);
  }

  saveNewSubscription(): void {
    const basePrice = this.subFormPlan === 'Enterprise' ? 129 : (this.subFormPlan === 'Professional' ? 49 : 19);
    const price = this.subFormCycle === 'Yearly' ? basePrice * 10 : basePrice;
    const created: SubscriptionRow = {
      id: `sub-${Date.now()}`,
      tenantName: this.subFormTenant,
      plan: this.subFormPlan,
      billingCycle: this.subFormCycle,
      status: 'Active',
      startDate: '2026-12-29',
      endDate: this.subFormCycle === 'Yearly' ? '2027-12-29' : '2027-01-29',
      autoRenew: this.subFormAutoRenew,
      price,
      payments: [{ date: 'Dec 29, 2026', amount: price, currency: 'USD', status: 'Successful', txnId: `TXN-${Date.now().toString().slice(-8)}` }],
    };
    this.subscriptions.update((list) => [created, ...list]);
    this.selectedSubId.set(created.id);
    this.showSubModal.set(false);
    this.notify(`Created ${created.plan} subscription for ${created.tenantName}.`);
  }

  toggleSubAutoRenew(sub: SubscriptionRow): void {
    this.subscriptions.update((list) => list.map((s) => (s.id === sub.id ? { ...s, autoRenew: !s.autoRenew } : s)));
    this.notify(`Auto-renew ${!sub.autoRenew ? 'enabled' : 'disabled'} for ${sub.tenantName}.`);
  }

  upgradeSubPlan(sub: SubscriptionRow): void {
    const next: SubscriptionRow['plan'] = sub.plan === 'Starter' ? 'Professional' : 'Enterprise';
    const price = (next === 'Enterprise' ? 129 : 49) * (sub.billingCycle === 'Yearly' ? 10 : 1);
    this.subscriptions.update((list) => list.map((s) => (s.id === sub.id ? { ...s, plan: next, price } : s)));
    this.notify(`Upgraded ${sub.tenantName} to ${next} plan.`);
  }

  toggleSubCycle(sub: SubscriptionRow): void {
    const next: SubscriptionRow['billingCycle'] = sub.billingCycle === 'Monthly' ? 'Yearly' : 'Monthly';
    const base = sub.plan === 'Enterprise' ? 129 : (sub.plan === 'Professional' ? 49 : 19);
    this.subscriptions.update((list) => list.map((s) => (s.id === sub.id ? { ...s, billingCycle: next, price: next === 'Yearly' ? base * 10 : base } : s)));
    this.notify(`Switched ${sub.tenantName} to ${next} billing.`);
  }

  renewSub(sub: SubscriptionRow): void {
    const txn = { date: 'Dec 29, 2026', amount: sub.price, currency: 'USD', status: 'Successful' as const, txnId: `TXN-${Date.now().toString().slice(-8)}` };
    this.subscriptions.update((list) => list.map((s) => (s.id === sub.id ? { ...s, status: 'Active', endDate: '2027-12-29', payments: [txn, ...s.payments] } : s)));
    this.notify(`Renewed subscription for ${sub.tenantName} (${txn.txnId}).`);
  }

  cancelSub(sub: SubscriptionRow): void {
    this.subscriptions.update((list) => list.map((s) => (s.id === sub.id ? { ...s, status: 'Suspended', autoRenew: false } : s)));
    this.notify(`Suspended subscription for ${sub.tenantName}. Data preserved.`);
  }

  // Tenant Management UI state
  tenantSearch = '';
  tenantStatusFilter = 'all';
  tenantPlanFilter = 'all';
  readonly showTenantModal = signal(false);
  readonly tenantStep = signal(1);
  readonly editingTenant = signal<TenantRow | null>(null);
  readonly viewingTenant = signal<TenantRow | null>(null);
  readonly tenantDetailTab = signal<string>('General Information');
  tFormCode = ''; tFormName = ''; tFormEmail = ''; tFormPhone = '+855 ';
  tFormBizType = 'Retail'; tFormWebsite = ''; tFormAddress = '';
  tOwnerName = ''; tOwnerEmail = ''; tOwnerPhone = '+855 '; tOwnerUsername = '';
  tFormPlan: TenantRow['plan'] = 'Professional';
  tFormBillingCycle = 'Monthly'; tFormStartDate = '2026-12-29'; tFormTrialDays = 14; tFormAutoRenew = true;
  tInitCompanyName = ''; tInitTaxNo = ''; tInitCurrency = 'USD';
  tBillingContact = ''; tBillingEmail = ''; tBillingAddress = ''; tFormNotes = '';
  tFormStatus: TenantRow['status'] = 'Active';
  tFormCompanies = 1; tFormBranches = 1; tFormExpiry = '2027-12-31';

  readonly tenants = signal<TenantRow[]>([
    { id: 'tn-1', tenantCode: 'TNT-0001', name: 'ABC Retail Co., Ltd.', email: 'info@abcretail.com', phone: '+855 12 345 678', plan: 'Professional', status: 'Active', companies: 2, branches: 5, expiryDate: '2026-12-31' },
    { id: 'tn-2', tenantCode: 'TNT-0002', name: 'Global Market Co., Ltd.', email: 'sales@globalmarket.com', phone: '+855 12 987 654', plan: 'Enterprise', status: 'Active', companies: 3, branches: 8, expiryDate: '2027-01-15' },
    { id: 'tn-3', tenantCode: 'TNT-0003', name: 'Lucky Store Group', email: 'contact@luckystore.com', phone: '+855 17 654 321', plan: 'Professional', status: 'Active', companies: 1, branches: 3, expiryDate: '2027-03-20' },
    { id: 'tn-4', tenantCode: 'TNT-0004', name: 'Premium Trading Co.', email: 'admin@premiumtrading.com', phone: '+855 15 111 222', plan: 'Starter', status: 'Trial', companies: 1, branches: 2, expiryDate: '2027-01-10' },
    { id: 'tn-5', tenantCode: 'TNT-0005', name: 'Green Life Co., Ltd.', email: 'info@greenlife.com', phone: '+855 18 333 444', plan: 'Professional', status: 'Active', companies: 2, branches: 6, expiryDate: '2027-06-28' },
    { id: 'tn-6', tenantCode: 'TNT-0006', name: 'Mega Store Co., Ltd.', email: 'support@megastore.com', phone: '+855 98 765 432', plan: 'Enterprise', status: 'Suspended', companies: 4, branches: 10, expiryDate: '2026-12-10' },
    { id: 'tn-7', tenantCode: 'TNT-0007', name: 'Smart Retail Ltd.', email: 'hello@smartretail.com', phone: '+855 96 123 456', plan: 'Starter', status: 'Active', companies: 1, branches: 1, expiryDate: '2027-01-05' },
    { id: 'tn-8', tenantCode: 'TNT-0008', name: 'Fashion World Co., Ltd.', email: 'info@fashionworld.com', phone: '+855 93 888 777', plan: 'Professional', status: 'Active', companies: 2, branches: 4, expiryDate: '2027-02-25' },
  ]);

  readonly filteredTenants = computed(() => {
    const q = this.tenantSearch.trim().toLowerCase();
    return this.tenants().filter((t) => {
      if (this.tenantStatusFilter !== 'all' && t.status !== this.tenantStatusFilter) return false;
      if (this.tenantPlanFilter !== 'all' && t.plan !== this.tenantPlanFilter) return false;
      if (!q) return true;
      return `${t.name} ${t.email} ${t.tenantCode}`.toLowerCase().includes(q);
    });
  });

  readonly activeTenantsCount = computed(() => this.tenants().filter((t) => t.status === 'Active').length);
  readonly trialTenantsCount = computed(() => this.tenants().filter((t) => t.status === 'Trial').length);
  readonly suspendedTenantsCount = computed(() => this.tenants().filter((t) => t.status === 'Suspended').length);

  resetTenantFilters(): void {
    this.tenantSearch = '';
    this.tenantStatusFilter = 'all';
    this.tenantPlanFilter = 'all';
  }

  openAddTenant(): void {
    this.editingTenant.set(null);
    this.tenantStep.set(1);
    const next = this.tenants().length + 1;
    this.tFormCode = `TNT-${String(next).padStart(4, '0')}`;
    this.tFormName = '';
    this.tFormEmail = '';
    this.tFormPhone = '+855 ';
    this.tFormBizType = 'Retail';
    this.tFormWebsite = '';
    this.tFormAddress = '';
    this.tOwnerName = '';
    this.tOwnerEmail = '';
    this.tOwnerPhone = '+855 ';
    this.tOwnerUsername = '';
    this.tFormPlan = 'Professional';
    this.tFormBillingCycle = 'Monthly';
    this.tFormStartDate = '2026-12-29';
    this.tFormTrialDays = 14;
    this.tFormAutoRenew = true;
    this.tInitCompanyName = '';
    this.tInitTaxNo = '';
    this.tInitCurrency = 'USD';
    this.tBillingContact = '';
    this.tBillingEmail = '';
    this.tBillingAddress = '';
    this.tFormNotes = '';
    this.tFormStatus = 'Trial';
    this.tFormCompanies = 1;
    this.tFormBranches = 1;
    this.tFormExpiry = '2027-01-31';
    this.showTenantModal.set(true);
  }

  openEditTenant(t: TenantRow): void {
    this.editingTenant.set(t);
    this.tenantStep.set(1);
    this.tFormCode = t.tenantCode;
    this.tFormName = t.name;
    this.tFormEmail = t.email;
    this.tFormPhone = t.phone;
    this.tFormPlan = t.plan;
    this.tFormStatus = t.status;
    this.tFormCompanies = t.companies;
    this.tFormBranches = t.branches;
    this.tFormExpiry = t.expiryDate;
    this.showTenantModal.set(true);
  }

  saveTenant(): void {
    if (!this.tFormCode.trim() || !this.tFormName.trim() || !this.tFormEmail.trim()) {
      this.notify('Tenant ID, Name, and Contact Email are required.');
      return;
    }
    const existing = this.editingTenant();
    if (existing) {
      this.tenants.update((list) =>
        list.map((x) =>
          x.id === existing.id
            ? {
                ...x,
                tenantCode: this.tFormCode.trim().toUpperCase(),
                name: this.tFormName.trim(),
                email: this.tFormEmail.trim(),
                phone: this.tFormPhone.trim(),
                plan: this.tFormPlan,
                status: this.tFormStatus,
                companies: Number(this.tFormCompanies) || 1,
                branches: Number(this.tFormBranches) || 1,
                expiryDate: this.tFormExpiry,
              }
            : x
        )
      );
      this.showTenantModal.set(false);
      this.notify(`Updated tenant "${this.tFormName.trim()}".`);
      return;
    }
    const created: TenantRow = {
      id: `tn-${Date.now()}`,
      tenantCode: this.tFormCode.trim().toUpperCase(),
      name: this.tFormName.trim(),
      email: this.tFormEmail.trim(),
      phone: this.tFormPhone.trim(),
      plan: this.tFormPlan,
      status: this.tFormStatus,
      companies: Number(this.tFormCompanies) || 1,
      branches: Number(this.tFormBranches) || 1,
      expiryDate: this.tFormExpiry,
    };
    this.tenants.update((list) => [created, ...list]);
    this.showTenantModal.set(false);
    this.notify(`Registered new tenant "${created.name}" (${created.tenantCode}).`);
  }

  toggleTenantStatus(t: TenantRow): void {
    const next: TenantRow['status'] = t.status === 'Suspended' ? 'Active' : 'Suspended';
    this.tenants.update((list) => list.map((x) => (x.id === t.id ? { ...x, status: next } : x)));
    this.notify(`Tenant "${t.name}" is now ${next}. All tenant data is preserved.`);
  }
  readonly stores = signal<StoreRow[]>([]);
  readonly branches = signal<BranchRow[]>([]);
  readonly users = signal<UserRow[]>([]);
  readonly balances = signal<BalanceRow[]>([]);
  readonly sales = signal<SaleRow[]>([]);
  readonly outbox = signal<OutboxSummary | null>(null);
  readonly syncStatus = signal<SyncStatusDto | null>(null);
  readonly lastBackupAt = signal('Not run this session');
  readonly lastBackupChecksum = signal('');

  readonly modules = signal<ModuleHealthCard[]>([
    { label: 'Identity & Access', path: 'identity', schema: 'identity_access', status: 'checking' },
    { label: 'Business', path: 'business', schema: 'business', status: 'checking' },
    { label: 'Product', path: 'products', schema: 'product', status: 'checking' },
    { label: 'Inventory', path: 'inventory', schema: 'inventory', status: 'checking' },
    { label: 'Purchase', path: 'purchases', schema: 'purchase', status: 'checking' },
    { label: 'Sales & Payment', path: 'sales', schema: 'sales_payment', status: 'checking' },
  ]);

  readonly topActivities = [
    { icon: '🛒', bg: '#dcfce7', title: 'New sales order synced via API Gateway', time: '2 min ago' },
    { icon: '📦', bg: '#fef3c7', title: 'Stock adjustment recorded in PostgreSQL', time: '5 min ago' },
    { icon: '👤', bg: '#dbeafe', title: 'Owner portal connected (port 4200)', time: '8 min ago' },
    { icon: '🗄', bg: '#e0e7ff', title: 'SeaweedFS S3 object storage online (:9000)', time: '10 min ago' },
    { icon: '🔒', bg: '#fce7f3', title: 'Keycloak & ASP.NET Core auth boundaries active', time: '15 min ago' },
  ];

  readonly salesBars = [
    { day: 'Mon', h: 30 }, { day: 'Tue', h: 42 }, { day: 'Wed', h: 52 },
    { day: 'Thu', h: 46 }, { day: 'Fri', h: 60 }, { day: 'Sat', h: 68 }, { day: 'Sun', h: 56 },
  ];

  readonly perfPoints = computed(() => [
    { x: 55, y: 102, day: 'Mon', val: '8.5K' },
    { x: 128, y: 84, day: 'Tue', val: '11.2K' },
    { x: 201, y: 94, day: 'Wed', val: '9.8K' },
    { x: 274, y: 74, day: 'Thu', val: '12.6K' },
    { x: 347, y: 52, day: 'Fri', val: '15.4K' },
    { x: 420, y: 58, day: 'Sat', val: '14.8K' },
    { x: 485, y: 44, day: 'Sun', val: '16.1K' },
  ]);

  readonly totalSalesAmount = computed(() =>
    this.sales().filter((s) => s.status === 1).reduce((acc, s) => acc + Number(s.totalAmount || 0), 0)
  );

  readonly inStockPct = computed(() => {
    const b = this.balances();
    if (!b.length) return 100;
    return Math.round((b.filter((x) => Number(x.quantityOnHand) > 5).length / b.length) * 100);
  });
  readonly lowStockPct = computed(() => {
    const b = this.balances();
    if (!b.length) return 0;
    return Math.round((b.filter((x) => Number(x.quantityOnHand) > 0 && Number(x.quantityOnHand) <= 5).length / b.length) * 100);
  });
  readonly outStockPct = computed(() => Math.max(0, 100 - this.inStockPct() - this.lowStockPct()));
  readonly inventoryDonut = computed(() => {
    const a = this.inStockPct();
    const l = this.lowStockPct();
    return `conic-gradient(#10b981 0% ${a}%, #f59e0b ${a}% ${a + l}%, #ef4444 ${a + l}% 100%)`;
  });

  activeNavLabel(): string {
    return this.navItems.find((n) => n.key === this.activeNav())?.label ?? 'Dashboard';
  }
  activeNavIcon(): string {
    return this.navItems.find((n) => n.key === this.activeNav())?.icon ?? '⌂';
  }

  ngOnInit(): void {
    const saved = localStorage.getItem('admin_portal_theme');
    if (saved) this.applyTheme(saved);
    this.loadAll();
  }

  loadAll(): void {
    this.http.get<CompanyRow[]>(`${API_GATEWAY_BASE_URL}/business/companies`).subscribe({ next: (v) => this.companies.set(v) });
    this.http.get<StoreRow[]>(`${API_GATEWAY_BASE_URL}/business/stores?businessId=${DEMO_BUSINESS_ID}`).subscribe({ next: (v) => this.stores.set(v) });
    this.http.get<BranchRow[]>(`${API_GATEWAY_BASE_URL}/business/branches?businessId=${DEMO_BUSINESS_ID}`).subscribe({ next: (v) => this.branches.set(v) });
    this.http.get<UserRow[]>(`${API_GATEWAY_BASE_URL}/identity/users?businessId=${DEMO_BUSINESS_ID}`).subscribe({ next: (v) => this.users.set(v) });
    this.http.get<BalanceRow[]>(`${API_GATEWAY_BASE_URL}/inventory/balances`).subscribe({ next: (v) => this.balances.set(v) });
    this.http.get<SaleRow[]>(`${API_GATEWAY_BASE_URL}/sales?businessId=${DEMO_BUSINESS_ID}`).subscribe({ next: (v) => this.sales.set(v) });
    this.http.get<OutboxSummary>(`${API_GATEWAY_BASE_URL}/sync/outbox`).subscribe({ next: (v) => this.outbox.set(v) });
    this.http.get<SyncStatusDto>(`${API_GATEWAY_BASE_URL}/sync/status`).subscribe({ next: (v) => this.syncStatus.set(v) });

    this.modules().forEach((mod) => {
      this.api.getModuleHealth(mod.path).subscribe({
        next: (h) => this.modules.update((list) => list.map((m) => (m.path === mod.path ? { ...m, status: h.status } : m))),
        error: () => this.modules.update((list) => list.map((m) => (m.path === mod.path ? { ...m, status: 'offline' } : m))),
      });
    });
  }

  downloadBackup(): void {
    this.notify('Generating live database backup...');
    this.http.get(`${API_GATEWAY_BASE_URL}/system/backup/download`, { responseType: 'blob', observe: 'response' }).subscribe({
      next: (res) => {
        if (!res.body) return;
        const checksum = res.headers.get('X-Backup-Checksum-Sha256') ?? '';
        const url = URL.createObjectURL(res.body);
        const a = document.createElement('a');
        a.href = url;
        a.download = `store_management_backup_${new Date().toISOString().slice(0, 19).replace(/[:.]/g, '-')}.json`;
        a.click();
        URL.revokeObjectURL(url);
        this.lastBackupAt.set(new Date().toLocaleString());
        this.lastBackupChecksum.set(checksum);
        this.notify('Backup downloaded! Save to your external device.');
      },
      error: () => this.notify('Failed to download backup. Check Store.Api is running.'),
    });
  }

  notify(msg: string): void {
    this.toast.set(msg);
    setTimeout(() => this.toast.set(''), 3200);
  }
}
