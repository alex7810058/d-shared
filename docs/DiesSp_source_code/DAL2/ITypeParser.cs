using System;
using System.Collections.Generic;
using System.Collections.Specialized;
using System.ComponentModel;
using System.Data;

namespace DAL
{
  /// <summary>
  /// Извлекает метаданные типа, требуемые для работы DALEngine
  /// </summary>
  public interface ITypeParser
  {
    string GetSelectSpName(Type objType);
    string GetDeleteSpName(Type objType);
    string GetDeleteTableName(Type objType);
    string GetTableName(Type objType);
    string GetUpdateSpName(Type objType);
    DbType GetDbType(Type objType);

    SortedList<string, PropertyDescriptor> GetColumns(Type objType);
    StringCollection GetSourceColumnNames(DataColumnCollection columns, IDictionary<string, PropertyDescriptor> propCols);

    PropertyDescriptor GetForeignKey(Type objType, int foreignKeyInstance);
    PropertyDescriptor GetForeignKey(Type objType);
    ForeignKeyAttribute GetForeignKeyAttribute(PropertyDescriptor keyProperty);

    PropertyDescriptor GetPrimaryKey(Type objType);
    PrimaryKeyAttribute GetPrimaryKeyAttribute(PropertyDescriptor keyProperty);
    PropertyDescriptor GetPrimaryKeyOriginal(Type objType);

    PropertyDescriptorCollection GetProperties(Type objType);
  }
}
