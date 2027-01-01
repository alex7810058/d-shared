using System;
using System.Windows.Forms;

namespace DSP.Processors.Common
{
  /// <summary> Диалог настройки параметров фильтрации </summary>
  internal partial class FilterDlg : Form
  {
    #region Fields
    private bool _blocked;        // блокировка обновлений значений контролов
    #endregion

    #region Constructors
    public FilterDlg(FilterType filterType, FilterMode filterMode, int order,
      FilterBandMode filterBandMode, double lowFreq, double highFreq)
    {
      InitializeComponent();
      FillComboBoxes();
      InitializeEventHandlers();
      panelCenter.Location = panelBorder.Location;
      FilterType = filterType;
      FilterMode = filterMode;
      Order = order;
      FilterBandMode = filterBandMode;
      LowFreq = lowFreq;
      HighFreq = highFreq;
    }

    private void FillComboBoxes()
    {
      foreach (FilterType type in Enum.GetValues(typeof(FilterType)))
        cbFilterType.Items.Add(type.Caption());
      foreach (FilterMode mode in Enum.GetValues(typeof(FilterMode)))
        cbFilterMode.Items.Add(mode.Caption());
    }

    private void InitializeEventHandlers()
    {
      cbFilterMode.SelectedIndexChanged += (s, e) => { if (cbFilterMode.SelectedIndex != -1) UpdateUI(); };
      btCancel.Click += (s, e) => Close();      // Закрытие диалога без сохранения
      btOK.Click += (s, e) => CloseWithSave();  // Закрытие диалога с сохранением параметров
      // Обновление значений
      EventHandler valueChanged = (s, e) => { if (!_blocked) UpdateNums(); };
      numLowFreq.ValueChanged += valueChanged;
      numHighFreq.ValueChanged += valueChanged;
      numCenterFreq.ValueChanged += valueChanged;
      numBandWidth.ValueChanged += valueChanged;
      // Закрытие диалога по нажатию Ctrl+Enter
      KeyUp += (s, e) => { if (e.KeyCode == Keys.Enter && e.Modifiers == Keys.Control) CloseWithSave(); };
    }
    #endregion

    #region Properties
    /// <summary> Тип фильтра </summary>
    public FilterType FilterType { get; private set; }

    /// <summary> Режим фильтра </summary>
    public FilterMode FilterMode { get; private set; }

    /// <summary> Порядок фильтра </summary>
    public int Order { get; private set; }

    /// <summary> Метод задания полосы </summary>
    public FilterBandMode FilterBandMode { get; private set; }

    /// <summary> Нижняя частота </summary>
    public double LowFreq { get; private set; }
    
    /// <summary> Верхняя частота </summary>
    public double HighFreq { get; private set; }
    #endregion

    #region Methods
    /// <summary> Обновление значений в контролах </summary>
    private void UpdateNums()
    {
      _blocked = true;
      double arg1, arg2;
      switch ((FilterBandMode)cbFilterBandMode.SelectedIndex)
      {
        case FilterBandMode.Border:
          FilterBandModeExtensions.ToCenterMode((double)numLowFreq.Value, (double)numHighFreq.Value, out arg1, out arg2);
          numCenterFreq.Value = (decimal)arg1;
          numBandWidth.Value = (decimal)arg2;
          break;
        case FilterBandMode.Center:
          FilterBandModeExtensions.ToBorderMode((double)numCenterFreq.Value, (double)numBandWidth.Value, out arg1, out arg2);
          numLowFreq.Value = (decimal)arg1;
          numHighFreq.Value = (decimal)arg2;
          break;
      }
      _blocked = false;
    }

    /// <summary> Закрытие окна с сохранением параметров </summary>
    private void CloseWithSave()
    {
      FilterType = (FilterType)cbFilterType.SelectedIndex;
      FilterMode = (FilterMode)cbFilterMode.SelectedIndex;
      Order = (int)numOrder.Value;
      FilterBandMode = (FilterBandMode)cbFilterBandMode.SelectedIndex;
      LowFreq = (double)numLowFreq.Value;
      HighFreq = (double)numHighFreq.Value;
      DialogResult = DialogResult.OK;
      Close();
    }

// ReSharper disable once InconsistentNaming
    /// <summary> Обновление состояния контролов </summary>
    private void UpdateUI()
    {
      var selected = cbFilterMode.SelectedIndex;
      if (selected > 1)
        panelBandMode.Visible = true;
      else
      {
        cbFilterBandMode.SelectedIndex = (int)FilterBandMode.Border;
        panelBandMode.Visible = false;
      }
      numHighFreq.Enabled = selected != 1; // HighPass
      numLowFreq.Enabled = selected != 0; // LowPass
      panelBorder.Visible = cbFilterBandMode.SelectedIndex == (int)FilterBandMode.Border;
      panelCenter.Visible = cbFilterBandMode.SelectedIndex == (int)FilterBandMode.Center;
    }
    #endregion

    #region Event Handlers
    private void FilterDlg_Load(object sender, EventArgs e)
    {
      cbFilterType.SelectedIndex = (int)FilterType;
      cbFilterMode.SelectedIndex = (int)FilterMode;
      numOrder.Value = Order;
      cbFilterBandMode.SelectedIndex = (int)FilterBandMode;
      numLowFreq.Value = (decimal)LowFreq;
      numHighFreq.Value = (decimal)HighFreq;
      double centerFreq, bandWidth;
      FilterBandModeExtensions.ToCenterMode(LowFreq, HighFreq, out centerFreq, out bandWidth);
      numCenterFreq.Value = (decimal)centerFreq;
      numBandWidth.Value = (decimal)bandWidth;
      UpdateUI();
    }

    private void cbFilterMode_SelectedIndexChanged(object sender, EventArgs e)
    {
      UpdateNums();
      UpdateUI();
    }
    #endregion
  }
}
