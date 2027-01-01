using System;
using System.Collections.Generic;
using System.Diagnostics;
using DSP.DataService;

namespace DSP.DspService
{
  /// <summary> Структура описания для истории обработки </summary>
  public struct DescrStruct
  {
    public string ShortDescr;
    public string Descr;
  }

  /// <summary> Акустическая серия </summary>
  public class AcsSeries
  {
    #region Consts
    public const int Sec2Ms = 1000;   // перевод секунд в миллисекунды
    #endregion

    #region Fields
    private double[] _xValues;        // координаты серии по абсциссе
    private Acoustic _acoustic;       // базовая акустика серии

    #endregion

    #region Constructors

    private AcsSeries()
    {
      History = new List<DescrStruct>(); 
    }

    public AcsSeries(Acoustic acoustic) : this()
    {
      Debug.Assert(null != acoustic);

      AcsId = acoustic.AcsId;
      UnitId = acoustic.UnitId;
      Time = acoustic.Time;
      Type = acoustic.Type;
      YValues = acoustic.Data;
      YPhaseValues = new double[YValues.Length];
      Frequency = acoustic.UpperFreq;
      Units = acoustic.Units;
      Mode = acoustic.Mode;
      Scale = acoustic.Scale;
      NumAvg = acoustic.NumAvg;
      FilterFreq = acoustic.FilterFreq;
      if (FilterFreq < 100.0f) FilterFreq *= 1000.0f;  // иногда в базе указана частота в кГц
      DevType = acoustic.DevType;
      Comment = acoustic.Comment;
      Calculated = false;
      _acoustic = acoustic.Copy(false);
    }
    #endregion

    #region Properties
    /// <summary>
    /// Идентификатор
    /// </summary>
    public int AcsId { set; get; }

    /// <summary> Тип акустики Сигнал/Спектр </summary>
    public AcsType Type { get; set; }

    /// <summary> Тип спектра </summary>
    public AcsMode Mode { get; set; }

    /// <summary> Частота фильтра (для огибающей) </summary>
    public float FilterFreq { get; set; }
    
    /// <summary> Тип измерителя </summary>
    public AcsDevType DevType { get; set; }

    /// <summary> Единицы измерения </summary>
    public AcsUnits Units { get; set; }

    /// <summary> Масштаб </summary>
    public AcsScale Scale { get; set; }

    /// <summary> Количество усреднений </summary>
    public int NumAvg { get; set; }
    
    /// <summary> Координаты акустики по абсциссе </summary>
    public double[] XValues { get { return GetXValues(); } }

    /// <summary> Координаты сигнала / прямого спектра </summary>
    public double[] YValues { get; set; }

    /// <summary> Координаты фазового спектра </summary>
    public double[] YPhaseValues { get; set; }
    
    /// <summary> Частота дискретизации сигнала / макс. частота спектра </summary>
    public int Frequency { get; set; }

    /// <summary>
    /// Частота дискретизации сигнала
    /// </summary>
    public int Rate => (int)(Frequency * DevType.Freq2Rate());

    public int Size => Math.Max(YValues?.Length ?? 1, 1);

    /// <summary>
    /// Шаг по оси X
    /// </summary>
    public double Step => (Type == AcsType.Signal)
      ? 1000 / (Frequency * DevType.Freq2Rate())
      : (Type == AcsType.Spectr) ? Frequency / (XValues.Length - 1.0) : 1;


    /// <summary> Комментарий </summary>
    public string Comment { get; set; }

    /// <summary> Признак рассчитанного спектра </summary>
    public bool Calculated { get; set; }

    /// <summary> Идентификатор агрегата </summary>
    public string UnitId { get; private set; }

    /// <summary> Дата и время измерения </summary>
    public DateTime Time { get; private set;}

    /// <summary> История обработки </summary>
    public List<DescrStruct> History { get; set; }

    /// <summary> описание исходной акустики </summary>
    public string SourceDescr { get; set; }
    #endregion

    #region Methods
    /// <summary> Создание серии типа сигнал или спектр </summary>
    public AcsSeries CreateSeries(AcsType acsType, double[] yValues, double[] yPhaseValues, int frequency)
    {
      if (Type > AcsType.Signal || (yPhaseValues != null && yPhaseValues.Length != yValues.Length)) return null;
      var spectr = new AcsSeries
      {
        Type = acsType,
        YValues = yValues,
        YPhaseValues = yPhaseValues,
        Frequency = frequency,
        Units = Units,
        Mode = Mode,
        Scale = Scale,
        NumAvg = NumAvg,
        FilterFreq = FilterFreq,
        DevType = DevType,
        Comment = Comment,
        SourceDescr = SourceDescr,
        Calculated = true,
        UnitId = UnitId,
        Time = Time,
        _acoustic = _acoustic
      };
      foreach (var descr in History)
        spectr.History.Add(descr);
      return spectr;
    }

    /// <summary> Создание серии типа скаляр </summary>
    public AcsSeries CreateScalar(AcsMode mode, double xval, double val)
    {
      var scalar = new AcsSeries
      {
        UnitId = UnitId,
        Type = AcsType.Scalar,
        YValues = new[] { val },
        YPhaseValues = new[] { xval },
        Frequency = 0,
        Units = Units,
        Mode = mode,
        Scale = Scale,
        NumAvg = 1,
        FilterFreq = 0.0f,
        DevType = DevType,
        Comment = Comment,
        SourceDescr = SourceDescr,
        Calculated = true,
        _acoustic = _acoustic
      };
      foreach (var descr in History)
        scalar.History.Add(descr);
      return scalar;
    }

// ReSharper disable CompareOfFloatsByEqualityOperator
    /// <summary> Построение координат серии по абсциссе </summary>
    private double[] GetXValues()
    {
      var length = YValues.Length;
      if (length <= 1)
      {
        _xValues = new[] {0.0};
        return _xValues;
      }
      var step = (Type == AcsType.Signal) ? Sec2Ms / (Frequency * DevType.Freq2Rate()) : Frequency / (length - 1.0);
      // возможно, координаты уже расчитаны
      if (_xValues != null && _xValues.Length == length && _xValues[1] == Math.Abs(step))
        return _xValues;
      _xValues = new double[length];
      var val = 0.0;
      for (var i = 0; i < length; i++, val += step)
        _xValues[i] = val;
      return _xValues;
    }

// ReSharper restore CompareOfFloatsByEqualityOperator

    /// <summary> Построение новой акустики по серии </summary>
    public Acoustic GetAcoustic()
    {
      var acoustic = _acoustic.Copy(false);
      acoustic.Type = Type;
      acoustic.Mode = Mode;
      acoustic.FilterFreq = (Type == AcsType.Spectr) ? FilterFreq : 0.0f;
      acoustic.DevType = AcsDevType.AudioCard;
      acoustic.Units = Units;
      acoustic.Scale = Scale;
      acoustic.NumAvg = NumAvg;
      acoustic.UpperFreq = Frequency;
      acoustic.Data = YValues;
      acoustic.Direction = _acoustic.Direction;
      if (acoustic.Mode == AcsMode.FullSpectr)
        acoustic.GainCode = (int)_acoustic.Direction;
      switch (Type) {
      case AcsType.Signal: acoustic.Size = YValues.Length; break;
      case AcsType.Spectr: acoustic.Size = YValues.Length - 1; break;
      case AcsType.Scalar: acoustic.Size = 1; break;
      }
      acoustic.Comment = Comment;
      return acoustic;
    }

    /// <summary> Создание копии серии </summary>
    public AcsSeries Copy()
    {
      var copy = new AcsSeries();
      CopyTo(copy);
      return copy;
    }

    /// <summary> Копирование данных серии </summary>
    public void CopyTo(AcsSeries target)
    {
      target.AcsId = AcsId;
      target.UnitId = UnitId;
      target.Time = Time;
      target.Type = Type;
      target.YValues = new double[YValues.Length];
      YValues.CopyTo(target.YValues, 0);
      target.YPhaseValues = new double[YPhaseValues.Length];
      YPhaseValues.CopyTo(target.YPhaseValues, 0);
      target.Frequency = Frequency;
      target.Units = Units;
      target.Mode = Mode;
      target.Scale = Scale;
      target.NumAvg = NumAvg;
      target.FilterFreq = FilterFreq;
      target.DevType = DevType;
      target.Comment = Comment;
      target.Calculated = Calculated;
      target._acoustic = _acoustic.Copy(false);
      target.History.Clear();
      foreach (var descr in History)
        target.History.Add(descr);
      target.SourceDescr = SourceDescr;
    }
    #endregion
  }
}
