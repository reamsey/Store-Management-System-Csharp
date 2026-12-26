using System.Text.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Store.Contracts.Events;
using Store.EventBus;
using Store.Purchase.Application.Contracts;
using Store.Purchase.Domain;
using Store.Purchase.Domain.Entities;
using Store.Purchase.Infrastructure;
using Store.SharedKernel;

namespace Store.Purchase.Api;

public static class PurchaseModule
{
    public static IServiceCollection AddPurchaseModule(this IServiceCollection services, IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("DefaultConnection")
            ?? "Host=localhost;Port=15432;Database=store_management;Username=postgres;Password=postgres";

        services.AddDbContext<PurchaseDbContext>(options =>
            options.UseNpgsql(connectionString, npgsql =>
                npgsql.MigrationsHistoryTable("__ef_migrations_history", PurchaseDomainAssembly.SchemaName)));

        return services;
    }

    public static IEndpointRouteBuilder MapPurchaseEndpoints(this IEndpointRouteBuilder endpoints)
    {
        var group = endpoints.MapGroup("/api/v1/purchases").WithTags("Purchases");

        group.MapGet("/health", () => Results.Ok(new
        {
            module = "Purchase",
            schema = PurchaseDomainAssembly.SchemaName,
            status = "healthy"
        }));

        // Suppliers
        group.MapGet("/suppliers", async (Guid? businessId, PurchaseDbContext db, CancellationToken ct) =>
        {
            var query = db.Suppliers.AsNoTracking();
            if (businessId.HasValue) query = query.Where(s => s.BusinessId == businessId.Value);

            var items = await query
                .OrderBy(s => s.Name)
                .Select(s => new SupplierDto(s.Id, s.BusinessId, s.Code, s.Name, s.ContactName, s.Phone, s.Email, s.Address, s.IsActive))
                .ToListAsync(ct);
            return Results.Ok(items);
        });

        group.MapPost("/suppliers", async (CreateSupplierRequest req, PurchaseDbContext db, CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(req.Code) || string.IsNullOrWhiteSpace(req.Name))
                return Results.BadRequest(new { error = "Code and Name are required." });

            var normalizedCode = req.Code.Trim().ToUpperInvariant();
            var duplicate = await db.Suppliers.AnyAsync(s => s.BusinessId == req.BusinessId && s.Code == normalizedCode, ct);
            if (duplicate)
                return Results.Conflict(new { error = $"Supplier code '{normalizedCode}' already exists." });

            var supplier = new Supplier
            {
                BusinessId = req.BusinessId,
                Code = normalizedCode,
                Name = req.Name.Trim(),
                ContactName = req.ContactName?.Trim(),
                Phone = req.Phone?.Trim(),
                Email = req.Email?.Trim(),
                Address = req.Address?.Trim()
            };

            db.Suppliers.Add(supplier);
            await db.SaveChangesAsync(ct);

            var dto = new SupplierDto(supplier.Id, supplier.BusinessId, supplier.Code, supplier.Name, supplier.ContactName, supplier.Phone, supplier.Email, supplier.Address, supplier.IsActive);
            return Results.Created($"/api/v1/purchases/suppliers/{supplier.Id}", dto);
        });

        group.MapPut("/suppliers/{id:guid}", async (Guid id, UpdateSupplierRequest req, PurchaseDbContext db, CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(req.Code) || string.IsNullOrWhiteSpace(req.Name))
                return Results.BadRequest(new { error = "Code and Name are required." });

            var supplier = await db.Suppliers.FirstOrDefaultAsync(s => s.Id == id, ct);
            if (supplier is null)
                return Results.NotFound(new { error = "Supplier not found." });

            var normalizedCode = req.Code.Trim().ToUpperInvariant();
            var duplicate = await db.Suppliers.AnyAsync(s => s.BusinessId == supplier.BusinessId && s.Id != id && s.Code == normalizedCode, ct);
            if (duplicate)
                return Results.Conflict(new { error = $"Another supplier already uses code '{normalizedCode}'." });

            supplier.Code = normalizedCode;
            supplier.Name = req.Name.Trim();
            supplier.ContactName = req.ContactName?.Trim();
            supplier.Phone = req.Phone?.Trim();
            supplier.Email = req.Email?.Trim();
            supplier.Address = req.Address?.Trim();
            supplier.IsActive = req.IsActive;

            await db.SaveChangesAsync(ct);

            var dto = new SupplierDto(supplier.Id, supplier.BusinessId, supplier.Code, supplier.Name, supplier.ContactName, supplier.Phone, supplier.Email, supplier.Address, supplier.IsActive);
            return Results.Ok(dto);
        });

        group.MapDelete("/suppliers/{id:guid}", async (Guid id, PurchaseDbContext db, CancellationToken ct) =>
        {
            var supplier = await db.Suppliers.FirstOrDefaultAsync(s => s.Id == id, ct);
            if (supplier is null)
                return Results.NotFound(new { error = "Supplier not found." });

            var hasOrders = await db.PurchaseOrders.AnyAsync(o => o.SupplierId == id, ct);
            if (hasOrders)
                return Results.Conflict(new { error = $"Cannot delete supplier '{supplier.Name}' because it has purchase order history. Deactivate it instead." });

            db.Suppliers.Remove(supplier);
            await db.SaveChangesAsync(ct);
            return Results.Ok(new { deleted = true, id });
        });

        // Purchase Orders list
        group.MapGet("/orders", async (Guid? businessId, Guid? branchId, PurchaseDbContext db, CancellationToken ct) =>
        {
            var query = db.PurchaseOrders.AsNoTracking()
                .Include(o => o.Items)
                .Include(o => o.Invoices)
                .AsQueryable();
            if (businessId.HasValue) query = query.Where(o => o.BusinessId == businessId.Value);
            if (branchId.HasValue) query = query.Where(o => o.BranchId == branchId.Value);

            var items = await query
                .OrderByDescending(o => o.CreatedAt)
                .Select(o => new PurchaseOrderDto(
                    o.Id, o.BusinessId, o.BranchId, o.SupplierId, o.WarehouseId, o.OrderNumber,
                    o.Status, o.TotalAmount,
                    o.Items.Select(i => new PurchaseOrderItemDto(i.Id, i.ProductId, i.OrderedQuantity, i.ReceivedQuantity, i.UnitCost)).ToList(),
                    o.CreatedAt,
                    o.SubmittedAt,
                    o.ApprovedBy,
                    o.ApprovedAt,
                    o.CompletedAt,
                    o.Invoices.OrderByDescending(inv => inv.InvoicedAt).Select(inv => (Guid?)inv.Id).FirstOrDefault()))
                .ToListAsync(ct);
            return Results.Ok(items);
        });

        // Step 1: Create Purchase Order (starts as Draft)
        group.MapPost("/orders", async (CreatePurchaseOrderRequest req, PurchaseDbContext db, CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(req.OrderNumber) || req.Items.Count == 0)
                return Results.BadRequest(new { error = "OrderNumber and at least one item are required." });

            var supplierExists = await db.Suppliers.AnyAsync(s => s.Id == req.SupplierId && s.BusinessId == req.BusinessId, ct);
            if (!supplierExists)
                return Results.NotFound(new { error = "Supplier not found for this business." });

            var order = new PurchaseOrder
            {
                BusinessId = req.BusinessId,
                BranchId = req.BranchId,
                SupplierId = req.SupplierId,
                WarehouseId = req.WarehouseId,
                OrderNumber = req.OrderNumber.Trim().ToUpperInvariant(),
                Status = PurchaseOrderStatus.Draft,
                Notes = req.Notes?.Trim()
            };

            foreach (var item in req.Items)
            {
                order.Items.Add(new PurchaseOrderItem
                {
                    ProductId = item.ProductId,
                    OrderedQuantity = item.Quantity,
                    UnitCost = item.UnitCost
                });
            }

            order.TotalAmount = order.Items.Sum(i => i.OrderedQuantity * i.UnitCost);

            db.PurchaseOrders.Add(order);
            await db.SaveChangesAsync(ct);

            var dto = new PurchaseOrderDto(
                order.Id, order.BusinessId, order.BranchId, order.SupplierId, order.WarehouseId, order.OrderNumber,
                order.Status, order.TotalAmount,
                order.Items.Select(i => new PurchaseOrderItemDto(i.Id, i.ProductId, i.OrderedQuantity, i.ReceivedQuantity, i.UnitCost)).ToList(),
                order.CreatedAt);

            return Results.Created($"/api/v1/purchases/orders/{order.Id}", dto);
        });

        // Step 2: Submit for Approval (Draft -> PendingApproval)
        group.MapPost("/orders/{orderId:guid}/submit", async (Guid orderId, PurchaseDbContext db, CancellationToken ct) =>
        {
            var order = await db.PurchaseOrders.FirstOrDefaultAsync(o => o.Id == orderId, ct);
            if (order is null) return Results.NotFound(new { error = "Purchase order not found." });
            if (order.Status != PurchaseOrderStatus.Draft)
                return Results.BadRequest(new { error = $"Only Draft orders can be submitted (current: {order.Status})." });

            order.Status = PurchaseOrderStatus.PendingApproval;
            order.SubmittedAt = DateTimeOffset.UtcNow;
            await db.SaveChangesAsync(ct);

            return Results.Ok(new { order.Id, order.OrderNumber, order.Status, order.SubmittedAt });
        });

        // Step 3: Approve Purchase (PendingApproval -> Approved)
        group.MapPost("/orders/{orderId:guid}/approve", async (Guid orderId, ApprovePurchaseRequest req, PurchaseDbContext db, CancellationToken ct) =>
        {
            var order = await db.PurchaseOrders.FirstOrDefaultAsync(o => o.Id == orderId, ct);
            if (order is null) return Results.NotFound(new { error = "Purchase order not found." });
            if (order.Status != PurchaseOrderStatus.PendingApproval)
                return Results.BadRequest(new { error = $"Only PendingApproval orders can be approved (current: {order.Status})." });

            order.Status = PurchaseOrderStatus.Approved;
            order.ApprovedBy = string.IsNullOrWhiteSpace(req.ApprovedBy) ? "owner" : req.ApprovedBy.Trim();
            order.ApprovedAt = DateTimeOffset.UtcNow;
            await db.SaveChangesAsync(ct);

            return Results.Ok(new { order.Id, order.OrderNumber, order.Status, order.ApprovedBy, order.ApprovedAt });
        });

        // Steps 4 & 5: Receive Goods -> emits GoodsReceivedEvent -> Inventory updates stock balances & movements
        group.MapPost("/orders/{orderId:guid}/receive", async (Guid orderId, ReceiveGoodsRequest req, PurchaseDbContext db, IEventBus eventBus, CancellationToken ct) =>
        {
            var order = await db.PurchaseOrders
                .Include(o => o.Items)
                .FirstOrDefaultAsync(o => o.Id == orderId, ct);

            if (order is null)
                return Results.NotFound(new { error = "Purchase order not found." });

            if (order.Status is PurchaseOrderStatus.Draft or PurchaseOrderStatus.PendingApproval)
                return Results.BadRequest(new { error = $"Order must be approved before receiving goods (current: {order.Status})." });

            if (order.Status is PurchaseOrderStatus.Received or PurchaseOrderStatus.Invoiced or PurchaseOrderStatus.Completed or PurchaseOrderStatus.Cancelled)
                return Results.BadRequest(new { error = $"Cannot receive goods for PO in status {order.Status}." });

            var idempotencyKey = string.IsNullOrWhiteSpace(req.IdempotencyKey)
                ? $"po-receive:{order.Id}:{Guid.CreateVersion7()}"
                : req.IdempotencyKey.Trim();

            var duplicate = await db.GoodsReceipts.AnyAsync(r => r.IdempotencyKey == idempotencyKey, ct);
            if (duplicate)
                return Results.Conflict(new { error = "Duplicate goods receipt idempotency key." });

            var receiptItems = req.Items is { Count: > 0 }
                ? req.Items
                : order.Items.Where(i => i.OrderedQuantity > i.ReceivedQuantity)
                             .Select(i => new ReceiveGoodsItemRequest(i.ProductId, i.OrderedQuantity - i.ReceivedQuantity, i.UnitCost))
                             .ToList();

            if (receiptItems.Count == 0)
                return Results.BadRequest(new { error = "No remaining quantities to receive." });

            var receipt = new GoodsReceipt
            {
                BusinessId = order.BusinessId,
                BranchId = order.BranchId,
                PurchaseOrderId = order.Id,
                WarehouseId = order.WarehouseId,
                ReceiptNumber = string.IsNullOrWhiteSpace(req.ReceiptNumber)
                    ? $"GR-{order.OrderNumber}-{DateTimeOffset.UtcNow:HHmmss}"
                    : req.ReceiptNumber.Trim(),
                IdempotencyKey = idempotencyKey,
                ReceivedBy = req.ReceivedBy
            };

            foreach (var ri in receiptItems)
            {
                receipt.Items.Add(new GoodsReceiptItem
                {
                    ProductId = ri.ProductId,
                    QuantityReceived = ri.QuantityReceived,
                    UnitCost = ri.UnitCost
                });

                var orderItem = order.Items.FirstOrDefault(i => i.ProductId == ri.ProductId);
                if (orderItem is not null)
                    orderItem.ReceivedQuantity += ri.QuantityReceived;
            }

            order.Status = order.Items.All(i => i.ReceivedQuantity >= i.OrderedQuantity)
                ? PurchaseOrderStatus.Received
                : PurchaseOrderStatus.PartiallyReceived;

            var receivedEvent = new GoodsReceivedEvent(
                EventId: Guid.CreateVersion7(),
                IdempotencyKey: idempotencyKey,
                OccurredAt: receipt.ReceivedAt,
                BusinessId: order.BusinessId,
                BranchId: order.BranchId,
                PurchaseOrderId: order.Id,
                ReceiptId: receipt.Id,
                WarehouseId: order.WarehouseId,
                Items: receiptItems.Select(i => new ReceivedItemDto(i.ProductId, i.QuantityReceived, i.UnitCost)).ToList());

            db.GoodsReceipts.Add(receipt);
            db.OutboxMessages.Add(new OutboxMessage
            {
                EventType = nameof(GoodsReceivedEvent),
                PayloadJson = JsonSerializer.Serialize(receivedEvent),
                IdempotencyKey = idempotencyKey,
                OccurredAt = receivedEvent.OccurredAt
            });

            await db.SaveChangesAsync(ct);

            await eventBus.PublishAsync(receivedEvent, ct);

            return Results.Ok(new GoodsReceiptDto(
                receipt.Id, receipt.PurchaseOrderId, receipt.WarehouseId,
                receipt.ReceiptNumber, order.Status, receipt.ReceivedAt));
        });

        // Step 6: Record Supplier Invoice
        group.MapPost("/orders/{orderId:guid}/invoice", async (Guid orderId, RecordSupplierInvoiceRequest req, PurchaseDbContext db, CancellationToken ct) =>
        {
            var order = await db.PurchaseOrders.FirstOrDefaultAsync(o => o.Id == orderId, ct);
            if (order is null) return Results.NotFound(new { error = "Purchase order not found." });

            if (order.Status is not (PurchaseOrderStatus.Received or PurchaseOrderStatus.PartiallyReceived or PurchaseOrderStatus.Invoiced))
                return Results.BadRequest(new { error = $"Receive goods before recording supplier invoice (current: {order.Status})." });

            if (string.IsNullOrWhiteSpace(req.InvoiceNumber))
                return Results.BadRequest(new { error = "InvoiceNumber is required." });

            var invoice = new SupplierInvoice
            {
                BusinessId = order.BusinessId,
                BranchId = order.BranchId,
                PurchaseOrderId = order.Id,
                SupplierId = order.SupplierId,
                InvoiceNumber = req.InvoiceNumber.Trim().ToUpperInvariant(),
                Amount = req.Amount ?? order.TotalAmount,
                DueDate = req.DueDate
            };

            order.Status = PurchaseOrderStatus.Invoiced;
            db.SupplierInvoices.Add(invoice);
            await db.SaveChangesAsync(ct);

            return Results.Created($"/api/v1/purchases/invoices/{invoice.Id}", new SupplierInvoiceDto(
                invoice.Id, invoice.PurchaseOrderId, invoice.InvoiceNumber,
                invoice.Amount, invoice.PaidAmount, invoice.Status, invoice.InvoicedAt, invoice.DueDate));
        });

        // Step 7: Record Supplier Payment
        group.MapPost("/invoices/{invoiceId:guid}/pay", async (Guid invoiceId, RecordSupplierPaymentRequest req, PurchaseDbContext db, CancellationToken ct) =>
        {
            var invoice = await db.SupplierInvoices.FirstOrDefaultAsync(i => i.Id == invoiceId, ct);
            if (invoice is null) return Results.NotFound(new { error = "Supplier invoice not found." });

            if (req.Amount <= 0 || invoice.PaidAmount + req.Amount > invoice.Amount)
                return Results.BadRequest(new { error = "Invalid payment amount." });

            var payment = new SupplierPayment
            {
                BusinessId = invoice.BusinessId,
                BranchId = invoice.BranchId,
                SupplierInvoiceId = invoice.Id,
                Amount = req.Amount,
                PaymentMethod = req.PaymentMethod.Trim(),
                ReferenceNumber = req.ReferenceNumber?.Trim(),
                PaidBy = req.PaidBy.Trim()
            };

            invoice.PaidAmount += req.Amount;
            invoice.Status = invoice.PaidAmount >= invoice.Amount
                ? SupplierInvoiceStatus.Paid
                : SupplierInvoiceStatus.PartiallyPaid;

            db.SupplierPayments.Add(payment);
            await db.SaveChangesAsync(ct);

            return Results.Ok(new SupplierPaymentDto(
                payment.Id, payment.SupplierInvoiceId, payment.Amount,
                payment.PaymentMethod, payment.ReferenceNumber, invoice.Status, payment.PaidAt));
        });

        // Step 8: Complete Purchase
        group.MapPost("/orders/{orderId:guid}/complete", async (Guid orderId, PurchaseDbContext db, CancellationToken ct) =>
        {
            var order = await db.PurchaseOrders
                .Include(o => o.Invoices)
                .FirstOrDefaultAsync(o => o.Id == orderId, ct);
            if (order is null) return Results.NotFound(new { error = "Purchase order not found." });

            if (order.Status != PurchaseOrderStatus.Invoiced)
                return Results.BadRequest(new { error = $"Order must be Invoiced before completing (current: {order.Status})." });

            var hasUnpaid = order.Invoices.Count == 0 || order.Invoices.Any(i => i.Status != SupplierInvoiceStatus.Paid);
            if (hasUnpaid)
                return Results.BadRequest(new { error = "All supplier invoices must be fully paid before completing." });

            order.Status = PurchaseOrderStatus.Completed;
            order.CompletedAt = DateTimeOffset.UtcNow;
            await db.SaveChangesAsync(ct);

            return Results.Ok(new { order.Id, order.OrderNumber, order.Status, order.CompletedAt });
        });

        return endpoints;
    }
}
