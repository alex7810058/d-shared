using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Windows.Forms;
using DSP.DataService;
using DSP.DspService;
using DSP.DspService.Dsp;
using DSP.Processors.Scalar;
using DSP.SupportServices;
using DSP.Visualizers;
using DSP.VisualService;
using FillType = DSP.VisualService.FillType;
using Unity;

// ReSharper disable LocalizableElement

namespace DSP.Calculation
{
  /// <summary> Основное окно обработки и визуализации </summary>
  public partial class CalculationForm : Form
  {
    #region Consts
    private const string VisualFolder = "Visualizers";
    private const string AnyDllRegEx = "*.dll";
    private const string AcsInfoCaption = "Информация об акустике";
    private const string UnitDefault = "-Агрегат-";
    private const string DateDefault = "-Дата-";
    private const string IntDefault = "0";
    private const string ScalarDefault = "0.00";
    private const string ExpValueCaption = "Мат.ожидание:";
    private const string DispersionCaption = "СКЗ:";
    private const string ArgumentCaption = "Аргумент:";
    private const string ValueCaption = "Значение:";
    private const int SplitterHeight = 8;
    #endregion
    
    #region Fields
    private static CalculationForm _instance;       // экземпляр окна
    private readonly ILogger _logger;               // журнал событий
    private readonly IDataService _dataService;
    private readonly IUnityContainer _container;     // контейнер Unity
    private readonly DspManager _dspManager;        // менеджер Dsp
    private readonly DspConfigForm _dspConfigForm;  // окно настройки Dsp
    private int _selSeriesIdx = -1;                 // последний выбор в списке акустик
    private ListViewItem _selectedDspItem;          // выбор в списке обработчиков
    private readonly Label[] _labelList;            // текстовые поля скалярных параметров 
    private bool _loaded;

    #endregion

    #region Events
    /// <summary> Закрытие окна </summary>
    public event EventHandler OnCalculationFormDisposing;
    #endregion

    #region Constructors
    public CalculationForm(Form mainForm, DspConfigForm dspConfigForm, DspManager dspManager,
      IDataService dataService, IUnityContainer container)
    {
      if (null == mainForm)
        throw new ArgumentNullException(nameof(mainForm));
      if (null == dspConfigForm)
        throw new ArgumentNullException(nameof(dspConfigForm));
      if (null == dspManager)
        throw new ArgumentNullException(nameof(dspManager));
      if (null == dataService)
        throw new ArgumentNullException(nameof(dataService));
      if (null == container)
        throw new ArgumentNullException(nameof(container));

      _instance = this;
      InitializeComponent();
      InitializeEventHandlers();
      InitializePanelSizes();
      TopLevel = false;
      MdiParent = mainForm;
      _dspConfigForm = dspConfigForm;
      _dspConfigForm.DspCollectionChanged += lvDsp_DspCollectionChanged;
      _dspManager = dspManager;
      _dataService = dataService;
      _container = container;
      _logger = new CalculationFormLogger();
      _labelList = new[]
      {
        labelExcessCaption, labelExcess,
        labelPeakFactorCaption, labelPeakFactor
      };
    }

    private void InitializeEventHandlers()
    {
      void OnAcsSeriesClick(object s, EventArgs e) => lvAcsSeries.Focus();
      void OnVisualizersClick(object s, EventArgs e) => lvVisualizers.Focus();
      void OnDspClick(object s, EventArgs e) => lvDsp.Focus();
      void OnActionsClick(object s, EventArgs e) => lvActions.Focus();
      void OnGotFocus(object s, EventArgs e) => listView_GotFocus((ListView) s);
      void OnStartDsp(object s, EventArgs e) => StartDsp();

      labelAcsSeriesTitle.Click += OnAcsSeriesClick;
      panelAcsSeriesTitle.Click += OnAcsSeriesClick;
      labelVisualizers.Click += OnVisualizersClick;
      panelVisualizersTitle.Click += OnVisualizersClick;
      labelDsp.Click += OnDspClick;
      panelDspTitle.Click += OnDspClick;
      labelActions.Click += OnActionsClick;
      panelActionsTitle.Click += OnActionsClick;

      lvAcsSeries.SelectedIndexChanged += (s, e) => SelectAcsSeries();
      lvAcsSeries.SizeChanged += (s, e) => colAcsSeries.Width = lvAcsSeries.Width;
      lvAcsSeries.GotFocus += lvAcsSeries_GotFocus;
      lvAcsSeries.LostFocus += lvAcsSeries_LostFocus;
      lvVisualizers.GotFocus += OnGotFocus;
      lvDsp.GotFocus += OnGotFocus;
      lvActions.GotFocus += OnGotFocus;
      tbComment.LostFocus += (s, e) => SaveComment();
      chartSignal.Scroll += ChartSignalZoom;
      chartSignal.Zoomed += ChartSignalZoom;
      chartSignal.UndoneZoom += ChartSignalZoom;
      btTxtExport.Click += (s, e) => ExportTo();
      btAcsSeriesInfo.Click += (s, e) => ShowAcsSeriesInfo();
      btRemoveAcsSeries.Click += (s, e) => RemoveAcsSeries(true);
      btRemoveAcsSeries.KeyUp += (s, e) => { if (e.KeyCode == Keys.Down) lvAcsSeries.Focus(); };
      lvDsp.DoubleClick += OnStartDsp;
      btStartDsp.Click += OnStartDsp;
      btConfigDspList.Click += (s, e) => ConfigureDsp();
      lvActions.DoubleClick += (s, e) => SetupProcessor();
      btProcSettings.Click += (s, e) => SetupFirstProcessor();
      btCancelActions.Click += (s, e) => SelectAcsSeries();
      btOpenFromAcsTypes.Click += (s, e) => OpenVisualizersByAcsTypes();
    }

    private void InitializePanelSizes()
    {
      scMain.Panel1MinSize = 250;
      scMain.Panel2MinSize = 255;
      scAcsSeries.Panel1MinSize = 190;
      scVisualizers.Panel1MinSize = 50;
      scVisualizers.Panel2MinSize = 150;
      scDsp.Panel1MinSize = 100;
      scDsp.Panel2MinSize = 50;
      scMain.Panel1.TabIndex = 1;
      scMain.Panel2.TabIndex = 0;
    }
    #endregion

    #region Properties

    protected override void OnActivated(EventArgs e)
    {
      base.OnActivated(e);
      _selSeriesIdx = Math.Min(_selSeriesIdx, lvAcsSeries.Items.Count - 1);
      Loaded = true;
    }

    /// <summary>
    /// признак завершения загрузки
    /// </summary>
    public bool Loaded
    {
      get { return _loaded; }
      set {
        _loaded = value;
        foreach (var visForm in VisForms)
          visForm.Loaded = value;
      }
    }

    private void ChartSignalZoom(object sender, EventArgs e)
    {
      var series = SelectedSeries.FirstOrDefault();
      if (null == series) return;
      GraphicHelper.Zoom(series.XValues, series.YValues, chartSignal);
    }


    /// <summary> Путь к директории с визуализаторами </summary>
    public string VisualPath
    {
      get
      {
        var parentAssembly = Assembly.GetEntryAssembly() ?? Assembly.GetCallingAssembly();
        var dirName = Path.GetDirectoryName(parentAssembly.Location) ?? AppDomain.CurrentDomain.BaseDirectory;
        return Path.Combine(dirName, VisualFolder);
      }
    }
    #endregion

    #region Methods
    private void InLoadMode(Action action)
    {
      Loaded = false;
      action.Invoke();
      Loaded = true;
    }

    /// <summary> Очистка строки событий </summary>
    private void ClearLogger()
    {
      tbLogger.Text = string.Empty;
      toolTip.SetToolTip(tbLogger, null);
    }

    /// <summary> Загрузка списка иконок сборок </summary>
    private void FillImageList()
    {
      for (var idx = 0; idx < IconHelper.ImageCount; idx++)
        imgProcessors.Images.Add(IconHelper.GetImageAt(idx));
    }

    /// <summary> Загрузка визуализаторов </summary>
    private void FindVisualizers()
    {
      var files = Directory.GetFiles(VisualPath, AnyDllRegEx);
      foreach (var file in files)
        try
        {
          var assembly = Assembly.LoadFile(file);
          foreach (var type in assembly.GetExportedTypes())
          {
            if (!type.IsClass || type.IsAbstract || !typeof(VisualizerBase).IsAssignableFrom(type)) continue;
            _container.RegisterType(typeof(VisualizerBase), type, type.Name);
            var visualizer = _container.Resolve<VisualizerBase>(type.Name);
            if (lvVisualizers.Items.ContainsKey(visualizer.VName)) continue;
            AddVisualizer(visualizer);
          }
        }
        catch (Exception ex)
        {
          _logger.WriteError(ex.Message, "Ошибка загрузки визуализатора");
        }
      lvVisualizers.ItemChecked += lvVisualizers_ItemChecked;
    }
    
    /// <summary> Добавление визуализатора </summary>
    private void AddVisualizer(VisualizerBase visualizer)
    {
      var name = visualizer.VName;
      imgVisualizers.Images.Add(name, visualizer.Picture);
      visualizer.VisForm.ChartCursorChanged += visualizer_OnSetupCursor;
      visualizer.VisForm.TabFocusChanged += visualizer_OnTabFocusChanged;
      visualizer.OnCloseVisualizer += visualizer_OnCloseVisualizer;
      var lvItem = new ListViewItem
      {
        Name = name,
        Text = name,
        ToolTipText = name,
        ImageIndex = imgVisualizers.Images.IndexOfKey(name),
        Checked = false,
        Tag = visualizer
      };
      lvVisualizers.Items.Add(lvItem);
    }

    /// <summary> Заполнение списка Dsp </summary>
    private void FillDspList()
    {
      lvDsp.SelectedItems.Clear();
      lvDsp.Items.Clear();
      ClearActionsList();
      foreach (var dsp in _dspManager.DspList)
      {
        var name = dsp.DspName;
        lvDsp.Items.Add(new ListViewItem {
          Name = name, 
          Text = name, 
          ToolTipText = name, 
          ImageIndex = dsp.ImageIndex,
          Tag = dsp
        });
      }
    }

    /// <summary> Обновление только что выбранного визуализатора </summary>
    private void ShowVisualizer(VisualizerBase visualizer)
    {
      var panel = visualizer.MainPanel;
      if (visualizer.Started)
      {
        var form = (Form)visualizer.VisForm;
        if (form.Controls.Contains(panel)) // если открыто в окне - выведем его на первый план
          form.Select();
      }
      else // первая загрузка
      {
        panelViews.SuspendLayout();
        var splitter = new Splitter
        {
          Dock = DockStyle.Top,
          Height = SplitterHeight,
          BackColor = SystemColors.Control,
          BorderStyle = BorderStyle.Fixed3D,
          MinSize = VisualizerForm.HeaderHeight,
          MinExtra = 0
        };
        panelViews.Controls.Add(splitter);
        panel.Dock = DockStyle.Top;
        panel.Tag = visualizer;
        panelViews.Controls.Add(panel);
        visualizer.Started = true;
        ResizeVisualizers();
        panelViews.ResumeLayout(true);
      }
      ClearLogger();
      visualizer.Start(CheckedSeries);
    }

    /// <summary> Растягивание визуализаторов на все свободное пространство </summary>
    private void ResizeVisualizers()
    {
      var controlList = panelViews.Controls.Cast<Control>()
          .Where(item => !(item is Splitter)).ToList();
      var notMinimized = controlList.Where(control => !((VisualizerBase)control.Tag).VisForm.Minimized).ToList();
      var controlCount = controlList.Count;
      const int elementHeight = VisualizerForm.HeaderHeight + SplitterHeight;
      var notMinimizedCount = notMinimized.Count;
      if (notMinimizedCount == 0) return;
      var panelTop = (panelViews.Height - controlCount * elementHeight) / notMinimizedCount + elementHeight - 10;
      foreach (var control in notMinimized)
        control.Height = panelTop;
    }

    /// <summary> Закрытие визуализатора </summary>
    private void RemoveVisualizer(IVisualizer visualizer)
    {
      var panelMain = visualizer.MainPanel;
      var idx = panelViews.Controls.IndexOf(panelMain) - 1;
      if (idx < 0) return;
      panelViews.SuspendLayout();
      panelViews.Controls.Remove(panelMain);
      panelViews.Controls.RemoveAt(idx);
      InLoadMode(() => {lvVisualizers.Items[visualizer.VName].Checked = false;});
      ResizeVisualizers();
      var count = panelViews.Controls.Count;
      if (count > 0) {
        idx = Math.Min(++idx, count - 1);
        ((VisualizerBase) panelViews.Controls[idx].Tag).Chart.Focus();
      }
      else
        lvVisualizers.Focus();
      panelViews.ResumeLayout(true);
    }

    /// <summary> Обновление визуализаторов </summary>
    private void RefreshVisualizers()
    {
      try {
        var series = CheckedSeries.ToArray();
        var visualizers = panelViews.Controls.Cast<Control>()
          .Select(ctrl => ctrl.Tag)
          .OfType<IVisualizer>();
        foreach (var v in visualizers)
          v.Start(series);
      }
      catch (Exception ex)
      {
        _logger.WriteMessage(ex.Message, EventLogEntryType.Error);
      }
    }

    private void FocusOnVisualizer()
    {
      if (panelViews.Controls.Count > 1)
        ((VisualizerBase)panelViews.Controls[1].Tag).Chart.Focus();
    }

    /// <summary> Список отмеченных акустических серий </summary>
    private IEnumerable<AcsSeries> CheckedSeries =>
      lvAcsSeries.Items.Cast<ListViewItem>()
        .Where(item => item.Checked)
        .Select(item => (AcsSeries)item.Tag).ToList();

    private IEnumerable<AcsSeries> SelectedSeries =>
      lvAcsSeries.SelectedItems.Cast<ListViewItem>().Select(s => (AcsSeries) s.Tag);

    /// <summary> Обновление при выборе акустики </summary>
    private void SelectAcsSeries()
    {
      if (!Loaded) return;
      ClearLogger();
      if (_selSeriesIdx > -1)
        lvAcsSeries.Items[_selSeriesIdx].ImageIndex = -1;
      if (lvAcsSeries.SelectedIndices.Count == 0)
      {
        _selSeriesIdx = -1;
        ClearParametersPanel();
        ClearActionsList();
        FillActionsList();
      }
      else {
        _selSeriesIdx = lvAcsSeries.SelectedIndices[0];
        if (_selSeriesIdx >= 0) {
          var item = lvAcsSeries.Items[_selSeriesIdx];
          item.ImageIndex = 0;
          item.Focused = true;
        }
        ClearActionsList();
        FillActionsList();
        RefreshParametersPanel();
      }
    }

    /// <summary> Рисование акустической серии </summary>
    private void DrawAcsSeries(AcsSeries acsSeries)
    {
      GraphicHelper.DrawResult(chartSignal, acsSeries.XValues, acsSeries.YValues, Color.Blue, 1, FillType.None, true);
    }

    /// <summary> Добавление комментария </summary>
    private void SaveComment()
    {
      if (lvAcsSeries.SelectedIndices.Count == 0) return;
      var lvItem = lvAcsSeries.SelectedItems[0];
      var acsSeries = (AcsSeries) lvItem.Tag;
      acsSeries.Comment = tbComment.Text;
      lvItem.ToolTipText = acsSeries.DspToolTip();
      RefreshVisualizers();
    }

    /// <summary> Определение статуса галочки Отметить все </summary>
    private void SetCheckedAllStatus()
    {
      InLoadMode(() => { chbCheckedAll.Checked = lvAcsSeries.Items.Cast<ListViewItem>().All(item => item.Checked); });
    }

    /// <summary> Добавление акустики в список </summary>
    public void AddAcoustic(Acoustic acoustic)
    {
      var item = FindItem(acoustic);
      if (null == item) {
        var acsSeries = new AcsSeries(acoustic);
        var caption = acsSeries.DspCaption();
        var toolTipText = acsSeries.DspToolTip();
        lvAcsSeries.Items.Add(new ListViewItem
          {Name = caption, Text = caption, ToolTipText = toolTipText, Tag = acsSeries});
        SetCheckedAllStatus();
      }
    }

    /// <summary>
    /// Удаление акустики из списка
    /// </summary>
    /// <param name="acoustic"></param>
    public void RemoveAcoustic(Acoustic acoustic)
    {
      var item = FindItem(acoustic);
      if (null != item)
        InLoadMode(() => lvAcsSeries.Items.Remove(item));
    }

    /// <summary>
    /// Очистка списка акустик
    /// </summary>
    public void ClearAcoustics()
    {
      RemoveAcsSeries(false);
    }

    private ListViewItem FindItem(Acoustic a)
    {
      return null == a 
        ? null 
        : lvAcsSeries.Items.Cast<ListViewItem>().FirstOrDefault(item => ((AcsSeries) item.Tag).AcsId == a.AcsId);
    }

    /// <summary> Удаление серий из списка </summary>
    /// <param name="selOnly">Только отмеченные</param>
    private void RemoveAcsSeries(bool selOnly)
    {
      _selSeriesIdx = -1;
      InLoadMode(() => {
        if (selOnly)
          foreach (var item in lvAcsSeries.SelectedItems.Cast<ListViewItem>())
            lvAcsSeries.Items.Remove(item);
        else
          lvAcsSeries.Items.Clear();
        lvAcsSeries.SelectedItems.Clear();
      });
      _selSeriesIdx = -1;
      SelectAcsSeries();
      ClearParametersPanel();
      RefreshVisualizers();
      SetCheckedAllStatus();
    }

    /// <summary> Обновление значений в панели параметров акустики </summary>
    private void RefreshParametersPanel()
    {
      var series = SelectedSeries.FirstOrDefault();
      if (null == series) return;
      labelUnit.Text = series.UnitId;
      labelDate.Text = series.Time.ToString(CultureInfo.CurrentCulture);
      labelLength.Text = series.YValues.Length.ToString();
      labelNumAvg.Text = series.NumAvg.ToString();
      tbComment.Text = series.Comment;
      switch (series.Type)
      {
        case AcsType.Signal:
          labelExpValueCaption.Text = ExpValueCaption;
          labelRmsCaption.Text = DispersionCaption;
          //математические вычисления (математическое ожидание, дисперсия, эксцесс, асимметрия)
          var scalar = new CalcScalar(new DataDictionary { {CalcScalar.OrderParameter, 0} }, _logger);
          scalar.Start(series);
          labelExpectedValue.Text = scalar.ExpectedValue.ToString("F3");
          labelRms.Text = scalar.Rms.ToString("F2");
          labelExcess.Text = scalar.Excess.ToString("F0");
          labelPeakFactor.Text = scalar.PeakFactor.ToString("F1");
          break;
        case AcsType.Spectr:
          break;
        case AcsType.Scalar:
          labelExpValueCaption.Text = ArgumentCaption;
          labelExpectedValue.Text = series.YPhaseValues[0].ToString("G5");
          labelRmsCaption.Text = ValueCaption;
          labelRms.Text = series.YValues[0].ToString("G5");
          break;
      }
      SetLabelsVisible(series.Type);
      DrawAcsSeries(series);
    }

    private void SetLabelsVisible(AcsType type = AcsType.Signal)
    {
      var visible = type != AcsType.Spectr;
      labelExpValueCaption.Visible = visible;
      labelExpectedValue.Visible = visible;
      labelRmsCaption.Visible = visible;
      labelRms.Visible = visible;
      visible = type == AcsType.Signal;
      foreach (var label in _labelList)
        label.Visible = visible;
    }

    private void ExportTo()
    {
      if (lvAcsSeries.SelectedIndices.Count == 0) return;
      var rez = MessageBox.Show(this, "Сохранить акустик в ДИЭС?\n\n Yes - сохранить в ДИЭС.\n No - сохранить в файл.\n Cansel - отмена.", 
        "Сохранение", MessageBoxButtons.YesNoCancel, MessageBoxIcon.Question);
      switch(rez)
      {
        case DialogResult.Yes:
          ExportToDies();
          break;
        case DialogResult.No:
          ExportToTxt();
          break;
      }
    }

    /// <summary> Экспорт акустики в текстовый файл </summary>
    private void ExportToTxt()
    {
      if (lvAcsSeries.SelectedIndices.Count == 0) return;
      var series = (AcsSeries)lvAcsSeries.SelectedItems[0].Tag;
      var dlg = new SaveFileDialog {
        Filter = @"Текстовый документ (*.txt)|", 
        FileName = series.FileName()
      };
      if (dlg.ShowDialog() != DialogResult.OK) return;
      File.WriteAllText(dlg.FileName, string.Join("\r\n", series.YValues.Select(y => y.ToString("g15")).ToArray()));
    }

    /// <summary> Экспорт акустики в ДИЭС </summary>
    private void ExportToDies()
    {
      if (lvAcsSeries.SelectedIndices.Count == 0) return;
      var series = (AcsSeries)lvAcsSeries.SelectedItems[0].Tag;
      var acs = series.GetAcoustic();
      acs.Comment = "Рассчитано в DiesSP. "+ lvAcsSeries.SelectedItems[0].Text;
      try {
        _dataService.InsertAcoustic(acs);
      }
      catch (Exception ex) {
        _logger.WriteError(ex.Message, "Сохранение в БД ДИЭС");
      }
    }

    /// <summary> Всплывающее окно информации об акустике </summary>
    private void ShowAcsSeriesInfo()
    {
      if (lvAcsSeries.SelectedIndices.Count == 0) return;
      MessageBox.Show(((AcsSeries)lvAcsSeries.SelectedItems[0].Tag).Information(),
        AcsInfoCaption, MessageBoxButtons.OK, MessageBoxIcon.Information);
    }

    /// <summary> Очистка значений в панели параметров акустики </summary>
    private void ClearParametersPanel()
    {
      chartSignal.Series.Clear();
      labelUnit.Text = UnitDefault;
      labelDate.Text = DateDefault;
      labelLength.Text = IntDefault;
      labelNumAvg.Text = IntDefault;
      tbComment.Text = string.Empty;
      labelExpValueCaption.Text = ExpValueCaption;
      labelRmsCaption.Text = DispersionCaption;
      SetLabelsVisible();
      labelExpectedValue.Text = ScalarDefault;
      labelRms.Text = ScalarDefault;
      labelPeakFactor.Text = ScalarDefault;
      labelExcess.Text = ScalarDefault;
    }
    
    /// <summary> Открыть типовые визуализаторы для отмеченных акустик </summary>
    private void OpenVisualizersByAcsTypes()
    {
      var seriesList = lvAcsSeries.Items.Cast<ListViewItem>()
        .Where(item => item.Checked).Select(item => (AcsSeries)item.Tag).ToList();
      if (seriesList.Any(s => s.Type == AcsType.Signal))
      {
        foreach (var visItem in lvVisualizers.Items.Cast<ListViewItem>()
            .Where(lvItem => ((VisualizerBase)lvItem.Tag).VName == SignalsVisualizer.VsName))
          visItem.Checked = true;
      }
      if (seriesList.All(s => s.Type != AcsType.Spectr)) return;
      foreach (var visItem in lvVisualizers.Items.Cast<ListViewItem>()
          .Where(lvItem => ((VisualizerBase)lvItem.Tag).VName == SpectrsVisualizer.VsName
                            || ((VisualizerBase)lvItem.Tag).VName == PhaseDiffVisualizer.VsName))
        visItem.Checked = true;
    }

    /// <summary> Открыть окно настройки Dsp </summary>
    private void ConfigureDsp()
    {
      var dlg = _container.Resolve<DspConfigForm>();
      dlg.SelectDsp(SelectedDsp);
      dlg.BringToFront();
      dlg.Show();
    }

    private Dsp SelectedDsp
    {
      get { return lvDsp.SelectedItems.Count > 0 ? (Dsp)lvDsp.SelectedItems[0].Tag : null; }
    }

    /// <summary> Запуск обработки Dsp </summary>
    private void StartDsp()
    {
      var dsp = SelectedDsp;
      var selSeries = SelectedSeries.ToList();
      if (null == dsp || 0 == selSeries.Count) return;
      ClearLogger();
      if (dsp.DspType == DspType.Full)
      {
        StartDsp2();
        return;
      }
      foreach (var series in selSeries.Select(s => s.Copy()))
      {
        if (!dsp.Start(series)) continue;
        var caption = series.DspCaption();
        var toolTipText = series.DspToolTip();
        lvAcsSeries.Items.Add(new ListViewItem
        {
          Name = caption,
          Text = caption,
          ToolTipText = toolTipText,
          Tag = series
        });
      }
      UpdateActionList(dsp);
      // как предпросмотр для повторного запуска
      AddActionList(dsp);
      RefreshParametersPanel();
    }

    /// <summary> Запуск обработки Dsp </summary>
    private void StartDsp2()
    {
      
      var dsp = SelectedDsp;
      if (null == dsp || !SelectedSeries.Any()) return;
      ClearLogger();
      var series = CheckedSeries.Select(s => s.Copy()).ToList();
      if (!dsp.Start(series)) 
        return;
      foreach (var s in series)
      {
        var caption = s.DspCaption();
        var toolTipText = s.DspToolTip();
        lvAcsSeries.Items.Add(new ListViewItem
        {
          Name = caption,
          Text = caption,
          ToolTipText = toolTipText,
          Tag = s
        });
      }
      UpdateActionList(dsp);
      // как предпросмотр для повторного запуска
      AddActionList(dsp);
      RefreshParametersPanel();
    }

    private void ClearActionsList()
    {
      lvActions.Items.Clear();
      if (lvAcsSeries.SelectedIndices.Count == 0) return;
      foreach (var descr in ((AcsSeries)lvAcsSeries.SelectedItems[0].Tag).History.Select(i => i.Descr))
        lvActions.Items.Add(new ListViewItem { Name = descr, Text = descr, ToolTipText = descr, ImageIndex = 1 });
    }

    /// <summary> Заполнение списка проводимых обработок </summary>
    private void FillActionsList()
    {
      ClearLogger();
      // удаление непроведенных обработок
      for (var i = lvActions.Items.Count - 1; i >= 0; i--)
      {
        if (lvActions.Items[i].ImageIndex != 1)
          lvActions.Items.RemoveAt(i);
      }
      AddActionList(SelectedDsp);
    }

    /// <summary> Добавление проводимых в выбранной сборке обработок в список </summary>
    private void AddActionList(Dsp dsp)
    {
      if (null == dsp) return;
      foreach (var proc in dsp.Processors)
      {
        var descr = proc.Description;
        lvActions.Items.Add(new ListViewItem {Name = descr, Text = descr, ToolTipText = descr, Tag = proc});
      }
    }

    /// <summary> Настроить первый настраиваемый обработчик из списка </summary>
    private void SetupFirstProcessor()
    {
      if (lvActions.SelectedIndices.Count == 0) {
        var item = lvActions.Items
          .Cast<ListViewItem>()
          .FirstOrDefault(lvi => lvi.ImageIndex == -1 && ((ProcProxy)lvi.Tag).HasParametersDialog);
        if (null != item)
          item.Selected = true;
      }
      SetupProcessor();
    }

    /// <summary> Настройка обработчика </summary>
    private void SetupProcessor()
    {
      if (lvActions.SelectedIndices.Count == 0) return;
      var selected = lvActions.SelectedItems[0];
      if (selected.ImageIndex != -1) return;
      var proc = (ProcProxy)selected.Tag;
      proc.ShowParametersDialog();
      selected.Text = proc.Description;
      selected.ToolTipText = proc.Description;
    }

    /// <summary> Расстановка символов успешно и неуспешно проведенных обработок </summary>
    private void UpdateActionList(Dsp dsp)
    {
      var actionsList = dsp.ActionsList;
      var actIdx = 0;
      foreach (var item in lvActions.Items.Cast<ListViewItem>().Where(item => item.ImageIndex != 1))
      {
        if (actionsList.Count > actIdx && item.Text == actionsList[actIdx])
          item.ImageIndex = 1;
        else
        {
          item.ImageIndex = 0;
          item.ToolTipText = tbLogger.Text;
        }
        actIdx++;
      }
    }

    /// <summary> Clean up any resources being used. </summary>
    /// <param name="disposing">true if managed resources should be disposed; otherwise, false.</param>
    protected override void Dispose(bool disposing)
    {
      OnCalculationFormDisposing?.Invoke(null, new EventArgs());
      _dspConfigForm.DspCollectionChanged -= lvDsp_DspCollectionChanged;
      foreach (var visualizer in Visuals)
      {
        visualizer.VisForm.ChartCursorChanged -= visualizer_OnSetupCursor;
        visualizer.VisForm.TabFocusChanged -= visualizer_OnTabFocusChanged;
        visualizer.OnCloseVisualizer -= visualizer_OnCloseVisualizer;
      }
      if (disposing)
        components?.Dispose();
      base.Dispose(disposing);
      _instance = null;
    }
    #endregion

    #region Event Handlers

    protected override void OnFormClosing(FormClosingEventArgs e)
    {
      base.OnFormClosing(e);
      if (e.CloseReason == CloseReason.UserClosing) {
        Visible = Loaded = false;
        e.Cancel = true;
      }
      else {
        foreach (var form in VisForms)
          form.Close();
      }
    }

    private IEnumerable<VisualizerBase> Visuals =>
      lvVisualizers.Items.Cast<ListViewItem>().Select(item => (VisualizerBase) item.Tag);

    private IEnumerable<VisualizerBase> CheckedVisuals =>
      lvVisualizers.Items.Cast<ListViewItem>()
        .Where(item => item.Checked)
        .Select(item => (VisualizerBase) item.Tag);

    private IEnumerable<VisualizerForm> VisForms => Visuals.Select(v => v.VisForm);

    private IEnumerable<VisualizerForm> CheckedVisForms => CheckedVisuals.Select(v => v.VisForm);

    /// <summary> Загрузка формы </summary>
    protected override void OnLoad(EventArgs e)
    {
      base.OnLoad(e);
      _dspManager.FullLoad();
      FindVisualizers();
      FillDspList();
      
      FillImageList();
      Loaded = true;
    }

    private void listView_GotFocus(ListView sender)
    {
      if (sender.SelectedItems.Count == 0 && sender.Items.Count > 0)
        sender.Items[0].Selected = true;
    }
    /// <summary> Добавление отметки к серии </summary>
    private void lvAcsSeries_ItemChecked(object sender, ItemCheckedEventArgs e)
    {
      if (!Loaded) return;
      if (e.Item.Selected &&
          lvAcsSeries.SelectedItems.Cast<ListViewItem>().Any(item => item.Checked != e.Item.Checked)) return;
      RefreshVisualizers();   // среди группы выделенных срабатывает только на последней отметке
      SetCheckedAllStatus();
    }

    private void lvAcsSeries_GotFocus(object s, EventArgs e)
    {
      foreach (var lvItem in lvAcsSeries.Items.Cast<ListViewItem>().Where(i => i.BackColor != SystemColors.Info))
        lvItem.BackColor = SystemColors.Info;
      if (lvAcsSeries.SelectedItems.Count == 0 && lvAcsSeries.Items.Count > 0)
        lvAcsSeries.Items[0].Selected = true;
    }

    private void lvAcsSeries_LostFocus(object sender, EventArgs e)
    {
      foreach (ListViewItem lvItem in lvAcsSeries.SelectedItems)
        lvItem.BackColor = SystemColors.InactiveCaption;
    }

    private void tbComment_KeyDown(object sender, KeyEventArgs e)
    {
      if (e.KeyCode != Keys.Enter) return;
      SaveComment();
    }

    /// <summary> Галочка Отметить все </summary>
    private void chbCheckAll_CheckedChanged(object sender, EventArgs e)
    {
      if (!Loaded) return;
      InLoadMode(() =>
      {
        var allChecked = chbCheckedAll.Checked;
        foreach (ListViewItem item in lvAcsSeries.Items)
          item.Checked = allChecked;
      });
      RefreshVisualizers();
    }

    /// <summary> Переключение между режимами панели параметров </summary>
    private void btParameters_Click(object sender, EventArgs e)
    {
      chartSignal.Visible = !chartSignal.Visible;
      panelScalar.Visible = !panelScalar.Visible;
    }

    /// <summary> Правильный фокус в списке визуализаторов </summary>
    private void lvVisualizers_SelectedIndexChanged(object sender, EventArgs e)
    {
      if (lvVisualizers.SelectedItems.Count == 0) return;
      lvVisualizers.SelectedItems[0].Focused = true;
    }

    /// <summary> Установка отметки в списке визуализаторов </summary>
    private void lvVisualizers_ItemChecked(object sender, ItemCheckedEventArgs e)
    {
      if (!Loaded) return;
      var visualizer = (VisualizerBase)e.Item.Tag;
      if (e.Item.Checked)
        ShowVisualizer(visualizer);
      else
        visualizer.VisForm.OnPanelClosed();
      lvVisualizers.Focus();
    }

    /// <summary> Закрыть все визуализаторы </summary>
    private void btCloseAllVisualizers_Click(object sender, EventArgs e)
    {
      foreach (ListViewItem lvItem in lvVisualizers.Items)
        lvItem.Checked = false;
    }

    /// <summary> Выбор обработчика из списка </summary>
    private void lvDsp_SelectedIndexChanged(object sender, EventArgs e)
    {
      if (_selectedDspItem != null) {
        _selectedDspItem.BackColor = SystemColors.Info;
      }
      if (lvDsp.SelectedIndices.Count == 0) {
        _selectedDspItem = null;
        FillActionsList();
      }
      else {
        _selectedDspItem = lvDsp.SelectedItems[0];
        _selectedDspItem.BackColor = SystemColors.InactiveCaption;
        FillActionsList();
      }
    }

    /// <summary> Изменение списка обработчика в окне настройки </summary>
    private void lvDsp_DspCollectionChanged(object sender, EventArgs e)
    {
      FillDspList();
    }

    /// <summary> Нажатие клавиш клавиатуры с фокусом на визуализаторе </summary>
    private void visualizer_OnTabFocusChanged(object sender, KeyEventArgs e)
    {
      var source = (VisualizerForm)sender;
      var srcIdx = panelViews.Controls.IndexOf(source.MainPanel);
      var count = panelViews.Controls.Count;
      var idx = -1;
      switch (e.KeyCode)
      {
        case Keys.NumPad9: case Keys.PageUp: idx = srcIdx + 2; break;
        case Keys.NumPad3: case Keys.PageDown: idx = srcIdx - 2; break;
        case Keys.NumPad7: case Keys.Home: idx = count - 1; break;
        case Keys.NumPad1: case Keys.End: idx = 1; break;
        case Keys.Add: lvVisualizers.Focus(); break;
      }
      if (idx > -1 && idx < count)
        ((VisualizerBase) panelViews.Controls[idx].Tag).Chart.Focus();
    }

    /// <summary> Синхронное перемещение курсора визуализатора в разных формах</summary>
    private void visualizer_OnSetupCursor(object sender, CursorEventArgs e)
    {
      var source = (VisualizerForm)sender;
      if (source.UnitType == UnitType.None) return;
      // установка курсора в других формах, исключая источник
      foreach (var visualizerForm in CheckedVisForms
          .Where(vf => vf.UnitType == source.UnitType && vf != source))
        visualizerForm.SetCursor(e.PointType, false, e.XValue);
    }

    /// <summary> Закрытие визуализатора </summary>
    private void visualizer_OnCloseVisualizer(object sender, EventArgs e)
    {
      RemoveVisualizer((VisualizerBase)sender);
    }

    #region KeyDown & KeyUp Events
    /// <summary> Нажатие клавиш клавиатуры в списке акустических серий </summary>
    private void lvAcsSeries_KeyDown(object sender, KeyEventArgs e)
    {
      switch (e.Modifiers)
      {
        case Keys.Alt:
          e.Handled = true;
          if (e.KeyCode == Keys.Enter) ShowAcsSeriesInfo();
          break;
        case Keys.Control:
          e.Handled = true;
          switch (e.KeyCode)
          {
            case Keys.A:
              foreach (ListViewItem item in lvAcsSeries.Items)
                item.Selected = true;
              break;
            case Keys.Left: FocusOnVisualizer(); break;
            case Keys.Down: lvVisualizers.Focus(); break;
            case Keys.Enter: StartDsp(); break;
          }
          break;
        default:
          switch (e.KeyCode)
          {
            case Keys.Back: SelectAcsSeries(); break;
            case Keys.Delete: RemoveAcsSeries(true); break;
            case Keys.Enter: OpenVisualizersByAcsTypes(); break;
          }
          break;
      }
    }

    /// <summary> Нажатие клавиш клавиатуры в списке визуализаторов </summary>
    private void lvVisualizers_KeyDown(object sender, KeyEventArgs e)
    {
      switch (e.Modifiers)
      {
        case Keys.Control:
          e.Handled = true;
          switch (e.KeyCode)
          {
            case Keys.A:
              foreach (ListViewItem item in lvVisualizers.Items)
                item.Selected = true;
              break;
            case Keys.Left: FocusOnVisualizer(); break;
            case Keys.Up: lvAcsSeries.Focus(); break;
            case Keys.Down: lvDsp.Focus(); break;
          }
          break;
      }
    }

    /// <summary> Нажатие клавиш клавиатуры в списке обработки </summary>
    private void lvDsp_KeyDown(object sender, KeyEventArgs e)
    {
      switch (e.Modifiers)
      {
        case Keys.Alt:
          e.Handled = true;
          if (e.KeyCode == Keys.Enter) ConfigureDsp();
          break;
        case Keys.Control:
          e.Handled = true;
          switch (e.KeyCode)
          {
            case Keys.Left: FocusOnVisualizer(); break;
            case Keys.Up: lvVisualizers.Focus(); break;
            case Keys.Down: lvActions.Focus(); break;
          }
          break;
        default:
          switch (e.KeyCode)
          {
            case Keys.Space:
            case Keys.Enter: StartDsp(); break;
          }
          break;
      }
    }

    /// <summary> Нажатие клавиш клавиатуры на списке состояния </summary>
    private void lvActions_KeyDown(object sender, KeyEventArgs e)
    {
      switch (e.Modifiers)
      {
        case Keys.Alt:
          e.Handled = true;
          if (e.KeyCode == Keys.Enter) SetupProcessor();
          break;
        case Keys.Control:
          e.Handled = true;
          switch (e.KeyCode)
          {
            case Keys.Left: FocusOnVisualizer(); break;
            case Keys.Up: lvDsp.Focus(); break;
          }
          break;
        default:
          switch (e.KeyCode)
          {
            case Keys.Back:
            case Keys.Delete: SelectAcsSeries(); break; // возврат к исходным акустикам
            case Keys.Space:
            case Keys.Enter: StartDsp(); break;
          }
          break;
      }
    }

    /// <summary> Нажатие клавиш клавиатуры в поле журнала сообщений </summary>
    private void tbLogger_KeyDown(object sender, KeyEventArgs e)
    {
      if (e.Modifiers != Keys.Control) return;
       e.Handled = true;
      switch (e.KeyCode)
      {
        case Keys.Up: FocusOnVisualizer(); break;
        case Keys.Right: lvAcsSeries.Focus(); break;
      }
    }
    #endregion
    #endregion

    #region Logger
    public static void WriteMessage(string message, EventLogEntryType type, string source)
    {
      if (_instance == null) return;
      _instance.tbLogger.Text = $@"{type}: {source} - {message}";
      _instance.toolTip.SetToolTip(_instance.tbLogger, message);
    }

    public static void WriteMessage(string message, EventLogEntryType type)
    {
      if (_instance == null) return;
      _instance.tbLogger.Text = $@"{type}: {message}";
      _instance.toolTip.SetToolTip(_instance.tbLogger, message);
    }
    #endregion
  }

  /// <summary> Журнал событий окна обработки и визуализации </summary>
  public class CalculationFormLogger : ILogger
  {
    public void WriteMessage(string message, EventLogEntryType type, string source)
    {
      CalculationForm.WriteMessage(message, type, source);
    }

    public void WriteMessage(string message, EventLogEntryType type)
    {
      CalculationForm.WriteMessage(message, type);
    }

    public void WriteError(string message, string source)
    {
      WriteMessage(message, EventLogEntryType.Error, source);
    }

    public void WriteWarning(string message, string source = null)
    {
      WriteMessage(message, EventLogEntryType.Warning, source);
    }

    public void WriteInfo(string message, string source = null)
    {
      WriteMessage(message, EventLogEntryType.Information, source);
    }
  }
}
