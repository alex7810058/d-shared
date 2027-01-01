using System;
using System.Windows.Forms;
using DSP.Calculation;
using DSP.DataService;
using DSP.DspService.Dsp;
using DSP.SupportServices;
using Unity;

namespace DSP.WinUI
{
  /// <summary> Главное окно программы </summary>
  public partial class MainForm : Form
  {
    #region Fields
    private readonly IUnityContainer _container;     // контейнер Unity
    private DspManager _dspManager;         // менеджер Dsp
    #endregion

    #region Constructors
    public MainForm()
    {
      _container = My.Container;
      InitializeComponent();
      InitializeEventHandlers();
    }

    private void InitializeEventHandlers()
    {
      btWorkConfig.Click += (s, e) => CreateWorkConfig(); // Открыть рабочие конфигурации
      btDspConfig.Click += (s, e) => CreateDspConfigForm(); // Открыть настройки сборок обработчиков
      btCalculation.Click += (s, e) => CreateCalcForm();  // Открыть окно расчета и визуализации
    }
    #endregion

    #region Methods
    /// <summary> Открыть рабочие конфигурации </summary>
    private void CreateWorkConfig()
    {
      var workConfig = _container.Resolve<WorkConfig>();
      workConfig.BringToFront();
      workConfig.Show();
    }

    /// <summary> Открыть окно расчетов </summary>
    private void CreateCalcForm()
    {
      var calcForm = _container.Resolve<CalculationForm>();
      calcForm.Loaded = false;
      calcForm.BringToFront();
      calcForm.Show();
    }

    /// <summary> Открыть окно настройки обработчиков </summary>
    private void CreateDspConfigForm()
    {
      var dspConfigForm = _container.Resolve<DspConfigForm>();
      dspConfigForm.BringToFront();
      dspConfigForm.Show();
    }

    /// <summary> Добавление акустики в список выбранных </summary>
    public void AddAcoustic(Acoustic acoustic)
    {
      var calcForm = _container.Resolve<CalculationForm>();
      calcForm.AddAcoustic(acoustic);
    }

    /// <summary> Удаление акустики из списка выбранных </summary>
    public void RemoveAcoustic(Acoustic acoustic)
    {
      var calcForm = _container.Resolve<CalculationForm>();
      calcForm.RemoveAcoustic(acoustic);
    }

    /// <summary> Очистка списка выбранных акустик </summary>
    public void ClearAcoustics()
    {
      var calcForm = _container.Resolve<CalculationForm>();
      calcForm.ClearAcoustics();
    }

    /// <summary> Clean up any resources being used. </summary>
    /// <param name="disposing">true if managed resources should be disposed; otherwise, false.</param>
    protected override void Dispose(bool disposing)
    {
      if (disposing)
        components?.Dispose();
      base.Dispose(disposing);
    }
    #endregion

    #region Event Handlers

    /// <summary> Загрузка окна </summary>
    protected override void OnLoad(EventArgs e)
    {
      base.OnLoad(e);
      Application.DoEvents();
      CreateWorkConfig();
      _dspManager = _container.Resolve<DspManager>();
    }

    protected override void OnFormClosed(FormClosedEventArgs e)
    {
      base.OnFormClosed(e);
      _dspManager.Save();
    }

    /// <summary> Реакция на нажатие клавиш </summary>
    protected override void OnKeyDown(KeyEventArgs e)
    {
      base.OnKeyDown(e);
      switch (e.KeyCode)
      {
      case Keys.F1: CreateWorkConfig(); break;
      case Keys.F2: CreateCalcForm(); break;
      case Keys.F3: CreateDspConfigForm(); break;
      }
    }

    #endregion
  }
}
