using System;
using System.Windows.Forms;
using DSP.DspService;
using DSP.SupportServices;

namespace DSP.Processors.Common
{
  /// <summary> Дополнение сигнала нулями </summary>
  public class ZeroFill : ProcessorBase
  {
    #region Consts
    public const string FullSizeParameter = "FullSize";
    private const int FullSizeDefault = 65536;
    #endregion

    #region Constructors
    public ZeroFill(ILogger logger) : base(logger)
    {
      FullSize = FullSizeDefault;
    }

    public ZeroFill(DataDictionary dict, ILogger logger) : this(logger)
    {
      if (null != dict) ExtractParameters(dict);
    }
    #endregion

    #region Properties
    public override string ProcName { get { return "Дополнение нулями"; } }
    public override int ImageIndex { get { return 1; } }
    public override string ShortDescr { get { return string.Format("Нул{0}", FullSize); } }
   
    public override bool HasParametersDlg { get { return true; } }
    public override Form ParametersDlg { get { return new ZeroFillDlg(FullSize); } }

    public override DataDictionary Parameters
    {
      get { return new DataDictionary {{FullSizeParameter, FullSize}}; }
      set { ExtractParameters(value); }
    }

    public override string Description
    {
      get { return string.Format("{0}: {1}", ProcName, FullSize); }
    }
    #endregion

    #region Parameters
    /// <summary> Результирующая длина </summary>
    public int FullSize { get; private set; }
    #endregion

    #region Methods
    /// <summary> Извлечение значений параметров из словаря </summary>
    private void ExtractParameters(DataDictionary dict)
    {
      object tmp;
      if (dict.TryGetValue(FullSizeParameter, out tmp))
        FullSize = Convert.ToInt32(tmp);
    }

    /// <summary> Получение значений параметров из диалога настройки </summary>
    public override void GetParametersFromDlg(Form dialog)
    {
      FullSize = ((ZeroFillDlg)dialog).FullSize;
    }

    /// <summary> Запуск обработчика </summary>
    public override bool Start(AcsSeries acsSeries)
    {
      return StartWithSignal(acsSeries);
    }

    /// <summary> Основной процесс обработчика </summary>
    protected override bool Process()
    {
      var yValues = _series.YValues;
      var length = yValues.Length;
      if (FullSize <= length) return true;
      var coef = FullSize/(double)length;
      var amplRes = new double[FullSize];
      var leftPoint = (FullSize - length)/2;
      for (var i = 0; i < length; i++)
        amplRes[i + leftPoint] = coef * yValues[i];
      _series.YValues = amplRes;
      _series.YPhaseValues = new double[FullSize];
      return true;
    }

    public override IProcessor Copy()
    {
      return new ZeroFill(Parameters, _logger);
    }
    #endregion
  }
}
