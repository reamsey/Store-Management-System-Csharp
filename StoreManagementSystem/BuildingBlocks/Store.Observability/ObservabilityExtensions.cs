using Microsoft.AspNetCore.Builder;
using Microsoft.Extensions.DependencyInjection;
using OpenTelemetry.Metrics;
using Serilog;

namespace Store.Observability;

public static class ObservabilityExtensions
{
    public static WebApplicationBuilder AddStoreObservability(this WebApplicationBuilder builder, string serviceName)
    {
        builder.Host.UseSerilog((context, loggerConfig) =>
            loggerConfig
                .ReadFrom.Configuration(context.Configuration)
                .Enrich.FromLogContext()
                .Enrich.WithProperty("Service", serviceName)
                .WriteTo.Console());

        builder.Services.AddOpenTelemetry()
            .WithMetrics(metrics => metrics
                .AddAspNetCoreInstrumentation()
                .AddPrometheusExporter());

        return builder;
    }

    public static WebApplication UseStoreObservability(this WebApplication app)
    {
        app.UseSerilogRequestLogging();
        app.MapPrometheusScrapingEndpoint("/metrics");
        return app;
    }
}
