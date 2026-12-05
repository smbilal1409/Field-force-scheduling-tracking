using FieldForce.Core.Dtos;
using FieldForce.Core.Entities;
using FieldForce.Core.Interfaces;

namespace FieldForce.Tests.Fakes;

public sealed class InMemoryCustomerRepository : ICustomerRepository
{
    public List<Customer> Customers { get; } = [];
    public List<Site> Sites { get; set; } = [];

    public Task<Customer?> GetByIdAsync(int id) => Task.FromResult(Customers.FirstOrDefault(c => c.Id == id));
    public Task<PagedResult<Customer>> ListAsync(CustomerQuery q) =>
        Task.FromResult(new PagedResult<Customer>(Customers, Customers.Count, q.Page, q.PageSize));
    public Task<int> InsertAsync(Customer c) { c.Id = Customers.Count + 1; Customers.Add(c); return Task.FromResult(c.Id); }
    public Task UpdateAsync(Customer c) => Task.CompletedTask;
    public Task SetActiveAsync(int id, bool isActive) { Customers.Single(c => c.Id == id).IsActive = isActive; return Task.CompletedTask; }
    public Task DeleteAsync(int id) { Customers.RemoveAll(c => c.Id == id); return Task.CompletedTask; }
    public Task<int> CountSitesAsync(int customerId) => Task.FromResult(Sites.Count(s => s.CustomerId == customerId));
}

public sealed class InMemorySiteRepository : ISiteRepository
{
    public List<Site> Sites { get; } = [];
    public Dictionary<int, int> JobCounts { get; } = [];

    public Task<Site?> GetByIdAsync(int id) => Task.FromResult(Sites.FirstOrDefault(s => s.Id == id));
    public Task<PagedResult<Site>> ListAsync(SiteQuery q) =>
        Task.FromResult(new PagedResult<Site>(Sites.Where(s => q.CustomerId == null || s.CustomerId == q.CustomerId).ToList(), Sites.Count, q.Page, q.PageSize));
    public Task<int> InsertAsync(Site s) { s.Id = Sites.Count + 1; Sites.Add(s); return Task.FromResult(s.Id); }
    public Task UpdateAsync(Site s) => Task.CompletedTask;
    public Task SetActiveAsync(int id, bool isActive) { Sites.Single(s => s.Id == id).IsActive = isActive; return Task.CompletedTask; }
    public Task DeleteAsync(int id) { Sites.RemoveAll(s => s.Id == id); return Task.CompletedTask; }
    public Task<int> CountJobsAsync(int siteId) => Task.FromResult(JobCounts.GetValueOrDefault(siteId));
}
