using System.Text.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Store.Contracts.Events;
using Store.EventBus;
using Store.SalesPayment.Application.Contracts;
using Store.SalesPayment.Domain;
using Store.SalesPayment.Domain.Entities;
using Store.SalesPayment.Infrastructure;
using Store.SharedKernel;

namespace Store.SalesPayment.Api;

public static class SalesPaymentModule
{
    public static IServiceCollection AddSalesPaymentModule(this IServiceCollection services, IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("DefaultConnection")
            ?? "Host=localhost;Port=5432;Database=store_management;Username=postgres;Password=postgres";

        services.AddDbContext<SalesPaymentDbContext>(options =>
            options.UseNpgsql(connectionString, npgsql =>
                npgsql.MigrationsHistoryTable("__ef_migrations_history", SalesPaymentDomainAssembly.SchemaName)));

        return services;
    }

    public static IEndpointRouteBuilder MapSalesPaymentEndpoints(this IEndpointRouteBuilder endpoints)
    {
        var group = endpoints.MapGroup("/api/v1/sales").WithTags("Sales & Payments");

        group.MapGet("/health", () => Results.Ok(new
        {
            module = "SalesPayment",
            schema = SalesPaymentDomainAssembly.SchemaName,
            status = "healthy"
        }));

        // Cashier shifts
        group.MapGet("/shifts", async (Guid? branchId, CashierShiftStatus? status, SalesPaymentDbContext db, CancellationToken ct) =>
        {
            var query = db.CashierShifts.AsNoTracking();
            if (branchId.HasValue) query = query.Where(s => s.BranchId == branchId.Value);
            if (status.HasValue) query = query.Where(s => s.Status == status.Value);

            var items = await query
                .OrderByDescending(s => s.OpenedAt)
                .Select(s => new CashierShiftDto(
                    s.Id, s.BusinessId, s.BranchId, s.CashierUserId, s.DrawerCode, s.Status,
                    s.OpeningFloat, s.CashSalesTotal, s.CashRefundsTotal,
                    s.OpeningFloat + s.CashSalesTotal - s.CashRefundsTotal,
                    s.CountedClosingCash, s.Variance, s.OpenedAt, s.ClosedAt))
                .ToListAsync(ct);
            return Results.Ok(items);
        });

        group.MapPost("/shifts/open", async (OpenShiftRequest req, SalesPaymentDbContext db, CancellationToken ct) =>
        {
            var shift = new CashierShift
            {
                BusinessId = req.BusinessId,
                BranchId = req.BranchId,
                CashierUserId = req.CashierUserId.Trim(),
                DrawerCode = req.DrawerCode.Trim().ToUpperInvariant(),
                OpeningFloat = req.OpeningFloat
            };

            db.CashierShifts.Add(shift);
            await db.SaveChangesAsync(ct);

            var dto = new CashierShiftDto(
                shift.Id, shift.BusinessId, shift.BranchId, shift.CashierUserId, shift.DrawerCode,
                shift.Status, shift.OpeningFloat, shift.CashSalesTotal, shift.CashRefundsTotal,
                shift.OpeningFloat, null, null, shift.OpenedAt, null);

            return Results.Created($"/api/v1/sales/shifts/{shift.Id}", dto);
        });

        group.MapPost("/shifts/{shiftId:guid}/close", async (Guid shiftId, CloseShiftRequest req, SalesPaymentDbContext db, CancellationToken ct) =>
        {
            var shift = await db.CashierShifts.FirstOrDefaultAsync(s => s.Id == shiftId, ct);
            if (shift is null) return Results.NotFound(new { error = "Cashier shift not found." });
            if (shift.Status == CashierShiftStatus.Closed)
                return Results.BadRequest(new { error = "Cashier shift is already closed." });

            var expectedCash = shift.OpeningFloat + shift.CashSalesTotal - shift.CashRefundsTotal;
            shift.CountedClosingCash = req.CountedClosingCash;
            shift.Variance = req.CountedClosingCash - expectedCash;
            shift.Status = CashierShiftStatus.Closed;
            shift.ClosedAt = DateTimeOffset.UtcNow;

            await db.SaveChangesAsync(ct);

            return Results.Ok(new CashierShiftDto(
                shift.Id, shift.BusinessId, shift.BranchId, shift.CashierUserId, shift.DrawerCode,
                shift.Status, shift.OpeningFloat, shift.CashSalesTotal, shift.CashRefundsTotal,
                expectedCash, shift.CountedClosingCash, shift.Variance, shift.OpenedAt, shift.ClosedAt));
        });

        // Sales list
        group.MapGet("/", async (Guid? businessId, Guid? branchId, Guid? shiftId, SalesPaymentDbContext db, CancellationToken ct) =>
        {
            var query = db.Sales.AsNoTracking().Include(s => s.Items).Include(s => s.Payments).AsQueryable();
            if (businessId.HasValue) query = query.Where(s => s.BusinessId == businessId.Value);
            if (branchId.HasValue) query = query.Where(s => s.BranchId == branchId.Value);
            if (shiftId.HasValue) query = query.Where(s => s.ShiftId == shiftId.Value);

            var items = await query
                .OrderByDescending(s => s.CompletedAt)
                .Take(200)
                .Select(s => new SaleDto(
                    s.Id, s.BusinessId, s.BranchId, s.ShiftId, s.ReceiptNumber, s.Status,
                    s.Subtotal, s.DiscountTotal, s.TaxTotal, s.TotalAmount, s.Currency,
                    s.Items.Select(i => new SaleItemDto(i.Id, i.ProductId, i.WarehouseId, i.Quantity, i.UnitPrice, i.DiscountAmount, i.TaxAmount, i.LineTotal)).ToList(),
                    s.Payments.Select(p => new PaymentDto(p.Id, p.Method, p.Amount, p.Currency, p.ReferenceCode, p.PaidAt)).ToList(),
                    s.CompletedAt))
                .ToListAsync(ct);
            return Results.Ok(items);
        });

        // Daily sales closing summary
        group.MapGet("/daily-closing", async (Guid businessId, Guid? branchId, DateOnly? date, SalesPaymentDbContext db, CancellationToken ct) =>
        {
            var targetDate = date ?? DateOnly.FromDateTime(DateTime.UtcNow);
            var start = targetDate.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
            var end = start.AddDays(1);

            var salesQuery = db.Sales.AsNoTracking()
                .Include(s => s.Payments)
                .Include(s => s.Refunds)
                .Where(s => s.BusinessId == businessId && s.CompletedAt >= start && s.CompletedAt < end);

            if (branchId.HasValue)
                salesQuery = salesQuery.Where(s => s.BranchId == branchId.Value);

            var sales = await salesQuery.ToListAsync(ct);

            var grossSales = sales.Sum(s => s.Subtotal);
            var discounts = sales.Sum(s => s.DiscountTotal);
            var taxes = sales.Sum(s => s.TaxTotal);
            var totalCollected = sales.Sum(s => s.TotalAmount);
            var totalRefunds = sales.SelectMany(s => s.Refunds).Sum(r => r.RefundAmount);

            var byMethod = sales
                .SelectMany(s => s.Payments)
                .GroupBy(p => p.Method.ToString())
                .ToDictionary(g => g.Key, g => g.Sum(p => p.Amount));

            return Results.Ok(new
            {
                date = targetDate,
                businessId,
                branchId,
                transactionCount = sales.Count,
                grossSales,
                discounts,
                taxes,
                totalCollected,
                totalRefunds,
                netSales = totalCollected - totalRefunds,
                paymentsByMethod = byMethod
            });
        });

        // Complete POS sale (atomic sale + payment + outbox + SaleCompletedEvent)
        group.MapPost("/", async (CompleteSaleRequest req, SalesPaymentDbContext db, IEventBus eventBus, CancellationToken ct) =>
        {
            if (req.Items.Count == 0 || req.Payments.Count == 0)
                return Results.BadRequest(new { error = "At least one item and one payment are required." });

            var shift = await db.CashierShifts.FirstOrDefaultAsync(s => s.Id == req.ShiftId && s.Status == CashierShiftStatus.Open, ct);
            if (shift is null)
                return Results.BadRequest(new { error = "An open cashier shift is required to complete a sale." });

            var idempotencyKey = string.IsNullOrWhiteSpace(req.IdempotencyKey)
                ? $"sale:{Guid.CreateVersion7()}"
                : req.IdempotencyKey.Trim();

            var duplicate = await db.Sales.AnyAsync(s => s.IdempotencyKey == idempotencyKey, ct);
            if (duplicate)
                return Results.Conflict(new { error = "Duplicate sale idempotency key." });

            var sale = new Sale
            {
                BusinessId = req.BusinessId,
                BranchId = req.BranchId,
                ShiftId = req.ShiftId,
                CashierUserId = req.CashierUserId.Trim(),
                IdempotencyKey = idempotencyKey,
                Currency = req.Currency.Trim().ToUpperInvariant(),
                ReceiptNumber = string.IsNullOrWhiteSpace(req.ReceiptNumber)
                    ? $"RCP-{DateTimeOffset.UtcNow:yyyyMMddHHmmssfff}"
                    : req.ReceiptNumber.Trim()
            };

            foreach (var item in req.Items)
            {
                var gross = item.Quantity * item.UnitPrice;
                var lineTotal = gross - item.DiscountAmount + item.TaxAmount;
                sale.Subtotal += gross;
                sale.DiscountTotal += item.DiscountAmount;
                sale.TaxTotal += item.TaxAmount;
                sale.TotalAmount += lineTotal;

                sale.Items.Add(new SaleItem
                {
                    ProductId = item.ProductId,
                    WarehouseId = item.WarehouseId,
                    Quantity = item.Quantity,
                    UnitPrice = item.UnitPrice,
                    DiscountAmount = item.DiscountAmount,
                    TaxAmount = item.TaxAmount,
                    LineTotal = lineTotal
                });
            }

            var totalPaid = req.Payments.Sum(p => p.Amount);
            if (totalPaid < sale.TotalAmount)
                return Results.BadRequest(new { error = $"Insufficient payment: paid {totalPaid}, total {sale.TotalAmount}." });

            var paymentIndex = 0;
            foreach (var p in req.Payments)
            {
                paymentIndex++;
                sale.Payments.Add(new Payment
                {
                    BusinessId = sale.BusinessId,
                    BranchId = sale.BranchId,
                    Method = p.Method,
                    Amount = p.Amount,
                    Currency = p.Currency.Trim().ToUpperInvariant(),
                    ReferenceCode = p.ReferenceCode?.Trim(),
                    IdempotencyKey = $"{idempotencyKey}:pay:{paymentIndex}"
                });

                if (p.Method == PaymentMethod.Cash)
                    shift.CashSalesTotal += p.Amount;
            }

            var saleEvent = new SaleCompletedEvent(
                EventId: Guid.CreateVersion7(),
                IdempotencyKey: idempotencyKey,
                OccurredAt: sale.CompletedAt,
                BusinessId: sale.BusinessId,
                BranchId: sale.BranchId,
                SaleId: sale.Id,
                ShiftId: sale.ShiftId,
                TotalAmount: sale.TotalAmount,
                Items: sale.Items.Select(i => new SoldItemDto(i.ProductId, i.WarehouseId, i.Quantity, i.UnitPrice)).ToList());

            db.Sales.Add(sale);
            db.OutboxMessages.Add(new OutboxMessage
            {
                EventType = nameof(SaleCompletedEvent),
                PayloadJson = JsonSerializer.Serialize(saleEvent),
                IdempotencyKey = idempotencyKey,
                OccurredAt = saleEvent.OccurredAt
            });

            await db.SaveChangesAsync(ct);

            await eventBus.PublishAsync(saleEvent, ct);
            foreach (var payment in sale.Payments)
            {
                await eventBus.PublishAsync(new PaymentCompletedEvent(
                    Guid.CreateVersion7(), payment.IdempotencyKey, payment.PaidAt,
                    sale.BusinessId, sale.BranchId, payment.Id, sale.Id,
                    payment.Method.ToString(), payment.Amount, payment.Currency), ct);
            }

            var dto = new SaleDto(
                sale.Id, sale.BusinessId, sale.BranchId, sale.ShiftId, sale.ReceiptNumber, sale.Status,
                sale.Subtotal, sale.DiscountTotal, sale.TaxTotal, sale.TotalAmount, sale.Currency,
                sale.Items.Select(i => new SaleItemDto(i.Id, i.ProductId, i.WarehouseId, i.Quantity, i.UnitPrice, i.DiscountAmount, i.TaxAmount, i.LineTotal)).ToList(),
                sale.Payments.Select(p => new PaymentDto(p.Id, p.Method, p.Amount, p.Currency, p.ReferenceCode, p.PaidAt)).ToList(),
                sale.CompletedAt);

            return Results.Created($"/api/v1/sales/{sale.Id}", dto);
        });

        // Refund sale
        group.MapPost("/{saleId:guid}/refund", async (Guid saleId, RefundSaleRequest req, SalesPaymentDbContext db, IEventBus eventBus, CancellationToken ct) =>
        {
            var sale = await db.Sales.Include(s => s.Refunds).FirstOrDefaultAsync(s => s.Id == saleId, ct);
            if (sale is null) return Results.NotFound(new { error = "Sale not found." });

            var shift = await db.CashierShifts.FirstOrDefaultAsync(s => s.Id == req.ShiftId && s.Status == CashierShiftStatus.Open, ct);
            if (shift is null) return Results.BadRequest(new { error = "An open cashier shift is required for refunds." });

            var alreadyRefunded = sale.Refunds.Sum(r => r.RefundAmount);
            if (req.RefundAmount <= 0 || alreadyRefunded + req.RefundAmount > sale.TotalAmount)
                return Results.BadRequest(new { error = "Invalid refund amount." });

            var idempotencyKey = string.IsNullOrWhiteSpace(req.IdempotencyKey)
                ? $"refund:{sale.Id}:{Guid.CreateVersion7()}"
                : req.IdempotencyKey.Trim();

            var refund = new SaleRefund
            {
                BusinessId = sale.BusinessId,
                BranchId = sale.BranchId,
                OriginalSaleId = sale.Id,
                ShiftId = req.ShiftId,
                RefundAmount = req.RefundAmount,
                Reason = req.Reason.Trim(),
                IdempotencyKey = idempotencyKey,
                RefundedBy = req.RefundedBy.Trim()
            };

            shift.CashRefundsTotal += req.RefundAmount;
            sale.Status = (alreadyRefunded + req.RefundAmount) >= sale.TotalAmount
                ? SaleStatus.Refunded
                : SaleStatus.PartiallyRefunded;

            var refundEvent = new SaleRefundedEvent(
                Guid.CreateVersion7(), idempotencyKey, refund.RefundedAt,
                sale.BusinessId, sale.BranchId, refund.Id, sale.Id,
                refund.RefundAmount, refund.Reason);

            db.SaleRefunds.Add(refund);
            db.OutboxMessages.Add(new OutboxMessage
            {
                EventType = nameof(SaleRefundedEvent),
                PayloadJson = JsonSerializer.Serialize(refundEvent),
                IdempotencyKey = idempotencyKey,
                OccurredAt = refundEvent.OccurredAt
            });

            await db.SaveChangesAsync(ct);
            await eventBus.PublishAsync(refundEvent, ct);

            return Results.Ok(new SaleRefundDto(
                refund.Id, refund.OriginalSaleId, refund.ShiftId,
                refund.RefundAmount, refund.Reason, sale.Status, refund.RefundedAt));
        });

        return endpoints;
    }
}
