using System;
using System.Windows.Forms;

namespace DSP.Processors.Common
{
  /// <summary> Диалог настройки параметров расчета спектра из маршрута </summary>
  internal partial class ModifySignalDlg : Form
  {
    #region Consts
    public static readonly int[] Freqs = { 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 40000, 50000, 
                                           80000, 100000, 200000 };
    public static readonly int[] Lengths = { 400, 410, 800, 820, 1600, 1640, 3200, 3280, 6400, 6560, 12800, 25600 }; 
    #endregion

    #region Fields
    private bool _loaded;
    #endregion

    #region Constructors
    public ModifySignalDlg(int freq, int length)
    {
      InitializeComponent();
      InitializeEventHandlers();
      Freq = freq;
      Length = length;
    }

    private void InitializeEventHandlers()
    {
      EventHandler selectedIndexChanged = (s, e) => SetValueFromComboBox((ComboBox)s);
      cbFreq.SelectedIndexChanged += selectedIndexChanged;
      cbLength.SelectedIndexChanged += selectedIndexChanged;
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
    /// <summary> Частота сигнала </summary>
    public int Freq { get; private set; }

    /// <summary> Длина сигнала </summary>
    public int Length { get; private set; }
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
      foreach (var length in Lengths)
        cbLength.Items.Add(length.ToString());
    }

    private void SetValueFromComboBox(ComboBox sender)
    {
      if (!_loaded || sender.SelectedIndex == -1) return;
      if (sender == cbFreq)
        numFreq.Value = Freqs[cbFreq.SelectedIndex];
      else
        numLength.Value = Lengths[cbLength.SelectedIndex];
    }

    /// <summary> Закрытие диалога с сохранением параметров </summary>
    private void CloseWithSave()
    {
      Freq = (int)numFreq.Value;
      Length = (int)numLength.Value;
      DialogResult = DialogResult.OK;
      Close();
    }
    #endregion

    #region Event Handlers
    private void OrdSpectrDlg_Load(object sender, EventArgs e)
    {
      CreateFields();
      cbFreq.SelectedIndex = GetArrayIdx(Freqs, Freq);
      cbLength.SelectedIndex = GetArrayIdx(Lengths, Length);
      numFreq.Value = Freq;
      numLength.Value = Length;
      _loaded = true;
    }
    #endregion
  }
}
