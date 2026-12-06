using FieldForce.Core.Dtos;
using FieldForce.Core.Entities;
using FieldForce.Core.Enums;
using FieldForce.Core.Exceptions;
using FieldForce.Core.Services;
using FieldForce.Core.Validators;
using FieldForce.Infrastructure.Security;
using FieldForce.Tests.Fakes;

namespace FieldForce.Tests;

public class UserServiceTests
{
    private static User Make(int id, UserRole role, string email, bool active = true) =>
        new() { Id = id, FullName = $"User {id}", Email = email, Role = role, IsActive = active, PasswordHash = "x" };

    private static (UserService service, InMemoryUserRepository repo) Setup(int currentId, UserRole currentRole)
    {
        var repo = new InMemoryUserRepository(
            Make(1, UserRole.Admin, "admin@test.local"),
            Make(2, UserRole.Planner, "planner@test.local"),
            Make(4, UserRole.FieldStaff, "staff1@test.local"));
        var service = new UserService(repo, new BCryptPasswordHasher(), new FakeCurrentUser(currentId, currentRole),
            new CreateUserValidator(), new UpdateUserValidator());
        return (service, repo);
    }

    private static CreateUserRequest NewStaff(string email = "new@test.local", string password = "Secret123", UserRole role = UserRole.FieldStaff) =>
        new("New Person", email, password, role, "+92 300 0000000");

    [Fact]
    public async Task Create_ValidFieldStaff_HashesPasswordAndActivates()
    {
        var (service, repo) = Setup(2, UserRole.Planner);

        var created = await service.CreateAsync(NewStaff());

        var stored = repo.Users.Single(u => u.Id == created.Id);
        Assert.True(stored.IsActive);
        Assert.NotEqual("Secret123", stored.PasswordHash);
        Assert.True(new BCryptPasswordHasher().Verify("Secret123", stored.PasswordHash));
    }

    [Fact]
    public async Task Create_DuplicateEmailAnyCase_ReturnsEmailFieldError()
    {
        var (service, _) = Setup(1, UserRole.Admin);

        var ex = await Assert.ThrowsAsync<DomainValidationException>(() => service.CreateAsync(NewStaff("STAFF1@test.local")));

        Assert.Contains("email", ex.Errors.Keys);
    }

    [Theory]
    [InlineData("short1")]       // too short
    [InlineData("onlyletters")]  // no digit
    [InlineData("12345678")]     // no letter
    public async Task Create_WeakPassword_ReturnsPasswordFieldError(string password)
    {
        var (service, _) = Setup(1, UserRole.Admin);

        var ex = await Assert.ThrowsAsync<DomainValidationException>(() => service.CreateAsync(NewStaff(password: password)));

        Assert.Contains("password", ex.Errors.Keys);
    }

    [Fact]
    public async Task Create_MissingFields_ReturnsCamelCaseKeys()
    {
        var (service, _) = Setup(1, UserRole.Admin);

        var ex = await Assert.ThrowsAsync<DomainValidationException>(() =>
            service.CreateAsync(new CreateUserRequest("", "", "", null, null)));

        Assert.Contains("fullName", ex.Errors.Keys);
        Assert.Contains("email", ex.Errors.Keys);
        Assert.Contains("password", ex.Errors.Keys);
        Assert.Contains("role", ex.Errors.Keys);
    }

    [Fact]
    public async Task Create_PlannerCreatingAdmin_IsForbidden()
    {
        var (service, _) = Setup(2, UserRole.Planner);

        await Assert.ThrowsAsync<ForbiddenException>(() => service.CreateAsync(NewStaff(role: UserRole.Admin)));
    }

    [Fact]
    public async Task List_Planner_AlwaysGetsFieldStaffOnly()
    {
        var (service, _) = Setup(2, UserRole.Planner);

        var page = await service.ListAsync(new UserQuery(Role: UserRole.Admin));

        Assert.All(page.Items, u => Assert.Equal(UserRole.FieldStaff, u.Role));
    }

    [Fact]
    public async Task Get_PlannerAskingForAdmin_LooksLikeNotFound()
    {
        var (service, _) = Setup(2, UserRole.Planner);

        await Assert.ThrowsAsync<NotFoundException>(() => service.GetAsync(1));
    }

    [Fact]
    public async Task SetActive_Self_IsRejected()
    {
        var (service, _) = Setup(1, UserRole.Admin);

        var ex = await Assert.ThrowsAsync<DomainValidationException>(() => service.SetActiveAsync(1, false));

        Assert.Contains("isActive", ex.Errors.Keys);
    }

    [Fact]
    public async Task SetActive_DeactivateStaff_TakesThemOffDuty()
    {
        var (service, repo) = Setup(2, UserRole.Planner);
        repo.Users.Single(u => u.Id == 4).IsOnDuty = true;

        var result = await service.SetActiveAsync(4, false);

        Assert.False(result.IsActive);
        Assert.False(result.IsOnDuty);
    }

    [Fact]
    public async Task Update_OwnRole_IsRejected()
    {
        var (service, _) = Setup(1, UserRole.Admin);

        var ex = await Assert.ThrowsAsync<DomainValidationException>(() =>
            service.UpdateAsync(1, new UpdateUserRequest("Admin", "admin@test.local", UserRole.Planner, null, null)));

        Assert.Contains("role", ex.Errors.Keys);
    }

    [Fact]
    public async Task Update_EmptyNewPassword_KeepsOldHash()
    {
        var (service, repo) = Setup(1, UserRole.Admin);

        await service.UpdateAsync(4, new UpdateUserRequest("Renamed", "staff1@test.local", UserRole.FieldStaff, null, ""));

        Assert.Equal("x", repo.Users.Single(u => u.Id == 4).PasswordHash);
        Assert.Equal("Renamed", repo.Users.Single(u => u.Id == 4).FullName);
    }

    [Fact]
    public async Task Delete_UnreferencedStaff_RemovesThem()
    {
        var (service, repo) = Setup(2, UserRole.Planner);

        await service.DeleteAsync(4);

        Assert.DoesNotContain(repo.Users, u => u.Id == 4);
    }

    [Fact]
    public async Task Delete_StaffWithHistory_ConflictsAndKeepsThem()
    {
        var (service, repo) = Setup(1, UserRole.Admin);
        repo.Referenced.Add(4);

        var ex = await Assert.ThrowsAsync<ConflictException>(() => service.DeleteAsync(4));

        Assert.Equal("has_dependents", ex.Code);
        Assert.Contains(repo.Users, u => u.Id == 4);
    }

    [Fact]
    public async Task Delete_Self_IsRejected()
    {
        var (service, repo) = Setup(1, UserRole.Admin);

        var ex = await Assert.ThrowsAsync<ConflictException>(() => service.DeleteAsync(1));

        Assert.Equal("cannot_delete_self", ex.Code);
        Assert.Contains(repo.Users, u => u.Id == 1);
    }

    [Fact]
    public async Task Delete_PlannerDeletingAdmin_LooksLikeNotFound()
    {
        var (service, repo) = Setup(2, UserRole.Planner);

        await Assert.ThrowsAsync<NotFoundException>(() => service.DeleteAsync(1));

        Assert.Contains(repo.Users, u => u.Id == 1);
    }
}
