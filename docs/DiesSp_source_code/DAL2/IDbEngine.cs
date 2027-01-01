using System;
using System.Collections.Generic;
using System.Data;
using System.Data.Common;
using System.Threading.Tasks;

namespace DAL
{
  public interface IDbEngine
  {
    #region Properties
    /// <summary>
    /// Строка соединения с основным источником данных
    /// </summary>
    string ConnectionString { get; set; }
    /// <summary>
    /// Строка соединения с запасным источником данных
    /// </summary>
    string ConnectionString2 { get; set; }

    /// <summary>
    /// Информация о текущем соединении
    /// </summary>
    ConnectionInfo Info { get; }

    /// <summary>
    /// Построитель объектов
    /// </summary>
    IObjectBuilder ObjectBuilder { get; }

    /// <summary>
    /// Построитель запросов к БД
    /// </summary>
    IDbQueryBuilder QueryBuilder { get; }
    #endregion

    #region Helpers
    /// <summary>
    /// Создать соединение с ист.данных
    /// </summary>
    /// <returns>Соединение с ист.данных</returns>
    DbConnection CreateConnection();

    /// <summary>
    /// Создать команду для ист.данных
    /// </summary>
    /// <returns>Команда для ист.данных</returns>
    DbCommand CreateCommand();

    /// <summary>
    /// Создать параметр для ист.данных
    /// </summary>
    /// <param name="name">Имя параметра</param>
    /// <param name="value">Значение параметра</param>
    /// <param name="direction">Направление параметра</param>
    /// <returns>Команда для ист.данных</returns>
    DbParameter CreateParameter(string name, object value, ParameterDirection direction = ParameterDirection.Input);

    /// <summary>
    /// Создать адаптер для ист.данных
    /// </summary>
    /// <returns>Адаптер для ист.данных</returns>
    DbDataAdapter CreateDataAdapter();

    /// <summary>
    /// Преобразовать дату-время в строку, пригодную к использованию в ист.данных
    /// </summary>
    /// <param name="t">Дата-время</param>
    /// <returns>Строка даты-времени</returns>
    string ToString(DateTime t);
    /// <summary>
    /// Преобразовать промежуток времени в строку, пригодную к использованию в ист.данных
    /// </summary>
    /// <param name="t">Промежуток времени</param>
    /// <returns>Строка промежутка времени</returns>
    string ToString(TimeSpan t);
    /// <summary>
    /// Преобразовать булевское значение в строку, пригодную к использованию в ист.данных
    /// </summary>
    /// <param name="val">Булевское значение</param>
    /// <returns>Строка булевского значения</returns>
    string ToString(bool val);
    #endregion

    #region Query Execution
    void ExecDataSet(string query, DataSet result, string tableName);
    void ExecDataTable(string query, DataTable result);

    DbDataReader ExecDataReader(string query, int timeout, CommandBehavior behavior);
    DbDataReader ExecDataReader(string query);
    DbDataReader ExecDataReader(string query, int timeout);
    DbDataReader ExecDataReader(string query, CommandBehavior behavior);

    object ExecScalar(string query, int timeout, DbConnection conn);
    object ExecScalar(string query);
    object ExecScalarCmd(DbCommand cmd, int timeout);
    object ExecScalarCmd(DbCommand cmd);

    int ExecNonQuery(DbQuery query, int timeout, DbConnection db);
    int ExecNonQuery(string query, int timeout, DbConnection db);
    int ExecNonQuery(string query);
    int ExecNonQueryCmd(DbCommand cmd, int timeout, DbConnection db);
    int ExecNonQueryCmd(DbCommand cmd, int timeout);
    int ExecNonQueryCmd(DbCommand cmd);

    int ExecProc(string procName, params DbParameter[] pars);
    int ExecProc(string procName, int timeout, params DbParameter[] pars);
    int ExecProc(string procName, int timeout, DbConnection db, params DbParameter[] pars);
    Task<int> ExecProcAsync(string procName, params DbParameter[] pars);
    Task<int> ExecProcAsync(string procName, int timeout, params DbParameter[] pars);
    Task<int> ExecProcAsync(string procName, int timeout, DbConnection db, params DbParameter[] pars);

    #endregion

    #region Load Methods
    T LoadObject<T>(object keyValue);
    void LoadObjects<T>(IList<T> result);
    void LoadObjects<T>(IList<T> result, string filter);
    void LoadObjects<T>(IList<T> result, string filter, string order, bool distinct=false);
    void LoadObjects<TKey, T>(IDictionary<TKey, T> result);
    void LoadObjects<TKey, T>(IDictionary<TKey, T> result, string filter);
    void LoadObjects<TKey, T>(IDictionary<TKey, T> result, string filter, string order);
    void LoadObjects<T>(DataSet result, string filter, string order, bool distinct=false);
    void LoadObjects<T>(DataSet result, string filter);
    void LoadObjects<T>(DataSet result);

    void LoadChildObjects<T>(IList<T> result, object foreignKeyValue, int foreignKeyInstance,
                                             string order, bool distinct);
    void LoadChildObjects<T>(IList<T> result, object foreignKeyValue);
    void LoadChildObjects<T>(IList<T> result, object foreignKeyValue, string order);
    void LoadChildObjects(Type childType, DataSet result, object foreignKeyValue);
    void LoadChildObjects(Type childType, DataSet result, object foreignKeyValue, string order);

    void LoadChildObjects(Type childType, DataSet result, object foreignKeyValue, int foreignKeyInstance,
                                          string strOrder, bool distinct);

    int GetChildCount(Type childType, object foreignKeyValue, int foreignKeyInstance);
    #endregion

    #region Delete Methods
    void DeleteObject<T>(object keyValue, int timeout, DbConnection db);
    void DeleteObject<T>(object keyValue, int timeout);
    void DeleteObject<T>(object keyValue);
    void DeleteObject(object o, int timeout, DbConnection db);
    void DeleteObject(object o, int timeout);
    void DeleteObject(object o);
    void DeleteObjects<T>(IEnumerable<T> enumObjects, int timeout, DbConnection db);
    void DeleteObjects<T>(IEnumerable<T> enumObjects, int timeout);
    void DeleteObjects<T>(IEnumerable<T> enumObjects);
    void DeleteObjects<T>(string filter, int timeout, DbConnection db);
    void DeleteObjects<T>(string filter, int timeout);
    void DeleteObjects<T>(string filter);
    void DeleteChildObjects<T>(object foreignKeyValue, int foreignKeyInstance, int timeout, DbConnection db);
    void DeleteChildObjects<T>(object foreignKeyValue, int foreignKeyInstance, int timeout);
    void DeleteChildObjects<T>(object foreignKeyValue, int timeout);
    void DeleteChildObjects<T>(object foreignKeyValue);
    #endregion

    #region Update Methods
    void UpdateObject(object o, int timeout, QueryType queryType, DbConnection db);
    void UpdateObject(object o, int timeout, QueryType queryType);
    void UpdateObject(object o, QueryType queryType);
    void UpdateObject(object o);
    void UpdateObjects<T>(IEnumerable<T> enumObjects, int timeout, QueryType queryType);
    void UpdateObjects<T>(IEnumerable<T> enumObjects);
    void UpdateObjects<T>(DataTable dataSource, int timeout);
    void UpdateObjects<T>(DataTable dataSource);
    void UpdateChildObjects<T>(object dataSource, object foreignKeyValue, int foreignKeyInstance, int timeout, DbConnection db);
    void UpdateChildObjects<T>(object dataSource, object foreignKeyValue, int foreignKeyInstance, int timeout);
    void UpdateChildObjects<T>(object dataSource, object foreignKeyValue, int foreignKeyInstance);
    void UpdateChildObjects<T>(object dataSource, object foreignKeyValue);

    #endregion
  }
}