using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using DAL;

namespace DSP.DataService
{
  /// <summary> Информация о диагнозе </summary>
  [TypeDescriptionProvider(typeof(Hyper.ComponentModel.HyperTypeDescriptionProvider))]
  [DataTable("Diagnoses")]
  public class Diagnoses
  {
    #region Fields
    private readonly List<DiagState> _diagStates = new List<DiagState>();    // кэш дефектов
    #endregion

    #region Data Properties
    /// <summary> Идентификатор диагноза (PK) </summary>
    [PrimaryKey("DId")]
    public int Id { get; set; }

    /// <summary> Идентификатор агрегата </summary>
    [DataField("UnitId")]
    public string UnitId { set; get; }

    /// <summary> Название агрегата </summary>
    [DataField("UnitName")]
    public string UnitName { set; get; }

    /// <summary> Название цеха </summary>
    [DataField("HouseName")]
    public string HouseName { set; get; }

    /// <summary> Название предприятия </summary>
    [DataField("PlantName")]
    public string PlantName { set; get; }

    /// <summary> Дата и время диагностирования </summary>
    [DataField("DDate")]
    public DateTime DiagTime { get; set; }

    /// <summary> Дата и время следующего обследования </summary>
    [DataField("IDate")]
    public DateTime NextTime { get; set; }

    /// <summary> Время: секунды с 1970г. </summary>
    [DataField("Sec")]
    public long Seconds { get; set; }

    /// <summary> Уровень высокой вероятности </summary>
    [DataField("PrbLevHigh")]
    public float PrbLevHigh { get; set; }

    /// <summary> Уровень низкой вероятности </summary>
    [DataField("PrbLevLow")]
    public float PrbLevLow { get; set; }

    /// <summary> Уровень вероятности отсутствия дефекта </summary>
    [DataField("PrbLevNone")]
    public float PrbLevNone { get; set; }

    /// <summary> Достоверность данных </summary>
    [DataField("Enabled")]
    public bool Reliable { get; set; }
    
    /// <summary> Диагноз/Прогноз </summary>
    [DataField("IsPrognosis")]
    public bool IsPrognosis { get; set; }
    #endregion

    #region Properties
    /// <summary> Дефекты </summary>
    public IList<DiagState> DiagStates
    {
        get
        {
          if (0 != _diagStates.Count) return _diagStates;
          Debug.Assert(null != DataSvc);
          _diagStates.AddRange(DataSvc.GetDiagStates(Id));
          return _diagStates;
        }
    }
    #endregion

  }
}

