using FieldForce.Core.Dtos;
using FieldForce.Core.Entities;
using FieldForce.Core.Exceptions;
using FieldForce.Core.Services;
using FieldForce.Core.Validators;
using FieldForce.Tests.Fakes;

namespace FieldForce.Tests;

public class CustomerSiteServiceTests
{
    private readonly InMemoryCustomerRepository _customers = new();
    private readonly InMemorySiteRepository _sites = new();

    private CustomerService Customers => new(_customers, new SaveCustomerValidator());
    private SiteService Sites => new(_sites, _customers, new SaveSiteValidator());

    public CustomerSiteServiceTests()
    {
        _customers.Customers.Add(new Customer { Id = 1, Name = "Active Co", IsActive = true });
        _customers.Customers.Add(new Customer { Id = 2, Name = "Old Co", IsActive = false });
        _customers.Sites = _sites.Sites; // the customer repo counts the same site list
    }

    private static SaveSiteRequest Site(int customerId = 1, decimal lat = 31.5204m, decimal lng = 74.3587m) =>
        new(customerId, "Tower A", "12 Main Boulevard", "Lahore", lat, lng, null);

    [Fact]
    public async Task CreateCustomer_TrimsAndStoresEmptyOptionalFieldsAsNull()
    {
        var created = await Customers.CreateAsync(new SaveCustomerRequest("  New Co  ", " ", null, "", null));

        Assert.Equal("New Co", created.Name);
        Assert.Null(created.ContactName);
        Assert.Null(created.ContactEmail);
        Assert.True(created.IsActive);
    }

    [Fact]
    public async Task CreateCustomer_InvalidEmail_ReturnsFieldError()
    {
        var ex = await Assert.ThrowsAsync<DomainValidationException>(() =>
            Customers.CreateAsync(new SaveCustomerRequest("Co", null, null, "not-an-email", null)));

        Assert.Contains("contactEmail", ex.Errors.Keys);
    }

    [Fact]
    public async Task DeleteCustomer_WithSites_IsConflictSuggestingDeactivate()
    {
        await Sites.CreateAsync(Site());

        var ex = await Assert.ThrowsAsync<ConflictException>(() => Customers.DeleteAsync(1));

        Assert.Equal("has_dependents", ex.Code);
        Assert.Contains("Deactivate", ex.Message);
    }

    [Fact]
    public async Task DeleteCustomer_WithoutSites_Removes()
    {
        await Customers.DeleteAsync(2);

        Assert.DoesNotContain(_customers.Customers, c => c.Id == 2);
    }

    [Fact]
    public async Task CreateSite_ForDeactivatedCustomer_ReturnsCustomerFieldError()
    {
        var ex = await Assert.ThrowsAsync<DomainValidationException>(() => Sites.CreateAsync(Site(customerId: 2)));

        Assert.Contains("customerId", ex.Errors.Keys);
    }

    [Fact]
    public async Task CreateSite_UnknownCustomer_ReturnsCustomerFieldError()
    {
        var ex = await Assert.ThrowsAsync<DomainValidationException>(() => Sites.CreateAsync(Site(customerId: 99)));

        Assert.Contains("customerId", ex.Errors.Keys);
    }

    [Theory]
    [InlineData(91, 74)]
    [InlineData(31, 181)]
    public async Task CreateSite_CoordinatesOutOfRange_AreRejected(decimal lat, decimal lng)
    {
        await Assert.ThrowsAsync<DomainValidationException>(() => Sites.CreateAsync(Site(lat: lat, lng: lng)));
    }

    [Fact]
    public async Task CreateSite_RoundsCoordinatesToSixDecimals()
    {
        var created = await Sites.CreateAsync(Site(lat: 31.52040049m, lng: 74.35870051m));

        Assert.Equal(31.520400m, created.Latitude);
        Assert.Equal(74.358701m, created.Longitude);
    }

    [Fact]
    public async Task DeleteSite_WithJobs_IsConflict()
    {
        var site = await Sites.CreateAsync(Site());
        _sites.JobCounts[site.Id] = 3;

        var ex = await Assert.ThrowsAsync<ConflictException>(() => Sites.DeleteAsync(site.Id));

        Assert.Contains("3 job(s)", ex.Message);
    }
}
