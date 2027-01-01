using System;
using System.Diagnostics;
using Dew.Math;
using Dew.Math.Units;
using Dew.Signal;
using Dew.Signal.Units;
using DSP.DataService;
using DSP.DspService;
using DSP.SupportServices;

namespace DSP.Processors.Common
{
  /// <summary> Дифференцирование </summary>
  public class Differentiate : ProcessorBase
  {
    #region Consts
    public const double Mkm2Mm = 1000.0;
    public static readonly string RequiredUnits =
      string.Format("Допустимы {0}, {1}, {2}", AcsUnits.Speed, AcsUnits.Mm, AcsUnits.Mkm);
    #endregion

    #region Constructors
    public Differentiate(ILogger logger) : base(logger)
    {
    }
    #endregion

    #region Properties
    public override string ProcName { get { return "Дифференцирование"; } }
    public override int ImageIndex { get { return 4; } }
    public override string ShortDescr { get { return "Дифф"; } }
    #endregion

    #region Methods
    /// <summary> Запуск обработчика </summary>
    public override bool Start(AcsSeries series)
    {
      return StartDefault(series);
    }

    /// <summary> Основной процесс обработчика </summary>
    protected override bool Process()
    {
      return CheckUnits() && ((_series.Type == AcsType.Signal) ? DifferentiateSignal() : DifferentiateSpectr());
    }

    /// <summary> Проверка допустимой размерности серии </summary>
    private bool CheckUnits()
    {
      var success = (_series.Units == AcsUnits.Speed || _series.Units == AcsUnits.Mkm || _series.Units == AcsUnits.Mm);
      if (!success)
        _logger.WriteError(string.Format(WrongUnits, _series.Units.ShortCaption(), RequiredUnits), ProcName);
      return success;
    }

    /// <summary> Дифференцирование спектра (прмщ -> скор -> ускр) </summary>
    private bool DifferentiateSpectr()
    {
      var yValues = _series.YValues;
      var omega = 2 * Math.PI * _series.Frequency / yValues.Length / Mkm2Mm;

      switch (_series.Scale)
      {
        case AcsScale.Log:
          if (_series.Units == AcsUnits.Mm)
            omega *= Mkm2Mm;
          for (var i = 1; i < yValues.Length; i++)
            yValues[i] += 20*Math.Log10(omega / Mkm2Mm * i);
          yValues[0] = 0;
          break;
        /*case AcsScale.Lin:*/ default:
          if (_series.Units == AcsUnits.Mm)
            omega *= Mkm2Mm;
          for (var i = 0; i < yValues.Length; i++)
            yValues[i] *= omega*i;
          break;
      }
       
      _series.Units = _series.Units == AcsUnits.Speed ? AcsUnits.Accel : AcsUnits.Speed;
      return true;
    }

    /// <summary> Диференцирование сигнала </summary>
    private bool DifferentiateSignal()
    {
      var state = new TDiffState();
      TVec h, b;
      MtxVec.CreateIt(out h, out b);
      try
      {
        var length = _series.YValues.Length;
        h.Length = length;
        h.CopyFromArray(_series.YValues, 0, 0, length);
        var koef = _series.Units == AcsUnits.Mm ? 1.0 : Mkm2Mm;
        //производим дифференцирование "h", результат записываем в "b"
        SignalUtils.Differentiate(h, b, ref state, koef / (_series.Frequency * _series.DevType.Freq2Rate()));
        var result = new double[length];
        b.CopyToArray(ref result, 0, 0, length);
        _series.YValues = result;
        _series.Units = _series.Units == AcsUnits.Speed ? AcsUnits.Accel : AcsUnits.Speed;
      }
      finally
      {
        MtxVec.FreeIt(ref h, ref b);
      }
      return true;
    }

    public override IProcessor Copy()
    {
      return new Differentiate(_logger);
    }
    #endregion
  }
}
