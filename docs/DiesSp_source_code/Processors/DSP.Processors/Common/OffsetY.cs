using System;
using System.Windows.Forms;
using DSP.DspService;
using DSP.SupportServices;

namespace DSP.Processors.Common
{
  /// <summary>Смещение значений на заданную величину</summary>
  public class OffsetY : ProcessorBase
  {
    #region Consts
    public const string OffsetParameter = "Offset";
    #endregion

    #region Constructors
    public OffsetY(ILogger logger) : base(logger)
    {
      Offset = 0;
    }

    public OffsetY(DataDictionary dict, ILogger logger) : this(logger)
    {
      if (null != dict) ExtractParameters(dict);
    }
    #endregion

    #region Properties
    public override string ProcName { get { return "Смещение Y"; } }
    public override int ImageIndex { get { return 10; } }
    public override string ShortDescr { get { return string.Format("Смщ {0}", Offset); } }
    
    public override bool HasParametersDlg { get { return true; } }
    public override Form ParametersDlg => new OffsetDlg(Offset);

    public override DataDictionary Parameters
    {
      get { return new DataDictionary {{OffsetParameter, Offset}}; }
      set { ExtractParameters(value); }
    }

    public override string Description
    {
      get { return string.Format("{0}: {1}", ProcName, Offset); }
    }
    #endregion

    #region Parameters
    /// <summary> Величина смещения </summary>
    public float Offset { get; private set; }
    #endregion

    #region Methods
    /// <summary> Извлечение значений параметров из словаря </summary>
    private void ExtractParameters(DataDictionary dict)
    {
      object tmp;
      if (dict.TryGetValue(OffsetParameter, out tmp))
        Offset = Convert.ToSingle(tmp);
    }
    
    /// <summary> Извлечение значений параметров из диалога настройки </summary>
    public override void GetParametersFromDlg(Form dialog)
    {
      Offset = ((OffsetDlg)dialog).Offset;
    }

    /// <summary> Основной процесс обработчика </summary>
    protected override bool Process()
    {
      var yValues = _series.YValues;
      for (var i = 0; i < yValues.Length; ++i)
        yValues[i] += Offset;
      return true;
    }

    public override IProcessor Copy()
    {
      return new OffsetY(Parameters, _logger);
    }
    #endregion
  }
}
