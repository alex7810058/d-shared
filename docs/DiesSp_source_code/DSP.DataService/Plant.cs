using System.ComponentModel;
using LinqToDB.Mapping;

namespace DSP.DataService
{
  /// <summary> Информация о предприятиях </summary>
  [TypeDescriptionProvider(typeof (Hyper.ComponentModel.HyperTypeDescriptionProvider))]
  [Table("cfgplants")]
  public class Plant
  {
    #region Data Properties
    /// <summary> Идентификатор записи (PK) </summary>
    [Column("plantid", IsPrimaryKey = true)]
    public int PlantId { set; get; }

    /// <summary> Название предприятия </summary>
    [Column("plantname")]
    public string PlantName { set; get; }
    #endregion
  }
}
