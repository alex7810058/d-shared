using System;
using System.Collections.Generic;
using System.Data.SqlClient;
using System.Diagnostics;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using LinqToDB;
using LinqToDB.Data;

namespace DSP.DataService
{
  public class SadkoDb : DataConnection
  {
    private SadkoDb(string provider, string connStr) : base(provider, connStr)
    {
    }

    public static SadkoDb Create(ConnectionInfo info)
    {
      Debug.Assert(null != info);
      return new SadkoDb(info.Provider, info.GetConnString());
    }

    #region Properties
    public ITable<Acoustic> Acoustics { get { return GetTable<Acoustic>(); } }
    public ITable<TechParameter> TechParameters { get { return GetTable<TechParameter>(); } }
    public ITable<Plant> Plants { get { return GetTable<Plant>(); } }
    public ITable<House> Houses { get { return GetTable<House>(); } }
    public ITable<Unit> Units { get { return GetTable<Unit>(); } }
    public ITable<Route> Routes { get { return GetTable<Route>(); } }
    #endregion

    #region Helpers

    internal static T[] ToArray<T>(IQueryable<T> q)
    {
      Debug.Assert(null != q);
      return Build(q.ToArray);
    }

    internal static Task<T[]> ToArrayAsync<T>(IQueryable<T> q, CancellationToken token = default)
    {
      Debug.Assert(null != q);
      return Build(() => q.ToArrayAsync(token));
    }

    internal static List<T> ToList<T>(IQueryable<T> q)
    {
      Debug.Assert(null != q);
      return Build(q.ToList);
    }

    internal static Task<List<T>> ToListAsync<T>(IQueryable<T> q, CancellationToken token = default)
    {
      Debug.Assert(null != q);
      return Build(() => q.ToListAsync(token));
    }

    internal static Dictionary<TKey, T> ToDictionary<TKey, T>(IQueryable<T> q, Func<T, TKey> keySelector)
    {
      Debug.Assert(null != q);
      Debug.Assert(null != keySelector);
      return Build(() => q.ToDictionary(keySelector));
    }

    internal BulkCopyRowsCopied BulkCopy<T>(ICollection<T> source) where T : class
    {
      var firstTry = true;
      Retry:
      try {
        return DataConnectionExtensions.BulkCopy(this, source);
      }
      catch (Exception) {
        if (firstTry) {
          firstTry = false;
          goto Retry;
        }
        throw;
      }
      finally {
        DisposeCommand();
      }
    }

    #endregion

    #region Implementation

    private static Task<TResult> Build<TResult>(Func<Task<TResult>> builder)
    {
      Debug.Assert(null != builder);
      var firstTry = true;
      Retry:
      try {
        return builder();
      }
      catch (Exception) {
        if (firstTry) {
          firstTry = false;
          goto Retry;
        }
        throw;
      }
    }

    private static TResult Build<TResult>(Func<TResult> builder)
    {
      Debug.Assert(null != builder);
      var firstTry = true;
      Retry:
      try {
        return builder();
      }
      catch (Exception) {
        if (firstTry) {
          firstTry = false;
          goto Retry;
        }
        throw;
      }
    }

    #endregion

  }

}
