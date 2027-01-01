using System;
using System.Windows.Forms;
using DSP.DataService;

namespace DSP.Processors.Rounded
{
  /// <summary> Диалог настройки параметров расчета огибающей из маршрута </summary>
  internal partial class RoundedSpectrDlg : Form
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
    public RoundedSpectrDlg(int bandPassFreq, int bandOrder, bool allowCenter, bool allowLowFilter, int filterOrder, bool allowDecimate, bool allowZeroFill, bool allowHannWindow, SpectrInfo spectrInfo)
    {
      InitializeComponent();
      InitializeEventHandlers();
      BandPassFreq = bandPassFreq;
      BandOrder = bandOrder;
      AllowCenter = allowCenter;
      AllowLowFilter = allowLowFilter;
      FilterOrder = filterOrder;
      AllowDecimate = allowDecimate;
      AllowZeroFill = allowZeroFill;
      AllowHannWindow = allowHannWindow;
      SpectrInfo = spectrInfo;
    }

    private void InitializeEventHandlers()
    {
      chbLowFilter.CheckedChanged += (s, e) => { numOrder.Enabled = chbLowFilter.Checked; };
      EventHandler selectedIndexChanged = (s, e) => SetValueFromComboBox((ComboBox)s);
      labelBandFilterOrder.Click += (s, e) => numBandFilterOrder.Focus();
      labelFilterOrder.Click += (s, e) => numOrder.Focus();
      cbFreq.TextChanged += (s, e) => numFreq.Focus();
      cbLength.TextChanged += (s, e) => numLength.Focus();
      cbNumAverages.TextChanged += (s, e) => numNumAverages.Focus();
      cbBandPassFreq.TextChanged += (s, e) => numBandPassFreq.Focus();
      cbFreq.SelectedIndexChanged += selectedIndexChanged;
      cbLength.SelectedIndexChanged += selectedIndexChanged;
      cbNumAverages.SelectedIndexChanged += selectedIndexChanged;
      cbBandPassFreq.SelectedIndexChanged += selectedIndexChanged;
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

    /// <summary> Применение фильтра низких частот </summary>
    public bool AllowLowFilter { get; private set; }

    /// <summary> Порядок фильтра низких частот </summary>
    public int FilterOrder { get; private set; }

    /// <summary> Применение децимации </summary>
    public bool AllowDecimate { get; private set; }

    /// <summary> Применение дозаполнения сигнала нулями </summary>
    public bool AllowZeroFill { get; private set; }

    /// <summary> Применение окна Ханна </summary>
    public bool AllowHannWindow { get; private set; }

    /// <summary> Настройки вычисляемого спектра </summary>
    public SpectrInfo SpectrInfo { get; private set; }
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
      foreach (var freq in Freqs)
        cbFreq.Items.Add(freq.ToString());
      foreach (var filterFreq in FilterFreqs)
        cbBandPassFreq.Items.Add(filterFreq.ToString());
      foreach (var length in Lengths)
        cbLength.Items.Add(length.ToString());
      foreach (var numAverages in Averages)
        cbNumAverages.Items.Add(numAverages.ToString());
    }

    private void SetValueFromComboBox(ComboBox sender)
    {
      var act = sender == cbFreq
        ? (() => { numFreq.Value = Freqs[cbFreq.SelectedIndex]; })
        : sender == cbLength
          ? (() => { numLength.Value = Lengths[cbLength.SelectedIndex]; })
          : sender == cbNumAverages
            ? (() => { numNumAverages.Value = Averages[cbNumAverages.SelectedIndex]; })
            : new Action(() => { numBandPassFreq.Value = FilterFreqs[cbBandPassFreq.SelectedIndex]; });
      if (_loaded && sender.SelectedIndex != -1)
        act.Invoke();
    }

    /// <summary> Закрытие диалога с сохранением параметров </summary>
    private void CloseWithSave()
    {
      BandPassFreq = (int)numBandPassFreq.Value;
      BandOrder = (int) numBandFilterOrder.Value;
      AllowCenter = chbCenter.Checked;
      AllowLowFilter = chbLowFilter.Checked;
      FilterOrder = (int)numOrder.Value;
      AllowDecimate = chbDecimate.Checked;
      AllowZeroFill = chbZeroFill.Checked;
      AllowHannWindow = chbHannWindow.Checked;
      var upperFreq = (int)numFreq.Value;
      var length = (int)numLength.Value;
      var numAverages = (int)numNumAverages.Value;
      SpectrInfo = new SpectrInfo(upperFreq, length, numAverages);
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
      chbLowFilter.Checked = AllowLowFilter;
      numOrder.Value = FilterOrder;
      chbDecimate.Checked = AllowDecimate;
      chbZeroFill.Checked = AllowZeroFill;
      chbHannWindow.Checked = AllowHannWindow;
      if (SpectrInfo != null)
      {
        cbFreq.SelectedIndex = GetArrayIdx(Freqs, SpectrInfo.UpperFreq);
        cbLength.SelectedIndex = GetArrayIdx(Lengths, SpectrInfo.Length);
        cbNumAverages.SelectedIndex = GetArrayIdx(Averages, SpectrInfo.NumAverages);
        numFreq.Value = SpectrInfo.UpperFreq;
        numLength.Value = SpectrInfo.Length;
        numNumAverages.Value = SpectrInfo.NumAverages;
      }
      else
      {
        cbFreq.SelectedIndex = 0;
        cbLength.SelectedIndex = 0;
        cbNumAverages.SelectedIndex = 0;
        numFreq.Value = Freqs[0];
        numLength.Value = Lengths[0];
        numNumAverages.Value = Averages[0];
      }
      _loaded = true;
    }
    #endregion
  }
}
