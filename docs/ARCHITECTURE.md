# Store Management System — Architecture Blueprint

## 1. Scope & Strategic Decisions

| Decision | Choice | Architectural Impact |
| --- | --- | --- |
| **Store topology** | Multiple stores & branches | `BusinessId`, `BranchId`, and `WarehouseId` scoping on operational data from day 1. |
| **Deployment model** | Hybrid (cloud + local branch server) | Client/edge-generated `UUIDv7` IDs, idempotency keys, transactional outbox, and cursor-based sync queue so local stores operate offline and sync safely to the cloud. |
| **Evolution strategy** | Modular monolith first, then microservices | Strict Clean Architecture modules with isolated PostgreSQL schemas and `DbContext` instances; inter-module communication strictly via contracts & integration events (in-process today, Apache Kafka when extracted). |

---

## 2. Technology Stack (.NET 10 LTS)

| Layer | Technology |
| --- | --- |
| Backend | C# / ASP.NET Core Web API |
| Framework | **.NET 10 (LTS)** |
| Frontend | Angular (monorepo workspace: 3 apps + shared libs) |
| UI Framework | Angular Material / Tailwind CSS |
| API Gateway | YARP Reverse Proxy |
| Authentication | Keycloak (OIDC / OAuth 2.0) |
| Authorization | JWT + Role-Based & Permission-Based Access Control (RBAC) |
| Database | PostgreSQL (schema-per-module now; database-per-service at scale) |
| Cache | Redis (read-through / barcode & price lookup cache — never source of truth) |
| Message Broker | Apache Kafka (async event backbone with Transactional Outbox) |
| File Storage | MinIO / Amazon S3 |
| ORM | Entity Framework Core |
| Service Discovery | Consul (optional when split into microservices / multi-node) |
| Configuration | Centralized .NET Configuration (`IOptions`, env vars, optional Consul KV / Steeltoe) |
| Logging | Serilog (structured JSON logs) |
| Monitoring | Prometheus + Grafana |
| API Documentation | OpenAPI (`Microsoft.AspNetCore.OpenApi`) / Swagger UI |
| Containerization | Docker & Docker Compose |
| CI/CD | GitHub Actions |

### Reference Architecture Mapping

| Reference (Java/Spring) | Implementation (.NET / C#) |
| --- | --- |
| Java 25 | C# |
| Spring Boot 4 | ASP.NET Core Web API (.NET 10) |
| Spring Cloud Gateway | YARP Reverse Proxy |
| Angular | Angular |
| PostgreSQL | PostgreSQL |
| Apache Kafka | Apache Kafka |
| Redis | Redis |
| MinIO / S3 | MinIO / S3 |
| Keycloak | Keycloak |
| Consul | Consul |
| Config Server | Centralized .NET Configuration |

---

## 3. Modular Monolith (Phase 1) → Target 14 Microservices

Start with **6 cohesive modules** inside a single deployable host (`Store.Api`), plus building blocks. Extract into standalone services when team/load warrants it:

| Phase 1 Module | PostgreSQL Schema | Future Microservices & Databases |
| --- | --- | --- |
| **IdentityAccess** | `identity_access` | User Service (`UserDb`), Access Control Service (`AccessControlDb`) |
| **Business** | `business` | Business Service (`BusinessDb`), Subscription Service (`SubscriptionDb`) |
| **Product** | `product` | Product Service (`ProductDb`), Reference Data Service (`ReferenceDataDb`), Media Service (`MediaDb`) |
| **Inventory** | `inventory` | Inventory Service (`InventoryDb`) |
| **Purchase** | `purchase` | Purchase Service (`PurchaseDb`), Partner Service (`PartnerDb`) |
| **SalesPayment** | `sales_payment` | Sales Service (`SalesDb`), Payment Service (`PaymentDb`), Reporting (`ReportingDb`), Notification (`NotificationDb`) |

### Database Rules

1. Each module/service exclusively owns its PostgreSQL schema (or database).
2. No cross-schema foreign keys or direct table reads/writes across module boundaries.
3. Cross-module communication uses public contracts or integration events (`Store.Contracts`).
4. Redis is used only for caching frequently read data (e.g., barcode → product/price lookups), never as the primary database.
5. Reporting read models will be consolidated in `ReportingDb` (or `reporting` schema initially).
6. Schema evolution is managed exclusively via Entity Framework Core migrations per module.

---

## 4. Core Business Capabilities & Workflows

### Additional Business Functions
- Multiple stores & branches; multiple warehouses per store
- Barcode scanning & product variants (size, color, etc.)
- Price levels & promotions
- Cash drawer management & cashier shift open/close
- Inter-branch stock transfers
- Purchase returns & sales returns
- Low-stock alerts
- Daily sales closing & profit/loss (P&L) reporting
- Immutable audit trail for product creation, price edits, stock adjustments, refunds, and shift closings

### Key Event-Driven Workflows

#### A. Product Creation
1. Admin creates a product via `admin-portal` / `owner-portal`.
2. Media is uploaded to MinIO / S3 via Media module (returns object key / `mediaId`).
3. **Product** module persists SKU, barcode, category, variants, and pricing in PostgreSQL + writes `ProductCreatedEvent` to the **Transactional Outbox**.
4. Event bus (in-process → Kafka) publishes `ProductCreatedEvent`.
5. **Inventory** module consumes the event and initializes the product for warehouse operations.

#### B. Purchase & Stock Receiving
1. Owner/purchasing staff creates a purchase order in **Purchase** module.
2. Supplier delivers goods; staff confirms received quantities (with `warehouseId`, `branchId`, `unitCost`, `receiptId` idempotency key).
3. **Purchase** persists the receipt and publishes `GoodsReceivedEvent`.
4. **Inventory** updates stock balances and records immutable stock movements (average cost/FIFO).
5. **Reporting** updates purchasing read models.

#### C. POS Sales Workflow
1. Cashier authenticates into `pos-app` and opens a cashier shift / cash drawer.
2. Barcode scan resolves product & price (accelerated via Redis cache).
3. Cart calculates subtotal, discounts, and taxes.
4. Payment is recorded & confirmed (cash, bank, QR) with a unique idempotency key.
5. **SalesPayment** completes the sale atomically and emits `SaleCompletedEvent` + `PaymentCompletedEvent` via Outbox.
6. **Inventory** deducts sold quantities (and emits `LowStockDetectedEvent` if below reorder threshold).
7. **Reporting** and **Notification** consume the events.

---

## 5. Hybrid Cloud + Local Server Strategy

To let branches keep operating during internet outages:

1. **Globally unique IDs:** Every entity uses `Guid.CreateVersion7()` (`UUIDv7`) generated at the origin node to avoid primary-key collisions during sync.
2. **Idempotency:** Every mutating command (especially POS sales, payments, goods receiving, stock adjustments) carries a client-generated `IdempotencyKey`.
3. **Transactional Outbox:** Every state change that must replicate writes an outbox row in the same PostgreSQL transaction (`outbox_messages`).
4. **Store-and-Forward Sync:** A background sync worker pushes pending outbox batches from the local branch server to the cloud API (`POST /api/v1/sync/push`) and pulls master-data deltas (`GET /api/v1/sync/pull?cursor=...`) for products, prices, promotions, users, and permissions.
5. **Conflict Resolution:**
   - Master data (catalog, prices, roles): Cloud is authoritative (last-write-wins with version stamp).
   - Append-only operational events (sales, payments, cash movements, stock movements): Never overwritten—replayed idempotently on the cloud.

---

## 6. Security & RBAC

### Core Roles
| Role | Access |
| --- | --- |
| Super Admin | All system administration |
| Business Owner | Business & branch management |
| Store Manager | Store operations |
| Inventory Manager | Inventory & purchasing |
| Cashier | POS & sales |
| Accountant | Payments & financial reports |
| Sales Staff | Sales operations |

### Permission Naming (`<Resource>.<Action>`)
`Product.View`, `Product.Create`, `Product.Update`, `Product.Delete`, `Inventory.View`, `Inventory.Adjust`, `Sales.Create`, `Sales.Refund`, `Reports.View`

---

## 7. Angular Frontend Architecture

```text
store-management-frontend/
├── apps/
│   ├── owner-portal/     # Dashboard, products, purchasing, inventory, analytics, branches, staff
│   ├── pos-app/          # Barcode scanning, cart, checkout, payment, receipts, cashier shifts
│   └── admin-portal/     # Users, system config, permissions, subscriptions
├── libs/
│   ├── shared/           # Shared Angular utilities & bootstrap helpers
│   ├── auth/             # Keycloak OIDC auth, interceptors, permission guards
│   ├── api/              # Typed HTTP API clients
│   ├── ui/               # Reusable Angular Material / Tailwind components
│   ├── models/           # Shared DTOs & domain interfaces
│   └── utilities/        # Formatting, barcode, currency, date helpers
└── angular.json
```

---

## 8. Development Roadmap

1. **Phase 1 – Foundation:** ASP.NET Core modular monolith, Angular workspace, PostgreSQL, Keycloak auth & RBAC, YARP API Gateway, Docker environment.
2. **Phase 2 – Basic Management:** Business/branches, users, roles/permissions, categories, products/barcodes/variants, suppliers & customers.
3. **Phase 3 – Inventory & Purchasing:** Warehouses, purchase orders, goods receiving, stock adjustments, inter-branch transfers, inventory reports.
4. **Phase 4 – POS & Sales:** POS interface, cart, discounts/taxes, payments, receipt printing, returns/refunds, cashier shift & cash drawer management.
5. **Phase 5 – Advanced Services:** Kafka event integration, extract Reporting/Notification/Media/Subscription services, hybrid sync worker hardening.
6. **Phase 6 – Production:** Prometheus/Grafana dashboards, Serilog aggregation, security testing, backup/restore, performance testing, CI/CD.
