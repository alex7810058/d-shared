using System;
using System.Data;

namespace DAL
{

  [AttributeUsage(AttributeTargets.Property)]
  public class BaseFieldAttribute : Attribute
  {
    public BaseFieldAttribute(string columnName)
    {
      ColumnName = columnName;	
    }

    public string ColumnName { get; set; }

    public bool ReadOnly { get; set; }

    // Overrides
    public override bool Match(object obj)
    {
      if (Equals(obj, this))
        return true;
      var other = obj as BaseFieldAttribute;
      if (null == other)
        return false;
      return ColumnName == other.ColumnName &&
        ReadOnly == other.ReadOnly;
    }
  }


  [AttributeUsage(AttributeTargets.Property)]
  public class DataFieldAttribute : BaseFieldAttribute
  {
    public DataFieldAttribute(string columnName) : base(columnName)
    {
      Type = DbType.String;
    }
				
    public DbType Type { get; set;}

    public int Size { get; set; }
  };
	
  [AttributeUsage(AttributeTargets.Property)]
  public class PrimaryKeyAttribute : BaseFieldAttribute
  {
    public PrimaryKeyAttribute(string columnName) : base(columnName)
    {
      ReadOnly = true;
    }
  };
	
  [AttributeUsage(AttributeTargets.Property)]
  public class ForeignKeyAttribute : BaseFieldAttribute
  {
    public ForeignKeyAttribute(string columnName) : base(columnName)
    {
      Instance = 1;
    }

    /// <value>
    ///  номер экземпляра внешнего ключа (в случае, если их несколько)
    /// </value>
    public int Instance { get; set; }

    // Overrides
    public override bool Match(object obj)
    {
      if (base.Match(obj)) {
        var other = obj as ForeignKeyAttribute;
        return Instance == other?.Instance;
      }
      return false;
    }

  };	
	
  [AttributeUsage(AttributeTargets.Class | AttributeTargets.Struct)]
  public class DataTableAttribute : Attribute
  {
    public DataTableAttribute(string tableName)
    {
      TableName = DeleteTableName = tableName;
      CommonConstruct();
    }

    public DataTableAttribute(string tableName, string deleteTableName)
    {
      TableName = tableName;
      DeleteTableName = deleteTableName;
      CommonConstruct();
    }

    public string TableName { get; set; }

    private void CommonConstruct()
    {
      SelectSp = string.Empty;
      UpdateSp = string.Empty;
      DeleteSp = string.Empty;
    }

    public string DeleteTableName { get; set; }

    public string SelectSp { get; set; }

    public string UpdateSp { get; set; }

    public string DeleteSp { get; set; }
  }
}