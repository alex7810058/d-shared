using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;
using DSP.DataService;
using DSP.DspService;
using DSP.Processors.Common;
using DSP.Processors.Ordinary;
using DSP.SupportServices;
using DSP.Visualizers.Properties;
using DSP.VisualService;

namespace DSP.Visualizers
{
  public partial class PhaseForm : VisualizerForm
  {
    #region Consts
    private const string FreqAxisCaption = "Частота [Гц]";
    private const string PhaseAxisCaption = "Фаза [град]";
    #endregion

    #region Constructors
    public PhaseForm(Form mainForm, Image picture) : base(mainForm, picture)
    {
      InitializeComponent();
      panelTools.Controls.Add(panelAmplLevel);
      AmplLevel = 0.5;
      SetCaptions(FreqAxisCaption, PhaseAxisCaption);
    }
    #endregion

    #region Propertires
    public double AmplLevel { get; private set; }
    public override UnitType UnitType { get { return UnitType.Freq; } }
    #endregion

    #region Methods
    public override void ResetZoom()
    {
      var bottom = chart.Axes.Bottom;
      bottom.SetMinMax(bottom.MinXValue, bottom.MaxXValue);
      VerticalZoom();
    }

    public void VerticalZoom()
    {
      chart.Axes.Left.SetMinMax(-180.0, 180.0);
    }
    #endregion

    #region Event Handlers
    private void chartResult_ScrollOrZoomed(object sender, EventArgs e)
    {
      VerticalZoom();
    }

    private void numAmplLevel_ValueChanged(object sender, EventArgs e)
    {
      AmplLevel = (double)numAmplLevel.Value;
      FireProcess();
    }
    #endregion
  }

  public class PhaseVisualizer : VisualizerBase
  {
    #region Consts
    private readonly Image _iconImage = Resources.DefaultIcon;
    public const string VsName = "Фаза";
    #endregion

    #region Constructors
    public PhaseVisualizer(Form mainForm, ILogger logger)
      : base(logger)
    {
      VisForm = new PhaseForm(mainForm, _iconImage);
      VisForm.OnFireProcess += VisualizerForm_OnFireProcess;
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
        ((PhaseForm)VisForm).VerticalZoom();
      }
      return Valid;
    }

    public override void Process()
    {
      VisForm.ClearSeries();
      if (!Valid) return;
      var dict = new DataDictionary {{AmplFilter.AmplLevelParameter, ((PhaseForm) VisForm).AmplLevel}};
      var filter = new AmplFilter(dict, _logger);
      for (var i = 0; i < _series.Length; i++)
      {
        var series = _series[i].Copy();
        if (series.Type == AcsType.Signal)
          new CalcSpectr(_logger).Start(series);
        filter.Start(series);
        VisForm.AddSeries(i, series.Caption(), series.DspToolTip(), series.XValues, series.YPhaseValues);
      }
    }
    #endregion
  }
}
