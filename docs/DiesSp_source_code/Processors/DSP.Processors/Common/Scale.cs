using System;
using System.Windows.Forms;
using DSP.DspService;
using DSP.SupportServices;

namespace DSP.Processors.Common
{
  /// <summary> Масштабирование </summary>
  public class Scale : ProcessorBase
  {
    #region Consts
    public const string ScaleCoefParameter = "ScaleCoef";
    private const float ScaleCoefDefault = 1.0f;
    #endregion

    #region Constructors
    public Scale(ILogger logger) : base(logger)
    {
      ScaleCoef = ScaleCoefDefault;
    }

    public Scale(DataDictionary dict, ILogger logger) : this(logger)
    {
      if (null != dict) ExtractParameters(dict);
    }
    #endregion

    #region Properties
    public override string ProcName { get { return "Масштабирование"; } }
    public override int ImageIndex { get { return 10; } }
    public override string ShortDescr { get { return string.Format("Мштб{0}", ScaleCoef); } }
    
    public override bool HasParametersDlg { get { return true; } }
    public override Form ParametersDlg { get { return new ScaleDlg(ScaleCoef); } }

    public override DataDictionary Parameters
    {
      get { return new DataDictionary {{ScaleCoefParameter, ScaleCoef}}; }
      set { ExtractParameters(value); }
    }

    public override string Description
    {
      get { return string.Format("{0}: {1}", ProcName, ScaleCoef); }
    }
    #endregion

    #region Parameters
    /// <summary> Коэффициент масштабирования </summary>
    public float ScaleCoef { get; private set; }
    #endregion

    #region Methods
    /// <summary> Извлечение значений параметров из словаря </summary>
    private void ExtractParameters(DataDictionary dict)
    {
      object tmp;
      if (dict.TryGetValue(ScaleCoefParameter, out tmp))
        ScaleCoef = Convert.ToSingle(tmp);
    }
    
    /// <summary> Извлечение значений параметров из диалога настройки </summary>
    public override void GetParametersFromDlg(Form dialog)
    {
      ScaleCoef = ((ScaleDlg)dialog).ScaleCoef;
    }

    /// <summary> Основной процесс обработчика </summary>
    protected override bool Process()
    {
      var yValues = _series.YValues;
      for (var i = 0; i < yValues.Length; ++i)
        yValues[i] *= ScaleCoef;
      return true;
    }

    public override IProcessor Copy()
    {
      return new Scale(Parameters, _logger);
    }
    #endregion
  }
}
