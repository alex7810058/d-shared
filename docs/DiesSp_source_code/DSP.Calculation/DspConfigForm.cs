using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.Linq;
using System.Windows.Forms;
using DSP.Calculation.Properties;
using DSP.DspService;
using DSP.DspService.Dsp;
using DSP.SupportServices;

namespace DSP.Calculation
{
  /// <summary> Окно конфигурирования сборок </summary>
  public partial class DspConfigForm : Form
  {
    #region Consts
    public const int ImageSize = 16;                        // размер иконки
    public const PixelFormat Format = PixelFormat.DontCare; // формат изображения
    #endregion

    #region Fields

    private readonly ILogger _logger;               // журнал событий
    private Dsp _selectedDsp;                       // выделенный Dsp
    private readonly DspManager _dspManager;        // менеджер Dsp
    private bool _blockProcessorSelection;          // флаг блокирования реакции на выбор обработчика
    private bool _blockDspSelection;                // флаг блокирования реакции на выбор Dsp
    #endregion

    #region Events
    public event EventHandler DspCollectionChanged; // изменение в списке Dsp
    #endregion

    #region Constructors

    public DspConfigForm(Form mainForm, ILogger logger, DspManager dspManager)
    {
      if (null == mainForm)
        throw new ArgumentNullException(nameof(mainForm));
      _logger = logger ?? throw new ArgumentNullException(nameof(logger));
      _dspManager = dspManager ?? throw new ArgumentNullException(nameof(dspManager));
      InitializeComponent();
      InitializeEventHandlers();
      MdiParent = mainForm;
    }

    private void InitializeEventHandlers()
    {
      void OnProcessorSettings(object sender, EventArgs args) => SetProcessorSettings();
      void OnUpdateUi(object sender, EventArgs args) => UpdateUI();

      lvProcessors.SelectedIndexChanged += OnUpdateUi;
      lvProcessors.DoubleClick += (sender, args) => AddProcessorToDsp();
      btDspEdit.Click += (sender, args) => EditDsp();
      btDspDelete.Click += (sender, args) => DeleteDsp();
      lvSelProcessors.SelectedIndexChanged += OnUpdateUi;
      lvSelProcessors.DoubleClick += OnProcessorSettings;
      btUp.Click += (sender, args) => MoveProcessorUp();
      btDown.Click += (sender, args) => MoveProcessorDown();
      btAdd.Click += (sender, args) => AddProcessorToDsp();
      btRemove.Click += (sender, args) => RemoveProcessorFromDsp();
      btSettings.Click += OnProcessorSettings;
    }

    #endregion

    #region Methods
    /// <summary> Установка иконок-стрелок на кнопки </summary>
    private void PutArrows()
    {
      Func<int, Bitmap> arrowsFunc = (i =>
        Resources.Arrows.Clone(new Rectangle(ImageSize * i, 0, ImageSize, ImageSize), Format));
      var idx = 0;
      btUp.Image = arrowsFunc.Invoke(idx++);
      btDown.Image = arrowsFunc.Invoke(idx++);
      btAdd.Image = arrowsFunc.Invoke(idx++);
      btRemove.Image = arrowsFunc.Invoke(idx);
    }

    /// <summary> Загрузка иконок сборок </summary>
    private void LoadDspImages()
    {
      for (var idx = 0; idx < IconHelper.ImageCount; idx++)
        imgProcessors.Images.Add(IconHelper.GetImageAt(idx));
    }

    /// <summary> Загрузка коллекции Dsp </summary>
    private void LoadDspCollection()
    {
      Debug.Assert(null != _dspManager);
      _dspManager.FullLoad();
    }

    /// <summary> Загрузка обработчиков из файлов библиотек </summary>
    /// <param name="filePaths">Список путей к библиотекам</param>
    private void GetProcessorsFromDll(string[] filePaths)
    {
      var procList = _dspManager.AddProcessors(filePaths);
      AddToProcessorsList(procList);
    }

    /// <summary> Добавление обработчиков в список </summary>
    private void AddToProcessorsList(IEnumerable<IProcessor> procList)
    {
      foreach (var proc in procList)
        try
        {
          var imageIndex = proc.ImageIndex;
          if (imageIndex == -1) // забираем картинку из обработчика
          {
            imgProcessors.Images.Add(proc.Picture);
            imageIndex = imgProcessors.Images.Count - 1;
          }
          var name = proc.ProcName;
          var item = new ListViewItem { ImageIndex = imageIndex, Name = name,
            Text = name, ToolTipText = name, Tag = proc };
          lvProcessors.Items.Add(item);
        }
        catch (Exception ex)
        {
          _logger.WriteError(ex.Message, "Ошибка загрузки обработчика");
        }
    }

    /// <summary> Заполнение списка Dsp </summary>
    private void FillDspList()
    {
      foreach (var dsp in _dspManager.DspList)
      {
        var name = dsp.DspName;
        lvDsp.Items.Add(new ListViewItem {
          ImageIndex = dsp.ImageIndex, 
          Name = name,
          Text = name, 
          ToolTipText = name, 
          Tag = dsp
        });
      }
    }

    private ListViewItem FindItem(Dsp dsp)
    {
      return null == dsp 
        ? null 
        : lvDsp.Items.Cast<ListViewItem>()
        .FirstOrDefault(lvi => ReferenceEquals(lvi.Tag, dsp));
    }

    /// <summary> Выбор Dsp</summary>
    internal void SelectDsp(Dsp dsp)
    {
      _selectedDsp = dsp;
      var item = FindItem(dsp);
      if (null != item) {
        lvDsp.SelectedIndices.Clear();
        item.Selected = true;
      }
      else if (lvDsp.Items.Count > 0)
        lvDsp.Items[0].Selected = true;
    }

    /// <summary> Редактирование Dsp </summary>
    private void EditDsp()
    {
      if (lvDsp.SelectedIndices.Count == 0) return;
      var item = lvDsp.SelectedItems[0];
      var selected = (Dsp)item.Tag; // забираем сборку из поля Tag
      var dlg = new DspCreateDlg(selected.DspName, selected.ImageIndex) { Text = @"Редактирование сборки" };
      if (dlg.ShowDialog() != DialogResult.OK || dlg.DspName == string.Empty) return;
      selected.DeleteXml(); // удаление xml; сохранение будет сделано при закрытии диалога
      item.Name = item.Text = item.ToolTipText = selected.DspName = dlg.DspName;
      item.ImageIndex = selected.ImageIndex = dlg.ImageIndex;
      DspCollectionChanged?.Invoke(this, new EventArgs());
      UpdateUI();
    }

    /// <summary> Удаление Dsp из списка </summary>
    private void DeleteDsp()
    {
      if (lvDsp.SelectedIndices.Count == 0) return;
      var idx = lvDsp.SelectedIndices[0];
      _blockDspSelection = true;  // блокируем реакцию на изменение выбора в списке сборок
      ((Dsp)lvDsp.SelectedItems[0].Tag).DeleteXml();  // удаляем xml с конфигурацией
      lvDsp.Items.RemoveAt(idx);
      _dspManager.DspList.RemoveAt(idx);
      var selectIdx = idx < lvDsp.Items.Count ? idx : idx - 1;
      if (selectIdx > -1)
        lvDsp.Items[selectIdx].Selected = true;
      FillSelectedProcessorsList();
      DspCollectionChanged?.Invoke(this, new EventArgs());
      _blockDspSelection = false;
      UpdateUI();
    }

    /// <summary> Заполнение списка обработчиков выбранной Dsp </summary>
    private void FillSelectedProcessorsList()
    {
      lvSelProcessors.Items.Clear();
      if (lvDsp.SelectedIndices.Count == 0) return;
      foreach (var proc in ((Dsp)lvDsp.SelectedItems[0].Tag).Processors)
        lvSelProcessors.Items.Add(proc);
      if (lvSelProcessors.Items.Count > 0)
        lvSelProcessors.SelectedIndex = 0;
    }

    /// <summary> Добавление обработчика в Dsp </summary>
    private void AddProcessorToDsp()
    {
      if (lvProcessors.SelectedIndices.Count == 0 || lvDsp.SelectedIndices.Count == 0) return;
      var proc = new ProcProxy(((IProcessor)lvProcessors.SelectedItems[0].Tag).Copy());
      ((Dsp)lvDsp.SelectedItems[0].Tag).Processors.Add(proc);
      lvSelProcessors.Items.Add(proc);
      lvSelProcessors.SelectedIndex = lvSelProcessors.Items.Count - 1;
      UpdateUI();
    }

    /// <summary> Удаление обработчика из Dsp </summary>
    private void RemoveProcessorFromDsp()
    {
      var idx = lvSelProcessors.SelectedIndex;
      if (idx == -1) return;
      lvSelProcessors.Items.RemoveAt(idx);
      ((Dsp)lvDsp.SelectedItems[0].Tag).Processors.RemoveAt(idx);
      lvSelProcessors.SelectedIndex = idx < lvSelProcessors.Items.Count ? idx : idx - 1;
      UpdateUI();
    }

    /// <summary> Перенос обработчика на позицию вверх </summary>
    private void MoveProcessorUp()
    {
      if (lvSelProcessors.SelectedIndex < 1) return;
      _blockProcessorSelection = true; // блокируем реакцию на изменение выбора в списке обработчиков
      var selected = lvSelProcessors.SelectedIndex;
      lvSelProcessors.Items.Insert(selected - 1, lvSelProcessors.SelectedItem);
      lvSelProcessors.SelectedIndex = selected - 1;
      lvSelProcessors.Items.RemoveAt(selected + 1);
      var dsp = (Dsp)lvDsp.SelectedItems[0].Tag;
      var proc = dsp.Processors[selected];
      dsp.Processors.Insert(selected - 1, proc);
      dsp.Processors.RemoveAt(selected + 1);
      _blockProcessorSelection = false;
      UpdateUI();
    }

    /// <summary> Перенос обработчика на позицию вниз </summary>
    private void MoveProcessorDown()
    {
      var procIdx = lvSelProcessors.SelectedIndex;
      if (-1 == procIdx || procIdx == lvSelProcessors.Items.Count - 1) return;
      _blockProcessorSelection = true; // блокируем реакцию на изменение выбора в списке обработчиков
      var selected = lvSelProcessors.SelectedIndex;
      var item = lvSelProcessors.SelectedItem;
      lvSelProcessors.Items.RemoveAt(selected);
      lvSelProcessors.Items.Insert(selected + 1, item);
      lvSelProcessors.SelectedIndex = selected + 1;
      var dsp = (Dsp)lvDsp.SelectedItems[0].Tag;
      var proc = dsp.Processors[selected];
      dsp.Processors.RemoveAt(selected);
      dsp.Processors.Insert(selected + 1, proc);
      _blockProcessorSelection = false;
      UpdateUI();
    }

    /// <summary> Настройка обработчика </summary>
    private void SetProcessorSettings()
    {
      var proc = (ProcProxy)lvSelProcessors.SelectedItem;
      if (lvSelProcessors.SelectedIndex == -1 || !proc.HasParametersDialog) return;
      if (proc.HasParametersDialog)
        proc.ShowParametersDialog();
      _blockProcessorSelection = true; // блокируем реакцию на изменение выбора в списке обработчиков
      var idx = lvSelProcessors.SelectedIndex;
      lvSelProcessors.Items.Remove(proc);
      lvSelProcessors.Items.Insert(idx, proc);
      lvSelProcessors.SelectedIndex = idx;
      _blockProcessorSelection = false;
    }

    // ReSharper disable once InconsistentNaming
    /// <summary> Обновление состояния контролов </summary>
    private void UpdateUI()
    {
      if (_blockProcessorSelection) return;
      btDspDelete.Enabled = btDspEdit.Enabled = lvDsp.SelectedIndices.Count > 0;
      btAdd.Enabled = lvProcessors.SelectedIndices.Count > 0 && lvDsp.SelectedIndices.Count > 0;
      var procIdx = lvSelProcessors.SelectedIndex;
      btRemove.Enabled = procIdx > -1;
      btSettings.Enabled = procIdx > -1 &&
                           ((ProcProxy) lvSelProcessors.SelectedItem).HasParametersDialog;
      btUp.Enabled = procIdx > 0;
      btDown.Enabled = (-1 != procIdx && procIdx != lvSelProcessors.Items.Count - 1);
    }
    #endregion

    #region Event Handlers

    /// <summary> Загрузка окна </summary>
    protected override void OnLoad(EventArgs e)
    {
      base.OnLoad(e);
      PutArrows();
      LoadDspImages();

      LoadDspCollection();
      AddToProcessorsList(_dspManager.Processors.Select(pair => pair.Value));
      FillDspList();
      SelectDsp(_selectedDsp);
      if (lvProcessors.Items.Count > 0)
        lvProcessors.Items[0].Selected = true;
      UpdateUI();
    }

    /// <summary> Дополнительная загрузка обработчиков </summary>
    private void btLoadProcessors_Click(object sender, EventArgs e)
    {
      var openDlg = new OpenFileDialog
      {
        InitialDirectory = Application.StartupPath,
        Filter = @"Libraries (*.dll)|*.dll|All files (*.*)|*.*",
        FilterIndex = 1,
        RestoreDirectory = true,
        Multiselect = true
      };
      if (openDlg.ShowDialog() != DialogResult.OK) return;
      GetProcessorsFromDll(openDlg.FileNames);
      UpdateUI();
    }

    /// <summary> Выбор сборки </summary>
    private void listDspList_SelectedIndexChanged(object sender, EventArgs e)
    {
      if (_blockDspSelection || lvDsp.SelectedIndices.Count == 0) return;
      FillSelectedProcessorsList();
      UpdateUI();
    }

    /// <summary> Создание новой сборки </summary>
    private void btDspNew_Click(object sender, EventArgs e)
    {
      var dspName = string.Empty;
      var imageIndex = 0;
      if (lvProcessors.SelectedIndices.Count > 0)  // Значения по умолчанию соответствуют выбранному обработчику
      {
        var selected = lvProcessors.SelectedItems[0];
        dspName = selected.Text;
        imageIndex = selected.ImageIndex;
      }
      var dlg = new DspCreateDlg(dspName, imageIndex);  // диалоговое окно создания сборки
      if (dlg.ShowDialog() != DialogResult.OK || string.IsNullOrEmpty(dlg.DspName)) return;

      if (_dspManager.GetDspByName(dlg.DspName) != null) {
        lvDsp.Items[dlg.DspName].Selected = true;
      }
      else {
        var dsp = new Dsp(dlg.DspName, _logger) { ImageIndex = dlg.ImageIndex };
        var name = dsp.DspName;
        // объект сборки прикрепляем к элементу списка через поле Tag
        lvDsp.Items.Add(new ListViewItem {ImageIndex = dsp.ImageIndex, Name = name,
          Text = name, ToolTipText = name, Tag = dsp });
        _dspManager.DspList.Add(dsp);
        lvDsp.Items[name].Selected = true;
        DspCollectionChanged?.Invoke(this, new EventArgs());
        UpdateUI();
      }
    }
    
    /// <summary> Закрытие окна </summary>
    private void FunctionConfig_FormClosing(object sender, FormClosingEventArgs e)
    {
      _dspManager.Save();
      if (e.CloseReason == CloseReason.MdiFormClosing) return;
      e.Cancel = true;  // не закрываем, а скрываем окно
      Hide();
    }

    #endregion

    #region KeyDown & KeyUp Events
    private void listProcessors_KeyDown(object sender, KeyEventArgs e)
    {
      switch (e.Modifiers)
      {
        case Keys.Shift:
          e.Handled = true;
          if (e.KeyCode == Keys.Right) AddProcessorToDsp();
          break;
        case Keys.Control:
          e.Handled = true;
          if (e.KeyCode == Keys.Right) lvDsp.Focus();
          break;
        default:
          switch (e.KeyCode)
          {
            case Keys.Space:
            case Keys.Enter: AddProcessorToDsp(); break;
          }
          break;
      }
    }

    private void listDspList_KeyDown(object sender, KeyEventArgs e)
    {
      switch (e.Modifiers)
      {
        case Keys.Shift: e.Handled = true; break;
        case Keys.Control: // переход фокуса
          e.Handled = true;
          switch (e.KeyCode)
          {
            case Keys.Left: lvProcessors.Focus(); break;
            case Keys.Down: lvSelProcessors.Focus(); break;
          }
          break;
        case Keys.Alt:
          if (e.KeyCode == Keys.Enter) EditDsp();
          break;
        default:
          switch (e.KeyCode)
          {
            case Keys.Space:
            case Keys.Enter:
              lvSelProcessors.Focus(); break;
            case Keys.Delete: DeleteDsp(); break;
          }
          break;
      }
    }

    private void listSelectedProcessors_KeyDown(object sender, KeyEventArgs e)
    {
      switch (e.Modifiers)
      {
        case Keys.Control: // переход фокуса
          e.Handled = true;
          switch (e.KeyCode)
          {
            case Keys.Up: lvDsp.Focus(); break;
            case Keys.Left: lvProcessors.Focus(); break;
          }
          break;
        case Keys.Shift: // действие над элементом
          e.Handled = true;
          switch (e.KeyCode)
          {
            case Keys.Left: RemoveProcessorFromDsp(); break;
            case Keys.Up: MoveProcessorUp(); break;
            case Keys.Down: MoveProcessorDown(); break;
          }
          break;
        default:
          switch (e.KeyCode)
          {
            case Keys.Delete: RemoveProcessorFromDsp(); break;
            case Keys.Space:
            case Keys.Enter: SetProcessorSettings(); break;
          }
          break;
      }
    }
    #endregion
  }
}
