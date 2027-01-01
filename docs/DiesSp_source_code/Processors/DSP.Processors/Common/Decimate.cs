using System;
using System.Diagnostics;
using System.Windows.Forms;
using DSP.DspService;
using DSP.SupportServices;

namespace DSP.Processors.Common
{
  /// <summary> Децимация </summary>
  public class Decimate : ProcessorBase
  {
    #region Consts
    public const string WrongDecCoef = "Недопустимое значение коэффициента децимации ({0})";
    
    public const string DecCoefParameter = "DecCoef";
    private const int DecCoefDefault = 1;
    #endregion

    #region Constructors
    public Decimate(ILogger logger) : base(logger)
    {
      DecCoef = DecCoefDefault;
    }

    public Decimate(DataDictionary dict, ILogger logger) : this(logger)
    {
      if (null != dict) ExtractParameters(dict);
    }
    #endregion

    #region Properties
    public override string ProcName { get { return "Децимация"; } }
    public override int ImageIndex { get { return 3; } }
    public override string ShortDescr { get { return string.Format("Дец{0}", DecCoef); } }
   
    public override bool HasParametersDlg { get { return true; } }
    public override Form ParametersDlg { get { return new DecimateDlg(DecCoef); } }

    public override DataDictionary Parameters
    {
      get { return new DataDictionary { { DecCoefParameter, DecCoef } }; }
      set { ExtractParameters(value); }
    }

    public override string Description
    {
      get { return string.Format("{0}: {1}", ProcName, DecCoef); }
    }
    #endregion
    
    #region Parameters
    /// <summary> Коэффициент децимации </summary>
    public int DecCoef { get; private set; }
    #endregion

    #region Methods
    /// <summary> Извлечение значений параметров из словаря </summary>
    private void ExtractParameters(DataDictionary dict)
    {
      object tmp;
      if (dict.TryGetValue(DecCoefParameter, out tmp))
        DecCoef = Convert.ToInt32(tmp);
    }
    
    /// <summary> Извлечение значений параметров из диалога настройки </summary>
    public override void GetParametersFromDlg(Form dialog)
    {
      DecCoef = ((DecimateDlg)dialog).DecCoef;
    }

    /// <summary> Запуск обработчика </summary>
    public override bool Start(AcsSeries series)
    {
      return StartWithSignal(series);
    }

    /// <summary> Основной процесс обработчика </summary>
    protected override bool Process()
    {
      if (!CheckDecCoef()) return false;
      if (DecCoef == 1) return true;
      var values = _series.YValues;
      var resultLen = (values.Length - 1) / DecCoef + 1; // размер результата
      // результат
      var result = new double[resultLen];
      var resIdx = 0;
      for (var i = 0; i < values.Length; i+= DecCoef)
        result[resIdx++] = values[i];
      _series.YValues = result;
      _series.YPhaseValues = new double[result.Length];
      _series.Frequency /= DecCoef;
      return true;
    }

    /// <summary> Проверка на допустимость коэффициента децимации </summary>
    private bool CheckDecCoef()
    {
      var success = (DecCoef >= 1);
      if (!success)
        _logger.WriteError(string.Format(WrongDecCoef, DecCoef), ProcName);
      return success;
    }

    public override IProcessor Copy()
    {
      return new Decimate(Parameters, _logger);
    }
    #endregion
  }
}
