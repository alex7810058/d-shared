using System.ComponentModel;
using LinqToDB.Mapping;

namespace DSP.DataService
{
  /// <summary> Информация о цехах </summary>
  [TypeDescriptionProvider(typeof(Hyper.ComponentModel.HyperTypeDescriptionProvider))]
  [Table("cfghouses")]
  public class House
  {
    #region Data Properties
    /// <summary> Идентификатор записи (PK) </summary>
    [Column("houseid", IsPrimaryKey = true)]
    public int HouseId { get; set; }

    /// <summary> Идентификатор предприятия (FK) </summary>
    [Column("plantid")]
    public int PlantId { get; set; }

    /// <summary> Название цеха </summary>
    [Column("housename")]
    public string HouseName { set; get; }
    #endregion
  }
}
