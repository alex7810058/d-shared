using System;
using System.Data;
using System.Data.Common;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;

namespace DAL
{
  public class ObjectBuilder : IObjectBuilder
  {
    private readonly ITypeParser _typeParser;

    public ObjectBuilder(ITypeParser typeParser)
    {
      Debug.Assert(null != typeParser);

      _typeParser = typeParser;
    }
    public ObjectBuilder()
    {
      _typeParser = new TypeParser();
    }

    public T BuildObject<T>(DbDataReader reader)
    {
      if (null == reader) throw new ArgumentNullException(nameof(reader));

      var instance = (T)Activator.CreateInstance(typeof(T), true);
      var nFields = reader.FieldCount;
      // сохраняемые свойства
      var propCols = _typeParser.GetColumns(typeof(T));
      for (var i = 0; i < nFields; i++) {
        var fldName = reader.GetName(i);
        if (propCols.ContainsKey(fldName))
          SetPropertyValue(instance, propCols[fldName], reader.GetValue(i));
      }
      return instance;
    }

    public T BuildObject<T>(DataRow row)
    {
      if (null == row) throw new ArgumentNullException(nameof(row));

      // сохраняемые свойства
      var propCols = _typeParser.GetColumns(typeof(T));
      // находим столбцы, которые нужно использовать при установке свойств объекта
      var columnNames = _typeParser.GetSourceColumnNames(row.Table.Columns, propCols);

      var instance = (T)Activator.CreateInstance(typeof(T), true);
      foreach (var colName in columnNames)
        SetPropertyValue(instance, propCols[colName], row[colName]);
      return instance;
    }

    public void BuildCollection<T>(DbDataReader reader, ICollection<T> result)
    {
      var filler = new CollectionFiller<T>(result);
      BuildCollection(reader, filler);
    }

    public void BuildCollection<TKey, T>(DbDataReader reader, IDictionary<TKey, T> result)
    {
      var filler = new DictionaryFiller<TKey, T>(_typeParser, result);
      BuildCollection(reader, filler);
    }

    public void BuildCollection<T>(DataTable table, ICollection<T> result)
    {
      var filler = new CollectionFiller<T>(result);
      BuildCollection(table, filler);
    }

    public void BuildCollection<TKey, T>(DataTable table, IDictionary<TKey, T> result)
    {
      var filler = new DictionaryFiller<TKey, T>(_typeParser, result);
      BuildCollection(table, filler);
    }

    public void BuildCollection<T>(DbDataReader source, IFillCollection<T> target)
    {
      BuildCollection<T>(source, target.AddToCollection);
    }

    public void BuildCollection<T>(DataTable source, IFillCollection<T> target)
    {
      BuildCollection<T>(source, target.AddToCollection);
    }

    public void BuildCollection<T>(DbDataReader source, Action<T> filler)
    {
      if (null == source) throw new ArgumentNullException(nameof(source));
      if (null == filler) throw new ArgumentNullException(nameof(filler));

      if (!source.HasRows)
        return;

      var nFields = source.FieldCount;
      // сохраняемые свойства
      var propCols = _typeParser.GetColumns(typeof(T));
      while (source.Read()) {
        var instance = (T)Activator.CreateInstance(typeof(T), true);
        for (var i = 0; i < nFields; i++) {
          var fldName = source.GetName(i);
          if (propCols.ContainsKey(fldName))
            SetPropertyValue(instance, propCols[fldName], source.GetValue(i));
        }
        filler(instance);
      }
    }

    public void BuildCollection<T>(DataTable source, Action<T> filler)
    {
      if (null == source) throw new ArgumentNullException(nameof(source));
      if (null == filler) throw new ArgumentNullException(nameof(filler));

      // сохраняемые свойства
      var propCols = _typeParser.GetColumns(typeof(T));
      // находим столбцы, которые нужно использовать при установке свойств объекта
      var columnNames = _typeParser.GetSourceColumnNames(source.Columns, propCols);

      foreach (DataRow row in source.Rows) {
        var instance = (T)Activator.CreateInstance(typeof(T), true);
        foreach (var colName in columnNames)
          SetPropertyValue(instance, propCols[colName], row[colName]);
        filler(instance);
      }
    }

    public void SetPropertyValue(object target, PropertyDescriptor pd, object value)
    {
      if (null == target) throw new ArgumentNullException(nameof(target));
      if (null == pd) throw new ArgumentNullException(nameof(pd));
      if (null == value) throw new ArgumentNullException(nameof(value));

      if (Convert.IsDBNull(value))
        return;
      var pt = pd.PropertyType;
      if (pt.IsEnum) {
        var val = Convert.ToInt32(value);
        var ust = Enum.GetUnderlyingType(pd.PropertyType);
        if (ust == typeof(sbyte) && val > sbyte.MaxValue)
          val = 254 - val;
        value = Enum.ToObject(pd.PropertyType, val);
      }
      else if (pt == typeof(TimeSpan)) {
        if (value is DateTime)
          value = (DateTime)value - DbEngine.MinDate;
        else
          value = DateTime.FromOADate((double)value) - DbEngine.MinDate;
      }
      else if (pt == typeof(DateTime)) {
        ;
      }
      else if (pt == typeof(char) && value is string) {
        var s = (string)value;
        value = (s.Length >= 1) ? s[0] : char.MinValue;
      }
      else if (pt.IsGenericType) {
        // nullable
        var type = Nullable.GetUnderlyingType(pt);
        Debug.Assert(null != type);
        var val = Convert.ChangeType(value, type);
        pd.SetValue(target, val);
        return;
      }
      pd.SetValue(target, Convert.ChangeType(value, pt));
    }

    Type ToNullable(Type sourceType)
    {
      if (sourceType == null || sourceType == typeof(void))
        return null;
      return !sourceType.IsValueType ||
        (sourceType.IsGenericType && sourceType.GetGenericTypeDefinition() == typeof(Nullable<>))
        ? sourceType
        : typeof(Nullable<>).MakeGenericType(sourceType);
    }

    public object GetPropertyValue(object source, PropertyDescriptor pd)
    {
      if (null == source) throw new ArgumentNullException(nameof(source));
      if (null == pd) throw new ArgumentNullException(nameof(pd));

      var value = pd.GetValue(source);
      if (value != null) {
        if (pd.PropertyType.IsEnum)
          value = (int)value;
        else if (value is TimeSpan)
          value = DbEngine.MinDate + (TimeSpan)value;
      }
      else
        value = DBNull.Value;
      return value;
    }

    public void FillDataRow(object source, DataRow row)
    {
      if (source == null) throw new ArgumentNullException(nameof(source));
      if (row == null) throw new ArgumentNullException(nameof(row));

      // сохраняемые свойства
      var propCols = _typeParser.GetColumns(source.GetType());
      // находим столбцы, которые нужно использовать при установке свойств объекта
      var columnNames = _typeParser.GetSourceColumnNames(row.Table.Columns, propCols);

      foreach (var colName in columnNames)
        row[colName] = GetPropertyValue(source, propCols[colName]);
    }

  }
}
