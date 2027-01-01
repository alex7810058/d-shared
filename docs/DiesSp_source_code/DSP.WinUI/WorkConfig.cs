using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.Linq;
using System.Windows.Forms;
using DSP.DataService;
using DSP.DspService;
using DSP.Processors.Scalar;
using DSP.SupportServices;

namespace DSP.WinUI
{
  public partial class WorkConfig : Form
  {
    #region Consts
    private const string AcsInfoCaption = "Информация об акустике";
    private const string ScalarDefault = "0.00";
    private const string UnitNameDefault = "-Имя агрегата-";
    private const string DevTypeDefault = "-Тип прибора-";
    private const string IntDefault = "0";
    private const string CommentDefault = "-Комментарий-";
    private const string ExpValueCaption = "Мат.ожидание:";
    private const string ValueCaption = "Значение:";
    /*
    private const string ErrorString = "Конфигурации не найдены. Возможные проблемы:\n" +
      "1) Вы используете старую версию ДИЭС. Версия программы должна быть не ниже 3_14_13.\n" +
      "2) В файле Config.ini, находящемся в директории с программой, в поле \"PathToTheDataBase\" неверно указан " +
      "путь к корневому каталогу ДИЭС. Необходимо открыть файл с помощью любого текстового редактора и указать правильную ссылку.\n" +
      "3) Попробуйте экспортировать конфигурации из ДИЭС в базу данных: \"Сервис \\ Экспорт Cfg ->ACCESS\".";
    */
    #endregion

    #region Fields
    private readonly MainForm _mainForm;                      // главное окно
    private readonly ILogger _logger;
    private readonly IDataService _dataService;               // сервис доступа к данным
    private int _selectedDate = -1;                           // индекс выделенной даты
    private int _selectedPtNo = -1;                           // индекс выделенной опоры
    private bool _onlySignals;                                // признак отображения только сигналов
    private readonly Label[] _labelList;                      // текстовые поля скалярных параметров
    #endregion

    #region Constructors

    public WorkConfig(MainForm mainForm, IDataService dataService, ILogger logger)
    {
      Debug.Assert(null != mainForm);
      Debug.Assert(null != dataService);
      Debug.Assert(null != logger);

      _mainForm = mainForm;
      _dataService = dataService;
      _logger = logger;
      InitializeComponent();
      InitializeEventHandlers();
      MdiParent = mainForm;
      _labelList = new[]
      {
        labelRmsCaption, labelRms,
        labelExcessCaption, labelExcess, labelPeakFactorCaption, labelPeakFactor
      };
    }

    private void InitializeEventHandlers()
    {
      void OnDateClick(object s, EventArgs e) => lvDate.Focus();
      void OnPtNoClick(object s, EventArgs e) => lvPtNo.Focus();
      void OnAcousticsClick(object s, EventArgs e) => lvAcoustics.Focus();
      void OnSelectionClick(object s, EventArgs e) => lvSelection.Focus();
      // Отображение всплывающего окна с информацией по нажатию кнопки
      void OnInfoClick(object s, EventArgs e) => ShowInfo(s == btAcousticInfo ? lvAcoustics : lvSelection);

      lvAcoustics.DoubleClick += (s, e) => SelectAcoustic();  // Выбор данных в отдельный список
      lvSelection.DoubleClick += (s, e) => RemoveSelection();  // Удаление элемент из списка выбора
      btClear.Click += (s, e) => ClearSelection();            // Очищение списка выбранных акустик
      btSelect.Click += (s, e) => SelectAcoustic();           // Выбор акустики
      btDelete.Click += (s, e) => DeleteAcoustics();          // Удаление из базы
      labelDate.Click += OnDateClick;
      labelDateCount.Click += OnDateClick;
      panelDateHeader.Click += OnDateClick;
      labelPtNo.Click += OnPtNoClick;
      panelPtNoHeader.Click += OnPtNoClick;
      labelAcoustics.Click += OnAcousticsClick;
      labelAcousticCount.Click += OnAcousticsClick;
      panelAcousticsHeader.Click += OnAcousticsClick;
      labelSelectionDate.Click += OnSelectionClick;
      labelSelectionAcs.Click += OnSelectionClick;
      panelSelectionHeader.Click += OnSelectionClick;
      btAcousticInfo.Click += OnInfoClick;
      btSelectInfo.Click += OnInfoClick;
      lvDate.GotFocus += listView_GotFocus;
      lvPtNo.GotFocus += listView_GotFocus;
      lvAcoustics.GotFocus += listView_GotFocus;
      lvSelection.GotFocus += listView_GotFocus;
      lvAcoustics.LostFocus += listView_LostFocus;
    }
    #endregion

    #region Methods

    private ListViewItem FindSelectionItem(Acoustic a)
    {
      return null == a 
        ? null 
        : lvSelection.Items.Cast<ListViewItem>().FirstOrDefault(item => (Acoustic) item.Tag == a);
    }

    /// <summary> Проверка на наличие в списке </summary>
    private bool InSelection(Acoustic acoustic)
    {
      return null != FindSelectionItem(acoustic);
    }

    /// <summary> Очистка полей вывода </summary>
    private void ClearUnitSelection()
    {
      lvDate.Items.Clear();
      labelDateCount.Text = @"[0]";
      _selectedDate = -1;
      lvPtNo.Items.Clear();
      _selectedPtNo = -1;
      lvAcoustics.Items.Clear();
      labelAcousticCount.Text = @"[0]";
      ClearAcousticPanel();
    }

    /// <summary> Поиск и вывод в базе по параметрам </summary>
    private void SearchAcoustics()
    {
      if (treeUnits.SelectedNode == null || lvDate.SelectedIndices.Count == 0 || lvPtNo.SelectedIndices.Count == 0) return;
      lvAcoustics.Items.Clear();
      ClearAcousticPanel();
      var unitId = ((Unit) treeUnits.SelectedNode.Tag).UnitId;
      var date = Convert.ToDateTime(lvDate.SelectedItems[0].Text);
      var ptNo = Convert.ToInt32(lvPtNo.SelectedItems[0].Text.Split('№')[1]);
      var acousticList = _dataService.GetAcousticFrom(unitId, date, ptNo);
      if (_onlySignals)
        acousticList = acousticList.Where(acoustic => acoustic.Type == AcsType.Signal).ToArray();
      foreach (var acoustic in acousticList)
      {
        var caption = acoustic.Caption;
        lvAcoustics.Items.Add(new ListViewItem {Name = caption, Text = caption, ToolTipText = caption, Tag = acoustic});
      }
      labelAcousticCount.Text = $@"[{lvAcoustics.Items.Count}]";
    }

    /// <summary> Добавление спектра/сигнала в список выбранных </summary>
    private void SelectAcoustic()
    {
      if (lvAcoustics.SelectedIndices.Count == 0) return;
      var timeStr = lvDate.SelectedItems[0].Text;
      foreach (ListViewItem srcItem in lvAcoustics.SelectedItems)
      {
        var acs = (Acoustic)srcItem.Tag;
        // Проверяем на повторы
        if (InSelection(acs)) continue;
        // Добавляем данные
        _mainForm.AddAcoustic(acs);
        var selItem = new ListViewItem(timeStr) {ToolTipText = acs.Caption, Tag = acs};
        selItem.SubItems.Add(srcItem.Text);
        lvSelection.Items.Add(selItem);
      }
    }

    /// <summary> Заполнение дерева агрегатов </summary>
    private void CreateTree()
    {
      treeUnits.Nodes.Clear();
      ClearUnitSelection();  // Очищаем все 
      treeUnits.BeginUpdate();
      var cfgPlants = _dataService.GetPlants();  // Запрашиваем все предприятия
      foreach (var plant in cfgPlants)
      {
        var plantName = plant.PlantName;
        var plantNode = new TreeNode(plantName) { ToolTipText = plantName, Tag = plant };
        treeUnits.Nodes.Add(plantNode);
        //Запрашиваем и выводим все цеха
        var cfgHouses = _dataService.GetHouses(plant);
        foreach (var house in cfgHouses)
        {
          var houseName = house.HouseName;
          var houseNode = new TreeNode(houseName) { ToolTipText = houseName, Tag = house, ImageIndex = 1 };
          plantNode.Nodes.Add(houseNode);
          // Запрашиваем все агрегаты цеха
          var cfgUnits = _dataService.GetUnits(house);
          foreach (var unit in cfgUnits.Distinct()) {
            houseNode.Nodes.Add(new TreeNode(unit.Title) {ToolTipText = unit.Title, Tag = unit, ImageIndex = 2 });
          }
        }
      }
      treeUnits.EndUpdate();
      treeUnits.ExpandAll();
    }

    /// <summary> Очистка полей параметров акустики </summary>
    private void ClearAcousticPanel()
    {
      labelUnitName.Text = UnitNameDefault;
      labelDevType.Text = DevTypeDefault;
      labelAcsSize.Text = IntDefault;
      labelNumAvg.Text = IntDefault;
      labelComment.Text = CommentDefault;
      toolTip.SetToolTip(labelComment, labelComment.Text);
      labelExpValueCaption.Text = ExpValueCaption;
      SetLabelsVisible();
      labelExpectedValue.Text = ScalarDefault;
      labelRms.Text = ScalarDefault;
      labelExcess.Text = ScalarDefault;
      labelPeakFactor.Text = ScalarDefault;
    }

    /// <summary> Заполняем поля параметров акустики </summary>
    private void FillAcousticPanel(Acoustic selected)
    {
      labelUnitName.Text = selected.UnitId;
      labelDevType.Text = selected.DevType.Caption();
      labelAcsSize.Text = selected.Size.ToString();
      labelNumAvg.Text = selected.NumAvg.ToString();
      labelComment.Text = selected.Comment;
      toolTip.SetToolTip(labelComment, labelComment.Text);
      switch (selected.Type)
      {
        case AcsType.Signal:
          labelExpValueCaption.Text = ExpValueCaption;
          var scalar = new CalcScalar(new DataDictionary { { CalcScalar.OrderParameter, 0 } }, new MessageBoxLogger());
          scalar.Start(new AcsSeries(selected));
          labelExpectedValue.Text = scalar.ExpectedValue.ToString("F3");
          labelRms.Text = scalar.Rms.ToString("F2");
          labelExcess.Text = scalar.Excess.ToString("F0");
          labelPeakFactor.Text = scalar.PeakFactor.ToString("F1");

          break;
        case AcsType.Spectr:
          break;
        case AcsType.Scalar:
          labelExpValueCaption.Text = ValueCaption;
          labelExpectedValue.Text = selected.Data[0].ToString("G5");
          break;
      }
      SetLabelsVisible(selected.Type);
    }

    private void SetLabelsVisible(AcsType type = AcsType.Signal)
    {
      labelExpValueCaption.Visible = type != AcsType.Spectr;
      labelExpectedValue.Visible = type != AcsType.Spectr;
      var visible = type == AcsType.Signal;
      foreach (var label in _labelList)
        label.Visible = visible;
    }

    /// <summary> Отображение всплывающего окна с информацией об акустике </summary>
    /// <param name="listView">Список с выбранной акустикой </param>
    private static void ShowInfo(ListView listView)
    {
      if (0 == listView.SelectedIndices.Count) return;
      MessageBox.Show(((Acoustic)listView.SelectedItems[0].Tag).Information, AcsInfoCaption,
        MessageBoxButtons.OK, MessageBoxIcon.Information);
    }

    /// <summary> Удаление акустик из списка выбранных </summary>
    private void RemoveSelection()
    {
      if (lvSelection.SelectedIndices.Count == 0) return;
      foreach (ListViewItem item in lvSelection.SelectedItems)
      {
        lvSelection.Items.Remove(item);
        _mainForm.RemoveAcoustic((Acoustic)item.Tag);
      }
    }

    /// <summary> Удаление акустик из базы </summary>
    private void DeleteAcoustics()
    {
      if (lvAcoustics.SelectedIndices.Count == 0
          || DialogResult.OK != MessageBox.Show(@"Вы уверены, что хотите удалить выделенные акустики из базы?", 
            string.Empty, MessageBoxButtons.OKCancel, MessageBoxIcon.Warning))
        return;
      _dataService.DeleteAcoustics(MarkedAcoustics);
      foreach (ListViewItem item in lvAcoustics.SelectedItems) {
        lvAcoustics.Items.Remove(item);
        var acs = (Acoustic) item.Tag;
        _mainForm.RemoveAcoustic(acs);
        var selItem = FindSelectionItem(acs);
        if (null != selItem)
          lvSelection.Items.Remove(selItem);
      }
    }

    private IEnumerable<Acoustic> MarkedAcoustics =>
      lvAcoustics.SelectedItems.Cast<ListViewItem>().Select(item => (Acoustic) item.Tag);

    /// <summary> Очистка списка выбранных акустик </summary>
    private void ClearSelection()
    {
      lvSelection.Items.Clear();
      _mainForm.ClearAcoustics();
    }
    #endregion

    #region Event Handlers

    /// <summary> Загрузка окна </summary>
    protected override void OnLoad(EventArgs e)
    {
      base.OnLoad(e);
      splitFull.SplitterDistance = 296;
      splitFull.Panel1MinSize = 100;
      splitFull.Panel2MinSize = 360;
      try
      {
        chbOnlySignals.Checked = _onlySignals;
        CreateTree();
      }
      catch (Exception ex)
      {
        _logger.WriteError(ex.Message, "Ошибка загрузки окна");
        Close();
        throw;
      }
    }

    protected override void OnFormClosing(FormClosingEventArgs e)
    {
      base.OnFormClosing(e);
      switch (e.CloseReason) {
      case CloseReason.UserClosing:
      case CloseReason.None:
        e.Cancel = true;
        Hide();
        break;
      }
    }

    /// <summary> Переход фокуса на список и выбор первого элемента </summary>
    // ReSharper disable MemberCanBeMadeStatic.Local
    private void listView_GotFocus(object sender, EventArgs e)
    {
      var listView = (ListView)sender;
      if (listView.SelectedItems.Count == 0 && listView.Items.Count > 0)
        listView.Items[0].Selected = true;
    }

    private void listView_LostFocus(object sender, EventArgs e)
    {
      foreach (ListViewItem item in ((ListView)sender).SelectedItems)
        item.BackColor = SystemColors.InactiveCaption;
    }

    /// <summary> Выделение агрегата </summary>
    private void treeUnits_AfterSelect(object sender, TreeViewEventArgs e)
    {
      ClearUnitSelection();
      if (treeUnits.SelectedNode.Level != 2) return;
      var unit = (Unit)treeUnits.SelectedNode.Tag;
      labelUnitCaption.Text = $@"{unit.UnitId} - {unit.UnitName}";
      // Получаем все даты по выбранному агрегату (повторы исключаются)
      var times = _dataService.GetAcousticTimes(unit.UnitId);
      foreach (var time in times)
        lvDate.Items.Add(time.ToString(CultureInfo.CurrentCulture));
      labelDateCount.Text = $@"[{lvDate.Items.Count}]";
      //Получаем опоры агрегата
      if (lvDate.Items.Count > 0)
      {
        var maxPtNo = _dataService.GetMaxPtNo(unit.UnitId);
        for (var i = 0; i < maxPtNo; i++)
          lvPtNo.Items.Add("Опора № " + (i + 1));
      }
    }

    /// <summary> Выделение даты </summary>
    private void lvDate_SelectedIndexChanged(object sender, EventArgs e)
    {
      if (_selectedDate != -1)
      {
        var item = lvDate.Items[_selectedDate];
        item.BackColor = SystemColors.Info;
      }
      if (treeUnits.SelectedNode.Level != 2 || 0 == lvDate.SelectedIndices.Count)
      {
        // снимаем выбор даты
        lvAcoustics.Items.Clear();
        labelAcousticCount.Text = @"[0]";
        ClearAcousticPanel();
        _selectedDate = -1;
        return;
      }
      _selectedDate = lvDate.SelectedIndices[0];
      var selected = lvDate.SelectedItems[0];
      selected.Focused = true;
      selected.BackColor = SystemColors.InactiveCaption;
      // Устанавливаем фокус на выбранную дату
      //Поиск и вывод данных
      SearchAcoustics();
    }

    /// <summary> Выделение опоры </summary>
    private void lvPtNo_SelectedIndexChanged(object sender, EventArgs e)
    {
      if (_selectedPtNo != -1)
      { 
        var item  = lvPtNo.Items[_selectedPtNo];
        item.BackColor = SystemColors.Info;
      }
      if (lvPtNo.SelectedIndices.Count == 0)
      {
        // снимаем выбор опоры
        lvAcoustics.Items.Clear();
        labelAcousticCount.Text = @"[0]";
        ClearAcousticPanel();
        _selectedPtNo = -1;
        return;
      }
      _selectedPtNo = lvPtNo.SelectedIndices[0];
      var selected = lvPtNo.SelectedItems[0];
      selected.Focused = true;
      selected.BackColor = SystemColors.InactiveCaption;
      // Устанавливаем фокус на выбранную опору
      //Поиск и вывод данных
      SearchAcoustics();
    }

    /// <summary> Отображение только сигналов </summary>
    private void chbOnlySignals_CheckedChanged(object sender, EventArgs e)
    {
      _onlySignals = chbOnlySignals.Checked;
      SearchAcoustics();
    }

    /// <summary> Выделение акустических данных агрегата </summary>
    private void lvAcoustics_SelectedIndexChanged(object sender, EventArgs e)
    {
      foreach (var item in lvAcoustics.Items.Cast<ListViewItem>().Where(i => i.BackColor != SystemColors.Info))
        item.BackColor = SystemColors.Info;
      if (lvAcoustics.SelectedIndices.Count == 0)
      {
        ClearAcousticPanel();
        return;
      }
      var selectedItem = lvAcoustics.SelectedItems[0];
      selectedItem.Focused = true;
      // Выводим комментарий
      FillAcousticPanel((Acoustic)selectedItem.Tag);
    }

    /// <summary> Выделение акустик в списке выбранных </summary>
    private void lvSelection_SelectedIndexChanged(object sender, EventArgs e)
    {
      if (lvSelection.SelectedIndices.Count == 0)
      {
        ClearAcousticPanel();
        return;
      }
      var selectedItem = lvSelection.SelectedItems[0];
      selectedItem.Focused = true;
      FillAcousticPanel((Acoustic)selectedItem.Tag);
    }

    #region KeyDown & KeyUp Events
    /// <summary> Нажатие клавиш клавиатуры в дереве агрегатов</summary>
    private void treeUnits_KeyDown(object sender, KeyEventArgs e)
    {
      switch (e.KeyCode)
      {
        case Keys.Right:
        case Keys.Enter:
        case Keys.Space:
          if (treeUnits.SelectedNode.Level == 2)
            lvDate.Focus();
          break;
      }
    }

    /// <summary> Нажатие клавиш клавиатуры в списке дат измерений </summary>
    private void lvDate_KeyDown(object sender, KeyEventArgs e)
    {
      if (e.Modifiers == Keys.Control && e.KeyCode == Keys.Down)
      {
        e.Handled = true;
        lvSelection.Focus();
        return;
      }
      switch (e.KeyCode)
      {
        case Keys.Space:
        case Keys.Enter:
        case Keys.Right: lvPtNo.Focus(); break;
        case Keys.Left: treeUnits.Focus(); break;
      }
    }

    /// <summary> Нажатие клавиш клавиатуры в списке опор </summary>
    private void lvPtNo_KeyDown(object sender, KeyEventArgs e)
    {
      if (e.Modifiers == Keys.Control && e.KeyCode == Keys.Down)
      {
        e.Handled = true;
        lvSelection.Focus();
        return;
      }
      switch (e.KeyCode)
      {
        case Keys.Space:
        case Keys.Enter:
        case Keys.Right: lvAcoustics.Focus(); break;
        case Keys.Left: lvDate.Focus(); break;
      }
    }

    /// <summary> Нажатие клавиш клавиатуры в списке акустик </summary>
    private void lvAcoustics_KeyDown(object sender, KeyEventArgs e)
    {
      switch (e.Modifiers)
      {
        case Keys.Alt:
          e.Handled = true;
          switch (e.KeyCode)
          {
            case Keys.Enter: ShowInfo(lvAcoustics); break;
          }
          break;
        case Keys.Control:  // перемещение фокуса
          e.Handled = true;
          switch (e.KeyCode)
          {
            case Keys.A:
              foreach (ListViewItem item in lvAcoustics.Items)
                item.Selected = true;
              break;
            case Keys.Left: lvPtNo.Focus(); break;
            case Keys.Right:
            case Keys.Down: lvSelection.Focus(); break;
          }
          break;
        default:
          switch (e.KeyCode)
          {
            case Keys.Enter:
            case Keys.Space: SelectAcoustic(); break;
          }
          break;
      }
    }

    /// <summary> Нажатие клавиш клавиатуры в списке выбранных акустик </summary>
    private void lvSelection_KeyDown(object sender, KeyEventArgs e)
    {
      switch (e.Modifiers)
      {
        case Keys.Alt:
          e.Handled = true;
          switch (e.KeyCode)
          {
            case Keys.Enter: ShowInfo(lvSelection); break;
          }
          break;
        case Keys.Control:  // перемещение фокуса
          e.Handled = true;
          switch (e.KeyCode)
          {
            case Keys.A:
              foreach (ListViewItem item in lvSelection.Items)
                item.Selected = true;
              break;
            case Keys.Up: lvAcoustics.Focus(); break;
            case Keys.Left: treeUnits.Focus(); break;
            case Keys.Back:
            case Keys.Delete: ClearSelection(); break;
          }
          break;
        default:
          switch (e.KeyCode)
          {
            case Keys.Back:
            case Keys.Delete:
            case Keys.Enter:
            case Keys.Space: RemoveSelection(); break;
          }
          break;
      }
    }
    #endregion
    #endregion
  }
}
