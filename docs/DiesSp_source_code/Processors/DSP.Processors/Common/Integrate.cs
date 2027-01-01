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
  /// <summary> Интегрирование </summary>
  public class Integrate : ProcessorBase
  {
    #region Consts
    public const double Mkm2Mm = 1000.0;
    public static readonly string RequiredUnits =
      string.Format("Допустимы {0}, {1}", AcsUnits.Accel, AcsUnits.Speed);
    #endregion

    #region Constructors
    public Integrate(ILogger logger) : base(logger)
    {
    }
    #endregion

    #region Properties
    public override string ProcName { get { return "Интегрирование"; } }
    public override int ImageIndex { get { return 7; } }
    public override string ShortDescr { get { return "Интгр"; } }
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
      return CheckUnits() && (_series.Type == AcsType.Signal ? IntegrateSignal() : IntegrateSpectr());
    }

    /// <summary> Проверка допустимой размерности серии </summary>
    private bool CheckUnits()
    {
      var success = (_series.Units == AcsUnits.Accel || _series.Units == AcsUnits.Speed);
      if (!success)
        _logger.WriteError(string.Format(WrongUnits, _series.Units.ShortCaption(), RequiredUnits), ProcName);
      return success;
    }

    /// <summary> Интегрирование спектра (ускр -> скор -> прмщ) </summary>
    private bool IntegrateSpectr()
    {
      var yValues = _series.YValues;
      var omega = 2 * Math.PI * _series.Frequency / yValues.Length / Mkm2Mm;
      switch (_series.Scale)
      {
        case AcsScale.Log:
          for (var i = 1; i < yValues.Length; i++)
            yValues[i] -= 20 * Math.Log10(omega / Mkm2Mm * i);
          break;
        /*case AcsScale.Lin:*/ default:
          for (var i = 1; i < yValues.Length; i++)
            yValues[i] /= omega * i;
          break;
      }
      yValues[0] = 0;
      _series.Units = _series.Units == AcsUnits.Accel ? AcsUnits.Speed : AcsUnits.Mkm;
      return true;
    }

    /// <summary> Интегрирование сигнала </summary>
    private bool IntegrateSignal()
    {
      var state = new TIntegrateState();
      TVec h, b;
      MtxVec.CreateIt(out h, out b);
      try
      {
        var length = _series.YValues.Length;
        h.Length = length;
        h.CopyFromArray(_series.YValues, 0, 0, length);
        //производим интегрирование "h" по формуле Симпсона, результат записываем в "b"
        SignalUtils.Integrate(h, b, ref state, Mkm2Mm / (_series.Frequency * _series.DevType.Freq2Rate()));
        var result = new double[length];
        b.CopyToArray(ref result, 0, 0, length);
        _series.YValues = result;
        _series.Units = _series.Units == AcsUnits.Accel ? AcsUnits.Speed : AcsUnits.Mkm;
      }
      finally
      {
        MtxVec.FreeIt(ref h, ref b);
      }
      return true;
    }

    public override IProcessor Copy()
    {
      return new Integrate(_logger);
    }
    #endregion
  }
}
