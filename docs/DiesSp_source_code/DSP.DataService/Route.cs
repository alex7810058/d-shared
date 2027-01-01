using System;
using System.ComponentModel;
using System.Text.RegularExpressions;
using LinqToDB;
using LinqToDB.Mapping;

namespace DSP.DataService
{
  /// <summary> Информация о маршруте измерения </summary>
  [TypeDescriptionProvider(typeof(Hyper.ComponentModel.HyperTypeDescriptionProvider))]
  [Table("routeitems")]
  public class Route
  {
    #region Data Properties
    /// <summary> Идентификатор агрегата </summary>
    [Column("unitid")]
    public string UnitId { set; get; }

    /// <summary> Номер точки измерения в пределах агрегата (номер опоры) </summary>
    [Column("ptno")]
    public int PtNo { set; get; }

    /// <summary> Признак блокировки </summary>
    [Column("enabled")]
    public int Enabled { set; get; }

    /// <summary> Тип (1-спектр, 2-сигнал) </summary>
    [Column("type")]
    public AcsType Type { get; set; }

    /// <summary> Тип спектра </summary>
    [Column("mode", Configuration = ProviderName.PostgreSQL)]
    [Column("mode", Configuration = ProviderName.SqlServer)]
    [Column("mmode", Configuration = ProviderName.OracleManaged)]
    public AcsMode Mode { get; set; }

    /// <summary> Направление измерения (1-вертикальное, 2-горизонтальное, 4-осевое, 8-второе горизонтальное) </summary>
    [Column("direction")]
    public AcsDirection Direction { set; get; }

    /// <summary> Единицы измерения
    /// 0–мV, 1-Ускор(м/с2), 2-Скор(мм/с), 3-мм,
    /// 4-Прмщ(мкм), 5-Энергетические импульсы(ЭИ), 6-Дополнительные единицы, 7-g
    /// </summary>
    [Column("units")]
    public AcsUnits Units { get; set; }

    /// <summary> Масштаб (линейный / логарифмический) </summary>
    [Column("scale")]
    public AcsScale Scale { get; set; }

    /// <summary> Тип входа прибора (линейный / зарядовый / ...) </summary>
    [Column("input")]
    public AcsInput Input { get; set; }

    /// <summary> Тип измерителя </summary>
    [Column("devtype")]
    public AcsDevType DevType { get; set; }

    /// <summary> Размер реализации </summary>
    [Column("size", Configuration = ProviderName.PostgreSQL)]
    [Column("size", Configuration = ProviderName.SqlServer)]
    [Column("msize", Configuration = ProviderName.OracleManaged)]
    public int Size { get; set; }

    /// <summary> Верхняя частота спектра </summary>
    [Column("upperfreq")]
    public int UpperFreq { get; set; }

    /// <summary> Частота фильтра (только для огибающих) </summary>
    [Column("filterfreq")]
    public int FilterFreq { get; set; }

    /// <summary> Кол-во усреднений </summary>
    [Column("numavg")]
    public int NumAvg { get; set; }

    /// <summary> Вид синхронизации </summary>
    [Column("synch")]
    public int Synch { get; set; }

    /// <summary> Коэффициент усиления  </summary>
    [Column("gaincode")]
    public int GainCode { get; set; }

    /// <summary> Комментарии </summary>
    [Column("comment", Configuration = ProviderName.PostgreSQL)]
    [Column("comment", Configuration = ProviderName.SqlServer)]
    [Column("info", Configuration = ProviderName.OracleManaged)]
    public string Comment { get; set; }
    #endregion

    #region Properties
    /// <summary> Название </summary>
    public string Caption
    {
      get
      {
        return string.Join(" ", new[]
        {
          PtNo.ToString("00"),
          ":",
          Type.Caption(),
          Direction.Caption(),
          UpperFreqToString(),
          Mode.Caption(),
          Units.Caption(),
          FilterFreqToString()
      });
      }
    }
    #endregion

    #region Methods
    public bool Validate(Acoustic acs)
    {
      return
        PtNo == acs.PtNo
        && Direction == acs.Direction
        && Type == acs.Type
        && Mode == acs.Mode
        && Units == acs.Units
        && Scale == acs.Scale
        && Size == acs.Size
        && UpperFreq == acs.UpperFreq
        && (Mode != AcsMode.Rounded 
            || Math.Abs(acs.FilterFreq - (FilterFreq < 100.0f ? FilterFreq*1000.0f : FilterFreq)) < 0.1f)
        && (acs.Type != AcsType.Spectr || NumAvg == acs.NumAvg);
    }

    public bool Validate2(Acoustic acs)
    {
      return
        PtNo == acs.PtNo
        && Type == acs.Type
        && Mode == acs.Mode
       // && Units == acs.Units
        && Scale == acs.Scale
        && UpperFreq == acs.UpperFreq;
    }

    /// <summary> Фильтр огибающей </summary>
    private string FilterFreqToString()
    {
      return Mode == AcsMode.Rounded ? " " + FilterFreq.ToString("F1") + " Гц" : "";
    }

    private string UpperFreqToString()
    {
      return Type == AcsType.Scalar ? "" : UpperFreq + " Гц ";
    }
    #endregion

    public void GetLimits(out float low, out float high)
    {
      low = 0.0f;
      high = 0.0f;
      var match = new Regex("\\[(?<low>[\\-0-9\\.]*)/(?<high>[\\-0-9\\.]*)\\]").Match(Comment);
      if (!match.Success)
        return;
      low = Convert.ToSingle(match.Result("${low}"));
      high = Convert.ToSingle(match.Result("${high}"));
    }
  }
}

