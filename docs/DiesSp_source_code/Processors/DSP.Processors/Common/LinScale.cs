using System;
using System.Diagnostics;
using DSP.DataService;
using DSP.DspService;
using DSP.Processors.Rounded;
using DSP.SupportServices;

namespace DSP.Processors.Common
{
  /// <summary> Перевод в линейный масштаб </summary>
  public class LinScale : ProcessorBase
  {
    #region Consts
    public static readonly string RequiredUnits =
      string.Format("Допустимы {0}, {1}, {2}, {3}", AcsUnits.Accel, AcsUnits.Speed, AcsUnits.Mm, AcsUnits.Mkm);
    #endregion

    #region Constructors
    public LinScale(ILogger logger) : base(logger)
    {
    }
    #endregion

    #region Properties
    public override string ProcName { get { return "Линейный масштаб"; } }
    public override int ImageIndex { get { return 0; } }
    public override string ShortDescr { get { return "Лин"; } }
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
      if (_series.Scale == AcsScale.Lin) return true;
      if (!CheckUnits()) return false;
      var yValues = _series.YValues;
      double factor;
      switch (_series.Units)
      {
        case AcsUnits.Mm:
        case AcsUnits.Mkm: factor = 12.0; break;
        case AcsUnits.Speed: factor = 9.0; break;
        /*case AcsUnits.Accel:*/default: factor = 6.0; break;
      }
      for (var i = 0; i < yValues.Length; i++)
        _series.YValues[i] = Math.Pow(10.0, yValues[i]/20.0 - factor);
      _series.Scale = AcsScale.Lin;
      return _series.Mode != AcsMode.Rounded || new Normalize(_logger).Start(_series);
    }

    /// <summary> Проверка допустимой размерности серии </summary>
    private bool CheckUnits()
    {
      var success = (_series.Units >= AcsUnits.Accel && _series.Units <= AcsUnits.Mkm);
      if (!success)
        _logger.WriteError(string.Format(WrongUnits, _series.Units.ShortCaption(), RequiredUnits), ProcName);
      return success;
    }

    public override IProcessor Copy()
    {
      return new LinScale(_logger);
    }
    #endregion
  }
}
