using System;
using DSP.DspService;
using DSP.SupportServices;

namespace DSP.Processors.Common
{
  /// <summary> Окно Ханна </summary>
  public class HannWindow : ProcessorBase
  {
    #region Constructors
    public HannWindow(ILogger logger) : base(logger)
    {
    }
    #endregion

    #region Properties
    public override string ProcName { get { return "Окно Ханна"; } }
    public override int ImageIndex { get { return 6; } }
    public override string ShortDescr { get { return "Ханн"; } }
    #endregion

    #region Methods
    /// <summary> Запуск обработчика </summary>
    public override bool Start(AcsSeries series)
    {
      return StartWithSignal(series);
    }

    /// <summary> Основной процесс обработчика </summary>
    protected override bool Process()
    {
      var length = _series.YValues.Length;
      var mult = 2 * Math.PI / (length - 1);
      for (var i = 0; i < length; i++)
        _series.YValues[i] *= 1 - Math.Cos(mult * i);
      return true;
    }

    public override IProcessor Copy()
    {
      return new HannWindow(_logger);
    }
    #endregion
  }
}


