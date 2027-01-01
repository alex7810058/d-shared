using System;
using System.ComponentModel;
using LinqToDB.Mapping;

namespace DSP.DataService
{
  /// <summary> Информация об агрегате </summary>
  [TypeDescriptionProvider(typeof(Hyper.ComponentModel.HyperTypeDescriptionProvider))]
  [Table("cfgunits")]
  public class Unit : IEquatable<Unit>
  {
    /// <summary> Идентификатор предприятия (FK) </summary>
    [Column("plantid", SkipOnUpdate = true)]
    public int PlantId { get; set; }

    /// <summary> Идентификатор цеха (PK) </summary>
    [Column("houseid", SkipOnUpdate = true)]
    public int HouseId { get; set; }

    /// <summary> Идентификатор агрегата </summary>
    [Column("unitid", IsPrimaryKey = true)]
    public string UnitId { set; get; }

    /// <summary> Название агрегата </summary>
    [Column("unitname")]
    public string UnitName { set; get; }

    /// <summary> Блок агрегата </summary>
    [Column("block")]
    public string Block { set; get; }

    /// <summary> Номер блока у агрегата </summary>
    [Column("valno")]
    public int ValNo { set; get; }

    /// <summary> Номер ведущего блока </summary>
    [Column("leadingvalno")]
    public int LeadingValNo { set; get; }

    /// <summary> Ведущая передача </summary>
    [Column("leadingtransmis")]
    public string LeadingTransmis { set; get; }

    /// <summary> Довесок </summary>
    [Column("dovesok")]
    public string Dovesok { set; get; }

    /// <summary> Номер опоры </summary>
    [Column("ptno")]
    public int PtNo { set; get; }

    /// <summary> Подшипник </summary>
    [Column("bearings")]
    public string Bearings { set; get; }
    
    /// <summary> Нижняя граница расчета Fo </summary>
    public double LowSpinFreq { get; set; }

    /// <summary> Верхняя граница расчета Fo </summary>
    public double HighSpinFreq { get; set; }

    public string Title => $"{UnitId} - {UnitName}";

    public bool Equals(Unit other)
    {
      if (ReferenceEquals(null, other)) return false;
      if (ReferenceEquals(this, other)) return true;
      return Title == other.Title;
    }

    public override bool Equals(object obj)
    {
      return Equals(obj as Unit);
    }

    public override int GetHashCode()
    {
      return (Title.GetHashCode());
    }

    public static bool operator ==(Unit left, Unit right)
    {
      return Equals(left, right);
    }

    public static bool operator !=(Unit left, Unit right)
    {
      return !Equals(left, right);
    }
  }
}
