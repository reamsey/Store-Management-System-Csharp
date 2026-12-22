using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Store.Contracts.Events;
using Store.EventBus;
using Store.Inventory.Domain.Entities;
using Store.Inventory.Infrastructure;
using Store.Inventory.Infrastructure.Handlers;
using Store.SharedKernel;
using Xunit;

namespace Store.Tests;

public sealed class InventoryEventHandlerTests
{
    private static InventoryDbContext CreateDbContext()
    {
        var options = new DbContextOptionsBuilder<InventoryDbContext>()
            .UseInMemoryDatabase($"inventory-test-{Guid.NewGuid()}")
            .Options;
        return new InventoryDbContext(options);
    }

    [Fact]
    public async Task GoodsReceived_UpdatesWeightedAverageCost_AndIsIdempotent()
    {
        await using var db = CreateDbContext();
        var businessId = Guid.CreateVersion7();
        var branchId = Guid.CreateVersion7();
        var warehouseId = Guid.CreateVersion7();
        var productId = Guid.CreateVersion7();
        var receiptId = Guid.CreateVersion7();

        // Seed existing stock: 10 units @ $5.00
        db.StockBalances.Add(new StockBalance
        {
            BusinessId = businessId,
            BranchId = branchId,
            WarehouseId = warehouseId,
            ProductId = productId,
            QuantityOnHand = 10m,
            AverageCost = 5.00m
        });
        await db.SaveChangesAsync();

        var handler = new GoodsReceivedEventHandler(db, NullLogger<GoodsReceivedEventHandler>.Instance);
        var evt = new GoodsReceivedEvent(
            Guid.CreateVersion7(),
            $"po-receive:{receiptId}",
            DateTimeOffset.UtcNow,
            businessId,
            branchId,
            Guid.CreateVersion7(),
            receiptId,
            warehouseId,
            [new ReceivedItemDto(productId, 10m, 7.00m)]);

        // Handle twice to verify idempotency
        await handler.HandleAsync(evt);
        await handler.HandleAsync(evt);

        var balance = await db.StockBalances.SingleAsync();
        Assert.Equal(20m, balance.QuantityOnHand);
        Assert.Equal(6.00m, balance.AverageCost); // (10*5 + 10*7) / 20 = 6.00
        Assert.Single(await db.StockMovements.ToListAsync());
    }

    [Fact]
    public async Task SaleCompleted_DeductsStock_IsIdempotent_AndEmitsLowStockAlert()
    {
        await using var db = CreateDbContext();
        var businessId = Guid.CreateVersion7();
        var branchId = Guid.CreateVersion7();
        var warehouseId = Guid.CreateVersion7();
        var productId = Guid.CreateVersion7();
        var saleId = Guid.CreateVersion7();

        db.StockBalances.Add(new StockBalance
        {
            BusinessId = businessId,
            BranchId = branchId,
            WarehouseId = warehouseId,
            ProductId = productId,
            QuantityOnHand = 8m,
            ReorderLevel = 5m,
            AverageCost = 4.00m
        });
        await db.SaveChangesAsync();

        var bus = new RecordingEventBus();
        var handler = new SaleCompletedEventHandler(db, bus, NullLogger<SaleCompletedEventHandler>.Instance);
        var evt = new SaleCompletedEvent(
            Guid.CreateVersion7(),
            $"sale:{saleId}",
            DateTimeOffset.UtcNow,
            businessId,
            branchId,
            saleId,
            Guid.CreateVersion7(),
            30m,
            [new SoldItemDto(productId, warehouseId, 4m, 7.50m)]);

        // Handle twice to verify idempotency
        await handler.HandleAsync(evt);
        await handler.HandleAsync(evt);

        var balance = await db.StockBalances.SingleAsync();
        Assert.Equal(4m, balance.QuantityOnHand);
        Assert.Single(await db.StockMovements.ToListAsync());
        Assert.Single(bus.Published, e => e is LowStockDetectedEvent);
    }

    [Fact]
    public void EntityBase_GeneratesUniqueVersion7Guids()
    {
        var a = new SampleEntity();
        var b = new SampleEntity();
        Assert.NotEqual(Guid.Empty, a.Id);
        Assert.NotEqual(a.Id, b.Id);
        Assert.Equal(7, a.Id.Version);
    }

    private sealed class SampleEntity : EntityBase;

    private sealed class RecordingEventBus : IEventBus
    {
        public List<IIntegrationEvent> Published { get; } = [];

        public Task PublishAsync<TEvent>(TEvent @event, CancellationToken cancellationToken = default)
            where TEvent : IIntegrationEvent
        {
            Published.Add(@event);
            return Task.CompletedTask;
        }
    }
}
