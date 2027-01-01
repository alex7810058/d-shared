using System;
using System.Drawing;
using System.Windows.Forms;
using DSP.VisualService;

namespace DSP.Visualizers
{
  /// <summary> Автокорреляция </summary>
  public partial class AutocorrelationForm : VisualizerForm
  {
    #region Consts
    private const string ShiftingAxisCaption = "Сдвиг [мс]";
    private const string CorrelationCoefAxisCaption = "Коэф. корреляции";
    #endregion

    #region Constructors

    public AutocorrelationForm(Form mainForm, Image picture)
      : base(mainForm, picture)
    {
      InitializeComponent();
      InitializeEventHandlers();
      SetCaptions(ShiftingAxisCaption, CorrelationCoefAxisCaption);
    }

    private void InitializeEventHandlers()
    {
      chbSettings.Click += (s, e) => panelSettings.Visible = !panelSettings.Visible;
      EventHandler fireProcess = (s, e) => FireProcess();
      chbNormal.CheckedChanged += fireProcess;
      chbBiased.CheckedChanged += fireProcess;
    }
    #endregion

    #region Properties
    public bool BiasedChecked { get { return chbBiased.Checked; } }
    public bool NormalChecked { get { return chbNormal.Checked; } }
    public override UnitType UnitType { get { return UnitType.Time; } }
    #endregion
  }
}
