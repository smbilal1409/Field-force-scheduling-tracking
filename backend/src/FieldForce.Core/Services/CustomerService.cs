using FieldForce.Core.Dtos;
using FieldForce.Core.Entities;
using FieldForce.Core.Exceptions;
using FieldForce.Core.Interfaces;
using FieldForce.Core.Validators;
using FluentValidation;

namespace FieldForce.Core.Services;

/// <summary>
/// Customers: create, edit, deactivate, and delete only when nothing depends on them.
/// A customer with sites cannot be deleted (its sites and their jobs would lose their owner);
/// the user is told to deactivate it instead.
/// </summary>
public sealed class CustomerService(ICustomerRepository customers, IValidator<SaveCustomerRequest> validator)
{
    public async Task<PagedResult<CustomerDto>> ListAsync(CustomerQuery query)
    {
        var q = query with
        {
            Page = Math.Max(1, query.Page),
            PageSize = Math.Clamp(query.PageSize, 1, 100),
            Search = string.IsNullOrWhiteSpace(query.Search) ? null : query.Search.Trim(),
        };
        var page = await customers.ListAsync(q);
        return new PagedResult<CustomerDto>(page.Items.Select(CustomerDto.From).ToList(), page.Total, page.Page, page.PageSize);
    }

    public async Task<CustomerDto> GetAsync(int id) => CustomerDto.From(await LoadAsync(id));

    public async Task<CustomerDto> CreateAsync(SaveCustomerRequest request)
    {
        await validator.ValidateOrThrowAsync(request);
        var customer = new Customer { IsActive = true };
        Apply(customer, request);
        var id = await customers.InsertAsync(customer);
        return await GetAsync(id);
    }

    public async Task<CustomerDto> UpdateAsync(int id, SaveCustomerRequest request)
    {
        await validator.ValidateOrThrowAsync(request);
        var customer = await LoadAsync(id);
        Apply(customer, request);
        await customers.UpdateAsync(customer);
        return await GetAsync(id);
    }

    public async Task<CustomerDto> SetActiveAsync(int id, bool isActive)
    {
        await LoadAsync(id);
        await customers.SetActiveAsync(id, isActive);
        return await GetAsync(id);
    }

    public async Task DeleteAsync(int id)
    {
        await LoadAsync(id);
        var sites = await customers.CountSitesAsync(id);
        if (sites > 0)
            throw new ConflictException("has_dependents",
                $"This customer has {sites} site(s), so it cannot be deleted. Deactivate it instead – its history is kept.");
        await customers.DeleteAsync(id);
    }

    private async Task<Customer> LoadAsync(int id) =>
        await customers.GetByIdAsync(id) ?? throw new NotFoundException("Customer", id);

    private static void Apply(Customer c, SaveCustomerRequest r)
    {
        c.Name = r.Name!.Trim();
        c.ContactName = Clean(r.ContactName);
        c.ContactPhone = Clean(r.ContactPhone);
        c.ContactEmail = Clean(r.ContactEmail);
        c.Notes = Clean(r.Notes);
    }

    internal static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
