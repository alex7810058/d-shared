using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Data;
using System.Data.Common;

namespace DAL
{
  /// <summary>
  /// Интерфейс построитела объектов и их коллекций
  /// </summary>
  public interface IObjectBuilder
  {
    T BuildObject<T>(DataRow source);
    T BuildObject<T>(DbDataReader source);

    void BuildCollection<T>(DataTable source, ICollection<T> result);
    void BuildCollection<TKey, T>(DataTable source, IDictionary<TKey, T> result);
    void BuildCollection<T>(DbDataReader source, ICollection<T> result);
    void BuildCollection<TKey, T>(DbDataReader source, IDictionary<TKey, T> result);
    void BuildCollection<T>(DbDataReader source, IFillCollection<T> filler);
    void BuildCollection<T>(DataTable source, IFillCollection<T> filler);
    void BuildCollection<T>(DbDataReader source, Action<T> filler);
    void BuildCollection<T>(DataTable source, Action<T> filler);

    void FillDataRow(object source, DataRow row);

    object GetPropertyValue(object source, PropertyDescriptor pd);
    void SetPropertyValue(object target, PropertyDescriptor pd, object value);
  }
}
