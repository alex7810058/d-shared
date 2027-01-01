using System;
using DSP.DspService;
using DSP.SupportServices;

namespace DSP.Processors.Common
{
  /// <summary> Линейное детектирование </summary>
  public class LinearDetect : ProcessorBase
  {
    #region Constructors
    public LinearDetect(ILogger logger) : base(logger)
    {
    }
    #endregion

    #region Properties
    public override string ProcName { get { return "Линейное детектирование"; } }
    public override int ImageIndex { get { return 8; } }
    public override string ShortDescr { get { return "Abs"; } }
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
      var yValues = _series.YValues;
      for (var i = 0; i < yValues.Length; ++i)
        yValues[i] = /*(yValues[i] + */Math.Abs(yValues[i])/*)/2.0*/;
      return true;
    }

    public override IProcessor Copy()
    {
      return new LinearDetect(_logger);
    }
    #endregion
  }
}
