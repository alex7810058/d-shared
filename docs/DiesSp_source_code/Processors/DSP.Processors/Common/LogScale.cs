using System;
using System.Diagnostics;
using System.Linq;
using DSP.DataService;
using DSP.DspService;
using DSP.SupportServices;

namespace DSP.Processors.Common
{
  /// <summary> Перевод в логарифмический масштаб </summary>
  public class LogScale : ProcessorBase
  {
    #region Consts
    public static readonly string RequiredUnits =
      string.Format("Допустимы {0}, {1}, {2}, {3}", AcsUnits.Accel, AcsUnits.Speed, AcsUnits.Mm, AcsUnits.Mkm);
    #endregion

    #region Constructors
    public LogScale(ILogger logger) : base(logger)
    {
    }
    #endregion

    #region Properties
    public override string ProcName { get { return "Логарифмический масштаб"; } }
    public override int ImageIndex { get { return 0; } }
    public override string ShortDescr { get { return "Лог"; } }
    #endregion

    #region Methods
    /// <summary> Запуск обработчика </summary>
    public override bool Start(AcsSeries acsSeries)
    {
      return StartWithSpectr(acsSeries);
    }

    /// <summary> Основной процесс обработчика </summary>
    protected override bool Process()
    {
      if (_series.Scale == AcsScale.Log) return true;
      if (!CheckUnits()) return false;
      double factor;
      switch (_series.Units)
      {
        case AcsUnits.Mm:
        case AcsUnits.Mkm: factor = 1e12; break;
        case AcsUnits.Speed: factor = 1e9; break;
        /*case AcsUnits.Accel:*/default: factor = 1e6; break;
      }
      var yValues = _series.YValues;
      var minVal = yValues.Where(a => a > 0.0).Min();
      for (var i = 0; i < yValues.Length; i++)
      {
// ReSharper disable once CompareOfFloatsByEqualityOperator
        if (yValues[i] == 0) yValues[i] = minVal;
        yValues[i] = 20 * Math.Log10(yValues[i] * factor);
      }
      _series.Scale = AcsScale.Log;
      return true;
    }

    /// <summary> Проверка допустимой размерности серии </summary>
    private bool CheckUnits()
    {
      var success = (_series.Units >= AcsUnits.Accel && _series.Units <= AcsUnits.Mkm);
      if (!success)
        _logger.WriteError(WrongUnits, ProcName);
      return success;
    }

    public override IProcessor Copy()
    {
      return new LogScale(_logger);
    }
    #endregion
  }
}
