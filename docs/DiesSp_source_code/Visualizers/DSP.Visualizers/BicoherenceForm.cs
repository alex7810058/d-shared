using System;
using System.Drawing;
using System.Windows.Forms;
using Dew.Math;
using Dew.Signal;
using DSP.VisualService;
using Steema.TeeChart.Styles;

namespace DSP.Visualizers
{
  /// <summary> Биспектры </summary>
  public partial class BicoherenceForm : VisualizerForm
  {
    #region Consts
    public const string DataFileName = "Data.SFS";
    public const int OverlappingPercent = 50;
    #endregion

    #region Fields
    private Surface _surface; // Поверхность
    #endregion

    #region Constructors

    public BicoherenceForm()
    {
      InitializeComponent();
    }

    public BicoherenceForm(Form mainForm, Image picture)
      : base(mainForm, picture)
    {
      InitializeComponent();
      CreateSurfaceSeries();
    }

    #endregion

    #region Properties
    public TSignalRead SignalRead { get { return signalRead; } }
    public TBiSpectrumAnalyzer BiSpectrumAnalyzer { get { return biSpectrumAnalyzer; } }
    public Surface Surface { get { return _surface; }}
    #endregion

    #region Methods
    /// <summary> Установка параметров поверхности </summary>
    private void CreateSurfaceSeries()
    {
      _surface = new Surface();
      chart.Series.Add(_surface);
      _surface.Color = Color.FromArgb(68, 102, 163);
      _surface.ColorEach = false;
      _surface.PaletteMin = 0D;
      _surface.PaletteStep = 0D;
      _surface.PaletteStyle = PaletteStyles.Pale;
      _surface.Pen.Visible = false;
      _surface.StartColor = Color.Red;
      _surface.TimesZOrder = 2;
      _surface.Title = "surface";
      _surface.Marks.Arrow.Color = Color.Black;
      _surface.Marks.Brush.Gradient.EndColor = Color.Yellow;
      _surface.Marks.Brush.Gradient.MiddleColor = Color.FromArgb(0, 0, 0, 0);
      _surface.Marks.Brush.Gradient.SigmaFocus = 0F;
      _surface.Marks.Brush.Gradient.SigmaScale = 0F;
      _surface.Marks.Brush.Gradient.StartColor = Color.White;
      _surface.Marks.Callout.ArrowHead = ArrowHeadStyles.None;
      _surface.Marks.Callout.ArrowHeadSize = 8;
      _surface.Marks.Callout.Brush.Color = Color.Black;
      _surface.Marks.Callout.Distance = 0;
      _surface.Marks.Callout.Draw3D = false;
      _surface.Marks.Callout.Length = 10;
      _surface.Marks.Callout.Series = _surface;
      _surface.Marks.Callout.Style = PointerStyles.Rectangle;
      _surface.Marks.Callout.Visible = false;
      _surface.Marks.Font.Name = "Arial";
      _surface.Marks.Font.Size = 10;
      _surface.Marks.Font.SizeFloat = 10F;
      _surface.Marks.Series = _surface;
      _surface.Marks.Transparent = true;
      _surface.XValues.DataMember = "X";
      _surface.YValues.DataMember = "Y";
      _surface.ZValues.DataMember = "Z";

    }

    public override void DrawChart()
    {
    }

    #endregion

    #region Event Handlers
    private void numMaxLength_ValueChanged(object sender, EventArgs e)
    {
      signalRead.Length = Convert.ToInt32(numMaxLength.Value);
      FireProcess();
    }

    /// <summary> Отображение границ на поверхности </summary>
    private void chbShowBorders_CheckedChanged(object sender, EventArgs e)
    {
      _surface.Pen.Visible = chbShowBorders.Checked;
    }

    /// <summary> Ортогональный вид </summary>
    private void btOrtogonal_Click(object sender, EventArgs e)
    {
      chart.Aspect.Orthogonal = true;
    }

    private void btOptions_Click(object sender, EventArgs e)
    {
      editorChartSettings.ShowModal();
    }

    private void btSettings_Click(object sender, EventArgs e)
    {
      panelCustomize.Visible = !panelCustomize.Visible;
    }
    #endregion
  }
}
