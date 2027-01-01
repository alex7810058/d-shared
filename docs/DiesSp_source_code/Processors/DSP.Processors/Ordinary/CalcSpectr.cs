using Dew.Math;
using Dew.Math.Units;
using DSP.DataService;
using DSP.DspService;
using DSP.DspService.Dsp;
using DSP.SupportServices;

namespace DSP.Processors.Ordinary
{
  /// <summary> Расчет спектра </summary>
  /// Беспараметрический расчет максимального спектра
  public class CalcSpectr : ProcessorBase
  {
    #region Consts
    public const double Peak2Rms = 0.707107;  // коэффициент амплитуд для RMS-спектра
    #endregion

    #region Constructors
    public CalcSpectr(ILogger logger) : base(logger)
    {
    }
    #endregion

    #region Properties
    public override string ProcName { get { return "Расчет спектра"; } }
    public override int ImageIndex { get { return 12; } }
    public override DspType DspType { get { return DspType.Ordinary; } }
    public override string ShortDescr { get { return "Сп"; } }
    #endregion

    #region Methods
    /// <summary> Запуск обработчика </summary>
    public override bool Start(AcsSeries acsSeries)
    {
      return StartWithSignal(acsSeries);
    }

    /// <summary> Основной процесс обработчика </summary>
    protected override bool Process()
    {
      var length = _series.YValues.Length;
      var dewLen = length/2 + 1; // длина спектра на выходе библиотечного метода
      var resLen = (int) (length/_series.DevType.Freq2Rate() + 1); // длина результирующего спектра
      var spPh = new double[resLen];
      var spAmpl = new double[resLen];
      TVec x, y, a, z;
      MtxVec.CreateIt(out x, out y, out z, out a);
      try
      {
        a.Length = dewLen;
        z.Length = dewLen;
        x.Length = length;
        x.CopyFromArray(_series.YValues, 0, 0, length);
        y.FFTFromReal(x); // Фурье
        y.CartToPolar(a, z); // разделение на прямой и фазовый спектры
        a.Scale(2.0/x.Length); // перевод прямого спектра в исходные единицы измерения
        //Заполняем структуру

        for (var i = 0; i < resLen; i++)
        {
          spAmpl[i] = a.Values[i]*Peak2Rms; // RMS-спектр с уменьшенной амплитудой
          spPh[i] = z.Values[i]*Rad2Grad; // радианы в градусы
        }
        spAmpl[0] /= 2.0;
        _series.CreateSeries(AcsType.Spectr, spAmpl, spPh, _series.Frequency).CopyTo(_series);
        return true;
      }
      finally
      {
        MtxVec.FreeIt(ref x, ref y, ref z, ref a);
      }
    }

    public override IProcessor Copy()
    {
      return new CalcSpectr(_logger);
    }
    #endregion
  }
}
