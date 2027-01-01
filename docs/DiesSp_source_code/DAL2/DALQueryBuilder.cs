using System;
using System.Data.Common;
using System.Text;
using System.Collections.Generic;
using System.Globalization;
using System.Diagnostics;

namespace DAL
{

  public enum QueryType { Select, Insert, Update, Delete };

  internal class DbQueryItem
  {
    public object Value;
    public string Name;
  }

  public class DbQuery
  {
    public string Text { get; set; }

    public IList<DbParameter> Parameters { get; private set; }

    public void AddParameter(DbParameter parameter)
    {
      if (null == Parameters)
        Parameters = new List<DbParameter>();
      Parameters.Add(parameter);
    }
  }

  public class DbQueryBuilder : IDbQueryBuilder
  {
    private readonly DbEngine _engine;
    private readonly ITypeParser _typeParser;

    public DbQueryBuilder(DbEngine engine, ITypeParser typeParser)
    {
      Debug.Assert(null != engine);
      Debug.Assert(null != typeParser);

      _engine = engine;
      _typeParser = typeParser;
    }

    private string ToString(object value, string name)
    {
      if (value == null || value == DBNull.Value)
        return "NULL";
      if (value is string ||
          value is char ||
          value is Guid)
        return $"'{value}'";
      switch (value) {
      case DateTime time:
        return _engine.ToString(time);
      case TimeSpan span:
        return _engine.ToString(span);
      case bool bval:
        return _engine.ToString(bval);
      case float fval:
        return fval.ToString(NumberFormatInfo.InvariantInfo);
      case double dval:
        return dval.ToString(NumberFormatInfo.InvariantInfo);
      }
      if (value.GetType().IsEnum)
        return ((int)value).ToString();
      if (value.GetType() == typeof(byte[]))
        return "@" + name;
      return value.ToString();
    }

    public string BuildWhereClause(object o)
    {
      var filter = string.Empty;
      var keyProperty = _typeParser.GetPrimaryKeyOriginal(o.GetType());
      if (keyProperty != null) {
        var pka = _typeParser.GetPrimaryKeyAttribute(keyProperty);
        var strVal = ToString(keyProperty.GetValue(o), pka.ColumnName);
        filter = $"[{pka.ColumnName}]={strVal}";
      }
      return filter;
    }

    public string BuildWhereClause(Type objType, object keyValue)
    {
      var filter = string.Empty;
      var keyProperty = _typeParser.GetPrimaryKeyOriginal(objType);
      if (keyProperty != null) {
        var pka = _typeParser.GetPrimaryKeyAttribute(keyProperty);
        var strVal = ToString(keyValue, pka.ColumnName);
        filter = $"[{pka.ColumnName}]={strVal}";
      }
      return filter;
    }

    public string BuildWhereClause(Type childType, object foreignKeyValue, int foreignKeyInstance)
    {
      var filter = string.Empty;
      var keyProperty = _typeParser.GetForeignKey(childType, foreignKeyInstance);
      if (keyProperty != null) {
        var fka = _typeParser.GetForeignKeyAttribute(keyProperty);
        var strVal = ToString(foreignKeyValue, fka.ColumnName);
        filter = $"[{fka.ColumnName}]={strVal}";
      }
      return filter;
    }

    public DbQuery BuildUpdQuery(object o, bool? toInsert)
    {
      var tblName = _typeParser.GetTableName(o.GetType());
      if (tblName.Length == 0)
        throw new ArgumentException("The object [" + o.GetType() + "] doesn't have a DataTable attribute");

      // проверка первичного ключа
      var keyProperty = _typeParser.GetPrimaryKeyOriginal(o.GetType());
      // можно только добавлять
      if (keyProperty == null)
        toInsert = true;
      // пока конкретно неизвестно
      else if (!toInsert.HasValue) {
        // анализируем значение первичного ключа
        var strVal = ToString(keyProperty.GetValue(o), string.Empty);
        if (strVal.Length == 0 || strVal == "0" || strVal == "NULL") // значения еще нет
          toInsert = true;
        else
          toInsert = false;
      }
      Debug.Assert(toInsert.HasValue);

      var fields = new List<DbQueryItem>();
      var propCols = _typeParser.GetColumns(o.GetType());
      foreach (var kv in propCols) {
        var a = (BaseFieldAttribute)kv.Value.Attributes[typeof(BaseFieldAttribute)];
        if (a.ReadOnly)
          continue;
        var item = new DbQueryItem();
        var value = kv.Value.GetValue(o);
        if (value == null)
          value = DBNull.Value;
        else if (a is ForeignKeyAttribute && value.GetType().IsPrimitive && Convert.ToInt32(value) == 0)
          value = DBNull.Value;
        else if (value is DateTime time && time == DateTime.MinValue)
          value = DBNull.Value;
        else if (value.GetType().IsEnum)
          value = Convert.ToInt32(value);
        item.Value = value;
        item.Name = kv.Key;
        fields.Add(item);
      }

      var query = new DbQuery();
      var sb = new StringBuilder();
      if (toInsert.Value) {
        var sbFields = new StringBuilder();
        var sbValues = new StringBuilder();

        sb.Append("INSERT INTO [");
        sb.Append(tblName);
        sb.Append("] (");

        foreach (var item in fields) {
          sbFields.Append("[");
          sbFields.Append(item.Name);
          sbFields.Append("], ");
          var valStr = ToString(item.Value, item.Name);
          sbValues.Append(valStr);
          sbValues.Append(", ");
          // обработка значения в виде параметра запроса
          if (valStr.StartsWith("@")) {
            var parameter = CreateDbParameter(item, valStr);
            query.AddParameter(parameter);
          }
        }

        sbFields.Remove(sbFields.Length - 2, 2);
        sbValues.Remove(sbValues.Length - 2, 2);

        sb.Append(sbFields);

        sb.Append(") VALUES (");
        sb.Append(sbValues);
        sb.Append(")");
      }
      else {
        var filter = BuildWhereClause(o);
        sb.Append("UPDATE ");
        sb.Append(tblName);
        sb.Append(" SET ");

        foreach (var item in fields) {
          sb.Append("[");
          sb.Append(item.Name);
          sb.Append("] = ");
          var valStr = ToString(item.Value, item.Name);
          sb.Append(valStr);
          sb.Append(", ");
          // обработка значения в виде параметра запроса
          if (valStr.StartsWith("@")) {
            var parameter = CreateDbParameter(item, valStr);
            query.AddParameter(parameter);
          }
        }

        sb.Remove(sb.Length - 2, 2);
        sb.Append(" WHERE " + filter);
      }
      query.Text = sb.ToString();
      return query;
    }

    private DbParameter CreateDbParameter(DbQueryItem item, string parName)
    {
      var parameter = _engine.CreateParameter(parName, item.Value);
      Debug.Assert(null != parameter);
      return parameter;
    }

    public string BuildSelQuery(Type objType, string filter, string order, bool distinct)
    {
      var tblName = _typeParser.GetTableName(objType);
      if (tblName.Length == 0)
        throw new ArgumentException("The object [" + objType + "] doesn't have a DataTable attribute");

      var sb = new StringBuilder("SELECT ");
      if (distinct) sb.Append("DISTINCT ");
      var propCols = _typeParser.GetColumns(objType);
      foreach (var kv in propCols) {
        sb.Append("[");
        sb.Append(kv.Key);
        sb.Append("], ");
      }
      // remove the last ', '
      sb.Remove(sb.Length - 2, 2);
      sb.Append(" FROM [");
      sb.Append(tblName);
      sb.Append("] WITH(NOLOCK)");
      if (!string.IsNullOrEmpty(filter)) {
        sb.Append(" WHERE ");
        sb.Append(filter);
      }
      if (!string.IsNullOrEmpty(order)) {
        sb.Append(" ORDER BY ");
        sb.Append(order);
      }
      return sb.ToString();
    }

    public string BuildSelQuery(Type childType, object foreignKeyValue, int foreignKeyInstance, string order, bool distinct)
    {
      var filter = BuildWhereClause(childType, foreignKeyValue, foreignKeyInstance);
      if (filter.Length == 0)
        throw new ArgumentException("The object [" + childType + "] doesn't have a ForeignKey attribute");
      return BuildSelQuery(childType, filter, order, distinct);
    }

    public string BuildDelQuery(Type objType, string filter)
    {
      var tblName = _typeParser.GetTableName(objType);
      if (tblName.Length == 0)
        throw new ArgumentException("The object [" + objType + "] doesn't have a DataTable attribute");

      var sb = new StringBuilder("DELETE FROM [");
      sb.Append(tblName); sb.Append("]");
      if (!string.IsNullOrEmpty(filter)) {
        sb.Append(" WHERE ");
        sb.Append(filter);
      }
      return sb.ToString();
    }

    public string BuildDelQuery(Type childType, object foreignKeyValue, int foreignKeyInstance)
    {
      var filter = BuildWhereClause(childType, foreignKeyValue, foreignKeyInstance);
      if (filter.Length == 0)
        throw new ArgumentException("The object [" + childType + "] doesn't have a ForeignKey attribute");
      return BuildDelQuery(childType, filter);
    }

  }

}