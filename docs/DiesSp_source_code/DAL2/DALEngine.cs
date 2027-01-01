using System;
using System.Data;
using System.Data.Common;
using System.Collections;
using System.Collections.Generic;
using System.ComponentModel;
using System.Configuration;
using System.Globalization;
using System.Diagnostics;
using System.Linq;
using System.Threading.Tasks;

#pragma warning disable 2100

namespace DAL
{
  public interface IFillCollection<in T>
  {
    void AddToCollection(T item);
  };

  internal class CollectionFiller<T> : IFillCollection<T>
  {
    public ICollection<T> Result { get; }

    public CollectionFiller(ICollection<T> target)
    {
      Result = target ?? throw new ArgumentNullException(nameof(target));
    }

    #region IFillCollection Members
    public void AddToCollection(T item)
    {
      if (ReferenceEquals(item, null))
        throw new ArgumentNullException();
      Result.Add(item);
    }
    #endregion
  }

  internal class DictionaryFiller<TKey, T> : IFillCollection<T>
  {
    private readonly ITypeParser _typeParser;

    public IDictionary<TKey, T> Result { get; }

    public DictionaryFiller(ITypeParser typeParser, IDictionary<TKey, T> target)
    {
      _typeParser = typeParser ?? throw new ArgumentNullException(nameof(typeParser));
      Result = target ?? throw new ArgumentNullException(nameof(target));
    }

    #region IFillCollection Members
    public void AddToCollection(T item)
    {
      if (ReferenceEquals(item, null))
        throw new ArgumentNullException(nameof(item));

      var itemType = item.GetType();
      var keyProp = _typeParser.GetPrimaryKey(itemType) ?? _typeParser.GetForeignKey(itemType);
      if (keyProp == null)
        throw new ArgumentException("The object [" + itemType + "] doesn't have a Key attribute");
      var keyType = keyProp.PropertyType;
      var keyVal = (TKey)Convert.ChangeType(keyProp.GetValue(item), keyType);
      // ReSharper disable AssignNullToNotNullAttribute
      if ((keyType.IsValueType || !ReferenceEquals(null, keyVal)) && !Result.ContainsKey(keyVal))
        Result.Add(keyVal, item);
      // ReSharper restore AssignNullToNotNullAttribute
    }
    #endregion
  }

  /// <remarks>
  /// Database Access Level (DAL) DbEngine
  /// </remarks>
  public class DbEngine : IDbEngine
  {
    #region Fields
    // таймаут выполнения операций по умолчанию
    public static int DefaultTimeout = 30;
    // начальная дата, совместимая с Automation DATE
    internal static DateTime MinDate = new DateTime(1899, 12, 30);
    // анализатор типа объектов
    private readonly ITypeParser _typeParser;
    // фабрика объектов и их коллекций
    private readonly IObjectBuilder _objectBuilder;
    // построитель запросов
    private readonly IDbQueryBuilder _queryBuilder;
    // информация о текущем ист.данных
    private ConnectionInfo _info;
    #endregion

    #region Constructors
    protected DbEngine(ITypeParser typeParser, IObjectBuilder objectBuilder)
    {
      Debug.Assert(typeParser != null);
      Debug.Assert(objectBuilder != null);

      _typeParser = typeParser;
      _objectBuilder = objectBuilder;
      _queryBuilder = new DbQueryBuilder(this, typeParser);
    }

    public DbEngine(string cfgName, ITypeParser typeParser, IObjectBuilder objectBuilder)
      : this(typeParser, objectBuilder)
    {
      if (string.IsNullOrEmpty(cfgName)) return;
      var connSettings = ConfigurationManager.ConnectionStrings[cfgName];
      if (connSettings != null) {
        ConnectionString = connSettings.ConnectionString;
        _info = ConnectionInfo.Parse(ConnectionString, connSettings.ProviderName);
      }
    }

    public DbEngine(ITypeParser typeParser, IObjectBuilder objectBuilder, ConnectionInfo info)
    : this(typeParser, objectBuilder)
    {
      Debug.Assert(null != info);
      _info = info;
      ConnectionString = _info.DbProviderConnectionString;
    }
    #endregion

    #region Properties

    /// <summary>
    /// Строка соединения с основным источником данных
    /// </summary>
    public string ConnectionString { get; set; }

    /// <summary>
    /// Строка соединения с запасным источником данных
    /// </summary>
    public string ConnectionString2 { get; set; }

    /// <summary>
    /// Информация о текущем соединении
    /// </summary>
    public ConnectionInfo Info
    {
      get { return _info ??= ConnectionInfo.Parse(ConnectionString); }
    }

    public bool IsSqlDataProvider
    {
      get { return Info.IsSql; }
    }

    public IObjectBuilder ObjectBuilder
    {
      get { return _objectBuilder; }
    }

    public IDbQueryBuilder QueryBuilder => _queryBuilder;

    #endregion

    #region Parameters
    public DbConnection CreateConnection()
    {
      if (string.IsNullOrEmpty(ConnectionString))
        throw new ApplicationException("Не заданы параметры соединения с источником данных");

      try {
        // пытаемся соединиться с основным источником данных
        if (null == _info)
          _info = ConnectionInfo.Parse(ConnectionString);
        return DoCreateConnection();
      }
      catch (Exception) {
        // если есть резервный источник данных
        if (!string.IsNullOrEmpty(ConnectionString2)) {
          // пытаемся соединиться с резервным источником данных
          _info = ConnectionInfo.Parse(ConnectionString2);
          return DoCreateConnection();
        }
        throw;
      }
    }

    private DbConnection DoCreateConnection()
    {
      var conn = Info.DbProviderFactory.CreateConnection();
      Debug.Assert(null != conn);
      conn.ConnectionString = Info.DbProviderConnectionString;
      conn.Open();
      return conn;
    }

    public DbCommand CreateCommand()
    {
      return Info.DbProviderFactory.CreateCommand();
    }

    /// <summary>
    /// Создать параметр для ист.данных
    /// </summary>
    /// <param name="name">Имя параметра</param>
    /// <param name="value">Значение параметра</param>
    /// <param name="direction">Направление параметра</param>
    /// <returns>Команда для ист.данных</returns>
    public DbParameter CreateParameter(string name, object value, ParameterDirection direction = ParameterDirection.Input)
    {
      var p = Info.DbProviderFactory.CreateParameter();
      Debug.Assert(null != p);
      p.ParameterName = name;
      p.Direction = direction;
      if (null != value) {
        p.DbType = _typeParser.GetDbType(value.GetType());
        p.Value = value.GetType().IsEnum ? (int)value : value;
      }
      else {
        p.Value = DBNull.Value;
      }
      return p;
    }

    public DbDataAdapter CreateDataAdapter()
    {
      return Info.DbProviderFactory.CreateDataAdapter();
    }

    #endregion

    #region Exec using SP
    protected void ExecDataSetSp(DbCommand cmd, DataSet result, string tableName)
    {
      DbDataAdapter adapter = null;
      try {
        using (var conn = CreateConnection()) {
          cmd.Connection = conn;
          adapter = CreateDataAdapter();
          Debug.Assert(null != adapter);
          adapter.SelectCommand = cmd;
          adapter.Fill(result, tableName);
        }
      }
      catch (Exception e) {
        throw new DalException(e.Message, e, cmd.CommandText, nameof(ExecDataSetSp));
      }
      finally {
        adapter?.Dispose();
      }
    }

    public object ExecScalarCmd(DbCommand cmd, int timeout)
    {
      object result;
      try {
        using (var conn = CreateConnection()) {
          cmd.Connection = conn;
          cmd.CommandTimeout = timeout;
          result = cmd.ExecuteScalar();
        }
      }
      catch (Exception e) {
        throw new DalException(e.Message, e, cmd.CommandText, nameof(ExecScalarCmd));
      }
      return result;
    }

    public object ExecScalarCmd(DbCommand cmd)
    {
      return ExecScalarCmd(cmd, DefaultTimeout);
    }

    public int ExecNonQueryCmd(DbCommand cmd, int timeout)
    {
      return ExecNonQueryCmd(cmd, timeout, null);
    }

    public int ExecNonQueryCmd(DbCommand cmd, int timeout, DbConnection db)
    {
      var created = false;
      int result;
      try {
        if (null == db) {
          created = true;
          db = CreateConnection();
        }
        cmd.Connection = db;
        cmd.CommandTimeout = timeout;
        result = cmd.ExecuteNonQuery();
      }
      catch (Exception e) {
        throw new DalException(e.Message, e, cmd.CommandText, nameof(ExecNonQueryCmd));
      }
      finally {
        if (created) db?.Dispose();
      }
      return result;
    }

    public async Task<int> ExecNonQueryCmdAsync(DbCommand cmd, int timeout, DbConnection db)
    {
      var created = false;
      int result;
      try {
        if (null == db) {
          created = true;
          db = CreateConnection();
        }
        cmd.Connection = db;
        cmd.CommandTimeout = timeout;
        result = await cmd.ExecuteNonQueryAsync().ConfigureAwait(false);
      }
      catch (Exception e) {
        throw new DalException(e.Message, e, cmd.CommandText, nameof(ExecNonQueryCmd));
      }
      finally {
        if (created) db?.Dispose();
      }
      return result;
    }

    public Task<int> ExecNonQueryCmdAsync(DbCommand cmd, int timeout)
    {
      return ExecNonQueryCmdAsync(cmd, timeout, null);
    }

    public int ExecNonQueryCmd(DbCommand cmd)
    {
      return ExecNonQueryCmd(cmd, DefaultTimeout);
    }

    public int ExecProc(string procName, params DbParameter[] pars)
    {
      return ExecProc(procName, DefaultTimeout, pars);
    }

    public Task<int> ExecProcAsync(string procName, params DbParameter[] pars)
    {
      return ExecProcAsync(procName, DefaultTimeout, pars);
    }

    public int ExecProc(string procName, int timeout, params DbParameter[] pars)
    {
      return ExecProc(procName, timeout, null, pars);
    }

    public int ExecProc(string procName, int timeout, DbConnection db, params DbParameter[] pars)
    {
      if (string.IsNullOrEmpty(procName))
        throw new ArgumentException(nameof(procName));
      // build command
      using (var cmd = CreateCommand()) {
        Debug.Assert(null != cmd);
        cmd.CommandText = procName;
        cmd.CommandType = CommandType.StoredProcedure;
        if (null != pars)
          cmd.Parameters.AddRange(pars);
        return ExecNonQueryCmd(cmd, timeout, db);
      }
    }

    public Task<int> ExecProcAsync(string procName, int timeout, params DbParameter[] pars)
    {
      return ExecProcAsync(procName, timeout, null, pars);
    }

    public async Task<int> ExecProcAsync(string procName, int timeout, DbConnection db, params DbParameter[] pars)
    {
      if (string.IsNullOrEmpty(procName))
        throw new ArgumentException(nameof(procName));
      // build command
      using (var cmd = CreateCommand()) {
        Debug.Assert(null != cmd);
        cmd.CommandText = procName;
        cmd.CommandType = CommandType.StoredProcedure;
        if (null != pars)
          cmd.Parameters.AddRange(pars);
        return await ExecNonQueryCmdAsync(cmd, timeout, db).ConfigureAwait(false);
      }
    }
    #endregion

    #region Exec using strict SQL queries
    public void ExecDataSet(string query, DataSet result, string tableName)
    {
      DbCommand cmd = null;
      DbDataAdapter adapter = null;
      try {
        using (var conn = CreateConnection()) {
          cmd = CreateCommand();
          Debug.Assert(null != cmd);
          cmd.Connection = conn;
          cmd.CommandText = query;
          cmd.CommandType = CommandType.Text;
          adapter = CreateDataAdapter();
          Debug.Assert(null != adapter);
          adapter.SelectCommand = cmd;
          adapter.Fill(result, tableName);
        }
      }
      catch (Exception e) {
        throw new DalException(e.Message, e, query, nameof(ExecDataSet));
      }
      finally {
        adapter?.Dispose();
        cmd?.Dispose();
      }
    }

    public void ExecDataTable(string query, DataTable result)
    {
      DbCommand cmd = null;
      DbDataAdapter adapter = null;
      try {
        using (var conn = CreateConnection()) {
          cmd = CreateCommand();
          Debug.Assert(null != cmd);
          cmd.Connection = conn;
          cmd.CommandText = query;
          cmd.CommandType = CommandType.Text;
          adapter = CreateDataAdapter();
          Debug.Assert(null != adapter);
          adapter.SelectCommand = cmd;
          adapter.Fill(result);
        }
      }
      catch (Exception e) {
        throw new DalException(e.Message, e, query, nameof(ExecDataTable));
      }
      finally {
        adapter?.Dispose();
        cmd?.Dispose();
      }
    }

    protected DbDataReader ExecDataReaderCmd(DbCommand cmd, CommandBehavior behavior)
    {
      DbDataReader result = null;
      try {
        if (null == cmd.Connection)
          cmd.Connection = CreateConnection();
        result = cmd.ExecuteReader(behavior);
      }
      catch (Exception e) {
        result?.Dispose();
        throw new DalException(e.Message, e, cmd.CommandText, nameof(ExecDataReaderCmd));
      }
      return result;
    }

    protected DbDataReader ExecDataReaderCmd(DbCommand cmd)
    {
      return ExecDataReaderCmd(cmd, CommandBehavior.Default);
    }

    public DbDataReader ExecDataReader(string query, int timeout, CommandBehavior behavior)
    {
      DbCommand cmd = null;
      try {
        var conn = CreateConnection();
        cmd = conn.CreateCommand();
        cmd.CommandText = query;
        //cmd.CommandType = CommandType.Text; автомат. определение
        cmd.CommandTimeout = timeout;
        return ExecDataReaderCmd(cmd, behavior | CommandBehavior.CloseConnection);
      }
      catch (DbException e) {
        throw new DalException(e.Message, e, query, nameof(ExecDataReader));
      }
      finally {
        cmd?.Dispose();
      }
    }

    public DbDataReader ExecDataReader(string query)
    {
      return ExecDataReader(query, DefaultTimeout, CommandBehavior.Default);
    }

    public DbDataReader ExecDataReader(string query, int timeout)
    {
      return ExecDataReader(query, timeout, CommandBehavior.Default);
    }

    public DbDataReader ExecDataReader(string query, CommandBehavior behavior)
    {
      return ExecDataReader(query, DefaultTimeout, behavior);
    }

    public object ExecScalar(string query, int timeout, DbConnection conn)
    {
      object result;
      var createConnection = (conn == null);
      DbCommand cmd = null;
      try {
        if (createConnection)
          conn = CreateConnection();
        cmd = conn.CreateCommand();
        cmd.CommandText = query;
        cmd.CommandType = CommandType.Text;
        cmd.CommandTimeout = timeout;
        result = cmd.ExecuteScalar();
        if (DBNull.Value == result)
          result = null;
      }
      catch (Exception e) {
        throw new DalException(e.Message, e, query, nameof(ExecScalar));
      }
      finally {
        cmd?.Dispose();
        if (createConnection)
          conn?.Dispose();
      }
      return result;
    }

    public object ExecScalar(string query)
    {
      return ExecScalar(query, DefaultTimeout, null);
    }

    public int ExecNonQuery(DbQuery query, int timeout, DbConnection db)
    {
      int result;
      var created = (db == null);
      DbCommand cmd = null;
      try {
        if (created)
          db = CreateConnection();
        cmd = db.CreateCommand();
        cmd.CommandText = query.Text;
        cmd.CommandType = CommandType.Text;
        cmd.CommandTimeout = timeout;
        if (null != query.Parameters)
          foreach (var parameter in query.Parameters) {
            cmd.Parameters.Add(parameter);
          }
        result = cmd.ExecuteNonQuery();
      }
      catch (Exception e) {
        throw new DalException(e.Message, e, query.Text, nameof(ExecNonQuery));
      }
      finally {
        cmd?.Dispose();
        if (created)
          db?.Dispose();
      }
      return result;
    }

    public int ExecNonQuery(string query, int timeout, DbConnection db)
    {
      return ExecNonQuery(new DbQuery{Text = query}, timeout, db);
    }

    public int ExecNonQuery(string query)
    {
      return ExecNonQuery(query, DefaultTimeout, null);
    }
    #endregion

    #region Business objects methods
    public T LoadObject<T>(object keyValue)
    {
      var objType = typeof(T);
      if (_typeParser.GetSelectSpName(objType).Length == 0)
        return LoadObjectSql<T>(keyValue);
      // пробуем загрузить, используя ХП,
      // при неудаче откатываемся к загрузке через таблицу
      try {
        return LoadObjectSp<T>(keyValue);
      }
      catch {
        return LoadObjectSql<T>(keyValue);
      }
    }

    public void LoadObjects<T>(IList<T> result)
    {
      LoadObjects(result, null, null, false);
    }

    public void LoadObjects<T>(IList<T> result, string filter)
    {
      LoadObjects(result, filter, null, false);
    }

    public void LoadObjects<T>(IList<T> result, string filter, string order, bool distinct)
    {
      var filler = new CollectionFiller<T>(result);
      LoadObjects(filler, filter, order, distinct);
    }

    protected void LoadObjects<T>(IFillCollection<T> filler, string filter, string order, bool distinct)
    {
      var objType = typeof(T);
      if (_typeParser.GetSelectSpName(objType).Length <= 0) {
        LoadObjectsSql(filler, filter, order, distinct);
        return;
      }
      // пробуем загрузить, используя ХП,
      // при неудаче откатываемся к загрузке через таблицу
      try {
        LoadObjectsSp(filler);
      }
      catch {
        LoadObjectsSql(filler, filter, order, distinct);
      }
    }

    public void LoadObjects<TKey, T>(IDictionary<TKey, T> result)
    {
      LoadObjects(result, null, null);
    }

    public void LoadObjects<TKey, T>(IDictionary<TKey, T> result, string filter)
    {
      LoadObjects(result, filter, null);
    }

    public void LoadObjects<TKey, T>(IDictionary<TKey, T> result, string filter, string order)
    {
      var filler = new DictionaryFiller<TKey, T>(_typeParser, result);
      LoadObjects(filler, filter, order, false);
    }

    public void LoadObjects<T>(DataSet result)
    {
      LoadObjects<T>(result, null, null, false);
    }

    public void LoadObjects<T>(DataSet result, string filter)
    {
      LoadObjects<T>(result, filter, null, false);
    }

    public void LoadObjects<T>(DataSet result, string filter, string order, bool distinct)
    {
      var objType = typeof(T);
      if (_typeParser.GetSelectSpName(objType).Length == 0) {
        LoadObjectsSql<T>(result, filter, order, distinct);
        return;
      }
      // пробуем загрузить, используя ХП,
      // при неудаче откатываемся к загрузке через таблицу
      try {
        LoadObjectsSp<T>(result);
      }
      catch {
        LoadObjectsSql<T>(result, filter, order, distinct);
      }
    }

    protected void LoadObjectsSql<T>(DataSet result, string filter, string order, bool distinct)
    {
      var objType = typeof(T);
      var query = _queryBuilder.BuildSelQuery(objType, filter, order, distinct);
      ExecDataSet(query, result, _typeParser.GetTableName(objType));
    }

    public void DeleteObject<T>(object keyValue, int timeout, DbConnection db)
    {
      var objType = typeof(T);
      if (_typeParser.GetDeleteSpName(objType).Length > 0)
        DeleteObjectSp(objType, keyValue, timeout, db);
      else
        DeleteObjectSql(objType, keyValue, timeout, db);
    }

    public void DeleteObject<T>(object keyValue, int timeout)
    {
      DeleteObject<T>(keyValue, timeout, null);
    }

    public void DeleteObject<T>(object keyValue)
    {
      DeleteObject<T>(keyValue, DefaultTimeout);
    }

    public void DeleteObject(object o, int timeout, DbConnection db)
    {
      if (_typeParser.GetDeleteSpName(o.GetType()).Length > 0)
        DeleteObjectSp(o, timeout, db);
      else
        DeleteObjectSql(o, timeout, db);
    }

    public void DeleteObject(object o, int timeout)
    {
      DeleteObject(o, timeout, null);
    }

    public void DeleteObject(object o)
    {
      DeleteObject(o, DefaultTimeout);
    }

    public void DeleteObjects<T>(IEnumerable<T> enumObjects, int timeout)
    {
      DeleteObjects(enumObjects, timeout, null);
    }

    public void DeleteObjects<T>(IEnumerable<T> enumObjects, int timeout, DbConnection db)
    {
      if (null == enumObjects)
        throw new ArgumentNullException(nameof(enumObjects));

      var arr = enumObjects.ToArray();
      if (0 == arr.Length) return;
      var objType = typeof(T);
      var created = false;
      try {
        if (null == db) {
          db = CreateConnection();
          created = true;
        }
        if (_typeParser.GetDeleteSpName(objType).Length > 0) {
          foreach (var o in arr)
            DeleteObjectSp(o, timeout, db);
        }
        else {
          foreach (var o in arr)
            DeleteObjectSql(o, timeout, db);
        }
      }
      finally {
        if (created)
          db?.Dispose();
      }
    }

    public void DeleteObjects<T>(IEnumerable<T> enumObjects)
    {
      DeleteObjects(enumObjects, DefaultTimeout);
    }

    public void DeleteObjects<T>(string filter, int timeout)
    {
      DeleteObjectSql(typeof(T), filter, timeout, null);
    }

    public void DeleteObjects<T>(string filter, int timeout, DbConnection db)
    {
      DeleteObjectSql(typeof(T), filter, timeout, db);
    }

    public void DeleteObjects<T>(string filter)
    {
      DeleteObjects<T>(filter, DefaultTimeout);
    }

    public void DeleteChildObjects<T>(object foreignKeyValue, int foreignKeyInstance, int timeout, DbConnection db)
    {
      var query = _queryBuilder.BuildDelQuery(typeof(T), foreignKeyValue, foreignKeyInstance);
      ExecNonQuery(query, timeout, db);
    }

    public void DeleteChildObjects<T>(object foreignKeyValue, int foreignKeyInstance, int timeout)
    {
      DeleteChildObjects<T>(foreignKeyValue, foreignKeyInstance, timeout, null);
    }

    public void DeleteChildObjects<T>(object foreignKeyValue, int timeout)
    {
      DeleteChildObjects<T>(foreignKeyValue, 1, timeout);
    }

    public void DeleteChildObjects<T>(object foreignKeyValue)
    {
      DeleteChildObjects<T>(foreignKeyValue, 1, DefaultTimeout);
    }

    public void UpdateObject(object o, QueryType queryType)
    {
      UpdateObject(o, DefaultTimeout, queryType);
    }

    public void UpdateObject(object o, int timeout, QueryType queryType, DbConnection db)
    {
      if (ReferenceEquals(o, null)) return;
      if (_typeParser.GetUpdateSpName(o.GetType()).Length > 0)
        UpdateObjectSp(o, timeout, db);
      else
        UpdateObjectSql(o, queryType, timeout, db);
    }

    public void UpdateObject(object o, int timeout, QueryType queryType)
    {
      if (ReferenceEquals(o, null)) return;
      using (var db = CreateConnection()) {
        UpdateObject(o, timeout, queryType, db);
      }
    }

    public void UpdateObject(object o)
    {
      UpdateObject(o, QueryType.Update);
    }

    public void UpdateObjects<T>(IEnumerable<T> enumObjects)
    {
      UpdateObjects(enumObjects, DefaultTimeout, QueryType.Update);
    }

    public void UpdateObjects<T>(IEnumerable<T> enumObjects, int timeout, QueryType queryType)
    {
      if (null == enumObjects)
        throw new ArgumentNullException(nameof(enumObjects));

      var arr = enumObjects.ToArray();
      if (0 == arr.Length) return;
      var objType = typeof(T);
      using (var db = CreateConnection()) {
        if (_typeParser.GetUpdateSpName(objType).Length > 0) {
          foreach (var o in arr)
            UpdateObjectSp(o, timeout, db);
        }
        else {
          foreach (var o in arr)
            UpdateObjectSql(o, queryType, timeout, db);
        }
      }
    }

    public void UpdateObjects<T>(DataTable dataSource, int timeout)
    {
      var tblChanged = dataSource?.GetChanges();
      if (tblChanged == null) return;

      var objType = typeof(T);
      var keyProperty = _typeParser.GetPrimaryKey(objType);
      var pka = _typeParser.GetPrimaryKeyAttribute(keyProperty);
      if (pka == null)
        throw new ArgumentException("The object [" + objType + "] doesn't have a PrimaryKey attribute");

      foreach (DataRow row in tblChanged.Rows) {
        if (row.RowState == DataRowState.Deleted) {
          var keyValue = row[pka.ColumnName, DataRowVersion.Original];
          DeleteObject<T>(keyValue, timeout);
        }
        else {
          object o = _objectBuilder.BuildObject<T>(row);
          UpdateObject(o);
        }
      }
    }

    public void UpdateObjects<T>(DataTable dataSource)
    {
      UpdateObjects<T>(dataSource, DefaultTimeout);
    }

    public void UpdateChildObjects<T>(object dataSource, object foreignKeyValue, int foreignKeyInstance, int timeout)
    {
      UpdateChildObjects<T>(dataSource, foreignKeyValue, foreignKeyInstance, timeout, null);
    }

    public void UpdateChildObjects<T>(object dataSource, object foreignKeyValue, int foreignKeyInstance, int timeout, DbConnection db)
    {
      if (dataSource == null) return;

      var childType = typeof(T);
      var foreignKeyProperty = _typeParser.GetForeignKey(childType, foreignKeyInstance);
      if (foreignKeyProperty == null)
        throw new ArgumentException("The object [" + childType + "] doesn't have a ForeignKey attribute");

      var created = false;
      try {
        if (null == db) {
          db = CreateConnection();
          created = true;
        }
        // удаляем прежние строки
        DeleteChildObjects<T>(foreignKeyValue, foreignKeyInstance, timeout, db);
        // выполняем обновление
        if (dataSource is DataTable table)
          foreach (DataRow row in table.Rows) {
            if (row.RowState != DataRowState.Deleted) {
              object o = _objectBuilder.BuildObject<T>(row);
              _objectBuilder.SetPropertyValue(o, foreignKeyProperty, foreignKeyValue);
              UpdateObject(o, timeout, QueryType.Update, db);
            }
          }
        else if (dataSource is DataView view)
          for (var i = 0; i < view.Count; i++) {
            var row = view[i].Row;
            if (row.RowState != DataRowState.Deleted) {
              object o = _objectBuilder.BuildObject<T>(row);
              _objectBuilder.SetPropertyValue(o, foreignKeyProperty, foreignKeyValue);
              UpdateObject(o, timeout, QueryType.Update, db);
            }
          }
        else if (dataSource is IEnumerable source)
          foreach (var o in source) {
            _objectBuilder.SetPropertyValue(o, foreignKeyProperty, foreignKeyValue);
            UpdateObject(o, timeout, QueryType.Update, db);
          }
        else {
          _objectBuilder.SetPropertyValue(dataSource, foreignKeyProperty, foreignKeyValue);
          UpdateObject(dataSource, timeout, QueryType.Update, db);
        }
      }
      finally {
        if (created)
          db?.Dispose();
      }
    }

    public void UpdateChildObjects<T>(object dataSource, object foreignKeyValue, int foreignKeyInstance)
    {
      UpdateChildObjects<T>(dataSource, foreignKeyValue, foreignKeyInstance, DefaultTimeout);
    }

    public void UpdateChildObjects<T>(object dataSource, object foreignKeyValue)
    {
      UpdateChildObjects<T>(dataSource, foreignKeyValue, 1, DefaultTimeout);
    }

    public void LoadChildObjects<T>(IList<T> result, object foreignKeyValue, int foreignKeyInstance,
      string order, bool distinct)
    {
      if (result == null) return;

      var childType = typeof(T);
      var query = _queryBuilder.BuildSelQuery(childType, foreignKeyValue, foreignKeyInstance, order, distinct);
      DbDataReader reader = null;
      try {
        reader = ExecDataReader(query);
        _objectBuilder.BuildCollection(reader, result);
      }
      catch (Exception e) {
        throw new DalException("Failed to load child objects [" + childType + "]\nError= " + e.Message, e);
      }
      finally {
        reader?.Dispose();
      }
    }

    public void LoadChildObjects<T>(IList<T> result, object foreignKeyValue)
    {
      LoadChildObjects(result, foreignKeyValue, 1, null, false);
    }

    public void LoadChildObjects<T>(IList<T> result, object foreignKeyValue, string order)
    {
      LoadChildObjects(result, foreignKeyValue, 1, order, false);
    }

    public void LoadChildObjects(Type childType, DataSet result, object foreignKeyValue)
    {
      LoadChildObjects(childType, result, foreignKeyValue, 1, null, false);
    }

    public void LoadChildObjects(Type childType, DataSet result, object foreignKeyValue, string order)
    {
      LoadChildObjects(childType, result, foreignKeyValue, 1, order, false);
    }

    public void LoadChildObjects(Type childType, DataSet result, object foreignKeyValue, int foreignKeyInstance,
      string strOrder, bool distinct)
    {
      DbConnection conn = null;
      var query = _queryBuilder.BuildSelQuery(childType, foreignKeyValue, foreignKeyInstance, strOrder, distinct);
      DbCommand cmd = null;
      DbDataAdapter adapter = null;
      try {
        conn = CreateConnection();
        cmd = conn.CreateCommand();
        cmd.CommandText = query;
        //cmd.CommandType = CommandType.Text; автоопределение
        adapter = CreateDataAdapter();
        Debug.Assert(null != adapter);
        adapter.SelectCommand = cmd;
        adapter.Fill(result, _typeParser.GetTableName(childType));
      }
      catch (Exception e) {
        throw new DalException(e.Message, e, query, nameof(ExecDataSetSp));
      }
      finally {
        adapter?.Dispose();
        cmd?.Dispose();
        conn?.Dispose();
      }
    }

    public int GetChildCount(Type childType, object foreignKeyValue, int foreignKeyInstance)
    {
      var filter = _queryBuilder.BuildWhereClause(childType, foreignKeyValue, foreignKeyInstance);
      if (filter.Length == 0)
        throw new ArgumentException("The object [" + childType + "] doesn't have a ForeignKey attribute");
      var tblName = _typeParser.GetTableName(childType);
      if (tblName.Length == 0)
        throw new ArgumentException("The object [" + childType + "] doesn't have a DataTable attribute");
      var query = $"SELECT COUNT(*) FROM {tblName} WHERE {filter}";
      return (int)ExecScalar(query);
    }
    #endregion

    #region Implementation
    private void LoadObjectsSql<T>(IFillCollection<T> target, string filter, string order, bool distinct)
    {
      var objType = typeof(T);
      var query = _queryBuilder.BuildSelQuery(objType, filter, order, distinct);
      DbDataReader reader = null;
      try {
        reader = ExecDataReader(query);
        _objectBuilder.BuildCollection(reader, target);
      }
      finally {
        reader?.Dispose();
      }
    }

    private void LoadObjectsSp<T>(IFillCollection<T> target)
    {
      var objType = typeof(T);
      DbDataReader reader = null;
      try {
        var spName = _typeParser.GetSelectSpName(objType);
        Debug.Assert(spName.Length > 0);
        reader = ExecDataReader(spName);
        _objectBuilder.BuildCollection(reader, target);
      }
      finally {
        reader?.Dispose();
      }
    }

    private void LoadObjectsSp<T>(DataSet result)
    {
      var objType = typeof(T);
      var spName = _typeParser.GetSelectSpName(objType);
      var tblName = _typeParser.GetTableName(objType);
      Debug.Assert(spName.Length > 0);
      using (var cmd = CreateCommand()) {
        Debug.Assert(null != cmd);
        cmd.CommandText = spName;
        cmd.CommandType = CommandType.StoredProcedure;
        ExecDataSetSp(cmd, result, tblName);
      }
    }

    private T LoadObjectSql<T>(object keyValue)
    {
      var result = default(T);
      var objType = typeof(T);
      var filter = _queryBuilder.BuildWhereClause(objType, keyValue);
      if (filter.Length == 0)
        throw new ArgumentException("The object [" + objType + "] doesn't have a PrimaryKey attribute");
      var query = _queryBuilder.BuildSelQuery(objType, filter, null, false);
      var reader = ExecDataReader(query);
      try {
        if (reader.Read())
          result = _objectBuilder.BuildObject<T>(reader);
      }
      finally {
        reader?.Dispose();
      }
      return result;
    }

    private T LoadObjectSp<T>(object keyValue)
    {
      var objType = typeof(T);
      var result = default(T);
      DbDataReader reader = null;
      DbCommand cmd = null;
      try {
        var keyProperty = _typeParser.GetPrimaryKey(objType);
        var pka = _typeParser.GetPrimaryKeyAttribute(keyProperty);
        if (pka != null) {
          var spName = _typeParser.GetSelectSpName(objType);
          Debug.Assert(spName.Length > 0);
          var connection = CreateConnection();
          cmd = connection.CreateCommand();
          Debug.Assert(null != cmd);
          cmd.CommandText = spName;
          cmd.CommandType = CommandType.StoredProcedure;
          var keyParameter = cmd.CreateParameter();
          keyParameter.ParameterName = "@" + pka.ColumnName;
          keyParameter.Value = keyValue.GetType().IsEnum ? (int)keyValue : keyValue;
          cmd.Parameters.Add(keyParameter);
          reader = ExecDataReaderCmd(cmd);
          if (reader.Read())
            result = _objectBuilder.BuildObject<T>(reader);
        }
        else
          throw new ArgumentException("The object [" + objType + "] doesn't has a PrimaryKey attribute");
      }
      catch (Exception ex) {
        // ReSharper disable once UnusedVariable
        var msg = ex.Message;
        throw;
      }
      finally {
        cmd?.Dispose();
        reader?.Dispose();
      }
      return result;
    }

    protected void UpdateObjectSql(object o, QueryType queryType, int timeout, DbConnection db)
    {
      var connCreated = false;
      try {
        if (null == db) {
          db = CreateConnection();
          connCreated = true;
        }
        Retry:
        var toInsert = (queryType == QueryType.Insert);
        var query = _queryBuilder.BuildUpdQuery(o, toInsert);
        var nAffected = ExecNonQuery(query, timeout, db);

        if (nAffected == 0) {
          // нужно было использовать Insert, исправляемся
          Debug.Assert(queryType == QueryType.Update);
          queryType = QueryType.Insert;
          goto Retry;
        }

        if (toInsert) {
          // just retrieve if it's a numeric key. probably an auto number column.
          var keyProperty = _typeParser.GetPrimaryKey(o.GetType());
          if (keyProperty != null && keyProperty.PropertyType.IsPrimitive) {
            var newKey = ExecScalar("SELECT @@IDENTITY AS 'Identity'", DefaultTimeout, db);
            // ReSharper disable AssignNullToNotNullAttribute
            keyProperty.SetValue(o, Convert.ChangeType(newKey, keyProperty.PropertyType));
          }
        }
      }
      finally {
        if (connCreated) db?.Dispose();
      }
    }

    protected void UpdateObjectSp(object o, int timeout, DbConnection db)
    {
      DbParameter keyParameter = null;
      PropertyDescriptor keyProperty = null;

      var connCreated = false;
      // build command
      DbCommand cmd = null;
      try {
        if (null == db) {
          db = CreateConnection();
          connCreated = true;
        }
        cmd = db.CreateCommand();
        Debug.Assert(null != cmd);
        cmd.CommandText = _typeParser.GetUpdateSpName(o.GetType());
        cmd.CommandType = CommandType.StoredProcedure;
        var props = _typeParser.GetProperties(o.GetType());
        foreach (PropertyDescriptor pd in props) {
          var field = (BaseFieldAttribute)pd.Attributes[typeof(BaseFieldAttribute)];
          if (field is PrimaryKeyAttribute) {
            var keyOriginal = _typeParser.GetPrimaryKeyOriginal(o.GetType());
            keyProperty = pd;
            var keyValue = _objectBuilder.GetPropertyValue(o, keyOriginal);
            keyParameter = cmd.CreateParameter();
            keyParameter.ParameterName = "@" + field.ColumnName;
            keyParameter.Value = keyValue;
            keyParameter.Direction = ParameterDirection.InputOutput;
            cmd.Parameters.Add(keyParameter);
            continue;
          }
          if (field.ReadOnly)
            continue;

          var value = _objectBuilder.GetPropertyValue(o, pd);
          var par = cmd.CreateParameter();
          par.ParameterName = "@" + field.ColumnName;
          par.Value = value;
          if (field is DataFieldAttribute dataField) {
            par.DbType = dataField.Type;
            if (dataField.Size != 0)
              par.Size = dataField.Size;
          }
          cmd.Parameters.Add(par);
        }

        if (keyProperty == null) {
          throw new ArgumentException("The object [" + o + "] doesn't has a PrimaryKey attribute");
        }
        ExecNonQueryCmd(cmd, timeout, db);

        // ReSharper disable AssignNullToNotNullAttribute
        keyProperty.SetValue(o, Convert.ChangeType(keyParameter.Value, keyProperty.PropertyType));
        // ReSharper restore AssignNullToNotNullAttribute
      }
      finally {
        cmd?.Dispose();
        if (connCreated) db?.Dispose();
      }
    }

    protected void DeleteObjectSql(object o, int timeout, DbConnection db)
    {
      var keyProperty = _typeParser.GetPrimaryKeyOriginal(o.GetType());
      if (keyProperty != null) {
        var keyValue = keyProperty.GetValue(o); // доп.преобразований не требуется
        DeleteObjectSql(o.GetType(), keyValue, timeout, db);
      }
      else
        throw new ArgumentException("The object [" + o + "] doesn't have a PrimaryKey attribute");
    }

    protected void DeleteObjectSql(Type objType, string filter, int timeout, DbConnection db)
    {
      var sql = _queryBuilder.BuildDelQuery(objType, filter);
      ExecNonQuery(sql, timeout, db);
    }

    protected void DeleteObjectSql(Type objType, object keyValue, int timeout, DbConnection db)
    {
      var tblName = _typeParser.GetDeleteTableName(objType);
      var filter = _queryBuilder.BuildWhereClause(objType, keyValue);
      if (filter.Length == 0)
        throw new ArgumentException("The object [" + objType + "] doesn't have a PrimaryKey attribute");
      var sql = $"DELETE FROM [{tblName}] WHERE {filter}";
      ExecNonQuery(sql, timeout, db);
    }

    protected void DeleteObjectSp(object o, int timeout, DbConnection db)
    {
      var keyProperty = _typeParser.GetPrimaryKeyOriginal(o.GetType());
      if (keyProperty != null) {
        var keyValue = _objectBuilder.GetPropertyValue(o, keyProperty);
        DeleteObjectSp(o.GetType(), keyValue, timeout, db);
      }
      else
        throw new ArgumentException("The object [" + o + "] doesn't has a PrimaryKey attribute");
    }

    protected void DeleteObjectSp(Type objType, object keyValue, int timeout, DbConnection db)
    {
      var keyProperty = _typeParser.GetPrimaryKey(objType);
      var pka = _typeParser.GetPrimaryKeyAttribute(keyProperty);
      if (pka != null) {
        var spName = _typeParser.GetDeleteSpName(objType);
        Debug.Assert(spName.Length > 0);
        using (var cmd = CreateCommand()) {
          cmd.CommandText = spName;
          cmd.CommandType = CommandType.StoredProcedure;
          var keyParameter = cmd.CreateParameter();
          keyParameter.ParameterName = "@" + pka.ColumnName;
          keyParameter.Value = keyValue.GetType().IsEnum ? (int)keyValue : keyValue;
          cmd.Parameters.Add(keyParameter);
          ExecNonQueryCmd(cmd, timeout, db);
        }
      }
      else
        throw new ArgumentException("The object [" + objType + "] doesn't has a PrimaryKey attribute");
    }

    public string ToString(DateTime t)
    {
      return IsSqlDataProvider
        ? "'" + t.ToString("yyyy-MM-dd HH:mm:ss", DateTimeFormatInfo.InvariantInfo) + "'"
        : t.ToString("#MM/dd/yyyy HH:mm:ss#", DateTimeFormatInfo.InvariantInfo);
    }

    public string ToString(TimeSpan t)
    {
      var dt = MinDate + t;
      return ToString(dt);
    }

    public string ToString(bool val)
    {
      return val ? "1" : "0";
    }
    #endregion
  }

}
#pragma warning restore 2100
