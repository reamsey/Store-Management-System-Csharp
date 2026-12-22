using Microsoft.EntityFrameworkCore;
using Store.Business.Infrastructure;
using Store.IdentityAccess.Infrastructure;
using Store.Inventory.Infrastructure;
using Store.Product.Infrastructure;
using Store.Purchase.Infrastructure;
using Store.SalesPayment.Infrastructure;
using Store.SharedKernel;

namespace Store.Api.Platform;

public interface IOutboxPublisher
{
    Task PublishAsync(string schema, OutboxMessage message, CancellationToken cancellationToken = default);
}

/// <summary>
/// Phase 5 starter publisher. Swap this registration with a Confluent.Kafka producer
/// when enabling Kafka topics across extracted microservices.
/// </summary>
public sealed class LoggingOutboxPublisher(ILogger<LoggingOutboxPublisher> logger) : IOutboxPublisher
{
    public Task PublishAsync(string schema, OutboxMessage message, CancellationToken cancellationToken = default)
    {
        logger.LogInformation(
            "[OUTBOX:Relay] Schema={Schema} EventType={EventType} IdempotencyKey={IdempotencyKey}",
            schema, message.EventType, message.IdempotencyKey);
        return Task.CompletedTask;
    }
}

/// <summary>
/// Polls pending outbox_messages across all 6 module schemas and dispatches them
/// through IOutboxPublisher. Disabled by default unless Outbox:RelayEnabled=true.
/// </summary>
public sealed class OutboxRelayBackgroundService(
    IServiceProvider serviceProvider,
    IConfiguration configuration,
    ILogger<OutboxRelayBackgroundService> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var enabled = configuration.GetValue("Outbox:RelayEnabled", false);
        if (!enabled)
        {
            logger.LogInformation("Outbox relay background worker is disabled (Outbox:RelayEnabled=false).");
            return;
        }

        var intervalSeconds = Math.Max(2, configuration.GetValue("Outbox:PollIntervalSeconds", 5));
        logger.LogInformation("Outbox relay background worker started (interval={Interval}s).", intervalSeconds);

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await ProcessBatchAsync(stoppingToken);
            }
            catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
            {
                logger.LogError(ex, "Error while processing outbox batch.");
            }

            await Task.Delay(TimeSpan.FromSeconds(intervalSeconds), stoppingToken);
        }
    }

    private async Task ProcessBatchAsync(CancellationToken ct)
    {
        using var scope = serviceProvider.CreateScope();
        var sp = scope.ServiceProvider;
        var publisher = sp.GetRequiredService<IOutboxPublisher>();

        var contexts = new (string Schema, DbContext Db)[]
        {
            ("identity_access", sp.GetRequiredService<IdentityAccessDbContext>()),
            ("business", sp.GetRequiredService<BusinessDbContext>()),
            ("product", sp.GetRequiredService<ProductDbContext>()),
            ("inventory", sp.GetRequiredService<InventoryDbContext>()),
            ("purchase", sp.GetRequiredService<PurchaseDbContext>()),
            ("sales_payment", sp.GetRequiredService<SalesPaymentDbContext>())
        };

        foreach (var (schema, db) in contexts)
        {
            var pending = await db.Set<OutboxMessage>()
                .Where(m => m.ProcessedAt == null)
                .OrderBy(m => m.OccurredAt)
                .Take(25)
                .ToListAsync(ct);

            if (pending.Count == 0) continue;

            foreach (var message in pending)
            {
                try
                {
                    await publisher.PublishAsync(schema, message, ct);
                    message.ProcessedAt = DateTimeOffset.UtcNow;
                    message.LastError = null;
                }
                catch (Exception ex)
                {
                    message.RetryCount++;
                    message.LastError = ex.Message;
                }
            }

            await db.SaveChangesAsync(ct);
        }
    }
}
