using System;
using System.Linq;
using DSP.DataService;
using DSP.DspService;
using DSP.DspService.Dsp;
using DSP.SupportServices;

namespace DSP.Processors.Scalar
{
  /// <summary> Расчет амплитуды пика в ROI </summary>
  public class PeakFactor : ProcessorBase
  {
    #region Constructors
    public PeakFactor(ILogger logger) : base(logger)
    {
    }
    #endregion

    #region Properties
    public override string ProcName { get { return "Пик-фактор"; } }
    public override int ImageIndex { get { return 0; } }
    public override DspType DspType { get { return DspType.Scalar; } }
    public override string ShortDescr { get { return "Пик"; } }
    #endregion

    #region Methods
    /// <summary> Запуск обработчика </summary>
    public override bool Start(AcsSeries acsSeries)
    {
      return StartWithSignal(acsSeries);
    }

    /// <summary> Проверка режима выходных данных </summary>
    public override bool CanProduce(AcsMode mode)
    {
      return AcsMode.PeakFactor == mode;
    }

    /// <summary> Основной процесс обработчика </summary>
    protected override bool Process()
    {
      double Sqr(double d)
      {
        return d * d;
      }

      var peakFactor = -1.0;
      var data = _series.YValues;
      var len = data.Length;
      if (len > 0) {
        // мат.ожидание
        var expected = data.Average();
        var rms = Math.Sqrt(data.Sum(d => Sqr(d - expected)) / len);
        peakFactor = data.Max(Math.Abs) / rms;
      }
      _series.CreateScalar(AcsMode.PeakFactor, 0.0, peakFactor).CopyTo(_series);
      return true;
    }

    public override IProcessor Copy()
    {
      return new PeakFactor(_logger);
    }
    #endregion
  }
}
