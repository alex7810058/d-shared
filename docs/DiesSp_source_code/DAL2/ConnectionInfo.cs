using System;
using System.Data.Common;
using System.Diagnostics;
using System.Globalization;
// ReSharper disable CollectionNeverQueried.Local

namespace DAL
{
  /// <summary>
  /// Информация о соединении с базой данных
  /// </summary>
  public class ConnectionInfo
  {
    #region Constants

    private const string OleDbProvider = "System.Data.OleDb";
    private const string OracleProvider = "System.Data.OracleClient";
    private const string SqlProvider = "System.Data.SqlClient";
    #endregion

    #region Constructors

    private ConnectionInfo()
    {
    }

    #endregion

    #region Properties

    /// <summary>
    /// Фабрика провайдера
    /// </summary>
    internal DbProviderFactory DbProviderFactory { get; private set; }

    /// <summary>
    /// Имя управляемого провайдера
    /// </summary>
    public string ProviderName { get; set; } = string.Empty;

    /// <value>
    /// строка соединения для конкретного провайдера БД
    /// </value>
    public string DbProviderConnectionString { get; set; } = string.Empty;

    /// <value>
    /// Имя базы данных
    /// </value>
    public string DatabaseName { get; set; }

    /// <value>
    /// Имя сервера
    /// </value>
    public string ServerName { get; set; }

    /// <value>
    /// Имя пользователя (login name)
    /// </value>
    public string UserName { get; private set; } = string.Empty;

    /// <value>
    /// Пароль пользователя (login password)
    /// </value>
    public string Password { get; private set; } = string.Empty;

    /// <value>
    /// Используется провайдер MS SQL Server
    /// </value>
    public bool IsSql { get; private set; }

    /// <value>
    /// Интегрированная безопасность
    /// </value>
    public bool IntegratedSecurity { get; private set; }

    #endregion

    #region Parsers
    private static string GetManagedProviderName(string provider)
    {
      var s = provider?.ToLower() ?? "sqlserver";
      // для БД Access приходится использовать OLEDB провайдер
      // иначе используем управляемый провайдер
      if (s.Contains("sqloledb") || s.Contains("sqlncli") || s.Contains("sqlserver"))
        return SqlProvider;
      if (s.Contains("jet") || s.Contains("ace") || s.Contains("oledb"))
        return OleDbProvider;
      if (s.Contains("msdora"))
        return OracleProvider;
      return string.Empty;
    }

    public static ConnectionInfo Parse(string src, string providerName=null)
    {
      const string providerFld = "Provider";
      const string serverSpnFld = "Server SPN";

      var result = new ConnectionInfo();
      if (string.IsNullOrEmpty(src)) {
        result.ProviderName = SqlProvider;
        result.ServerName = @".\sqlexpress";
        result.DatabaseName = "Sadko";
        result.UserName = "sadko";
        result.Password = "sadko";
        result.IsSql = true;
        result.DbProviderFactory = DbProviderFactories.GetFactory(SqlProvider);
        result.DbProviderConnectionString = 
          @"Server=.\sqlexpress;Database=Sadko;User=sadko;Password=sadko;Enlist=false;APP=DiesSp";
        return result;
      }

      string oleDbProviderName = null;
      string databaseName = null;

      if (src.StartsWith(providerFld)) {
        // получаем имя неуправляемого провайдера
        var pos = src.IndexOf(';');
        Debug.Assert(pos > 0);
        oleDbProviderName = src.Substring(providerFld.Length + 1, pos - providerFld.Length - 1);
        // получаем имя управляемого провайдера
        providerName = GetManagedProviderName(oleDbProviderName);
      }
      else {
        // получаем имя управляемого провайдера
        providerName = GetManagedProviderName(providerName);
      }
      if (!string.IsNullOrEmpty(providerName)) {
        result.DbProviderFactory = DbProviderFactories.GetFactory(providerName);
        // для управляемого провайдера из строки соединения убираем параметр провайдера
        var builder = new DbConnectionStringBuilder { ConnectionString = src };
        if (!providerName.Contains("OleDb"))
          builder.Remove(providerFld);
        builder.Remove(serverSpnFld);
        src = builder.ConnectionString;
      }
      else if (!string.IsNullOrEmpty(oleDbProviderName)) {
        throw new ApplicationException($"Провайдер '{oleDbProviderName}' не поддерживается");
      }

      // разбираем в зависимости от управляемого провайдера
      switch (providerName) {
      case SqlProvider:
        var sqlBuilder = new System.Data.SqlClient.SqlConnectionStringBuilder(src);
        result.IsSql = true;
        result.ServerName = sqlBuilder.DataSource;
        databaseName = sqlBuilder.InitialCatalog;
        if (0 == databaseName.Length) {
          databaseName = sqlBuilder.AttachDBFilename.Trim('"');
          if (databaseName.StartsWith("AttachDbFilename", true, CultureInfo.InvariantCulture)) {
            var pos = databaseName.IndexOf('=');
            databaseName = databaseName.Substring(pos + 1).Trim('"');
            sqlBuilder.AttachDBFilename = databaseName;
          }
        }
        Debug.Assert(databaseName.Length > 0);
        result.IntegratedSecurity = sqlBuilder.IntegratedSecurity;
        result.UserName = sqlBuilder.UserID;
        result.Password = sqlBuilder.Password;
        result.DbProviderConnectionString = sqlBuilder.ConnectionString;
        break;
      case OracleProvider:
#pragma warning disable 618
        var oraBuilder = new System.Data.OracleClient.OracleConnectionStringBuilder(src);
#pragma warning restore 618
        result.ServerName = oraBuilder.DataSource;
        result.IntegratedSecurity = oraBuilder.IntegratedSecurity;
        result.UserName = oraBuilder.UserID;
        result.Password = oraBuilder.Password;
        result.DbProviderConnectionString = oraBuilder.ConnectionString;
        break;
      case OleDbProvider:
        var oleBuilder = new System.Data.OleDb.OleDbConnectionStringBuilder(src);
        databaseName = oleBuilder.DataSource;
        if (oleBuilder.TryGetValue("User ID", out var o))
          result.UserName = o.ToString();
        if (oleBuilder.TryGetValue("Password", out o))
          result.Password = o.ToString();
        result.DbProviderConnectionString = oleBuilder.ConnectionString;
        break;
      }
      result.ProviderName = providerName;
      result.DatabaseName = databaseName;
      return result;
    }
    #endregion

  }
}