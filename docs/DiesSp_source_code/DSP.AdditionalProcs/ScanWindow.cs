using System;
using DSP.DspService;
using DSP.SupportServices;

namespace DSP.AdditionalProcs
{
  /// <summary> Окно Ханна </summary>
  public class ScanWindow : ProcessorBase
  {
    #region Constructors
    public ScanWindow(ILogger logger) : base(logger)
    {
    }
    #endregion

    #region Properties
    public override string ProcName { get { return "Сканирующее окно"; } }
    public override int ImageIndex { get { return 6; } }
    public override string ShortDescr { get { return "Скан"; } }
    #endregion

    #region Methods
    /// <summary> Запуск обработчика </summary>
    public override bool Start(AcsSeries series)
    {
      return StartWithSpectr(series);
    }

    /// <summary> Основной процесс обработчика </summary>
    protected override bool Process()
    {
      var length = _series.YValues.Length;
      for (var i = 1; i < length-1; i++)
        _series.YValues[i] = 0.25*_series.YValues[i-1] + 0.5* _series.YValues[i] + 0.25*_series.YValues[i+1];
      return true;
    }

    public override IProcessor Copy()
    {
      return new ScanWindow(_logger);
    }
    #endregion
  }
}


