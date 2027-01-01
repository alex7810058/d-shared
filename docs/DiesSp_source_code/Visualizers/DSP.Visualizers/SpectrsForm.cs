using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.Windows.Forms;
using DSP.DataService;
using DSP.DspService;
using DSP.Processors.Ordinary;
using DSP.SupportServices;
using DSP.Visualizers.Properties;
using DSP.VisualService;

namespace DSP.Visualizers
{
  public partial class SpectrsForm : VisualizerForm
  {
    #region Constructors
    public SpectrsForm(Form mainForm, Image picture) : base(mainForm, picture)
    {
      InitializeComponent();
    }
    #endregion

    #region Properties
    public override UnitType UnitType { get { return UnitType.Freq; } }
    #endregion
  }

  public class SpectrsVisualizer : VisualizerBase
  {
    #region Consts
    private readonly Image _iconImage = Resources.DefaultIcon;
    public const string VsName = "Спектры";
    private const string FreqAxisCaption = "Частота [Гц]";
    #endregion

    #region Constructors
    public SpectrsVisualizer(Form mainForm, ILogger logger) : base(logger)
    {
      VisForm = new SpectrsForm(mainForm, _iconImage);
      VisForm.PanelClosed += VisualizerForm_OnClosePanel;
    }
    #endregion

    #region Properties
    public override string VName { get { return VsName; } }
    public override Image Picture { get { return _iconImage; } }
    public override UnitType UnitType { get { return UnitType.Freq; } }
    #endregion

    #region Methods
    public override bool Validate(IEnumerable<AcsSeries> seriesList)
    {
      var v = new Validator(VName, seriesList, _logger);
      Valid = v.GetSeriesByTypes(AcsType.Signal, AcsType.Spectr) && v.CheckSameUnits();
      if (Valid) {
        _series = v.Result;
        VisForm.SetCaptions(FreqAxisCaption, _series[0].UnitCaption());
      }
      return Valid;
    }

    public override void Process()
    {
      VisForm.ClearSeries();
      if (!Valid) return;
      var calcSpectr = new CalcSpectr(_logger);
      var seriesList = _series.Where(s => s.Type <= AcsType.Signal).Select(s => s.Copy()).ToList();
      foreach (var series in seriesList.Where(s => s.Type == AcsType.Signal))
      {
        //var descr = series.Caption();
        calcSpectr.Start(series);
        //series.History.Add(new DescrStruct{Descr = calcSpectr.Description, ShortDescr = calcSpectr.ShortDescr});
        //if (series.SourceDescr == null) series.SourceDescr = descr;
      }
      VisForm.SetSeries(seriesList);
    }
    #endregion
  }
}
