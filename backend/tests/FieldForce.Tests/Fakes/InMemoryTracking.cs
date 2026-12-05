using System.Data;
using FieldForce.Core.Dtos;
using FieldForce.Core.Interfaces;

namespace FieldForce.Tests.Fakes;

public sealed class InMemoryTrackingRepository : ITrackingRepository
{
    public List<DutySession> Sessions { get; } = [];
    public List<(int UserId, LocationPingRequest Ping)> Pings { get; } = [];
    public HashSet<(int, DateOnly)> JobDays { get; } = [];
    public string? LastEndReason { get; private set; }

    public Task<DutySession?> GetOpenSessionAsync(int userId) => Task.FromResult(Sessions.LastOrDefault(s => s.UserId == userId && s.EndedAt == null));
    public Task StartDutyAsync(int userId, DateTime now, IDbTransaction tx) { Sessions.Add(new DutySession { Id = Sessions.Count + 1, UserId = userId, StartedAt = now }); return Task.CompletedTask; }
    public Task EndDutyAsync(int userId, DateTime now, string reason, IDbTransaction tx) { foreach (var s in Sessions.Where(s => s.UserId == userId && s.EndedAt == null)) s.EndedAt = now; LastEndReason = reason; return Task.CompletedTask; }
    public Task<int> EndAllDutyAsync(DateTime now, string reason) { var open = Sessions.Where(s => s.EndedAt == null).ToList(); open.ForEach(s => s.EndedAt = now); LastEndReason = reason; return Task.FromResult(open.Count); }
    public Task<bool> HasJobOnDateAsync(int userId, DateOnly date) => Task.FromResult(JobDays.Contains((userId, date)));
    public Task<int?> GetStartedJobIdAsync(int userId) => Task.FromResult<int?>(null);

    public Task<int> InsertPingsAsync(int userId, int? jobId, IReadOnlyList<LocationPingRequest> pings, DateTime received)
    {
        var added = 0;
        foreach (var p in pings)
            if (!Pings.Any(x => x.UserId == userId && x.Ping.RecordedAt == p.RecordedAt)) { Pings.Add((userId, p)); added++; }
        return Task.FromResult(added);
    }

    public Task<IReadOnlyList<PositionRow>> GetCurrentPositionsAsync(DateTime since) => Task.FromResult<IReadOnlyList<PositionRow>>([]);
    public Task<IReadOnlyList<TrailPointDto>> GetTrailAsync(int userId, DateTime from, DateTime to) => Task.FromResult<IReadOnlyList<TrailPointDto>>([]);
    public Task<int> PurgePingsAsync(DateTime cutoff) { var n = Pings.RemoveAll(p => p.Ping.RecordedAt < cutoff); return Task.FromResult(n); }
}
