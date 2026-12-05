using FieldForce.Core.Dtos;
using FieldForce.Core.Entities;
using FieldForce.Core.Exceptions;
using FieldForce.Core.Interfaces;
using FieldForce.Core.Validators;
using FluentValidation;

namespace FieldForce.Core.Services;

/// <summary>
/// Sites: a place where work happens, owned by one customer, with map coordinates.
/// New sites can only be added to active customers. A site with jobs cannot be deleted
/// (the jobs' history would point nowhere); deactivate it instead.
/// </summary>
public sealed class SiteService(ISiteRepository sites, ICustomerRepository customers, IValidator<SaveSiteRequest> validator)
{
    public async Task<PagedResult<SiteDto>> ListAsync(SiteQuery query)
    {
        var q = query with
        {
            Page = Math.Max(1, query.Page),
            PageSize = Math.Clamp(query.PageSize, 1, 200),
            Search = string.IsNullOrWhiteSpace(query.Search) ? null : query.Search.Trim(),
        };
        var page = await sites.ListAsync(q);
        return new PagedResult<SiteDto>(page.Items.Select(SiteDto.From).ToList(), page.Total, page.Page, page.PageSize);
    }

    public async Task<SiteDto> GetAsync(int id) => SiteDto.From(await LoadAsync(id));

    public async Task<SiteDto> CreateAsync(SaveSiteRequest request)
    {
        await validator.ValidateOrThrowAsync(request);
        await EnsureCustomerUsableAsync(request.CustomerId!.Value);
        var site = new Site { IsActive = true };
        Apply(site, request);
        var id = await sites.InsertAsync(site);
        return await GetAsync(id);
    }

    public async Task<SiteDto> UpdateAsync(int id, SaveSiteRequest request)
    {
        await validator.ValidateOrThrowAsync(request);
        var site = await LoadAsync(id);
        if (site.CustomerId != request.CustomerId)
            await EnsureCustomerUsableAsync(request.CustomerId!.Value);
        Apply(site, request);
        await sites.UpdateAsync(site);
        return await GetAsync(id);
    }

    public async Task<SiteDto> SetActiveAsync(int id, bool isActive)
    {
        await LoadAsync(id);
        await sites.SetActiveAsync(id, isActive);
        return await GetAsync(id);
    }

    public async Task DeleteAsync(int id)
    {
        await LoadAsync(id);
        var jobs = await sites.CountJobsAsync(id);
        if (jobs > 0)
            throw new ConflictException("has_dependents",
                $"This site has {jobs} job(s), so it cannot be deleted. Deactivate it instead – its job history is kept.");
        await sites.DeleteAsync(id);
    }

    private async Task<Site> LoadAsync(int id) => await sites.GetByIdAsync(id) ?? throw new NotFoundException("Site", id);

    private async Task EnsureCustomerUsableAsync(int customerId)
    {
        var customer = await customers.GetByIdAsync(customerId);
        if (customer is null)
            throw new DomainValidationException("customerId", "That customer does not exist.");
        if (!customer.IsActive)
            throw new DomainValidationException("customerId", "That customer is deactivated. Reactivate it before adding sites.");
    }

    private static void Apply(Site s, SaveSiteRequest r)
    {
        s.CustomerId = r.CustomerId!.Value;
        s.Name = r.Name!.Trim();
        s.AddressLine = r.AddressLine!.Trim();
        s.City = r.City!.Trim();
        // 6 decimal places = the column's precision (about 10 cm)
        s.Latitude = Math.Round(r.Latitude!.Value, 6);
        s.Longitude = Math.Round(r.Longitude!.Value, 6);
        s.AccessNotes = CustomerService.Clean(r.AccessNotes);
    }
}
