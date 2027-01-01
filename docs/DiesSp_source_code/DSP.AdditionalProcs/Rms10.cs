using System;
using DSP.DataService;
using DSP.DspService;
using DSP.SupportServices;

namespace DSP.AdditionalProcs
{
  /// <summary> Окно Ханна </summary>
  public class Rms10 : ProcessorBase
  {
    #region Constructors
    public Rms10(ILogger logger) : base(logger)
    {
    }
    #endregion

    #region Properties
    public override string ProcName { get { return "СКЗ"; } }
    public override int ImageIndex { get { return 6; } }
    public override string ShortDescr { get { return "СКЗ"; } }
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
      var sum = 0.0;
      var step = length * 10  / _series.Frequency;
      for (var i = step; i < length; i++)
        sum += Math.Pow(_series.YValues[i], 2.0);
      sum = Math.Sqrt(sum / 2.0);
      _series.CreateScalar(AcsMode.Vibration, 0.0, sum).CopyTo(_series);
      return true;
    }

    public override IProcessor Copy()
    {
      return new Rms10(_logger);
    }
    #endregion
  }
}


