using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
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
  public partial class PhaseDiffForm : VisualizerForm
  {
    #region Consts
    private const string FreqAxisCaption = "Частота [Гц]";
    private const string PhaseAxisCaption = "Фаза [град]";
    #endregion

    #region Constructors
    public PhaseDiffForm(Form mainForm, Image picture)
      : base(mainForm, picture)
    {
      InitializeComponent();
      panelTools.Controls.Add(panelAmplLevel);
      AmplLevel = 0.5;
      SetCaptions(FreqAxisCaption, PhaseAxisCaption);
    }
    #endregion

    #region Properties
    public double AmplLevel { get; private set; }
    public override UnitType UnitType { get { return UnitType.Freq; } }
    #endregion

    #region Methods
    public void VerticalZoom()
    {
      chart.Axes.Left.SetMinMax(-180.0, 180.0);
    }

    public override void ResetZoom()
    {
      var bottom = chart.Axes.Bottom;
      bottom.SetMinMax(bottom.MinXValue, bottom.MaxXValue);
      VerticalZoom();
    }
    #endregion

    #region Event Handlers
    private void chartResult_ZoomedOrScroll(object sender, EventArgs e)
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

  public class PhaseDiffVisualizer : VisualizerBase
  {
    #region Consts

    private readonly Image _iconImage = Resources.Groups;
    public const string VsName = "Разность фаз";
    private const string LabelCaptionPart = "{0} - {1}";
    private const string AcousticCaption = VsName + " " + LabelCaptionPart;
    #endregion

    #region Constructors
    public PhaseDiffVisualizer(Form mainForm, ILogger logger)
      : base(logger)
    {
      VisForm = new PhaseDiffForm(mainForm, _iconImage);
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
      Valid = v.GetSeriesByTypes(AcsType.Signal, AcsType.Spectr) && v.CheckSameSpectrs();
      if (Valid) {
        _series = v.Result;
        ((PhaseDiffForm)VisForm).VerticalZoom();
      }
      return Valid;
    }

    private void Process(AmplFilter filter, AcsSeries series)
    {
      VisForm.ClearSeries();
      if (!Valid) return;
      if (series.Type == AcsType.Signal)
        new CalcSpectr(_logger).Start(series);
      filter.Start(series);
      VisForm.AddSeries(0, series.Caption(), series.DspToolTip(), series.XValues, series.YPhaseValues);
    }
    
    public override void Process()
    {
      VisForm.ClearSeries();
      if (!Valid) return;
      var dict = new DataDictionary {{AmplFilter.AmplLevelParameter, ((PhaseDiffForm)VisForm).AmplLevel}};
      var filter = new AmplFilter(dict, _logger);
      if (_series.Length == 1)
        Process(filter, _series[0].Copy());
      var n = 0;
      for (var i = 0; i < _series.Length; i++)
      {
        var series1 = _series[i].Copy();
        if (series1.Type == AcsType.Signal)
          new CalcSpectr(_logger).Start(series1);
        filter.Start(series1);
        var phase1 = series1.YPhaseValues;
        for (var j = i + 1; j < _series.Length; j++)
        {
          var series2 = _series[j].Copy();
          if (series2.Type == AcsType.Signal)
            new CalcSpectr(_logger).Start(series2);
          filter.Start(series2);
          for (var k = 0; k < series2.YValues.Count(); k++)
          {
            var val = phase1[k] - series2.YPhaseValues[k];
            if (val <= -180) val += 360;
            if (val > 180) val -= 360;
            series2.YPhaseValues[k] = val;
          }
          VisForm.AddSeries(n++, string.Format(AcousticCaption, i + 1, j + 1),
            string.Format(LabelCaptionPart, series1.Caption(), series2.Caption()), 
            series2.XValues, series2.YPhaseValues);
        }
      }
    }
    #endregion
  }
}
