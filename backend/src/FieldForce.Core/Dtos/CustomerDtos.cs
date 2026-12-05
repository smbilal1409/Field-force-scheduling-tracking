using FieldForce.Core.Entities;

namespace FieldForce.Core.Dtos;

public sealed record CustomerDto(int Id, string Name, string? ContactName, string? ContactPhone, string? ContactEmail,
    string? Notes, bool IsActive, int SiteCount)
{
    public static CustomerDto From(Customer c) =>
        new(c.Id, c.Name, c.ContactName, c.ContactPhone, c.ContactEmail, c.Notes, c.IsActive, c.SiteCount);
}

public sealed record CustomerQuery(string? Search = null, bool? Active = null, int Page = 1, int PageSize = 20);

public sealed record SaveCustomerRequest(string? Name, string? ContactName, string? ContactPhone, string? ContactEmail, string? Notes);

public sealed record SiteDto(int Id, int CustomerId, string CustomerName, string Name, string AddressLine, string City,
    decimal Latitude, decimal Longitude, string? AccessNotes, bool IsActive)
{
    public static SiteDto From(Site s) =>
        new(s.Id, s.CustomerId, s.CustomerName, s.Name, s.AddressLine, s.City, s.Latitude, s.Longitude, s.AccessNotes, s.IsActive);
}

public sealed record SiteQuery(int? CustomerId = null, string? Search = null, bool? Active = null, int Page = 1, int PageSize = 50);

public sealed record SaveSiteRequest(int? CustomerId, string? Name, string? AddressLine, string? City,
    decimal? Latitude, decimal? Longitude, string? AccessNotes);
