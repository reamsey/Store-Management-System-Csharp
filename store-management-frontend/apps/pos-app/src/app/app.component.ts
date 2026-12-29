import { Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { API_GATEWAY_BASE_URL, StoreApiService } from '@store/api';
import { CashierShiftDto, ProductDto } from '@store/models';

interface CatalogItem {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  category: string;
  price: number;
  stock: number;
  icon: string;
  tint: string;
  isLive?: boolean;
}

interface PosCartLine {
  item: CatalogItem;
  quantity: number;
  itemDiscount: number;
}

interface HeldSale {
  id: string;
  time: string;
  customer: string;
  lines: PosCartLine[];
  manualDiscount: number;
}

interface ReceiptData {
  receiptNumber: string;
  date: string;
  cashier: string;
  register: string;
  customer: string;
  paymentSummary: string;
  lines: PosCartLine[];
  subtotal: number;
  discount: number;
  tax: number;
  grandTotal: number;
  change: number;
}

interface OpenShiftReport {
  shiftId: string;
  shiftName: string;
  openedAt: string;
  cashier: string;
  register: string;
  drawer: string;
  depositUsd: number;
  depositKhr: number;
  exchangeRate: number;
  totalUsd: number;
}

interface CloseShiftReport {
  shiftId: string;
  shiftName: string;
  userName: string;
  register: string;
  drawer: string;
  openedAt: string;
  closedAt: string;
  depositMoneyUsd: number;
  totalSaleUsd: number;
  totalRefundUsd: number;
  expectedCashUsd: number;
  countedUsd: number;
  countedKhr: number;
  totalCountedUsd: number;
  varianceUsd: number;
  exchangeRate: number;
}

interface OfflineQueuedSale {
  idempotencyKey: string;
  receiptNumber: string;
  queuedAt: string;
  grandTotal: number;
  payload: unknown;
  lastError?: string;
}

interface SalesHistoryRow {
  id: string;
  receiptNumber: string;
  completedAt: string;
  totalAmount: number;
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  status: number;
  currency: string;
  items: { productId: string; quantity: number; unitPrice: number; discountAmount: number; lineTotal: number }[];
  payments: { method: number; amount: number }[];
}

type PaymentMode = 'cash' | 'card' | 'qr' | 'split';

const CATEGORIES = [
  { key: 'All Items', border: '#16a34a' },
  { key: 'Accessories', border: '#f97316' },
  { key: 'Beverages', border: '#ef4444' },
  { key: 'Clothing', border: '#3b82f6' },
  { key: 'Electronics', border: '#8b5cf6' },
  { key: 'Groceries', border: '#10b981' },
];

const CUSTOMERS = [
  'Walk-in Customer',
  'John Doe (+1 555-0104)',
  'Sarah Miller (+1 555-0192)',
  'Mike Ross (+1 555-0148)',
  'VIP Member #1008',
];

const SIDEBAR_ITEMS = [
  { key: 'dashboard', label: 'Dashboard', icon: '⌂' },
  { key: 'pos', label: 'POS Terminal', icon: '🛒' },
  { key: 'shifts', label: 'Shifts', icon: '🕐' },
  { key: 'offline', label: 'Offline Queue', icon: '☁' },
  { key: 'inventory', label: 'Inventory', icon: '📦' },
  { key: 'customers', label: 'Customers', icon: '👥' },
  { key: 'held', label: 'Held Sales', icon: '⏸' },
  { key: 'returns', label: 'Returns', icon: '↩' },
  { key: 'history', label: 'Sales History', icon: '🧾' },
  { key: 'settings', label: 'Settings', icon: '⚙' },
];

const DEMO_BUSINESS_ID = '01a29780-7a0b-76c6-b709-60a7e3e6b127';
const DEMO_BRANCH_ID = '01a29780-7e61-7e2a-b09b-c818fc36a0a3';
const DEMO_WAREHOUSE_ID = '01a29780-825e-7130-96e5-af39879b299d';
const DEMO_SHIFT_ID = '01a29780-acaa-7925-8614-fbc426062979';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  styles: [`
    .app-shell { display: flex; flex-direction: column; height: 100vh; overflow: hidden; }

    /* Top Header */
    /* Theme Swatch Picker */
    .swatch-strip {
      display: inline-flex; align-items: center; gap: 5px; padding: 3px 8px;
      border-radius: 999px; background: #f8fafc; border: 1px solid var(--border);
    }
    .swatch-btn {
      width: 20px; height: 20px; border-radius: 50%; border: 1.5px solid #cbd5e1;
      padding: 0; cursor: pointer; transition: transform 0.12s;
    }
    .swatch-btn:hover { transform: scale(1.12); }
    .swatch-btn.active { box-shadow: 0 0 0 2px #fff, 0 0 0 3.5px var(--green); }

    .topbar {
      height: 58px; background: var(--surface); border-bottom: 1px solid var(--border);
      display: flex; align-items: center; justify-content: space-between; padding: 0 18px; flex-shrink: 0;
    }
    .brand { display: flex; align-items: center; gap: 10px; }
    .brand-logo {
      width: 34px; height: 34px; border-radius: 9px; background: var(--green); color: #fff;
      display: grid; place-items: center; font-weight: 800; font-size: 16px;
    }
    .brand-name { font-size: 15px; font-weight: 800; line-height: 1.1; }
    .brand-sub { font-size: 11px; color: var(--muted); }

    .clock { text-align: center; }
    .clock-time { font-family: ui-monospace, SFMono-Regular, monospace; font-size: 16px; font-weight: 700; color: var(--green-dark); }
    .clock-date { font-size: 11px; color: var(--muted); }

    .top-right { display: flex; align-items: center; gap: 10px; }
    .register-pill {
      font-size: 11.5px; font-weight: 700; padding: 5px 10px; border-radius: 8px;
      background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe;
    }
    .status-pill {
      display: inline-flex; align-items: center; gap: 6px; padding: 5px 11px; border-radius: 999px;
      font-size: 12px; font-weight: 600; background: var(--green-soft); color: var(--green-dark);
    }
    .status-pill.offline { background: var(--red-soft); color: var(--red-text); }
    .dot { width: 7px; height: 7px; border-radius: 50%; background: currentColor; }
    .user-chip { text-align: right; line-height: 1.15; font-size: 12px; }
    .user-chip strong { display: block; }
    .user-chip span { font-size: 10.5px; color: var(--muted); }
    .btn-top {
      border: 1px solid var(--border); background: #fff; color: #374151;
      font-size: 12px; font-weight: 600; padding: 6px 11px; border-radius: 8px; cursor: pointer;
    }

    /* 3-Column Body */
    .body { display: flex; flex: 1; min-height: 0; }
    .sidebar {
      width: 186px; flex-shrink: 0; background: var(--surface); border-right: 1px solid var(--border);
      padding: 12px 10px; overflow-y: auto; display: flex; flex-direction: column; gap: 2px;
    }
    .side-item {
      display: flex; align-items: center; justify-content: space-between; width: 100%; border: none;
      background: transparent; color: #4b5563; font-size: 13px; font-weight: 500;
      padding: 9px 10px; border-radius: 8px; cursor: pointer; text-align: left;
    }
    .side-item-left { display: flex; align-items: center; gap: 9px; }
    .side-item:hover { background: #f3f4f6; color: #111827; }
    .side-item.active { background: var(--green-soft); color: var(--green-dark); font-weight: 700; }
    .side-count {
      font-size: 10.5px; font-weight: 700; background: #fef3c7; color: #b45309;
      padding: 1px 6px; border-radius: 999px;
    }

    /* Center Catalog */
    .catalog {
      flex: 1; min-width: 0; display: flex; flex-direction: column; padding: 14px 16px; gap: 12px; overflow: hidden;
    }
    .search-row { display: flex; gap: 10px; }
    .search-input-wrap { flex: 1; position: relative; }
    .search-input-wrap input {
      width: 100%; padding: 10px 14px 10px 36px; border: 1px solid var(--border);
      border-radius: 10px; background: var(--surface); font-size: 13.5px; outline: none;
    }
    .search-input-wrap input:focus { border-color: var(--green); }
    .search-icon { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); }
    .btn-quick {
      background: var(--green); color: #fff; border: none; border-radius: 10px;
      padding: 0 16px; font-size: 13px; font-weight: 700; cursor: pointer; white-space: nowrap;
    }

    .cat-row { display: flex; gap: 8px; flex-wrap: wrap; }
    .cat-chip {
      border: 1px solid var(--border); border-left-width: 4px; background: var(--surface);
      color: #374151; font-size: 12.5px; font-weight: 600; padding: 6px 12px; border-radius: 8px; cursor: pointer;
    }
    .cat-chip.active { background: var(--green); border-color: var(--green); color: #fff; }

    .product-grid {
      flex: 1; overflow-y: auto; display: grid;
      grid-template-columns: repeat(auto-fill, minmax(148px, 1fr));
      gap: 12px; align-content: start; padding-bottom: 12px;
    }
    .product-card {
      background: var(--surface); border: 1px solid var(--border); border-radius: 12px;
      padding: 10px; cursor: pointer; display: flex; flex-direction: column; gap: 5px;
      transition: transform 0.1s, border-color 0.15s, box-shadow 0.15s;
    }
    .product-card:hover {
      border-color: var(--green); box-shadow: 0 4px 12px rgba(22, 163, 74, 0.12); transform: translateY(-1px);
    }
    .prod-art {
      height: 100px; border-radius: 9px; display: grid; place-items: center; font-size: 38px; position: relative;
    }
    .live-badge {
      position: absolute; top: 6px; right: 6px; font-size: 9px; font-weight: 700;
      background: #16a34a; color: #fff; padding: 2px 5px; border-radius: 4px;
    }
    .prod-name { font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .prod-sku { font-size: 10.5px; color: #9ca3af; font-family: ui-monospace, SFMono-Regular, monospace; }
    .prod-price { font-size: 13.5px; font-weight: 800; color: var(--green-dark); }
    .stock-pill {
      display: inline-block; width: fit-content; font-size: 10.5px; font-weight: 600;
      padding: 2px 7px; border-radius: 5px; background: var(--green-soft); color: var(--green-dark);
    }
    .stock-pill.low { background: var(--amber-soft); color: var(--amber-text); }

    /* Right Cart Panel */
    .cart-panel {
      width: 372px; flex-shrink: 0; background: var(--surface); border-left: 1px solid var(--border);
      display: flex; flex-direction: column; padding: 12px 14px; gap: 8px; overflow-y: auto;
    }
    .field-label { font-size: 11px; color: var(--muted); font-weight: 700; display: block; margin-bottom: 3px; }
    .cust-select {
      width: 100%; padding: 7px 10px; border: 1px solid var(--border); border-radius: 8px; font-size: 12.5px; background: #fff;
    }

    .cart-head {
      display: flex; justify-content: space-between; align-items: center;
      padding-bottom: 6px; border-bottom: 1px solid var(--border);
    }
    .items-badge {
      background: var(--green-soft); color: var(--green-dark); font-size: 11px;
      font-weight: 700; padding: 2px 8px; border-radius: 999px;
    }

    .cart-items { flex: 1; min-height: 120px; overflow-y: auto; display: flex; flex-direction: column; gap: 7px; }
    .cart-line { border: 1px solid var(--border); border-radius: 10px; padding: 8px 10px; background: #fafafa; }
    .cart-line.oos { border: 1.5px solid #ef4444; background: #fef2f2; }
    .cart-line.oos .line-name { color: #b91c1c; }
    .oos-badge {
      display: inline-block; font-size: 9.5px; font-weight: 800; background: #dc2626; color: #fff;
      padding: 1px 6px; border-radius: 4px; margin-left: 5px; letter-spacing: 0.02em;
    }
    .line-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .line-name { font-size: 12.5px; font-weight: 700; }
    .line-sub { font-size: 11px; color: var(--muted); }
    .qty-controls { display: inline-flex; align-items: center; gap: 5px; }
    .qty-btn {
      width: 24px; height: 24px; border-radius: 6px; border: 1px solid var(--border);
      background: #fff; cursor: pointer; font-weight: 700;
    }
    .del-btn { border: none; background: transparent; color: #ef4444; cursor: pointer; font-size: 14px; }
    .line-disc {
      display: flex; align-items: center; justify-content: space-between; margin-top: 6px;
      font-size: 11px; color: var(--muted);
    }
    .line-disc input {
      width: 68px; padding: 3px 6px; border: 1px solid var(--border); border-radius: 5px; font-size: 11.5px; text-align: right;
    }
    .line-total {
      display: flex; justify-content: space-between; margin-top: 5px; padding-top: 5px;
      border-top: 1px dashed #e5e7eb; font-size: 12px; font-weight: 700;
    }

    /* Payment & Totals */
    .pay-methods { display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px; }
    .pay-btn {
      border: 1px solid var(--border); background: #fff; color: #374151;
      font-size: 11.5px; font-weight: 600; padding: 7px 4px; border-radius: 8px; cursor: pointer;
    }
    .pay-btn.active { background: var(--green); border-color: var(--green); color: #fff; }

    .summary-row { display: flex; justify-content: space-between; align-items: center; font-size: 12px; margin: 3px 0; }
    .summary-row input {
      width: 82px; padding: 3px 7px; border: 1px solid var(--border); border-radius: 6px; text-align: right; font-size: 12px;
    }
    .auth-tag {
      font-size: 9.5px; font-weight: 700; background: #fef3c7; color: #92400e;
      padding: 1px 5px; border-radius: 4px; margin-left: 4px;
    }
    .total-row {
      display: flex; justify-content: space-between; align-items: center; font-size: 16px;
      font-weight: 800; margin: 5px 0; padding-top: 5px; border-top: 1px solid var(--border);
    }
    .total-row .amount { color: var(--green-dark); }

    .split-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 4px; }
    .split-grid input, .cash-input {
      width: 100%; padding: 6px 8px; border: 1px solid var(--border); border-radius: 7px; font-size: 12.5px;
    }
    .quick-cash { display: flex; gap: 4px; margin-top: 5px; }
    .cash-chip {
      flex: 1; border: 1px solid var(--border); background: #f9fafb;
      font-size: 11px; font-weight: 600; padding: 4px; border-radius: 6px; cursor: pointer;
    }
    .cash-chip.exact { background: var(--green-soft); border-color: #bbf7d0; color: var(--green-dark); }
    .change-line { font-size: 11.5px; color: var(--green-dark); font-weight: 700; margin-top: 3px; }

    .action-bar { display: flex; gap: 6px; margin-top: 6px; }
    .btn-hold {
      padding: 0 10px; border: 1px solid #fde68a; background: #fef9c3; color: #a16207;
      border-radius: 9px; cursor: pointer; font-size: 12px; font-weight: 700; white-space: nowrap;
    }
    .btn-return {
      padding: 0 10px; border: 1px solid #bfdbfe; background: #eff6ff; color: #1d4ed8;
      border-radius: 9px; cursor: pointer; font-size: 12px; font-weight: 700; white-space: nowrap;
    }
    .btn-clear {
      width: 38px; border: 1px solid #fecaca; background: #fee2e2; color: #dc2626;
      border-radius: 9px; cursor: pointer; font-size: 15px;
    }
    .btn-pay {
      flex: 1; background: var(--green); color: #fff; border: none; border-radius: 9px;
      padding: 11px; font-size: 13.5px; font-weight: 800; cursor: pointer;
    }
    .btn-pay:disabled { opacity: 0.5; cursor: not-allowed; }

    .msg { font-size: 11.5px; padding: 6px 9px; border-radius: 6px; }
    .msg.ok { background: var(--green-soft); color: var(--green-dark); }
    .msg.err { background: var(--red-soft); color: var(--red-text); }

    /* Modal */
    .modal-backdrop {
      position: fixed; inset: 0; background: rgba(15, 23, 42, 0.45);
      display: grid; place-items: center; z-index: 50; padding: 16px;
    }
    .modal {
      background: #fff; border-radius: 14px; padding: 20px; width: 100%; max-width: 420px;
      box-shadow: 0 20px 45px rgba(15, 23, 42, 0.25);
    }
    .receipt-paper {
      font-family: ui-monospace, SFMono-Regular, monospace; font-size: 12px;
      border: 1px dashed #cbd5e1; border-radius: 8px; padding: 14px; background: #fcfcfd;
    }
    .receipt-row { display: flex; justify-content: space-between; margin: 3px 0; }
    .modal-actions { display: flex; gap: 8px; margin-top: 14px; }

    .panel-card {
      background: #fff; border: 1px solid var(--border); border-radius: 12px; padding: 18px; max-width: 600px;
    }
    .panel-card label { display: block; font-size: 12px; font-weight: 600; margin: 10px 0 4px; color: #374151; }
    .panel-card input {
      width: 100%; padding: 8px 10px; border: 1px solid var(--border); border-radius: 8px;
      font-family: ui-monospace, SFMono-Regular, monospace; font-size: 12.5px;
    }
  `],
  template: `
    <div class="app-shell">
      <!-- Top Bar -->
      <header class="topbar">
        <div class="brand">
          <div class="brand-logo">S</div>
          <div>
            <div class="brand-name">Store POS Solution</div>
            <div class="brand-sub">Ready-to-use POS for your shop</div>
          </div>
        </div>

        <div class="clock">
          <div class="clock-time">{{ clockTime() }}</div>
          <div class="clock-date">{{ clockDate() }}</div>
        </div>

        <div class="top-right">
          <button
            type="button"
            class="btn-top"
            [style.background]="activeShift() ? '#e8f7ee' : '#fff3e0'"
            [style.borderColor]="activeShift() ? '#bbf7d0' : '#fed7aa'"
            [style.color]="activeShift() ? '#15803d' : '#c2410c'"
            (click)="openShiftView()">
            @if (activeShift(); as sh) {
              🟢 Shift Open · {{ sh.expectedCash | currency }}
            } @else {
              🟠 No Open Shift — Check In
            }
          </button>
          <span class="register-pill">🖥 {{ registerCode }} · {{ drawerCode }}</span>
          <span class="status-pill" [class.offline]="!apiOnline()">
            <span class="dot"></span>
            {{ apiOnline() ? 'Online' : 'Offline' }}
          </span>
          <button
            type="button"
            class="btn-top"
            [style.background]="offlineQueue().length > 0 ? '#fef9c3' : '#ecfdf5'"
            [style.borderColor]="offlineQueue().length > 0 ? '#fde68a' : '#bbf7d0'"
            [style.color]="offlineQueue().length > 0 ? '#a16207' : '#047857'"
            (click)="activeSide.set('offline')"
            title="Synchronization status">
            @if (syncing()) {
              ⟳ Syncing...
            } @else if (offlineQueue().length > 0) {
              ⚠ {{ offlineQueue().length }} Pending Sync
            } @else {
              ✓ Synced
            }
          </button>
          <div class="swatch-strip" title="Select POS theme color">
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
          <div class="user-chip">
            <strong>{{ cashierName }}</strong>
            <span>Logged-in Cashier</span>
          </div>
          <button type="button" class="btn-top" (click)="activeSide.set('settings')">Settings</button>
        </div>
      </header>

      <div class="body">
        <!-- Left Sidebar -->
        <aside class="sidebar">
          @for (item of sidebarItems; track item.key) {
            <button
              type="button"
              class="side-item"
              [class.active]="activeSide() === item.key"
              (click)="handleSideNav(item.key)">
              <span class="side-item-left">
                <span>{{ item.icon }}</span>
                <span>{{ item.label }}</span>
              </span>
              @if (item.key === 'held' && heldSales().length > 0) {
                <span class="side-count">{{ heldSales().length }}</span>
              }
              @if (item.key === 'offline' && offlineQueue().length > 0) {
                <span class="side-count" style="background: #fee2e2; color: #b91c1c;">{{ offlineQueue().length }}</span>
              }
            </button>
          }
        </aside>

        @if (activeSide() === 'settings') {
          <main class="catalog">
            <div class="panel-card">
              <h2 style="margin: 0 0 6px; font-size: 16px;">POS Terminal Settings</h2>
              <p style="margin: 0 0 10px; font-size: 12.5px; color: var(--muted);">
                Register, cashier, tax rate, and live PostgreSQL IDs.
              </p>
              <label>Register / Terminal Code</label>
              <input type="text" [(ngModel)]="registerCode" />
              <label>Cashier</label>
              <input type="text" [(ngModel)]="cashierName" />
              <label>Tax Rate (%)</label>
              <input type="number" min="0" max="50" [(ngModel)]="taxRatePercent" />
              <label>Business ID</label>
              <input type="text" [(ngModel)]="businessId" />
              <label>Branch ID</label>
              <input type="text" [(ngModel)]="branchId" />
              <label>Warehouse ID</label>
              <input type="text" [(ngModel)]="warehouseId" />
              <label>Open Shift ID</label>
              <input type="text" [(ngModel)]="shiftId" />
              <button type="button" class="btn-pay" style="margin-top: 14px;" (click)="activeSide.set('pos')">
                Back to POS Terminal
              </button>
            </div>
          </main>
        } @else if (activeSide() === 'shifts') {
          <main class="catalog" style="overflow-y: auto;">
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 16px; max-width: 960px;">
              <!-- Active Shift / Check-In Card -->
              <div class="panel-card" style="max-width: none;">
                @if (shiftMessage()) {
                  <div class="msg" [class.ok]="!shiftError()" [class.err]="shiftError()" style="margin-bottom: 10px;">
                    {{ shiftMessage() }}
                  </div>
                }

                @if (activeShift(); as sh) {
                  <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
                    <div>
                      <h2 style="margin: 0; font-size: 16px;">Active Shift</h2>
                      <div class="line-sub">ID: <code>{{ sh.id }}</code></div>
                    </div>
                    <span class="items-badge">OPEN</span>
                  </div>

                  <div class="summary-row"><span>Cashier:</span><strong>{{ sh.cashierUserId }}</strong></div>
                  <div class="summary-row"><span>Drawer:</span><strong>{{ sh.drawerCode }}</strong></div>
                  <div class="summary-row"><span>Opening Float:</span><strong>{{ sh.openingFloat | currency }}</strong></div>
                  <div class="summary-row"><span>Cash Sales (DB):</span><strong style="color: #15803d;">+{{ sh.cashSalesTotal | currency }}</strong></div>
                  <div class="summary-row"><span>Cash Refunds:</span><strong style="color: #b91c1c;">-{{ sh.cashRefundsTotal | currency }}</strong></div>
                  <div class="summary-row" style="margin-top: 8px; padding: 8px 10px; background: #e8f7ee; border: 1px solid #bbf7d0; border-radius: 8px;">
                    <span>
                      <strong>Total Sale Amount</strong>
                      <small style="color: var(--green-dark); margin-left: 4px;">({{ activeShiftTxCount() }} sales)</small>
                    </span>
                    <strong style="color: #15803d; font-size: 15px;">
                      {{ activeShiftTotalSales() | currency }}
                      <small style="display: block; text-align: right; font-size: 10.5px; color: #166534; font-weight: 600;">
                        ≈ ៛{{ (activeShiftTotalSales() * exchangeRate) | number: '1.0-0' }}
                      </small>
                    </strong>
                  </div>
                  <div class="total-row">
                    <span>Expected Cash in Drawer:</span>
                    <span class="amount">
                      {{ sh.expectedCash | currency }}
                      <small style="display: block; text-align: right; font-size: 11px; color: var(--muted); font-weight: 600;">
                        ≈ ៛{{ (sh.expectedCash * exchangeRate) | number: '1.0-0' }}
                      </small>
                    </span>
                  </div>

                  <div class="split-grid" style="margin-top: 10px;">
                    <div>
                      <label style="margin-top: 0;">Counted Cash (USD $)</label>
                      <input type="number" min="0" step="0.01" [(ngModel)]="countedClosingUsd" />
                      <small style="color: var(--muted); font-size: 11px;">{{ (countedClosingUsd || 0) | currency }}</small>
                    </div>
                    <div>
                      <label style="margin-top: 0;">Counted Cash (Riel ៛)</label>
                      <input type="number" min="0" step="100" [(ngModel)]="countedClosingKhr" />
                      <small style="color: var(--muted); font-size: 11px;">៛{{ (countedClosingKhr || 0) | number: '1.0-0' }}</small>
                    </div>
                  </div>

                  <div class="summary-row" style="margin-top: 8px; padding: 8px 10px; background: #f8fafc; border: 1px solid var(--border); border-radius: 8px;">
                    <span>Total Counted:</span>
                    <strong>
                      {{ totalCountedClosingUsd() | currency }}
                      <small style="color: var(--muted); font-weight: 600;">
                        (៛{{ (totalCountedClosingUsd() * exchangeRate) | number: '1.0-0' }})
                      </small>
                    </strong>
                  </div>

                  <div class="summary-row" style="margin-top: 6px;">
                    <span>Variance (Counted − Expected):</span>
                    <strong [style.color]="shiftVariance() === 0 ? '#15803d' : (shiftVariance() > 0 ? '#1d4ed8' : '#b91c1c')">
                      {{ shiftVariance() >= 0 ? '+' : '' }}{{ shiftVariance() | currency }}
                    </strong>
                  </div>

                  <div style="display: flex; gap: 8px; margin-top: 14px;">
                    <button type="button" class="btn-pay" style="background: #dc2626;" [disabled]="shiftBusy()" (click)="closeActiveShift()">
                      {{ shiftBusy() ? 'CLOSING...' : 'Close Shift' }}
                    </button>
                    <button type="button" class="btn-top" (click)="activeSide.set('pos')">Go to POS</button>
                  </div>
                } @else {
                  <h2 style="margin: 0 0 6px; font-size: 16px;">Check In &amp; Open Shift</h2>
                  <p style="margin: 0 0 10px; font-size: 12.5px; color: var(--muted);">
                    Deposit opening cash in <strong>Dollar ($)</strong> and <strong>Riel (៛)</strong> before starting sales.
                  </p>

                  <label>Cashier</label>
                  <input type="text" [(ngModel)]="cashierName" />

                  <label>Drawer Code</label>
                  <input type="text" [(ngModel)]="drawerCode" />

                  <div class="split-grid" style="margin-top: 10px;">
                    <div>
                      <label style="margin-top: 0;">Deposit Dollar (USD $)</label>
                      <input type="number" min="0" step="0.01" [(ngModel)]="openingFloatUsd" placeholder="e.g. 50" />
                      <small style="color: var(--muted); font-size: 11px;">{{ (openingFloatUsd || 0) | currency }}</small>
                    </div>
                    <div>
                      <label style="margin-top: 0;">Deposit Riel (KHR ៛)</label>
                      <input type="number" min="0" step="100" [(ngModel)]="openingFloatKhr" placeholder="e.g. 200000" />
                      <small style="color: var(--muted); font-size: 11px;">៛{{ (openingFloatKhr || 0) | number: '1.0-0' }}</small>
                    </div>
                  </div>

                  <label>Exchange Rate (1 USD = KHR ៛)</label>
                  <input type="number" min="1" step="10" [(ngModel)]="exchangeRate" />
                  <small style="color: var(--muted); font-size: 11px;">1 USD = ៛{{ (exchangeRate || 0) | number: '1.0-0' }}</small>

                  <div class="summary-row" style="margin-top: 10px; padding: 8px 10px; background: #f8fafc; border: 1px solid var(--border); border-radius: 8px;">
                    <span>Total Opening Deposit:</span>
                    <strong style="color: var(--green-dark); font-size: 14px;">
                      {{ totalOpeningFloatUsd() | currency }}
                      <small style="color: var(--muted); font-weight: 600;">
                        (៛{{ (totalOpeningFloatUsd() * exchangeRate) | number: '1.0-0' }})
                      </small>
                    </strong>
                  </div>

                  <button type="button" class="btn-pay" style="margin-top: 14px; width: 100%;" [disabled]="shiftBusy()" (click)="checkInOpenShift()">
                    {{ shiftBusy() ? 'OPENING...' : 'Deposit & Open Shift' }}
                  </button>
                }
              </div>

              <!-- Shift History Card -->
              <div class="panel-card" style="max-width: none;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
                  <h2 style="margin: 0; font-size: 16px;">Shift History</h2>
                  <button type="button" class="btn-top" (click)="loadShifts()">Refresh</button>
                </div>

                @for (h of shiftHistory(); track h.id) {
                  <div class="cart-line" style="margin-bottom: 8px;">
                    <div class="line-top">
                      <strong>{{ h.cashierUserId }} · {{ h.drawerCode }}</strong>
                      <span class="stock-pill" [class.low]="h.status !== 1">
                        {{ h.status === 1 ? 'OPEN' : 'CLOSED' }}
                      </span>
                    </div>
                    <div class="summary-row" style="margin-top: 4px;">
                      <span>Float: {{ h.openingFloat | currency }}</span>
                      <span>Sales: {{ h.cashSalesTotal | currency }}</span>
                      <span>Expected: <strong>{{ h.expectedCash | currency }}</strong></span>
                    </div>
                  </div>
                } @empty {
                  <p style="color: var(--muted); font-size: 12.5px;">No shifts loaded yet.</p>
                }
              </div>
            </div>
          </main>
        } @else if (activeSide() === 'offline') {
          <main class="catalog" style="overflow-y: auto;">
            <div class="panel-card" style="max-width: 720px;">
              <div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 12px;">
                <div>
                  <h2 style="margin: 0; font-size: 16px;">Offline Transaction Queue &amp; Sync Status</h2>
                  <p style="margin: 4px 0 0; font-size: 12.5px; color: var(--muted);">
                    Status: <strong>{{ syncing() ? 'Syncing...' : (offlineQueue().length > 0 ? offlineQueue().length + ' pending' : 'All synced') }}</strong>
                    @if (lastSyncedAt()) {
                      · Last synced: {{ lastSyncedAt() }}
                    }
                  </p>
                </div>
                <div style="display: flex; gap: 8px;">
                  <button
                    type="button"
                    class="btn-quick"
                    style="padding: 8px 14px;"
                    [disabled]="syncing() || offlineQueue().length === 0"
                    (click)="syncOfflineQueue()">
                    {{ syncing() ? 'Syncing...' : '⟳ Sync Now' }}
                  </button>
                  <button type="button" class="btn-top" (click)="activeSide.set('pos')">Back to POS</button>
                </div>
              </div>

              @for (q of offlineQueue(); track q.idempotencyKey) {
                <div class="cart-line" style="margin-bottom: 8px;">
                  <div class="line-top">
                    <div>
                      <strong>{{ q.receiptNumber }}</strong> · {{ q.grandTotal | currency }}
                      <div class="line-sub">Queued {{ q.queuedAt }} · Key: <code>{{ q.idempotencyKey.slice(0, 14) }}</code></div>
                    </div>
                    <button type="button" class="del-btn" (click)="removeOfflineItem(q.idempotencyKey)" title="Discard">🗑</button>
                  </div>
                  @if (q.lastError) {
                    <div style="font-size: 11px; color: #b91c1c; margin-top: 4px;">Last error: {{ q.lastError }}</div>
                  }
                </div>
              } @empty {
                <div style="padding: 20px; text-align: center; background: #ecfdf5; border: 1px solid #bbf7d0; border-radius: 10px; color: #047857; font-size: 13px; font-weight: 600;">
                  ✓ All transactions are synchronized with the server.
                </div>
              }
            </div>
          </main>
        } @else if (activeSide() === 'history') {
          <main class="catalog" style="overflow-y: auto;">
            <div class="panel-card" style="max-width: 980px;">
              <div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 12px;">
                <div>
                  <h2 style="margin: 0; font-size: 16px;">Sales Report by Invoice ID ({{ filteredSalesHistory().length }})</h2>
                  <p style="margin: 3px 0 0; font-size: 12px; color: var(--muted);">
                    Search invoices from <code>GET /api/v1/sales</code>, reprint 80mm receipt, or process a return.
                  </p>
                </div>
                <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
                  <input
                    type="text"
                    [(ngModel)]="invoiceSearch"
                    placeholder="Search Invoice / Receipt ID..."
                    style="width: 210px; padding: 7px 10px; border: 1px solid var(--border); border-radius: 8px; font-size: 12.5px;" />
                  <select
                    [ngModel]="invoiceSortKey()"
                    (ngModelChange)="invoiceSortKey.set($event)"
                    style="padding: 7px 10px; border: 1px solid var(--border); border-radius: 8px; font-size: 12.5px; background: #fff;">
                    <option value="date-desc">Newest First</option>
                    <option value="date-asc">Oldest First</option>
                    <option value="total-desc">Highest Total</option>
                    <option value="total-asc">Lowest Total</option>
                    <option value="items-desc">Most Items</option>
                    <option value="id-asc">Invoice ID (A–Z)</option>
                    <option value="id-desc">Invoice ID (Z–A)</option>
                  </select>
                  <button type="button" class="btn-quick" style="padding: 8px 12px;" (click)="loadSalesHistory()">Refresh</button>
                  <button type="button" class="btn-top" (click)="activeSide.set('pos')">Back to POS</button>
                </div>
              </div>

              <div class="summary-row" style="margin-bottom: 12px; padding: 9px 12px; background: #e8f7ee; border: 1px solid #bbf7d0; border-radius: 8px;">
                <strong>Total Matching Sales ({{ filteredSalesHistory().length }} invoices):</strong>
                <strong style="color: #15803d; font-size: 14px;">
                  {{ filteredSalesHistoryTotal() | currency }}
                  <small style="font-weight: 600; color: #166534;">
                    (≈ ៛{{ (filteredSalesHistoryTotal() * exchangeRate) | number: '1.0-0' }})
                  </small>
                </strong>
              </div>

              <div style="overflow-x: auto;">
                <table style="width: 100%; border-collapse: collapse; font-size: 12.5px;">
                  <thead>
                    <tr style="border-bottom: 2px solid var(--border); text-align: left; color: var(--muted); font-size: 11px;">
                      <th style="padding: 8px; cursor: pointer; user-select: none;" (click)="toggleInvoiceSort('id')">
                        INVOICE / RECEIPT ID {{ invoiceSortArrow('id') }}
                      </th>
                      <th style="padding: 8px; cursor: pointer; user-select: none;" (click)="toggleInvoiceSort('date')">
                        DATE &amp; TIME {{ invoiceSortArrow('date') }}
                      </th>
                      <th style="padding: 8px; cursor: pointer; user-select: none;" (click)="toggleInvoiceSort('items')">
                        ITEMS {{ invoiceSortArrow('items') }}
                      </th>
                      <th style="padding: 8px;">PAYMENT</th>
                      <th style="padding: 8px; text-align: right; cursor: pointer; user-select: none;" (click)="toggleInvoiceSort('total')">
                        TOTAL {{ invoiceSortArrow('total') }}
                      </th>
                      <th style="padding: 8px;">STATUS</th>
                      <th style="padding: 8px; text-align: right;">ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (s of filteredSalesHistory(); track s.id) {
                      <tr style="border-bottom: 1px solid #f1f5f9;">
                        <td style="padding: 9px 8px;">
                          <strong><code>{{ s.receiptNumber }}</code></strong>
                          <div style="font-size: 10px; color: #9ca3af;">{{ s.id.slice(0, 12) }}…</div>
                        </td>
                        <td style="padding: 9px 8px;">{{ s.completedAt | date: 'short' }}</td>
                        <td style="padding: 9px 8px;">{{ s.items.length }} item(s)</td>
                        <td style="padding: 9px 8px;">{{ paymentMethodLabel(s.payments) }}</td>
                        <td style="padding: 9px 8px; text-align: right;">
                          <strong>{{ s.totalAmount | currency }}</strong>
                        </td>
                        <td style="padding: 9px 8px;">
                          <span class="stock-pill" [class.low]="s.status !== 1">
                            {{ s.status === 1 ? 'Completed' : (s.status === 2 ? 'Part Refund' : 'Refunded') }}
                          </span>
                        </td>
                        <td style="padding: 9px 8px; text-align: right; white-space: nowrap;">
                          <button type="button" class="btn-top" style="padding: 4px 8px; font-size: 11.5px;" (click)="reprintInvoice(s)">
                            🖨 Reprint
                          </button>
                          <button type="button" class="btn-return" style="padding: 4px 8px; font-size: 11.5px; margin-left: 5px;" (click)="startReturnForInvoice(s)">
                            Return
                          </button>
                        </td>
                      </tr>
                    } @empty {
                      <tr>
                        <td colspan="7" style="text-align: center; padding: 24px; color: var(--muted);">
                          No invoices match "{{ invoiceSearch }}".
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          </main>
        } @else if (activeSide() === 'held') {
          <main class="catalog">
            <div class="panel-card">
              <h2 style="margin: 0 0 10px; font-size: 16px;">Held Sales ({{ heldSales().length }})</h2>
              @for (h of heldSales(); track h.id) {
                <div class="cart-line" style="margin-bottom: 8px; display: flex; justify-content: space-between; align-items: center;">
                  <div>
                    <strong>{{ h.id }}</strong> · {{ h.customer }}
                    <div class="line-sub">{{ h.time }} · {{ h.lines.length }} line(s)</div>
                  </div>
                  <div style="display: flex; gap: 6px;">
                    <button type="button" class="btn-quick" style="padding: 6px 12px;" (click)="resumeHeldSale(h)">Resume</button>
                    <button type="button" class="del-btn" (click)="deleteHeldSale(h.id)">🗑</button>
                  </div>
                </div>
              } @empty {
                <p style="color: var(--muted); font-size: 13px;">No held sales yet. Click <strong>Hold</strong> in the cart to save an unfinished transaction.</p>
              }
            </div>
          </main>
        } @else {
          <!-- Center Product Catalog -->
          <main class="catalog">
            @if (!activeShift()) {
              <div
                style="display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 10px 14px; background: #fff3e0; border: 1px solid #fed7aa; border-radius: 10px; color: #9a3412; font-size: 13px; font-weight: 600;">
                <span>🟠 Shift is closed — Check in and open a shift before adding items to a sale.</span>
                <button
                  type="button"
                  class="btn-quick"
                  style="background: #ea580c; padding: 6px 12px;"
                  (click)="openShiftView()">
                  Open Shift
                </button>
              </div>
            }

            <form class="search-row" (ngSubmit)="handleScanOrSearch()">
              <div class="search-input-wrap">
                <span class="search-icon">🔍</span>
                <input
                  #barcodeInput
                  type="text"
                  name="search"
                  [(ngModel)]="searchQuery"
                  placeholder="Scan barcode or search SKU / product name (F2 to focus)..." />
              </div>
              <button type="submit" class="btn-quick">+ Quick Add</button>
            </form>

            <div class="cat-row">
              @for (cat of categories; track cat.key) {
                <button
                  type="button"
                  class="cat-chip"
                  [class.active]="selectedCategory() === cat.key"
                  [style.borderLeftColor]="selectedCategory() === cat.key ? '#16a34a' : cat.border"
                  (click)="selectedCategory.set(cat.key)">
                  {{ cat.key }}
                </button>
              }
            </div>

            <div class="product-grid">
              @for (p of filteredCatalog(); track p.id) {
                <article class="product-card" (click)="addToCart(p)">
                  <div class="prod-art" [style.background]="p.tint">
                    @if (p.isLive) {
                      <span class="live-badge">LIVE</span>
                    }
                    <span>{{ p.icon }}</span>
                  </div>
                  <div class="prod-name">{{ p.name }}</div>
                  <div class="prod-sku">{{ p.sku }} · {{ p.barcode }}</div>
                  <div class="prod-price">{{ p.price | currency }}</div>
                  <span
                    class="stock-pill"
                    [class.low]="p.stock <= 5 && p.stock > 0"
                    [style.background]="p.stock <= 0 ? '#fee2e2' : null"
                    [style.color]="p.stock <= 0 ? '#b91c1c' : null">
                    {{ p.stock <= 0 ? 'Out of stock' : 'Stock: ' + p.stock }}
                  </span>
                </article>
              }
            </div>
          </main>

          <!-- Right Shopping Cart -->
          <aside class="cart-panel">
            <div>
              <label class="field-label">👤 Customer</label>
              <select class="cust-select" [(ngModel)]="selectedCustomer">
                @for (c of customers; track c) {
                  <option [ngValue]="c">{{ c }}</option>
                }
              </select>
            </div>

            <div class="cart-head">
              <strong>Shopping Cart</strong>
              <span class="items-badge">{{ totalItems() }} {{ totalItems() === 1 ? 'item' : 'items' }}</span>
            </div>

            <div class="cart-items">
              @for (line of cart(); track line.item.id) {
                <div class="cart-line" [class.oos]="isLineOutOfStock(line)">
                  <div class="line-top">
                    <div>
                      <div class="line-name">
                        {{ line.item.name }}
                        @if (isLineOutOfStock(line)) {
                          <span class="oos-badge">OUT OF STOCK</span>
                        }
                      </div>
                      <div class="line-sub">{{ line.item.price | currency }} × {{ line.quantity }}</div>
                    </div>
                    <div class="qty-controls">
                      <button type="button" class="qty-btn" (click)="updateQty(line.item.id, -1)">−</button>
                      <strong style="font-size: 12.5px; min-width: 14px; text-align: center;">{{ line.quantity }}</strong>
                      <button type="button" class="qty-btn" (click)="updateQty(line.item.id, 1)">+</button>
                      <button type="button" class="del-btn" (click)="removeItem(line.item.id)" title="Remove">🗑</button>
                    </div>
                  </div>
                  <div class="line-disc">
                    <span>Item Disc:</span>
                    <input
                      type="number"
                      min="0"
                      [ngModel]="line.itemDiscount"
                      (ngModelChange)="updateItemDiscount(line.item.id, $event)" />
                  </div>
                  <div class="line-total">
                    <span>Line Total:</span>
                    <span>{{ lineTotal(line) | currency }}</span>
                  </div>
                </div>
              } @empty {
                <div style="text-align: center; color: #9ca3af; padding: 30px 12px; font-size: 12.5px;">
                  Click a product card or scan a barcode/SKU to begin.
                </div>
              }
            </div>

            <!-- Totals & Payment -->
            <div>
              @if (statusMessage()) {
                <div class="msg" [class.ok]="!statusIsError()" [class.err]="statusIsError()" style="margin-bottom: 6px;">
                  {{ statusMessage() }}
                </div>
              }

              <div class="pay-methods">
                <button type="button" class="pay-btn" [class.active]="paymentMode() === 'cash'" (click)="paymentMode.set('cash')">Cash</button>
                <button type="button" class="pay-btn" [class.active]="paymentMode() === 'card'" (click)="paymentMode.set('card')">Card</button>
                <button type="button" class="pay-btn" [class.active]="paymentMode() === 'qr'" (click)="paymentMode.set('qr')">QR</button>
                <button type="button" class="pay-btn" [class.active]="paymentMode() === 'split'" (click)="paymentMode.set('split')">Split</button>
              </div>

              <div class="summary-row" style="margin-top: 7px;">
                <span>Subtotal (before disc &amp; tax):</span>
                <strong>{{ grossSubtotal() | currency }}</strong>
              </div>
              <div class="summary-row">
                <span>Discount <span class="auth-tag">AUTH</span></span>
                <input type="number" min="0" [(ngModel)]="manualDiscount" />
              </div>
              <div class="summary-row">
                <span>Tax ({{ taxRatePercent }}%):</span>
                <strong>{{ taxAmount() | currency }}</strong>
              </div>
              <div class="total-row">
                <span>Grand Total:</span>
                <span class="amount">{{ grandTotal() | currency }}</span>
              </div>

              @if (paymentMode() === 'cash') {
                <input class="cash-input" type="number" min="0" [(ngModel)]="cashReceived" placeholder="Cash received..." />
                <div class="quick-cash">
                  <button type="button" class="cash-chip" (click)="cashReceived = 10">$10</button>
                  <button type="button" class="cash-chip" (click)="cashReceived = 20">$20</button>
                  <button type="button" class="cash-chip" (click)="cashReceived = 50">$50</button>
                  <button type="button" class="cash-chip" (click)="cashReceived = 100">$100</button>
                  <button type="button" class="cash-chip exact" (click)="cashReceived = grandTotal()">Exact</button>
                </div>
                @if (cashReceived > 0) {
                  <div class="change-line">
                    Received: {{ cashReceived | currency }} · Change Due: {{ changeDue() | currency }}
                  </div>
                }
              } @else if (paymentMode() === 'split') {
                <div class="split-grid">
                  <div>
                    <label class="field-label">Cash Portion</label>
                    <input type="number" min="0" [(ngModel)]="splitCashAmount" />
                    <small style="color: var(--muted); font-size: 11px;">{{ (splitCashAmount || 0) | currency }}</small>
                  </div>
                  <div>
                    <label class="field-label">Card / QR Portion</label>
                    <input type="text" [value]="'$' + (splitCardAmount() | number: '1.2-2')" readonly />
                  </div>
                </div>
              }

              <div class="action-bar">
                <button type="button" class="btn-hold" (click)="holdSale()" [disabled]="cart().length === 0" title="Hold current sale (F4)">Hold (F4)</button>
                <button type="button" class="btn-return" (click)="showReturnModal.set(true)">Return</button>
                <button type="button" class="btn-clear" (click)="clearCart()" title="Clear cart">🗑</button>
                <button type="button" class="btn-pay" [disabled]="cart().length === 0 || submitting()" (click)="payAndPrint()">
                  {{ submitting() ? 'WAIT...' : 'PAY & RECEIPT' }}
                </button>
              </div>
            </div>
          </aside>
        }
      </div>
    </div>

    <!-- Confirm Payment & Receipt Modal -->
    @if (receipt(); as r) {
      <div class="modal-backdrop" (click)="cancelReceiptModal()">
        <div class="modal" style="max-width: 460px;" (click)="$event.stopPropagation()">
          <h3 style="margin: 0 0 10px;">Confirm Payment — {{ r.receiptNumber }}</h3>
          @if (confirmError()) {
            <div class="msg err" style="margin-bottom: 10px; font-weight: 600;">
              ⚠ {{ confirmError() }}
            </div>
          }
          <div class="receipt-paper">
            <div style="text-align: center; font-weight: 700; margin-bottom: 6px;">STORE POS SOLUTION</div>
            <div class="receipt-row"><span>Date</span><span>{{ r.date }}</span></div>
            <div class="receipt-row"><span>Register</span><span>{{ r.register }}</span></div>
            <div class="receipt-row"><span>Cashier</span><span>{{ r.cashier }}</span></div>
            <div class="receipt-row"><span>Customer</span><span>{{ r.customer }}</span></div>
            <hr style="border: none; border-top: 1px dashed #cbd5e1; margin: 8px 0;" />
            @for (l of r.lines; track l.item.id) {
              <div class="receipt-row">
                <span>{{ l.item.name }} × {{ l.quantity }}</span>
                <span>{{ lineTotal(l) | currency }}</span>
              </div>
            }
            <hr style="border: none; border-top: 1px dashed #cbd5e1; margin: 8px 0;" />
            <div class="receipt-row"><span>Subtotal</span><span>{{ r.subtotal | currency }}</span></div>
            <div class="receipt-row"><span>Discount</span><span>-{{ r.discount | currency }}</span></div>
            <div class="receipt-row"><span>Tax</span><span>{{ r.tax | currency }}</span></div>
            <div class="receipt-row" style="font-weight: 800; font-size: 13px;">
              <span>GRAND TOTAL</span><span>{{ r.grandTotal | currency }}</span>
            </div>
            <div class="receipt-row"><span>Payment</span><span>{{ r.paymentSummary }}</span></div>
            @if (r.change > 0) {
              <div class="receipt-row"><span>Change</span><span>{{ r.change | currency }}</span></div>
            }
          </div>
          <div class="modal-actions" style="flex-wrap: wrap;">
            <button
              type="button"
              class="btn-pay"
              style="flex: 1 1 46%; background: #0f766e;"
              [disabled]="submitting()"
              (click)="confirmSale('noprint')">
              Confirm (No Print)
            </button>
            <button
              type="button"
              class="btn-pay"
              style="flex: 1 1 46%;"
              [disabled]="submitting()"
              (click)="confirmSale('print')">
              🖨 Confirm + Print
            </button>
            <button
              type="button"
              class="btn-return"
              style="flex: 1; padding: 9px 10px;"
              [disabled]="submitting()"
              (click)="confirmSale('digital')">
              ✉ Digital
            </button>
            <button
              type="button"
              class="btn-top"
              style="flex: 1; padding: 9px 10px; border-color: #fecaca; color: #dc2626;"
              [disabled]="submitting()"
              (click)="cancelReceiptModal()">
              Cancel
            </button>
            <button
              type="button"
              class="btn-top"
              style="flex: 1; padding: 9px 10px;"
              [disabled]="submitting()"
              (click)="cancelReceiptModal()">
              Close
            </button>
          </div>
        </div>
      </div>
    }

    <!-- Open Shift Report Modal -->
    @if (openShiftReport(); as sr) {
      <div class="modal-backdrop" (click)="closeOpenShiftReport()">
        <div class="modal" (click)="$event.stopPropagation()">
          <h3 style="margin: 0 0 10px;">Open Shift Report</h3>
          <div class="receipt-paper">
            <div style="text-align: center; font-weight: 700; margin-bottom: 6px;">STORE POS — OPEN SHIFT REPORT</div>
            <div class="receipt-row"><span>Shift ID</span><span>{{ sr.shiftId.slice(0, 12) }}</span></div>
            <div class="receipt-row"><span>Opened At</span><span>{{ sr.openedAt }}</span></div>
            <div class="receipt-row"><span>Register</span><span>{{ sr.register }}</span></div>
            <div class="receipt-row"><span>Drawer</span><span>{{ sr.drawer }}</span></div>
            <div class="receipt-row"><span>Cashier</span><span>{{ sr.cashier }}</span></div>
            <hr style="border: none; border-top: 1px dashed #cbd5e1; margin: 8px 0;" />
            <div class="receipt-row"><span>Deposit (USD $)</span><span>{{ sr.depositUsd | currency }}</span></div>
            <div class="receipt-row"><span>Deposit (Riel ៛)</span><span>៛{{ sr.depositKhr | number: '1.0-0' }}</span></div>
            <div class="receipt-row"><span>Exchange Rate</span><span>1 USD = ៛{{ sr.exchangeRate | number: '1.0-0' }}</span></div>
            <hr style="border: none; border-top: 1px dashed #cbd5e1; margin: 8px 0;" />
            <div class="receipt-row" style="font-weight: 800; font-size: 13px;">
              <span>TOTAL DEPOSIT</span><span>{{ sr.totalUsd | currency }}</span>
            </div>
            <div class="receipt-row">
              <span>Riel Equivalent</span><span>≈ ៛{{ (sr.totalUsd * sr.exchangeRate) | number: '1.0-0' }}</span>
            </div>
            <div style="margin-top: 18px; display: flex; justify-content: space-between; font-size: 10.5px; color: #64748b;">
              <span>Cashier: __________</span>
              <span>Supervisor: __________</span>
            </div>
          </div>
          <div class="modal-actions">
            <button type="button" class="btn-top" style="flex: 1; padding: 10px;" (click)="closeOpenShiftReport()">Cancel</button>
            <button type="button" class="btn-pay" style="flex: 1;" (click)="printOpenShiftReport()">🖨 Print</button>
          </div>
        </div>
      </div>
    }

    <!-- Close Shift Report Modal (80mm Ticket Printer) -->
    @if (closeShiftReport(); as cr) {
      <div class="modal-backdrop" (click)="closeShiftReport.set(null)">
        <div class="modal" (click)="$event.stopPropagation()">
          <h3 style="margin: 0 0 10px;">Close Shift Report (80mm Ticket)</h3>
          <div class="receipt-paper">
            <div style="text-align: center; font-weight: 800; font-size: 13px; margin-bottom: 2px;">
              STORE POS SOLUTION
            </div>
            <div style="text-align: center; font-weight: 700; margin-bottom: 8px;">
              CLOSE SHIFT REPORT
            </div>
            <div class="receipt-row"><span>Shift Name</span><span>{{ cr.shiftName }}</span></div>
            <div class="receipt-row"><span>User Name</span><span>{{ cr.userName }}</span></div>
            <div class="receipt-row"><span>Register</span><span>{{ cr.register }} · {{ cr.drawer }}</span></div>
            <div class="receipt-row"><span>Opened</span><span>{{ cr.openedAt }}</span></div>
            <div class="receipt-row"><span>Closed</span><span>{{ cr.closedAt }}</span></div>
            <hr style="border: none; border-top: 1px dashed #cbd5e1; margin: 8px 0;" />
            <div class="receipt-row"><span>Deposit Money</span><span>{{ cr.depositMoneyUsd | currency }}</span></div>
            <div class="receipt-row"><span>Deposit (Riel ៛)</span><span>≈ ៛{{ (cr.depositMoneyUsd * cr.exchangeRate) | number: '1.0-0' }}</span></div>
            <div class="receipt-row" style="font-weight: 700;"><span>Total Sale</span><span>{{ cr.totalSaleUsd | currency }}</span></div>
            <div class="receipt-row"><span>Total Refunds</span><span>-{{ cr.totalRefundUsd | currency }}</span></div>
            <hr style="border: none; border-top: 1px dashed #cbd5e1; margin: 8px 0;" />
            <div class="receipt-row"><span>Expected Cash</span><span>{{ cr.expectedCashUsd | currency }}</span></div>
            <div class="receipt-row"><span>Counted (USD $)</span><span>{{ cr.countedUsd | currency }}</span></div>
            <div class="receipt-row"><span>Counted (Riel ៛)</span><span>៛{{ cr.countedKhr | number: '1.0-0' }}</span></div>
            <div class="receipt-row" style="font-weight: 800; font-size: 13px;">
              <span>TOTAL COUNTED</span><span>{{ cr.totalCountedUsd | currency }}</span>
            </div>
            <div class="receipt-row" style="font-weight: 700;">
              <span>Variance</span>
              <span>{{ cr.varianceUsd >= 0 ? '+' : '' }}{{ cr.varianceUsd | currency }}</span>
            </div>
            <hr style="border: none; border-top: 1px dashed #cbd5e1; margin: 8px 0;" />
            <div style="text-align: center; font-size: 10px; color: #64748b;">
              1 USD = ៛{{ cr.exchangeRate | number: '1.0-0' }} · 80mm Thermal Ticket
            </div>
            <div style="margin-top: 18px; display: flex; justify-content: space-between; font-size: 10.5px; color: #64748b;">
              <span>Cashier: __________</span>
              <span>Supervisor: __________</span>
            </div>
          </div>
          <div class="modal-actions">
            <button type="button" class="btn-top" style="flex: 1; padding: 10px;" (click)="closeShiftReport.set(null)">Cancel</button>
            <button type="button" class="btn-pay" style="flex: 1;" (click)="printCloseShiftReport()">🖨 Print 80mm</button>
          </div>
        </div>
      </div>
    }

    <!-- Return / Refund Modal -->
    @if (showReturnModal()) {
      <div class="modal-backdrop" (click)="showReturnModal.set(false)">
        <div class="modal" (click)="$event.stopPropagation()">
          <h3 style="margin: 0 0 6px;">Process Return / Refund</h3>
          <p style="margin: 0 0 12px; font-size: 12px; color: var(--muted);">
            Submits directly to <code>POST /api/v1/sales/{{ '{saleId}' }}/refund</code>.
          </p>
          <div class="panel-card" style="padding: 0; border: none;">
            <label>Original Sale ID (UUID)</label>
            <input type="text" [(ngModel)]="returnSaleId" placeholder="Paste Sale UUID..." />
            <label>Refund Amount</label>
            <input type="number" min="0" [(ngModel)]="returnAmount" />
            <label>Reason</label>
            <input type="text" [(ngModel)]="returnReason" placeholder="Damaged item / customer changed mind" />
          </div>
          <div class="modal-actions">
            <button type="button" class="btn-pay" style="background: #1d4ed8;" (click)="submitReturn()">Submit Refund</button>
            <button type="button" class="btn-top" (click)="showReturnModal.set(false)">Cancel</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class AppComponent implements OnInit, OnDestroy {
  private readonly api = inject(StoreApiService);
  private readonly http = inject(HttpClient);
  private clockTimer?: ReturnType<typeof setInterval>;

  @ViewChild('barcodeInput') barcodeInput?: ElementRef<HTMLInputElement>;

  @HostListener('window:keydown', ['$event'])
  handleGlobalKey(event: KeyboardEvent): void {
    if (event.key === 'F2') {
      event.preventDefault();
      this.focusBarcodeScanner();
    } else if (event.key === 'F4') {
      event.preventDefault();
      if (this.cart().length > 0) {
        this.holdSale();
      } else {
        this.activeSide.set('held');
      }
    } else if (event.key === 'F8') {
      event.preventDefault();
      this.activeSide.set(this.activeSide() === 'held' ? 'pos' : 'held');
    }
  }

  readonly categories = CATEGORIES;
  readonly customers = CUSTOMERS;
  readonly sidebarItems = SIDEBAR_ITEMS;

  // Cashier & Register info
  cashierName = 'Cashier-01';
  registerCode = 'REG-01';
  drawerCode = 'DRAWER-1';
  taxRatePercent = 10;

  // Live PostgreSQL demo IDs
  businessId = DEMO_BUSINESS_ID;
  branchId = DEMO_BRANCH_ID;
  warehouseId = DEMO_WAREHOUSE_ID;
  shiftId = DEMO_SHIFT_ID;

  searchQuery = '';
  selectedCustomer = CUSTOMERS[0];
  manualDiscount = 0;
  cashReceived = 0;
  splitCashAmount = 0;

  // Return modal fields
  returnSaleId = '';
  returnAmount = 0;
  returnReason = 'Customer return';

  // Shift Check-In / Close state (USD $ + Khmer Riel ៛)
  openingFloatUsd = 50;
  openingFloatKhr = 200000;
  exchangeRate = 4100;
  countedClosingUsd = 0;
  countedClosingKhr = 0;
  totalOpeningFloatUsd(): number {
    const usd = Number(this.openingFloatUsd) || 0;
    const khr = Number(this.openingFloatKhr) || 0;
    const rate = Math.max(1, Number(this.exchangeRate) || 4100);
    return +(usd + khr / rate).toFixed(2);
  }
  totalCountedClosingUsd(): number {
    const usd = Number(this.countedClosingUsd) || 0;
    const khr = Number(this.countedClosingKhr) || 0;
    const rate = Math.max(1, Number(this.exchangeRate) || 4100);
    return +(usd + khr / rate).toFixed(2);
  }
  readonly activeShift = signal<CashierShiftDto | null>(null);
  readonly shiftHistory = signal<CashierShiftDto[]>([]);
  readonly activeShiftDbSales = signal(0);
  readonly activeShiftDbTxCount = signal(0);
  readonly activeShiftLocalSales = signal(0);
  readonly activeShiftLocalTxCount = signal(0);
  readonly activeShiftTotalSales = computed(() => {
    const sh = this.activeShift();
    const base = Math.max(this.activeShiftDbSales(), sh?.cashSalesTotal ?? 0);
    return +(base + this.activeShiftLocalSales()).toFixed(2);
  });
  readonly activeShiftTxCount = computed(() => this.activeShiftDbTxCount() + this.activeShiftLocalTxCount());
  readonly shiftBusy = signal(false);
  readonly shiftMessage = signal('');
  readonly shiftError = signal(false);
  readonly shiftVariance = computed(() => {
    const sh = this.activeShift();
    if (!sh) return 0;
    return +(this.totalCountedClosingUsd() - sh.expectedCash).toFixed(2);
  });

  readonly activeSide = signal('pos');
  readonly selectedCategory = signal('All Items');
  readonly paymentMode = signal<PaymentMode>('cash');
  readonly apiOnline = signal(false);
  readonly submitting = signal(false);
  readonly statusMessage = signal('');
  readonly statusIsError = signal(false);
  readonly confirmError = signal('');
  readonly showReturnModal = signal(false);
  readonly receipt = signal<ReceiptData | null>(null);
  readonly openShiftReport = signal<OpenShiftReport | null>(null);
  readonly closeShiftReport = signal<CloseShiftReport | null>(null);
  readonly heldSales = signal<HeldSale[]>([]);
  readonly offlineQueue = signal<OfflineQueuedSale[]>(this.readOfflineQueue());
  readonly syncing = signal(false);
  readonly lastSyncedAt = signal('');

  // Sales History / Report by Invoice ID
  invoiceSearch = '';
  readonly invoiceSortKey = signal<'date-desc' | 'date-asc' | 'total-desc' | 'total-asc' | 'items-desc' | 'id-asc' | 'id-desc'>('date-desc');
  readonly salesHistory = signal<SalesHistoryRow[]>([]);
  readonly filteredSalesHistory = computed(() => {
    const q = this.invoiceSearch.trim().toLowerCase();
    const list = !q
      ? [...this.salesHistory()]
      : this.salesHistory().filter(
          (s) => s.receiptNumber.toLowerCase().includes(q) || s.id.toLowerCase().includes(q)
        );
    switch (this.invoiceSortKey()) {
      case 'date-asc':
        return list.sort((a, b) => a.completedAt.localeCompare(b.completedAt));
      case 'total-desc':
        return list.sort((a, b) => b.totalAmount - a.totalAmount);
      case 'total-asc':
        return list.sort((a, b) => a.totalAmount - b.totalAmount);
      case 'items-desc':
        return list.sort((a, b) => b.items.length - a.items.length);
      case 'id-asc':
        return list.sort((a, b) => a.receiptNumber.localeCompare(b.receiptNumber));
      case 'id-desc':
        return list.sort((a, b) => b.receiptNumber.localeCompare(a.receiptNumber));
      default:
        return list.sort((a, b) => b.completedAt.localeCompare(a.completedAt));
    }
  });
  readonly filteredSalesHistoryTotal = computed(() =>
    +this.filteredSalesHistory().reduce((sum, s) => sum + (Number(s.totalAmount) || 0), 0).toFixed(2)
  );

  readonly clockTime = signal('');
  readonly clockDate = signal('');

  readonly catalog = signal<CatalogItem[]>([]);

  readonly cart = signal<PosCartLine[]>([]);

  readonly filteredCatalog = computed(() => {
    const cat = this.selectedCategory();
    const q = this.searchQuery.trim().toLowerCase();
    return this.catalog().filter((item) => {
      const catMatch = cat === 'All Items' || item.category === cat;
      const qMatch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.barcode.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q);
      return catMatch && qMatch;
    });
  });

  readonly totalItems = computed(() => this.cart().reduce((sum, l) => sum + l.quantity, 0));

  // Subtotal strictly before discounts & tax
  readonly grossSubtotal = computed(() => this.cart().reduce((sum, l) => sum + l.item.price * l.quantity, 0));

  readonly totalDiscount = computed(() =>
    this.cart().reduce((sum, l) => sum + (Number(l.itemDiscount) || 0), 0) + (Number(this.manualDiscount) || 0)
  );

  readonly taxableBase = computed(() => Math.max(0, this.grossSubtotal() - this.totalDiscount()));
  readonly taxAmount = computed(() => +(this.taxableBase() * ((Number(this.taxRatePercent) || 0) / 100)).toFixed(2));
  readonly grandTotal = computed(() => +(this.taxableBase() + this.taxAmount()).toFixed(2));
  readonly changeDue = computed(() => Math.max(0, (Number(this.cashReceived) || 0) - this.grandTotal()));
  readonly splitCardAmount = computed(() => Math.max(0, this.grandTotal() - (Number(this.splitCashAmount) || 0)));

  readonly themes = [
    { key: 'navy-blue', label: 'Navy Blue', navy: '#0b1b3a', accent: '#1a73e8', accentDark: '#1558b0', soft: '#eff6ff' },
    { key: 'white-light', label: 'White (No Color)', navy: '#ffffff', accent: '#1a73e8', accentDark: '#1558b0', soft: '#eff6ff' },
    { key: 'forest-green', label: 'Forest Green', navy: '#0f2d21', accent: '#16a34a', accentDark: '#15803d', soft: '#e8f7ee' },
    { key: 'indigo-slate', label: 'Indigo Slate', navy: '#0e1326', accent: '#6366f1', accentDark: '#4f46e5', soft: '#eef2ff' },
    { key: 'coral-warm', label: 'Coral Warm', navy: '#2c1810', accent: '#ff6634', accentDark: '#e85120', soft: '#fff1eb' },
    { key: 'charcoal-teal', label: 'Charcoal Teal', navy: '#0f262c', accent: '#0d9488', accentDark: '#0f766e', soft: '#e6f7f5' },
  ];
  readonly selectedTheme = signal('forest-green');

  applyTheme(key: string): void {
    const t = this.themes.find((x) => x.key === key) ?? this.themes[2];
    this.selectedTheme.set(t.key);
    localStorage.setItem('pos_portal_theme', t.key);
    const root = document.documentElement;
    root.style.setProperty('--green', t.accent);
    root.style.setProperty('--green-dark', t.accentDark);
    root.style.setProperty('--green-soft', t.soft);
    const host = document.querySelector('app-root') as HTMLElement | null;
    if (host) {
      host.style.setProperty('--green', t.accent);
      host.style.setProperty('--green-dark', t.accentDark);
      host.style.setProperty('--green-soft', t.soft);
    }
  }

  ngOnInit(): void {
    const saved = localStorage.getItem('pos_portal_theme');
    if (saved) this.applyTheme(saved);
    this.updateClock();
    this.clockTimer = setInterval(() => this.updateClock(), 1000);

    this.api.getApiHealth().subscribe({
      next: () => this.apiOnline.set(true),
      error: () => this.apiOnline.set(false),
    });

    this.loadShifts();

    this.http
      .get<{ id: string; name: string }[]>(`${API_GATEWAY_BASE_URL}/products/categories?businessId=${encodeURIComponent(this.businessId)}`)
      .subscribe({
        next: (cats) => {
          const catMap = new Map(cats.map((c) => [c.id, c.name]));
          this.api.getProducts(this.businessId).subscribe({
            next: (liveProducts: ProductDto[]) => {
              this.http
                .get<{ productId: string; quantityOnHand: number }[]>(
                  `${API_GATEWAY_BASE_URL}/inventory/balances?warehouseId=${encodeURIComponent(this.warehouseId)}`
                )
                .subscribe({
                  next: (balances) => {
                    const stockMap = new Map(balances.map((b) => [b.productId, Number(b.quantityOnHand)]));
                    const mapped: CatalogItem[] = liveProducts.map((p) => {
                      const visual = this.visualForProduct(p.name, p.sku);
                      return {
                        id: p.id,
                        name: p.name,
                        sku: p.sku,
                        barcode: p.barcode,
                        category: catMap.get(p.categoryId) ?? 'Groceries',
                        price: p.basePrice,
                        stock: stockMap.get(p.id) ?? 0,
                        icon: visual.icon,
                        tint: visual.tint,
                        isLive: true,
                      };
                    });
                    this.catalog.set(mapped);
                  },
                });
            },
          });
        },
      });
  }

  ngOnDestroy(): void {
    if (this.clockTimer) clearInterval(this.clockTimer);
  }

  handleSideNav(key: string): void {
    if (key === 'returns') {
      this.showReturnModal.set(true);
      return;
    }
    if (key === 'shifts') {
      this.openShiftView();
      return;
    }
    if (key === 'history') {
      this.activeSide.set('history');
      this.loadSalesHistory();
      return;
    }
    this.activeSide.set(key);
  }

  toggleInvoiceSort(col: 'id' | 'date' | 'items' | 'total'): void {
    const cur = this.invoiceSortKey();
    if (col === 'id') this.invoiceSortKey.set(cur === 'id-asc' ? 'id-desc' : 'id-asc');
    else if (col === 'date') this.invoiceSortKey.set(cur === 'date-desc' ? 'date-asc' : 'date-desc');
    else if (col === 'total') this.invoiceSortKey.set(cur === 'total-desc' ? 'total-asc' : 'total-desc');
    else if (col === 'items') this.invoiceSortKey.set('items-desc');
  }

  invoiceSortArrow(col: 'id' | 'date' | 'items' | 'total'): string {
    const cur = this.invoiceSortKey();
    if (col === 'id') return cur === 'id-asc' ? '▲' : cur === 'id-desc' ? '▼' : '↕';
    if (col === 'date') return cur === 'date-asc' ? '▲' : cur === 'date-desc' ? '▼' : '↕';
    if (col === 'total') return cur === 'total-asc' ? '▲' : cur === 'total-desc' ? '▼' : '↕';
    if (col === 'items') return cur === 'items-desc' ? '▼' : '↕';
    return '';
  }

  loadSalesHistory(): void {
    this.http
      .get<SalesHistoryRow[]>(`${API_GATEWAY_BASE_URL}/sales?businessId=${encodeURIComponent(this.businessId)}`)
      .subscribe({
        next: (rows) => this.salesHistory.set(rows),
        error: () => this.showMessage('Unable to load sales history from API.', true),
      });
  }

  paymentMethodLabel(payments: { method: number; amount: number }[]): string {
    if (!payments?.length) return '—';
    const names = payments.map((p) => (p.method === 1 ? 'Cash' : p.method === 2 ? 'Card' : p.method === 3 ? 'Bank' : 'QR'));
    return [...new Set(names)].join(' + ');
  }

  reprintInvoice(s: SalesHistoryRow): void {
    const lines: PosCartLine[] = s.items.map((it) => {
      const cat = this.catalog().find((p) => p.id === it.productId);
      return {
        item: cat ?? {
          id: it.productId, name: `Product ${it.productId.slice(0, 6)}`, sku: '—', barcode: '—',
          category: 'General', price: it.unitPrice, stock: 0, icon: '📦', tint: '#f3f4f6', isLive: true,
        },
        quantity: it.quantity,
        itemDiscount: it.discountAmount,
      };
    });

    this.confirmError.set('');
    this.receipt.set({
      receiptNumber: s.receiptNumber,
      date: new Date(s.completedAt).toLocaleString(),
      cashier: this.cashierName,
      register: `${this.registerCode} (${this.drawerCode})`,
      customer: 'Customer',
      paymentSummary: this.paymentMethodLabel(s.payments),
      lines,
      subtotal: s.subtotal,
      discount: s.discountTotal,
      tax: s.taxTotal,
      grandTotal: s.totalAmount,
      change: 0,
    });
  }

  startReturnForInvoice(s: SalesHistoryRow): void {
    this.returnSaleId = s.id;
    this.returnAmount = s.totalAmount;
    this.returnReason = `Return for ${s.receiptNumber}`;
    this.showReturnModal.set(true);
  }

  openShiftView(): void {
    this.shiftMessage.set('');
    this.activeSide.set('shifts');
    this.loadShifts();
  }

  loadShifts(): void {
    this.api.getAllShifts(this.branchId).subscribe({
      next: (list) => {
        this.shiftHistory.set(list);
        const open = list.find((s) => s.status === 1) ?? null;
        this.activeShift.set(open);
        if (open) {
          this.shiftId = open.id;
          this.countedClosingUsd = open.expectedCash;
          this.countedClosingKhr = 0;
          this.loadShiftSalesTotal(open.id);
        } else {
          this.activeShiftDbSales.set(0);
          this.activeShiftDbTxCount.set(0);
        }
      },
    });
  }

  private loadShiftSalesTotal(shiftId: string): void {
    this.http
      .get<{ totalAmount: number }[]>(`${API_GATEWAY_BASE_URL}/sales?shiftId=${encodeURIComponent(shiftId)}`)
      .subscribe({
        next: (sales) => {
          const total = sales.reduce((sum, s) => sum + (Number(s.totalAmount) || 0), 0);
          this.activeShiftDbSales.set(+total.toFixed(2));
          this.activeShiftDbTxCount.set(sales.length);
        },
        error: () => {
          this.activeShiftDbSales.set(0);
          this.activeShiftDbTxCount.set(0);
        },
      });
  }

  checkInOpenShift(): void {
    this.shiftBusy.set(true);
    this.shiftMessage.set('');
    this.shiftError.set(false);
    const totalFloat = this.totalOpeningFloatUsd();
    this.api.openShift({
      businessId: this.businessId,
      branchId: this.branchId,
      cashierUserId: this.cashierName,
      openingFloat: totalFloat,
      drawerCode: this.drawerCode,
    }).subscribe({
      next: (sh) => {
        this.shiftBusy.set(false);
        this.activeShift.set(sh);
        this.shiftId = sh.id;
        this.activeShiftDbSales.set(0);
        this.activeShiftDbTxCount.set(0);
        this.activeShiftLocalSales.set(0);
        this.activeShiftLocalTxCount.set(0);
        this.countedClosingUsd = sh.expectedCash;
        this.countedClosingKhr = 0;
        const depositUsd = Number(this.openingFloatUsd) || 0;
        const depositKhr = Number(this.openingFloatKhr) || 0;
        const rate = Math.max(1, Number(this.exchangeRate) || 4100);
        this.shiftMessage.set(
          `Checked in! Deposited ${this.formatUsd(depositUsd)} + ${this.formatKhr(depositKhr)} (total ${this.formatUsd(totalFloat)}).`
        );
        this.openShiftReport.set({
          shiftId: sh.id,
          shiftName: `SHIFT-${sh.id.slice(0, 6).toUpperCase()}`,
          openedAt: new Date(sh.openedAt || Date.now()).toLocaleString(),
          cashier: sh.cashierUserId,
          register: this.registerCode,
          drawer: sh.drawerCode,
          depositUsd,
          depositKhr,
          exchangeRate: rate,
          totalUsd: totalFloat,
        });
        this.loadShifts();
      },
      error: (err) => {
        this.shiftBusy.set(false);
        this.shiftError.set(true);
        this.shiftMessage.set(err?.error?.error ?? 'Failed to open shift.');
      },
    });
  }

  closeActiveShift(): void {
    const sh = this.activeShift();
    if (!sh) return;
    this.shiftBusy.set(true);
    this.shiftMessage.set('');
    this.shiftError.set(false);
    const totalCounted = this.totalCountedClosingUsd();
    const countedUsd = Number(this.countedClosingUsd) || 0;
    const countedKhr = Number(this.countedClosingKhr) || 0;
    const rate = Math.max(1, Number(this.exchangeRate) || 4100);
    this.api.closeShift(sh.id, totalCounted).subscribe({
      next: (closed) => {
        this.shiftBusy.set(false);
        this.activeShift.set(null);
        this.shiftId = '';
        const variance = +(totalCounted - closed.expectedCash).toFixed(2);
        this.shiftMessage.set(
          `Shift closed. Counted ${this.formatUsd(totalCounted)} (${this.formatUsd(countedUsd)} + ${this.formatKhr(countedKhr)}). Variance: ${variance >= 0 ? '+' : ''}${this.formatUsd(variance)}.`
        );
        this.closeShiftReport.set({
          shiftId: closed.id,
          shiftName: `SHIFT-${closed.id.slice(0, 6).toUpperCase()}`,
          userName: closed.cashierUserId,
          register: this.registerCode,
          drawer: closed.drawerCode,
          openedAt: new Date(closed.openedAt || sh.openedAt || Date.now()).toLocaleString(),
          closedAt: new Date(closed.closedAt || Date.now()).toLocaleString(),
          depositMoneyUsd: closed.openingFloat,
          totalSaleUsd: Math.max(this.activeShiftTotalSales(), closed.cashSalesTotal),
          totalRefundUsd: closed.cashRefundsTotal,
          expectedCashUsd: closed.expectedCash,
          countedUsd,
          countedKhr,
          totalCountedUsd: totalCounted,
          varianceUsd: variance,
          exchangeRate: rate,
        });
        this.activeShiftLocalSales.set(0);
        this.activeShiftLocalTxCount.set(0);
        this.loadShifts();
      },
      error: (err) => {
        this.shiftBusy.set(false);
        this.shiftError.set(true);
        this.shiftMessage.set(err?.error?.error ?? 'Failed to close shift.');
      },
    });
  }

  private updateClock(): void {
    const now = new Date();
    this.clockTime.set(now.toLocaleTimeString('en-US', { hour12: true }));
    this.clockDate.set(now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }));
  }

  handleScanOrSearch(): void {
    if (!this.ensureShiftOpen()) return;

    const q = this.searchQuery.trim();
    if (!q) return;

    const lower = q.toLowerCase();
    const localMatch = this.catalog().find(
      (p) => p.barcode === q || p.sku.toLowerCase() === lower || p.name.toLowerCase() === lower
    );
    if (localMatch) {
      this.addToCart(localMatch);
      this.searchQuery = '';
      return;
    }

    this.api.findProductByBarcode(this.businessId, q).subscribe({
      next: (p) => {
        this.addToCart({
          id: p.id, name: p.name, sku: p.sku, barcode: p.barcode,
          category: 'Beverages', price: p.basePrice, stock: 17, icon: '☕', tint: '#e8f7ee', isLive: true,
        });
        this.searchQuery = '';
      },
      error: () => this.showMessage(`No product matched "${q}".`, true),
    });
  }

  addToCart(item: CatalogItem): void {
    if (!this.ensureShiftOpen()) return;

    const current = this.catalog().find((p) => p.id === item.id);
    const availableStock = current ? current.stock : item.stock;
    if (availableStock <= 0) {
      this.showMessage(`Out of stock: "${item.name}" has 0 available.`, true);
      this.focusBarcodeScanner();
      return;
    }

    // Cut 1 unit from available catalog stock immediately
    this.adjustCatalogStock(item.id, -1);

    this.statusMessage.set('');
    this.cart.update((lines) => {
      const found = lines.find((l) => l.item.id === item.id);
      if (found) {
        return lines.map((l) =>
          l.item.id === item.id
            ? { ...l, item: { ...l.item, stock: availableStock - 1 }, quantity: l.quantity + 1 }
            : l
        );
      }
      return [...lines, { item: { ...item, stock: availableStock - 1 }, quantity: 1, itemDiscount: 0 }];
    });

    this.focusBarcodeScanner();
  }

  private adjustCatalogStock(productId: string, delta: number): void {
    this.catalog.update((items) =>
      items.map((p) => (p.id === productId ? { ...p, stock: Math.max(0, p.stock + delta) } : p))
    );
  }

  private focusBarcodeScanner(): void {
    setTimeout(() => this.barcodeInput?.nativeElement.focus(), 50);
  }

  private ensureShiftOpen(): boolean {
    if (this.activeShift()) return true;
    this.showMessage('Please check in and open a shift before adding items to a sale.', true);
    this.shiftError.set(true);
    this.shiftMessage.set('Please check in and open a shift before adding items to a sale.');
    this.activeSide.set('shifts');
    this.loadShifts();
    return false;
  }

  updateQty(id: string, delta: number): void {
    if (delta > 0) {
      const product = this.catalog().find((p) => p.id === id);
      if (!product || product.stock <= 0) {
        this.showMessage(`Out of stock: no more units available for "${product?.name ?? 'item'}".`, true);
        return;
      }
      this.adjustCatalogStock(id, -delta);
    } else if (delta < 0) {
      this.adjustCatalogStock(id, -delta); // restore to available stock
    }

    this.cart.update((lines) =>
      lines.map((l) => (l.item.id === id ? { ...l, quantity: l.quantity + delta } : l)).filter((l) => l.quantity > 0)
    );
  }

  updateItemDiscount(id: string, value: number): void {
    const disc = Math.max(0, Number(value) || 0);
    this.cart.update((lines) => lines.map((l) => (l.item.id === id ? { ...l, itemDiscount: disc } : l)));
  }

  removeItem(id: string): void {
    const removed = this.cart().find((l) => l.item.id === id);
    if (removed) {
      this.adjustCatalogStock(id, removed.quantity);
    }
    this.cart.update((lines) => lines.filter((l) => l.item.id !== id));
  }

  lineTotal(line: PosCartLine): number {
    return Math.max(0, line.item.price * line.quantity - line.itemDiscount);
  }

  isLineOutOfStock(line: PosCartLine): boolean {
    const prod = this.catalog().find((p) => p.id === line.item.id);
    // Out of stock when remaining catalog stock hits 0 or was synced below required quantity
    return !prod || prod.stock <= 0 || line.item.stock < 0;
  }

  holdSale(): void {
    const lines = this.cart();
    if (!lines.length) return;
    const held: HeldSale = {
      id: `HOLD-${String(this.heldSales().length + 1).padStart(3, '0')}`,
      time: new Date().toLocaleTimeString(),
      customer: this.selectedCustomer,
      lines: [...lines],
      manualDiscount: this.manualDiscount,
    };
    this.heldSales.update((list) => [held, ...list]);
    // Keep stock reserved/cut while the order is on hold!
    this.clearCart(false);
    this.showMessage(`Saved as ${held.id} (stock remains reserved). Open "Held Sales" to resume.`, false);
  }

  resumeHeldSale(h: HeldSale): void {
    this.cart.set(h.lines);
    this.selectedCustomer = h.customer;
    this.manualDiscount = h.manualDiscount;
    // Remove from held list WITHOUT restoring stock (it is moving back into the active cart)
    this.heldSales.update((list) => list.filter((x) => x.id !== h.id));
    this.activeSide.set('pos');
  }

  deleteHeldSale(id: string): void {
    const removed = this.heldSales().find((h) => h.id === id);
    if (removed) {
      // Restore reserved stock when a held order is discarded
      for (const line of removed.lines) {
        this.adjustCatalogStock(line.item.id, line.quantity);
      }
    }
    this.heldSales.update((list) => list.filter((h) => h.id !== id));
  }

  clearCart(restoreStock = true): void {
    if (restoreStock) {
      for (const line of this.cart()) {
        this.adjustCatalogStock(line.item.id, line.quantity);
      }
    }
    this.cart.set([]);
    this.manualDiscount = 0;
    this.cashReceived = 0;
    this.splitCashAmount = 0;
    this.statusMessage.set('');
  }

  payAndPrint(): void {
    const lines = this.cart();
    if (!lines.length) return;

    const allLive = lines.every((l) => l.item.isLive);
    if (allLive && !this.shiftId) {
      this.showMessage('Please check in and open a shift before completing a live sale.', true);
      this.openShiftView();
      return;
    }

    this.confirmError.set('');

    const paymentSummary =
      this.paymentMode() === 'split'
        ? `Split (Cash $${this.splitCashAmount.toFixed(2)} + Card $${this.splitCardAmount().toFixed(2)})`
        : this.paymentMode().toUpperCase();

    // Open confirmation modal FIRST — nothing is committed or cleared until confirmed
    this.receipt.set({
      receiptNumber: `RCP-${Date.now().toString().slice(-8)}`,
      date: new Date().toLocaleString(),
      cashier: this.cashierName,
      register: `${this.registerCode} (${this.drawerCode})`,
      customer: this.selectedCustomer,
      paymentSummary,
      lines: [...lines],
      subtotal: this.grossSubtotal(),
      discount: this.totalDiscount(),
      tax: this.taxAmount(),
      grandTotal: this.grandTotal(),
      change: this.paymentMode() === 'cash' ? this.changeDue() : 0,
    });
  }

  confirmSale(mode: 'noprint' | 'print' | 'digital'): void {
    const r = this.receipt();
    if (!r) return;

    const finish = (msg?: string) => {
      if (mode === 'print') {
        window.print();
      }
      this.submitting.set(false);
      this.receipt.set(null);
      this.clearCart(false); // keep stock cut on completed sale
      if (mode === 'digital') {
        this.showMessage(`Sale confirmed — digital receipt ${r.receiptNumber} sent to ${r.customer}.`, false);
      } else if (msg) {
        this.showMessage(msg, false);
      } else {
        this.showMessage(`Sale ${r.receiptNumber} confirmed.`, false);
      }
      this.focusBarcodeScanner();
    };

    const allLive = r.lines.every((l) => l.item.isLive);
    if (!allLive) {
      // Check demo item stock isn't negative / out of stock before confirming
      const invalid = r.lines.find((l) => l.item.stock < 0 || l.quantity <= 0);
      if (invalid) {
        this.confirmError.set(`Out of stock: "${invalid.item.name}" is no longer available.`);
        return;
      }
      this.activeShiftLocalSales.update((v) => +(v + r.grandTotal).toFixed(2));
      this.activeShiftLocalTxCount.update((c) => c + 1);
      finish(`Sale ${r.receiptNumber} confirmed${mode === 'print' ? ' & printed' : ' (no print)'}.`);
      return;
    }

    // Re-check real PostgreSQL stock BEFORE confirming payment
    this.confirmError.set('');
    this.submitting.set(true);
    this.http
      .get<{ productId: string; quantityOnHand: number }[]>(
        `${API_GATEWAY_BASE_URL}/inventory/balances?warehouseId=${encodeURIComponent(this.warehouseId)}`
      )
      .subscribe({
        next: (balances) => {
          const stockMap = new Map(balances.map((b) => [b.productId, Number(b.quantityOnHand)]));
          const shortages: string[] = [];

          for (const line of r.lines) {
            const avail = stockMap.get(line.item.id) ?? 0;
            if (avail < line.quantity) {
              shortages.push(`${line.item.name} (need ${line.quantity}, available ${avail})`);
            }
          }

          if (shortages.length > 0) {
            this.submitting.set(false);
            this.confirmError.set(`Cannot confirm — out of stock / insufficient: ${shortages.join(', ')}.`);
            // Sync catalog stock to actual DB values
            this.catalog.update((items) =>
              items.map((p) => (stockMap.has(p.id) ? { ...p, stock: stockMap.get(p.id)! } : p))
            );
            return;
          }

          submitLiveSale();
        },
        error: () => {
          // If server is unreachable, still allow offline queueing flow below
          submitLiveSale();
        },
      });

    const submitLiveSale = () => {
    const idempotencyKey = `pos-${crypto.randomUUID()}`;
    const payments =
      this.paymentMode() === 'split'
        ? [
            { method: 1, amount: +this.splitCashAmount, currency: 'USD' },
            { method: 2, amount: this.splitCardAmount(), currency: 'USD' },
          ]
        : [
            {
              method: this.paymentMode() === 'cash' ? 1 : this.paymentMode() === 'card' ? 2 : 4,
              amount: r.grandTotal,
              currency: 'USD',
            },
          ];

    const payload = {
      businessId: this.businessId,
      branchId: this.branchId,
      shiftId: this.shiftId,
      cashierUserId: this.cashierName,
      idempotencyKey,
      items: r.lines.map((l) => ({
        productId: l.item.id,
        warehouseId: this.warehouseId,
        quantity: l.quantity,
        unitPrice: l.item.price,
        discountAmount: l.itemDiscount,
        taxAmount: +(
          Math.max(0, l.item.price * l.quantity - l.itemDiscount) *
          ((Number(this.taxRatePercent) || 0) / 100)
        ).toFixed(2),
      })),
      payments,
    };

    this.api.completeSale(payload).subscribe({
      next: () => {
        this.lastSyncedAt.set(new Date().toLocaleTimeString());
        if (this.shiftId) this.loadShiftSalesTotal(this.shiftId);
        finish(`Sale ${r.receiptNumber} saved to PostgreSQL${mode === 'print' ? ' & printed' : ''}.`);
      },
      error: (err) => {
        if (err?.status === 0) {
          this.enqueueOfflineSale({
            idempotencyKey,
            receiptNumber: r.receiptNumber,
            queuedAt: new Date().toLocaleTimeString(),
            grandTotal: r.grandTotal,
            payload,
            lastError: 'Server unreachable — queued offline',
          });
          this.apiOnline.set(false);
          finish(`Offline: ${r.receiptNumber} saved to Offline Queue (will sync when online).`);
          return;
        }
        this.submitting.set(false);
        this.confirmError.set(err?.error?.error ?? 'Sale failed. Check Store.Api and open shift ID.');
      },
    });
    };
  }

  cancelReceiptModal(): void {
    this.confirmError.set('');
    this.receipt.set(null);
    this.focusBarcodeScanner();
  }

  printReceipt(): void {
    window.print();
  }

  printOpenShiftReport(): void {
    window.print();
    this.openShiftReport.set(null);
    this.activeSide.set('pos');
  }

  printCloseShiftReport(): void {
    window.print();
    this.closeShiftReport.set(null);
  }

  closeOpenShiftReport(): void {
    this.openShiftReport.set(null);
    this.activeSide.set('pos');
  }

  sendDigitalReceipt(r: ReceiptData): void {
    this.showMessage(`Digital receipt ${r.receiptNumber} queued for ${r.customer}.`, false);
    this.receipt.set(null);
  }

  submitReturn(): void {
    if (!this.returnSaleId.trim() || this.returnAmount <= 0) {
      this.showMessage('Enter a valid Sale ID and refund amount.', true);
      return;
    }
    this.http
      .post(`${API_GATEWAY_BASE_URL}/sales/${encodeURIComponent(this.returnSaleId.trim())}/refund`, {
        shiftId: this.shiftId,
        refundAmount: this.returnAmount,
        reason: this.returnReason,
        refundedBy: this.cashierName,
        idempotencyKey: `refund-${crypto.randomUUID()}`,
      })
      .subscribe({
        next: () => {
          this.showReturnModal.set(false);
          this.showMessage(`Refund of $${this.returnAmount.toFixed(2)} processed.`, false);
          this.returnSaleId = '';
          this.returnAmount = 0;
        },
        error: (err) => {
          this.showMessage(err?.error?.error ?? 'Refund failed. Verify the Sale ID and open shift.', true);
        },
      });
  }

  private readOfflineQueue(): OfflineQueuedSale[] {
    try {
      const raw = localStorage.getItem('store_pos_offline_queue');
      return raw ? (JSON.parse(raw) as OfflineQueuedSale[]) : [];
    } catch {
      return [];
    }
  }

  private persistOfflineQueue(items: OfflineQueuedSale[]): void {
    this.offlineQueue.set(items);
    try {
      localStorage.setItem('store_pos_offline_queue', JSON.stringify(items));
    } catch {
      // ignore storage quota errors
    }
  }

  private enqueueOfflineSale(item: OfflineQueuedSale): void {
    this.persistOfflineQueue([item, ...this.offlineQueue()]);
  }

  removeOfflineItem(key: string): void {
    this.persistOfflineQueue(this.offlineQueue().filter((q) => q.idempotencyKey !== key));
  }

  syncOfflineQueue(): void {
    const queue = [...this.offlineQueue()];
    if (!queue.length || this.syncing()) return;
    this.syncing.set(true);

    let remaining = [...queue];
    let done = 0;

    const finishOne = () => {
      done++;
      if (done === queue.length) {
        this.persistOfflineQueue(remaining);
        this.syncing.set(false);
        if (remaining.length === 0) {
          this.apiOnline.set(true);
          this.lastSyncedAt.set(new Date().toLocaleTimeString());
          if (this.shiftId) this.loadShiftSalesTotal(this.shiftId);
        }
      }
    };

    for (const item of queue) {
      this.api.completeSale(item.payload).subscribe({
        next: () => {
          remaining = remaining.filter((r) => r.idempotencyKey !== item.idempotencyKey);
          finishOne();
        },
        error: (err) => {
          remaining = remaining.map((r) =>
            r.idempotencyKey === item.idempotencyKey
              ? { ...r, lastError: err?.error?.error ?? 'Still unreachable' }
              : r
          );
          finishOne();
        },
      });
    }
  }

  private visualForProduct(name: string, sku: string): { icon: string; tint: string } {
    const n = name.toLowerCase();
    if (n.includes('coffee')) return { icon: '☕', tint: '#e8f7ee' };
    if (n.includes('belt')) return { icon: '🥋', tint: '#f3f4f6' };
    if (n.includes('jeans')) return { icon: '👖', tint: '#eff6ff' };
    if (n.includes('cola')) return { icon: '🥤', tint: '#fef2f2' };
    if (n.includes('dress')) return { icon: '👗', tint: '#fdf2f8' };
    if (n.includes('low stock')) return { icon: '⚠️', tint: '#ecfdf5' };
    if (n.includes('t-shirt')) return { icon: '👕', tint: '#f3f4f6' };
    if (n.includes('milk')) return { icon: '🥛', tint: '#f0f9ff' };
    if (n.includes('water')) return { icon: '💧', tint: '#ecfeff' };
    if (n.includes('juice')) return { icon: '🧃', tint: '#fff7ed' };
    if (n.includes('power')) return { icon: '🔋', tint: '#f5f3ff' };
    if (n.includes('rice')) return { icon: '🌾', tint: '#fefce8' };
    if (n.includes('sugar')) return { icon: '🧂', tint: '#f9fafb' };
    if (n.includes('sunglass')) return { icon: '🕶', tint: '#f3f4f6' };
    if (n.includes('usb')) return { icon: '🔌', tint: '#eef2ff' };
    if (n.includes('watch')) return { icon: '⌚', tint: '#fef9c3' };
    if (sku.startsWith('BEV')) return { icon: '🥤', tint: '#fef2f2' };
    return { icon: '📦', tint: '#f3f4f6' };
  }

  private formatUsd(value: number): string {
    return `$${(Number(value) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  private formatKhr(value: number): string {
    return `៛${Math.round(Number(value) || 0).toLocaleString('en-US')}`;
  }

  private showMessage(msg: string, isError: boolean): void {
    this.statusMessage.set(msg);
    this.statusIsError.set(isError);
  }
}
