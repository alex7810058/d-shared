using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;
using DSP.DataService;
using DSP.DspService;
using DSP.SupportServices;
using DSP.Visualizers.Properties;
using DSP.VisualService;

namespace DSP.Visualizers
{
  public partial class SignalsForm : VisualizerForm
  {
    #region Constructors
    public SignalsForm(Form mainForm, Image picture) : base(mainForm, picture)
    {
      InitializeComponent();
    }
    #endregion

    #region Properties
    public override UnitType UnitType { get { return UnitType.Time; } }
    #endregion
  }

  public class SignalsVisualizer : VisualizerBase
  {
    #region Consts
    private readonly Image _iconImage = Resources.DefaultIcon;
    public const string VsName = "Сигналы";
    private const string TimeAxisCaption = "Время [мс]";
    #endregion

    public SignalsVisualizer(Form mainForm, ILogger logger) : base(logger)
    {
      VisForm = new SignalsForm(mainForm, _iconImage);
      VisForm.PanelClosed += VisualizerForm_OnClosePanel;
    }

    public override string VName { get { return VsName; } }
    public override Image Picture { get { return _iconImage; } }
    public override UnitType UnitType { get { return UnitType.Time; } }

    #region Methods
    public override bool Validate(IEnumerable<AcsSeries> seriesList)
    {
      var v = new Validator(VName, seriesList, _logger);
      Valid = v.GetSeriesByType(AcsType.Signal) && v.CheckSameUnits();
      if (Valid) {
        _series = v.Result;
        VisForm.SetCaptions(TimeAxisCaption, _series[0].Units.ShortCaption());
      }
      return Valid;
    }
    #endregion
  }
}
