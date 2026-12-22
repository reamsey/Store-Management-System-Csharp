# Store Management System

A multi-store, multi-branch **Store Management System** built as a **.NET 10 Modular Monolith** (designed for hybrid cloud + local branch servers and clean extraction to microservices), paired with an **Angular** monorepo (`owner-portal`, `pos-app`, `admin-portal`) and **YARP** API Gateway.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the complete architecture blueprint.

## Repository Layout

```text
├── docs/
│   └── ARCHITECTURE.md               # Full 12-section architecture blueprint
├── StoreManagementSystem/            # .NET 10 backend solution
│   ├── BuildingBlocks/               # SharedKernel, EventBus, Contracts, Common, Observability
│   ├── Modules/                      # 6 Phase-1 Clean Architecture modules
│   │   ├── IdentityAccess/           # Users, roles, permissions (schema: identity_access)
│   │   ├── Business/                 # Companies, stores, branches (schema: business)
│   │   ├── Product/                  # Products, SKUs, barcodes, pricing (schema: product)
│   │   ├── Inventory/                # Warehouses, stock, movements (schema: inventory)
│   │   ├── Purchase/                 # Suppliers, POs, receiving (schema: purchase)
│   │   └── SalesPayment/             # POS, sales, payments, shifts, returns (schema: sales_payment)
│   ├── Host/Store.Api/               # Modular monolith host API
│   ├── Gateway/Store.ApiGateway/     # YARP Reverse Proxy gateway
│   └── Deployment/                   # docker-compose.yml, Dockerfiles, Prometheus config
└── store-management-frontend/        # Angular monorepo (apps/ + libs/)
```

## Quick Start

### 1. Start infrastructure with Docker Compose

```powershell
cd StoreManagementSystem/Deployment
docker compose up -d postgres redis kafka minio keycloak consul prometheus grafana
```

### 2. Build & run the backend

With Docker:
```powershell
cd StoreManagementSystem/Deployment
docker compose up -d --build store-api api-gateway
```

Or locally (requires [.NET 10 SDK](https://dotnet.microsoft.com/download)):
```powershell
cd StoreManagementSystem
dotnet restore
dotnet run --project Host/Store.Api
dotnet run --project Gateway/Store.ApiGateway
```

### 3. Key local endpoints (via Docker Compose)

| Service | URL |
| --- | --- |
| YARP API Gateway | `http://localhost:5000` |
| Store API (direct) | `http://localhost:5001` |
| OpenAPI / Health | `http://localhost:5000/api/v1/health` |
| Keycloak Admin | `http://localhost:8080` (`admin` / `admin`) |
| MinIO Console | `http://localhost:9001` (`minioadmin` / `minioadmin`) |
| Consul UI | `http://localhost:8500` |
| Prometheus | `http://localhost:9090` |
| Grafana | `http://localhost:3000` (`admin` / `admin`) |

### 4. Frontend workspace

```powershell
cd store-management-frontend
npm install
npx ng serve owner-portal   # or pos-app, admin-portal
```
