using FieldForce.Core.Dtos;
using FieldForce.Core.Entities;

namespace FieldForce.Core.Interfaces;

public interface ICustomerRepository
{
    Task<Customer?> GetByIdAsync(int id);
    Task<PagedResult<Customer>> ListAsync(CustomerQuery query);
    Task<int> InsertAsync(Customer customer);
    Task UpdateAsync(Customer customer);
    Task SetActiveAsync(int id, bool isActive);
    Task DeleteAsync(int id);
    Task<int> CountSitesAsync(int customerId);
}

public interface ISiteRepository
{
    Task<Site?> GetByIdAsync(int id);
    Task<PagedResult<Site>> ListAsync(SiteQuery query);
    Task<int> InsertAsync(Site site);
    Task UpdateAsync(Site site);
    Task SetActiveAsync(int id, bool isActive);
    Task DeleteAsync(int id);
    Task<int> CountJobsAsync(int siteId);
}
