using System.Data;
using FieldForce.Core.Interfaces;

namespace FieldForce.Infrastructure.Data;

/// <summary>Opens a connection, starts a transaction, runs the work, commits; rolls back on any exception.</summary>
public sealed class TransactionRunner(IDbConnectionFactory db) : ITransactionRunner
{
    public async Task<T> RunAsync<T>(Func<IDbTransaction, Task<T>> work)
    {
        using var connection = db.Create();
        connection.Open();
        // READ COMMITTED: we lock the rows we change with SELECT … FOR UPDATE, so we do not need
        // MySQL's default REPEATABLE READ snapshot (which also takes more "gap" locks).
        using var tx = connection.BeginTransaction(IsolationLevel.ReadCommitted);
        try
        {
            var result = await work(tx);
            tx.Commit();
            return result;
        }
        catch
        {
            tx.Rollback();
            throw;
        }
    }
}
