using System;
using System.Data;
using System.Collections.Generic;
using System.Collections.Specialized;
using System.ComponentModel;

namespace DAL
{
  public class TypeParser : ITypeParser
  {
    // кэш наборов свойств
    private readonly Dictionary<Type, PropertyDescriptorCollection> _propsCache =
      new Dictionary<Type, PropertyDescriptorCollection>();
    // кэш наборов столбцов
    private readonly Dictionary<Type, SortedList<string, PropertyDescriptor>> _colsCache =
      new Dictionary<Type, SortedList<string, PropertyDescriptor>>();


    protected void CheckArgument(Type objType)
    {
      if (null == objType) throw new ArgumentNullException(nameof(objType));
    }

    public string GetTableName(Type objType)
    {
      CheckArgument(objType);

      var dataTables = (DataTableAttribute[])objType.GetCustomAttributes(typeof(DataTableAttribute), true);
      return (dataTables.Length > 0) ? dataTables[0].TableName : string.Empty;
    }

    public string GetDeleteTableName(Type objType)
    {
      CheckArgument(objType);

      var dataTables = (DataTableAttribute[])objType.GetCustomAttributes(typeof(DataTableAttribute), true);
      return (dataTables.Length > 0) ? dataTables[0].DeleteTableName : string.Empty;
    }

    public string GetSelectSpName(Type objType)
    {
      CheckArgument(objType);

      var dataTables = (DataTableAttribute[])objType.GetCustomAttributes(typeof(DataTableAttribute), true);
      return (dataTables.Length > 0) ? dataTables[0].SelectSp : string.Empty;
    }

    public string GetUpdateSpName(Type objType)
    {
      CheckArgument(objType);

      var dataTables = (DataTableAttribute[])objType.GetCustomAttributes(typeof(DataTableAttribute), true);
      return (dataTables.Length > 0) ? dataTables[0].UpdateSp : string.Empty;
    }

    public string GetDeleteSpName(Type objType)
    {
      CheckArgument(objType);

      var dataTables = (DataTableAttribute[])objType.GetCustomAttributes(typeof(DataTableAttribute), true);
      return (dataTables.Length) > 0 ? dataTables[0].DeleteSp : string.Empty;
    }

    public DbType GetDbType(Type objType)
    {
      if (typeof(string) == objType)
        return DbType.String;
      if (typeof(float) == objType)
        return DbType.Single;
      if (typeof(double) == objType)
        return DbType.Double;
      if (typeof(short) == objType)
        return DbType.Int16;
      if (typeof(ushort) == objType)
        return DbType.UInt16;
      if (typeof(Int32) == objType)
        return DbType.Int32;
      if (typeof(UInt32) == objType)
        return DbType.UInt32;
      if (typeof(Int64) == objType)
        return DbType.Int64;
      if (typeof(UInt64) == objType)
        return DbType.UInt64;
      if (typeof(char) == objType)
        return DbType.SByte;
      if (typeof(byte) == objType)
        return DbType.Byte;
      if (typeof(bool) == objType)
        return DbType.Boolean;
      if (typeof(Guid) == objType)
        return DbType.Guid;
      if (typeof(DateTime) == objType)
        return DbType.DateTime;
      if (typeof(DateTimeOffset) == objType)
        return DbType.DateTimeOffset;
      if (typeof(TimeSpan) == objType)
        return DbType.Time;
      if (typeof(Decimal) == objType)
        return DbType.Decimal;
      if (typeof(byte[]) == objType)
        return DbType.Binary;
      return DbType.String;
    }

    /// <summary>
    /// Возвращает коллекцию столбцов с соотв. описателями свойств
    /// </summary>
    /// <param name="objType">Тип объекта с сохраняемыми свойствами</param>
    /// <returns>Коллекция столбцов с описателями свойств</returns>
    // ReSharper disable InconsistentlySynchronizedField
    public SortedList<string, PropertyDescriptor> GetColumns(Type objType)
    {
      if (null == objType) throw new ArgumentNullException(nameof(objType));

      if (_colsCache.TryGetValue(objType, out var columns))
        return columns;
      lock (_colsCache) {
        if (_colsCache.TryGetValue(objType, out columns))
          return columns;
        columns = new SortedList<string, PropertyDescriptor>();
        var props = GetProperties(objType);
        foreach (PropertyDescriptor pd in props) {
          var fld = (BaseFieldAttribute)pd.Attributes[typeof(BaseFieldAttribute)];
          if (null != fld) {
            if (columns.ContainsKey(fld.ColumnName))
              throw new ArgumentException($"{pd.ComponentType}: DataField '{fld.ColumnName}' уже существует");
            columns.Add(fld.ColumnName, pd);
          }
        }
        _colsCache.Add(objType, columns);
      }
      return columns;
    }

    /// <summary>
    /// Возвращает коллекцию сохраняемых свойств
    /// </summary>
    /// <param name="objType">Тип объекта с сохраняемыми свойствами</param>
    /// <returns>Коллекция сохраняемых свойств</returns>
    public PropertyDescriptorCollection GetProperties(Type objType)
    {
      CheckArgument(objType);

      // если свойств нет в кэше, добавляем их туда, выбирая только свойства, сохраняемые в БД
      if (_propsCache.TryGetValue(objType, out var result))
        return result;
      lock (_propsCache) {
        if (_propsCache.TryGetValue(objType, out result))
          return result;
        var props = new List<PropertyDescriptor>();
        foreach (PropertyDescriptor pd in TypeDescriptor.GetProperties(objType))
          foreach (Attribute a in pd.Attributes) {
            if (a is BaseFieldAttribute)
              props.Add(pd);
          }
        result = new PropertyDescriptorCollection(props.ToArray(), true);
        lock (_propsCache) {
          if (!_propsCache.ContainsKey(objType))
            _propsCache.Add(objType, result);
        }

      }
      return result;
    }

    public PropertyDescriptor GetPrimaryKey(Type objType)
    {
      CheckArgument(objType);

      foreach (PropertyDescriptor pd in GetProperties(objType)) {
        foreach (Attribute a in pd.Attributes) {
          if (a is PrimaryKeyAttribute)
            return pd;
        }
      }
      return null;
    }

    public PropertyDescriptor GetPrimaryKeyOriginal(Type objType)
    {
      CheckArgument(objType);

      PropertyDescriptor pdOrgKey = null;
      PropertyDescriptor pdKey = GetPrimaryKey(objType);
      if (pdKey != null) {
        var orgKeyName = pdKey.Name + "Original";
        pdOrgKey = GetProperties(objType).Find(orgKeyName, false);
      }
      return pdOrgKey ?? pdKey;
    }

    public PropertyDescriptor GetForeignKey(Type objType, int foreignKeyInstance)
    {
      CheckArgument(objType);

      foreach (PropertyDescriptor pd in GetProperties(objType)) {
        foreach (Attribute a in pd.Attributes) {
          if (a is ForeignKeyAttribute key && key.Instance == foreignKeyInstance)
            return pd;
        }
      }
      return null;
    }
    public PropertyDescriptor GetForeignKey(Type objType)
    {
      return GetForeignKey(objType, 1);
    }

    public PrimaryKeyAttribute GetPrimaryKeyAttribute(PropertyDescriptor keyProperty)
    {
      if (null == keyProperty)
        throw new ArgumentNullException(nameof(keyProperty));

      return (PrimaryKeyAttribute)keyProperty.Attributes[typeof(PrimaryKeyAttribute)];
    }

    public ForeignKeyAttribute GetForeignKeyAttribute(PropertyDescriptor keyProperty)
    {
      if (null == keyProperty)
        throw new ArgumentNullException(nameof(keyProperty));

      return (ForeignKeyAttribute)keyProperty.Attributes[typeof(ForeignKeyAttribute)];
    }

    public StringCollection GetSourceColumnNames(DataColumnCollection columns, IDictionary<string, PropertyDescriptor> propCols)
    {
      if (null == columns) throw new ArgumentNullException(nameof(columns));
      if (null == propCols) throw new ArgumentNullException(nameof(propCols));

      var columnNames = new StringCollection();
      foreach (DataColumn col in columns)
        if (propCols.ContainsKey(col.ColumnName))
          columnNames.Add(col.ColumnName);
      return columnNames;
    }

  }
}