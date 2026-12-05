using FieldForce.Core.Services;

namespace FieldForce.Api.BackgroundServices;

/// <summary>
/// Runs inside the API process every 5 minutes:
///  - after working hours, takes everyone off duty (so nobody is tracked in the evening or at night);
///  - once a day, deletes location points older than the retention period.
/// A BackgroundService lives for the whole app; it creates a DI scope per run because the services it
/// uses are scoped (one DB connection factory / repository set per unit of work).
/// </summary>
public sealed class TrackingHousekeepingService(IServiceScopeFactory scopes, ILogger<TrackingHousekeepingService> logger) : BackgroundService
{
    private static readonly TimeSpan Interval = TimeSpan.FromMinutes(5);
    private DateOnly _lastPurge = DateOnly.MinValue;

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await Task.Delay(TimeSpan.FromSeconds(20), stoppingToken); // let the API finish starting (and migrating)
        using var timer = new PeriodicTimer(Interval);
        do
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                var tracking = scope.ServiceProvider.GetRequiredService<TrackingService>();

                var ended = await tracking.AutoEndDutyIfAfterHoursAsync();
                if (ended > 0) logger.LogInformation("End of working day: {Count} duty session(s) closed", ended);

                var today = DateOnly.FromDateTime(DateTime.UtcNow);
                if (_lastPurge != today)
                {
                    var purged = await tracking.PurgeOldPingsAsync();
                    _lastPurge = today;
                    logger.LogInformation("Location retention: {Count} old point(s) deleted", purged);
                }
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                logger.LogError(ex, "Tracking housekeeping failed; will retry in {Minutes} minutes", Interval.TotalMinutes);
            }
        } while (await timer.WaitForNextTickAsync(stoppingToken));
    }
}
