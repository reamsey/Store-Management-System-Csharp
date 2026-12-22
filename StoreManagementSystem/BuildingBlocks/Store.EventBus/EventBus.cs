using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Store.EventBus;

public interface IIntegrationEvent
{
    Guid EventId { get; }
    string IdempotencyKey { get; }
    DateTimeOffset OccurredAt { get; }
    Guid BusinessId { get; }
    Guid? BranchId { get; }
}

public interface IIntegrationEventHandler<in TEvent> where TEvent : IIntegrationEvent
{
    Task HandleAsync(TEvent @event, CancellationToken cancellationToken = default);
}

public interface IEventBus
{
    Task PublishAsync<TEvent>(TEvent @event, CancellationToken cancellationToken = default)
        where TEvent : IIntegrationEvent;
}

/// <summary>
/// Phase 1 in-process event bus. Swap the registration with a Kafka producer/consumer
/// implementation when extracting modules into independent microservices.
/// </summary>
public sealed class InMemoryEventBus(
    IServiceProvider serviceProvider,
    ILogger<InMemoryEventBus> logger) : IEventBus
{
    public async Task PublishAsync<TEvent>(TEvent @event, CancellationToken cancellationToken = default)
        where TEvent : IIntegrationEvent
    {
        var handlers = serviceProvider.GetServices<IIntegrationEventHandler<TEvent>>();
        logger.LogInformation(
            "Publishing integration event {EventType} ({EventId}, key={IdempotencyKey})",
            typeof(TEvent).Name,
            @event.EventId,
            @event.IdempotencyKey);

        foreach (var handler in handlers)
        {
            await handler.HandleAsync(@event, cancellationToken);
        }
    }
}

public static class EventBusServiceCollectionExtensions
{
    public static IServiceCollection AddInMemoryEventBus(this IServiceCollection services)
    {
        services.AddScoped<IEventBus, InMemoryEventBus>();
        return services;
    }
}
