using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.Linq;
using System.Reactive;
using System.Reactive.Linq;
using System.Windows.Forms;
using DSP.DspService;
using DSP.VisualService.Properties;
using Steema.TeeChart;
using Steema.TeeChart.Drawing;
using Steema.TeeChart.Styles;
using Steema.TeeChart.Tools;
using Panel = System.Windows.Forms.Panel;

namespace DSP.VisualService
{
  public partial class VisualizerForm : Form
  {
    #region Consts
    public const string SystemCaption = "Система анализа";

    private const string DefaultDouble = "0.000";

    private const int ImageSize = 16;                               // размер иконки
    protected static readonly Color[] ColorList = {Color.Blue, Color.Green, Color.Orange, Color.Magenta, Color.Gray};

    private const bool XType = true;        // тип координаты на графике
    private const bool YType = false;

    public const int PenWidth = 2;          // толщина линий на графике
    public const int PointWidth = 5;        // размер отметок на графике
    public const int HeaderHeight = 27;     // высота заголовочной части
    public const int MinimizedHeight = 30;  // высота панели в свернутом состоянии
    public const int DefaultHeight = 240;   // высота панели по умолчанию
    public const int Sec2Ms = 1000;         // перевод секунд в миллисекунды
    #endregion

    #region Fields
    protected Image Picture;                                          // иконка визуализатора
    protected PointDouble[] _cursorPoints = new PointDouble[3];       // координаты курсоров
    private int _chart3DPercent = 15;                                 // глубина в режиме трехмерного вида на графике
    private Button _button;                                           // удерживаемая кнопка навигации
    protected CursorType _mainCursor = CursorType.Keyboard;           // основной курсор
    private Image _upArrow, _downArrow, _minimize, _maximize;         // иконки кнопок
    protected bool CanFireProcess = true;
    // подписка на событие курсора мыши
    private IDisposable _cursorSubscr;
    #endregion

    #region Events
    public delegate void CursorEventHandler(object sender, CursorEventArgs e);
    public event EventHandler OnFireProcess;
    public event KeyEventHandler TabFocusChanged; // перемещение фокуса в другой визуализатор
    public event CursorEventHandler ChartCursorChanged; // установка курсора
    public event EventHandler PanelClosed; // закрытие панели
    #endregion

    #region Constructors

    protected VisualizerForm()
    {
      InitializeComponent();
      InitializeEventHandlers();
      PutButtonIcons();
      LoadColors();
    }

    public VisualizerForm(Form mainForm, Image picture) : this()
    {
      TopLevel = false;
      MdiParent = mainForm;
      Picture = picture;
      pbIcon.Image = picture;
    }

    private void InitializeEventHandlers()
    {
      chart.KeyUp += (s, e) => { if (e.Modifiers == Keys.Alt) e.Handled = true; };
      chart.MouseWheel += chart_MouseWheel;
      // Копирование изображения в буфер обмена
      btCopyImage.Click += (s, e) => chart.Export.Image.JPEG.CopyToClipboard();
      btSeriesUp.Click += (s, e) => MoveSeriesToFirst(lvSeries.Items.Count - 1);
      btSeriesDown.Click += (s, e) => MoveSeriesToLast(0);
      btMinimize.Click += (s, e) => MinimizePanel(); // Минимизация визуализатора
      // Перенос на первый план панели, на которой щелкнули;
      var panelControls = new Control[]
      {
        panelMarkerHeader, labelMarkers, labelAcsSeries,
        pbMouseCol, panelListHeader, panelUpDown
      };
      foreach (var control in panelControls)
        control.Click += (s, e) => GetPanel((Control) s).BringToFront();
      chart.UndoneZoom += (s, e) => ResetZoom(); // Возврат к исходному масштабированию
      chart.AfterDraw += (s, e) => DrawMarkers(); // Дорисовка типизированных курсоров
      btClose.Click += (s, e) => OnPanelClosed();    // Закрытие панели визуализатора
      // кнопки перемещения курсора
      var btSteps = new[] {btStepLeft, btStepRight, btTenStepsLeft, btTenStepsRight};
      foreach (var button in btSteps)
      {
        button.Click += (s, e) => MoveCursor(_mainCursor, GetStep((Button) s)); // Нажатие 
        button.MouseUp += (s, e) => timerButtons.Stop(); // Прекращение удерживания
      }
      // При удерживании кнопки перемещения курсора
      timerButtons.Tick += (s, e) => MoveCursor(_mainCursor, GetStep(_button));
      // Перемещение курсора в начало
      btHome.Click += (s, e) => SetCursor(_mainCursor, true, chart.Axes.Bottom.MinXValue);
      // Перемещение курсора в конец 
      btEnd.Click += (s, e) => SetCursor(_mainCursor, true, chart.Axes.Bottom.MaxXValue);
      // Установка фокуса на график 
      var visControls = new Control[]
      {
        labelTitle, panelKeyboard, panelTitle, panelSeriesColor,
        panelMouse, panelFixed, panelButtons, pbIcon, this
      };
      foreach (var visControl in visControls)
        visControl.Click += (s, e) => chart.Focus();
      chart.GotFocus += chart_GotFocus;
      chart.LostFocus += chart_LostFocus;
      var textBoxes = new[] {tbFixedX, tbKeyboardX};
      // Установка фокуса на контрол
      foreach (var textBox in textBoxes)
      {
        textBox.GotFocus += (s, e) => ((TextBox) s).BackColor = SystemColors.Info;
        textBox.LostFocus += textBox_LostFocus;
      }
      // подписка на перемещение курсора мыши
      var mouseCursorEvents = Observable.FromEventPattern<CursorChangeEventHandler, CursorChangeEventArgs>(
        h => cursorMouse.Change += h,
        h => cursorMouse.Change -= h)
        .Throttle(TimeSpan.FromMilliseconds(200));
      _cursorSubscr = mouseCursorEvents
        .ObserveOn(this)
        .Subscribe(cursorMouse_Change);
    }
    #endregion

    #region Properties
    /// <summary> Главная панель визуализатора </summary>
    public Panel MainPanel { get { return panelMain; } }
    
    /// <summary> График </summary>
    public TChart Chart { get { return chart; } }
    
    /// <summary> Признак завершенной загрузки </summary>
    public bool Loaded { get; set; }
    
    /// <summary> Признак свернутой панели </summary>
    public bool Minimized {get { return panelMain.Height < 30; } }
    
    /// <summary> Тип заливки </summary>
    public FillType Filling { get; protected set; }
    
    /// <summary> Тип отображения </summary>
    public LookType Look { get; protected set; }
    
    /// <summary> Тип по размерности </summary>
    public virtual UnitType UnitType { get { return UnitType.None; } }
    #endregion

    #region Methods
    /// <summary> Установка подписей на графике </summary>
    public void SetCaptions(string xTitle, string yTitle)
    {
      chart.Axes.Bottom.Title.Text = xTitle;  // подпись оси "х"
      chart.Axes.Left.Title.Text = yTitle;  // подпись оси "у"
    }

    /// <summary> Установка иконок на кнопки </summary>
    protected void PutButtonIcons()
    {
      // формат изображения
      const PixelFormat pxFormat= PixelFormat.DontCare;

      pbIcon.Image = Picture;
      Func<int, Rectangle> calcRect = (i => new Rectangle(ImageSize * i, 0, ImageSize, ImageSize));
      Func<int, Image> calcArrowImage = (i => Resources.SmallArrows.Clone(calcRect(i), pxFormat));
      var idx = 0;
      _downArrow =    calcArrowImage(idx++);
      _upArrow =      calcArrowImage(idx++);
      _minimize =     calcArrowImage(idx++);
      _maximize =     calcArrowImage(idx++);
      btClose.Image = calcArrowImage(idx);
      chbSettings.Image = _downArrow;
      btMinimize.Image = _minimize;

      Func<int, Image> arrowsFunc = (i => Resources.VertArrows.Clone(calcRect(i), pxFormat));
      idx = 0;
      btUp.Image = arrowsFunc.Invoke(idx++);
      btDown.Image = arrowsFunc.Invoke(idx);

      var buttonList = new ButtonBase[]
      {
        btStepLeft, btStepRight, btTenStepsLeft, btTenStepsRight, btHome, btEnd,
        rbLookCascade, rbLookJoin, rbLookRaised,
        rbFillingNone, rbFillingColor, rbFillingBackColor,
        btSeriesUp, btSeriesDown, btScaleUp, btScaleDown,
        btCopyImage, btSaveImage,
        chbMarkers, rbMarkerNone, rbMarkerRow, rbMarkerBand1, rbMarkerBand2
      };
      for (idx = 0; idx < buttonList.Length; idx++)
        buttonList[idx].Image = Resources.Navigate.Clone(calcRect(idx), pxFormat);
    }

    /// <summary> Загрузка цветовых иконок легенды </summary>
    protected void LoadColors()
    {
      // формат изображения
      const PixelFormat pxFormat = PixelFormat.DontCare;
      var colors = Resources.Colors;
      var lastIconPos = colors.Width - ImageSize + 1; // позиция последней иконки
      for (var pos = 0; pos < lastIconPos; pos += ImageSize)
        imgColors.Images.Add(colors.Clone(new Rectangle(pos, 0, ImageSize, ImageSize), pxFormat));
    }

    /// <summary> Очистка списка отображаемых серий и удаление линий с графика </summary>
    public void ClearSeries()
    {
      lvSeries.Items.Clear();
      chart.Series.Clear();
    }

    /// <summary> Запуск отображения</summary>
    public virtual void Start()
    {
      Loaded = false;
      var firstItem = FirstVisibleItem;
      if (null != firstItem)
        chbSeriesColor.BackColor = ColorList[firstItem.ImageIndex];
      DrawChart();
      ResetZoom();
      BindCursors(FirstVisibleSeries);
      Loaded = true;
    }

    /// <summary> Запуск визуализатора из интерфейса </summary>
    protected void FireProcess()
    {
      if (null != OnFireProcess && CanFireProcess)
        OnFireProcess(this, new EventArgs());
    }

    private void AddSeries(SeriesVm vm)
    {
      var lvItem = new ListViewItem {
        Name = vm.Caption,
        Text = vm.Caption,
        ToolTipText = vm.ToolTipText,
        ImageIndex = lvSeries.Items.Count % ColorList.Length,
        Checked = vm.Checked,
        Tag = vm
      };
      lvItem.SubItems.Add(DefaultDouble);
      lvItem.SubItems.Add(DefaultDouble);
      lvItem.SubItems.Add(DefaultDouble);
      lvSeries.Items.Add(lvItem);
    }

    private Series FirstVisibleSeries
    {
      get { return (chart.Series.Count == 0) ? null : chart.Series[chart.Series.Count - 1]; }
    }

    private ListViewItem FirstVisibleItem
    {
      get {
        var items = lvSeries.Items.Cast<ListViewItem>().ToArray();
        return Array.Find(items, s => s.Checked) ?? items.FirstOrDefault();
      }
    }

    /// <summary> Заполнение списка отображаемых серий </summary>
    public void SetSeries(IList<AcsSeries> acsSeries)
    {
      lvSeries.Items.Clear();
      foreach (var series in acsSeries) {
        var colorIdx = lvSeries.Items.Count;
        AddSeries(new SeriesVm(colorIdx, series));
      }
    }

    /// <summary> Добавление отображаемой серии </summary>
    public void AddSeries(int colorIdx, string caption, string toolTipText, 
      double[] xValues, double[] yValues, bool isChecked = true)
    {
      var vm = new SeriesVm(colorIdx, caption, toolTipText, xValues, yValues, isChecked);
      AddSeries(vm);
    }

    /// <summary> Отображение акустик </summary>
    public virtual void DrawChart()
    {
      chart.Series.Clear();
      var filling = (Look == LookType.Cascade) ? FillType.None : Filling;
      var vms = lvSeries.Items.Cast<ListViewItem>()
        .Where(s => s.Checked).Reverse()
        .Select(lvi => (SeriesVm) lvi.Tag);
      foreach (var vm in vms)
        GraphicHelper.DrawResult(chart, vm.XValues, vm.YValues,
          ColorList[vm.ColorIdx % ColorList.Length], PenWidth, filling, false);
      SetCursor(CursorType.Mouse, false);
      SetCursor(CursorType.Fixed, false);
      SetCursor(CursorType.Keyboard, false);
    }

    /// <summary> Отображение позиций курсоров </summary>
    protected void UpdateCursorIndicators(CursorType ptType)
    {
      var point = _cursorPoints[(int) ptType];
      GetTextBox(ptType, XType).Text = point.X.ToString("G6");
      GetTextBox(ptType, YType).Text = point.Y.ToString("G4");
    }

    /// <summary> Возвращает контрол для отображения координаты курсора </summary>
    private TextBox GetTextBox(CursorType ptType, bool xType)
    {
      switch (ptType)
      {
        case CursorType.Fixed:
          return xType ? tbFixedX : tbFixedY;
        case CursorType.Keyboard:
          return xType ? tbKeyboardX : tbKeyboardY;
          /*case PointType.Mouse:*/
        default:
          return xType ? tbMouseX : tbMouseY;
      }
    }

    /// <summary> Возвращает тип курсора по контролу </summary>
    private CursorType GetCursorType(TextBox textBox)
    {
      return ReferenceEquals(textBox, tbFixedX) ? CursorType.Fixed : CursorType.Keyboard;
    }

    private int GetSeriesIdx(int itemIdx)
    {
      return chart.Series.Count - itemIdx - 1;
    }

    /// <summary> Перемещение акустики на позицию вверх в списке отображения </summary>
    private void MoveSeriesUp()
    {
      if (lvSeries.Items.Count == 0) return;
      Loaded = false;
      lvSeries.Focus();
      if (lvSeries.SelectedIndices.Count == 0 || lvSeries.SelectedIndices[0] == 0)
        MoveSeriesToLast(0);
      else {
        var selIdx = lvSeries.SelectedIndices[0];
        Debug.Assert(selIdx > 0);
        var item = lvSeries.SelectedItems[0];
        item.Selected = false;
        lvSeries.Items.RemoveAt(selIdx);
        lvSeries.Items.Insert(selIdx - 1, item);
        item.Selected = true;
        item.Focused = true;
        var seriesIdx = GetSeriesIdx(selIdx);
        chart.Series.Exchange(seriesIdx, seriesIdx + 1);
        var firstItem = FirstVisibleItem;
        if (null != firstItem)
          chbSeriesColor.BackColor = ColorList[firstItem.ImageIndex];
        Loaded = true;
      }
    }

    /// <summary> Перемещение акустики на позицию вниз в списке отображения </summary>
    private void MoveSeriesDown()
    {
      if (lvSeries.Items.Count == 0) return;
      Loaded = false;
      lvSeries.Focus();
      if (lvSeries.SelectedIndices.Count == 0 || lvSeries.SelectedIndices[0] >= lvSeries.Items.Count - 1)
        MoveSeriesToFirst(lvSeries.Items.Count - 1);
      else {
        var selIdx = lvSeries.SelectedIndices[0];
        var item = lvSeries.SelectedItems[0];
        item.Selected = false;
        lvSeries.Items.RemoveAt(selIdx);
        lvSeries.Items.Insert(selIdx + 1, item);
        item.Selected = true;
        item.Focused = true;
        var seriesIdx = GetSeriesIdx(selIdx);
        chart.Series.Exchange(seriesIdx, seriesIdx - 1);
        var firstItem = FirstVisibleItem;
        if (null != firstItem)
          chbSeriesColor.BackColor = ColorList[firstItem.ImageIndex];
        Loaded = true;
      }
    }

    /// <summary> Перемещение акустики на первую позицию в списке отображения </summary>
    private void MoveSeriesToFirst(int idx = -1)
    {
      if (lvSeries.Items.Count <= idx) return;
      if (idx == -1)
        idx = (lvSeries.SelectedItems.Count == 0) ? 0 : lvSeries.SelectedIndices[0];
      if (idx == 0) return;
      Loaded = false;
      lvSeries.Focus();
      var item = lvSeries.Items[idx];
      item.Selected = false;
      lvSeries.Items.RemoveAt(idx);
      lvSeries.Items.Insert(0, item);
      item.Selected = true;
      item.Focused = true;
      var seriesIdx = GetSeriesIdx(idx);
      var series = chart.Series[seriesIdx];
      chart.Series.MoveTo(series, chart.Series.Count);
      var firstItem = FirstVisibleItem;
      if (null != firstItem)
        chbSeriesColor.BackColor = ColorList[firstItem.ImageIndex];
      Loaded = true;
      chart.Invalidate();
    }

    /// <summary> Перемещение акустики на последнюю позицию в списке отображения </summary>
    private void MoveSeriesToLast(int idx = -1)
    {
      if (lvSeries.Items.Count <= idx) return;
      if (idx == -1)
        idx = (lvSeries.SelectedItems.Count == 0) ? 0 : lvSeries.SelectedIndices[0];
      var lastIdx = lvSeries.Items.Count - 1;
      if (idx == lastIdx) return;
      Loaded = false;
      lvSeries.Focus();
      var item = lvSeries.Items[idx];
      item.Selected = false;
      lvSeries.Items.RemoveAt(idx);
      lvSeries.Items.Add(item);
      item.Selected = true;
      item.Focused = true;
      var seriesIdx = GetSeriesIdx(idx);
      var series = chart.Series[seriesIdx];
      chart.Series.MoveTo(series, 0);
      var firstItem = FirstVisibleItem;
      if (null != firstItem)
        chbSeriesColor.BackColor = ColorList[firstItem.ImageIndex];
      Loaded = true;
      chart.Invalidate();
    }

    /// <summary> Получение курсора по его типу </summary>
    private CursorTool GetCursor(CursorType type)
    {
      return type == CursorType.Fixed
        ? cursorFixed
        : type == CursorType.Keyboard ? cursorKeyboard : cursorMouse;
    }

    /// <summary> Получение типа дополнительного курсора </summary>
    protected CursorType GetOther(CursorType type)
    {
      return type == CursorType.Fixed ? CursorType.Keyboard : CursorType.Fixed;
    }

    /// <summary> Отображение координат курсора в списке акустик визуализатора </summary>
    protected void UpdateLegendItems(CursorType type)
    {
      var curPt = _cursorPoints[(int) type];
      Series firstVisSeries = null;
      var i = chart.Series.Count - 1;
      foreach (ListViewItem item in lvSeries.Items)
      {
        if (item.Checked) {
          if (null == firstVisSeries) firstVisSeries = chart.Series[i];
          var series = chart.Series[i];
          var pt = (series == firstVisSeries) 
            ? curPt 
            : chart.Series[i].CalcPoint(false, curPt.X);
          item.SubItems[(int) type + 1].Text = pt.Y.ToString("G5");
          i--;
        }
        else
          item.SubItems[(int) type + 1].Text = DefaultDouble;
      }
    }

    /// <summary> Установка курсора </summary>
    protected void UpdateCursorPosition(CursorType type)
    {
      if (chart.Series.Count == 0) return;
      var cursor = GetCursor(type);
      cursor.Series = FirstVisibleSeries;
      var point = _cursorPoints[(int) type];
      cursor.XValue = point.X;
      cursor.YValue = point.Y;
    }

    /// <summary> Расчет и отображение координат курсора </summary>
    private void UpdateCursorPoint(CursorType type, double? xPos)
    {
      if (chart.Series.Count == 0) return;
      var series = FirstVisibleSeries;
      if (xPos.HasValue)
        _cursorPoints[(int) type] = series.CalcPoint(false, xPos.Value);
      UpdateCursorIndicators(type);
      UpdateLegendItems(type);
    }

    /// <summary> Установка курсора </summary>
    public void SetCursor(CursorType type, bool notify, double? xPos = null)
    {
      UpdateCursorPoint(type, xPos);
      UpdateCursorPosition(type);
      if (notify)
        OnChartCursorChanged(type);
    }

    /// <summary> Отправить сообщение о перемещении курсора </summary>
    private void OnChartCursorChanged(CursorType type)
    {
      ChartCursorChanged?.Invoke(this, new CursorEventArgs(type, _cursorPoints[(int) type].X));
    }

    /// <summary> Установка курсора в позицию, заданную в текстовом поле </summary>
    private void SetupCursorFromTextBox(TextBox textBox)
    {
      if (double.TryParse(textBox.Text, out var val))
        SetCursor(GetCursorType(textBox), true, val);
    }

    /// <summary> Сдвиг курсора </summary>
    private void MoveCursor(CursorType type, double shift)
    {
      Debug.Assert(CursorType.Mouse != type);

      var bottomAxis = chart.Axes.Bottom;
      var leftAxis = chart.Axes.Left;
      SetCursor(type, true, _cursorPoints[(int)type].X + shift);
      var pt = _cursorPoints[(int)type];
      bottomAxis.SetMinMax(Math.Min(bottomAxis.Minimum, pt.X), Math.Max(bottomAxis.Maximum, pt.X));
      leftAxis.SetMinMax(Math.Min(leftAxis.Minimum, pt.Y), Math.Max(leftAxis.Maximum, pt.Y));
    }

    /// <summary> Рисование нулевой линии для серии </summary>
    private void DrawAmplLines()
    {
      for (var idx = 0; idx < chart.Series.Count; idx++)
      {
        var series = chart.Series[idx];
        var seriesHorizAxis = series.GetHorizAxis;
        var x0 = seriesHorizAxis.CalcXPosValue(seriesHorizAxis.Minimum);
        var xM = seriesHorizAxis.CalcXPosValue(seriesHorizAxis.Maximum);
        var y0 = series.GetVertAxis.CalcYPosValue(0);
        var z = chart.Chart.Axes.Depth.CalcXPosValue(series.ZOrder);
        chart.Graphics3D.Line(x0, y0, z, xM, y0, z);
      }
    }

    /// <summary> Определение параметра заливки по контролу </summary>
    private void SetFillingByRadio(object sender)
    {
      Filling = sender == rbFillingColor
        ? FillType.Color
        : (sender == rbFillingBackColor ? FillType.BackColor : FillType.None);
    }

    /// <summary> Определение параметра расположения акустик по контролу </summary>
    private void SetLookByRadio(object sender)
    {
      Look = sender == rbLookCascade
        ? LookType.Cascade
        : (sender == rbLookRaised ? LookType.Raised : LookType.Join);
    }

    /// <summary> Масштабирование на область между курсорами </summary>
    private void ZoomToCursors()
    {
      if (chart.Series.Count == 0) return;
      var ctrlSeries = chart.Series[chart.Series.Count - 1];
      var ctrlStep = ctrlSeries.XValues[1] - ctrlSeries.XValues[0];
      var bottom = chart.Axes.Bottom;
      var fixedX = _cursorPoints[(int)CursorType.Fixed].X;
      var keyboardX = _cursorPoints[(int)CursorType.Keyboard].X;
      var minimum = Math.Min(fixedX, keyboardX);
      var maximum = Math.Max(fixedX, keyboardX);
      if (maximum - minimum < ctrlStep)
        maximum = minimum + ctrlStep;
      if (maximum > bottom.MaxXValue)
      {
        minimum -= maximum - bottom.MaxXValue;
        maximum = bottom.MaxXValue;
      }
      bottom.SetMinMax(minimum, maximum);
    }

    /// <summary> Восстановить масштаб на графиках </summary>
    public virtual void ResetZoom()
    {
      var left = chart.Axes.Left;
      var bottom = chart.Axes.Bottom;
      bottom.SetMinMax(bottom.MinXValue, bottom.MaxXValue);
      left.SetMinMax(left.MinYValue, left.MaxYValue);
    }

    /// <summary> Получение величины смещения курсора в зависимости от нажатой клавиши </summary>
    private double GetStep(Button button)
    {
      if (chart.Series.Count == 0) return 0.0;
      var series = chart.Series[chart.Series.Count - 1];
      var step = series.XValues[1] - series.XValues[0];
      if (button == btStepLeft) return -step;
      if (button == btStepRight) return step;
      if (button == btTenStepsLeft) return -10 * step;
      if (button == btTenStepsRight) return 10 * step;
      return 0.0;
    }

    /// <summary> Рисование типизированных курсоров </summary>
    private void DrawMarkers()
    {
      if (chart.Series.Count == 0) return;
      var g = chart.Graphics3D;
      var series = chart.Series[chart.Series.Count - 1];
      var firstX = _cursorPoints[(int)_mainCursor].X;
      var otherX = _cursorPoints[(int)GetOther(_mainCursor)].X;
      List<PointDouble> points = null;
      if (rbMarkerRow.Checked)
        chart.DrawRowMarkers(series, g, otherX, firstX, out points, false);
      else if (rbMarkerBand1.Checked)
        chart.DrawBand1Markers(series, g, otherX, firstX, out points, false);
      else if (rbMarkerBand2.Checked)
        chart.DrawBand2Markers(series, g, otherX, firstX, out points, false);
      if (null == points) return;
      if (lvMarkers.Items.Count == 0)
      {
        foreach (var point in points)
        {
          var xStr = point.X.ToString("G6");
          var yStr = point.Y.ToString("G4");
          var lvItem = new ListViewItem {Text = xStr, ToolTipText = xStr};
          lvItem.SubItems.Add(yStr);
          lvMarkers.Items.Add(lvItem);
        }
      }
      else
      {
        for (var i = 0; i < points.Count; i++)
        {
          var point = points[i];
          var lvItem = lvMarkers.Items[i];
          var xStr = point.X.ToString("G6");
          lvItem.Text = xStr;
          lvItem.ToolTipText = xStr;
          lvItem.SubItems[1].Text = point.Y.ToString("G6");
        }
      }
    }

    /// <summary> Определение панели по контролу </summary>
    private Panel GetPanel(Control control)
    {
      if (control == panelMarkerHeader || control == labelMarkers || control == lvMarkers) return panelMarkerPoints;
      return panelAcsSeriesList;
    }

    /// <summary> Свернуть панель визуализатора </summary>
    private void MinimizePanel()
    {
      if (Minimized)
      {
        btMinimize.Image = _minimize;
        toolTip.SetToolTip(btMinimize, "Свернуть");
        panelMain.Height = DefaultHeight;
      }
      else
      {
        btMinimize.Image = _maximize;
        toolTip.SetToolTip(btMinimize, "Развернуть");
        panelMain.Height = HeaderHeight;
      }   
    }

    /// <summary> Закрытие панели визуализатора </summary>
    public void OnPanelClosed()
    {
      PanelClosed?.Invoke(this, new EventArgs());
    }

    #endregion

    #region Event Handlers
    /// <summary> Панель инструментов </summary>
    private void chbSettings_CheckedChanged(object sender, EventArgs e)
    {
      if (chbSettings.Checked)
      {
        chbSettings.Image = _upArrow;
        panelTools.Visible = true;
        panelTools.BringToFront();
      }
      else
      {
        chbSettings.Image = _downArrow;
        panelTools.Visible = false;
      }
    }

    /// <summary> Сохранение изображения </summary>
    private void btSaveImage_Click(object sender, EventArgs e)
    {
      var dlg = new SaveFileDialog { Filter = "Image (*.JPEG)|", FileName = "Image" };
      if (dlg.ShowDialog() == DialogResult.OK)
        chart.Export.Image.JPEG.Save(dlg.FileName + ".JPEG");    
    }

    /// <summary> Выбор типа заливки </summary>
    private void rbFilling_CheckedChanged(object sender, EventArgs e)
    {
      if (!((RadioButton) sender).Checked) return;
      SetFillingByRadio(sender);
      DrawChart();
    }

    /// <summary> Выбор типа отображения </summary>
    private void rbLook_CheckedChanged(object sender, EventArgs e)
    {
      if (!((RadioButton) sender).Checked) return;
      if (Look == LookType.Cascade) _chart3DPercent = chart.Aspect.Chart3DPercent;
      SetLookByRadio(sender);
      if (Look == LookType.Cascade)
      {
        chart.Aspect.ApplyZOrder = true;
        chart.Aspect.Chart3DPercent = _chart3DPercent;
        cursorMouse.UseSeriesZ = true;
      }
      else
      {
        chart.Aspect.ApplyZOrder = false;
        chart.Aspect.Chart3DPercent = 0;
      }
      DrawChart();
    }

    /// <summary> Смена основной серии </summary>
    private void chbSeriesColor_BackColorChanged(object sender, EventArgs e)
    {
      SetCursor(CursorType.Mouse, false);
      SetCursor(CursorType.Fixed, false);
      SetCursor(CursorType.Keyboard, false);
    }
    
    /// <summary> Завершение ввода координаты курсора нажатием клавиши Enter </summary>
    private void textBox_KeyDown(object sender, KeyEventArgs e)
    {
      if (e.KeyCode != Keys.Enter) return;
      SetupCursorFromTextBox((TextBox)sender);
      chart.Focus();
    }
    
    /// <summary> Завершение ввода координаты курсора перемещением фокуса </summary>
    private void textBox_LostFocus(object sender, EventArgs e)
    {
      var textBox = (TextBox)sender;
      textBox.BackColor = SystemColors.Window;
      SetupCursorFromTextBox(textBox);
    }

    /// <summary> Панель серий </summary>
    private void chbSeriesColor_CheckedChanged(object sender, EventArgs e)
    {
      Loaded = false;
      if (chbSeriesColor.Checked)
      {
        panelAcsSeriesList.Visible = true;
        panelAcsSeriesList.BringToFront();
      }
      else
      {
        panelAcsSeriesList.Visible = false;
      }
      Loaded = true;
    }

    /// <summary> Отметка серий для отображения </summary>
    private void lvSeries_ItemChecked(object sender, ItemCheckedEventArgs e)
    {
      if (!Loaded) return;
      ((SeriesVm) e.Item.Tag).Checked = e.Item.Checked;
      var serIdx = chart.Series.Count - e.Item.Index - 1;
      if(serIdx<0) return;
      chart.Series[serIdx].Visible = e.Item.Checked;
      var firstItem = FirstVisibleItem;
      //DrawChart();
      if (null != firstItem)
        chbSeriesColor.BackColor = ColorList[firstItem.ImageIndex];
    }

    /// <summary> Перемещение серии на одну позицию вверх по списку </summary>
    private void btUp_Click(object sender, EventArgs e)
    {
      panelAcsSeriesList.BringToFront();
      MoveSeriesUp();
    }

    /// <summary> Перемещение серии на одну позицию вниз по списку </summary>
    private void btDown_Click(object sender, EventArgs e)
    {
      panelAcsSeriesList.BringToFront();
      MoveSeriesDown();
    }

    /// <summary> Перемещение курсора мыши </summary>
    protected virtual void cursorMouse_Change(EventPattern<CursorChangeEventArgs> e)
    {
      const CursorType curType = CursorType.Mouse;
      _cursorPoints[(int)curType] = new PointDouble(e.EventArgs.XValue, e.EventArgs.YValue);
      UpdateCursorIndicators(curType);
      UpdateLegendItems(curType);
      OnChartCursorChanged(curType);
    }

    /// <summary> Установка фокуса на график </summary>
    private void chart_GotFocus(object sender, EventArgs e)
    {
      panelTitle.BackColor = SystemColors.Highlight;
      chart.Panel.Pen.Color = SystemColors.Highlight;
      chart.Panel.Pen.Width = 3;
    }

    /// <summary> Перенос фокуса с графика </summary>
    private void chart_LostFocus(object sender, EventArgs e)
    {
      panelTitle.BackColor = SystemColors.InactiveCaption;
      chart.Panel.Pen.Color = Color.Black;
      chart.Panel.Pen.Width = 1;
    }
    
    /// <summary> Установка курсора щелчком мыши </summary>
    protected virtual void chart_MouseClick(object sender, MouseEventArgs e)
    {
      if (ModifierKeys.HasFlag(Keys.Alt))
        SetCursor(CursorType.Fixed, true, _cursorPoints[(int)CursorType.Mouse].X);
      if (ModifierKeys.HasFlag(Keys.Control))
        SetCursor(CursorType.Keyboard, true, _cursorPoints[(int) CursorType.Mouse].X);
    }

    /// <summary> Управление колесиком мыши </summary>
    public void chart_MouseWheel(object sender, MouseEventArgs e)
    {
      if (e.Delta == 0) return;
      if ((ModifierKeys & Keys.Alt) == Keys.Alt)
      {
        if (e.Delta > 0)  // Wheel Up
          MoveSeriesToFirst(lvSeries.Items.Count - 1);
        else // Wheel Down
          MoveSeriesToLast(0);
        return;
      }
      if ((ModifierKeys & Keys.Control) != Keys.Control) return;
      var left = chart.Axes.Left;
      if (e.Delta > 0) // Wheel Up
        left.SetMinMax(left.Minimum * 0.5, left.Maximum * 0.5);
      else // Wheel Down
        left.SetMinMax(left.Minimum * 2.0, left.Maximum * 2.0);
    }

    /// <summary> Перед рисованием серий на графике </summary>
    private void chart_BeforeDrawSeries(object sender, Graphics3D g)
    {
      DrawAmplLines();
    }

    private void BindCursors(Series series)
    {
      cursorMouse.Series = series;
      cursorKeyboard.Series = series;
      cursorFixed.Series = series;
    }

    /// <summary> Закрытие окна визуализатора </summary>
    private void VisForm_FormClosing(object sender, FormClosingEventArgs e)
    {
      if (e.CloseReason != CloseReason.MdiFormClosing)
        e.Cancel = true;
      Loaded = false;
      Hide();
    }

    #region Navigation Buttons
    /// <summary> Начало удерживания кнопки перемещения курсора </summary>
    private void btSteps_MouseDown(object sender, MouseEventArgs e)
    {
      _button = (Button) sender;
      timerButtons.Start();
    }
    /// <summary> Увеличение масштаба по высоте </summary>
    private void btScaleUp_Click(object sender, EventArgs e)
    {
      var left = chart.Axes.Left;
      left.SetMinMax(left.Minimum * 0.5, left.Maximum * 0.5);
    }

    /// <summary> Уменьшение масштаба по высоте </summary>
    private void btScaleDown_Click(object sender, EventArgs e)
    {
      var left = chart.Axes.Left;
      left.SetMinMax(left.Minimum * 2.0, left.Maximum * 2.0);
    }

    /// <summary> Смена основного курсора </summary>
    private void chbMainCursor_CheckedChanged(object sender, EventArgs e)
    {
      if (chbMainCursor.Checked)
      {
        chbMainCursor.BackgroundImage = Resources.Fixed;
        _mainCursor = CursorType.Fixed;
      }
      else
      {
        chbMainCursor.BackgroundImage = Resources.Keyboard;
        _mainCursor = CursorType.Keyboard;
      }
      DrawMarkers();
      DrawChart();
    }

    /// <summary> Выбор типизированных курсоров </summary>
    private void rbMarkers_CheckedChanged(object sender, EventArgs e)
    {
      lvMarkers.Items.Clear();
      DrawMarkers();
      DrawChart();
    }

    private void chbMarkers_CheckedChanged(object sender, EventArgs e)
    {
      lvMarkers.Items.Clear();
      if (chbMarkers.Checked)
      {
        panelMarkerPoints.Visible = true;
        panelMarkerPoints.BringToFront();
      }
      else
      {
        panelMarkerPoints.Visible = false;
      }
    }
    #endregion

    #region KeyDown Events
    /// <summary> Управление клавиатурой в списке серий </summary>
    private void lvSeries_KeyDown(object sender, KeyEventArgs e)
    {
      switch (e.Modifiers)
      {
        case Keys.Control:
          e.Handled = true;
          switch (e.KeyCode)
          {
            case Keys.Up: MoveSeriesUp(); break;
            case Keys.Down: MoveSeriesDown(); break;
          }
          break;
        default:
          if (e.KeyCode == Keys.Enter)
          {
            MoveSeriesToFirst();
            chart.Focus();
          }
          break;
      }
    }

    /// <summary> Управление клавиатурой на графике </summary>
    protected virtual void chart_KeyDown(object sender, KeyEventArgs e)
    {
      
      switch (e.Modifiers)
      {
        case Keys.Alt:  // фиксированный курсор
          e.Handled = true;
          if (chart.Series.Count == 0) return;
          var series = chart.Series[chart.Series.Count - 1];
          var step = series.XValues[1] - series.XValues[0];
          switch (e.KeyCode)
          {
              // Установка курсора
            case Keys.NumPad5: case Keys.Enter: SetCursor(CursorType.Fixed, true, _cursorPoints[(int)CursorType.Mouse].X); break;
              // Перемещение влево/вправо на один/десять шагов
            case Keys.NumPad4: case Keys.Left:   MoveCursor(CursorType.Fixed, -step); break;
            case Keys.NumPad6: case Keys.Right:  MoveCursor(CursorType.Fixed, step); break;
            case Keys.NumPad2: case Keys.Down:   MoveCursor(CursorType.Fixed, -10 * step); break;
            case Keys.NumPad8: case Keys.Up:     MoveCursor(CursorType.Fixed, 10 * step); break;
              // Точный ввод координаты
            case Keys.Decimal: case Keys.Delete: tbFixedX.Focus(); break;
              // Уменьшение глубины в трехмерном виде
            case Keys.NumPad3: case Keys.PageDown:
              chart.Aspect.Chart3DPercent = Math.Max(0, chart.Aspect.Chart3DPercent - 5);
              if (chart.Aspect.Chart3DPercent == 0)
                rbLookJoin.Checked = true;
              break;
              // Увеличение глубины в трехмерном виде
            case Keys.NumPad9: case Keys.PageUp:
              rbLookCascade.Checked = true;
              chart.Aspect.Chart3DPercent = Math.Min(30, chart.Aspect.Chart3DPercent + 5);
              break;
              // Сдвиг серий в порядке отображения
            case Keys.NumPad1: case Keys.End: MoveSeriesToLast(0); break;
            case Keys.NumPad7: case Keys.Home: MoveSeriesToFirst(lvSeries.Items.Count - 1); break;
          }
          break;
        case Keys.Control:  // Основной курсор
          if (chart.Series.Count == 0) return;
          var ctrlSeries = chart.Series[chart.Series.Count - 1];
          var ctrlStep = ctrlSeries.XValues[1] - ctrlSeries.XValues[0];
          var left = chart.Axes.Left;
          switch (e.KeyCode)
          {
              // Установка курсора
            case Keys.NumPad5: case Keys.Enter: 
              SetCursor(CursorType.Keyboard, true, _cursorPoints[(int)CursorType.Mouse].X); break;
              // Перемещение влево/вправо на один/десять шагов 
            case Keys.NumPad4: case Keys.Left:  MoveCursor(CursorType.Keyboard, -ctrlStep); break;
            case Keys.NumPad6: case Keys.Right: MoveCursor(CursorType.Keyboard, ctrlStep); break;
            case Keys.NumPad2: case Keys.Down:  MoveCursor(CursorType.Keyboard, -10 * ctrlStep); break;
            case Keys.NumPad8: case Keys.Up:    MoveCursor(CursorType.Keyboard, 10 * ctrlStep); break;
              // Точный ввод координаты
            case Keys.Decimal: case Keys.Delete: tbKeyboardX.Focus(); break;
              // Смещение экрана вверх/вниз
            case Keys.NumPad3: case Keys.PageDown:
              var delta = 0.1 * (left.Maximum - left.Minimum);
              left.SetMinMax(left.Minimum - delta, left.Maximum - delta); break;
            case Keys.NumPad9:case Keys.PageUp:
              var delta1 = 0.1 * (left.Maximum - left.Minimum);
              left.SetMinMax(left.Minimum + delta1, left.Maximum + delta1); break;
              //  Уменьшение и увеличение масштаба по высоте
            case Keys.NumPad1: case Keys.End: left.SetMinMax(left.Minimum * 2.0, left.Maximum * 2.0); break;
            case Keys.NumPad7: case Keys.Home: left.SetMinMax(left.Minimum * 0.5, left.Maximum * 0.5); break;
              // Масштабирование на пространство между курсорами
            case Keys.NumPad0: case Keys.Insert: ZoomToCursors(); break;
          }
          break;
          // Возврат к исходному масштабированию
        default:
          switch (e.KeyCode)
          {
            case Keys.NumPad9: case Keys.PageUp:
            case Keys.NumPad3: case Keys.PageDown:
            case Keys.NumPad7: case Keys.Home:
            case Keys.NumPad1: case Keys.End:
            case Keys.Add:
              TabFocusChanged?.Invoke(this, e);
              break;
            case Keys.Subtract: MinimizePanel(); break;
            case Keys.Decimal: case Keys.Delete: OnPanelClosed(); break;
            case Keys.Escape: ResetZoom(); break;
          }
          break;
      }
    }
    #endregion
    #endregion

    /// <summary>
    /// Clean up any resources being used.
    /// </summary>
    /// <param name="disposing">true if managed resources should be disposed; otherwise, false.</param>
    protected override void Dispose(bool disposing)
    {
      if (disposing) {
        components?.Dispose();
        _cursorSubscr?.Dispose();
      }
      base.Dispose(disposing);
    }
  }
}
