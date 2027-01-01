using System;
using System.Windows.Forms;

namespace DSP.Processors.Common
{
  /// <summary> Диалог настройки параметров расчета огибающей из маршрута </summary>
  internal partial class EnvelopeDlg : Form
  {
    #region Consts
    public static readonly int[] Freqs = { 100, 200, 500, 1000, 1250, 2000, 2500, 5000, 7500, 10000, 15000, 20000, 40000, 50000, 
                                           80000, 100000, 200000 };

    public static readonly int[] FilterFreqs = { 100, 200, 500, 1000, 2000, 3000, 5000, 6000, 8000, 10000, 12000,
                                                 20000, 40000, 50000, 80000, 100000, 200000};
    public static readonly int[] Lengths = { 400, 410, 800, 820, 1600, 1640, 3200, 3280, 6400, 6560, 12800, 25600 };
    public static readonly int[] Averages = { 1, 2, 4, 8, 16 };
    #endregion

    #region Fields
    private bool _loaded;
    #endregion
    
    #region Constructors
    public EnvelopeDlg(int bandPassFreq, int bandOrder, bool allowCenter)
    {
      InitializeComponent();
      InitializeEventHandlers();
      BandPassFreq = bandPassFreq;
      BandOrder = bandOrder;
      AllowCenter = allowCenter;
    }

    private void InitializeEventHandlers()
    {
      labelBandFilterOrder.Click += (s, e) => numBandFilterOrder.Focus();
      cbBandPassFreq.TextChanged += (s, e) => numBandPassFreq.Focus();
      cbBandPassFreq.SelectedIndexChanged += (s, e) => SetBandPassFromBox();
      btOK.Click += (s, e) => CloseWithSave();  // Закрытие диалога с сохранением параметров
      btCancel.Click += (s, e) => Close();      // Закрытие диалога без сохранения
      // Закрытие диалога по нажатию Ctrl+Enter
      KeyUp += (s, e) =>
      {
        if (e.KeyCode == Keys.Enter && e.Modifiers == Keys.Control)
          CloseWithSave();
      };
    }
    #endregion

    #region Properties
    /// <summary> Частота полосового фильтра </summary>
    public int BandPassFreq { get; private set; }

    /// <summary> Порядок полосового фильтра </summary>
    public int BandOrder { get; private set; }

    /// <summary> Применение центрирования </summary>
    public bool AllowCenter { get; private set; }
    #endregion

    #region Methods
    /// <summary> Получение индекса в списке по размеру области </summary>
    private int GetArrayIdx(int[] array, int val)
    {
      for (var idx = 0; idx < array.Length; idx++)
        if (array[idx] >= val) return idx;
      return 0;
    }

    /// <summary> Подготовка полей спектра </summary>
    private void CreateFields()
    {
      foreach (var filterFreq in FilterFreqs)
        cbBandPassFreq.Items.Add(filterFreq.ToString());
    }

    private void SetBandPassFromBox()
    {
      if (_loaded && cbBandPassFreq.SelectedIndex != -1)
         numBandPassFreq.Value = FilterFreqs[cbBandPassFreq.SelectedIndex]; 
    }

    /// <summary> Закрытие диалога с сохранением параметров </summary>
    private void CloseWithSave()
    {
      BandPassFreq = (int)numBandPassFreq.Value;
      BandOrder = (int) numBandFilterOrder.Value;
      AllowCenter = chbCenter.Checked;
      DialogResult = DialogResult.OK;
      Close();
    }
    #endregion

    #region Event Handlers
    private void RoundedSpectrDlg_Load(object sender, EventArgs e)
    {
      CreateFields();
      cbBandPassFreq.SelectedIndex = GetArrayIdx(FilterFreqs, BandPassFreq);
      numBandPassFreq.Value = BandPassFreq == 0 ? FilterFreqs[0] : BandPassFreq;
      chbCenter.Checked = AllowCenter;
      _loaded = true;
    }
    #endregion
  }
}
