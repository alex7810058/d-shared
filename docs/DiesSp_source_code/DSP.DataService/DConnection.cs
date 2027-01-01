using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using LinqToDB;
using LinqToDB.Data;
using LinqToDB.DataProvider;
using LinqToDB.DataProvider.Access;
using LinqToDB.DataProvider.PostgreSQL;
using LinqToDB.DataProvider.SQLite;
using LinqToDB.DataProvider.SqlServer;
using DSP.DataService.Profile;

namespace DSP.DataService
{
  public class DConnection : DataConnection
  {
    #region Constructors
    public DConnection(ConnectionWinads connWinads)
      : base(connWinads.ProviderDb == Provider.Sql
          ? (IDataProvider)new SqlServerDataProvider("System.Data.SqlClient1", SqlServerVersion.v2005)
          : connWinads.ProviderDb == Provider.Access ? new AccessDataProvider() : (IDataProvider)new PostgreSQLDataProvider(),
        connWinads.ConnStr)
    {
    }

    /* public DbDies(string connString) : base()
     {
         //DataConnection.AddDataProvider(new SqlServerDataProvider("System.Data.SqlClient1", SqlServerVersion.v2008));
         AddConfiguration(str, str, new SqlServerDataProvider("System.Data.SqlClient1", SqlServerVersion.v2008));
     }*/
    #endregion

    #region Properties
    public ITable<Acoustic> Acoustic { get { return GetTable<Acoustic>(); } }
    public ITable<TechParameter> TechParameter { get { return GetTable<TechParameter>(); } }
    public ITable<DiagState> DiagState { get { return GetTable<DiagState>(); } }
    public ITable<Plant> Plant { get { return GetTable<Plant>(); } }
    public ITable<House> House { get { return GetTable<House>(); } }
    public ITable<Unit> Unit { get { return GetTable<Unit>(); } }
    public ITable<Route> Route { get { return GetTable<Route>(); } }
    #endregion
  }
}
