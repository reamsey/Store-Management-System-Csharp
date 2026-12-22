import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { API_GATEWAY_BASE_URL, StoreApiService } from '@store/api';

type AdminNav =
  | 'tenants'
  | 'users'
  | 'roles'
  | 'devices'
  | 'branchServers'
  | 'sync'
  | 'audit'
  | 'config'
  | 'subscriptions';

interface RoleTableRow {
  name: string;
  description: string;
  usersCount: number;
  createdAt: string;
  status: 'Active' | 'Waiting' | 'Terminated';
  selected?: boolean;
}

interface OutboxSummary { totalPending: number; schemas: { schema: string; pending: number }[]; }
interface SyncStatusDto { nodeId: string; mode: string; status: string; }
interface CompanyRow { id: string; code: string; name: string; currencyCode: string; timeZone: string; isActive: boolean; }
interface BranchRow { id: string; code: string; name: string; syncNodeId: string; isHeadquarters: boolean; isActive: boolean; }
interface UserRow { id: string; username: string; fullName: string; email: string; roles: string[]; isActive: boolean; }
interface ModuleHealthCard { label: string; path: 'identity' | 'business' | 'products' | 'inventory' | 'purchases' | 'sales'; schema: string; status: string; }
interface DeviceRow { code: string; type: string; branch: string; lastSeen: string; status: 'Online' | 'Offline'; }

const DEMO_BUSINESS_ID = '01a29780-7a0b-76c6-b709-60a7e3e6b127';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  styles: [`
    .shell { display: flex; min-height: 100vh; }

    /* Dark Navy Sidebar */
    .sidebar {
      width: 244px; flex-shrink: 0; background: var(--navy); color: #cbd5e1;
      display: flex; flex-direction: column; padding: 18px 14px; height: 100vh; position: sticky; top: 0; overflow-y: auto;
    }
    .brand { display: flex; align-items: center; gap: 10px; padding: 4px 8px 22px; color: #fff; }
    .brand-icon {
      width: 30px; height: 30px; border-radius: 8px; border: 1.5px solid #475569;
      display: grid; place-items: center; font-weight: 800; font-size: 14px;
    }
    .brand-title { font-size: 16px; font-weight: 800; }

    .nav-group {
      font-size: 10px; font-weight: 700; letter-spacing: 0.08em; color: #64748b;
      padding: 12px 10px 6px; text-transform: uppercase;
    }
    .nav-item {
      display: flex; align-items: center; gap: 10px; width: 100%; border: none; background: transparent;
      color: #cbd5e1; font-size: 13px; font-weight: 500; padding: 9px 12px; border-radius: 9px;
      cursor: pointer; text-align: left; margin-bottom: 2px; transition: background 0.15s, color 0.15s;
    }
    .nav-item:hover { background: var(--navy-hover); color: #fff; }
    .nav-item.active { background: var(--indigo); color: #fff; font-weight: 600; }

    /* Main */
    .main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .topbar {
      height: 62px; background: #fff; border-bottom: 1px solid var(--border);
      display: flex; align-items: center; justify-content: space-between; padding: 0 26px; gap: 16px;
    }
    .search-wrap { position: relative; max-width: 380px; width: 100%; }
    .search-wrap input {
      width: 100%; padding: 8px 14px 8px 34px; border: 1px solid var(--border);
      border-radius: 8px; background: #f8fafc; font-size: 13px; outline: none;
    }
    .search-wrap input:focus { border-color: var(--indigo); background: #fff; }
    .search-icon { position: absolute; left: 11px; top: 50%; transform: translateY(-50%); color: #94a3b8; }
    .top-right { display: flex; align-items: center; gap: 10px; }
    .btn-ghost {
      border: 1px solid var(--border); background: #fff; color: var(--text);
      font-size: 12.5px; font-weight: 600; padding: 7px 14px; border-radius: 8px; cursor: pointer;
    }
    .btn-indigo {
      border: none; background: var(--indigo); color: #fff; font-size: 12.5px; font-weight: 600;
      padding: 8px 16px; border-radius: 8px; cursor: pointer;
    }
    .btn-indigo:hover { background: var(--indigo-dark); }

    .content { padding: 24px 26px 40px; display: flex; flex-direction: column; gap: 20px; }

    /* Header Split */
    .hero-grid { display: grid; grid-template-columns: minmax(0, 1fr) 290px; gap: 20px; align-items: start; }
    .page-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 14px; margin-bottom: 18px; }
    .page-title { margin: 0; font-size: 22px; font-weight: 800; letter-spacing: -0.02em; }
    .page-sub { margin: 4px 0 0; font-size: 13px; color: var(--muted); }
    .head-actions { display: flex; gap: 8px; }

    /* Floating Icon KPI Cards */
    .kpi-row { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
    .kpi-card {
      position: relative; background: #fff; border: 1px solid var(--border); border-radius: 14px;
      padding: 20px 18px 18px; text-align: center; box-shadow: 0 4px 16px rgba(15, 23, 42, 0.04);
    }
    .kpi-float-icon {
      position: absolute; top: -14px; left: 16px; width: 32px; height: 32px; border-radius: 50%;
      background: #fff; border: 1px solid var(--border); display: grid; place-items: center;
      font-size: 14px; box-shadow: 0 2px 6px rgba(15, 23, 42, 0.08);
    }
    .kpi-label { font-size: 11px; font-weight: 700; letter-spacing: 0.06em; color: var(--muted); text-transform: uppercase; }
    .kpi-val { font-size: 28px; font-weight: 800; margin-top: 6px; }

    /* Quick Actions */
    .quick-card {
      background: #fff; border: 1px solid var(--border); border-radius: 14px; padding: 16px;
    }
    .quick-title { font-size: 11px; font-weight: 700; letter-spacing: 0.06em; color: var(--muted); margin: 0 0 10px; }
    .quick-btn {
      display: flex; align-items: center; justify-content: space-between; width: 100%;
      border: 1px solid var(--border); background: #f8fafc; border-radius: 10px; padding: 10px 12px;
      cursor: pointer; text-align: left; margin-bottom: 8px;
    }
    .quick-btn:last-child { margin-bottom: 0; }
    .quick-btn strong { display: block; font-size: 12.5px; }
    .quick-btn span { font-size: 11px; color: var(--muted); }

    /* Table Card */
    .card {
      background: #fff; border: 1px solid var(--border); border-radius: 14px; overflow: hidden;
      box-shadow: 0 2px 10px rgba(15, 23, 42, 0.03);
    }
    .card-top {
      display: flex; justify-content: space-between; align-items: center; padding: 16px 20px;
      border-bottom: 1px solid var(--border); gap: 12px;
    }
    .card-title { margin: 0; font-size: 13px; font-weight: 800; letter-spacing: 0.04em; text-transform: uppercase; }
    .table-search {
      padding: 7px 12px; border: 1px solid var(--border); border-radius: 999px; font-size: 12.5px;
      background: #f8fafc; width: 240px; outline: none;
    }
    .data-table { width: 100%; border-collapse: collapse; }
    .data-table th {
      text-align: left; font-size: 10.5px; font-weight: 700; letter-spacing: 0.06em;
      color: #64748b; background: #fff1f2; padding: 11px 16px; border-bottom: 1px solid var(--border);
    }
    .data-table td { padding: 13px 16px; font-size: 13px; border-bottom: 1px solid #f1f5f9; }
    .data-table tr:last-child td { border-bottom: none; }

    .status-badge {
      display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px;
      font-size: 11.5px; font-weight: 600;
    }
    .status-badge.active { background: var(--green-bg); color: var(--green-text); }
    .status-badge.waiting { background: var(--amber-bg); color: var(--amber-text); }
    .status-badge.terminated { background: var(--red-bg); color: var(--red-text); }
    .dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }

    .perm-pill {
      display: inline-block; background: var(--indigo-soft); color: var(--indigo-dark);
      font-size: 11.5px; font-weight: 600; padding: 4px 8px; border-radius: 6px;
      font-family: ui-monospace, SFMono-Regular, monospace; margin: 3px;
    }
    .grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px; }
    .pad { padding: 18px 20px; }
    .toast {
      position: fixed; bottom: 20px; right: 20px; background: var(--navy); color: #fff;
      padding: 10px 16px; border-radius: 10px; font-size: 12.5px; font-weight: 600; z-index: 50;
    }

    @media (max-width: 1100px) {
      .hero-grid, .grid-2 { grid-template-columns: 1fr; }
      .kpi-row { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (max-width: 760px) {
      .sidebar { display: none; }
      .kpi-row { grid-template-columns: 1fr; }
    }
  `],
  template: `
    <div class="shell">
      <!-- Dark Navy Sidebar -->
      <aside class="sidebar">
        <div class="brand">
          <div class="brand-icon">A</div>
          <div class="brand-title">AdminOs</div>
        </div>

        <div class="nav-group">Main Menu</div>
        @for (item of mainNav; track item.key) {
          <button type="button" class="nav-item" [class.active]="activeNav() === item.key" (click)="switchNav(item.key)">
            <span>{{ item.icon }}</span>
            <span>{{ item.label }}</span>
          </button>
        }

        <div class="nav-group">Infrastructure &amp; Sync</div>
        @for (item of infraNav; track item.key) {
          <button type="button" class="nav-item" [class.active]="activeNav() === item.key" (click)="switchNav(item.key)">
            <span>{{ item.icon }}</span>
            <span>{{ item.label }}</span>
          </button>
        }

        <div class="nav-group">Configurations</div>
        @for (item of configNav; track item.key) {
          <button type="button" class="nav-item" [class.active]="activeNav() === item.key" (click)="switchNav(item.key)">
            <span>{{ item.icon }}</span>
            <span>{{ item.label }}</span>
          </button>
        }
      </aside>

      <!-- Main Area -->
      <div class="main">
        <header class="topbar">
          <div class="search-wrap">
            <span class="search-icon">🔍</span>
            <input type="text" [(ngModel)]="searchQuery" placeholder="Search globally" />
          </div>
          <div class="top-right">
            <button type="button" class="btn-ghost" (click)="switchNav('sync')">🔔</button>
            <button type="button" class="btn-ghost" (click)="loadAll()">Refresh Data</button>
          </div>
        </header>

        <main class="content">
          @switch (activeNav()) {
            @case ('roles') {
              <section class="hero-grid">
                <div>
                  <div class="page-head">
                    <div>
                      <h1 class="page-title">Roles &amp; Permissions</h1>
                      <p class="page-sub">Manage access control and user roles across the organization</p>
                    </div>
                    <div class="head-actions">
                      <button type="button" class="btn-ghost" (click)="notify('Roles exported to CSV.')">↓ Export</button>
                      <button type="button" class="btn-indigo" (click)="notify('Create Role dialog ready.')">+ Create Role</button>
                    </div>
                  </div>

                  <div class="kpi-row">
                    <div class="kpi-card">
                      <div class="kpi-float-icon">🛡</div>
                      <div class="kpi-label">Total Roles</div>
                      <div class="kpi-val">{{ roleRows().length }}</div>
                    </div>
                    <div class="kpi-card">
                      <div class="kpi-float-icon">👥</div>
                      <div class="kpi-label">Permissions</div>
                      <div class="kpi-val">{{ permissions().length || 12 }}</div>
                    </div>
                    <div class="kpi-card">
                      <div class="kpi-float-icon">⏱</div>
                      <div class="kpi-label">Pending Sync</div>
                      <div class="kpi-val">{{ outbox()?.totalPending ?? 0 }}</div>
                    </div>
                  </div>
                </div>

                <div class="quick-card">
                  <div class="quick-title">QUICK ACTIONS</div>
                  <button type="button" class="quick-btn" (click)="notify('Preset retail role template applied.')">
                    <div><strong>Use template</strong><span>Start from preset roles</span></div>
                    <span>›</span>
                  </button>
                  <button type="button" class="quick-btn" (click)="notify('CSV import ready.')">
                    <div><strong>Import Roles</strong><span>Import from CSV</span></div>
                    <span>›</span>
                  </button>
                </div>
              </section>

              <section class="card">
                <div class="card-top">
                  <h2 class="card-title">Activity</h2>
                  <input class="table-search" type="text" [(ngModel)]="searchQuery" placeholder="Search users, roles, permissions.." />
                </div>
                <table class="data-table">
                  <thead>
                    <tr>
                      <th style="width: 36px;"></th>
                      <th>ROLE NAME</th>
                      <th>DESCRIPTION</th>
                      <th>USERS</th>
                      <th>CREATED AT</th>
                      <th>CURRENT STATUS</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (r of filteredRoles(); track r.name) {
                      <tr>
                        <td><input type="checkbox" [(ngModel)]="r.selected" /></td>
                        <td><strong>{{ r.name }}</strong></td>
                        <td>{{ r.description }}</td>
                        <td>{{ r.usersCount }} user(s)</td>
                        <td>{{ r.createdAt }}</td>
                        <td>
                          <span class="status-badge"
                            [class.active]="r.status === 'Active'"
                            [class.waiting]="r.status === 'Waiting'"
                            [class.terminated]="r.status === 'Terminated'">
                            <span class="dot"></span>{{ r.status }}
                          </span>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </section>

              <section class="card">
                <div class="card-top"><h2 class="card-title">Live Permission Catalog (/api/v1/identity/permissions)</h2></div>
                <div class="pad">
                  @for (p of permissions(); track p) {
                    <code class="perm-pill">{{ p }}</code>
                  }
                </div>
              </section>
            }

            @case ('tenants') {
              <div class="page-head">
                <div><h1 class="page-title">Tenant Management</h1><p class="page-sub">Multi-store &amp; multi-company tenants from <code>/api/v1/business/companies</code></p></div>
                <button type="button" class="btn-indigo" (click)="notify('New Tenant wizard ready.')">+ Add Tenant</button>
              </div>
              <section class="card">
                <table class="data-table">
                  <thead><tr><th>CODE</th><th>TENANT / COMPANY</th><th>CURRENCY</th><th>TIME ZONE</th><th>STATUS</th></tr></thead>
                  <tbody>
                    @for (c of companies(); track c.id) {
                      <tr>
                        <td><code>{{ c.code }}</code></td><td><strong>{{ c.name }}</strong></td><td>{{ c.currencyCode }}</td><td>{{ c.timeZone }}</td>
                        <td><span class="status-badge active"><span class="dot"></span>{{ c.isActive ? 'Active' : 'Inactive' }}</span></td>
                      </tr>
                    } @empty { <tr><td colspan="5" style="color: var(--muted);">No tenants loaded.</td></tr> }
                  </tbody>
                </table>
              </section>
            }

            @case ('users') {
              <div class="page-head">
                <div><h1 class="page-title">User Administration</h1><p class="page-sub">Manage employees, admins, and cashiers across branches</p></div>
                <button type="button" class="btn-indigo" (click)="notify('Invite User ready.')">+ Invite User</button>
              </div>
              <section class="card">
                <table class="data-table">
                  <thead><tr><th>USERNAME</th><th>FULL NAME</th><th>EMAIL</th><th>ROLES</th><th>STATUS</th></tr></thead>
                  <tbody>
                    @for (u of users(); track u.id) {
                      <tr>
                        <td><code>{{ u.username }}</code></td><td><strong>{{ u.fullName }}</strong></td><td>{{ u.email }}</td>
                        <td>{{ u.roles.join(', ') || 'Member' }}</td>
                        <td><span class="status-badge active"><span class="dot"></span>{{ u.isActive ? 'Active' : 'Disabled' }}</span></td>
                      </tr>
                    } @empty { <tr><td colspan="5" style="color: var(--muted);">No users persisted in IdentityDb yet.</td></tr> }
                  </tbody>
                </table>
              </section>
            }

            @case ('devices') {
              <div class="page-head">
                <div><h1 class="page-title">Device Registration</h1><p class="page-sub">Authorized POS terminals, cash drawers, 80mm printers, and barcode scanners</p></div>
                <button type="button" class="btn-indigo" (click)="registerDemoDevice()">+ Register Device</button>
              </div>
              <section class="card">
                <table class="data-table">
                  <thead><tr><th>DEVICE CODE</th><th>TYPE</th><th>BRANCH</th><th>LAST SEEN</th><th>STATUS</th></tr></thead>
                  <tbody>
                    @for (d of devices(); track d.code) {
                      <tr>
                        <td><code>{{ d.code }}</code></td><td><strong>{{ d.type }}</strong></td><td>{{ d.branch }}</td><td>{{ d.lastSeen }}</td>
                        <td><span class="status-badge" [class.active]="d.status === 'Online'" [class.terminated]="d.status === 'Offline'"><span class="dot"></span>{{ d.status }}</span></td>
                      </tr>
                    }
                  </tbody>
                </table>
              </section>
            }

            @case ('branchServers') {
              <div class="page-head">
                <div><h1 class="page-title">Branch Server Monitoring</h1><p class="page-sub">Live health across all 6 backend modules &amp; local branch sync nodes</p></div>
                <button type="button" class="btn-indigo" (click)="loadAll()">Refresh Health</button>
              </div>
              <div class="grid-2">
                <section class="card">
                  <div class="card-top"><h2 class="card-title">Module Health</h2></div>
                  <table class="data-table">
                    <thead><tr><th>MODULE</th><th>SCHEMA</th><th>STATUS</th></tr></thead>
                    <tbody>
                      @for (m of moduleHealth(); track m.path) {
                        <tr>
                          <td><strong>{{ m.label }}</strong></td><td><code>{{ m.schema || '—' }}</code></td>
                          <td><span class="status-badge" [class.active]="m.status === 'healthy'" [class.terminated]="m.status !== 'healthy'"><span class="dot"></span>{{ m.status }}</span></td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </section>
                <section class="card">
                  <div class="card-top"><h2 class="card-title">Branch Sync Nodes</h2></div>
                  <table class="data-table">
                    <thead><tr><th>BRANCH</th><th>NODE ID</th><th>HQ</th></tr></thead>
                    <tbody>
                      @for (b of branches(); track b.id) {
                        <tr><td><strong>{{ b.name }}</strong></td><td><code>{{ b.syncNodeId }}</code></td><td>{{ b.isHeadquarters ? 'Yes' : 'No' }}</td></tr>
                      } @empty { <tr><td colspan="3" style="color: var(--muted);">No branches registered.</td></tr> }
                    </tbody>
                  </table>
                </section>
              </div>
            }

            @case ('sync') {
              <div class="page-head">
                <div><h1 class="page-title">Synchronization Monitoring</h1><p class="page-sub">Hybrid cloud ↔ local node status and transactional outbox queue</p></div>
                <button type="button" class="btn-indigo" (click)="loadAll()">Refresh Sync</button>
              </div>
              <div class="kpi-row">
                <div class="kpi-card"><div class="kpi-float-icon">☁</div><div class="kpi-label">Node Mode</div><div class="kpi-val" style="font-size: 20px;">{{ syncStatus()?.mode || 'CloudOrLocal' }}</div></div>
                <div class="kpi-card"><div class="kpi-float-icon">🖥</div><div class="kpi-label">Node ID</div><div class="kpi-val" style="font-size: 20px;">{{ syncStatus()?.nodeId || 'node-01' }}</div></div>
                <div class="kpi-card"><div class="kpi-float-icon">📨</div><div class="kpi-label">Pending Outbox</div><div class="kpi-val">{{ outbox()?.totalPending ?? 0 }}</div></div>
              </div>
              <section class="card">
                <div class="card-top"><h2 class="card-title">Outbox Queue by Schema</h2></div>
                <table class="data-table">
                  <thead><tr><th>SCHEMA</th><th>PENDING EVENTS</th><th>STATUS</th></tr></thead>
                  <tbody>
                    @for (s of outbox()?.schemas ?? []; track s.schema) {
                      <tr>
                        <td><code>{{ s.schema }}</code></td><td><strong>{{ s.pending }}</strong></td>
                        <td><span class="status-badge" [class.active]="s.pending === 0" [class.waiting]="s.pending > 0"><span class="dot"></span>{{ s.pending === 0 ? 'Synced' : 'Pending' }}</span></td>
                      </tr>
                    }
                  </tbody>
                </table>
              </section>
            }

            @case ('audit') {
              <div class="page-head">
                <div><h1 class="page-title">Audit Logs</h1><p class="page-sub">Immutable record of product, pricing, stock, refund, and shift actions</p></div>
                <button type="button" class="btn-ghost" (click)="notify('Audit log exported.')">↓ Export</button>
              </div>
              <section class="card">
                <table class="data-table">
                  <thead><tr><th>TIME</th><th>ACTOR</th><th>ACTION</th><th>MODULE</th><th>DETAIL</th></tr></thead>
                  <tbody>
                    <tr><td>Just now</td><td><code>Cashier-01</code></td><td><strong>Shift.Open</strong></td><td><code>sales_payment</code></td><td>Deposited USD + KHR opening float</td></tr>
                    <tr><td>2 min ago</td><td><code>Cashier-01</code></td><td><strong>Sale.Completed</strong></td><td><code>sales_payment</code></td><td>POS checkout + stock deduction event</td></tr>
                    <tr><td>14 min ago</td><td><code>Owner</code></td><td><strong>Purchase.Received</strong></td><td><code>purchase</code></td><td>Goods receipt updated Inventory stock</td></tr>
                    <tr><td>1 hr ago</td><td><code>Admin</code></td><td><strong>Product.Created</strong></td><td><code>product</code></td><td>Iced Coffee 250ml (barcode 885072829)</td></tr>
                  </tbody>
                </table>
              </section>
            }

            @case ('config') {
              <div class="page-head">
                <div><h1 class="page-title">System Configuration</h1><p class="page-sub">Platform infrastructure &amp; hybrid deployment settings</p></div>
              </div>
              <section class="card">
                <table class="data-table">
                  <thead><tr><th>SETTING</th><th>VALUE</th><th>STATUS</th></tr></thead>
                  <tbody>
                    <tr><td><strong>Framework</strong></td><td><code>.NET 10 LTS (Modular Monolith)</code></td><td><span class="status-badge active"><span class="dot"></span>Active</span></td></tr>
                    <tr><td><strong>API Gateway</strong></td><td><code>YARP · http://localhost:5000</code></td><td><span class="status-badge active"><span class="dot"></span>Active</span></td></tr>
                    <tr><td><strong>PostgreSQL 17</strong></td><td><code>localhost:15432 / store_management</code></td><td><span class="status-badge active"><span class="dot"></span>Connected</span></td></tr>
                    <tr><td><strong>Redis Cache</strong></td><td><code>localhost:16379</code></td><td><span class="status-badge active"><span class="dot"></span>Ready</span></td></tr>
                    <tr><td><strong>Apache Kafka</strong></td><td><code>localhost:19092</code></td><td><span class="status-badge waiting"><span class="dot"></span>Standby</span></td></tr>
                    <tr><td><strong>Object Storage (S3)</strong></td><td><code>SeaweedFS · http://localhost:9000</code></td><td><span class="status-badge active"><span class="dot"></span>Ready</span></td></tr>
                    <tr><td><strong>Identity Provider</strong></td><td><code>Keycloak 26 · http://localhost:8080</code></td><td><span class="status-badge waiting"><span class="dot"></span>Optional Dev</span></td></tr>
                    <tr><td><strong>Default Exchange Rate</strong></td><td><code>1 USD = 4,100 KHR (៛)</code></td><td><span class="status-badge active"><span class="dot"></span>Active</span></td></tr>
                  </tbody>
                </table>
              </section>
            }

            @case ('subscriptions') {
              <div class="page-head">
                <div><h1 class="page-title">Subscription Administration</h1><p class="page-sub">SaaS plans, tenant licensing, and expiry management</p></div>
              </div>
              <section class="card">
                <table class="data-table">
                  <thead><tr><th>TENANT</th><th>PLAN</th><th>BRANCH LIMIT</th><th>EXPIRES</th><th>STATUS</th></tr></thead>
                  <tbody>
                    <tr><td><strong>Demo Retail Group</strong></td><td>Enterprise Hybrid</td><td>Unlimited</td><td>Dec 31, 2027</td><td><span class="status-badge active"><span class="dot"></span>Active</span></td></tr>
                    <tr><td><strong>City Mini Mart</strong></td><td>Growth Multi-Branch</td><td>5 Branches</td><td>Jun 30, 2027</td><td><span class="status-badge active"><span class="dot"></span>Active</span></td></tr>
                    <tr><td><strong>Corner Cafe</strong></td><td>Starter Single POS</td><td>1 Branch</td><td>Jan 15, 2027</td><td><span class="status-badge waiting"><span class="dot"></span>Renewal Due</span></td></tr>
                  </tbody>
                </table>
              </section>
            }
          }
        </main>
      </div>
    </div>

    @if (toast()) { <div class="toast">{{ toast() }}</div> }
  `,
})
export class AppComponent implements OnInit {
  private readonly api = inject(StoreApiService);
  private readonly http = inject(HttpClient);

  readonly mainNav: { key: AdminNav; label: string; icon: string }[] = [
    { key: 'tenants', label: 'Tenant Management', icon: '🏢' },
    { key: 'users', label: 'User Administration', icon: '👥' },
    { key: 'roles', label: 'Roles & Permissions', icon: '🛡' },
    { key: 'audit', label: 'Audit Logs', icon: '📋' },
  ];

  readonly infraNav: { key: AdminNav; label: string; icon: string }[] = [
    { key: 'devices', label: 'Device Registration', icon: '🖥' },
    { key: 'branchServers', label: 'Branch Servers', icon: '🖧' },
    { key: 'sync', label: 'Sync Monitoring', icon: '⟳' },
  ];

  readonly configNav: { key: AdminNav; label: string; icon: string }[] = [
    { key: 'config', label: 'System Configuration', icon: '⚙' },
    { key: 'subscriptions', label: 'Subscriptions', icon: '💳' },
  ];

  readonly activeNav = signal<AdminNav>('roles');
  searchQuery = '';
  readonly toast = signal('');

  readonly roleRows = signal<RoleTableRow[]>([
    { name: 'Super Admin', description: 'Full System Access', usersCount: 2, createdAt: 'Jan 15, 2026', status: 'Active' },
    { name: 'Business Owner', description: 'Business & branch management (all view)', usersCount: 1, createdAt: 'Jan 15, 2026', status: 'Active' },
    { name: 'Store Manager', description: 'Store operations & shift supervision', usersCount: 3, createdAt: 'Jan 18, 2026', status: 'Active' },
    { name: 'Inventory Manager', description: 'Inventory, warehouses & purchasing', usersCount: 2, createdAt: 'Jan 20, 2026', status: 'Active' },
    { name: 'Cashier', description: 'POS checkout, shifts & receipts', usersCount: 6, createdAt: 'Jan 22, 2026', status: 'Active' },
    { name: 'Accountant', description: 'Payments & financial reports', usersCount: 1, createdAt: 'Jan 25, 2026', status: 'Waiting' },
    { name: 'Sales Staff', description: 'Sales operations & barcode lookup', usersCount: 4, createdAt: 'Jan 28, 2026', status: 'Active' },
  ]);

  readonly filteredRoles = computed(() => {
    const q = this.searchQuery.trim().toLowerCase();
    if (!q) return this.roleRows();
    return this.roleRows().filter((r) => r.name.toLowerCase().includes(q) || r.description.toLowerCase().includes(q));
  });

  readonly devices = signal<DeviceRow[]>([
    { code: 'REG-01', type: 'POS Terminal + 80mm Printer', branch: 'Downtown Branch', lastSeen: 'Just now', status: 'Online' },
    { code: 'SCAN-01', type: 'USB Barcode Scanner', branch: 'Downtown Branch', lastSeen: 'Just now', status: 'Online' },
    { code: 'DRAWER-1', type: 'Cash Drawer (USD / KHR)', branch: 'Downtown Branch', lastSeen: 'Just now', status: 'Online' },
    { code: 'REG-02', type: 'POS Terminal (Backup)', branch: 'Downtown Branch', lastSeen: '2 days ago', status: 'Offline' },
  ]);

  readonly permissions = signal<string[]>([]);
  readonly outbox = signal<OutboxSummary | null>(null);
  readonly syncStatus = signal<SyncStatusDto | null>(null);
  readonly companies = signal<CompanyRow[]>([]);
  readonly branches = signal<BranchRow[]>([]);
  readonly users = signal<UserRow[]>([]);

  readonly moduleHealth = signal<ModuleHealthCard[]>([
    { label: 'Identity & Access', path: 'identity', schema: '', status: 'checking' },
    { label: 'Business', path: 'business', schema: '', status: 'checking' },
    { label: 'Product', path: 'products', schema: '', status: 'checking' },
    { label: 'Inventory', path: 'inventory', schema: '', status: 'checking' },
    { label: 'Purchase', path: 'purchases', schema: '', status: 'checking' },
    { label: 'Sales & Payment', path: 'sales', schema: '', status: 'checking' },
  ]);

  ngOnInit(): void {
    this.loadAll();
  }

  switchNav(nav: AdminNav): void {
    this.activeNav.set(nav);
    this.loadAll();
  }

  loadAll(): void {
    for (const m of this.moduleHealth()) {
      this.api.getModuleHealth(m.path).subscribe({
        next: (res) => this.moduleHealth.update((list) => list.map((x) => (x.path === m.path ? { ...x, status: res.status, schema: res.schema ?? '' } : x))),
        error: () => this.moduleHealth.update((list) => list.map((x) => (x.path === m.path ? { ...x, status: 'offline' } : x))),
      });
    }
    this.http.get<string[]>(`${API_GATEWAY_BASE_URL}/identity/permissions`).subscribe({ next: (v) => this.permissions.set(v) });
    this.http.get<UserRow[]>(`${API_GATEWAY_BASE_URL}/identity/users?businessId=${DEMO_BUSINESS_ID}`).subscribe({ next: (v) => this.users.set(v) });
    this.http.get<CompanyRow[]>(`${API_GATEWAY_BASE_URL}/business/companies`).subscribe({ next: (v) => this.companies.set(v) });
    this.http.get<BranchRow[]>(`${API_GATEWAY_BASE_URL}/business/branches?businessId=${DEMO_BUSINESS_ID}`).subscribe({ next: (v) => this.branches.set(v) });
    this.http.get<OutboxSummary>(`${API_GATEWAY_BASE_URL}/sync/outbox`).subscribe({ next: (v) => this.outbox.set(v) });
    this.http.get<SyncStatusDto>(`${API_GATEWAY_BASE_URL}/sync/status`).subscribe({ next: (v) => this.syncStatus.set(v) });
  }

  registerDemoDevice(): void {
    const nextNum = String(this.devices().length + 1).padStart(2, '0');
    this.devices.update((list) => [
      { code: `REG-${nextNum}`, type: 'POS Terminal', branch: 'Downtown Branch', lastSeen: 'Just now', status: 'Online' },
      ...list,
    ]);
    this.notify(`Registered device REG-${nextNum}.`);
  }

  notify(msg: string): void {
    this.toast.set(msg);
    setTimeout(() => this.toast.set(''), 2800);
  }
}
