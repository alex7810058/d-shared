using System;
using System.ComponentModel;
using LinqToDB.Mapping;

namespace DSP.DataService
{
  /// <summary> Информация о входном/выходном параметре </summary>
  [TypeDescriptionProvider(typeof(Hyper.ComponentModel.HyperTypeDescriptionProvider))]
  [Table("archive")]
  public class TechParameter
  {
    #region Data Properties
    /// <summary> Идентификатор записи (PK) </summary>
    [NotColumn]
    public int Id { get; set; }

    /// <summary> Название параметра </summary>
    [Column("chan_name")]
    public string ChanName { get; set; }

    /// <summary> Признак достоверности: 0 - норма, 1 - данные не достоверны </summary>
    [Column("flags")]
    public bool NotValid { get; set; }

    /// <summary> Значение параметра </summary>
    [Column("value")]
    public double Value { get; set; }

    /// <summary> Дата и время измерения </summary>
    [Column("time")]
    public DateTime Time { get; set; }

    /// <summary> Время: микросекунды </summary>
    [Column("msec")]
    public int MicroSeconds { get; set; }

    /// <summary> Время: секунды с 1970г. </summary>
    [Column("sec")]
    public uint Seconds { get; set; }

    /// <summary> Идентификатор измерительного канала </summary>
    [Column("chan_id")]
    public int ChanId { get; set; }
    #endregion
  }
}

