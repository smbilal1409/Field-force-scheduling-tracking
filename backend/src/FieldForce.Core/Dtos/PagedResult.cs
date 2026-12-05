namespace FieldForce.Core.Dtos;

/// <summary>One page of a list plus the total, so the UI can show "1–20 of 57" and page buttons.</summary>
public sealed record PagedResult<T>(IReadOnlyList<T> Items, int Total, int Page, int PageSize);
