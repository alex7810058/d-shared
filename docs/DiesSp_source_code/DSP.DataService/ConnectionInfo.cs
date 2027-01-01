using System.Data.Odbc;
using System.Data.OleDb;
using System.Diagnostics;
using System.Globalization;
using System.Linq;
using LinqToDB;

namespace DSP.DataService
{
  /// <summary>
  /// Информация о соединении с базой данных
  /// </summary>
  public class ConnectionInfo
  {
    #region Constants
    public const string OdbcProvider = "MSDASQL.1";
    public const string JetProvider = "Microsoft.Jet.OLEDB.4.0";
    public const string SqlProvider = "SQLOLEDB";
    public const string SqlProvider1 = "SQLOLEDB.1";
    public const string SqlNc11Provider = "SQLNCLI11";
    public const string SqlNc11Provider1 = "SQLNCLI11.1";
    public const string SqlNc12Provider = "SQLNCLI12";
    public const string SqlNc12Provider1 = "SQLNCLI12.1";
    #endregion

    private string _connStr;

    private ConnectionInfo()
    {
    }

    #region Properties

    /// <summary>
    /// Имя OLE DB провайдера
    /// </summary>
    public string OledbProvider { get; set; }

    /// <summary>
    /// Имя linq2db провайдера
    /// </summary>
    public string Provider { get; set; }

    /// <value>
    /// Имя DSN ODBC
    /// </value>
    public string Dsn { get; private set; }

    /// <value>
    /// Имя базы данных
    /// </value>
    public string Database { get; private set; } = "Sadko";

    /// <value>
    /// Имя сервера
    /// </value>
    public string Server { get; private set; }

    /// <value>
    /// Номер порта
    /// </value>
    public string Port { get; private set; }

    /// <value>
    /// Имя пользователя (login name)
    /// </value>
    public string UserName { get; private set; }

    /// <value>
    /// Пароль пользователя (login password)
    /// </value>
    public string Password { get; private set; }

    /// <value>
    /// Используется провайдер MS SQL Server
    /// </value>
    public bool IsSql { get; private set; }

    /// <value>
    /// Используется провайдер MS Jet
    /// </value>
    public bool IsJet { get; private set; }

    /// <value>
    /// Используется PostgreSQL
    /// </value>
    public bool IsPg { get; private set; }

    /// <value>
    /// Используется Oracle
    /// </value>
    public bool IsOra { get; private set; }

    /// <value>
    /// Интегрированная безопасность
    /// </value>
    public bool IntegratedSecurity { get; private set; }

    #endregion

    public string GetConnString()
    {
      if (null != _connStr) return _connStr;
      if (string.IsNullOrEmpty(Provider)) return null;
      switch (Provider) {
      case ProviderName.SqlServer2014:
      case ProviderName.SqlServer2012:
      case ProviderName.SqlServer2017:
      case ProviderName.SqlServer2005:
      case ProviderName.SqlServer2000:
        _connStr = IntegratedSecurity
          ? $"Server={Server};Database={Database};User={UserName};Password={Password};Enlist=false;APP=DiesSP"
          : $"Server={Server};Database={Database};Integrated Security=true;Enlist=false;APP=DiesSP";
        break;
      case ProviderName.PostgreSQL95:
      case ProviderName.PostgreSQL:
      case ProviderName.PostgreSQL93:
      case ProviderName.PostgreSQL92:
        _connStr = $"Server={Server};Port={Port};Database={Database};User Id={UserName};Password={Password};Pooling=true;MinPoolSize=10;MaxPoolSize=100;";
        break;
      case ProviderName.Oracle:
      case ProviderName.OracleManaged:
        _connStr = $"Data Source=(DESCRIPTION=(ADDRESS=(PROTOCOL=TCP)(HOST={Server})(PORT={Port}))(CONNECT_DATA=(SERVICE_NAME={Database})));User Id={UserName};Password={Password};";
        break;
      case ProviderName.Access:
        _connStr = $"Provider=Microsoft.Jet.OLEDB.4.0;Data Source={Database};Locale Identifier=1033;Jet OLEDB:Engine Type=5";
        break;
      default:
        Debug.Assert(false);
        break;
      }
      return _connStr;
    }


    #region Parsers
    public static ConnectionInfo Parse(string src)
    {
      const string providerFld = "Provider";

      var result = new ConnectionInfo();
      if (string.IsNullOrEmpty(src) || !src.StartsWith(providerFld)) {
        result.OledbProvider = SqlProvider1;
        result.Provider = ProviderName.SqlServer2014;
        result.Server = @".\sqlexpress";
        result.UserName = "sadko";
        result.Password = "sadko";
        result.IsSql = true;
        return result;
      }

      // получаем имя неуправляемого провайдера
      var pos = src.IndexOf(';');
      Debug.Assert(pos > 0);
      result.OledbProvider = src.Substring(providerFld.Length + 1, pos - providerFld.Length - 1);
      var connStr = src.Substring(pos + 1);

      // разбираем в зависимости от управляемого провайдера
      switch (result.OledbProvider) {
      case SqlProvider:
      case SqlProvider1:
      case SqlNc11Provider:
      case SqlNc11Provider1:
      case SqlNc12Provider:
      case SqlNc12Provider1:
        var sqlBuilder = new System.Data.SqlClient.SqlConnectionStringBuilder(connStr);
        result.IsSql = true;
        result.Provider = ProviderName.SqlServer2014;
        result.Server = sqlBuilder.DataSource;
        result.Database = sqlBuilder.InitialCatalog;
        if (0 == result.Database.Length) {
          var db = sqlBuilder.AttachDBFilename.Trim('"');
          if (db.StartsWith("AttachDbFilename", true, CultureInfo.InvariantCulture)) {
            db = db.Substring(db.IndexOf('=') + 1).TrimStart('"');
            result.Database = db;
          }
        }
        result.IntegratedSecurity = sqlBuilder.IntegratedSecurity;
        result.UserName = sqlBuilder.UserID;
        result.Password = sqlBuilder.Password;
        break;
      case JetProvider:
        var oleBuilder = new OleDbConnectionStringBuilder(connStr);
        result.IsJet = true;
        result.Provider = ProviderName.Access;
        result.Server = string.Empty;
        result.Database = oleBuilder.DataSource;
        if (oleBuilder.TryGetValue("User ID", out var o))
          result.UserName = o.ToString();
        if (oleBuilder.TryGetValue("Password", out o))
          result.Password = o.ToString();
        break;
      default:
        oleBuilder = new OleDbConnectionStringBuilder(connStr);
        if (result.OledbProvider == OdbcProvider) {
          result.Dsn = oleBuilder.DataSource;
          var conn = new OdbcConnection($"DSN={result.Dsn}");
          conn.Open();
          if (conn.Driver.StartsWith("PSQL")) {
            result.IsPg = true;
            result.Provider = ProviderName.PostgreSQL95;
            if (oleBuilder.TryGetValue("Extended Properties", out var ep)) {
              var props = (from token in ep.ToString().Split(';')
                           let pair = token.Split('=')
                           select new { N = pair[0], V = pair[1] })
                .ToDictionary(s => s.N, s => s.V);
              result.Server = props.TryGetValue("SERVER", out var v) ? v : "localhost";
              result.Port = props.TryGetValue("PORT", out v) ? v : "5432";
              result.UserName = props.TryGetValue("UID", out v) ? v : "sadko";
              result.Password = props.TryGetValue("PWD", out v) ? v : "sadko";
            }
            else {
              result.Server = "localhost";
              result.Port = "5432";
              result.UserName = "sadko";
              result.Password = "sadko";
            }
          }
          if (conn.Driver.StartsWith("SQORA")) {
            result.IsOra = true;
            result.Provider = ProviderName.Oracle;
            if (!string.IsNullOrEmpty(conn.DataSource)) {
              var props = conn.DataSource.Split('/');
              if (props.Length > 0) {
                var addr = props[0].Split(':');
                result.Server = addr[0];
                result.Port = (addr.Length > 1) ? addr[1] : "1521";
              }
              if (props.Length > 1)
                result.Database = props[1];
            }
            else {
              result.Server = "localhost";
              result.Port = "1521";
            }
            result.UserName = "sadko";
            result.Password = "sadko";
          }
          else if (conn.Driver.StartsWith("ODBCJT")) {
            result.IsJet = true;
            result.Provider = ProviderName.Access;
          }
          else if (conn.Driver.StartsWith("SQLSRV") || 
                   conn.Driver.StartsWith("SQLNCLI") ||
                   conn.Driver.StartsWith("MSODBCSQL")) {
            result.IsSql= true;
            result.Provider = ProviderName.SqlServer2014;
          }
          if (!string.IsNullOrEmpty(conn.Database))
            result.Database = conn.Database;
          conn.Close();
        }
        else
          result.Server = oleBuilder.DataSource;
        if (oleBuilder.TryGetValue("Initial Catalog", out o))
          result.Database = o.ToString();
        if (oleBuilder.TryGetValue("User ID", out o))
          result.UserName = o.ToString();
        if (oleBuilder.TryGetValue("Password", out o))
          result.Password = o.ToString();
        break;
      }
      return result;
    }
    #endregion
  }
}