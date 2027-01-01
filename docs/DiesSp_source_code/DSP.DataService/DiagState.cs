using System.ComponentModel;
using DAL;

namespace DSP.DataService
{
  /// <summary> Информация о входном/выходном параметре </summary>
  [TypeDescriptionProvider(typeof(Hyper.ComponentModel.HyperTypeDescriptionProvider))]
  [DataTable("DStates")]
  public class DiagState
  {
    #region Constructors
    public DiagState()
    {
      Reliable = true;
    }
    #endregion

    #region Data Properties
    /// <summary> Идентификатор записи (PK) </summary>
    [PrimaryKey("DsId")]
    public int Id { get; set; }

    /// <summary> Идентификатор диагноза (FK) </summary>
    [ForeignKey("DId")]
    public int DiagId { get; set; }

    /// <summary> Название дефекта </summary>
    [DataField("Name")]
    public string Name { get; set; }

    /// <summary> Уровень вероятности </summary>
    [DataField("Prb")]
    public float Probability { get; set; }

    /// <summary> Сила дефекта </summary>
    [DataField("Strength")]
    public float Strength { get; set; }

    /// <summary> Номер блока </summary>
    [DataField("BlockNo", ReadOnly = true)]
    public short BlockNo { get; set; }

    /// <summary> Имя блока </summary>
    [DataField("BlockName")]
    public string BlockName { get; set; }

    /// <summary> Описание целевого элемента </summary>
    [DataField("TgtDescr")]
    public string TgtDescr { get; set; }
    #endregion

    #region Properties
    /// <summary> Признак достоверности </summary>
    public bool Reliable { get; set; }
    #endregion
  }
}

