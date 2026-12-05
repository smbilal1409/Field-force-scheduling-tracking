using FieldForce.Core.Dtos;
using FieldForce.Core.Enums;
using FieldForce.Core.Exceptions;
using FieldForce.Core.Services;
using FieldForce.Tests.Fakes;

namespace FieldForce.Tests;

/// <summary>The privacy rules of location tracking – each test is one promise from the specification.</summary>
public class TrackingServiceTests
{
    private static readonly DateOnly Monday = new(2026, 12, 7);
    private static readonly DateOnly Sunday = new(2026, 12, 6);

    private readonly InMemoryTrackingRepository _repo = new();
    private readonly FakeClock _clock = new(Monday, new TimeOnly(10, 0));
    private readonly TrackingService _service;

    public TrackingServiceTests()
    {
        _service = new TrackingService(_repo, new InMemoryUserRepository(), new FakeTransactions(),
            new FakeCurrentUser(4, UserRole.FieldStaff), _clock, new TrackingOptions());
    }

    private LocationPingRequest Ping(int minutesFromNow = 0) => new(31.52m, 74.35m, 12m, _clock.UtcNow.AddMinutes(minutesFromNow));

    [Fact]
    public async Task Pings_WhenOffDuty_AreRefused()
    {
        await Assert.ThrowsAsync<ForbiddenException>(() => _service.RecordPingsAsync(new PingBatchRequest([Ping()])));
        Assert.Empty(_repo.Pings);
    }

    [Fact]
    public async Task Pings_WhenOnDuty_AreStored()
    {
        await _service.SetDutyAsync(true);
        var result = await _service.RecordPingsAsync(new PingBatchRequest([Ping()]));
        Assert.Equal(1, result.Accepted);
    }

    [Fact]
    public async Task Pings_RecordedBeforeGoingOnDuty_AreDropped()
    {
        await _service.SetDutyAsync(true);
        var result = await _service.RecordPingsAsync(new PingBatchRequest([Ping(-60), Ping()])); // one from an hour ago
        Assert.Equal(1, result.Accepted);
        Assert.Equal(1, result.Ignored);
    }

    [Fact]
    public async Task Pings_FromTheFuture_AreDropped()
    {
        await _service.SetDutyAsync(true);
        var result = await _service.RecordPingsAsync(new PingBatchRequest([Ping(30)]));
        Assert.Equal(0, result.Accepted);
    }

    [Fact]
    public async Task Pings_SentTwice_AreStoredOnce()
    {
        await _service.SetDutyAsync(true);
        var p = Ping();
        await _service.RecordPingsAsync(new PingBatchRequest([p]));
        var again = await _service.RecordPingsAsync(new PingBatchRequest([p])); // offline retry
        Assert.Equal(0, again.Accepted);
        Assert.Single(_repo.Pings);
    }

    [Fact]
    public async Task Pings_WithImpossibleCoordinates_AreDropped()
    {
        await _service.SetDutyAsync(true);
        var result = await _service.RecordPingsAsync(new PingBatchRequest([new LocationPingRequest(95m, 74m, null, _clock.UtcNow)]));
        Assert.Equal(0, result.Accepted);
    }

    [Fact]
    public async Task Pings_MoreThan100_AreRejected()
    {
        await _service.SetDutyAsync(true);
        var many = Enumerable.Range(0, 101).Select(i => Ping()).ToList();
        await Assert.ThrowsAsync<DomainValidationException>(() => _service.RecordPingsAsync(new PingBatchRequest(many)));
    }

    [Fact]
    public async Task GoOnDuty_OnSundayWithoutJobs_IsRefused()
    {
        _clock.Today = Sunday;
        var ex = await Assert.ThrowsAsync<ConflictException>(() => _service.SetDutyAsync(true));
        Assert.Equal("outside_work_hours", ex.Code);
    }

    [Fact]
    public async Task GoOnDuty_OnSundayWithAJob_IsAllowed()
    {
        _clock.Today = Sunday;
        _repo.JobDays.Add((4, Sunday));
        var status = await _service.SetDutyAsync(true);
        Assert.True(status.IsOnDuty);
    }

    [Fact]
    public async Task GoOnDuty_LateEvening_IsRefused()
    {
        _clock.NowTime = new TimeOnly(21, 30);
        await Assert.ThrowsAsync<ConflictException>(() => _service.SetDutyAsync(true));
    }

    [Fact]
    public async Task GoOffDuty_EndsTheSessionManually()
    {
        await _service.SetDutyAsync(true);
        var status = await _service.SetDutyAsync(false);
        Assert.False(status.IsOnDuty);
        Assert.Equal("Manual", _repo.LastEndReason);
    }

    [Fact]
    public async Task AutoEnd_AfterWorkHours_ClosesEveryOpenSession()
    {
        await _service.SetDutyAsync(true);
        _clock.NowTime = new TimeOnly(20, 5);
        Assert.Equal(1, await _service.AutoEndDutyIfAfterHoursAsync());
        Assert.Equal("AutoEndOfDay", _repo.LastEndReason);
    }

    [Fact]
    public async Task AutoEnd_DuringWorkHours_DoesNothing()
    {
        await _service.SetDutyAsync(true);
        Assert.Equal(0, await _service.AutoEndDutyIfAfterHoursAsync());
    }

    [Fact]
    public async Task Purge_DeletesPointsOlderThanRetention()
    {
        _repo.Pings.Add((4, new LocationPingRequest(31m, 74m, null, _clock.UtcNow.AddDays(-31))));
        _repo.Pings.Add((4, new LocationPingRequest(31m, 74m, null, _clock.UtcNow.AddDays(-1))));
        Assert.Equal(1, await _service.PurgeOldPingsAsync());
        Assert.Single(_repo.Pings);
    }
}
